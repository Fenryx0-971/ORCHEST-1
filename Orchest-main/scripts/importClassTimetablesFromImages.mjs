import fs from "node:fs/promises";
import path from "node:path";
import admin from "firebase-admin";

const imagesDir = process.argv[2];
if (!imagesDir) {
  console.error("Usage: node scripts/importClassTimetablesFromImages.mjs <imagesDir>");
  process.exit(1);
}

const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
const openRouterKey = process.env.OPENROUTER_KEY;

if (!serviceAccountPath) {
  console.error("Missing env: FIREBASE_SERVICE_ACCOUNT_PATH");
  process.exit(1);
}
if (!openRouterKey) {
  console.error("Missing env: OPENROUTER_KEY");
  process.exit(1);
}

const serviceAccountRaw = await fs.readFile(serviceAccountPath, "utf8");
const serviceAccount = JSON.parse(serviceAccountRaw);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();

const isImage = (name) => /\.(png|jpg|jpeg)$/i.test(name);

const parseJsonFromModel = (raw) => {
  if (!raw) return null;
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  return JSON.parse(match[0]);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const extractFromImage = async ({ dataUrl }) => {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openRouterKey}`,
      "Content-Type": "application/json",
      "X-Title": "Orchest Timetable Bulk Import",
    },
    body: JSON.stringify({
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `You are a timetable extractor for a scanned school timetable PAGE IMAGE.

The page may contain multiple class timetables. For EACH class timetable visible:
- detect its classCode EXACTLY (examples: A12[ENI]/1, A11[CAI]/51)
- extract its timetable as JSON in the exact format below.

Return ONLY raw JSON (no markdown). Format:
{
  "classes": [
    {
      "classCode": "A12[ENI]/1",
      "grade": "Juniors|Seniors",
      "columns": ["1","2","B1","3","4","5","B2","6","7","8"],
      "schedule": {
        "Mon": { "1": { "sub": "Math", "teacher": "Mr. X", "time": "7:30-8:20" } },
        "Tue": {},
        "Wed": {},
        "Thu": {},
        "Fri": {}
      }
    }
  ]
}

Rules:
- Day keys must be EXACTLY: Mon,Tue,Wed,Thu,Fri
- Each cell must be: { "sub": "...", "teacher": "...", "time": "HH:MM-HH:MM" }
- If teacher name/initials are visible in a cell, put it in "teacher". Else "".
- If empty/free, use { "sub": "Free", "teacher": "", "time": "" }
- Monday–Thursday timings match each other; Friday timings can be different and must be extracted from Friday specifically.
- If you cannot confidently extract any class on this page, return { "classes": [] }.`,
            },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  const data = await res.json();
  if (data?.error) throw new Error(data.error?.message || JSON.stringify(data.error));
  const raw = data?.choices?.[0]?.message?.content;
  const parsed = parseJsonFromModel(raw);
  const classes = Array.isArray(parsed?.classes) ? parsed.classes : [];
  return classes;
};

const encodeClassCode = (classCode) => encodeURIComponent(classCode || "");

const dirAbs = path.resolve(imagesDir);
const files = (await fs.readdir(dirAbs)).filter(isImage).sort((a, b) => a.localeCompare(b));

if (files.length === 0) {
  console.error("No .png/.jpg/.jpeg files found in:", dirAbs);
  process.exit(1);
}

let totalSaved = 0;

for (let i = 0; i < files.length; i++) {
  const fileName = files[i];
  const fullPath = path.join(dirAbs, fileName);
  const ext = path.extname(fileName).toLowerCase();
  const mime = ext === ".png" ? "image/png" : "image/jpeg";

  const buf = await fs.readFile(fullPath);
  const base64 = buf.toString("base64");
  const dataUrl = `data:${mime};base64,${base64}`;

  process.stdout.write(`Processing ${i + 1}/${files.length}: ${fileName} ... `);

  let classes = [];
  try {
    classes = await extractFromImage({ dataUrl });
  } catch (e) {
    console.log("FAILED");
    console.error(String(e?.message || e));
    continue;
  }

  let savedThis = 0;

  for (const item of classes) {
    const classCode = String(item?.classCode || "").trim();
    if (!classCode) continue;
    if (!item?.columns || !item?.schedule) continue;

    const docId = encodeClassCode(classCode);

    await db.collection("class_timetables").doc(docId).set(
      {
        ...item,
        classCode,
        source: "bulk_images",
        sourceFile: fileName,
        importedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    savedThis++;
    totalSaved++;
  }

  console.log(`saved ${savedThis}`);
  await sleep(350);
}

console.log(`Done. Total class timetables saved/updated: ${totalSaved}`);
