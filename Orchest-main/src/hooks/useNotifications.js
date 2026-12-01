import { useEffect, useRef } from "react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

// Converts "7:30-8:20" → start time in minutes since midnight
function parseStartMinutes(timeStr) {
  if (!timeStr) return null;
  const start = timeStr.split("-")[0].trim();
  const [h, m] = start.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

// Returns today's day key matching your timetable ("Mon","Tue",etc.)
function getTodayKey() {
  return new Date().toLocaleDateString("en-US", { weekday: "short" });
}

// Request browser notification permission
export async function requestNotificationPermission() {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  const result = await Notification.requestPermission();
  return result;
}

// Fire a browser notification
function fireBrowserNotification(title, body) {
  if (Notification.permission === "granted") {
    new Notification(title, {
      body,
      icon: "/assets/sla-logo.png",
      badge: "/assets/sla-logo.png",
      tag: title, // prevents duplicate stacking
    });
  }
}

function parseActivityMinutes(timeStr) {
  if (!timeStr) return null;
  const [h, m] = timeStr.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

function parseTimeRange(timeStr) {
  if (!timeStr) return null;
  const parts = timeStr.split("-").map(s => s.trim());
  if (parts.length < 2) return null;
  
  const startMins = parseActivityMinutes(parts[0]);
  const endMins = parseActivityMinutes(parts[1]);
  
  if (startMins === null || endMins === null) return null;
  return { start: startMins, end: endMins };
}

function getTodayDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTimeValue(value) {
  if (!value) return 0;
  if (typeof value === "number") return value;
  if (typeof value?.toMillis === "function") return value.toMillis();
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * useNotifications(schedule, columns, onToast, activities, profile)
 */
export function useNotifications(schedule, columns, onToast, activities = [], profile = null) {
  const firedRef = useRef(new Set());

  useEffect(() => {
    if (!profile) return;
    
    // Listen for targeted notifications
    const q = query(
      collection(db, "notifications"),
      where("userId", "==", profile.id)
    );

    const unsub = onSnapshot(q, (snap) => {
      snap.docs
        .slice()
        .sort((a, b) => getTimeValue(b.data()?.createdAt) - getTimeValue(a.data()?.createdAt))
        .slice(0, 10)
        .forEach(doc => {
        const data = doc.data();
        const key = `notif-${doc.id}`;
        
        if (firedRef.current.has(key)) return;
        firedRef.current.add(key);

        fireBrowserNotification(data.title || "Notification", data.body || data.text || "");
        if (onToast) onToast({ title: data.title || "Notification", body: data.body || data.text || "", kind: data.type || "notification", offset: 0 });
      });
    });

    return () => unsub();
  }, [profile, onToast]);

  useEffect(() => {
    if (profile?.role === "admin") return;

    const check = () => {
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const dayKey = getTodayKey();
      const todayDate = getTodayDateKey();
      const todaySchedule = schedule?.[dayKey];

      // --- LESSON REMINDERS (10 & 5 MIN BEFORE) ---
      (columns || []).forEach((col) => {
        const isBreak = col.toLowerCase().startsWith("b");
        if (isBreak) return;

        const cell = todaySchedule?.[col];
        if (!cell || !cell.time) return;

        const isFree = !cell.sub || cell.sub.toLowerCase() === "free";
        if (isFree) return;

        const startMin = parseStartMinutes(cell.time);
        if (startMin === null) return;

        const diff = startMin - nowMinutes;

        [10, 5].forEach((offset) => {
          if (diff === offset) {
            const key = `lesson-${dayKey}-${col}-${offset}`;
            if (firedRef.current.has(key)) return;
            firedRef.current.add(key);

            const subject = cell.sub;
            const timeLabel = cell.time.split("-")[0];
            const title = `${subject} starts in ${offset} min`;
            const body = `Period ${col} · ${timeLabel}`;

            fireBrowserNotification(title, body);
            if (onToast) onToast({ title, body, subject, offset, kind: "lesson" });
          }
        });
      });

      // --- ACTIVITY REMINDERS (1 HOUR BEFORE) ---
      activities.forEach((act) => {
        if (act.completed || !act.date || !act.time) return;
        if (act.date !== todayDate) return;

        const actMin = parseActivityMinutes(act.time);
        if (actMin === null) return;

        const diff = actMin - nowMinutes;

        // Exactly 60 minutes before
        if (diff === 60) {
            const key = `activity-${act.id}-60`;
            if (firedRef.current.has(key)) return;
            firedRef.current.add(key);

            const title = `Task Due Soon: ${act.title}`;
            const body = `Reminder: Due in 1 hour at ${act.time}`;

            fireBrowserNotification(title, body);
            if (onToast) onToast({ title, body, subject: act.title, offset: 60, kind: "activity" });
          }
        });

        // --- CONFLICT DETECTION (REMEDIAL VS EXTRACURRICULAR) ---
        const activeItems = [];
        
        // 1. Collect all lessons for today
        (columns || []).forEach(col => {
          const cell = todaySchedule?.[col];
          if (cell?.time && cell.sub && cell.sub !== "Free" && cell.sub !== "Break") {
            const range = parseTimeRange(cell.time);
            if (range) activeItems.push({ type: 'Lesson', name: cell.sub, ...range });
          }
        });

        // 2. Collect all activities for today
        activities.forEach(act => {
          if (!act.completed && act.date === todayDate && act.time) {
            const start = parseActivityMinutes(act.time);
            if (start !== null) {
              activeItems.push({ type: 'Activity', name: act.title, start, end: start + 60 });
            }
          }
        });

        // 3. Detect Overlaps
        activeItems.sort((a, b) => a.start - b.start);
        for (let i = 0; i < activeItems.length; i++) {
          for (let j = i + 1; j < activeItems.length; j++) {
            const a = activeItems[i];
            const b = activeItems[j];
            
            // Check if items overlap
            if (a.start < b.end && b.start < a.end) {
              const key = `conflict-${a.name}-${b.name}-${todayDate}`;
              if (firedRef.current.has(key)) continue;
              firedRef.current.add(key);

              const title = `Conflict Detected! ⚠️`;
              const body = `"${a.name}" overlaps with "${b.name}". Check your schedule!`;
              
              fireBrowserNotification(title, body);
              if (onToast) onToast({ title, body, kind: "conflict", offset: 0 });
            }
          }
        }
    };

    // Run immediately then every 60 seconds
    check();
    const interval = setInterval(check, 60 * 1000);
    return () => clearInterval(interval);
  }, [schedule, columns, onToast, activities, profile?.role]);
}
