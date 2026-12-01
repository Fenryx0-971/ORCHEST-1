import React, { useState, useEffect } from "react";
import { db, auth } from "../firebase";
import { doc, onSnapshot } from "firebase/firestore";
import TimetableView from "./TimetableView";
import { normalizeTimetable } from "../utils/normalizeTimetable";

export default function UnifiedTimetable({ timetable, onReset }) {
  const [userProfile, setUserProfile] = useState(null);
  const normalizedTimetable = normalizeTimetable(timetable, userProfile?.role);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    const unsub = onSnapshot(doc(db, "users", user.uid), (snap) => {
      if (snap.exists()) setUserProfile(snap.data());
    });
    return () => unsub();
  }, []);

  return (
    <TimetableView timetable={normalizedTimetable} userRole={userProfile?.role} onReset={onReset} />
  );
}
