import React, { useState, useEffect } from "react";
import { db, auth } from "../firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export default function UploadTimetable() {
  const chatUrl = import.meta.env.VITE_CHAT_API_URL;
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    const unsubTT = onSnapshot(doc(db, "timetables", user.uid), (s) => {
      if (s.exists()) setData(s.data());
    });
    return () => unsubTT();
  }, [user]);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!user) {
      setError("Not logged in.");
      return;
    }

    if (!chatUrl) {
      setError("AI backend is not configured. Set VITE_CHAT_API_URL.");
      return;
    }

    setStatus("SYNCING...");
    setError("");

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const token = await user.getIdToken();
        const base64 = String(reader.result).split(",")[1];

        const response = await fetch(chatUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `You are a TEACHER TIMETABLE parser for a school platform.

CRITICAL: This is NOT a student timetable. Do not output it like a student class timetable.

Goal:
- Extract the teacher's weekly schedule as workload/availability.
- Identify teaching periods vs non-teaching (free/break/lunch/meetings).

Rules — follow exactly:
1) Day keys must be EXACTLY: "Mon","Tue","Wed","Thu","Fri"
2) The "columns" array must match the period columns shown in the image.
   - Use plain numbers for lesson periods: "1","2","3",...
   - Use "B1","B2",... for breaks if the timetable includes breaks.
3) Each schedule cell must be:
   { "sub": "Label", "class": "ClassCodeOrEmpty", "teacher": "", "time": "HH:MM-HH:MM" }
   - For teaching periods: 
     - sub = subject name/code if visible, otherwise a short label.
     - class = the FULL visible class name exactly as written in the timetable, otherwise "".
     - NEVER save only the cluster/stream by itself if the full class name is visible.
     - Example: use "A11 CAJ" or the full printed class label, not only "CAJ".
   - If the visible text is mainly the class label, put the class in "class" and use a clean lesson label in "sub".
   - If a cell only says things like "Group 1", "Group 2", or "8 Group a", that is NOT a standalone lesson. Treat it as group metadata tied to the adjacent real lesson, not as its own class period.
   - If two consecutive periods are the same lesson/class/room/group, preserve both periods as consecutive teaching cells for a double period.
   - For non-teaching periods (Break/Lunch/Free/Meeting/Training):
     - sub = "Break" or "Lunch" or "Free" or the event name (e.g., "Department meeting")
     - class = ""
   - teacher must always be an empty string "" (this timetable belongs to the teacher).
4) Break/Lunch/Free/Empty are NOT classes and must be represented clearly:
   - Break: { "sub": "Break", "class": "", "teacher": "", "time": "..." }
   - Lunch: { "sub": "Lunch", "class": "", "teacher": "", "time": "..." }
   - Free/Empty: { "sub": "Free", "class": "", "teacher": "", "time": "" }
5) IMPORTANT LAYOUT NOTE:
   - The image may be rotated.
   - Days may appear at the bottom (Mon–Fri).
   - Period numbers and times may appear on the side.
   - Re-orient mentally and map every day/period intersection correctly.

Return ONLY raw JSON (no markdown).

Required JSON shape:
{
  "grade": "Teacher",
  "columns": ["1","2","B1","3","4","5","B2","6","7","8"],
  "schedule": {
    "Mon": { "1": { "sub": "Math", "class": "A11[CAI]/1", "teacher": "", "time": "7:30-8:20" } },
    "Tue": {},
    "Wed": {},
    "Thu": {},
    "Fri": {}
  }
}`,
                  },
                  {
                    type: "image_url",
                    image_url: { url: `data:${file.type};base64,${base64}` },
                  },
                ],
              },
            ],
            response_format: { type: "json_object" },
          }),
        });

        const resData = await response.json();
        if (!response.ok) {
          const msg = resData?.error?.message || "Failed to connect to the AI service. Please try again.";
          throw new Error(msg);
        }

        const raw = resData?.choices?.[0]?.message?.content;
        if (!raw) throw new Error("Empty response from AI");
        const jsonMatch = String(raw).match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error("No JSON found in response");
        const parsed = JSON.parse(jsonMatch[0]);
        if (!parsed?.columns || !parsed?.schedule || !parsed?.grade) {
          throw new Error("AI returned incomplete JSON");
        }

        await setDoc(doc(db, "timetables", user.uid), parsed);
        setStatus("");
        setError("");
      } catch (err) {
        setError(`Sync Error: ${err?.message || "Unknown error"}`);
        setStatus("");
      }
    };

    reader.onerror = () => {
      setError("Failed to read image. Please try again.");
      setStatus("");
    };

    reader.readAsDataURL(file);
  };

  const columns = data?.columns || [];
  const schedule = data?.schedule || {};

  const getColTime = (col) => {
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const todayName = dayNames[new Date().getDay()];
    const isFriday = todayName === "Fri";
    
    // If it's Friday, prioritize showing Friday timings
    const checkDays = isFriday ? ["Fri", "Mon"] : ["Mon", "Tue", "Wed", "Thu", "Fri"];

    for (const day of checkDays) {
      const time = schedule?.[day]?.[col]?.time;
      if (time) return time;
    }
    return null;
  };

  return (
    <div style={{ padding: '20px', backgroundColor: '#fff', minHeight: '100vh', fontFamily: 'sans-serif', color: '#000' }}>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '900', margin: 0 }}>Teacher Timetable</h1>
          <span style={{ fontSize: '11px', color: '#666', fontWeight: '700' }}>UPLOAD OR REPLACE YOUR TEACHER SCHEDULE</span>
        </div>
        <label style={{
          background: authLoading ? '#666' : '#000',
          color: '#fff',
          padding: '10px 16px',
          borderRadius: '6px',
          fontSize: '10px',
          fontWeight: '800',
          cursor: authLoading || status === "SYNCING..." ? 'not-allowed' : 'pointer',
          opacity: authLoading ? 0.6 : 1,
        }}>
          {error ? "ERROR" : authLoading ? "LOADING..." : status || "UPLOAD IMAGE"}
          <input type="file" hidden onChange={handleFile} accept="image/*" disabled={authLoading || status === "SYNCING..."} />
        </label>
      </div>

      {error && (
        <div style={{ marginBottom: '16px', padding: '10px 14px', background: '#fff0f0', border: '1px solid #ffcccc', borderRadius: '6px', fontSize: '11px', color: '#cc0000', fontWeight: '700' }}>
          {error}
        </div>
      )}

      {columns.length > 0 ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `70px repeat(${columns.length}, 1fr)`,
          background: '#000',
          gap: '1px',
          border: '2px solid #000',
          borderRadius: '8px',
          overflowX: 'auto'
        }}>
          <div style={{ background: '#f8fafc', padding: '12px', textAlign: 'center', fontSize: '9px', fontWeight: '900' }}>DAY</div>

          {columns.map((col, i) => {
            const isB = col.toLowerCase().includes('b');
            const colTime = getColTime(col);
            return (
              <div key={i} style={{
                background: '#f8fafc',
                padding: '10px 6px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px'
              }}>
                <span style={{ fontSize: '9px', fontWeight: '900' }}>
                  {isB ? 'BREAK' : `P${col}`}
                </span>
                {colTime && (
                  <span style={{ fontSize: '7px', color: '#94a3b8', fontWeight: '600', whiteSpace: 'nowrap' }}>
                    {colTime}
                  </span>
                )}
              </div>
            );
          })}

          {DAYS.map(day => {
            const isFriday = day === 'Fri';
            return (
              <React.Fragment key={day}>
                <div style={{ background: '#fff', padding: '10px', textAlign: 'center', fontSize: '12px', fontWeight: '900', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {day}
                </div>
                {columns.map((col, i) => {
                  const item = schedule?.[day]?.[col];
                  const isB = col.toLowerCase().includes('b') || (item?.sub && item.sub.toLowerCase().includes('break'));
                  const isFree = !item || item.sub?.toLowerCase() === 'free' || item.sub === '';
                  const displayLabel = isB
                    ? item?.sub
                    : (item?.class || item?.classCode || item?.sub);

                  return (
                    <div key={i} style={{
                      background: isB ? '#fffdf0' : '#fff',
                      minHeight: '90px',
                      padding: '5px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'center',
                      alignItems: 'center',
                      textAlign: 'center'
                    }}>
                      {!isFree && item ? (
                        <>
                          {isFriday && item.time && (
                            <span style={{ fontSize: '7px', color: '#94a3b8', marginBottom: '3px' }}>{item.time}</span>
                          )}
                          <span style={{ fontSize: '10px', fontWeight: '800', color: isB ? '#b8860b' : '#000', lineHeight: '1.2' }}>
                            {displayLabel}
                          </span>
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </React.Fragment>
            );
          })}
        </div>
      ) : (
        <div style={{ padding: '80px 20px', textAlign: 'center', border: '2px dashed #ddd', borderRadius: '12px', color: '#999' }}>
          Upload an image to generate your teacher timetable.
        </div>
      )}
    </div>
  );
}
