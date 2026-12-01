import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { Plus, Trash2, Calculator, Info, BookOpen, RefreshCw } from "lucide-react";

export default function GradesCalculator({ timetable }) {
  // Extract subjects from timetable automatically
  const subjectsFromTimetable = useMemo(() => {
    if (!timetable?.schedule) return [];
    const subjects = new Set();
    Object.values(timetable.schedule).forEach(day => {
      Object.values(day).forEach(cell => {
        if (cell?.sub && cell.sub !== "Free" && cell.sub !== "Break") {
          subjects.add(cell.sub);
        }
      });
    });
    return Array.from(subjects).sort();
  }, [timetable]);

  const [rows, setRows] = useState(() => {
    const saved = localStorage.getItem("sla_grades_rows");
    if (saved) return JSON.parse(saved);
    
    // Default rows based on timetable if available
    if (subjectsFromTimetable.length > 0) {
      return subjectsFromTimetable.map((sub, idx) => ({
        id: idx + 1,
        name: sub,
        mark: ""
      }));
    }
    return [{ id: 1, name: "", mark: "" }];
  });

  const syncWithTimetable = () => {
    if (subjectsFromTimetable.length === 0) {
      alert("No timetable found. Please upload your timetable in the Schedule tab first.");
      return;
    }
    
    if (window.confirm("This will replace your current subject list with subjects from your timetable. Continue?")) {
      const newRows = subjectsFromTimetable.map((sub, idx) => ({
        id: idx + 1,
        name: sub,
        mark: ""
      }));
      setRows(newRows);
    }
  };

  useEffect(() => {
    localStorage.setItem("sla_grades_rows", JSON.stringify(rows));
  }, [rows]);

  const addRow = () => {
    setRows([...rows, { id: Date.now(), name: "", mark: "" }]);
  };

  const removeRow = (id) => {
    if (rows.length === 1) return;
    setRows(rows.filter(r => r.id !== id));
  };

  const updateRow = (id, field, value) => {
    setRows(rows.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  const average = useMemo(() => {
    const validMarks = rows
      .map(r => parseFloat(r.mark))
      .filter(m => !isNaN(m));
    
    if (validMarks.length === 0) return "0";
    const sum = validMarks.reduce((a, b) => a + b, 0);
    return (sum / validMarks.length).toFixed(1);
  }, [rows]);

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "800px", margin: "0 auto" }}>
      <div className="glass" style={{ padding: "32px", borderRadius: "var(--radius-xl)", textAlign: "center" }}>
        <div style={{ 
          width: "80px", 
          height: "80px", 
          background: "var(--primary-muted)", 
          borderRadius: "50%", 
          display: "flex", 
          alignItems: "center", 
          justifyContent: "center",
          margin: "0 auto 16px",
          color: "var(--primary)"
        }}>
          <Calculator size={32} />
        </div>
        <h3 style={{ fontSize: "24px", marginBottom: "8px" }}>Grades Calculator</h3>
        <p style={{ color: "var(--text-dim)", fontSize: "14px", marginBottom: "24px" }}>
          Calculate your average across all school subjects.
        </p>
        
        <div style={{ 
          fontSize: "48px", 
          fontWeight: 800, 
          color: "var(--primary)",
          textShadow: "0 0 20px var(--primary-glow)"
        }}>
          {average}%
        </div>
        <span style={{ fontSize: "12px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
          General Average
        </span>
      </div>

      <div className="glass" style={{ padding: "24px", borderRadius: "var(--radius-lg)" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 40px", gap: "12px", padding: "0 8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>SUBJECT</span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600 }}>MARK (0-100)</span>
            <span></span>
          </div>

          {rows.map((row) => (
            <motion.div 
              key={row.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ display: "grid", gridTemplateColumns: "2fr 1fr 40px", gap: "12px", alignItems: "center" }}
            >
              <div style={{ position: "relative" }}>
                <input 
                  placeholder="Subject name"
                  value={row.name}
                  onChange={(e) => updateRow(row.id, "name", e.target.value)}
                  style={{ width: "100%", paddingLeft: "40px" }}
                />
                <BookOpen size={16} style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              </div>
              <input 
                type="number"
                placeholder="0"
                value={row.mark}
                onChange={(e) => updateRow(row.id, "mark", e.target.value)}
                min="0"
                max="100"
                style={{ width: "100%", textAlign: "center", fontWeight: 700 }}
              />
              <button 
                onClick={() => removeRow(row.id)}
                style={{ color: "var(--error)", display: "flex", justifyContent: "center" }}
              >
                <Trash2 size={18} />
              </button>
            </motion.div>
          ))}
        </div>

        <div style={{ display: "flex", gap: "12px", marginTop: "24px" }}>
          <button 
            onClick={addRow}
            style={{ 
              flex: 1,
              padding: "12px", 
              borderRadius: "var(--radius-md)", 
              border: "1px dashed var(--border-bright)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              color: "var(--text-dim)",
              fontSize: "14px",
              fontWeight: 500
            }}
          >
            <Plus size={18} /> Add Subject Manually
          </button>
          
          <button 
            onClick={syncWithTimetable}
            style={{ 
              flex: 1,
              padding: "12px", 
              borderRadius: "var(--radius-md)", 
              background: "var(--primary-muted)",
              border: "1px solid var(--primary-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              color: "var(--primary)",
              fontSize: "14px",
              fontWeight: 600
            }}
          >
            <RefreshCw size={18} /> Sync Timetable
          </button>
        </div>
      </div>

      <div className="glass" style={{ padding: "16px", borderRadius: "var(--radius-md)", display: "flex", gap: "12px", alignItems: "center" }}>
        <Info size={18} color="var(--primary)" />
        <p style={{ fontSize: "12px", color: "var(--text-dim)" }}>
          The subjects listed above are automatically pulled from your uploaded timetable. Enter your marks to see your overall average.
        </p>
      </div>
    </div>
  );
}
