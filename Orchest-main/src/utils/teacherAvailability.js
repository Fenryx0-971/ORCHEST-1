const TIME_RANGE_PATTERN = /(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/;
const GROUP_ONLY_PATTERN = /^(?:\d+\s*)?group\s*[a-z0-9]+$/i;
const NON_TEACHING_PATTERN = /^(free|break|lunch)$/i;
const BLOCKING_NON_TEACHING_PATTERN = /(meeting|training|assembly|duty|supervision|remedial)/i;
const CLASSISH_PATTERN = /^(?:A?\d{1,2}(?:\[[^\]]+\]|\s+[A-Z][A-Z0-9|/&()[\]-]+)+(?:\/\d{1,2})?|\d{1,2}\[[^\]]+\]\d{1,2}|A\d{2}\s+[A-Z]{2,})$/i;

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function isGroupOnlyLabel(value) {
  return GROUP_ONLY_PATTERN.test(normalizeText(value));
}

function isNonTeachingLabel(value) {
  const text = normalizeText(value);
  if (!text) return false;
  return NON_TEACHING_PATTERN.test(text) || BLOCKING_NON_TEACHING_PATTERN.test(text);
}

function looksLikeClassLabel(value) {
  const text = normalizeText(value);
  if (!text) return false;
  if (isGroupOnlyLabel(text)) return false;
  if (CLASSISH_PATTERN.test(text)) return true;
  if (/^A?\d{1,2}\s+[A-Z]{2,}/i.test(text)) return true;
  if (/\[[^\]]+\]/.test(text)) return true;
  return false;
}

function extractRoom(cell) {
  const direct = normalizeText(cell?.room || cell?.location || cell?.venue || "");
  if (direct) return direct;
  const teacher = normalizeText(cell?.teacher || "");
  const match = teacher.match(/^Room:\s*(.+)$/i);
  return normalizeText(match?.[1] || "");
}

function extractClassAndGroup(value) {
  const text = normalizeText(value);
  if (!text) return { classLabel: "", groupLabel: "" };
  if (isGroupOnlyLabel(text)) return { classLabel: "", groupLabel: text };

  const suffixMatch = text.match(/^(.*?)(?:\s+)((?:\d+\s*)?group\s*[a-z0-9]+)$/i);
  if (suffixMatch) {
    return {
      classLabel: normalizeText(suffixMatch[1]),
      groupLabel: normalizeText(suffixMatch[2]),
    };
  }

  return {
    classLabel: text,
    groupLabel: "",
  };
}

function parseClockToMinutes(value) {
  const raw = String(value || "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

export function parseTimeRange(rangeText) {
  const raw = String(rangeText || "").trim();
  const match = raw.match(TIME_RANGE_PATTERN);
  if (!match) return null;

  const start = parseClockToMinutes(match[1]);
  const end = parseClockToMinutes(match[2]);
  if (start == null || end == null || end <= start) return null;

  return {
    start,
    end,
    startText: match[1],
    endText: match[2],
    raw: `${match[1]}-${match[2]}`,
  };
}

export function isTeacherTeachingCell(cell) {
  return describeTeacherCell(cell).kind === "teaching";
}

export function describeTeacherCell(cell) {
  if (!cell || typeof cell !== "object") {
    return {
      kind: "empty",
      label: "",
      classCode: "",
      room: "",
      group: "",
      time: "",
      timeRange: null,
      rawCell: cell,
    };
  }

  const rawSub = normalizeText(cell.sub);
  const rawClass = normalizeText(cell.class || cell.classCode);
  const room = extractRoom(cell);
  const time = normalizeText(cell.time);
  const timeRange = parseTimeRange(time);

  const subParts = extractClassAndGroup(rawSub);
  const classParts = extractClassAndGroup(rawClass);

  const classLabel = looksLikeClassLabel(classParts.classLabel)
    ? classParts.classLabel
    : looksLikeClassLabel(subParts.classLabel)
      ? subParts.classLabel
      : "";

  const groupLabel = subParts.groupLabel || classParts.groupLabel || "";
  const baseLabel = classLabel || rawSub || rawClass;

  if (!baseLabel && !time) {
    return {
      kind: "empty",
      label: "",
      classCode: "",
      room,
      group: "",
      time,
      timeRange,
      rawCell: cell,
    };
  }

  if (isNonTeachingLabel(baseLabel) && !classLabel) {
    return {
      kind: NON_TEACHING_PATTERN.test(baseLabel) ? baseLabel.toLowerCase() : "nonTeaching",
      label: baseLabel,
      classCode: "",
      room,
      group: "",
      time,
      timeRange,
      rawCell: cell,
    };
  }

  if (!classLabel && isGroupOnlyLabel(baseLabel)) {
    return {
      kind: "groupOnly",
      label: baseLabel,
      classCode: "",
      room,
      group: baseLabel,
      time,
      timeRange,
      rawCell: cell,
    };
  }

  if (classLabel || (baseLabel && !isNonTeachingLabel(baseLabel) && !isGroupOnlyLabel(baseLabel))) {
    return {
      kind: "teaching",
      label: classLabel || baseLabel,
      classCode: classLabel || "",
      room,
      group: groupLabel,
      time,
      timeRange,
      rawCell: cell,
    };
  }

  return {
    kind: "empty",
    label: "",
    classCode: "",
    room,
    group: "",
    time,
    timeRange,
    rawCell: cell,
  };
}

function sameTeachingSignature(a, b) {
  return normalizeText(a.label).toLowerCase() === normalizeText(b.label).toLowerCase()
    && normalizeText(a.classCode).toLowerCase() === normalizeText(b.classCode).toLowerCase()
    && normalizeText(a.room).toLowerCase() === normalizeText(b.room).toLowerCase()
    && normalizeText(a.group).toLowerCase() === normalizeText(b.group).toLowerCase();
}

export function buildTeacherDayView(timetable, dayKey) {
  const schedule = timetable?.schedule?.[dayKey] || {};
  const columns = Array.isArray(timetable?.columns) ? timetable.columns.map(String) : [];
  const entries = columns.map((period, index) => {
    const descriptor = describeTeacherCell(schedule?.[period]);
    return {
      period: String(period),
      index,
      ...descriptor,
    };
  });

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.kind !== "groupOnly") continue;

    const prev = entries[i - 1];
    const next = entries[i + 1];
    const target = prev?.kind === "teaching" ? prev : next?.kind === "teaching" ? next : null;
    if (target && !target.group) {
      target.group = entry.group;
    }
    entry.kind = "empty";
  }

  const blocks = [];
  const teachingSlots = [];

  let i = 0;
  while (i < entries.length) {
    const current = entries[i];
    if (current.kind === "empty") {
      blocks.push({ kind: "empty", span: 1, periods: [current.period], period: current.period });
      i += 1;
      continue;
    }

    if (current.kind !== "teaching") {
      blocks.push({
        kind: current.kind,
        label: current.label,
        classCode: "",
        room: current.room,
        group: "",
        time: current.time,
        span: 1,
        periods: [current.period],
        period: current.period,
      });
      i += 1;
      continue;
    }

    teachingSlots.push({
      period: current.period,
      cell: current.rawCell,
      classCode: current.classCode,
      sub: current.label,
      time: current.time,
      start: current.timeRange?.start ?? null,
      end: current.timeRange?.end ?? null,
    });

    const merged = {
      kind: "teaching",
      label: current.label,
      classCode: current.classCode,
      room: current.room,
      group: current.group,
      time: current.time,
      start: current.timeRange?.start ?? null,
      end: current.timeRange?.end ?? null,
      span: 1,
      periods: [current.period],
      period: current.period,
    };

    let j = i + 1;
    while (j < entries.length) {
      const next = entries[j];
      if (next.kind !== "teaching") break;
      if (!sameTeachingSignature(merged, next)) break;
      if (merged.end == null || next.timeRange?.start == null) break;
      if (next.timeRange.start - merged.end > 5) break;

      teachingSlots.push({
        period: next.period,
        cell: next.rawCell,
        classCode: next.classCode,
        sub: next.label,
        time: next.time,
        start: next.timeRange?.start ?? null,
        end: next.timeRange?.end ?? null,
      });

      merged.span += 1;
      merged.periods.push(next.period);
      merged.end = next.timeRange?.end ?? merged.end;
      merged.time = `${merged.time.split("-")[0]?.trim() || ""}-${next.time.split("-")[1]?.trim() || ""}`.replace(/\s+/g, "");
      if (!merged.room && next.room) merged.room = next.room;
      if (!merged.group && next.group) merged.group = next.group;
      j += 1;
    }

    blocks.push(merged);
    i = j;
  }

  teachingSlots.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  const freeSlots = [];
  for (let k = 0; k < teachingSlots.length - 1; k += 1) {
    const current = teachingSlots[k];
    const next = teachingSlots[k + 1];
    if (current.end == null || next.start == null) continue;
    const gap = next.start - current.end;
    if (gap > 5) {
      freeSlots.push({
        start: current.end,
        end: next.start,
        startText: current.time.split("-")[1]?.trim() || "",
        endText: next.time.split("-")[0]?.trim() || "",
        fromPeriod: current.period,
        toPeriod: next.period,
      });
    }
  }

  return {
    columns,
    entries,
    blocks,
    teachingSlots,
    teachingLoad: blocks.filter((block) => block.kind === "teaching").length,
    freeSlots,
  };
}

export function analyzeTeacherDaySchedule(timetable, dayKey) {
  const dayView = buildTeacherDayView(timetable, dayKey);
  return {
    teachingLoad: dayView.teachingLoad,
    teachingSlots: dayView.teachingSlots,
    freeSlots: dayView.freeSlots,
    teachingBlocks: dayView.blocks.filter((block) => block.kind === "teaching"),
  };
}

export function isRangeInsideTeacherFreeTime(targetRange, freeSlots) {
  if (!targetRange || !Array.isArray(freeSlots)) return false;
  return freeSlots.some((slot) => targetRange.start >= slot.start && targetRange.end <= slot.end);
}
