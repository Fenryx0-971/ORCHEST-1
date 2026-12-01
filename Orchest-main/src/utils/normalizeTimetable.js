const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

const PERIOD_TIMES = {
  "1": "7:30-8:20",
  "2": "8:25-9:15",
  "3": "9:30-10:20",
  "4": "10:25-11:15",
  "5": "11:20-12:20",
  "6": "12:40-13:30",
  "7": "13:35-14:25",
  "8": "14:30-15:10",
};

const TIME_PATTERN = /\b\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}\b/;
const ROOM_PATTERN = /^[A-Z]{1,4}-\d{2,4}$/i;
const CLASS_PATTERN = /^A\d{1,2}\[[^\]]+\](?:\[[^\]]+\])?\/\d{1,2}(?:\[[^\]]+\])?$/i;

function firstText(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

function compactJoin(values, separator = " / ") {
  return [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))].join(separator);
}

function normalizeTime(value, period, usePeriodFallback = false) {
  const raw = String(value || "").trim();
  const match = raw.match(TIME_PATTERN);
  if (match) return match[0].replace(/\s+/g, "").replace("–", "-");
  return usePeriodFallback ? PERIOD_TIMES[String(period)] || raw : raw;
}

function shouldUsePeriodFallback(role, day) {
  return role === "teacher" && day !== "Fri";
}

function parseStringCell(value, period, role, day) {
  const text = String(value || "").trim();
  if (!text) return createCell();

  const lines = text.split(/\r?\n| {2,}/).map((line) => line.trim()).filter(Boolean);
  const timeMatch = text.match(TIME_PATTERN);
  const time = timeMatch ? normalizeTime(timeMatch[0], period) : normalizeTime("", period, shouldUsePeriodFallback(role, day));
  const cleanLines = lines
    .map((line) => line.replace(TIME_PATTERN, "").trim())
    .filter(Boolean);
  const tokens = cleanLines.flatMap((line) => line.split(/\s+/).map((part) => part.trim()).filter(Boolean));

  const room = cleanLines.find((line) => ROOM_PATTERN.test(line)) || tokens.find((token) => ROOM_PATTERN.test(token)) || "";
  const className = cleanLines.find((line) => CLASS_PATTERN.test(line)) || tokens.find((token) => CLASS_PATTERN.test(token)) || "";
  const tokenSub = tokens.filter((token) => token !== room && token !== className).join(" ");
  const sub = cleanLines.find((line) => line !== room && line !== className && (!room || !line.includes(room)) && (!className || !line.includes(className)))
    || tokenSub
    || text.replace(TIME_PATTERN, "").trim();

  return createCell({
    sub,
    teacher: role === "teacher" && room ? `Room: ${room}` : "",
    class: className,
    room,
    time,
  });
}

function createCell(cell = {}) {
  return {
    sub: cell.sub || "",
    teacher: cell.teacher || "",
    class: cell.class || "",
    time: cell.time || "",
    room: cell.room || "",
  };
}

function normalizeArrayCell(cells, role, period, day) {
  const normalized = cells.map((cell) => normalizeCell(cell, role, period, day));
  return createCell({
    sub: compactJoin(normalized.map((cell) => cell.sub)),
    teacher: compactJoin(normalized.map((cell) => cell.teacher)),
    class: compactJoin(normalized.map((cell) => cell.class)),
    time: compactJoin(normalized.map((cell) => cell.time), ", "),
    room: compactJoin(normalized.map((cell) => cell.room)),
  });
}

function normalizeCell(cell, role, period, day) {
  if (Array.isArray(cell)) return normalizeArrayCell(cell, role, period, day);
  if (typeof cell === "string" || typeof cell === "number") return parseStringCell(cell, period, role, day);
  if (!cell || typeof cell !== "object") return createCell();

  const room = firstText(cell, ["room", "location", "venue", "classroom"]);
  const className = firstText(cell, ["class", "classCode", "group", "section", "studentGroup"]);
  const teacher = firstText(cell, ["teacher", "teacherName", "staff", "staffName"]);
  const explicitSub = firstText(cell, [
    "sub",
    "subject",
    "subjectCode",
    "course",
    "courseCode",
    "event",
    "eventName",
    "name",
    "title",
    "lesson",
    "activity",
  ]);
  const text = firstText(cell, ["text", "content", "raw", "value", "description"]);
  const parsedText = text ? parseStringCell(text, period, role, day) : null;
  const time = normalizeTime(firstText(cell, ["customTime", "time", "periodTime", "slotTime"]), period, shouldUsePeriodFallback(role, day));

  const normalizedTeacher = role === "teacher" && room && !teacher
    ? `Room: ${room}`
    : teacher;

  return createCell({
    sub: explicitSub || parsedText?.sub || "",
    teacher: normalizedTeacher || parsedText?.teacher || "",
    class: className || parsedText?.class || "",
    time: time || parsedText?.time || "",
    room: room || parsedText?.room || "",
  });
}

function getDaySchedule(rawData, day) {
  return rawData?.schedule?.[day]
    || rawData?.schedule?.[day.toLowerCase()]
    || rawData?.[day]
    || rawData?.[day.toLowerCase()]
    || rawData?.days?.[day]
    || rawData?.days?.[day.toLowerCase()]
    || {};
}

function deriveColumns(rawData) {
  if (Array.isArray(rawData?.columns)) return rawData.columns.map(String);
  if (Array.isArray(rawData?.periods)) return rawData.periods.map((period) => String(period?.id ?? period?.period ?? period));

  const found = new Set();
  for (const day of DAYS) {
    const daySchedule = getDaySchedule(rawData, day);
    if (Array.isArray(daySchedule)) {
      daySchedule.forEach((entry) => found.add(String(entry?.period ?? entry?.column ?? entry?.slot ?? "")));
    } else if (daySchedule && typeof daySchedule === "object") {
      Object.keys(daySchedule).forEach((key) => found.add(String(key)));
    }
  }

  return [...found]
    .filter(Boolean)
    .sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10));
}

function normalizeDay(daySchedule, columns, role, day) {
  const normalized = {};
  const entries = Array.isArray(daySchedule)
    ? Object.fromEntries(daySchedule.map((entry) => [String(entry?.period ?? entry?.column ?? entry?.slot ?? ""), entry]))
    : daySchedule || {};

  for (const col of columns) {
    const cell = entries[col] ?? entries[Number(col)];
    normalized[col] = normalizeCell(cell, role, col, day);
  }

  return normalized;
}

export function normalizeTimetable(rawData, role = "student") {
  if (!rawData || typeof rawData !== "object") return rawData;

  const columns = deriveColumns(rawData);
  const schedule = {};

  for (const day of DAYS) {
    schedule[day] = normalizeDay(getDaySchedule(rawData, day), columns, role, day);
  }

  return {
    ...rawData,
    columns,
    schedule,
  };
}
