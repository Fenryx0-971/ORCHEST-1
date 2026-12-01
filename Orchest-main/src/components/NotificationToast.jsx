import { useState, useEffect } from "react";
import { requestNotificationPermission, useNotifications } from "../hooks/useNotifications";

function Toast({ toast, onRemove }) {
  useEffect(() => {
    const t = setTimeout(() => onRemove(toast.id), 6000);
    return () => clearTimeout(t);
  }, [toast.id, onRemove]);

  return (
    <div style={{
      display: "flex",
      alignItems: "flex-start",
      gap: "12px",
      background: "rgba(18,18,29,0.95)",
      border: "1px solid rgba(99,102,241,0.3)",
      borderRadius: "14px",
      padding: "14px 16px",
      boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
      backdropFilter: "blur(12px)",
      animation: "toastIn 0.3s ease both",
      minWidth: "280px",
      maxWidth: "340px",
      cursor: "pointer",
      position: "relative",
    }} onClick={() => onRemove(toast.id)}>
      <div style={{
        width: "36px", height: "36px",
        background: toast.kind === "conflict" ? "rgba(239, 68, 68, 0.15)" : "rgba(99,102,241,0.15)",
        borderRadius: "10px",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: "18px",
        flexShrink: 0,
      }}>
        {toast.kind === "activity" ? "◎" : toast.kind === "conflict" ? "⚠️" : toast.offset === 5 ? "⏰" : "📚"}
      </div>

      <div style={{ flex: 1 }}>
        <div style={{
          fontSize: "13px",
          fontWeight: "600",
          color: "#ffffff",
          marginBottom: "3px",
          fontFamily: "'Inter', sans-serif",
        }}>
          {toast.title}
        </div>
        <div style={{
          fontSize: "11.5px",
          color: "rgba(255,255,255,0.45)",
          fontFamily: "'Inter', sans-serif",
          fontWeight: "300",
        }}>
          {toast.body}
        </div>
      </div>

      <div style={{
        position: "absolute",
        left: 0, top: "14px", bottom: "14px",
        width: "3px",
        background: toast.kind === "conflict" ? "linear-gradient(to bottom, #ef4444, #f87171)" : "linear-gradient(to bottom, #6366f1, #8b5cf6)",
        borderRadius: "0 3px 3px 0",
      }} />

      <div style={{
        fontSize: "14px",
        color: "rgba(255,255,255,0.25)",
        lineHeight: 1,
        marginTop: "1px",
      }}>×</div>
    </div>
  );
}

function PermissionBanner({ onAllow, onDismiss }) {
  return (
    <div style={{
      position: "fixed",
      top: "16px", left: "50%",
      transform: "translateX(-50%)",
      zIndex: 9999,
      background: "rgba(18,18,29,0.97)",
      border: "1px solid rgba(99,102,241,0.25)",
      borderRadius: "14px",
      padding: "14px 20px",
      display: "flex",
      alignItems: "center",
      gap: "14px",
      boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
      backdropFilter: "blur(12px)",
      fontFamily: "'Inter', sans-serif",
      maxWidth: "420px",
      width: "calc(100vw - 32px)",
      animation: "toastIn 0.3s ease both",
    }}>
      <div style={{ fontSize: "22px" }}>🔔</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: "13px", fontWeight: "600", color: "#ffffff", marginBottom: "2px" }}>
          Enable reminders
        </div>
        <div style={{ fontSize: "11.5px", color: "rgba(255,255,255,0.4)", fontWeight: "300" }}>
          Get lesson and activity notifications on time
        </div>
      </div>
      <button onClick={onAllow} style={{
        padding: "8px 14px",
        background: "#6366f1",
        border: "none",
        borderRadius: "8px",
        fontSize: "12px",
        fontWeight: "600",
        color: "#ffffff",
        cursor: "pointer",
        fontFamily: "'Inter', sans-serif",
        whiteSpace: "nowrap",
      }}>Allow</button>
      <button onClick={onDismiss} style={{
        padding: "8px",
        background: "none",
        border: "none",
        fontSize: "16px",
        color: "rgba(255,255,255,0.25)",
        cursor: "pointer",
      }}>×</button>
    </div>
  );
}

export default function NotificationSystem({ schedule, columns, activities, profile }) {
  const [toasts, setToasts] = useState([]);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const shouldShowBanner =
    !bannerDismissed &&
    profile?.role !== "admin" &&
    ("Notification" in window) &&
    Notification.permission === "default";

  const handleAllow = async () => {
    const result = await requestNotificationPermission();
    setBannerDismissed(true);
    if (result === "granted") {
      addToast({ title: "Reminders enabled!", body: "Lessons and activities can notify you.", offset: 10 });
    }
  };

  const addToast = (toast) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { ...toast, id }]);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useNotifications(schedule, columns, addToast, activities, profile);

  return (
    <>
      <style>{`
        @keyframes toastIn {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {shouldShowBanner && (
        <PermissionBanner
          onAllow={handleAllow}
          onDismiss={() => setBannerDismissed(true)}
        />
      )}

      <div style={{
        position: "fixed",
        bottom: "24px", right: "24px",
        zIndex: 9998,
        display: "flex",
        flexDirection: "column",
        gap: "10px",
        alignItems: "flex-end",
      }}>
        {toasts.map((toast) => (
          <div key={toast.id} style={{ position: "relative" }}>
            <Toast toast={toast} onRemove={removeToast} />
          </div>
        ))}
      </div>
    </>
  );
}
