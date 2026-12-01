import { motion } from "framer-motion";
import { Clock, ChevronLeft, ChevronRight, MoreHorizontal, RefreshCw } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { db, auth } from "../firebase";
import { onSnapshot, query, collection, where, deleteDoc, doc } from "firebase/firestore";
import { normalizeTimetable } from "../utils/normalizeTimetable";
import { buildTeacherDayView } from "../utils/teacherAvailability";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const FULL_DAYS = {
  "Mon": "Monday",
  "Tue": "Tuesday",
  "Wed": "Wednesday",
  "Thu": "Thursday",
  "Fri": "Friday"
};

export default function TimetableView({ timetable, userRole, onReset: _onReset }) {
  const isTeacher = userRole === "teacher";
  const viewTimetable = isTeacher ? timetable : normalizeTimetable(timetable, userRole);
  const schedule = viewTimetable?.schedule || {};
  const columns = viewTimetable?.columns || [];
  const grade = viewTimetable?.grade || "";
  const hasData = columns.length > 0;
  const [substitutions, setSubstitutions] = useState([]);
  const teacherDayViews = useMemo(
    () => isTeacher
      ? Object.fromEntries(DAYS.map((day) => [day, buildTeacherDayView(viewTimetable, day)]))
      : {},
    [isTeacher, viewTimetable]
  );

  const resetTeacherTimetable = async () => {
    if (!isTeacher) return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    if (!window.confirm("Delete your timetable so you can upload a new one?")) return;
    try {
      await deleteDoc(doc(db, "timetables", uid));
      if (typeof _onReset === "function") _onReset();
    } catch {
      alert("Failed to delete timetable. Please try again.");
    }
  };

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];

    if (viewTimetable?.classCode) {
      const qClass = query(
        collection(db, "substitutions"),
        where("date", "==", today),
        where("active", "==", true),
        where("classCode", "==", viewTimetable.classCode)
      );
      const unsub = onSnapshot(qClass, (snap) => {
        setSubstitutions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
      return () => unsub();
    }

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setTimeout(() => setSubstitutions([]), 0);
      return;
    }

    const qAsSub = query(
      collection(db, "substitutions"),
      where("date", "==", today),
      where("active", "==", true),
      where("substituteTeacherId", "==", uid)
    );
    const qAsOriginal = query(
      collection(db, "substitutions"),
      where("date", "==", today),
      where("active", "==", true),
      where("originalTeacherId", "==", uid)
    );

    let a = [];
    let b = [];

    const push = () => {
      const map = new Map();
      [...a, ...b].forEach(s => map.set(s.id, s));
      setSubstitutions(Array.from(map.values()));
    };

    const unsubA = onSnapshot(qAsSub, (snap) => {
      a = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      push();
    });
    const unsubB = onSnapshot(qAsOriginal, (snap) => {
      b = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      push();
    });

    return () => {
      unsubA();
      unsubB();
    };
  }, [viewTimetable?.classCode]);

  const getDailyTeachingLoad = (day) => {
    if (!isTeacher) return 0;
    return teacherDayViews?.[day]?.teachingLoad || 0;
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>

      {/* Controls */}
      <div className="glass" style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "16px 24px",
        borderRadius: "var(--radius-lg)",
        flexWrap: "wrap",
        gap: "16px"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div>
            <h3 style={{ fontSize: "18px", margin: 0 }}>Weekly Schedule</h3>
            {isTeacher ? (
              <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>
                TEACHER SCHEDULE
              </span>
            ) : (
              grade && (
              <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 700 }}>
                {grade.toUpperCase()} TIMETABLE
              </span>
              )
            )}
          </div>
          <div className="flex-center" style={{ gap: "8px" }}>
            <button className="flex-center" style={{ width: "32px", height: "32px", borderRadius: "50%", background: "var(--bg-surface)" }}>
              <ChevronLeft size={16} />
            </button>
            <span style={{ fontSize: "14px", fontWeight: 600 }}>Current Week</span>
            <button className="flex-center" style={{ width: "32px", height: "32px", borderRadius: "50%", background: "var(--bg-surface)" }}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {isTeacher ? (
          <button
            onClick={resetTeacherTimetable}
            className="glass-hover"
            style={{
              padding: "10px 14px",
              borderRadius: "12px",
              border: "1px solid var(--border-main)",
              background: "rgba(255,255,255,0.06)",
              color: "white",
              fontWeight: 800,
              fontSize: "12px"
            }}
          >
            Change / Delete Timetable
          </button>
        ) : null}
      </div>

      {/* Grid */}
      {hasData ? (
        <div className="glass" style={{
          borderRadius: "var(--radius-xl)",
          border: "1px solid var(--border-main)",
          padding: "2px"
        }}>
          {/* Header row */}
          <div style={{
            display: "grid",
            gridTemplateColumns: `80px repeat(${columns.length}, minmax(90px, 1fr))`,
            background: "var(--bg-surface)",
            borderBottom: "1px solid var(--border-main)",
            position: "sticky",
            top: 0,
            zIndex: 20,
            minWidth: `${80 + columns.length * 90}px`
          }}>
            <div style={{ padding: "16px", borderRight: "1px solid var(--border-main)" }} />
            {columns.map((col, i) => {
              const isBreak = col.toLowerCase().startsWith("b");
              let colTime = null;

              // Determine which day's timing to show in the header
              const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
              const todayName = dayNames[new Date().getDay()];
              const isFriday = todayName === "Fri";
              
              // If it's Friday, prioritize showing Friday timings in the header
              const checkDays = isFriday ? ["Fri", "Mon"] : ["Mon", "Tue", "Wed", "Thu", "Fri"];

              for (const d of checkDays) {
                const t = schedule?.[d]?.[col]?.time;
                if (t) { colTime = t; break; }
              }
              return (
                <div key={i} style={{
                  padding: "12px 6px",
                  textAlign: "center",
                  borderRight: i < columns.length - 1 ? "1px solid var(--border-main)" : "none",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "3px"
                }}>
                  <span style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: isBreak ? "var(--text-muted)" : "var(--text-main)"
                  }}>
                    {isBreak ? "BREAK" : `P${col}`}
                  </span>
                  {colTime && (
                    <span style={{ fontSize: "9px", color: "var(--text-muted)", fontWeight: 600, whiteSpace: "nowrap" }}>
                      {colTime}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Day rows */}
          <div style={{ minWidth: `${80 + columns.length * 90}px` }}>
            {DAYS.map((day, dayIdx) => (
              <div key={day} style={{
                display: "grid",
                gridTemplateColumns: `80px repeat(${columns.length}, minmax(90px, 1fr))`,
                borderBottom: dayIdx < DAYS.length - 1 ? "1px solid var(--border-main)" : "none",
                minHeight: "100px"
              }}>
                <div style={{
                  padding: "12px",
                  fontSize: "14px",
                  fontWeight: 700,
                  color: "var(--text-main)",
                  borderRight: "1px solid var(--border-main)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "2px"
                }}>
                  <span>{day}</span>
                  <span style={{ fontSize: "9px", color: "var(--text-muted)", fontWeight: 600 }}>
                    {isTeacher ? FULL_DAYS[day] : FULL_DAYS[day].slice(3)}
                  </span>
                  {isTeacher && (
                    <span style={{ fontSize: "9px", color: "var(--text-dim)", fontWeight: 800, marginTop: "2px" }}>
                      Load {getDailyTeachingLoad(day)}
                    </span>
                  )}
                </div>

                {isTeacher ? (teacherDayViews?.[day]?.blocks || []).map((block, colIdx) => {
                  const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                  const isToday = dayMap[new Date().getDay()] === day;
                  const sub = isToday
                    ? substitutions.find((s) => block.periods?.includes(String(s.period)))
                    : null;
                  const isBreak = block.kind === "break";
                  const isTeacherNonTeaching = block.kind !== "teaching" && block.kind !== "break" && block.kind !== "empty";
                  const meta = [block.room, block.group].filter(Boolean).join(" • ");

                  return (
                    <div
                      key={`${day}-${block.period}-${colIdx}`}
                      style={{
                        position: "relative",
                        borderRight: "1px solid var(--border-main)",
                        padding: "4px",
                        gridColumn: `span ${block.span || 1}`
                      }}
                    >
                      {block.kind !== "empty" && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          whileHover={{ scale: 1.02, zIndex: 10 }}
                          style={{
                            height: "100%",
                            minHeight: "88px",
                            background: sub ? "rgba(245, 158, 11, 0.05)" : "var(--primary-muted)",
                            border: sub ? "1px solid #f59e0b" : "1px solid var(--primary-muted)",
                            borderLeft: `4px solid ${sub ? "#f59e0b" : (isBreak || isTeacherNonTeaching ? "#f59e0b" : "var(--primary)")}`,
                            borderRadius: "var(--radius-md)",
                            padding: "10px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                            cursor: "pointer",
                            backdropFilter: "blur(4px)"
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                              {sub && (
                                <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "2px" }}>
                                  <RefreshCw size={10} color="#f59e0b" />
                                  <span style={{ fontSize: "9px", fontWeight: 800, color: "#f59e0b", textTransform: "uppercase" }}>Substitute</span>
                                </div>
                              )}
                              <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)", lineHeight: "1.2" }}>
                                {block.label}
                              </span>
                              {sub ? (
                                <span style={{ fontSize: "10px", color: "var(--text-dim)", fontStyle: "italic" }}>
                                  with {sub.substituteTeacherName}
                                </span>
                              ) : (
                                meta && (
                                  <span style={{ fontSize: "10px", color: "var(--text-dim)" }}>
                                    {meta}
                                  </span>
                                )
                              )}
                            </div>
                            <MoreHorizontal size={14} color="var(--text-muted)" />
                          </div>
                          {block.time && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11px", color: "var(--text-dim)", marginTop: "auto" }}>
                              <Clock size={12} /> {block.time}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </div>
                  );
                }) : columns.map((col, colIdx) => {
                  const item = schedule?.[day]?.[col];
                  const isBreak = col.toLowerCase().startsWith("b") || item?.sub?.toLowerCase() === "break";
                  const isFree = !item || !item.sub || item.sub.toLowerCase() === "free" || item.sub === "";
                  const isTeacherNonTeaching = isTeacher && item && !isFree && !isBreak && !(item?.class || item?.classCode);

                  // Check for substitution
                  const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
                  const isToday = dayMap[new Date().getDay()] === day;
                  
                  const sub = isToday ? substitutions.find(s => String(s.period) === String(col) && (viewTimetable?.classCode ? s.classCode === viewTimetable.classCode : (s.substituteTeacherId === auth.currentUser?.uid || s.originalTeacherId === auth.currentUser?.uid))) : null;

                  return (
                    <div key={colIdx} style={{
                      position: "relative",
                      borderRight: colIdx < columns.length - 1 ? "1px solid var(--border-main)" : "none",
                      padding: "4px"
                    }}>
                      {!isFree && item && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          whileHover={{ scale: 1.02, zIndex: 10 }}
                          style={{
                            height: "100%",
                            minHeight: "88px",
                            background: sub ? "rgba(245, 158, 11, 0.05)" : "var(--primary-muted)",
                            border: sub ? "1px solid #f59e0b" : "1px solid var(--primary-muted)",
                            borderLeft: `4px solid ${sub ? "#f59e0b" : (isBreak || isTeacherNonTeaching ? "#f59e0b" : "var(--primary)")}`,
                            borderRadius: "var(--radius-md)",
                            padding: "10px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "4px",
                            cursor: "pointer",
                            backdropFilter: "blur(4px)"
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                              {sub && (
                                <div style={{ display: "flex", alignItems: "center", gap: "4px", marginBottom: "2px" }}>
                                  <RefreshCw size={10} color="#f59e0b" />
                                  <span style={{ fontSize: "9px", fontWeight: 800, color: "#f59e0b", textTransform: "uppercase" }}>Substitute</span>
                                </div>
                              )}
                              <span style={{ fontSize: "13px", fontWeight: 700, color: "var(--text-main)", lineHeight: "1.2" }}>
                                {item.sub}
                              </span>
                              {sub ? (
                                <span style={{ fontSize: "10px", color: "var(--text-dim)", fontStyle: "italic" }}>
                                  with {sub.substituteTeacherName}
                                </span>
                              ) : (
                                (item.teacher || item.class) && (
                                  <span style={{ fontSize: "10px", color: "var(--text-dim)" }}>
                                    {[item.class, item.teacher].filter(Boolean).join(" • ")}
                                  </span>
                                )
                              )}
                            </div>
                            <MoreHorizontal size={14} color="var(--text-muted)" />
                          </div>
                          {item.time && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "11px", color: "var(--text-dim)", marginTop: "auto" }}>
                              <Clock size={12} /> {item.time}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="glass" style={{
          padding: "80px 20px",
          textAlign: "center",
          borderRadius: "var(--radius-xl)",
          color: "var(--text-muted)"
        }}>
          {isTeacher ? "Upload your timetable image to generate your teacher schedule." : "Your school admin hasn’t imported your class timetable yet."}
        </div>
      )}
    </div>
  );
}
