import { useEffect, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";
import { motion, AnimatePresence } from "framer-motion";
import { db } from "../firebase";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";

export default function Clubs({ user, profile }) {
  const isAdmin = profile?.role === "admin";
  const isCounselor = profile?.role === "student_counselor";
  const canManage = isAdmin || isCounselor;

  const [clubs, setClubs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState(null);
  const [applications, setApplications] = useState([]);
  const [myApplications, setMyApplications] = useState({});
  const [memberships, setMemberships] = useState({});
  const [error, setError] = useState("");

  const [showCreateClub, setShowCreateClub] = useState(false);
  const [newClub, setNewClub] = useState({ name: "", description: "", campus: "all" });
  const [showEditClub, setShowEditClub] = useState(false);
  const [editClub, setEditClub] = useState({ id: "", name: "", description: "", campus: "all" });

  const [showPostAnnouncement, setShowPostAnnouncement] = useState(false);
  const [announcementDraft, setAnnouncementDraft] = useState({ title: "", body: "" });
  const [announcements, setAnnouncements] = useState([]);

  const selectedClub = useMemo(() => clubs.find(c => c.id === selectedClubId) || null, [clubs, selectedClubId]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, "clubs"), (snap) => {
      setClubs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (e) => setError(e?.message || "Failed to load clubs."));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const qMy = query(collection(db, "club_applications"), where("uid", "==", user.uid));
    const unsub = onSnapshot(qMy, (snap) => {
      const map = {};
      snap.docs.forEach(d => {
        const data = d.data();
        if (data?.clubId) map[data.clubId] = { id: d.id, ...data };
      });
      setMyApplications(map);
    }, () => {});
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid) return;
    const qMine = query(collection(db, "club_memberships"), where("uid", "==", user.uid));
    const unsub = onSnapshot(qMine, (snap) => {
      const map = {};
      snap.docs.forEach(d => {
        const data = d.data();
        if (data?.clubId) map[data.clubId] = { id: d.id, ...data };
      });
      setMemberships(map);
    }, () => {});
    return () => unsub();
  }, [user?.uid]);

  useEffect(() => {
    if (!canManage) return;
    const qPending = query(collection(db, "club_applications"), where("status", "==", "pending"));
    const unsub = onSnapshot(qPending, (snap) => {
      setApplications(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});
    return () => unsub();
  }, [canManage]);

  useEffect(() => {
    if (!selectedClubId) return;
    const unsub = onSnapshot(collection(db, "clubs", selectedClubId, "announcements"), (snap) => {
      setAnnouncements(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});
    return () => unsub();
  }, [selectedClubId]);

  const applyToClub = async (clubId) => {
    if (!user?.uid) return;
    setError("");
    try {
      const appId = `${clubId}_${user.uid}`;
      const ref = doc(db, "club_applications", appId);
      const existing = await getDoc(ref);
      if (existing.exists()) return;
      await setDoc(ref, {
        clubId,
        uid: user.uid,
        userName: profile?.name || "",
        userEmail: profile?.email || user.email || "",
        campus: profile?.campus || "",
        status: "pending",
        createdAt: serverTimestamp()
      });
    } catch (e) {
      setError(e?.message || "Failed to apply.");
    }
  };

  const createClub = async () => {
    if (!canManage) return;
    setError("");
    const name = (newClub.name || "").trim();
    if (!name) return setError("Club name is required.");
    try {
      await addDoc(collection(db, "clubs"), {
        name,
        description: (newClub.description || "").trim(),
        campus: newClub.campus || "all",
        active: true,
        createdAt: serverTimestamp(),
        createdBy: user?.uid || "",
        createdByName: profile?.name || ""
      });
      setShowCreateClub(false);
      setNewClub({ name: "", description: "", campus: "all" });
    } catch (e) {
      setError(e?.message || "Failed to create club.");
    }
  };

  const openEditClub = () => {
    if (!selectedClub) return;
    setEditClub({
      id: selectedClub.id,
      name: selectedClub.name || "",
      description: selectedClub.description || "",
      campus: selectedClub.campus || "all"
    });
    setShowEditClub(true);
  };

  const saveClubEdit = async () => {
    if (!canManage || !editClub.id) return;
    setError("");
    const name = (editClub.name || "").trim();
    if (!name) return setError("Club name is required.");
    try {
      await updateDoc(doc(db, "clubs", editClub.id), {
        name,
        description: (editClub.description || "").trim(),
        campus: editClub.campus || "all",
        updatedAt: serverTimestamp(),
        updatedBy: user?.uid || "",
        updatedByName: profile?.name || ""
      });
      setShowEditClub(false);
    } catch (e) {
      setError(e?.message || "Failed to update club.");
    }
  };

  const deleteClub = async () => {
    if (!canManage || !selectedClubId) return;
    const confirmed = window.confirm("Delete this club and its related applications, memberships, and announcements?");
    if (!confirmed) return;

    setError("");
    try {
      const batch = writeBatch(db);
      const [appsSnap, membershipsSnap, announcementsSnap] = await Promise.all([
        getDocs(query(collection(db, "club_applications"), where("clubId", "==", selectedClubId))),
        getDocs(query(collection(db, "club_memberships"), where("clubId", "==", selectedClubId))),
        getDocs(collection(db, "clubs", selectedClubId, "announcements"))
      ]);

      appsSnap.docs.forEach((d) => batch.delete(d.ref));
      membershipsSnap.docs.forEach((d) => batch.delete(d.ref));
      announcementsSnap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, "clubs", selectedClubId));

      await batch.commit();
      setSelectedClubId(null);
      setAnnouncements([]);
      setShowEditClub(false);
    } catch (e) {
      setError(e?.message || "Failed to delete club.");
    }
  };

  const approveApplication = async (app) => {
    if (!canManage) return;
    setError("");
    try {
      await updateDoc(doc(db, "club_applications", app.id), {
        status: "approved",
        reviewedAt: serverTimestamp(),
        reviewedBy: user?.uid || ""
      });
      await setDoc(doc(db, "club_memberships", `${app.clubId}_${app.uid}`), {
        clubId: app.clubId,
        uid: app.uid,
        userName: app.userName || "",
        userEmail: app.userEmail || "",
        role: "member",
        joinedAt: serverTimestamp(),
        addedBy: user?.uid || ""
      }, { merge: true });
    } catch (e) {
      setError(e?.message || "Failed to approve.");
    }
  };

  const rejectApplication = async (app) => {
    if (!canManage) return;
    setError("");
    try {
      await updateDoc(doc(db, "club_applications", app.id), {
        status: "rejected",
        reviewedAt: serverTimestamp(),
        reviewedBy: user?.uid || ""
      });
    } catch (e) {
      setError(e?.message || "Failed to reject.");
    }
  };

  const postAnnouncement = async () => {
    if (!canManage || !selectedClubId) return;
    setError("");
    const title = (announcementDraft.title || "").trim();
    const body = (announcementDraft.body || "").trim();
    if (!title || !body) return setError("Title and message are required.");
    try {
      await addDoc(collection(db, "clubs", selectedClubId, "announcements"), {
        title,
        body,
        createdAt: serverTimestamp(),
        createdBy: user?.uid || "",
        createdByName: profile?.name || ""
      });
      setShowPostAnnouncement(false);
      setAnnouncementDraft({ title: "", body: "" });
    } catch (e) {
      setError(e?.message || "Failed to post announcement.");
    }
  };

  const deleteAnnouncement = async (announcementId) => {
    if (!canManage || !selectedClubId) return;
    setError("");
    try {
      await deleteDoc(doc(db, "clubs", selectedClubId, "announcements", announcementId));
    } catch (e) {
      setError(e?.message || "Failed to delete announcement.");
    }
  };

  const pendingCount = applications.filter(a => a.status === "pending").length;

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h2 style={{ fontSize: "24px", fontWeight: 800 }}>Clubs</h2>
          <p style={{ color: "var(--text-dim)", fontSize: "13px" }}>Browse clubs and apply. Counselors manage applications and announcements.</p>
        </div>
        {canManage && (
          <button onClick={() => setShowCreateClub(true)} style={{ background: "var(--primary)", color: "white", padding: "10px 14px", borderRadius: "12px", fontWeight: 900, fontSize: "12px", border: "none", display: "flex", alignItems: "center", gap: "8px" }}>
            <Plus size={16} /> Create Club
          </button>
        )}
      </div>

      {error && (
        <div style={{ padding: "12px 14px", borderRadius: "12px", background: "rgba(239, 68, 68, 0.08)", border: "1px solid rgba(239, 68, 68, 0.25)", color: "#ef4444", fontWeight: 800, fontSize: "12px" }}>
          {error}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: canManage ? "2fr 1fr" : "1fr", gap: "24px", alignItems: "start" }}>
        <section className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)" }}>
          <div style={{ fontSize: "12px", fontWeight: 900, color: "var(--text-muted)", marginBottom: "12px" }}>ALL CLUBS</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
            {clubs.map(c => {
              const myApp = myApplications[c.id];
              const isMember = !!memberships[c.id];
              const disabled = isMember || !!myApp;
              const badge = isMember ? "Member" : myApp?.status === "pending" ? "Applied" : myApp?.status === "approved" ? "Approved" : myApp?.status === "rejected" ? "Rejected" : "";
              return (
                <motion.button
                  key={c.id}
                  whileHover={{ y: -3 }}
                  onClick={() => setSelectedClubId(c.id)}
                  className="glass"
                  style={{
                    padding: "18px",
                    borderRadius: "var(--radius-xl)",
                    border: selectedClubId === c.id ? "1px solid var(--primary)" : "1px solid var(--border-main)",
                    textAlign: "left",
                    cursor: "pointer"
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "flex-start", marginBottom: "10px" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: "15px", fontWeight: 900, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-dim)", textTransform: "capitalize" }}>{c.campus || "all"}</div>
                    </div>
                    {badge && (
                      <span style={{ fontSize: "10px", fontWeight: 900, padding: "4px 8px", borderRadius: "999px", background: "rgba(255,255,255,0.06)", color: "var(--text-dim)", flexShrink: 0 }}>
                        {badge}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-dim)", lineHeight: 1.6, minHeight: "38px" }}>
                    {c.description || "No description yet."}
                  </div>
                  {!canManage && (
                    <div style={{ marginTop: "14px" }}>
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (!disabled) applyToClub(c.id);
                        }}
                        disabled={disabled}
                        style={{
                          width: "100%",
                          background: disabled ? "rgba(255,255,255,0.06)" : "var(--primary)",
                          color: disabled ? "var(--text-dim)" : "white",
                          padding: "10px 12px",
                          borderRadius: "12px",
                          fontWeight: 900,
                          fontSize: "12px",
                          border: "none",
                          opacity: disabled ? 0.7 : 1,
                          cursor: disabled ? "not-allowed" : "pointer"
                        }}
                      >
                        {isMember ? "You’re a member" : myApp ? "Applied" : "Apply"}
                      </button>
                    </div>
                  )}
                </motion.button>
              );
            })}
            {clubs.length === 0 && (
              <div className="glass flex-center" style={{ padding: "60px", gridColumn: "1/-1", color: "var(--text-dim)" }}>
                No clubs yet.
              </div>
            )}
          </div>
        </section>

        {canManage && (
          <section className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ fontSize: "12px", fontWeight: 900, color: "var(--text-muted)" }}>PENDING APPLICATIONS</div>
              <div style={{ fontSize: "12px", fontWeight: 900, color: "var(--primary)" }}>{pendingCount}</div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {applications.filter(a => a.status === "pending").slice(0, 10).map(a => (
                <div key={a.id} className="glass" style={{ padding: "12px", borderRadius: "14px", border: "1px solid var(--border-main)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "flex-start" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 900, fontSize: "12px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{a.userName || a.userEmail}</div>
                      <div style={{ fontSize: "11px", color: "var(--text-dim)" }}>{a.clubId}</div>
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                      <button onClick={() => approveApplication(a)} style={{ padding: "8px", borderRadius: "10px", background: "rgba(16,185,129,0.12)", color: "var(--success)", border: "1px solid rgba(16,185,129,0.25)" }}>
                        <Check size={16} />
                      </button>
                      <button onClick={() => rejectApplication(a)} style={{ padding: "8px", borderRadius: "10px", background: "rgba(239,68,68,0.10)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.25)" }}>
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {pendingCount === 0 && (
                <div style={{ color: "var(--text-dim)", fontSize: "13px" }}>No pending applications.</div>
              )}
            </div>
          </section>
        )}
      </div>

      {selectedClub && (
        <section className="glass" style={{ padding: "20px", borderRadius: "var(--radius-xl)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "18px", fontWeight: 900 }}>{selectedClub.name}</div>
              <div style={{ fontSize: "12px", color: "var(--text-dim)", marginTop: "4px" }}>{selectedClub.description || "No description yet."}</div>
            </div>
            {canManage && (
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button onClick={openEditClub} style={{ background: "rgba(255,255,255,0.06)", color: "var(--text-main)", padding: "10px 14px", borderRadius: "12px", fontWeight: 900, fontSize: "12px", border: "1px solid var(--border-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Pencil size={15} /> Edit Club
                </button>
                <button onClick={() => setShowPostAnnouncement(true)} style={{ background: "var(--primary)", color: "white", padding: "10px 14px", borderRadius: "12px", fontWeight: 900, fontSize: "12px", border: "none", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Plus size={16} /> Post Announcement
                </button>
                <button onClick={deleteClub} style={{ background: "rgba(239,68,68,0.10)", color: "#ef4444", padding: "10px 14px", borderRadius: "12px", fontWeight: 900, fontSize: "12px", border: "1px solid rgba(239,68,68,0.25)", display: "flex", alignItems: "center", gap: "8px" }}>
                  <Trash2 size={15} /> Delete Club
                </button>
              </div>
            )}
          </div>

          <div style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
            {announcements.map(a => (
              <div key={a.id} className="glass" style={{ padding: "14px", borderRadius: "14px", border: "1px solid var(--border-main)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: "13px", fontWeight: 900 }}>{a.title}</div>
                    <div style={{ fontSize: "12px", color: "var(--text-dim)", lineHeight: 1.6, marginTop: "4px" }}>{a.body}</div>
                  </div>
                  {canManage && (
                    <button onClick={() => deleteAnnouncement(a.id)} style={{ padding: "8px", borderRadius: "10px", background: "rgba(239,68,68,0.10)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.25)", flexShrink: 0 }}>
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {announcements.length === 0 && (
              <div style={{ color: "var(--text-dim)", fontSize: "13px" }}>No announcements yet.</div>
            )}
          </div>
        </section>
      )}

      <AnimatePresence>
        {showCreateClub && (
          <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 9999, padding: "20px", backdropFilter: "blur(6px)" }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass" style={{ width: "100%", maxWidth: "520px", padding: "28px", borderRadius: "var(--radius-xl)", background: "rgba(10,10,15,0.92)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <div style={{ fontSize: "18px", fontWeight: 900 }}>Create Club</div>
                <button onClick={() => setShowCreateClub(false)}><X size={20} /></button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <input placeholder="Club name" value={newClub.name} onChange={e => setNewClub({ ...newClub, name: e.target.value })} />
                <textarea placeholder="Description" value={newClub.description} onChange={e => setNewClub({ ...newClub, description: e.target.value })} style={{ minHeight: "90px" }} />
                <select value={newClub.campus} onChange={e => setNewClub({ ...newClub, campus: e.target.value })}>
                  <option value="all">All</option>
                  <option value="boys">Boys</option>
                  <option value="girls">Girls</option>
                </select>
                <div style={{ display: "flex", gap: "12px", marginTop: "6px" }}>
                  <button onClick={() => setShowCreateClub(false)} style={{ flex: 1, background: "rgba(255,255,255,0.05)", padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", color: "var(--text-main)", fontWeight: 900 }}>
                    Cancel
                  </button>
                  <button onClick={createClub} style={{ flex: 1, background: "var(--primary)", color: "white", padding: "12px", borderRadius: "12px", border: "none", fontWeight: 900 }}>
                    Create
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {showPostAnnouncement && (
          <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 9999, padding: "20px", backdropFilter: "blur(6px)" }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass" style={{ width: "100%", maxWidth: "560px", padding: "28px", borderRadius: "var(--radius-xl)", background: "rgba(10,10,15,0.92)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <div style={{ fontSize: "18px", fontWeight: 900 }}>Post Announcement</div>
                <button onClick={() => setShowPostAnnouncement(false)}><X size={20} /></button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <input placeholder="Title" value={announcementDraft.title} onChange={e => setAnnouncementDraft({ ...announcementDraft, title: e.target.value })} />
                <textarea placeholder="Message" value={announcementDraft.body} onChange={e => setAnnouncementDraft({ ...announcementDraft, body: e.target.value })} style={{ minHeight: "120px" }} />
                <div style={{ display: "flex", gap: "12px", marginTop: "6px" }}>
                  <button onClick={() => setShowPostAnnouncement(false)} style={{ flex: 1, background: "rgba(255,255,255,0.05)", padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", color: "var(--text-main)", fontWeight: 900 }}>
                    Cancel
                  </button>
                  <button onClick={postAnnouncement} style={{ flex: 1, background: "var(--primary)", color: "white", padding: "12px", borderRadius: "12px", border: "none", fontWeight: 900 }}>
                    Post
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {showEditClub && (
          <div className="flex-center" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.88)", zIndex: 9999, padding: "20px", backdropFilter: "blur(6px)" }}>
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass" style={{ width: "100%", maxWidth: "520px", padding: "28px", borderRadius: "var(--radius-xl)", background: "rgba(10,10,15,0.92)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <div style={{ fontSize: "18px", fontWeight: 900 }}>Edit Club</div>
                <button onClick={() => setShowEditClub(false)}><X size={20} /></button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <input placeholder="Club name" value={editClub.name} onChange={e => setEditClub({ ...editClub, name: e.target.value })} />
                <textarea placeholder="Description" value={editClub.description} onChange={e => setEditClub({ ...editClub, description: e.target.value })} style={{ minHeight: "90px" }} />
                <select value={editClub.campus} onChange={e => setEditClub({ ...editClub, campus: e.target.value })}>
                  <option value="all">All</option>
                  <option value="boys">Boys</option>
                  <option value="girls">Girls</option>
                </select>
                <div style={{ display: "flex", gap: "12px", marginTop: "6px" }}>
                  <button onClick={() => setShowEditClub(false)} style={{ flex: 1, background: "rgba(255,255,255,0.05)", padding: "12px", borderRadius: "12px", border: "1px solid var(--border-main)", color: "var(--text-main)", fontWeight: 900 }}>
                    Cancel
                  </button>
                  <button onClick={saveClubEdit} style={{ flex: 1, background: "var(--primary)", color: "white", padding: "12px", borderRadius: "12px", border: "none", fontWeight: 900 }}>
                    Save
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
