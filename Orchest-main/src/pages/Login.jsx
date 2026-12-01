import { useState, useEffect } from "react";
import { auth, db } from "../firebase";
import { collection, doc, onSnapshot, query, where, setDoc, getDoc } from "firebase/firestore";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { motion, AnimatePresence } from "framer-motion";
import Sidebar from "../components/Sidebar";
import UploadTimetable from "../components/UploadTimetable";
import TimetableView from "../components/TimetableView";
import Activities from "../components/Activities";
import Profile from "../components/Profile";
import AdminStudents from "../components/AdminStudents";
import Competitions from "../components/Competitions";
import GradesCalculator from "../components/GPACalculator";
import PomodoroTimer from "../components/PomodoroTimer";
import NotificationSystem from "../components/NotificationToast";
import { Sparkles, Bell, Calendar, CheckCircle2, Clock, Sun, Moon, Megaphone, X, Check, Mail, Lock, LogIn, UserPlus, User, ArrowRight, Loader2, ShieldCheck } from "lucide-react";

export default function Dashboard({ user, profile, theme, toggleTheme }) {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [timetable, setTimetable] = useState(null);
  const [activities, setActivities] = useState([]);
  const [globalAnnouncement, setGlobalAnnouncement] = useState(null);

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("student"); // "student" or "teacher"
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    
    console.log(`[AUTH] Starting ${isLogin ? 'Sign In' : 'Sign Up'} for:`, email);

    try {
      if (isLogin) {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        console.log("[AUTH] Sign In Success:", userCredential.user.uid);

      } else {
        console.log("[AUTH] Creating new user...");
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        console.log("[AUTH] User Created:", userCredential.user.uid);
        
        const normalizedName = (fullName || "").trim();
        const normalizedRole = role === "teacher" ? "teacher" : "student";

        console.log("[AUTH] Updating Profile name to:", normalizedName);
        await updateProfile(userCredential.user, { displayName: normalizedName });
        
        console.log("[AUTH] Creating Firestore record...");
        try {
          await setDoc(doc(db, "users", userCredential.user.uid), {
            name: normalizedName,
            email: email,
            role: normalizedRole,
            status: "active",
            createdAt: new Date().toISOString(),
            profileComplete: false
          });
          console.log("[AUTH] Firestore record created successfully");
        } catch (firestoreErr) {
          console.error("[AUTH] Firestore user doc create failed:", firestoreErr?.code, firestoreErr?.message);
        }

      }
    } catch (err) {
      console.error("[AUTH] Error:", err.code, err.message);
      setAuthError(err.message.replace("Firebase: ", ""));
    }
    setAuthLoading(false);
  };

  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(doc(db, "settings", "global_announcement"), (snap) => {
      if (snap.exists()) setGlobalAnnouncement(snap.data());
    }, () => {});
    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (profile?.role === "student" && profile?.classCode) {
      const docId = encodeURIComponent(profile.classCode);
      const unsub = onSnapshot(doc(db, "class_timetables", docId), (snap) => {
        if (snap.exists()) setTimetable(snap.data());
        else setTimetable(null);
      });
      return () => unsub();
    } else {
      const unsub = onSnapshot(doc(db, "timetables", user.uid), (snap) => {
        if (snap.exists()) setTimetable(snap.data());
        else setTimetable(null);
      });
      return () => unsub();
    }
  }, [user, profile]);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "activities"), where("userId", "==", user.uid));
    const unsub = onSnapshot(q, (snap) => {
      setActivities(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, [user]);

  // Guard: profile not yet loaded from Firestore or user not logged in
  if (!user || !profile || !profile.name) {
    return (
      <div style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        background: "var(--bg-main)",
        padding: "20px",
        position: "relative",
        overflow: "hidden"
      }}>
        {/* Background Decorative Elements */}
        <div style={{
          position: "absolute",
          top: "-10%",
          left: "-10%",
          width: "40%",
          height: "40%",
          background: "var(--primary-glow)",
          filter: "blur(120px)",
          borderRadius: "50%",
          opacity: 0.15,
          zIndex: 0
        }} />
        <div style={{
          position: "absolute",
          bottom: "-10%",
          right: "-10%",
          width: "40%",
          height: "40%",
          background: "var(--secondary-glow)",
          filter: "blur(120px)",
          borderRadius: "50%",
          opacity: 0.1,
          zIndex: 0
        }} />

        {!user ? (
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass"
            style={{ 
              width: "100%", 
              maxWidth: "440px", 
              padding: "48px", 
              borderRadius: "var(--radius-xl)",
              position: "relative",
              zIndex: 1,
              border: "1px solid var(--border-bright)"
            }}
          >
            <div style={{ textAlign: "center", marginBottom: "40px" }}>
              <motion.div 
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2 }}
                style={{ 
                  width: "64px", 
                  height: "64px", 
                  background: "var(--primary-muted)", 
                  borderRadius: "var(--radius-lg)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 24px",
                  border: "1px solid var(--primary-glow)"
                }}
              >
                <Sparkles size={32} color="var(--primary)" />
              </motion.div>
              <h1 style={{ 
                fontSize: "32px", 
                fontWeight: 800, 
                marginBottom: "8px",
                fontFamily: "var(--font-display)",
                letterSpacing: "-0.5px"
              }}>
                {isLogin ? "Welcome to Orchest" : "Join Orchest"}
              </h1>
              <p style={{ color: "var(--text-dim)", fontSize: "15px" }}>
                {isLogin ? "Sign in to your student hub" : "Start your organized student life today"}
              </p>
            </div>

            <form onSubmit={handleAuth} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <AnimatePresence mode="wait">
                {!isLogin && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    style={{ position: "relative", display: "flex", flexDirection: "column", gap: "20px" }}
                  >
                    <div>
                      <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px", display: "block", marginLeft: "4px" }}>FULL NAME</label>
                      <div style={{ position: "relative" }}>
                        <User size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                          type="text"
                          placeholder="Mohammed Abdullah"
                          value={fullName}
                          onChange={e => setFullName(e.target.value)}
                          required={!isLogin}
                          style={{ 
                            width: "100%", 
                            padding: "14px 16px 14px 48px",
                            background: "rgba(255,255,255,0.03)",
                            border: "1px solid var(--border-main)",
                            borderRadius: "var(--radius-md)",
                            color: "white",
                            fontSize: "14px"
                          }}
                          className="auth-input"
                        />
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "12px" }}>
                       <div style={{ flex: 1 }}>
                         <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px", display: "block", marginLeft: "4px", textTransform: "uppercase" }}>I am a</label>
                         <div style={{ display: "flex", background: "rgba(255,255,255,0.03)", padding: "4px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-main)" }}>
                           <button
                             type="button"
                             onClick={() => setRole("student")}
                             style={{
                               flex: 1,
                               padding: "8px",
                               borderRadius: "4px",
                               fontSize: "12px",
                               fontWeight: 700,
                               background: role === "student" ? "var(--primary)" : "transparent",
                               color: role === "student" ? "white" : "var(--text-dim)",
                               border: "none",
                               cursor: "pointer",
                               transition: "all 0.2s"
                             }}
                           >
                             Student
                           </button>
                           <button
                             type="button"
                             onClick={() => setRole("teacher")}
                             style={{
                               flex: 1,
                               padding: "8px",
                               borderRadius: "4px",
                               fontSize: "12px",
                               fontWeight: 700,
                               background: role === "teacher" ? "var(--primary)" : "transparent",
                               color: role === "teacher" ? "white" : "var(--text-dim)",
                               border: "none",
                               cursor: "pointer",
                               transition: "all 0.2s"
                             }}
                           >
                             Teacher
                           </button>
                         </div>
                       </div>
                     </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px", display: "block", marginLeft: "4px" }}>EMAIL ADDRESS</label>
                <div style={{ position: "relative" }}>
                  <Mail size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input
                    type="email"
                    placeholder="id@aths.ac.ae"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    style={{ 
                      width: "100%", 
                      padding: "14px 16px 14px 48px",
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid var(--border-main)",
                      borderRadius: "var(--radius-md)",
                      color: "white",
                      fontSize: "14px"
                    }}
                    className="auth-input"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)", marginBottom: "8px", display: "block", marginLeft: "4px" }}>PASSWORD</label>
                <div style={{ position: "relative" }}>
                  <Lock size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    style={{ 
                      width: "100%", 
                      padding: "14px 16px 14px 48px",
                      background: "rgba(255,255,255,0.03)",
                      border: "1px solid var(--border-main)",
                      borderRadius: "var(--radius-md)",
                      color: "white",
                      fontSize: "14px"
                    }}
                    className="auth-input"
                  />
                </div>
              </div>

              {authError && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  style={{ 
                    background: "rgba(239, 68, 68, 0.1)", 
                    padding: "12px", 
                    borderRadius: "8px", 
                    color: "#f87171", 
                    fontSize: "13px", 
                    textAlign: "center",
                    border: "1px solid rgba(239, 68, 68, 0.2)"
                  }}
                >
                  {authError}
                </motion.div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                style={{
                  background: "var(--primary)",
                  color: "white",
                  padding: "16px",
                  borderRadius: "var(--radius-md)",
                  fontWeight: 700,
                  fontSize: "15px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "12px",
                  cursor: "pointer",
                  border: "none",
                  marginTop: "8px",
                  boxShadow: "0 10px 20px var(--primary-glow)"
                }}
                className="auth-button"
              >
                {authLoading ? (
                  <Loader2 size={20} className="spin" />
                ) : (
                  <>
                    {isLogin ? <LogIn size={20} /> : <UserPlus size={20} />}
                    <span>{isLogin ? "Sign In" : "Create Account"}</span>
                    <ArrowRight size={18} style={{ marginLeft: "auto" }} />
                  </>
                )}
              </button>
            </form>

            <div style={{ textAlign: "center", marginTop: "32px" }}>
              <p style={{ fontSize: "14px", color: "var(--text-dim)" }}>
                {isLogin ? "New to Orchest?" : "Already have an account?"}{" "}
                <button 
                  onClick={() => {
                    setIsLogin(!isLogin);
                    setAuthError("");
                  }}
                  style={{ 
                    background: "none", 
                    border: "none", 
                    color: "var(--primary)", 
                    fontWeight: 700, 
                    cursor: "pointer", 
                    padding: "4px 8px",
                    borderRadius: "4px"
                  }}
                  className="mode-toggle"
                >
                  {isLogin ? "Create an account" : "Sign in instead"}
                </button>
              </p>
            </div>
          </motion.div>
        ) : (
          <div style={{ textAlign: "center", zIndex: 1 }}>
            <motion.div
              animate={{
                rotate: 360,
                scale: [1, 1.1, 1]
              }}
              transition={{
                rotate: { duration: 2, repeat: Infinity, ease: "linear" },
                scale: { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
              }}
              style={{
                width: "56px",
                height: "56px",
                border: "4px solid var(--primary-muted)",
                borderTopColor: "var(--primary)",
                borderRadius: "50%",
                margin: "0 auto 24px"
              }}
            />
            <h2 style={{ fontSize: "20px", fontWeight: 700, marginBottom: "8px" }}>Syncing Workspace</h2>
            <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>Gathering your student profile...</p>
            <button 
              onClick={() => auth.signOut()}
              style={{ 
                marginTop: "32px", 
                background: "rgba(255,255,255,0.05)", 
                border: "1px solid var(--border-main)", 
                color: "var(--text-dim)", 
                fontSize: "12px", 
                padding: "8px 16px",
                borderRadius: "20px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                margin: "32px auto 0"
              }}
            >
              <ShieldCheck size={14} />
              Cancel & Sign out
            </button>
          </div>
        )}
        <style>{`
          .spin { animation: spin 1s linear infinite; }
          @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          .auth-input:focus {
            outline: none;
            border-color: var(--primary) !important;
            background: rgba(255,255,255,0.06) !important;
            box-shadow: 0 0 0 4px var(--primary-muted);
          }
          .auth-button:hover {
            filter: brightness(1.1);
            transform: translateY(-2px);
          }
          .auth-button:active {
            transform: translateY(0);
          }
          .mode-toggle:hover {
            background: var(--primary-muted);
          }
        `}</style>
      </div>
    );
  }

  // Unified hour parser: treats 1–6 as PM (13–18), 7–11 as AM, 12 as noon
  const parseHour = (h) => {
    if (h === 12) return 12;
    if (h >= 1 && h <= 6) return h + 12;
    return h;
  };

  // Get the next upcoming class from today's timetable
  const getNextClass = () => {
    if (!timetable?.schedule || !timetable?.columns) return null;
    const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const today = dayMap[new Date().getDay()];
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const daySchedule = timetable.schedule[today];
    if (!daySchedule) return null;

    for (const col of timetable.columns) {
      const item = daySchedule[col];
      if (!item || !item.time || item.sub === "Free" || item.sub === "Break") continue;

      const startStr = item.time.split("-")[0].trim();
      const [hRaw, mRaw] = startStr.split(":").map(Number);
      const startMins = parseHour(hRaw) * 60 + mRaw;

      if (startMins > nowMins) {
        return { sub: item.sub, time: item.time };
      }
    }
    return null;
  };

  const nextClass = getNextClass();

  const toTitleCase = (str) => {
    if (!str) return "";
    return str.toLowerCase().split(" ").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  };

  const renderContent = () => {
    console.log("Current activeTab:", activeTab);
    switch (activeTab) {
      case "dashboard":
        return (
          <Overview
            profile={profile}
            activities={activities}
            timetable={timetable}
            nextClass={nextClass}
            setActiveTab={setActiveTab}
          />
        );
      case "timetable":
        if (timetable) {
          return <TimetableView timetable={timetable} user={user} userRole={profile?.role} onReset={() => setTimetable(null)} />;
        }
        if (profile?.role === "student") {
          return (
            <div className="glass flex-center" style={{ padding: "60px", borderRadius: "var(--radius-xl)", color: "var(--text-dim)", flexDirection: "column", gap: "12px" }}>
              <Calendar size={34} color="var(--text-muted)" />
              <div style={{ fontWeight: 800, color: "var(--text-main)" }}>Timetable not uploaded yet</div>
              <div style={{ fontSize: "13px", textAlign: "center", maxWidth: "420px" }}>
                Your school admin hasn’t imported your class timetable yet.
              </div>
            </div>
          );
        }
        return <UploadTimetable user={user} />;
      case "activities": return <Activities activities={activities} user={user} />;
      case "competitions": 
        return (
          <div style={{ height: "100%", overflowY: "auto", paddingRight: "10px" }} className="custom-scrollbar">
            <Competitions profile={profile} user={user} />
          </div>
        );
      case "gpa": return <GradesCalculator timetable={timetable} user={user} />;
      case "pomodoro": return <PomodoroTimer />;
      case "profile": return <Profile user={user} profile={profile} />;
      case "admin": return <AdminStudents />;
      default: return (
        <Overview
          profile={profile}
          activities={activities}
          timetable={timetable}
          nextClass={nextClass}
          setActiveTab={setActiveTab}
        />
      );
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--bg-main)" }}>
      <Sidebar active={activeTab} setActive={setActiveTab} profile={profile} />

      <main style={{
        flex: 1,
        padding: "40px",
        overflowY: "auto",
        height: "100vh",
        display: "flex",
        flexDirection: "column"
      }}>
        {/* Top Header */}
        <header style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "40px"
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
              initial={{ opacity: 0, height: 0, marginBottom: 0 }}
              animate={{ opacity: 1, height: "auto", marginBottom: 32 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              className="glass"
              style={{
                padding: "16px 24px",
                borderRadius: "var(--radius-lg)",
                borderLeft: "4px solid var(--primary)",
                background: "var(--primary-muted)",
                display: "flex",
                alignItems: "center",
                gap: "16px",
                overflow: "hidden"
              }}
            >
              <Megaphone size={20} color="var(--primary)" />
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--primary)", textTransform: "uppercase", display: "block", marginBottom: "2px" }}>
                  Announcement
                </span>
                <p style={{ fontSize: "14px", color: "var(--text-main)", fontWeight: 500 }}>
                  {globalAnnouncement.text}
                </p>
              </div>
              <button onClick={() => setGlobalAnnouncement(null)} style={{ color: "var(--text-muted)" }}>
                <X size={18} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content Area */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
          >
            {renderContent()}
          </motion.div>
        </AnimatePresence>
      </main>

      <NotificationSystem
        schedule={timetable?.schedule}
        columns={timetable?.columns}
        activities={activities}
        profile={profile}
      />
    </div>
  );
}

// ─── Unified hour parser (shared logic) ──────────────────────────────────────
function parseHour(h) {
  if (h === 12) return 12;       // 12:xx → noon
  if (h >= 1 && h <= 6) return h + 12; // 1–6 → PM (13–18)
  return h;                      // 7–11 → AM as-is
}

function Overview({ profile, activities, timetable, nextClass, setActiveTab }) {
  const [checkedIn, setCheckedIn] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkInError, setCheckInError] = useState(null);
  const [now, setNow] = useState(new Date());

  // Refresh every minute so current class updates live
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Determine which class is currently in session
  const getCurrentClass = () => {
    if (!timetable?.schedule || !timetable?.columns) return null;

    const dayMap = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const today = dayMap[now.getDay()];
    const nowMins = now.getHours() * 60 + now.getMinutes();

    const daySchedule = timetable.schedule[today];
    if (!daySchedule) return null;

    for (const col of timetable.columns) {
      const item = daySchedule[col];
      if (!item || !item.time || item.sub === "Free" || item.sub === "Break") continue;

      const timeStr = item.time.trim();
      const parts = timeStr.split("-");
      if (parts.length < 2) continue;

      const [startStr, endStr] = parts.map(s => s.trim());
      const [shRaw, smRaw] = startStr.split(":").map(Number);
      const [ehRaw, emRaw] = endStr.split(":").map(Number);

      // FIX: use unified parseHour — no conflicting double-addition
      let sh = parseHour(shRaw);
      let eh = parseHour(ehRaw);

      // Edge case: if end is still before start after parsing, bump end by 12
      if (eh <= sh) eh += 12;

      const startMins = sh * 60 + smRaw;
      const endMins = eh * 60 + emRaw;

      if (nowMins >= startMins && nowMins <= endMins) {
        return { sub: item.sub, time: item.time, col };
      }
    }
    return null;
  };

  const profileUid = profile?.uid || profile?.id;
  const currentClass = getCurrentClass();
  const currentClassSub = currentClass?.sub || "";
  const checkedInDisplay = currentClassSub ? checkedIn : false;

  // Check Firestore attendance status whenever current class changes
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
    setCheckInError(null);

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
    } catch (e) {
      console.error("Check-in failed:", e);
      setCheckInError("Check-in failed. Please try again.");
    }

    setChecking(false);
  };

  const dueTodayTasks = activities.filter(a => {
    if (a.completed || !a.dueDate) return false;
    const due = new Date(a.dueDate);
    const today = new Date();
    return due.toDateString() === today.toDateString();
  }).length;

  const pendingTasks = activities.filter(a => !a.completed).length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* Quick Stats */}
      <div className="grid-auto">
        <StatCard
          icon={<Clock color="var(--primary)" />}
          label="Next Class"
          value={nextClass ? nextClass.sub : "No class today"}
          sub={nextClass ? nextClass.time : timetable ? "You're all done!" : "Upload your timetable"}
        />
        <StatCard
          icon={<CheckCircle2 color="var(--success)" />}
          label="Tasks Pending"
          value={pendingTasks}
          sub={dueTodayTasks > 0 ? `${dueTodayTasks} due today` : "Nothing due today"}
        />
        <StatCard
          icon={<Calendar color="var(--accent)" />}
          label="Attendance"
          value="—"
          sub="Not tracked yet"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "32px" }}>
        {/* Main Feed */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
            <h3 style={{ marginBottom: "20px", fontSize: "18px" }}>Recent Activity</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {activities.slice(0, 3).map(act => (
                <div key={act.id} style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "var(--primary)" }} />
                  <span style={{ fontSize: "14px", flex: 1 }}>{act.title}</span>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Recent</span>
                </div>
              ))}
              {activities.length === 0 && (
                <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>No recent activity.</p>
              )}
            </div>
          </section>
        </div>

        {/* Sidebar Widgets */}
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>

          {/* ── Live Attendance Check-in Widget ── */}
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
              <>
                <div style={{ marginBottom: "16px" }}>
                  <p style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", fontWeight: 700, marginBottom: "4px" }}>
                    Current Class
                  </p>
                  <p style={{ fontSize: "15px", fontWeight: 600 }}>{currentClass.sub}</p>
                  <p style={{ fontSize: "12px", color: "var(--text-dim)" }}>{currentClass.time}</p>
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
                  <>
                    <button
                      disabled={checking}
                      onClick={handleCheckIn}
                      style={{
                        background: checking ? "var(--text-muted)" : "var(--primary)",
                        color: "white",
                        padding: "12px",
                        borderRadius: "var(--radius-md)",
                        fontSize: "14px",
                        fontWeight: 700,
                        width: "100%",
                        cursor: checking ? "not-allowed" : "pointer",
                        boxShadow: checking ? "none" : "0 4px 12px var(--primary-glow)",
                        border: "none",
                        transition: "background 0.2s"
                      }}
                    >
                      {checking ? "Verifying..." : "Check-in Now"}
                    </button>

                    {checkInError && (
                      <p style={{
                        color: "var(--error, #ef4444)",
                        fontSize: "12px",
                        marginTop: "8px",
                        textAlign: "center"
                      }}>
                        {checkInError}
                      </p>
                    )}
                  </>
                )}
              </>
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

function StatCard({ icon, label, value, sub }) {
  return (
    <motion.div
      whileHover={{ y: -5 }}
      className="glass"
      style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}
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
