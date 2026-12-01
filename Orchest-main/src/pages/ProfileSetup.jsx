import { useMemo, useState } from "react";
import { updateProfile } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { motion, AnimatePresence } from "framer-motion";
import { User, Sparkles, Check, Plus, ArrowRight, Loader2, BookOpen, School } from "lucide-react";
import SkillPicker from "../components/SkillPicker";

const AVATAR_COLORS = [
  "#6366f1", "#10b981", "#f59e0b", "#3b82f6",
  "#ef4444", "#ec4899", "#14b8a6", "#8b5cf6",
];

export default function ProfileSetup({ user, existingProfile }) {
  const fallbackName = user.displayName || user.email?.split("@")[0] || "";
  const [name, setName] = useState(existingProfile?.name || fallbackName);
  const [campus, setCampus] = useState(existingProfile?.campus || "boys");
  const [skills, setSkills] = useState(existingProfile?.skills || []);
  const [avatarColor, setAvatarColor] = useState(existingProfile?.avatarColor || AVATAR_COLORS[0]);
  const [avatarType, setAvatarType] = useState(existingProfile?.avatarType || "initials");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const initials = useMemo(() => {
    const value = name.trim() || fallbackName || "Student";
    return value.split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
  }, [name, fallbackName]);

  const toggleSkill = (skill) => {
    setSkills(prev => prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]);
  };

  const handleCampusChange = (newCampus) => {
    setCampus(newCampus);
  };

  const saveProfile = async () => {
    if (!name.trim()) return setError("Name is required");
    
    const isStudent = existingProfile?.role === "student" || existingProfile?.role === undefined;

    if (skills.length === 0) return setError("Select at least one skill");

    setLoading(true);
    try {
      await updateProfile(user, { displayName: name.trim() });
      const profileData = {
        name: name.trim(),
        email: user.email,
        campus,
        skills,
        avatarColor,
        avatarType,
        initials,
        profileComplete: true,
        updatedAt: new Date().toISOString(),
      };

      if (isStudent) {
        profileData.role = "student";
        if (!existingProfile?.status) profileData.status = "active";
      } else if (existingProfile?.role === "teacher") {
        profileData.role = "teacher";
        if (!existingProfile?.status) profileData.status = "active";
      }

      await setDoc(doc(db, "users", user.uid), profileData, { merge: true });
    } catch (err) { 
      const code = err?.code || err?.name || "";
      const message = err?.message || "";
      const msg = [code, message].filter(Boolean).join(": ") || "Failed to save profile.";
      setError(msg.replace("Firebase: ", ""));
    }
    setLoading(false);
  };

  const isStudent = existingProfile?.role === "student" || existingProfile?.role === undefined;
  const isTeacher = existingProfile?.role === "teacher";

  return (
    <div className="flex-center" style={{ 
      minHeight: "100vh", 
      background: "var(--bg-main)",
      padding: "40px 20px"
    }}>
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass"
        style={{ width: "100%", maxWidth: "600px", padding: "48px", borderRadius: "var(--radius-xl)" }}
      >
        <div style={{ textAlign: "center", marginBottom: "40px" }}>
          <div style={{ position: "relative", display: "inline-block", marginBottom: "24px" }}>
            <motion.div 
              style={{ 
                width: "100px", 
                height: "100px", 
                borderRadius: "50%", 
                background: avatarType === "logo" ? "white" : avatarColor,
                backgroundImage: avatarType === "logo" ? "url(/logo.png)" : "none",
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                fontSize: "36px",
                fontWeight: 800,
                color: "white",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: avatarType === "logo" ? "none" : `0 0 30px ${avatarColor}44`,
                padding: avatarType === "logo" ? "15px" : "0",
                border: avatarType === "logo" ? "1px solid var(--border-main)" : "none"
              }}
            >
              {avatarType !== "logo" && initials}
            </motion.div>
            <div style={{ 
              position: "absolute", 
              bottom: 0, 
              right: 0, 
              background: "var(--bg-surface)", 
              padding: "6px", 
              borderRadius: "50%",
              border: "2px solid var(--bg-main)"
            }}>
              <Sparkles size={16} color="var(--primary)" />
            </div>
          </div>
          <h1 style={{ fontSize: "24px", marginBottom: "8px" }}>Complete Your Profile</h1>
          <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>
            {isStudent ? "Finish your profile. Your admin assigns your official class." : "Set up your teacher profile"}
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
          {/* Basic Info */}
          <section>
            <h3 style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "16px", fontWeight: 700 }}>Basic Information</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ position: "relative" }}>
                <User size={18} style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input
                  placeholder="Full Name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{ width: "100%", paddingLeft: "44px" }}
                />
              </div>

              {(isStudent || isTeacher) && (
                <div style={{ display: "flex", gap: "12px" }}>
                  <button
                    onClick={() => handleCampusChange("boys")}
                    style={{
                      flex: 1,
                      padding: "12px",
                      borderRadius: "var(--radius-md)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      background: campus === "boys" ? "var(--primary-muted)" : "var(--bg-surface)",
                      border: `1px solid ${campus === "boys" ? "var(--primary)" : "var(--border-main)"}`,
                      color: campus === "boys" ? "var(--primary)" : "var(--text-dim)",
                      fontSize: "13px",
                      fontWeight: 600,
                      transition: "all 0.2s"
                    }}
                  >
                    Boys Campus
                  </button>
                  <button
                    onClick={() => handleCampusChange("girls")}
                    style={{
                      flex: 1,
                      padding: "12px",
                      borderRadius: "var(--radius-md)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      background: campus === "girls" ? "var(--primary-muted)" : "var(--bg-surface)",
                      border: `1px solid ${campus === "girls" ? "var(--primary)" : "var(--border-main)"}`,
                      color: campus === "girls" ? "var(--primary)" : "var(--text-dim)",
                      fontSize: "13px",
                      fontWeight: 600,
                      transition: "all 0.2s"
                    }}
                  >
                    Girls Campus
                  </button>
                </div>
              )}
              
              {isStudent && (
                <div style={{ padding: "14px", borderRadius: "14px", border: "1px solid var(--border-main)", background: "rgba(255,255,255,0.03)", color: "var(--text-dim)", fontSize: "13px", lineHeight: 1.6 }}>
                  Your class is assigned by the admin.
                  {existingProfile?.classCode ? ` Current class: ${existingProfile.classCode}.` : " It will appear after admin assignment."}
                </div>
              )}
            </div>
          </section>

          {/* Color & Style Picker */}
          <section>
            <h3 style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "16px", fontWeight: 700 }}>Avatar Style</h3>
            
            <div style={{ display: "flex", gap: "12px", marginBottom: "20px" }}>
              <button
                onClick={() => setAvatarType("initials")}
                style={{
                  flex: 1,
                  padding: "12px",
                  borderRadius: "var(--radius-md)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: avatarType === "initials" ? "var(--primary-muted)" : "var(--bg-surface)",
                  border: `1px solid ${avatarType === "initials" ? "var(--primary)" : "var(--border-main)"}`,
                  color: avatarType === "initials" ? "var(--primary)" : "var(--text-dim)",
                  fontSize: "13px",
                  fontWeight: 600
                }}
              >
                <User size={18} /> Initials
              </button>
              <button
                onClick={() => setAvatarType("logo")}
                style={{
                  flex: 1,
                  padding: "12px",
                  borderRadius: "var(--radius-md)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: avatarType === "logo" ? "var(--primary-muted)" : "var(--bg-surface)",
                  border: `1px solid ${avatarType === "logo" ? "var(--primary)" : "var(--border-main)"}`,
                  color: avatarType === "logo" ? "var(--primary)" : "var(--text-dim)",
                  fontSize: "13px",
                  fontWeight: 600
                }}
              >
                <School size={18} /> School Logo
              </button>
            </div>

            {avatarType === "initials" && (
              <div style={{ display: "flex", gap: "12px" }}>
                {AVATAR_COLORS.map(c => (
                  <button
                    key={c}
                    onClick={() => setAvatarColor(c)}
                    style={{
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      background: c,
                      border: avatarColor === c ? "2px solid white" : "2px solid transparent",
                      transition: "all 0.2s",
                      transform: avatarColor === c ? "scale(1.1)" : "scale(1)"
                    }}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Skills */}
          <SkillPicker
            title="Interests & Skills"
            headingTag="h3"
            useGlass={false}
            titleStyle={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "16px", fontWeight: 700 }}
            selectedSkills={skills}
            onToggleSkill={toggleSkill}
          />

          {error && <p style={{ color: "var(--error)", fontSize: "12px", textAlign: "center" }}>{error}</p>}

          <button
            onClick={saveProfile}
            disabled={loading}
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
              marginTop: "12px"
            }}
          >
            {loading ? <Loader2 size={20} className="spin" /> : (
              <>Complete Setup <ArrowRight size={20} /></>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
