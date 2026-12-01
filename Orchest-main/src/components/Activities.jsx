import { useState, useEffect } from "react";
import { db, auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, addDoc, query, where, deleteDoc, doc, updateDoc, getDocs } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, Edit2, Calendar, Clock, Tag, X, CheckCircle2 } from "lucide-react";

const TYPES = ["Quiz", "Remedial", "Activity", "Event", "Assignment", "Competition"];
const COLORS = { 
  Quiz: "#f59e0b", 
  Remedial: "#ef4444", 
  Activity: "#10b981", 
  Event: "#3b82f6",
  Assignment: "#8b5cf6",
  Competition: "#6366f1"
};

export default function Activities({ activities = [], isTeacher = false, profile = null }) {
  const [filter, setFilter] = useState("All");
  const [form, setForm] = useState({ title: "", type: "Quiz", date: "", time: "", notes: "", classCode: "" });
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, user => setCurrentUser(user));
    return () => unsub();
  }, []);

  const filteredItems = activities.filter(item => {
    if (filter === "All") return true;
    if (filter === "SBQ") return item.type === "Quiz";
    if (filter === "Remedial") return item.type === "Remedial";
    if (filter === "Activities") return ["Activity", "Event", "Assignment", "Competition"].includes(item.type);
    return true;
  }).sort((a,b) => new Date(a.date) - new Date(b.date));

  const saveActivity = async () => {
    if (!form.title || !form.date) return;
    if (isTeacher) {
      if (!form.classCode) return alert("Select a class for this task.");
      if (!profile?.assignedClasses?.includes(form.classCode)) return alert("You can only assign tasks inside your assigned classes.");
    }

    const isSBQ = form.type === "Quiz";
    if (isTeacher && isSBQ) {
      const q = query(
        collection(db, "activities"),
        where("type", "==", "Quiz"),
        where("classCode", "==", form.classCode),
        where("date", "==", form.date)
      );
      const snap = await getDocs(q);
      const count = snap.docs.filter(d => d.id !== editingId).length;
      if (count >= 2) {
        alert("This class already has 2 SBQs on this day. A class cannot have more than 2 SBQs in the same day.");
        return;
      }
    }

    try {
      if (editingId) {
        await updateDoc(doc(db, "activities", editingId), form);
      } else {
        const data = {
          ...form,
          completed: false,
          createdAt: new Date().toISOString()
        };
        if (isTeacher) {
          data.teacherId = currentUser.uid;
          data.teacherName = profile?.name;
          data.campus = profile?.campus || "";
        } else {
          data.userId = currentUser.uid;
        }
        await addDoc(collection(db, "activities"), data);
      }
      setForm({ title: "", type: "Quiz", date: "", time: "", notes: "", classCode: "" });
      setAdding(false);
      setEditingId(null);
    } catch (e) { console.error(e); }
  };

  const toggleComplete = async (item) => {
    await updateDoc(doc(db, "activities", item.id), { completed: !item.completed });
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Task Manager</h3>
        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <div className="glass" style={{ display: "flex", padding: "4px", borderRadius: "12px", border: "1px solid var(--border-main)" }}>
            {["All", "SBQ", "Remedial", "Activities"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: 600,
                  cursor: "pointer",
                  background: filter === f ? "var(--primary)" : "transparent",
                  color: filter === f ? "white" : "var(--text-dim)",
                  border: "none",
                  transition: "all 0.2s"
                }}
              >
                {f}
              </button>
            ))}
          </div>
          <button 
            onClick={() => setAdding(true)}
            style={{ 
              background: "var(--primary)", 
              color: "white", 
              padding: "10px 20px", 
              borderRadius: "var(--radius-md)",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontWeight: 600
            }}
          >
            <Plus size={18} /> New Task
          </button>
        </div>
      </div>

      <AnimatePresence>
        {adding && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
          >
            <section 
              className="glass" 
              style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}
            >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <div style={{ gridColumn: "1 / -1" }}>
                <label style={{ fontSize: "12px", color: "var(--text-dim)", marginBottom: "8px", display: "block" }}>Title</label>
                <input 
                  placeholder="e.g., Math Assignment #4" 
                  value={form.title}
                  onChange={e => setForm({...form, title: e.target.value})}
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <label style={{ fontSize: "12px", color: "var(--text-dim)", marginBottom: "8px", display: "block" }}>Category</label>
                <select 
                  value={form.type}
                  onChange={e => setForm({...form, type: e.target.value})}
                  style={{ width: "100%" }}
                >
                  {TYPES.map(t => <option key={t} value={t}>{t === "Quiz" ? "SBQ" : t}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: "12px", color: "var(--text-dim)", marginBottom: "8px", display: "block" }}>Date</label>
                <input 
                  type="date" 
                  value={form.date}
                  onChange={e => setForm({...form, date: e.target.value})}
                  style={{ width: "100%" }}
                />
              </div>
              {isTeacher && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={{ fontSize: "12px", color: "var(--text-dim)", marginBottom: "8px", display: "block" }}>Assign to Class</label>
                  <select 
                    value={form.classCode}
                    onChange={e => setForm({...form, classCode: e.target.value})}
                    style={{ width: "100%" }}
                  >
                    <option value="" disabled>Select Class...</option>
                    {profile?.assignedClasses?.map(c => <option key={c} value={c}>{c}</option>)}
                    {!profile?.assignedClasses?.length && <option disabled>No classes assigned yet</option>}
                  </select>
                </div>
              )}
            </div>
            <div style={{ display: "flex", gap: "12px", marginTop: "20px" }}>
              <button onClick={saveActivity} style={{ background: "var(--primary)", color: "white", padding: "10px 24px", borderRadius: "var(--radius-md)", fontWeight: 600 }}>
                {editingId ? "Update" : "Create Task"}
              </button>
              <button onClick={() => setAdding(false)} className="glass" style={{ padding: "10px 24px", borderRadius: "var(--radius-md)" }}>
                Cancel
              </button>
            </div>
          </section>
        </motion.div>
      )}
      </AnimatePresence>

      <div className="grid-auto">
        {filteredItems.map(item => (
          <motion.div
            layout
            key={item.id}
            className="glass glass-hover"
            style={{ 
              padding: "20px", 
              borderRadius: "var(--radius-lg)",
              opacity: item.completed ? 0.6 : 1,
              position: "relative",
              borderLeft: `4px solid ${COLORS[item.type] || "var(--primary)"}`
            }}
          >
            {item.isClassTask && (
              <div style={{ 
                position: "absolute", 
                top: "-10px", 
                right: "20px", 
                background: "var(--primary)", 
                color: "white", 
                fontSize: "10px", 
                padding: "2px 8px", 
                borderRadius: "10px",
                fontWeight: 800,
                boxShadow: "0 2px 8px var(--primary-glow)"
              }}>
                CLASS TASK
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px" }}>
              <span style={{ 
                fontSize: "10px", 
                fontWeight: 700, 
                textTransform: "uppercase",
                color: COLORS[item.type],
                background: `${COLORS[item.type]}11`,
                padding: "4px 8px",
                borderRadius: "4px"
              }}>
                {item.type === "Quiz" ? "SBQ" : item.type}
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                {!item.isClassTask && (
                  <>
                    <button onClick={() => toggleComplete(item)} style={{ color: item.completed ? "var(--success)" : "var(--text-muted)" }}>
                      <CheckCircle2 size={16} />
                    </button>
                    <button onClick={() => deleteDoc(doc(db, "activities", item.id))} style={{ color: "var(--error)" }}>
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
            </div>
            <h4 style={{ fontSize: "16px", marginBottom: "12px", textDecoration: item.completed ? "line-through" : "none" }}>
              {item.title}
            </h4>
            {item.teacherName && (
              <p style={{ fontSize: "11px", color: "var(--text-dim)", marginBottom: "8px" }}>
                Posted by: {item.teacherName}
              </p>
            )}
            <div style={{ display: "flex", gap: "16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--text-dim)" }}>
                <Calendar size={14} /> {item.date}
              </div>
              {item.time && (
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--text-dim)" }}>
                  <Clock size={14} /> {item.time}
                </div>
              )}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
