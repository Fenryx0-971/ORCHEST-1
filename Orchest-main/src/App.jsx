import { useEffect, useState } from "react";
import { auth, db } from "./firebase";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { AnimatePresence, motion } from "framer-motion";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import ProfileSetup from "./pages/ProfileSetup";

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "dark");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  const toggleTheme = () => setTheme(prev => prev === "dark" ? "light" : "dark");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setProfile(null);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsub = onSnapshot(doc(db, "users", user.uid), (snap) => {
      setLoading(false);
      if (snap.exists()) {
        setProfile({ id: snap.id, ...snap.data() });
      } else {
        setProfile(null);
      }
    }, (error) => {
      setLoading(false);
      console.error("Profile sync error:", error);
    });

    return () => unsub();
  }, [user]);

  const pageVariants = {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -10 },
  };

  if (loading) {
    return (
      <div className="flex-center" style={{ height: "100vh", background: "var(--bg-main)", flexDirection: "column", gap: "20px" }}>
        <motion.div
          animate={{
            scale: [1, 1.1, 1],
            rotate: [0, 180, 360],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{
            width: "50px",
            height: "50px",
            border: "3px solid var(--primary-muted)",
            borderTopColor: "var(--primary)",
            borderRadius: "50%",
          }}
        />
        <p style={{ color: "var(--text-dim)", fontSize: "14px", fontWeight: 500 }}>
          Connecting...
        </p>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={user ? (profile?.profileComplete ? "dashboard" : "setup") : "login"}
        initial="initial"
        animate="animate"
        exit="exit"
        variants={pageVariants}
        transition={{ duration: 0.4, ease: "easeOut" }}
        style={{ minHeight: "100vh" }}
      >
        {!user ? (
          <Login />
        ) : !profile?.profileComplete ? (
          <ProfileSetup user={user} existingProfile={profile} />
        ) : (
          <Dashboard user={user} profile={profile} theme={theme} toggleTheme={toggleTheme} />
        )}
      </motion.div>
    </AnimatePresence>
  );
}
