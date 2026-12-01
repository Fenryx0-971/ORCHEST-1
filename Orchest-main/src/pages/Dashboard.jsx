import { useState, useEffect } from "react";
import { db, encodeClassCode } from "../firebase";
import { addDoc, collection, collectionGroup, doc, onSnapshot, query, serverTimestamp, where, setDoc, deleteDoc, getDoc, getCountFromServer } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";
import Sidebar from "../components/Sidebar";
import UploadTimetable from "../components/UploadTimetable";
import TimetableView from "../components/TimetableView";
import Activities from "../components/Activities";
import Competitions from "../components/Competitions";
import Profile from "../components/Profile";
import AdminStudents from "../components/AdminStudents";
import AIBuddy from "../components/AIBuddy";
import Clubs from "../components/Clubs";
import GradesCalculator from "../components/GPACalculator";
import PomodoroTimer from "../components/PomodoroTimer";
import NotificationSystem from "../components/NotificationToast";
import { Sparkles, Bell, Calendar, CheckSquare, CheckCircle2, Clock, Sun, Moon, Megaphone, X, Check, PanelLeftClose, PanelLeftOpen, Users, Shield, RefreshCw } from "lucide-react";

export default function Dashboard({ user, profile, theme, toggleTheme }) {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showAttendanceHistory, setShowAttendanceHistory] = useState(false);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [timetable, setTimetable] = useState(null);
  const [activities, setActivities] = useState([]);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [globalAnnouncement, setGlobalAnnouncement] = useState(null);
  const [substitutions, setSubstitutions] = useState([]);
  const [adminStats, setAdminStats] = useState({ students: 0, teachers: 0, classTimetables: 0, subsToday: 0, sbqsToday: 0 });
  const [counselorStats, setCounselorStats] = useState({ clubs: 0, pendingApps: 0, announcements: 0 });

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "settings", "global_announcement"), (snap) => {
      if (snap.exists()) setGlobalAnnouncement(snap.data());
      else setGlobalAnnouncement(null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user || !profile) return;

    const today = new Date().toISOString().split("T")[0];

    if (profile.role === "admin") {
      setTimeout(() => setSubstitutions([]), 0);
      return;
    }

    if (profile.role === "student") {
      if (!profile.classCode) {
        setTimeout(() => setSubstitutions([]), 0);
        return;
      }
      const qStudent = query(
        collection(db, "substitutions"),
        where("date", "==", today),
        where("active", "==", true),
        where("classCode", "==", profile.classCode)
      );
      const unsub = onSnapshot(qStudent, (snap) => {
        setSubstitutions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      });
      return () => unsub();
    }

    if (profile.role === "teacher") {
      const qAsSub = query(
        collection(db, "substitutions"),
        where("date", "==", today),
        where("active", "==", true),
        where("substituteTeacherId", "==", user.uid)
      );
      const qAsOriginal = query(
        collection(db, "substitutions"),
        where("date", "==", today),
        where("active", "==", true),
        where("originalTeacherId", "==", user.uid)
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
    }

    setTimeout(() => setSubstitutions([]), 0);
  }, [user, profile]);

  useEffect(() => {
    if (!user || !profile) return;

    if (profile.role === "student") {
      if (!profile.classCode) return;

      const docId = encodeClassCode(profile.classCode);
      const unsub = onSnapshot(doc(db, "class_timetables", docId), (snap) => {
        if (snap.exists()) setTimetable(snap.data());
        else setTimetable(null);
      });
      return () => unsub();
    }

    if (profile.role === "admin" || profile.role === "student_counselor") {
      setTimeout(() => setTimetable(null), 0);
      return;
    }

    const unsub = onSnapshot(doc(db, "timetables", user.uid), (snap) => {
      if (snap.exists()) setTimetable(snap.data());
      else setTimetable(null);
    });
    return () => unsub();
  }, [user, profile]);

  useEffect(() => {
    if (!profile || profile.role !== "student_counselor") return;
    const run = async () => {
      try {
        const clubsSnap = await getCountFromServer(collection(db, "clubs"));
        const pendingSnap = await getCountFromServer(query(collection(db, "club_applications"), where("status", "==", "pending")));
        const annSnap = await getCountFromServer(collectionGroup(db, "announcements"));
        setCounselorStats({
          clubs: clubsSnap.data().count,
          pendingApps: pendingSnap.data().count,
          announcements: annSnap.data().count
        });
      } catch {
        setCounselorStats((prev) => ({ ...prev }));
      }
    };
    run();
  }, [profile]);

  useEffect(() => {
    if (!profile || profile.role !== "admin") return;
    const today = new Date().toISOString().split("T")[0];
    const run = async () => {
      try {
        const studentsSnap = await getCountFromServer(query(collection(db, "users"), where("role", "==", "student")));
        const teachersSnap = await getCountFromServer(query(collection(db, "users"), where("role", "==", "teacher")));
        const classTT = await getCountFromServer(collection(db, "class_timetables"));
        const subsSnap = await getCountFromServer(query(collection(db, "substitutions"), where("date", "==", today), where("active", "==", true)));
        const sbqSnap = await getCountFromServer(query(collection(db, "activities"), where("type", "==", "Quiz"), where("date", "==", today)));
        setAdminStats({
          students: studentsSnap.data().count,
          teachers: teachersSnap.data().count,
          classTimetables: classTT.data().count,
          subsToday: subsSnap.data().count,
          sbqsToday: sbqSnap.data().count
        });
      } catch {
        setAdminStats((prev) => ({ ...prev }));
      }
    };
    run();
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    
    const qPersonal = query(collection(db, "activities"), where("userId", "==", user.uid));
    const qSecondary = profile?.role === "student" && profile?.classCode
      ? query(collection(db, "activities"), where("classCode", "==", profile.classCode))
      : profile?.role === "teacher"
        ? query(collection(db, "activities"), where("teacherId", "==", user.uid))
        : null;

    let personal = [];
    let secondary = [];

    const publish = () => {
      const map = new Map();
      personal.forEach((item) => map.set(item.id, item));
      secondary.forEach((item) => map.set(item.id, item));
      setActivities(Array.from(map.values()).sort((a, b) => getTimeValue(b.createdAt) - getTimeValue(a.createdAt)));
    };

    const unsubPersonal = onSnapshot(qPersonal, (snapPersonal) => {
      personal = snapPersonal.docs.map(d => ({ id: d.id, ...d.data() }));
      publish();
    });

    const unsubSecondary = qSecondary
      ? onSnapshot(qSecondary, (snapSecondary) => {
          secondary = snapSecondary.docs.map(d => ({ id: d.id, ...d.data(), isClassTask: profile?.role === "student" }));
          publish();
        })
      : null;
    
    return () => {
      unsubPersonal();
      unsubSecondary?.();
    };
  }, [user, profile?.role, profile?.classCode]);

  useEffect(() => {
    if (!user || profile?.role !== "student") {
      setRecentNotifications([]);
      return;
    }

    const q = query(
      collection(db, "notifications"),
      where("userId", "==", user.uid)
    );

    const unsub = onSnapshot(q, (snap) => {
      setRecentNotifications(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((item) => item.type === "counselor_summon")
          .sort((a, b) => getTimeValue(b.createdAt) - getTimeValue(a.createdAt))
          .slice(0, 10)
      );
    });

    return () => unsub();
  }, [user, profile?.role]);

  // Unified hour parser: treats 1–6 as PM (13–18), 7–11 as AM, 12 as noon
  const parseHour = (h) => {
    if (h === 12) return 12;
    if (h >= 1 && h <= 6) return h + 12;
    return h;
  };

  const effectiveTimetable = profile?.role === "student" && !profile?.classCode ? null : timetable;

  // Get the next upcoming class from today's timetable
  const getNextClass = () => {
    if (!effectiveTimetable?.schedule || !effectiveTimetable?.columns) return null;
    const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const today = dayMap[new Date().getDay()];
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const daySchedule = effectiveTimetable.schedule[today];
    if (!daySchedule) return null;

    for (const col of effectiveTimetable.columns) {
      const item = daySchedule[col];
      if (!item || !item.time || item.sub === "Free" || item.sub === "Break") continue;

      const startStr = item.time.split("-")[0].trim();
      const [hRaw, mRaw] = startStr.split(":").map(Number);
      const startMins = parseHour(hRaw) * 60 + mRaw;

      if (startMins > nowMins) {
        return { sub: item.sub, teacher: item.teacher, time: item.time };
      }
    }
    return null;
  };

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "attendance"), where("uid", "==", user.uid));
    const unsub = onSnapshot(q, (snap) => {
      setAttendanceLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => b.timestamp - a.timestamp));
    });
    return () => unsub();
  }, [user]);

  const nextClass = getNextClass();

  const toTitleCase = (str) => {
    if (!str) return "";
    return str.toLowerCase().split(" ").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  };

  const renderContent = () => {
    switch (activeTab) {
      case "dashboard":
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            {profile?.role === "admin" ? (
              <AdminOverview adminStats={adminStats} setActiveTab={setActiveTab} />
            ) : profile?.role === "student_counselor" ? (
              <CounselorOverview counselorStats={counselorStats} setActiveTab={setActiveTab} />
            ) : profile?.role === "teacher" ? (
              <TeacherOverview profile={profile} substitutions={substitutions} />
            ) : (
              <Overview
                profile={profile}
                activities={activities}
                recentNotifications={recentNotifications}
                timetable={effectiveTimetable}
                nextClass={nextClass}
                setActiveTab={setActiveTab}
                setShowAttendanceHistory={setShowAttendanceHistory}
                attendanceCount={attendanceLogs.length}
                substitutions={substitutions}
              />
            )}
          </div>
        );
      case "my-classes":
        return (
          <div style={{ height: "100%", overflowY: "auto" }} className="custom-scrollbar">
            <TeacherClasses profile={profile} />
          </div>
        );
      case "teacher-timetable":
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            {timetable
              ? <TimetableView timetable={timetable} userRole={profile?.role} onReset={() => setTimetable(null)} />
              : <UploadTimetable />}
          </div>
        );
      case "assignments":
        return (
          <div style={{ height: "100%", overflowY: "auto" }} className="custom-scrollbar">
            <Activities activities={activities} isTeacher={true} profile={profile} />
          </div>
        );
      case "competitions":
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <Competitions profile={profile} user={user} />
          </div>
        );
      case "timetable":
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            {profile?.role === "student" ? (
              effectiveTimetable ? (
                <TimetableView timetable={effectiveTimetable} userRole={profile?.role} onReset={() => setTimetable(null)} />
              ) : (
                <div className="glass flex-center" style={{ padding: "60px", borderRadius: "var(--radius-xl)", color: "var(--text-dim)", flexDirection: "column", gap: "12px" }}>
                  <Calendar size={34} color="var(--text-muted)" />
                  <div style={{ fontWeight: 800, color: "var(--text-main)" }}>Timetable not uploaded yet</div>
                  <div style={{ fontSize: "13px", textAlign: "center", maxWidth: "420px" }}>
                    Your school admin hasn’t imported your class timetable yet.
                  </div>
                </div>
              )
            ) : (
              timetable ? (
                <TimetableView timetable={timetable} userRole={profile?.role} onReset={() => setTimetable(null)} />
              ) : profile?.role === "teacher" ? (
                <UploadTimetable />
              ) : (
                <div className="glass flex-center" style={{ padding: "60px", borderRadius: "var(--radius-xl)", color: "var(--text-dim)", flexDirection: "column", gap: "12px" }}>
                  <Calendar size={34} color="var(--text-muted)" />
                  <div style={{ fontWeight: 800, color: "var(--text-main)" }}>Timetable not available</div>
                </div>
              )
            )}
          </div>
        );
      case "activities": 
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <Activities activities={activities} profile={profile} />
          </div>
        );
      case "gpa": 
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <GradesCalculator timetable={timetable} />
          </div>
        );
      case "pomodoro": 
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <PomodoroTimer />
          </div>
        );
      case "profile": 
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <Profile user={user} profile={profile} />
          </div>
        );
      case "admin": 
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <AdminStudents />
          </div>
        );
      case "clubs":
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <Clubs user={user} profile={profile} />
          </div>
        );
      case "cohort":
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            {profile?.role === "student_counselor" ? (
              <CounselorCohort profile={profile} />
            ) : (
              <div className="glass flex-center" style={{ padding: "60px", borderRadius: "var(--radius-xl)", color: "var(--text-dim)", flexDirection: "column", gap: "12px" }}>
                <Users size={34} color="var(--text-muted)" />
                <div style={{ fontWeight: 800, color: "var(--text-main)" }}>Cohort not available</div>
              </div>
            )}
          </div>
        );
      case "ai-buddy":
        return <AIBuddy profile={profile} user={user} />;
      default: return (
        <div style={{ height: "100%", overflowY: "auto" }} className="custom-scrollbar">
          <Overview
            profile={profile}
            activities={activities}
            recentNotifications={recentNotifications}
            timetable={timetable}
            nextClass={nextClass}
            setActiveTab={setActiveTab}
            setShowAttendanceHistory={setShowAttendanceHistory}
            attendanceCount={attendanceLogs.length}
          />
        </div>
      );
    }
  };

  return (
    <div style={{ 
      display: "flex", 
      minHeight: "100vh", 
      background: "var(--bg-main)", 
      overflowX: "clip" // ← CHANGED: was "hidden", clip doesn't create a new stacking context
    }}>
      <Sidebar 
        active={activeTab} 
        setActive={setActiveTab} 
        profile={profile} 
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
      />

      <main style={{
        flex: 1,
        padding: "40px",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        overflowY: "auto",
        position: "relative",
        transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)"
      }}>
        {/* Top Header */}
        <header style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "40px",
          gap: "20px",
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "var(--bg-main)",
          padding: "10px 0"
        }}>
          <div>
            <h2 style={{ fontSize: "28px", fontWeight: 700, color: "var(--text-main)" }}>
              {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}
            </h2>
            <p style={{ color: "var(--text-dim)", fontSize: "14px", marginTop: "4px" }}>
              Welcome back, {toTitleCase(profile?.name?.split(" ")[0]) || "Student"}!
            </p>
          </div>

          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <button
              onClick={toggleTheme}
              className="glass flex-center"
              style={{ width: "40px", height: "40px", borderRadius: "var(--radius-md)" }}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button className="glass flex-center" style={{ width: "40px", height: "40px", borderRadius: "var(--radius-md)" }}>
              <Bell size={18} />
            </button>
          </div>
        </header>

        {/* Global Announcement Banner */}
        <AnimatePresence>
          {globalAnnouncement && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="glass"
              style={{
                marginBottom: "32px",
                padding: "20px 24px",
                borderRadius: "var(--radius-lg)",
                borderLeft: `4px solid ${globalAnnouncement.isHighPriority ? "var(--error)" : "var(--primary)"}`,
                background: globalAnnouncement.isHighPriority ? "rgba(239, 68, 68, 0.1)" : "var(--primary-muted)",
                display: "flex",
                alignItems: "center",
                gap: "16px",
                boxShadow: globalAnnouncement.isHighPriority ? "0 0 20px rgba(239, 68, 68, 0.2)" : "none",
                animation: globalAnnouncement.isHighPriority ? "pulse-red 2s infinite" : "none"
              }}
            >
              <style>{`
                @keyframes pulse-red {
                  0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4); }
                  70% { box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); }
                  100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
                }
              `}</style>
              <Megaphone size={20} color={globalAnnouncement.isHighPriority ? "var(--error)" : "var(--primary)"} />
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: globalAnnouncement.isHighPriority ? "var(--error)" : "var(--primary)", textTransform: "uppercase", display: "block", marginBottom: "2px" }}>
                  {globalAnnouncement.isHighPriority ? "Urgent Announcement" : "Announcement"}
                </span>
                <p style={{ fontSize: "14px", color: "var(--text-main)", fontWeight: 500 }}>
                  {globalAnnouncement.text}
                </p>
              </div>
              <button 
                onClick={async () => {
                  if (profile?.role === "admin") {
                    await deleteDoc(doc(db, "settings", "global_announcement"));
                  } else {
                    setGlobalAnnouncement(null);
                  }
                }}
                style={{ background: "none", border: "none", color: "var(--text-dim)", cursor: "pointer", padding: "4px" }}
              >
                <X size={18} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content Area */}
        <div style={{ flex: 1, minHeight: 0 }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              style={{ height: "100%" }}
            >
              {renderContent()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <NotificationSystem
        schedule={effectiveTimetable?.schedule}
        columns={effectiveTimetable?.columns}
        activities={activities}
        profile={profile}
      />

      {/* Attendance History Modal */}
      <AnimatePresence>
        {showAttendanceHistory && (
          <div className="flex-center" style={{
            position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.85)", zIndex: 200, padding: "20px", backdropFilter: "blur(8px)"
          }}>
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="glass" 
              style={{ 
                padding: "32px", borderRadius: "var(--radius-xl)", maxWidth: "800px", width: "100%", maxHeight: "90vh", display: "flex", flexDirection: "column" 
              }}
            >
              <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "32px" }}>
                <div>
                  <h3 style={{ fontSize: "24px", fontWeight: 700, display: "flex", alignItems: "center", gap: "12px" }}>
                    <CheckCircle2 color="var(--success)" size={24} /> Attendance Records
                  </h3>
                  <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>View your check-in history for classes</p>
                </div>
                <button 
                  onClick={() => setShowAttendanceHistory(false)}
                  className="glass flex-center"
                  style={{ width: "40px", height: "40px", borderRadius: "50%", color: "var(--text-dim)" }}
                >
                  <X size={20} />
                </button>
              </header>

              <div className="custom-scrollbar" style={{ flex: 1, overflowY: "auto", paddingRight: "10px" }}>
                {attendanceLogs.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "60px 0", color: "var(--text-muted)" }}>
                    No attendance records found. Start checking in to your classes!
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                    {attendanceLogs.map((log, i) => (
                      <div key={i} className="glass" style={{ padding: "16px 20px", borderRadius: "var(--radius-lg)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                          <div className="flex-center" style={{ width: "44px", height: "44px", borderRadius: "12px", background: "rgba(16, 185, 129, 0.1)", color: "var(--success)" }}>
                            <Check size={20} strokeWidth={3} />
                          </div>
                          <div>
                            <p style={{ fontWeight: 700, fontSize: "15px" }}>{log.subject}</p>
                            <p style={{ fontSize: "12px", color: "var(--text-dim)" }}>{log.time}</p>
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <p style={{ fontSize: "14px", fontWeight: 600 }}>{log.date}</p>
                          <p style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Verified</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ marginTop: "32px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                <div className="glass" style={{ padding: "16px", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                  <p style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700, marginBottom: "4px" }}>Weekly Total</p>
                  <p style={{ fontSize: "20px", fontWeight: 800 }}>{attendanceLogs.filter(l => {
                    const d = new Date(l.date);
                    const weekAgo = new Date();
                    weekAgo.setDate(weekAgo.getDate() - 7);
                    return d > weekAgo;
                  }).length}</p>
                </div>
                <div className="glass" style={{ padding: "16px", borderRadius: "var(--radius-lg)", textAlign: "center" }}>
                  <p style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700, marginBottom: "4px" }}>Monthly Total</p>
                  <p style={{ fontSize: "20px", fontWeight: 800 }}>{attendanceLogs.filter(l => {
                    const d = new Date(l.date);
                    const monthAgo = new Date();
                    monthAgo.setMonth(monthAgo.getMonth() - 1);
                    return d > monthAgo;
                  }).length}</p>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Unified hour parser (shared logic) ──────────────────────────────────────
function parseHour(h) {
  if (h === 12) return 12;
  if (h >= 1 && h <= 6) return h + 12;
  return h;
}

function getTimeValue(value) {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function Overview({ profile, activities, recentNotifications = [], timetable, nextClass, setActiveTab, setShowAttendanceHistory, attendanceCount, substitutions = [] }) {
  const [now, setNow] = useState(new Date());
  const [checkedIn, setCheckedIn] = useState(false);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  const profileUid = profile?.uid || profile?.id;
  const currentSub = substitutions.find(s => s.classCode === profile?.classCode);

  const getCurrentClass = () => {
    if (!timetable?.schedule || !timetable?.columns) return null;

    const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const todayKey = dayMap[now.getDay()];
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const todaySchedule = timetable.schedule[todayKey];
    if (!todaySchedule) return null;

    for (const col of timetable.columns) {
      const item = todaySchedule[col];
      if (!item || !item.time || item.sub === "Free" || item.sub === "Break") continue;

      const [startStr, endStr] = item.time.split("-").map(s => s.trim());
      const [shRaw, smRaw] = startStr.split(":").map(Number);
      const [ehRaw, emRaw] = endStr.split(":").map(Number);

      const startMins = parseHour(shRaw) * 60 + smRaw;
      const endMins = parseHour(ehRaw) * 60 + emRaw;

      if (nowMins >= startMins && nowMins <= endMins) {
        return { sub: item.sub, teacher: item.teacher, time: item.time };
      }
    }
    return null;
  };

  const currentClass = getCurrentClass();
  const currentClassSub = currentClass?.sub || "";
  const checkedInDisplay = currentClassSub ? checkedIn : false;
  const recentItems = [
    ...activities.map((act) => ({
      id: `activity-${act.id}`,
      text: act.title || "Untitled task",
      tag: "Active task",
      createdAt: act.createdAt,
    })),
    ...recentNotifications.map((item) => ({
      id: `notification-${item.id}`,
      text: item.body || item.title || "Counselor summons",
      tag: "Counselor summon",
      createdAt: item.createdAt,
    })),
  ]
    .sort((a, b) => getTimeValue(b.createdAt) - getTimeValue(a.createdAt))
    .slice(0, 3);

  useEffect(() => {
    if (!currentClassSub || !profileUid) return;

    const today = new Date().toISOString().split("T")[0];
    const checkId = `${profileUid}_${today}_${currentClassSub}`;

    const checkStatus = async () => {
      try {
        const snap = await getDoc(doc(db, "attendance", checkId));
        setCheckedIn(snap.exists());
      } catch (err) {
        console.error("Error checking attendance status:", err);
      }
    };

    checkStatus();
  }, [currentClassSub, profileUid]);

  const handleCheckIn = async () => {
    if (!currentClass || !profileUid) return;

    setChecking(true);
    try {
      const today = new Date().toISOString().split("T")[0];
      const checkId = `${profileUid}_${today}_${currentClass.sub}`;

      await setDoc(doc(db, "attendance", checkId), {
        uid: profileUid,
        userName: profile.name,
        subject: currentClass.sub,
        time: currentClass.time,
        date: today,
        timestamp: new Date().toISOString()
      });

      setCheckedIn(true);
      alert(`Successfully checked into ${currentClass.sub}!`);
    } catch (e) {
      console.error("Check-in error:", e);
      alert("Failed to check in. Please try again.");
    }
    setChecking(false);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* Quick Stats */}
      <div className="grid-auto">
        <StatCard
          icon={<Clock color="var(--primary)" />}
          label="Next Class"
          value={nextClass ? nextClass.sub : "No class today"}
          sub={nextClass ? (nextClass.teacher ? `with ${nextClass.teacher} • ${nextClass.time}` : nextClass.time) : timetable ? "You're all done!" : "Timetable not uploaded yet"}
        />
        <StatCard
          icon={<CheckCircle2 color="var(--success)" />}
          label="Attendance"
          value={attendanceCount}
          sub="Lessons attended"
          onClick={() => setShowAttendanceHistory(true)}
        />
        <StatCard
          icon={<Calendar color="var(--accent)" />}
          label="Activities"
          value={activities.length}
          sub="Total tasks"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "32px" }}>
        {/* Main Feed */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
            <h3 style={{ marginBottom: "20px", fontSize: "18px" }}>Recent Activity</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {recentItems.map((item) => (
                <div key={item.id} style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: item.tag === "Counselor summon" ? "#f59e0b" : "var(--primary)" }} />
                  <span style={{ fontSize: "14px", flex: 1 }}>{item.text}</span>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{item.tag}</span>
                </div>
              ))}
              {recentItems.length === 0 && (
                <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>No recent activity.</p>
              )}
            </div>
          </section>
        </div>

        {/* Sidebar Widgets */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          {/* ── Live Attendance Widget ── */}
          <section
            className="glass"
            style={{
              padding: "24px",
              borderRadius: "var(--radius-lg)",
              border: currentClass ? "1px solid var(--primary-muted)" : "1px solid var(--border-main)",
              background: currentClass ? "linear-gradient(135deg, var(--primary-muted), transparent)" : "transparent"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
              <CheckCircle2 size={20} color={currentClass ? "var(--primary)" : "var(--text-muted)"} />
              <h3 style={{ fontSize: "16px" }}>Live Attendance</h3>
            </div>

            {currentClass ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {currentSub && (
                  <div className="glass" style={{ padding: "12px", borderRadius: "8px", border: "1px solid #f59e0b", background: "rgba(245, 158, 11, 0.05)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <RefreshCw size={14} color="#f59e0b" />
                      <span style={{ fontSize: "11px", fontWeight: 800, color: "#f59e0b", textTransform: "uppercase" }}>Teacher Substitute</span>
                    </div>
                    <p style={{ fontSize: "13px", fontWeight: 600 }}>{currentSub.substituteTeacherName}</p>
                    <p style={{ fontSize: "11px", color: "var(--text-dim)" }}>Replacing {currentSub.originalTeacherName}</p>
                  </div>
                )}
                <div>
                  <p style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700, marginBottom: "4px" }}>
                    Current Class
                  </p>
                  <p style={{ fontSize: "15px", fontWeight: 600 }}>{currentClass.sub}</p>
                  <p style={{ fontSize: "12px", color: "var(--text-dim)" }}>
                    {currentSub ? "Substitute Session" : (currentClass.teacher ? `with ${currentClass.teacher}` : "Current Lesson")}
                  </p>
                  <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>{currentClass.time}</p>
                </div>

                {checkedInDisplay ? (
                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    color: "var(--success)",
                    background: "rgba(16, 185, 129, 0.1)",
                    padding: "10px",
                    borderRadius: "8px",
                    fontSize: "13px",
                    fontWeight: 600
                  }}>
                    <Check size={16} /> Marked Present
                  </div>
                ) : (
                  <button
                    disabled={checking}
                    onClick={handleCheckIn}
                    style={{
                      background: "var(--primary)",
                      color: "white",
                      padding: "12px",
                      borderRadius: "var(--radius-md)",
                      fontSize: "14px",
                      fontWeight: 700,
                      width: "100%",
                      cursor: "pointer",
                      boxShadow: "0 4px 12px var(--primary-glow)",
                      border: "none",
                      opacity: checking ? 0.7 : 1
                    }}
                  >
                    {checking ? "Verifying..." : "Check-in Now"}
                  </button>
                )}
              </div>
            ) : (
              <p style={{ fontSize: "13px", color: "var(--text-dim)", lineHeight: "1.6" }}>
                No active class right now. Check-in will be available when your next lesson starts.
              </p>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}

function TeacherOverview({ profile, substitutions = [] }) {
  const today = new Date().toISOString().split("T")[0];
  const mySubs = substitutions.filter(s =>
    s.date === today && (s.substituteTeacherId === profile?.id || s.originalTeacherId === profile?.id)
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      <div className="grid-auto">
        <StatCard
          icon={<Users color="var(--primary)" />}
          label="My Classes"
          value={profile?.assignedClasses?.length || 0}
          sub="Classes you teach"
        />
        <StatCard
          icon={<CheckCircle2 color="var(--success)" />}
          label="Total Tasks"
          value="—"
          sub="Posted to classes"
        />
        <StatCard
          icon={<Calendar color="var(--accent)" />}
          label="Next Session"
          value="—"
          sub="Check your schedule"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "32px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
            <h3 style={{ marginBottom: "20px", fontSize: "18px" }}>Your Assigned Classes</h3>
            {profile?.assignedClasses?.length > 0 ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "16px" }}>
                {profile.assignedClasses.map(c => (
                  <div key={c} className="glass" style={{ padding: "16px", textAlign: "center", borderRadius: "var(--radius-md)", border: "1px solid var(--border-main)" }}>
                    <div style={{ fontSize: "16px", fontWeight: 700, marginBottom: "4px" }}>{c}</div>
                    <div style={{ fontSize: "10px", color: "var(--text-dim)", textTransform: "uppercase" }}>Active</div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>No classes assigned yet. Ask the admin to assign classes to your account.</p>
            )}
          </section>

          <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
            <h3 style={{ marginBottom: "16px", fontSize: "18px" }}>Today’s Substitutions</h3>
            {mySubs.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {mySubs.map(s => (
                  <div key={s.id} className="glass" style={{ padding: "14px", borderRadius: "14px", border: "1px solid rgba(245, 158, 11, 0.25)", background: "rgba(245, 158, 11, 0.08)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                      <div style={{ fontWeight: 900 }}>{s.classCode}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-dim)", fontWeight: 800 }}>Period {s.period}</div>
                    </div>
                    <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>
                      {s.substituteTeacherId === profile?.id ? `You are substituting for ${s.originalTeacherName}` : `${s.substituteTeacherName} is substituting for you`}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ color: "var(--text-dim)", fontSize: "14px" }}>No substitutions today.</div>
            )}
          </section>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <section
            className="glass"
            style={{
              padding: "24px",
              borderRadius: "var(--radius-lg)",
              background: "linear-gradient(135deg, var(--primary-muted), transparent)"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
              <Shield size={20} color="var(--primary)" />
              <h3 style={{ fontSize: "16px" }}>Faculty Support</h3>
            </div>
            <p style={{ fontSize: "13px", color: "var(--text-dim)", lineHeight: "1.6" }}>
              Need help managing your timetable or posting assignments? Our AI Buddy is available to help.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function AdminOverview({ adminStats, setActiveTab }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      <div className="grid-auto">
        <StatCard icon={<Users color="var(--primary)" />} label="Students" value={adminStats.students} sub="Total accounts" />
        <StatCard icon={<Users color="var(--success)" />} label="Teachers" value={adminStats.teachers} sub="Total accounts" />
        <StatCard icon={<Calendar color="var(--accent)" />} label="Class Timetables" value={adminStats.classTimetables} sub="Imported classes" />
        <StatCard icon={<RefreshCw color="#f59e0b" />} label="Today Substitutions" value={adminStats.subsToday} sub="Active today" />
        <StatCard icon={<CheckSquare color="#f59e0b" />} label="Today SBQs" value={adminStats.sbqsToday} sub="Quizzes created" />
      </div>

      <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
        <h3 style={{ marginBottom: "10px", fontSize: "18px" }}>Quick Actions</h3>
        <p style={{ color: "var(--text-dim)", fontSize: "13px", marginBottom: "18px" }}>
          Manage students, teachers, timetables, substitutions, and announcements from the Admin Panel.
        </p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <button onClick={() => setActiveTab("admin")} style={{ background: "var(--primary)", color: "white", padding: "10px 14px", borderRadius: "12px", fontWeight: 800, fontSize: "12px", border: "none" }}>
            Open Admin Panel
          </button>
        </div>
      </section>
    </div>
  );
}

function CounselorOverview({ counselorStats, setActiveTab }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      <div className="grid-auto">
        <StatCard icon={<Users color="var(--primary)" />} label="Clubs" value={counselorStats.clubs} sub="Total clubs" />
        <StatCard icon={<CheckSquare color="#f59e0b" />} label="Pending Apps" value={counselorStats.pendingApps} sub="Waiting review" />
        <StatCard icon={<Megaphone color="var(--accent)" />} label="Announcements" value={counselorStats.announcements} sub="Total posted" />
      </div>

      <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
        <h3 style={{ marginBottom: "10px", fontSize: "18px" }}>Quick Actions</h3>
        <p style={{ color: "var(--text-dim)", fontSize: "13px", marginBottom: "18px" }}>
          Manage clubs, review applications, and publish announcements.
        </p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <button onClick={() => setActiveTab("clubs")} style={{ background: "var(--primary)", color: "white", padding: "10px 14px", borderRadius: "12px", fontWeight: 800, fontSize: "12px", border: "none" }}>
            Open Clubs
          </button>
        </div>
      </section>
    </div>
  );
}

function CounselorCohort({ profile }) {
  const assigned = Array.isArray(profile?.assignedClasses) ? profile.assignedClasses.filter(Boolean) : [];
  const assignedKey = assigned.join("|");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [studentsByClass, setStudentsByClass] = useState({});
  const [sendingId, setSendingId] = useState(null);

  useEffect(() => {
    if (!assigned.length) {
      setStudentsByClass({});
      setError("");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    const chunks = [];
    for (let i = 0; i < assigned.length; i += 10) chunks.push(assigned.slice(i, i + 10));

    const docsByChunk = new Map();
    const unsubs = chunks.map((chunk, idx) => {
      const q = query(collection(db, "users"), where("role", "==", "student"), where("classCode", "in", chunk));
      return onSnapshot(
        q,
        (snap) => {
          docsByChunk.set(
            idx,
            snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          );

          const merged = new Map();
          for (const list of docsByChunk.values()) {
            for (const item of list) merged.set(item.id, item);
          }

          const grouped = {};
          for (const item of merged.values()) {
            const classCode = item.classCode || "Unassigned";
            if (!grouped[classCode]) grouped[classCode] = [];
            grouped[classCode].push(item);
          }

          Object.keys(grouped).forEach((k) => {
            grouped[k].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
          });

          setStudentsByClass(grouped);
          setLoading(false);
        },
        (e) => {
          setError(e?.message || "Failed to load cohort.");
          setLoading(false);
        }
      );
    });

    return () => unsubs.forEach((u) => u());
  }, [assignedKey]);

  const sendSummon = async (student) => {
    if (!student?.id) return;
    setSendingId(student.id);
    try {
      await addDoc(collection(db, "notifications"), {
        userId: student.id,
        title: "Counselor Summons",
        body: `Please report to Counselor ${profile?.name || ""}'s office during break or your free period.`,
        type: "counselor_summon",
        createdAt: serverTimestamp(),
        read: false,
      });
      alert("Summon sent.");
    } catch (e) {
      alert(e?.message || "Failed to send summon.");
    } finally {
      setSendingId(null);
    }
  };

  const classCodes = Object.keys(studentsByClass).sort((a, b) => a.localeCompare(b));

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Cohort Tracking</h3>
          <p style={{ fontSize: "13px", color: "var(--text-dim)" }}>
            Assigned classes: {assigned.length ? assigned.join(", ") : "None"}
          </p>
        </div>
      </div>

      {!assigned.length && (
        <div className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)", color: "var(--text-dim)" }}>
          No classes assigned yet. Ask the admin to assign classes to your counselor account.
        </div>
      )}

      {error && (
        <div className="glass" style={{ padding: "16px 18px", borderRadius: "var(--radius-lg)", border: "1px solid rgba(239,68,68,0.4)", color: "var(--text-main)" }}>
          {error}
        </div>
      )}

      {loading && (
        <div className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)", color: "var(--text-dim)" }}>
          Loading students...
        </div>
      )}

      {!loading && assigned.length > 0 && classCodes.length === 0 && !error && (
        <div className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)", color: "var(--text-dim)" }}>
          No students found in your assigned classes.
        </div>
      )}

      {!loading && classCodes.map((code) => (
        <div key={code} className="glass" style={{ padding: "18px", borderRadius: "var(--radius-lg)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", gap: "12px", flexWrap: "wrap" }}>
            <div style={{ fontSize: "14px", fontWeight: 900 }}>{code}</div>
            <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>{studentsByClass[code].length} students</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {studentsByClass[code].map((s) => (
              <div key={s.id} className="glass" style={{ padding: "12px 14px", borderRadius: "14px", border: "1px solid var(--border-main)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <div style={{ fontWeight: 800, fontSize: "13px" }}>{s.name || "Student"}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>{s.email || ""}</div>
                </div>
                <button
                  onClick={() => sendSummon(s)}
                  disabled={sendingId === s.id}
                  style={{ background: "var(--primary)", color: "white", padding: "10px 12px", borderRadius: "12px", fontWeight: 900, fontSize: "12px", border: "none", opacity: sendingId === s.id ? 0.7 : 1 }}
                >
                  {sendingId === s.id ? "Sending..." : "Call to Office"}
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const SCHOOL_CLASSES = {
  boys: {
    "12": ["A12[ASP]/1", "A12[ENI]/1", "A12[ENI]/2", "A12[ENI]/3", "A12[ENI]/4", "A12[ENI]/5", "A12[CAI]/1", "A12[CAI]/2", "A12[AET] [AMT]/1"],
    "11": ["A11[ASP]/1", "A11[ENE]/1", "A11[ENE]/2", "A11[ENE]/3", "A11[ENM]/1", "A11[ENM]/2", "A11[CAI]/1", "A11[CAI]/2", "A11[AER] [AMT]/1"],
    "10": ["A10[ASP]/1", "A10[ENI]/1", "A10[ENI]/2", "A10[ENI]/3", "A10[ENI]/4", "A10[ENI]/5", "A10[ENI]/6", "A10[ENI]/7", "A10[CAI]/1", "A10[CAI]/2", "A10[AET] [AMT]/1", "A10[AMT]/1"],
    "9": ["A09[ASP]/1", "A09[ADV]/1", "A09[ADV]/2", "A09[ADV]/3", "A09[ADV]/4", "A09[ADV]/5", "A09[ADV]/6", "A09[ADV]/7", "A09[ADV]/8", "A09[ADV]/9", "A09[ADV]/10"]
  },
  girls: {
    "12": ["A12[ASP]/51", "A12[ENI]/51", "A12[ENI]/52", "A12[ENI]/53", "A12[CAI]/51", "A12[CAI][ENI]/51", "A12[AHS]/51", "A12[AHS]/52", "A12[AHS]/53", "A12[AHS]/54", "A12[AET]/51"],
    "11": ["A11[ASP]/51", "A11[ENE]/51", "A11[ENE]/52", "A11[ENC]/51", "A11[ENC]/52", "A11[CAI]/51", "A11[AHS]/51", "A11[AHS]/52", "A11[AHS][CAI]/51[AHS]", "A11[AHS][CAI]/51[CAI]", "A11[AEL]/51"],
    "10": ["A10[ASP]/51", "A10[ENI]/51", "A10[ENI]/52", "A10[ENI]/53", "A10[CAI]/51", "A10[AHS]/51", "A10[AHS]/52", "A10[AHS][ENI]/51", "A10[AET]/51"],
    "9": ["A09[ASP]/51", "A09[ADV]/51", "A09[ADV]/52", "A09[ADV]/53", "A09[ADV]/54", "A09[ADV]/55", "A09[ADV]/56", "A09[ADV]/57", "A09[ADV]/58", "A09[ADV]/59", "A09[ADV]/60", "A09[ADV]/61", "A09[ADV]/62"]
  }
};

function TeacherClasses({ profile }) {
  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ fontSize: "20px", fontWeight: 700 }}>My Assigned Classes</h3>
      </div>

      <div className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
        {profile?.assignedClasses?.length ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "12px" }}>
            {profile.assignedClasses.map((c) => (
              <div
                key={c}
                className="glass"
                style={{
                  padding: "16px",
                  borderRadius: "var(--radius-md)",
                  border: "1px solid var(--border-main)",
                  background: "rgba(255,255,255,0.02)",
                  color: "var(--text-main)",
                  fontWeight: 700,
                  fontSize: "14px",
                  textAlign: "center",
                }}
              >
                {c}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ color: "var(--text-dim)", fontSize: "14px" }}>
            No classes assigned yet. Ask the admin to assign classes to your account.
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sub, onClick }) {
  return (
    <motion.div
      whileHover={{ y: -5 }}
      onClick={onClick}
      className="glass"
      style={{ 
        padding: "24px", 
        borderRadius: "var(--radius-lg)",
        cursor: onClick ? "pointer" : "default"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
        <div className="flex-center" style={{
          width: "32px",
          height: "32px",
          borderRadius: "8px",
          background: "rgba(255,255,255,0.05)"
        }}>
          {icon}
        </div>
        <span style={{ fontSize: "13px", color: "var(--text-dim)", fontWeight: 500 }}>{label}</span>
      </div>
      <div style={{ fontSize: "24px", fontWeight: 700, marginBottom: "4px" }}>{value}</div>
      <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{sub}</div>
    </motion.div>
  );
}
