import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, doc, updateDoc, deleteDoc, setDoc, addDoc, serverTimestamp, query, where, getDoc, getDocs, writeBatch } from "firebase/firestore";
import { getApps, initializeApp } from "firebase/app";
import { createUserWithEmailAndPassword, getAuth, signOut } from "firebase/auth";
import { auth, db, encodeClassCode, firebaseConfig } from "../firebase";
import { motion, AnimatePresence } from "framer-motion";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import pdfWorkerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { analyzeTeacherDaySchedule, isRangeInsideTeacherFreeTime } from "../utils/teacherAvailability";
import { 
  Shield, Trash2, GraduationCap, 
  ChevronRight, ChevronLeft, Search, School, 
  UserMinus, UserCheck, FolderOpen, Folder,
  UserPlus, X, Check, ShieldCheck, Briefcase, Megaphone, Send,
  Loader2, ClipboardList, Clock, CheckCircle, XCircle, RefreshCw
} from "lucide-react";

GlobalWorkerOptions.workerSrc = pdfWorkerSrc;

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

const ALL_CLASS_CODES = [
  ...Object.values(SCHOOL_CLASSES.boys).flat(),
  ...Object.values(SCHOOL_CLASSES.girls).flat()
];

const toTitleCase = (str) => {
  if (!str) return "";
  return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
};

export default function AdminStudents() {
  const chatUrl = import.meta.env.VITE_CHAT_API_URL;
  const [users, setUsers] = useState([]);
  const [nominations, setNominations] = useState([]);
  const [activeTab, setActiveTab] = useState("directory"); // "directory", "teachers", "nominations", "sbqs", "timetables", "approvals", "substitutions"
  const [selectedGrade, setSelectedGrade] = useState(null);
  const [selectedClass, setSelectedClass] = useState(null);
  const [directoryCampus, setDirectoryCampus] = useState("boys");
  const searchQuery = "";
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [showSubPlanningModal, setShowSubPlanningModal] = useState(false);
  const [substitutions, setSubstitutions] = useState([]);
  const [allActivities, setAllActivities] = useState([]);
  const [sbqFilters, setSbqFilters] = useState({ campus: "all", subject: "", date: "" });
  const [announcement, setAnnouncement] = useState("");
  const [currentAnnouncement, setCurrentAnnouncement] = useState(null);
  const [isHighPriority, setIsHighPriority] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [teacherClassDraft, setTeacherClassDraft] = useState([]);
  const [showTeacherAssign, setShowTeacherAssign] = useState(false);
  const [teacherAssignCampus, setTeacherAssignCampus] = useState("boys");
  const [teacherCampusFilter, setTeacherCampusFilter] = useState("all");
  const [pdfImporting, setPdfImporting] = useState(false);
  const [pdfProgress, setPdfProgress] = useState({ current: 0, total: 0 });
  const [pdfLog, setPdfLog] = useState([]);
  const [pdfError, setPdfError] = useState("");

  useEffect(() => {
    const unsubAnnouncement = onSnapshot(doc(db, "settings", "global_announcement"), (snap) => {
      if (snap.exists()) {
        setCurrentAnnouncement(snap.data());
      } else {
        setCurrentAnnouncement(null);
      }
    });
    return () => unsubAnnouncement();
  }, []);

  const handleSendAnnouncement = async () => {
    if (!announcement.trim()) return;
    setSending(true);
    try {
      await setDoc(doc(db, "settings", "global_announcement"), {
        text: announcement,
        isHighPriority: isHighPriority,
        timestamp: new Date().toISOString(),
        author: "Admin"
      });
      alert("Announcement sent!");
      setAnnouncement("");
      setIsHighPriority(false);
    } catch (e) { console.error(e); }
    setSending(false);
  };

  const handleDeleteAnnouncement = async () => {
    if (window.confirm("Are you sure you want to remove the global announcement?")) {
      try {
        await deleteDoc(doc(db, "settings", "global_announcement"));
        alert("Announcement removed!");
      } catch (e) { console.error(e); }
    }
  };

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const rows = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setUsers(rows);
    });

    const unsubNominations = onSnapshot(collection(db, "nominations"), (snapshot) => {
      setNominations(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    const unsubSubstitutions = onSnapshot(collection(db, "substitutions"), (snapshot) => {
      setSubstitutions(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    const unsubActivities = onSnapshot(collection(db, "activities"), (snapshot) => {
      setAllActivities(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => {
      unsubscribe();
      unsubNominations();
      unsubSubstitutions();
      unsubActivities();
    };
  }, []);

  const handleApproveNomination = async (nom) => {
    try {
      // 1. Update nomination status
      await updateDoc(doc(db, "nominations", nom.id), { status: "approved" });

      // 2. Add task to student's activities
      await addDoc(collection(db, "activities"), {
        userId: nom.userId,
        title: `${nom.competitionTitle}`,
        type: "Competition",
        date: nom.competitionDate || "",
        completed: false,
        priority: "high",
        createdAt: serverTimestamp()
      });

      alert("Nomination approved and task added to student!");
    } catch (e) { console.error(e); }
  };

  const handleRejectNomination = async (nom) => {
    if (window.confirm("Reject this nomination?")) {
      await updateDoc(doc(db, "nominations", nom.id), { status: "rejected" });
    }
  };

  const normalizeCampus = (v) => {
    const s = String(v || "").trim().toLowerCase();
    if (!s) return "";
    if (s === "boys" || s === "boy") return "boys";
    if (s === "girls" || s === "girl") return "girls";
    return s;
  };

  const inferCampusFromClassCode = (classCode) => {
    const raw = String(classCode || "").trim();
    if (!raw) return "";
    const slashIdx = raw.lastIndexOf("/");
    if (slashIdx === -1) return "";
    const suffix = Number(raw.slice(slashIdx + 1));
    if (!Number.isFinite(suffix)) return "";
    if (suffix >= 50) return "girls";
    return "boys";
  };

  const getUserCampus = (u) => normalizeCampus(u?.campus) || inferCampusFromClassCode(u?.classCode);

  const groupedData = users.reduce((acc, user) => {
    if (user.role === "admin" || user.role === "teacher") return acc;
    const campus = getUserCampus(user);
    if (directoryCampus && campus && campus !== directoryCampus) return acc;
    if (directoryCampus && !campus) return acc;
    const grade = user.grade || "Unassigned";
    const classCode = user.classCode || "Unassigned";
    if (!acc[grade]) acc[grade] = {};
    if (!acc[grade][classCode]) acc[grade][classCode] = [];
    acc[grade][classCode].push(user);
    return acc;
  }, {});

  const handleRoleToggle = async (user) => {
    if (window.confirm(`Change ${user.name}'s status?`)) {
      await updateDoc(doc(db, "users", user.id), { isBanned: !user.isBanned });
    }
  };

  const handleDeleteUser = async (user) => {
    if (window.confirm(`Delete ${user.name}'s account?`)) {
      await deleteDoc(doc(db, "users", user.id));
    }
  };

  const teachers = users.filter(u => u.role === "teacher");
  const activeTeachers = teachers.filter(u => u.status === "active");
  const counselors = users.filter(u => u.role === "student_counselor");
  const activeCounselors = counselors.filter(u => u.status === "active");
  const classesByCampus = (campus) => Object.values(SCHOOL_CLASSES[campus] || {}).flat();

  const openTeacherAssign = (teacher) => {
    setSelectedTeacherId(teacher.id);
    setTeacherClassDraft(Array.isArray(teacher.assignedClasses) ? teacher.assignedClasses : []);
    setTeacherAssignCampus(teacher.campus || "boys");
    setShowTeacherAssign(true);
  };

  const saveTeacherAssign = async () => {
    if (!selectedTeacherId) return;
    await updateDoc(doc(db, "users", selectedTeacherId), { assignedClasses: teacherClassDraft, campus: teacherAssignCampus });
    setShowTeacherAssign(false);
  };

  const toggleTeacherClass = (classCode) => {
    setTeacherClassDraft(prev => prev.includes(classCode) ? prev.filter(c => c !== classCode) : [...prev, classCode]);
  };

  const parseJsonFromModel = (raw) => {
    if (!raw) return null;
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    return JSON.parse(match[0]);
  };

  const importScannedPdf = async (file) => {
    setPdfError("");
    setPdfLog([]);
    setPdfImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const pdf = await getDocument({ data: buf }).promise;
      const total = pdf.numPages;
      setPdfProgress({ current: 0, total });

      let processed = 0;
      const maxConcurrent = 3;
      const pageQueue = Array.from({ length: total }, (_, i) => i + 1);

      const runOne = async (pageNum) => {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1.15 });
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: context, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/jpeg", 0.6);
        const base64 = dataUrl.split(",")[1];

        const token = await auth.currentUser?.getIdToken();
        if (!token) throw new Error("Not logged in.");
        if (!chatUrl) throw new Error("AI backend is not configured. Set VITE_CHAT_API_URL.");

        const response = await fetch(chatUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            messages: [
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: `You are a timetable extractor for a scanned school timetable PDF page.

The page may contain multiple class timetables. For EACH class timetable you can see:
- detect its classCode EXACTLY (examples: A12[ENI]/1, A11[CAI]/51)
- extract its timetable as JSON using the exact same shape and rules below

RULES:
1) Return ONLY raw JSON. No markdown.
2) Output shape:
{
  "classes": [
    {
      "classCode": "A12[ENI]/1",
      "grade": "Juniors|Seniors",
      "columns": ["1","2","B1","3","4","5","B2","6","7","8"],
      "schedule": {
        "Mon": {},
        "Tue": {},
        "Wed": {},
        "Thu": {},
        "Fri": {}
      }
    }
  ]
}
3) Day keys must be EXACTLY: Mon,Tue,Wed,Thu,Fri
4) Each cell must be: { "sub": "...", "teacher": "...", "time": "HH:MM-HH:MM" }
5) If teacher name/initials are visible in a cell, extract into "teacher". If not visible, use "".
6) If empty/free, use { "sub": "Free", "teacher": "", "time": "" }
7) If you cannot confidently extract any class on this page, return { "classes": [] }.`,
                  },
                  { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64}` } },
                ],
              },
            ],
            response_format: { type: "json_object" },
          }),
        });

        const resData = await response.json();
        if (!response.ok) {
          const msg = resData?.error?.message || "Failed to connect to the AI service. Please try again.";
          throw new Error(msg);
        }

        const raw = resData?.choices?.[0]?.message?.content;
        const parsed = parseJsonFromModel(raw);
        const classes = Array.isArray(parsed?.classes) ? parsed.classes : [];

        let saved = 0;
        for (const item of classes) {
          const classCode = String(item?.classCode || "").trim();
          if (!classCode || !item?.columns || !item?.schedule) continue;
          const docId = encodeClassCode(classCode);
          await setDoc(
            doc(db, "class_timetables", docId),
            { ...item, classCode, importedAt: new Date().toISOString(), source: "bulk_pdf" },
            { merge: true }
          );
          saved += 1;
        }

        setPdfLog((prev) => [...prev, `Page ${pageNum}/${total}: saved ${saved} class timetable(s)`]);
      };

      const workers = Array.from({ length: Math.min(maxConcurrent, total) }, async () => {
        while (pageQueue.length) {
          const next = pageQueue.shift();
          if (!next) return;
          try {
            await runOne(next);
          } catch (err) {
            setPdfLog(prev => [...prev, `Page ${next}/${total}: failed (${err?.message || "error"})`]);
          } finally {
            processed += 1;
            setPdfProgress({ current: processed, total });
          }
        }
      });

      await Promise.all(workers);
    } catch (e) {
      setPdfError(e.message || "Import failed");
    } finally {
      setPdfImporting(false);
    }
  };

  const renderContent = () => {
    if (activeTab === "timetables") {
      return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div>
              <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Bulk Timetable Import</h3>
              <p style={{ fontSize: "13px", color: "var(--text-dim)" }}>Upload the scanned school PDF once. Timetables will be saved by classCode.</p>
            </div>
            <label className="glass-hover" style={{ padding: "10px 16px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-main)", cursor: pdfImporting ? "not-allowed" : "pointer", opacity: pdfImporting ? 0.6 : 1 }}>
              {pdfImporting ? `Importing ${pdfProgress.current}/${pdfProgress.total}...` : "Upload PDF"}
              <input
                type="file"
                accept="application/pdf"
                hidden
                disabled={pdfImporting}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importScannedPdf(f);
                }}
              />
            </label>
          </div>

          {pdfError && (
            <div style={{ padding: "12px 14px", borderRadius: "12px", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.25)", color: "#ef4444", fontWeight: 700, fontSize: "12px" }}>
              {pdfError}
            </div>
          )}

          <div className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)" }}>
            <div style={{ fontSize: "12px", fontWeight: 800, marginBottom: "12px", color: "var(--text-muted)" }}>IMPORT LOG</div>
            <div className="custom-scrollbar" style={{ maxHeight: "320px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
              {pdfLog.map((line, idx) => (
                <div key={idx} style={{ fontSize: "12px", color: "var(--text-dim)" }}>{line}</div>
              ))}
              {!pdfLog.length && <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>No import run yet.</div>}
            </div>
          </div>
        </motion.div>
      );
    }

    if (activeTab === "sbqs") {
      const sbqs = allActivities.filter(a => a.type === "Quiz" && a.teacherId);
      const filtered = sbqs.filter(a => {
        if (sbqFilters.campus !== "all" && a.campus !== sbqFilters.campus) return false;
        if (sbqFilters.subject && !String(a.title || "").toLowerCase().includes(sbqFilters.subject.toLowerCase())) return false;
        if (sbqFilters.date && a.date !== sbqFilters.date) return false;
        return true;
      }).sort((a, b) => (a.date || "").localeCompare(b.date || ""));

      return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div>
              <h3 style={{ fontSize: "20px", fontWeight: 700 }}>SBQs</h3>
              <p style={{ fontSize: "13px", color: "var(--text-dim)" }}>Filter by campus, subject, and date to see all SBQs system-wide.</p>
            </div>
          </div>

          <div className="glass" style={{ padding: "16px", borderRadius: "var(--radius-xl)", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px" }}>
            <div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", fontWeight: 800 }}>CAMPUS</div>
              <select value={sbqFilters.campus} onChange={e => setSbqFilters({ ...sbqFilters, campus: e.target.value })} style={{ width: "100%" }}>
                <option value="all">All</option>
                <option value="boys">Boys</option>
                <option value="girls">Girls</option>
              </select>
            </div>
            <div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", fontWeight: 800 }}>SUBJECT</div>
              <input value={sbqFilters.subject} onChange={e => setSbqFilters({ ...sbqFilters, subject: e.target.value })} placeholder="e.g. Math" />
            </div>
            <div>
              <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", fontWeight: 800 }}>DATE</div>
              <input type="date" value={sbqFilters.date} onChange={e => setSbqFilters({ ...sbqFilters, date: e.target.value })} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "16px" }}>
            {filtered.map(sbq => (
              <div key={sbq.id} className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)", borderLeft: "4px solid #f59e0b" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "10px" }}>
                  <span style={{ fontSize: "10px", fontWeight: 800, color: "#f59e0b", background: "rgba(245, 158, 11, 0.12)", padding: "4px 8px", borderRadius: "6px" }}>SBQ</span>
                  <span style={{ fontSize: "11px", color: "var(--text-dim)" }}>{sbq.date}</span>
                </div>
                <div style={{ fontSize: "15px", fontWeight: 800, marginBottom: "8px" }}>{sbq.title}</div>
                <div style={{ fontSize: "12px", color: "var(--text-dim)", display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                  <span>Class</span>
                  <span style={{ fontWeight: 800, color: "var(--primary)" }}>{sbq.classCode}</span>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-dim)", display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                  <span>Teacher</span>
                  <span>{sbq.teacherName || "—"}</span>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-dim)", display: "flex", justifyContent: "space-between" }}>
                  <span>Campus</span>
                  <span style={{ textTransform: "capitalize" }}>{sbq.campus || "—"}</span>
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="glass flex-center" style={{ padding: "60px", gridColumn: "1/-1", color: "var(--text-dim)" }}>
                No SBQs yet. SBQs only appear after a teacher creates one.
              </div>
            )}
          </div>
        </motion.div>
      );
    }

    if (activeTab === "teachers") {
      const filteredTeachers = activeTeachers.filter(t => teacherCampusFilter === "all" ? true : t.campus === teacherCampusFilter);
      return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div>
              <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Teachers</h3>
              <p style={{ fontSize: "13px", color: "var(--text-dim)" }}>Assign classes to teachers. Teachers cannot choose classes themselves.</p>
            </div>
            <div className="glass" style={{ padding: "8px", borderRadius: "12px", border: "1px solid var(--border-main)" }}>
              <select value={teacherCampusFilter} onChange={e => setTeacherCampusFilter(e.target.value)}>
                <option value="all">All Campuses</option>
                <option value="boys">Boys</option>
                <option value="girls">Girls</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "16px" }}>
            {filteredTeachers.map(t => (
              <div key={t.id} className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border-main)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "14px", alignItems: "center" }}>
                  <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                    <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: t.avatarColor || "var(--success)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: 900 }}>
                      {t.initials || (t.name || "").slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontSize: "15px", fontWeight: 800 }}>{t.name}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>{t.email}</div>
                    </div>
                  </div>
                  <button onClick={() => openTeacherAssign(t)} style={{ background: "var(--primary)", color: "white", padding: "10px 14px", borderRadius: "12px", fontWeight: 800, fontSize: "12px" }}>
                    Assign Classes
                  </button>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "10px", background: "rgba(16,185,129,0.12)", color: "var(--success)", padding: "4px 10px", borderRadius: "999px", fontWeight: 800 }}>
                    {t.campus?.toUpperCase() || "N/A"}
                  </span>
                  {(t.assignedClasses || []).slice(0, 6).map(c => (
                    <span key={c} style={{ fontSize: "10px", background: "var(--primary-muted)", color: "var(--primary)", padding: "4px 10px", borderRadius: "999px", fontWeight: 700 }}>
                      {c}
                    </span>
                  ))}
                  {(t.assignedClasses || []).length > 6 && (
                    <span style={{ fontSize: "10px", background: "rgba(255,255,255,0.06)", color: "var(--text-dim)", padding: "4px 10px", borderRadius: "999px", fontWeight: 700 }}>
                      +{(t.assignedClasses || []).length - 6} more
                    </span>
                  )}
                  {!(t.assignedClasses || []).length && (
                    <span style={{ fontSize: "10px", background: "rgba(255,255,255,0.06)", color: "var(--text-dim)", padding: "4px 10px", borderRadius: "999px", fontWeight: 700 }}>
                      No classes assigned
                    </span>
                  )}
                </div>
              </div>
            ))}
            {filteredTeachers.length === 0 && (
              <div className="glass flex-center" style={{ padding: "60px", gridColumn: "1/-1", color: "var(--text-dim)" }}>
                No active teachers found.
              </div>
            )}
          </div>
        </motion.div>
      );
    }

    if (activeTab === "counselors") {
      const filteredCounselors = activeCounselors.filter(c => teacherCampusFilter === "all" ? true : c.campus === teacherCampusFilter);
      return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div>
              <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Student Counselors</h3>
              <p style={{ fontSize: "13px", color: "var(--text-dim)" }}>Assign classes to counselors so they can track cohorts and send summons.</p>
            </div>
            <div className="glass" style={{ padding: "8px", borderRadius: "12px", border: "1px solid var(--border-main)" }}>
              <select value={teacherCampusFilter} onChange={e => setTeacherCampusFilter(e.target.value)}>
                <option value="all">All Campuses</option>
                <option value="boys">Boys</option>
                <option value="girls">Girls</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "16px" }}>
            {filteredCounselors.map(c => (
              <div key={c.id} className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border-main)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "14px", alignItems: "center" }}>
                  <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                    <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: c.avatarColor || "var(--success)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontWeight: 900 }}>
                      {c.initials || (c.name || "").slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontSize: "15px", fontWeight: 800 }}>{c.name}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>{c.email}</div>
                    </div>
                  </div>
                  <button onClick={() => openTeacherAssign(c)} style={{ background: "var(--primary)", color: "white", padding: "10px 14px", borderRadius: "12px", fontWeight: 800, fontSize: "12px" }}>
                    Assign Classes
                  </button>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "10px", background: "rgba(16,185,129,0.12)", color: "var(--success)", padding: "4px 10px", borderRadius: "999px", fontWeight: 800 }}>
                    {c.campus?.toUpperCase() || "N/A"}
                  </span>
                  {(c.assignedClasses || []).slice(0, 6).map(code => (
                    <span key={code} style={{ fontSize: "10px", background: "var(--primary-muted)", color: "var(--primary)", padding: "4px 10px", borderRadius: "999px", fontWeight: 700 }}>
                      {code}
                    </span>
                  ))}
                  {(c.assignedClasses || []).length > 6 && (
                    <span style={{ fontSize: "10px", background: "rgba(255,255,255,0.06)", color: "var(--text-dim)", padding: "4px 10px", borderRadius: "999px", fontWeight: 700 }}>
                      +{(c.assignedClasses || []).length - 6} more
                    </span>
                  )}
                  {!(c.assignedClasses || []).length && (
                    <span style={{ fontSize: "10px", background: "rgba(255,255,255,0.06)", color: "var(--text-dim)", padding: "4px 10px", borderRadius: "999px", fontWeight: 700 }}>
                      No classes assigned
                    </span>
                  )}
                </div>
              </div>
            ))}
            {filteredCounselors.length === 0 && (
              <div className="glass flex-center" style={{ padding: "60px", gridColumn: "1/-1", color: "var(--text-dim)" }}>
                No active counselors found.
              </div>
            )}
          </div>
        </motion.div>
      );
    }

    if (activeTab === "substitutions") {
      return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Teacher Substitutions</h3>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button
                onClick={() => setShowSubPlanningModal(true)}
                style={{ background: "rgba(255,255,255,0.06)", color: "white", padding: "10px 20px", borderRadius: "var(--radius-md)", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px", border: "1px solid var(--border-main)" }}
              >
                <Clock size={18} /> Substitution Planning
              </button>
              <button
                onClick={() => setShowSubModal(true)}
                style={{ background: "var(--primary)", color: "white", padding: "10px 20px", borderRadius: "var(--radius-md)", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}
              >
                <UserPlus size={18} /> Add Substitution
              </button>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(400px, 1fr))", gap: "20px" }}>
            {substitutions.length === 0 ? (
              <div className="glass flex-center" style={{ padding: "60px", gridColumn: "1/-1", color: "var(--text-dim)" }}>
                No active substitutions.
              </div>
            ) : (
              substitutions.map(sub => (
                <div key={sub.id} className="glass" style={{ padding: "24px", borderRadius: "var(--radius-xl)", border: "1px solid var(--primary-muted)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px" }}>
                    <div>
                      <h4 style={{ fontSize: "18px", fontWeight: 700, color: "var(--primary)" }}>{sub.classCode}</h4>
                      <p style={{ fontSize: "13px", color: "var(--text-dim)" }}>Period {sub.period} • {sub.date}</p>
                    </div>
                    <div className="flex-center" style={{ width: "40px", height: "40px", background: "rgba(245, 158, 11, 0.1)", borderRadius: "12px", color: "#f59e0b" }}>
                      <RefreshCw size={20} />
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "20px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "12px", color: "var(--text-dim)" }}>Original Teacher:</span>
                      <span style={{ fontSize: "14px", fontWeight: 700 }}>{sub.originalTeacherName}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "12px", color: "var(--text-dim)" }}>Substitute:</span>
                      <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--success)" }}>{sub.substituteTeacherName}</span>
                    </div>
                  </div>
                  <button 
                    onClick={async () => {
                      if(window.confirm("Remove substitution?")) {
                        await deleteDoc(doc(db, "substitutions", sub.id));
                      }
                    }}
                    style={{ width: "100%", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", padding: "12px", borderRadius: "var(--radius-md)", fontWeight: 700, border: "1px solid rgba(239, 68, 68, 0.2)" }}
                  >
                    End Substitution
                  </button>
                </div>
              ))
            )}
          </div>
        </motion.div>
      );
    }

    if (activeTab === "nominations") {
      const pendingNoms = nominations.filter(n => n.status === "pending");
      return (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Pending Nominations ({pendingNoms.length})</h3>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(400px, 1fr))", gap: "20px" }}>
            {pendingNoms.length === 0 ? (
              <div className="glass flex-center" style={{ padding: "60px", gridColumn: "1/-1", color: "var(--text-dim)" }}>
                No pending nominations to review.
              </div>
            ) : (
              pendingNoms.map(nom => (
                <div key={nom.id} className="glass" style={{ padding: "24px", borderRadius: "var(--radius-xl)", border: "1px solid var(--border-main)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px" }}>
                    <div>
                      <h4 style={{ fontSize: "18px", fontWeight: 700, color: "var(--primary)" }}>{nom.competitionTitle}</h4>
                      <p style={{ fontSize: "14px", fontWeight: 600 }}>{nom.userName}</p>
                      <p style={{ fontSize: "12px", color: "var(--text-dim)" }}>{nom.userEmail}</p>
                    </div>
                    <div className="flex-center" style={{ width: "40px", height: "40px", background: "var(--primary-muted)", borderRadius: "12px", color: "var(--primary)" }}>
                      <ClipboardList size={20} />
                    </div>
                  </div>
                  <div className="glass" style={{ padding: "16px", borderRadius: "var(--radius-md)", background: "rgba(255,255,255,0.03)", marginBottom: "20px" }}>
                    <p style={{ fontSize: "13px", lineHeight: "1.6", color: "var(--text-main)" }}>{nom.details}</p>
                  </div>
                  <div style={{ display: "flex", gap: "12px" }}>
                    <button 
                      onClick={() => handleApproveNomination(nom)}
                      className="glass-hover"
                      style={{ flex: 1, background: "var(--primary)", color: "white", padding: "12px", borderRadius: "var(--radius-md)", fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
                    >
                      <CheckCircle size={18} /> Approve
                    </button>
                    <button 
                      onClick={() => handleRejectNomination(nom)}
                      className="glass-hover"
                      style={{ background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", padding: "12px 20px", borderRadius: "var(--radius-md)", fontWeight: 700, border: "1px solid rgba(239, 68, 68, 0.2)" }}
                    >
                      <XCircle size={18} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </motion.div>
      );
    }

    if (selectedGrade && selectedClass) {
      const classStudents = (groupedData[selectedGrade]?.[selectedClass] || []).filter(s => 
        s.name?.toLowerCase().includes(searchQuery.toLowerCase())
      );

      return (
        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button onClick={() => setSelectedClass(null)} className="glass flex-center" style={{ padding: "8px", borderRadius: "50%" }}><ChevronLeft size={20} /></button>
            <div><h3 style={{ fontSize: "20px", fontWeight: 700 }}>{selectedClass}</h3><p style={{ fontSize: "13px", color: "var(--text-dim)" }}>{classStudents.length} Students enrolled</p></div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "16px" }}>
            {classStudents.map(u => <UserCard key={u.id} user={u} onRoleToggle={handleRoleToggle} onDelete={handleDeleteUser} />)}
          </div>
        </motion.div>
      );
    }

    if (selectedGrade) {
      const gradeClasses = Object.keys(groupedData[selectedGrade] || {}).sort();
      return (
        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button onClick={() => setSelectedGrade(null)} className="glass flex-center" style={{ padding: "8px", borderRadius: "50%" }}><ChevronLeft size={20} /></button>
            <h3 style={{ fontSize: "24px", fontWeight: 700 }}>Grade {selectedGrade} Classes</h3>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "20px" }}>
            {gradeClasses.map(code => (
              <motion.button key={code} whileHover={{ y: -5 }} onClick={() => setSelectedClass(code)} className="glass" style={{ padding: "24px", borderRadius: "var(--radius-xl)", textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div><div style={{ fontSize: "18px", fontWeight: 800, color: "var(--primary)" }}>{code}</div><div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{groupedData[selectedGrade][code].length} Students</div></div>
                <ChevronRight size={20} />
              </motion.button>
            ))}
          </div>
        </motion.div>
      );
    }

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
        <div className="glass" style={{ display: "flex", padding: "4px", borderRadius: "12px", width: "fit-content" }}>
          <button
            onClick={() => {
              setDirectoryCampus("boys");
              setSelectedGrade(null);
              setSelectedClass(null);
            }}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 800,
              background: directoryCampus === "boys" ? "var(--primary)" : "transparent",
              color: directoryCampus === "boys" ? "white" : "var(--text-dim)",
              border: "none",
              transition: "all 0.2s"
            }}
          >
            Boys
          </button>
          <button
            onClick={() => {
              setDirectoryCampus("girls");
              setSelectedGrade(null);
              setSelectedClass(null);
            }}
            style={{
              padding: "8px 16px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: 800,
              background: directoryCampus === "girls" ? "var(--primary)" : "transparent",
              color: directoryCampus === "girls" ? "white" : "var(--text-dim)",
              border: "none",
              transition: "all 0.2s"
            }}
          >
            Girls
          </button>
        </div>

        {/* Global Announcement Section */}
        <section className="glass" style={{ padding: "24px", borderRadius: "var(--radius-xl)", border: "1px solid var(--primary-muted)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
            <div style={{ padding: "8px", background: "var(--primary-muted)", borderRadius: "10px", color: "var(--primary)" }}>
              <Megaphone size={20} />
            </div>
            <div>
              <h4 style={{ fontSize: "16px", fontWeight: 700 }}>Global Announcement</h4>
              <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>This will be visible to all students on their dashboard.</p>
            </div>
          </div>
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <input 
              placeholder="Type your message to the school..." 
              style={{ flex: 1 }} 
              value={announcement}
              onChange={e => setAnnouncement(e.target.value)}
            />
            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", color: isHighPriority ? "var(--error)" : "var(--text-dim)", fontWeight: 600 }}>
              <input 
                type="checkbox" 
                checked={isHighPriority} 
                onChange={e => setIsHighPriority(e.target.checked)}
                style={{ cursor: "pointer" }}
              />
              High Priority
            </label>
            <button 
              disabled={sending}
              onClick={handleSendAnnouncement}
              style={{ 
                background: "var(--primary)", 
                color: "white", 
                padding: "0 24px", 
                borderRadius: "var(--radius-md)", 
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: "8px",
                height: "44px",
                opacity: sending ? 0.6 : 1
              }}
            >
              <Send size={18} /> {sending ? "Sending..." : "Post"}
            </button>
          </div>

          {currentAnnouncement && (
            <div className="glass" style={{ 
              marginTop: "16px", 
              padding: "16px", 
              borderRadius: "var(--radius-md)", 
              border: `1px solid ${currentAnnouncement.isHighPriority ? "var(--error)" : "var(--primary-muted)"}`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              background: currentAnnouncement.isHighPriority ? "rgba(239, 68, 68, 0.05)" : "rgba(255,255,255,0.02)"
            }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                  <span style={{ fontSize: "10px", fontWeight: 800, color: currentAnnouncement.isHighPriority ? "var(--error)" : "var(--primary)", textTransform: "uppercase" }}>
                    Live Now {currentAnnouncement.isHighPriority && "(URGENT)"}
                  </span>
                  <span style={{ fontSize: "10px", color: "var(--text-dim)" }}>
                    {new Date(currentAnnouncement.timestamp).toLocaleString()}
                  </span>
                </div>
                <p style={{ fontSize: "13px", color: "var(--text-main)" }}>{currentAnnouncement.text}</p>
              </div>
              <button 
                onClick={handleDeleteAnnouncement}
                style={{ 
                  background: "rgba(239, 68, 68, 0.1)", 
                  color: "var(--error)", 
                  padding: "8px 12px", 
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: 700,
                  border: "1px solid rgba(239, 68, 68, 0.2)",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <Trash2 size={14} /> Remove
              </button>
            </div>
          )}
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "24px" }}>
          {[9, 10, 11, 12].map(grade => {
            const count = Object.values(groupedData[grade] || {}).reduce((s, l) => s + l.length, 0);
            return (
              <motion.button key={grade} whileHover={{ scale: 1.02, y: -5 }} onClick={() => setSelectedGrade(grade)} className="glass" style={{ height: "220px", borderRadius: "var(--radius-xl)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "16px" }}>
                <div style={{ width: "64px", height: "64px", borderRadius: "20px", background: "var(--primary-muted)", display: "flex", alignItems: "center", justifyContent: "center" }}><GraduationCap size={32} color="var(--primary)" /></div>
                <div style={{ textAlign: "center" }}><h3 style={{ fontSize: "24px", fontWeight: 800 }}>Grade {grade}</h3><p style={{ fontSize: "12px", color: "var(--text-muted)" }}>{count} Students Total</p></div>
              </motion.button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "32px", height: "100%" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div>
            <h2 style={{ fontSize: "28px", fontWeight: 700, color: "var(--text-main)", display: "flex", alignItems: "center", gap: "12px" }}><Shield size={24} style={{ color: "var(--primary)" }} /> School Management</h2>
            <p style={{ color: "var(--text-dim)", fontSize: "14px", marginTop: "4px" }}>Manage students, directory, and competition nominations</p>
          </div>
          
          <div className="glass" style={{ display: "flex", padding: "4px", borderRadius: "12px", width: "fit-content" }}>
            <button 
              onClick={() => { setActiveTab("directory"); setSelectedGrade(null); setSelectedClass(null); }}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "directory" ? "var(--primary)" : "transparent",
                color: activeTab === "directory" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s"
              }}
            >
              Directory
            </button>
            <button 
              onClick={() => setActiveTab("nominations")}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "nominations" ? "var(--primary)" : "transparent",
                color: activeTab === "nominations" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s",
                display: "flex", alignItems: "center", gap: "8px"
              }}
            >
              Nominations 
              {nominations.filter(n => n.status === "pending").length > 0 && (
                <span style={{ background: "var(--error)", color: "white", padding: "2px 6px", borderRadius: "50%", fontSize: "10px" }}>
                  {nominations.filter(n => n.status === "pending").length}
                </span>
              )}
            </button>
            <button 
              onClick={() => { setActiveTab("teachers"); setSelectedGrade(null); setSelectedClass(null); }}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "teachers" ? "var(--primary)" : "transparent",
                color: activeTab === "teachers" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s"
              }}
            >
              Teachers
            </button>
            <button 
              onClick={() => { setActiveTab("counselors"); setSelectedGrade(null); setSelectedClass(null); }}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "counselors" ? "var(--primary)" : "transparent",
                color: activeTab === "counselors" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s"
              }}
            >
              Counselors
            </button>
            <button 
              onClick={() => { setActiveTab("sbqs"); setSelectedGrade(null); setSelectedClass(null); }}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "sbqs" ? "var(--primary)" : "transparent",
                color: activeTab === "sbqs" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s"
              }}
            >
              SBQs
            </button>
            <button 
              onClick={() => { setActiveTab("timetables"); setSelectedGrade(null); setSelectedClass(null); }}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "timetables" ? "var(--primary)" : "transparent",
                color: activeTab === "timetables" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s"
              }}
            >
              Timetables
            </button>
            <button 
              onClick={() => setActiveTab("substitutions")}
              style={{
                padding: "8px 16px", borderRadius: "8px", fontSize: "13px", fontWeight: 600,
                background: activeTab === "substitutions" ? "var(--primary)" : "transparent",
                color: activeTab === "substitutions" ? "white" : "var(--text-dim)",
                border: "none", transition: "all 0.2s"
              }}
            >
              Substitutions
            </button>
          </div>
        </div>
        <button onClick={() => setShowAddModal(true)} style={{ background: "var(--primary)", color: "white", padding: "12px 24px", borderRadius: "var(--radius-md)", fontWeight: 700, display: "flex", alignItems: "center", gap: "8px" }}><UserPlus size={18} /> Add User</button>
      </header>

      <div className="custom-scrollbar" style={{ flex: 1, overflowY: "auto", paddingRight: "10px" }}>{renderContent()}</div>

      <AnimatePresence>
        {showAddModal && <AddUserModal onClose={() => setShowAddModal(false)} />}
        {showSubModal && <SubstitutionModal onClose={() => setShowSubModal(false)} users={users} />}
        {showSubPlanningModal && <SubstitutionPlanningModal onClose={() => setShowSubPlanningModal(false)} users={users} />}
        {showTeacherAssign && (
          <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 9999, padding: "20px", backdropFilter: "blur(6px)" }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass" style={{ width: "100%", maxWidth: "720px", padding: "28px", borderRadius: "var(--radius-xl)", background: "rgba(10,10,15,0.92)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "18px", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: "18px", fontWeight: 800 }}>Assign Classes</div>
                  <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>Select the classes this teacher can operate in.</div>
                </div>
                <button onClick={() => setShowTeacherAssign(false)}><X size={20} /></button>
              </div>

              <div className="glass" style={{ padding: "14px", borderRadius: "14px", marginBottom: "14px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 800, marginBottom: "6px" }}>CAMPUS</div>
                    <select
                      value={teacherAssignCampus}
                      onChange={(e) => setTeacherAssignCampus(e.target.value)}
                      style={{ width: "100%" }}
                    >
                      <option value="boys">Boys</option>
                      <option value="girls">Girls</option>
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 800, marginBottom: "6px" }}>SELECTED</div>
                    <div style={{ fontSize: "14px", fontWeight: 800 }}>{teacherClassDraft.length}</div>
                  </div>
                </div>
              </div>

              <div className="custom-scrollbar" style={{ maxHeight: "380px", overflowY: "auto", display: "flex", flexWrap: "wrap", gap: "8px", paddingRight: "8px" }}>
                {(() => {
                  const list = classesByCampus(teacherAssignCampus);
                  return list.map(code => {
                    const selected = teacherClassDraft.includes(code);
                    return (
                      <button
                        key={code}
                        onClick={() => toggleTeacherClass(code)}
                        style={{
                          fontSize: "12px",
                          padding: "8px 10px",
                          borderRadius: "12px",
                          border: `1px solid ${selected ? "var(--primary)" : "var(--border-main)"}`,
                          background: selected ? "var(--primary-muted)" : "rgba(255,255,255,0.03)",
                          color: selected ? "var(--primary)" : "var(--text-dim)",
                          fontWeight: 800
                        }}
                      >
                        {code}
                      </button>
                    );
                  });
                })()}
              </div>

              <div style={{ display: "flex", gap: "12px", marginTop: "18px" }}>
                <button onClick={() => setShowTeacherAssign(false)} style={{ flex: 1, background: "rgba(255,255,255,0.05)", padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", color: "var(--text-main)", fontWeight: 800 }}>
                  Cancel
                </button>
                <button onClick={saveTeacherAssign} style={{ flex: 1, background: "var(--primary)", color: "white", padding: "12px", borderRadius: "12px", border: "none", fontWeight: 900 }}>
                  Save
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SubstitutionPlanningModal({ onClose, users }) {
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [planError, setPlanError] = useState("");
  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    campus: "boys",
    absentTeacherId: ""
  });
  const [periodPlans, setPeriodPlans] = useState([]);

  const teachers = useMemo(
    () => users.filter(u => u.role === "teacher" && u.status === "active"),
    [users]
  );
  const campusTeachers = useMemo(
    () => teachers.filter(t => (t.campus || "").toLowerCase() === form.campus),
    [teachers, form.campus]
  );
  const absentTeacher = useMemo(
    () => campusTeachers.find(t => t.id === form.absentTeacherId),
    [campusTeachers, form.absentTeacherId]
  );

  const getDayFromDate = (dateStr) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return days[new Date(dateStr).getDay()];
  };

  const isBusyCell = (cell) => {
    if (!cell) return false;
    const sub = String(cell.sub || "").toLowerCase();
    if (!sub) return false;
    if (sub === "free") return false;
    if (sub === "break") return false;
    if (sub === "lunch") return false;
    return true;
  };

  const normalizeName = (name) => String(name || "").toLowerCase().replace(/\s+/g, " ").trim();
  const CLASS_PATTERN = /^A\d{1,2}\[[^\]]+\](?:\[[^\]]+\])?\/\d{1,2}(?:\[[^\]]+\])?$/i;

  const extractClassCode = (cell) => {
    if (!cell || typeof cell !== "object") return "";
    const candidates = [
      cell.classCode,
      cell.class,
      cell.group,
      cell.section,
      cell.sub,
      cell.text,
      cell.content,
      cell.raw,
    ];

    for (const c of candidates) {
      if (!c) continue;
      const s = String(c).trim();
      if (!s) continue;
      if (CLASS_PATTERN.test(s)) return s;
      const m = s.match(CLASS_PATTERN);
      if (m?.[0]) return m[0];
    }
    return "";
  };

  const teacherMatches = (teacherField, teacherName) => {
    const a = normalizeName(teacherField);
    const b = normalizeName(teacherName);
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.includes(b) || b.includes(a)) return true;
    const tokens = b.split(" ").filter(Boolean);
    if (!tokens.length) return false;
    const hits = tokens.filter(t => a.includes(t)).length;
    return hits >= Math.min(2, tokens.length);
  };

  const createNotification = async (userId, title, body) => {
    await addDoc(collection(db, "notifications"), {
      userId,
      title,
      body,
      type: "substitution",
      createdAt: serverTimestamp(),
      read: false
    });
  };

  const loadDailyNeedsAndSuggestions = async () => {
    setLoading(true);
    setPlanError("");
    try {
      if (!absentTeacher?.id) {
        setPlanError("Select an absent teacher.");
        return;
      }

      const dayKey = getDayFromDate(form.date);
      if (!dayKey || dayKey === "Sun" || dayKey === "Sat") {
        setPlanError("Select a school day.");
        return;
      }

      const assigned = Array.isArray(absentTeacher.assignedClasses) ? absentTeacher.assignedClasses : [];

      const existingSubsSnap = await getDocs(query(collection(db, "substitutions"), where("date", "==", form.date), where("active", "==", true)));
      const existingSubs = existingSubsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      const subPeriodsByTeacher = new Map();
      existingSubs.forEach(s => {
        const id = s.substituteTeacherId;
        if (!id) return;
        const set = subPeriodsByTeacher.get(id) || new Set();
        set.add(String(s.period));
        subPeriodsByTeacher.set(id, set);
      });

      const byAbsentTeacherPeriod = new Map();
      existingSubs.forEach(s => {
        if (String(s.originalTeacherId || "") !== String(absentTeacher.id)) return;
        const key = `${String(s.period)}|${String(s.classCode || "")}`;
        byAbsentTeacherPeriod.set(key, s);
      });

      const absentTtSnap = await getDoc(doc(db, "timetables", absentTeacher.id));
      if (!absentTtSnap.exists()) {
        setPlanError("This teacher has no uploaded timetable. Upload it first, then plan substitutions.");
        setPeriodPlans([]);
        setStep(3);
        return;
      }
      const absentTt = absentTtSnap.data();
      const absentAnalysis = analyzeTeacherDaySchedule(absentTt, dayKey);
      if (!absentAnalysis.teachingSlots.length) {
        setPlanError("No timetable data found for the selected day.");
        setPeriodPlans([]);
        setStep(3);
        return;
      }

      let requiredPeriods = absentAnalysis.teachingSlots.map((slot) => ({
        period: slot.period,
        classCode: slot.classCode || extractClassCode(slot.cell),
        campus: form.campus,
        subject: slot.sub || slot.cell?.sub || "",
        time: slot.time || slot.cell?.time || "",
        start: slot.start,
        end: slot.end,
      }));
      if (!requiredPeriods.length) {
        setPlanError("No teaching periods found for this teacher on the selected date.");
        setPeriodPlans([]);
        setStep(3);
        return;
      }

      const missingClass = requiredPeriods.filter(p => !p.classCode);
      if (missingClass.length) {
        if (!assigned.length) {
          setPlanError("Some teaching periods have no classCode in the teacher timetable, and this teacher has no assignedClasses to map them. Assign classes first.");
          setPeriodPlans([]);
          setStep(3);
          return;
        }

        const classTimetables = [];
        for (const classCode of assigned) {
          const snap = await getDoc(doc(db, "class_timetables", encodeClassCode(classCode)));
          if (!snap.exists()) continue;
          classTimetables.push({ classCode, ...snap.data() });
        }

        requiredPeriods = requiredPeriods.map((p) => {
          if (p.classCode) return p;
          for (const tt of classTimetables) {
            const schedule = tt?.schedule?.[dayKey];
            if (!schedule) continue;
            const cell = schedule?.[String(p.period)];
            if (!cell) continue;
            if (!isBusyCell(cell)) continue;
            const cellTeacher = cell?.teacher || cell?.t || "";
            if (!teacherMatches(cellTeacher, absentTeacher.name)) continue;
            return {
              ...p,
              classCode: tt.classCode,
              subject: p.subject || cell?.sub || "",
              time: p.time || cell?.time || ""
            };
          }
          return p;
        });
      }

      const candidates = campusTeachers.filter(t => t.id !== absentTeacher.id);

      const metaByTeacherId = new Map();

      const concurrency = 8;
      let idx = 0;
      const workers = new Array(concurrency).fill(0).map(async () => {
        while (idx < candidates.length) {
          const current = candidates[idx++];
          const ttSnap = await getDoc(doc(db, "timetables", current.id));
          if (!ttSnap.exists()) continue;
          const tt = ttSnap.data();
          const analysis = analyzeTeacherDaySchedule(tt, dayKey);
          const totalLoad = analysis.teachingLoad;
          if (totalLoad >= 6) continue;

          metaByTeacherId.set(current.id, {
            totalLoad,
            freeSlots: analysis.freeSlots,
          });
        }
      });
      await Promise.all(workers);

      const plans = requiredPeriods.map((p) => {
        const cand = [];
        for (const t of candidates) {
          const meta = metaByTeacherId.get(t.id);
          if (!meta) continue;
          if (meta.totalLoad >= 6) continue;
          if (!isRangeInsideTeacherFreeTime({ start: p.start, end: p.end }, meta.freeSlots)) continue;
          const alreadySubbingPeriod = subPeriodsByTeacher.get(t.id)?.has(String(p.period));
          if (alreadySubbingPeriod) continue;
          cand.push({ id: t.id, name: t.name, totalLoad: meta.totalLoad });
        }
        cand.sort((a, b) => (a.totalLoad ?? 0) - (b.totalLoad ?? 0));

        const existingKey = `${String(p.period)}|${String(p.classCode || "")}`;
        const existing = byAbsentTeacherPeriod.get(existingKey);
        const preferredId = existing?.substituteTeacherId || "";

        return {
          ...p,
          candidates: cand,
          selectedSubId: preferredId || (cand[0]?.id || ""),
          existingSubId: existing?.id || "",
          assignedClasses: assigned
        };
      });

      setPeriodPlans(plans);
      setStep(3);
    } catch (e) {
      setPlanError(e?.message || "Failed to build substitution plan.");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPlan = async () => {
    setLoading(true);
    setPlanError("");
    try {
      if (!absentTeacher?.id) {
        setPlanError("Select an absent teacher.");
        return;
      }
      if (!periodPlans.length) {
        setPlanError("No periods to plan.");
        return;
      }
      const missing = periodPlans.filter(p => !p.selectedSubId || !p.classCode);
      if (missing.length) {
        setPlanError("Choose a class and a substitute for every teaching period.");
        return;
      }

      const existingSubsSnap = await getDocs(query(collection(db, "substitutions"), where("date", "==", form.date), where("active", "==", true)));
      const existingSubs = existingSubsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      const byKey = new Map();
      existingSubs.forEach(s => {
        const key = `${String(s.originalTeacherId || "")}|${String(s.period || "")}|${String(s.classCode || "")}`;
        byKey.set(key, s);
      });

      const teacherById = new Map(teachers.map(t => [t.id, t]));

      const batch = writeBatch(db);
      const created = [];
      for (const p of periodPlans) {
        const subTeacher = teacherById.get(p.selectedSubId);
        if (!subTeacher) continue;

        const key = `${String(absentTeacher.id)}|${String(p.period)}|${String(p.classCode || "")}`;
        const existing = byKey.get(key);

        if (existing?.id) {
          batch.update(doc(db, "substitutions", existing.id), {
            campus: form.campus,
            originalTeacherName: absentTeacher?.name || "",
            substituteTeacherId: subTeacher.id,
            substituteTeacherName: subTeacher.name,
            active: true
          });
          created.push({ id: existing.id, period: p.period, classCode: p.classCode, substituteTeacherId: subTeacher.id, substituteTeacherName: subTeacher.name });
        } else {
          const ref = doc(collection(db, "substitutions"));
          batch.set(ref, {
            date: form.date,
            period: String(p.period),
            classCode: p.classCode,
            campus: form.campus,
            originalTeacherId: absentTeacher.id,
            originalTeacherName: absentTeacher?.name || "",
            substituteTeacherId: subTeacher.id,
            substituteTeacherName: subTeacher.name,
            active: true,
            createdAt: serverTimestamp()
          });
          created.push({ id: ref.id, period: p.period, classCode: p.classCode, substituteTeacherId: subTeacher.id, substituteTeacherName: subTeacher.name });
        }
      }

      await batch.commit();

      for (const s of created) {
        await createNotification(s.substituteTeacherId, "Substitution Assigned", `You are assigned to substitute ${s.classCode} (Period ${s.period}) on ${form.date}.`);
        await createNotification(absentTeacher.id, "Substitution Covered", `${s.substituteTeacherName} will cover ${s.classCode} (Period ${s.period}) on ${form.date}.`);
      }

      const admins = users.filter(u => u.role === "admin");
      if (admins.length) {
        for (const a of admins) {
          await createNotification(a.id, "Daily Substitution Plan", `A daily plan was confirmed for ${absentTeacher?.name || "a teacher"} on ${form.date}.`);
        }
      }

      onClose();
    } catch (e) {
      setPlanError(e?.message || "Failed to save daily plan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 1000, padding: "20px" }}>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="glass"
        style={{
          width: "100%",
          maxWidth: "760px",
          padding: "32px",
          borderRadius: "var(--radius-xl)",
          background: "rgba(10,10,15,0.96)",
          border: "1px solid var(--border-bright)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.6)"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px", alignItems: "center" }}>
          <div>
            <h3 style={{ fontSize: "20px", fontWeight: 800 }}>Substitution Planning</h3>
            <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>Plan substitutions before the school day starts.</div>
          </div>
          <button onClick={onClose}><X size={20} /></button>
        </div>

        {planError && (
          <div style={{ marginBottom: "14px", background: "rgba(239, 68, 68, 0.12)", border: "1px solid rgba(239, 68, 68, 0.25)", color: "#ef4444", padding: "10px 12px", borderRadius: "12px", fontSize: "13px", fontWeight: 700 }}>
            {planError}
          </div>
        )}

        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", gap: "12px" }}>
              <button
                onClick={() => setForm({ ...form, campus: "boys", absentTeacherId: "" })}
                style={{ flex: 1, padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", background: form.campus === "boys" ? "var(--primary)" : "rgba(255,255,255,0.05)", color: "white", fontWeight: 900 }}
              >
                Boys
              </button>
              <button
                onClick={() => setForm({ ...form, campus: "girls", absentTeacherId: "" })}
                style={{ flex: 1, padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", background: form.campus === "girls" ? "var(--primary)" : "rgba(255,255,255,0.05)", color: "white", fontWeight: 900 }}
              >
                Girls
              </button>
            </div>
            <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
              <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Choose Date</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
            </div>
            <button onClick={() => setStep(2)} style={{ background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900 }}>
              Continue
            </button>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
              <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Absent Teacher</label>
              <select value={form.absentTeacherId} onChange={e => setForm({ ...form, absentTeacherId: e.target.value })}>
                <option value="">Select Teacher...</option>
                {campusTeachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", gap: "12px" }}>
              <button
                onClick={() => setStep(1)}
                style={{ background: "rgba(255,255,255,0.06)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900, border: "1px solid var(--border-main)" }}
              >
                Back
              </button>
              <button
                disabled={!form.absentTeacherId || loading}
                onClick={loadDailyNeedsAndSuggestions}
                style={{ flex: 1, background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900, opacity: !form.absentTeacherId || loading ? 0.6 : 1 }}
              >
                {loading ? "Loading..." : "Build Plan"}
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="glass" style={{ padding: "14px", borderRadius: "14px", background: "rgba(255,255,255,0.03)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ fontWeight: 900 }}>{absentTeacher?.name || ""}</div>
                <div style={{ fontSize: "12px", color: "var(--text-dim)", fontWeight: 800 }}>{form.date}</div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 800 }}>Periods that need replacement</div>
              {periodPlans.length === 0 ? (
                <div className="glass flex-center" style={{ padding: "40px", borderRadius: "14px", color: "var(--text-dim)" }}>
                  No periods found.
                </div>
              ) : (
                <div className="custom-scrollbar" style={{ maxHeight: "340px", overflowY: "auto", paddingRight: "8px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  {periodPlans.map((p, i) => (
                    <div key={`${p.period}|${p.classCode}|${i}`} className="glass" style={{ padding: "14px", borderRadius: "14px", border: "1px solid var(--border-main)", background: "rgba(255,255,255,0.03)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginBottom: "10px" }}>
                        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 900 }}>Period {p.period}</span>
                          <span style={{ fontSize: "12px", color: "var(--text-dim)", fontWeight: 800 }}>{p.classCode || "Class not detected"}</span>
                          {!!p.time && <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 700 }}>{p.time}</span>}
                        </div>
                        <span style={{ fontSize: "11px", background: "var(--primary-muted)", color: "var(--primary)", padding: "4px 10px", borderRadius: "999px", fontWeight: 900 }}>
                          {p.candidates?.length || 0} suggestions
                        </span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "10px" }}>
                        {!p.classCode && Array.isArray(p.assignedClasses) && p.assignedClasses.length > 0 && (
                          <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 800 }}>Class</div>
                            <select
                              value={p.classCode || ""}
                              onChange={(e) => {
                                const next = e.target.value;
                                setPeriodPlans((prev) => prev.map((x, idx) => idx === i ? { ...x, classCode: next } : x));
                              }}
                              style={{ flex: 1, minWidth: "220px" }}
                            >
                              <option value="">Select class...</option>
                              {p.assignedClasses.map((code) => (
                                <option key={code} value={code}>{code}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                          <div style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 800 }}>Substitute</div>
                          <select
                            value={p.selectedSubId}
                            onChange={(e) => {
                              const next = e.target.value;
                              setPeriodPlans((prev) => prev.map((x, idx) => idx === i ? { ...x, selectedSubId: next } : x));
                            }}
                            style={{ flex: 1, minWidth: "220px" }}
                          >
                            <option value="">Select teacher...</option>
                            {(p.candidates || []).map(c => (
                              <option key={c.id} value={c.id}>
                                {c.name} (load {c.totalLoad})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "12px" }}>
              <button
                onClick={() => setStep(2)}
                style={{ background: "rgba(255,255,255,0.06)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900, border: "1px solid var(--border-main)" }}
              >
                Back
              </button>
              <button
                disabled={loading || periodPlans.length === 0}
                onClick={handleConfirmPlan}
                style={{ flex: 1, background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900, opacity: loading || periodPlans.length === 0 ? 0.6 : 1 }}
              >
                {loading ? "Saving..." : "Confirm Daily Plan"}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}

function AddUserModal({ onClose }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "student", campus: "boys", grade: "12", classCode: "" });
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const handleAdd = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSubmitError("");
    try {
      const secondaryApp = getApps().find((a) => a.name === "userCreation") || initializeApp(firebaseConfig, "userCreation");
      const secondaryAuth = getAuth(secondaryApp);

      const cred = await createUserWithEmailAndPassword(secondaryAuth, form.email, form.password);
      const uid = cred.user.uid;
      await signOut(secondaryAuth);

      const userData = {
        name: form.name,
        email: form.email,
        role: form.role,
        campus: form.campus,
        grade: form.grade,
        classCode: form.classCode,
        assignedClasses: [],
        status: "active",
        profileComplete: true,
        avatarColor: form.role === "admin" ? "var(--primary)" : (form.role === "teacher" || form.role === "student_counselor") ? "var(--success)" : "var(--accent)",
        initials: form.name.split(" ").slice(0, 2).map(n => n[0]).join("").toUpperCase(),
        createdAt: serverTimestamp()
      };

      if (form.role === "teacher") {
        delete userData.grade;
        delete userData.classCode;
      }

      if (form.role === "student_counselor") {
        delete userData.grade;
        delete userData.classCode;
      }

      if (form.role === "admin") {
        delete userData.grade;
        delete userData.classCode;
      }

      await setDoc(doc(db, "users", uid), userData);
      onClose();
      alert("Account created successfully.");
    } catch (e) {
      console.error(e);
      const msg = e?.message || "Failed to create account.";
      setSubmitError(msg);
      alert(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 1000, padding: "20px" }}>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        style={{
          width: "100%",
          maxWidth: "500px",
          padding: "32px",
          borderRadius: "var(--radius-xl)",
          background: "rgba(10,10,15,0.96)",
          border: "1px solid var(--border-bright)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "24px" }}>
          <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Add New School Member</h3>
          <button onClick={onClose}><X size={20} /></button>
        </div>
        <form onSubmit={handleAdd} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <input placeholder="Full Name" required value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
          <input placeholder="Email Address" type="email" required value={form.email} onChange={e => setForm({...form, email: e.target.value})} />
          <input placeholder="Temporary Password" type="password" required value={form.password} onChange={e => setForm({...form, password: e.target.value})} />
          
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
              <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Role</label>
              <select value={form.role} onChange={e => setForm({...form, role: e.target.value})}>
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
                <option value="student_counselor">Student Counselor</option>
                <option value="admin">Administrator</option>
              </select>
            </div>
            {(form.role === "student" || form.role === "student_counselor") && (
              <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Campus</label>
                <select value={form.campus} onChange={e => setForm({...form, campus: e.target.value, classCode: ""})}>
                  <option value="boys">Boys</option>
                  <option value="girls">Girls</option>
                </select>
              </div>
            )}
          </div>

          {form.role === "student" && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Grade</label>
                <select value={form.grade} onChange={e => setForm({...form, grade: e.target.value, classCode: ""})}>
                  {[9,10,11,12].map(g => <option key={g} value={g}>Grade {g}</option>)}
                </select>
              </div>
              <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Assigned Class</label>
                <select required value={form.classCode} onChange={e => setForm({...form, classCode: e.target.value})}>
                  <option value="" disabled>Select Class</option>
                  {SCHOOL_CLASSES[form.campus][form.grade].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
          )}

          {submitError && (
            <div style={{ marginTop: "-6px", color: "var(--error)", fontSize: "13px", fontWeight: 700 }}>
              {submitError}
            </div>
          )}

          <button type="submit" disabled={loading} style={{ background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 700, marginTop: "12px" }}>
            {loading ? <Loader2 className="spin" /> : "Create Member Profile"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

function UserCard({ user, onRoleToggle, onDelete }) {
  const isTeacher = user.role === "teacher";
  const isAdmin = user.role === "admin";
  
  return (
    <motion.div layout className="glass" style={{ 
      padding: "20px", 
      borderRadius: "var(--radius-xl)", 
      border: user.isBanned ? "1px solid var(--error)" : "1px solid var(--border-main)",
      display: "flex",
      flexDirection: "column",
      gap: "16px",
      overflow: "hidden"
    }}>
      <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
        <div style={{ 
          width: "48px", 
          height: "48px", 
          borderRadius: "14px", 
          backgroundColor: user.avatarType === "logo" ? "white" : (user.avatarColor || "var(--primary)"), 
          backgroundImage: user.avatarType === "logo" ? `url(${user.photoURL})` : 'none',
          backgroundSize: "contain",
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center",
          display: "flex", 
          alignItems: "center", 
          justifyContent: "center", 
          fontWeight: 800, 
          color: "white",
          flexShrink: 0,
          border: "none",
          padding: user.avatarType === "logo" ? "8px" : "0"
        }}>
          {user.avatarType === "initials" && user.initials}
          {!user.avatarType && user.initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px" }}>
            <h4 style={{ 
              fontSize: "15px", 
              fontWeight: 700, 
              whiteSpace: "nowrap", 
              overflow: "hidden", 
              textOverflow: "ellipsis" 
            }}>
              {toTitleCase(user.name)}
            </h4>
            {isAdmin && <ShieldCheck size={14} color="var(--primary)" style={{ flexShrink: 0 }} />}
            {isTeacher && <Briefcase size={14} color="var(--success)" style={{ flexShrink: 0 }} />}
          </div>
          <p style={{ 
            fontSize: "12px", 
            color: "var(--text-dim)",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis"
          }}>{user.email}</p>
        </div>
        <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
          <button onClick={() => onRoleToggle(user)} style={{ padding: "8px", borderRadius: "8px", color: user.isBanned ? "var(--success)" : "var(--warning)" }}>
            {user.isBanned ? <UserCheck size={16} /> : <UserMinus size={16} />}
          </button>
          <button onClick={() => onDelete(user)} style={{ padding: "8px", borderRadius: "8px", color: "var(--error)" }}>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div style={{ display: "flex", gap: "8px" }}>
        <span style={{ fontSize: "10px", background: isAdmin ? "var(--primary)" : isTeacher ? "var(--success)" : "var(--bg-card-hover)", color: "white", padding: "4px 10px", borderRadius: "6px", fontWeight: 800 }}>
          {user.role?.toUpperCase() || "STUDENT"}
        </span>
        <span style={{ fontSize: "10px", background: "var(--primary-muted)", color: "var(--primary)", padding: "4px 10px", borderRadius: "6px", fontWeight: 600 }}>
          {user.classCode}
        </span>
      </div>
    </motion.div>
  );
}

function SubstitutionModal({ onClose, users }) {
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(1);
  const [availableSubs, setAvailableSubs] = useState([]);
  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    campus: "boys",
    absentTeacherId: "",
    period: "1",
    classCode: "",
  });

  const teachers = users.filter(u => u.role === "teacher" && u.status === "active");
  const campusTeachers = teachers.filter(t => t.campus === form.campus);
  const absentTeacher = teachers.find(t => t.id === form.absentTeacherId);

  const getDayFromDate = (dateStr) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return days[new Date(dateStr).getDay()];
  };

  const computeAvailability = async () => {
    setLoading(true);
    try {
      const dayKey = getDayFromDate(form.date);
      const q = query(collection(db, "substitutions"), where("date", "==", form.date), where("active", "==", true));
      const subsSnap = await getDocs(q);
      const subs = subsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      const subPeriodsByTeacher = new Map();
      subs.forEach(s => {
        const id = s.substituteTeacherId;
        if (!id) return;
        const set = subPeriodsByTeacher.get(id) || new Set();
        set.add(String(s.period));
        subPeriodsByTeacher.set(id, set);
      });

      const candidates = campusTeachers.filter(t => t.id !== form.absentTeacherId);
      const results = [];
      const absentTtSnap = await getDoc(doc(db, "timetables", form.absentTeacherId));
      if (!absentTtSnap.exists()) {
        throw new Error("Absent teacher has no uploaded timetable.");
      }
      const absentAnalysis = analyzeTeacherDaySchedule(absentTtSnap.data(), dayKey);
      const targetSlot = absentAnalysis.teachingSlots.find((slot) => String(slot.period) === String(form.period));
      if (!targetSlot) {
        throw new Error("Selected period is not a teaching period on the absent teacher's timetable.");
      }

      for (const t of candidates) {
        const ttSnap = await getDoc(doc(db, "timetables", t.id));
        if (!ttSnap.exists()) continue;
        const analysis = analyzeTeacherDaySchedule(ttSnap.data(), dayKey);
        const totalLoad = analysis.teachingLoad;
        if (totalLoad >= 6) continue;
        if (!isRangeInsideTeacherFreeTime({ start: targetSlot.start, end: targetSlot.end }, analysis.freeSlots)) continue;

        const periodKey = String(form.period);
        const alreadySubbingPeriod = subPeriodsByTeacher.get(t.id)?.has(periodKey);
        if (alreadySubbingPeriod) continue;

        results.push({ ...t, totalLoad });
      }

      setAvailableSubs(results.sort((a, b) => (a.totalLoad ?? 0) - (b.totalLoad ?? 0)));
      setStep(4);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const createNotification = async (userId, title, body) => {
    await addDoc(collection(db, "notifications"), {
      userId,
      title,
      body,
      type: "substitution",
      createdAt: serverTimestamp(),
      read: false
    });
  };

  const handleConfirm = async (subTeacher) => {
    setLoading(true);
    try {
      await addDoc(collection(db, "substitutions"), {
        date: form.date,
        period: form.period,
        classCode: form.classCode,
        campus: form.campus,
        originalTeacherId: form.absentTeacherId,
        originalTeacherName: absentTeacher?.name || "",
        substituteTeacherId: subTeacher.id,
        substituteTeacherName: subTeacher.name,
        createdAt: serverTimestamp(),
        active: true
      });

      await createNotification(subTeacher.id, "Substitution Assigned", `You are assigned to substitute ${form.classCode} (Period ${form.period}) on ${form.date}.`);
      if (form.absentTeacherId) {
        await createNotification(form.absentTeacherId, "Substitution Covered", `${subTeacher.name} will cover ${form.classCode} (Period ${form.period}) on ${form.date}.`);
      }

      const admins = users.filter(u => u.role === "admin");
      for (const a of admins) {
        await createNotification(a.id, "Substitution Created", `${subTeacher.name} assigned for ${form.classCode} (Period ${form.period}) on ${form.date}.`);
      }

      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 1000, padding: "20px" }}>
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass" style={{ width: "100%", maxWidth: "520px", padding: "32px", borderRadius: "var(--radius-xl)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "24px" }}>
          <h3 style={{ fontSize: "20px", fontWeight: 700 }}>Assign Substitute</h3>
          <button onClick={onClose}><X size={20} /></button>
        </div>

        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
              <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Select Campus</label>
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  onClick={() => setForm({ ...form, campus: "boys", absentTeacherId: "", classCode: "" })}
                  style={{ flex: 1, padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", background: form.campus === "boys" ? "var(--primary)" : "rgba(255,255,255,0.05)", color: "white", fontWeight: 900 }}
                >
                  Boys
                </button>
                <button
                  onClick={() => setForm({ ...form, campus: "girls", absentTeacherId: "", classCode: "" })}
                  style={{ flex: 1, padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", background: form.campus === "girls" ? "var(--primary)" : "rgba(255,255,255,0.05)", color: "white", fontWeight: 900 }}
                >
                  Girls
                </button>
              </div>
            </div>
            <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
              <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Date of Absence</label>
              <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
            </div>
            <button onClick={() => setStep(2)} style={{ background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900 }}>
              Continue
            </button>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
              <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Absent Teacher</label>
              <select value={form.absentTeacherId} onChange={e => setForm({ ...form, absentTeacherId: e.target.value, classCode: "" })}>
                <option value="">Select Teacher...</option>
                {campusTeachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div style={{ display: "flex", gap: "12px" }}>
              <button onClick={() => setStep(1)} style={{ flex: 1, background: "rgba(255,255,255,0.05)", padding: "14px", borderRadius: "var(--radius-md)" }}>Back</button>
              <button disabled={!form.absentTeacherId} onClick={() => setStep(3)} style={{ flex: 2, background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900, opacity: !form.absentTeacherId ? 0.6 : 1 }}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Period</label>
                <select value={form.period} onChange={e => setForm({ ...form, period: e.target.value })}>
                  {["1","2","3","4","5","6","7","8"].map(p => <option key={p} value={p}>Period {p}</option>)}
                </select>
              </div>
              <div className="flex-col" style={{ display: "flex", gap: "8px" }}>
                <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Class</label>
                <select value={form.classCode} onChange={e => setForm({ ...form, classCode: e.target.value })}>
                  <option value="">Select Class...</option>
                  {(absentTeacher?.assignedClasses || []).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: "flex", gap: "12px" }}>
              <button onClick={() => setStep(2)} style={{ flex: 1, background: "rgba(255,255,255,0.05)", padding: "14px", borderRadius: "var(--radius-md)" }}>Back</button>
              <button disabled={!form.classCode} onClick={computeAvailability} style={{ flex: 2, background: "var(--primary)", color: "white", padding: "14px", borderRadius: "var(--radius-md)", fontWeight: 900, opacity: !form.classCode ? 0.6 : 1 }}>
                {loading ? <Loader2 className="spin" size={18} /> : "Show Substitute Teachers"}
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ fontSize: "12px", color: "var(--text-dim)" }}>
              Only teachers with less than 6 lessons in their timetable and free in Period {form.period} are shown.
            </div>
            <div className="custom-scrollbar" style={{ maxHeight: "320px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}>
              {availableSubs.map(t => (
                <button key={t.id} onClick={() => handleConfirm(t)} className="glass-hover" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", borderRadius: "var(--radius-md)", border: "1px solid var(--border-main)", textAlign: "left", background: "rgba(255,255,255,0.02)" }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "14px" }}>{t.name}</div>
                    <div style={{ fontSize: "11px", color: "var(--text-dim)" }}>Load today: {t.totalLoad}</div>
                  </div>
                  <Check size={18} color="var(--primary)" />
                </button>
              ))}
              {availableSubs.length === 0 && (
                <div className="glass flex-center" style={{ padding: "40px", color: "var(--text-dim)" }}>
                  No available substitute teachers found.
                </div>
              )}
            </div>
            <button onClick={() => setStep(3)} style={{ background: "rgba(255,255,255,0.05)", padding: "14px", borderRadius: "var(--radius-md)" }}>Back</button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
