import { useMemo, useState } from "react";
import { updateProfile } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { User, Mail, GraduationCap, Save, CheckCircle2, Loader2, Sparkles, School } from "lucide-react";
import SkillPicker from "./SkillPicker";

const AVATAR_COLORS = [
  "#6366f1", "#10b981", "#f59e0b", "#3b82f6",
  "#ef4444", "#ec4899", "#14b8a6", "#8b5cf6",
];

const toTitleCase = (str) => {
  if (!str) return "";
  return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
};

export default function Profile({ user, profile }) {
  const fallbackName = user?.displayName || user?.email?.split("@")[0] || "Student";
  const [name, setName] = useState(profile?.name || fallbackName);
  const [skills, setSkills] = useState(profile?.skills || []);
  const isStudent = profile?.role === "student";
  const [avatarColor, setAvatarColor] = useState(profile?.avatarColor || AVATAR_COLORS[0]);
  const [avatarType, setAvatarType] = useState(profile?.avatarType || "initials");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const SCHOOL_LOGO_URL = "/school_logo.png";

  const initials = useMemo(() => {
    const value = name.trim() || fallbackName;
    return value.split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase();
  }, [name, fallbackName]);

  const toggleSkill = (skill) => {
    setSkills(prev => prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]);
    setSaved(false);
  };

  const handleSave = async () => {
    if (!name.trim()) return setError("Name is required");
    setSaving(true);
    setError("");
    try {
      await updateProfile(user, { displayName: name.trim() });
      const payload = {
        name: name.trim(),
        skills,
        avatarColor,
        avatarType,
        photoURL: avatarType === "logo" ? SCHOOL_LOGO_URL : null,
        initials,
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, "users", user.uid), payload, { merge: true });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      const msg = err?.code ? `${err.code}` : (err?.message || "Failed to save changes.");
      setError(msg.replace("Firebase: ", ""));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "32px", maxWidth: "800px" }}>
      {/* Profile Header Card */}
      <section className="glass" style={{ padding: "32px", borderRadius: "var(--radius-xl)", display: "flex", alignItems: "center", gap: "32px" }}>
        <div style={{ position: "relative" }}>
          <div 
            style={{ 
              width: "120px", 
              height: "120px", 
              borderRadius: "28px", 
              backgroundColor: avatarType === "logo" ? "white" : avatarColor,
              backgroundImage: avatarType === "logo" ? `url(${SCHOOL_LOGO_URL})` : 'none',
              backgroundSize: "contain",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
              fontSize: "42px",
              fontWeight: 800,
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: avatarType === "logo" 
                ? "0 10px 25px rgba(0,0,0,0.15)" 
                : `0 10px 30px ${avatarColor}44`,
              position: "relative",
              border: avatarType === "logo" ? "1px solid var(--border-main)" : "none",
              padding: avatarType === "logo" ? "20px" : "0",
              overflow: "hidden",
              transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
            }}
          >
            {avatarType === "initials" && initials}
          </div>

          <div style={{ 
            position: "absolute", 
            bottom: 0, 
            right: 0, 
            background: "var(--bg-surface)", 
            padding: "6px", 
            borderRadius: "50%",
            border: "2px solid var(--bg-main)",
            pointerEvents: "none"
          }}>
            <Sparkles size={16} color="var(--primary)" />
          </div>
        </div>
        
        <div style={{ flex: 1 }}>
          <h3 style={{ fontSize: "24px", fontWeight: 700, marginBottom: "4px" }}>{toTitleCase(name)}</h3>
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", color: "var(--text-dim)" }}>
              <Mail size={14} /> {user?.email}
            </span>
            {isStudent && (profile?.grade || profile?.classCode) && (
              <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", color: "var(--text-dim)" }}>
                <GraduationCap size={14} /> {profile?.grade ? `Grade ${profile.grade}` : "Student"} {profile?.classCode && `• ${profile.classCode}`}
              </span>
            )}
          </div>
        </div>

        <button 
          onClick={handleSave}
          disabled={saving}
          style={{
            background: saved ? "var(--success)" : "var(--primary)",
            color: "white",
            padding: "12px 24px",
            borderRadius: "var(--radius-md)",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: "8px",
            transition: "all 0.3s"
          }}
        >
          {saving ? <Loader2 size={18} className="spin" /> : saved ? <CheckCircle2 size={18} /> : <Save size={18} />}
          {saved ? "Saved!" : "Save Changes"}
        </button>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "32px" }}>
        {/* Settings Form */}
        <section className="glass" style={{ padding: "28px", borderRadius: "var(--radius-lg)" }}>
          <h4 style={{ fontSize: "16px", marginBottom: "24px", color: "var(--text-dim)" }}>Account Settings</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div>
              <label style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px", display: "block" }}>Display Name</label>
              <div style={{ position: "relative" }}>
                <User size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  style={{ width: "100%", paddingLeft: "40px" }}
                />
              </div>
            </div>
            {isStudent && (
              <div style={{ padding: "14px", borderRadius: "14px", border: "1px solid var(--border-main)", background: "rgba(255,255,255,0.03)", color: "var(--text-dim)", fontSize: "13px", lineHeight: 1.6 }}>
                Your grade and class are assigned by the admin.
                {profile?.classCode ? ` Current class: ${profile.classCode}.` : " Your class will appear here after admin assignment."}
              </div>
            )}
            <div>
              <label style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px", display: "block" }}>Avatar Style</label>
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  onClick={() => setAvatarType("initials")}
                  className="glass-hover"
                  style={{
                    flex: 1,
                    padding: "12px",
                    borderRadius: "var(--radius-md)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "8px",
                    background: avatarType === "initials" ? "var(--primary-muted)" : "var(--bg-surface)",
                    border: `1px solid ${avatarType === "initials" ? "var(--primary)" : "var(--border-main)"}`,
                    transition: "all 0.2s"
                  }}
                >
                  <User size={20} color={avatarType === "initials" ? "var(--primary)" : "var(--text-dim)"} />
                  <span style={{ fontSize: "11px", fontWeight: 600 }}>Initials</span>
                </button>
                <button
                  onClick={() => setAvatarType("logo")}
                  className="glass-hover"
                  style={{
                    flex: 1,
                    padding: "12px",
                    borderRadius: "var(--radius-md)",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "8px",
                    background: avatarType === "logo" ? "var(--primary-muted)" : "var(--bg-surface)",
                    border: `1px solid ${avatarType === "logo" ? "var(--primary)" : "var(--border-main)"}`,
                    transition: "all 0.2s"
                  }}
                >
                  <School size={20} color={avatarType === "logo" ? "var(--primary)" : "var(--text-dim)"} />
                  <span style={{ fontSize: "11px", fontWeight: 600 }}>School Logo</span>
                </button>
              </div>
            </div>
            <div>
              <label style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px", display: "block" }}>Profile Color</label>
              <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
                {AVATAR_COLORS.map(c => (
                  <button
                    key={c}
                    onClick={() => setAvatarColor(c)}
                    style={{
                      width: "24px",
                      height: "24px",
                      borderRadius: "50%",
                      background: c,
                      border: avatarColor === c ? "2px solid white" : "2px solid transparent",
                      transform: avatarColor === c ? "scale(1.2)" : "scale(1)",
                      transition: "all 0.2s"
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Skills/Interests */}
        <SkillPicker
          title="Skills & Interests"
          sectionStyle={{ padding: "28px", borderRadius: "var(--radius-lg)" }}
          titleStyle={{ fontSize: "16px", marginBottom: "24px", color: "var(--text-dim)" }}
          selectedSkills={skills}
          onToggleSkill={toggleSkill}
        />
      </div>
      {error && <p style={{ color: "var(--error)", fontSize: "13px", textAlign: "center" }}>{error}</p>}
    </div>
  );
}
