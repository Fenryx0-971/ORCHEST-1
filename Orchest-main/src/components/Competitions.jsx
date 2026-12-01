import { useState, useMemo, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { db } from "../firebase";
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  deleteDoc, 
  doc, 
  serverTimestamp,
  query,
  orderBy
} from "firebase/firestore";
import { 
  Trophy, 
  Search, 
  Filter, 
  Sparkles, 
  Calendar, 
  ExternalLink, 
  ChevronRight,
  Zap,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  Send,
  Loader2,
  X
} from "lucide-react";
import { allSkillNames } from "../utils/skills";
import SkillPicker from "./SkillPicker";

export default function Competitions({ profile, user }) {
  const [competitions, setCompetitions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState("matching"); // "matching" or "all"
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [showNominateModal, setShowNominateModal] = useState(null);
  const [nominating, setNominating] = useState(false);

  const isAdmin = profile?.role === "admin";
  const userSkills = useMemo(() => profile?.skills || [], [profile]);

  useEffect(() => {
    const q = query(collection(db, "competitions"), orderBy("date", "asc"));
    const unsub = onSnapshot(q, (snap) => {
      const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setCompetitions(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const filteredCompetitions = useMemo(() => {
    return competitions.filter(comp => {
      const matchesSearch = comp.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            comp.organizer.toLowerCase().includes(searchQuery.toLowerCase());
      
      if (filterMode === "matching") {
        const hasMatchingSkill = comp.skills.some(skill => userSkills.includes(skill));
        return matchesSearch && hasMatchingSkill;
      }
      
      return matchesSearch;
    });
  }, [competitions, filterMode, searchQuery, userSkills]);

  const handleNominate = async (comp, details) => {
    if (!user) {
      alert("Please log in to nominate yourself.");
      return;
    }
    setNominating(true);
    try {
      // 1. Add to nominations collection
      await addDoc(collection(db, "nominations"), {
        competitionId: comp.id,
        competitionTitle: comp.title,
        competitionDate: comp.date, // Store date for task creation later
        userId: user.uid,
        userName: profile?.name || "Student",
        userEmail: user.email,
        details: details,
        status: "pending",
        timestamp: serverTimestamp()
      });

      alert("Nomination submitted successfully! It will appear in your tasks once approved by an admin.");
      setShowNominateModal(null);
    } catch (err) {
      console.error("Nomination failed:", err);
      alert("Failed to submit nomination. Please try again.");
    } finally {
      setNominating(false);
    }
  };

  const handleSendNotification = async (comp) => {
    if (window.confirm(`Send targeted notifications for "${comp.title}"?`)) {
      try {
        await addDoc(collection(db, "notifications"), {
          type: "competition_alert",
          title: "New Opportunity!",
          body: `${comp.organizer} is looking for students with: ${comp.skills.join(", ")}`,
          targetSkills: comp.skills,
          competitionId: comp.id,
          timestamp: serverTimestamp()
        });
        alert("Notification sent to all matching students!");
      } catch (err) {
        console.error("Failed to send notification:", err);
      }
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this competition?")) {
      await deleteDoc(doc(db, "competitions", id));
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "100px" }}>
        <Loader2 className="spin" size={32} color="var(--primary)" />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
      {/* Header & Filters */}
      <div style={{ 
        display: "flex", 
        justifyContent: "space-between", 
        alignItems: "flex-end",
        gap: "24px",
        flexWrap: "wrap"
      }}>
        <div style={{ flex: 1, minWidth: "300px" }}>
          <h2 style={{ fontSize: "24px", fontWeight: 800, marginBottom: "8px" }}>Opportunities</h2>
          <p style={{ color: "var(--text-dim)", fontSize: "14px" }}>
            Agentic AI recommendations based on your unique skill profile.
          </p>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          {isAdmin && (
            <button 
              onClick={() => setShowAddModal(true)}
              style={{
                padding: "10px 20px",
                borderRadius: "12px",
                background: "var(--primary)",
                color: "white",
                border: "none",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                boxShadow: "0 4px 12px var(--primary-muted)"
              }}
            >
              <Plus size={18} />
              Add Competition
            </button>
          )}

          <div style={{ display: "flex", gap: "12px", background: "var(--bg-surface)", padding: "4px", borderRadius: "12px", border: "1px solid var(--border-main)" }}>
            <button 
              onClick={() => setFilterMode("matching")}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                background: filterMode === "matching" ? "var(--primary)" : "transparent",
                color: filterMode === "matching" ? "white" : "var(--text-dim)",
                border: "none",
                transition: "all 0.2s",
                display: "flex",
                alignItems: "center",
                gap: "8px"
              }}
            >
              <Sparkles size={14} />
              Matches
            </button>
            <button 
              onClick={() => setFilterMode("all")}
              style={{
                padding: "8px 16px",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: "pointer",
                background: filterMode === "all" ? "var(--primary)" : "transparent",
                color: filterMode === "all" ? "white" : "var(--text-dim)",
                border: "none",
                transition: "all 0.2s"
              }}
            >
              All
            </button>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div style={{ position: "relative" }}>
        <Search size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
        <input 
          type="text" 
          placeholder="Search by competition name or organizer..." 
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{
            width: "100%",
            padding: "14px 16px 14px 48px",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-main)",
            borderRadius: "var(--radius-lg)",
            color: "white",
            fontSize: "14px"
          }}
        />
      </div>

      {/* Competitions Grid */}
      <div style={{ 
        display: "grid", 
        gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", 
        gap: "24px" 
      }}>
        <AnimatePresence mode="popLayout">
          {filteredCompetitions.map((comp) => (
            <motion.div
              layout
              key={comp.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="glass"
              style={{
                padding: "24px",
                borderRadius: "var(--radius-xl)",
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                border: "1px solid var(--border-main)",
                position: "relative",
                overflow: "hidden"
              }}
            >
              {isAdmin && (
                <div style={{ position: "absolute", top: "12px", right: "12px", display: "flex", gap: "8px", zIndex: 10 }}>
                  <button 
                    onClick={() => handleSendNotification(comp)}
                    style={{
                      background: "rgba(99, 102, 241, 0.1)",
                      color: "var(--primary)",
                      border: "none",
                      padding: "6px",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                    title="Send targeted notification"
                  >
                    <Send size={14} />
                  </button>
                  <button 
                    onClick={() => handleDelete(comp.id)}
                    style={{
                      background: "rgba(239, 68, 68, 0.1)",
                      color: "#ef4444",
                      border: "none",
                      padding: "6px",
                      borderRadius: "8px",
                      cursor: "pointer",
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}

              {/* Skill Match Badge */}
              {!isAdmin && comp.skills.some(s => userSkills.includes(s)) && (
                <div style={{ 
                  position: "absolute", 
                  top: "12px", 
                  right: "12px",
                  background: "var(--primary-muted)",
                  color: "var(--primary)",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  fontSize: "10px",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px"
                }}>
                  <Zap size={10} />
                  Match
                </div>
              )}

              <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
                <div style={{ 
                  width: "48px", 
                  height: "48px", 
                  background: "rgba(255,255,255,0.03)", 
                  borderRadius: "12px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0
                }}>
                  <Trophy size={24} color="var(--primary)" />
                </div>
                <div>
                  <h3 style={{ fontSize: "17px", fontWeight: 700, marginBottom: "4px" }}>{comp.title}</h3>
                  <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>{comp.organizer}</p>
                </div>
              </div>

              <p style={{ fontSize: "14px", color: "var(--text-dim)", lineHeight: "1.6" }}>
                {comp.description}
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {comp.skills.map(skill => (
                  <span 
                    key={skill}
                    style={{
                      fontSize: "11px",
                      padding: "4px 8px",
                      borderRadius: "6px",
                      background: userSkills.includes(skill) ? "rgba(99, 102, 241, 0.2)" : "rgba(255,255,255,0.03)",
                      color: userSkills.includes(skill) ? "var(--primary)" : "var(--text-muted)",
                      fontWeight: 600,
                      border: userSkills.includes(skill) ? "1px solid var(--primary-muted)" : "1px solid transparent"
                    }}
                  >
                    {skill}
                  </span>
                ))}
              </div>

              <div style={{ 
                marginTop: "auto", 
                paddingTop: "16px", 
                borderTop: "1px solid var(--border-main)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-muted)", fontSize: "12px" }}>
                  <Calendar size={14} />
                  {new Date(comp.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </div>
                {!isAdmin && (
                  <button 
                    onClick={() => setShowNominateModal(comp)}
                    style={{ 
                      background: "transparent", 
                      color: "var(--primary)", 
                      border: "none", 
                      fontSize: "13px", 
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px"
                    }}
                  >
                    Nominate Me
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        
        {filteredCompetitions.length === 0 && (
          <div style={{ 
            gridColumn: "1 / -1", 
            padding: "80px", 
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "16px"
          }}>
            <XCircle size={48} color="var(--text-muted)" opacity={0.3} />
            <div>
              <h3 style={{ fontSize: "18px", fontWeight: 700 }}>No matches found</h3>
              <p style={{ color: "var(--text-dim)", fontSize: "14px", marginTop: "4px" }}>
                {filterMode === "matching" 
                  ? "We couldn't find any competitions matching your current skill set." 
                  : "No competitions match your search criteria."}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {showAddModal && (
        <AddCompetitionModal 
          onClose={() => setShowAddModal(false)} 
          onAdd={async (newComp) => {
            await addDoc(collection(db, "competitions"), {
              ...newComp,
              createdAt: serverTimestamp()
            });
            setShowAddModal(false);
          }}
        />
      )}

      {showNominateModal && (
        <NominateModal 
          competition={showNominateModal}
          loading={nominating}
          onClose={() => setShowNominateModal(null)}
          onNominate={(details) => handleNominate(showNominateModal, details)}
        />
      )}
    </div>
  );
}

function AddCompetitionModal({ onClose, onAdd }) {
  const [form, setForm] = useState({
    title: "",
    organizer: "",
    description: "",
    date: "",
    reward: "",
    skills: [],
    targetSkills: [] // For targeted notifications
  });

  const toggleSkill = (skillName) => {
    setForm(prev => ({
      ...prev,
      skills: prev.skills.includes(skillName) 
        ? prev.skills.filter(s => s !== skillName) 
        : [...prev.skills, skillName]
    }));
  };

  return (
    <div className="modal-overlay" style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.8)",
      backdropFilter: "blur(8px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000,
      padding: "20px"
    }}>
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass"
        style={{
          width: "100%",
          maxWidth: "600px",
          padding: "32px",
          borderRadius: "24px",
          border: "1px solid var(--border-main)",
          maxHeight: "90vh",
          overflowY: "auto"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
          <h3 style={{ fontSize: "20px", fontWeight: 800 }}>Add Competition</h3>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
            <X size={24} />
          </button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); onAdd(form); }} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-muted)" }}>Title</label>
            <input 
              required
              value={form.title}
              onChange={e => setForm({...form, title: e.target.value})}
              placeholder="e.g. National Science Fair"
              style={{ padding: "12px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-main)", color: "white" }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-muted)" }}>Organizer</label>
            <input 
              required
              value={form.organizer}
              onChange={e => setForm({...form, organizer: e.target.value})}
              placeholder="e.g. MIT University"
              style={{ padding: "12px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-main)", color: "white" }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-muted)" }}>Description</label>
            <textarea 
              required
              value={form.description}
              onChange={e => setForm({...form, description: e.target.value})}
              placeholder="Describe the competition..."
              style={{ padding: "12px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-main)", color: "white", minHeight: "100px", resize: "none" }}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-muted)" }}>Date</label>
              <input 
                required
                type="date"
                value={form.date}
                onChange={e => setForm({...form, date: e.target.value})}
                style={{ padding: "12px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-main)", color: "white" }}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <label style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-muted)" }}>Reward (Optional)</label>
              <input 
                value={form.reward}
                onChange={e => setForm({...form, reward: e.target.value})}
                placeholder="e.g. $1000 Prize"
                style={{ padding: "12px 16px", borderRadius: "12px", background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-main)", color: "white" }}
              />
            </div>
          </div>

          <SkillPicker
            title="Required Skills"
            useGlass={false}
            titleStyle={{ fontSize: "13px", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0" }}
            sectionStyle={{ padding: "0" }}
            selectedSkills={form.skills}
            onToggleSkill={toggleSkill}
          />

          <button 
            type="submit"
            style={{
              marginTop: "12px",
              padding: "16px",
              borderRadius: "14px",
              background: "var(--primary)",
              color: "white",
              border: "none",
              fontWeight: 800,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px"
            }}
          >
            Create Opportunity
            <Send size={18} />
          </button>
        </form>
      </motion.div>
    </div>
  );
}

function NominateModal({ competition, onClose, onNominate, loading }) {
  const [details, setDetails] = useState("");

  return (
    <div className="modal-overlay" style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0,0,0,0.8)",
      backdropFilter: "blur(8px)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 1000,
      padding: "20px"
    }}>
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass"
        style={{
          width: "100%",
          maxWidth: "500px",
          padding: "32px",
          borderRadius: "24px",
          border: "1px solid var(--border-main)"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ width: "40px", height: "40px", background: "var(--primary-muted)", borderRadius: "10px", display: "flex", alignItems: "center", justifyItems: "center" }}>
              <Trophy size={20} color="var(--primary)" style={{ margin: "auto" }} />
            </div>
            <div>
              <h3 style={{ fontSize: "18px", fontWeight: 800 }}>Nomination</h3>
              <p style={{ fontSize: "13px", color: "var(--text-muted)" }}>{competition.title}</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
            <X size={24} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <p style={{ fontSize: "14px", color: "var(--text-dim)", lineHeight: "1.6" }}>
            To complete your nomination, please tell us briefly why you're interested and any relevant experience you have.
          </p>

          <textarea 
            required
            autoFocus
            value={details}
            onChange={e => setDetails(e.target.value)}
            placeholder="Tell us about your background or why you want to join..."
            style={{ 
              padding: "16px", 
              borderRadius: "16px", 
              background: "rgba(255,255,255,0.03)", 
              border: "1px solid var(--border-main)", 
              color: "white", 
              minHeight: "150px", 
              resize: "none",
              fontSize: "14px"
            }}
          />

          <button 
            disabled={loading || !details.trim()}
            onClick={() => onNominate(details)}
            style={{
              padding: "16px",
              borderRadius: "14px",
              background: loading ? "var(--bg-surface)" : "var(--primary)",
              color: "white",
              border: "none",
              fontWeight: 800,
              cursor: loading ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              transition: "all 0.2s"
            }}
          >
            {loading ? <Loader2 size={18} className="spin" /> : <Sparkles size={18} />}
            Confirm Nomination
          </button>
        </div>
      </motion.div>
    </div>
  );
}
