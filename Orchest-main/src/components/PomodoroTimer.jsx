import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Play, Pause, RotateCcw, Coffee, BookOpen, Bell } from "lucide-react";

const MODES = {
  WORK: { label: "Study Time", time: 25 * 60, color: "var(--primary)", icon: <BookOpen size={20} /> },
  BREAK: { label: "Short Break", time: 5 * 60, color: "var(--success)", icon: <Coffee size={20} /> },
};

export default function PomodoroTimer() {
  const [mode, setMode] = useState("WORK");
  const [timeLeft, setTimeLeft] = useState(MODES.WORK.time);
  const [isActive, setIsActive] = useState(false);

  const handleTimerComplete = () => {
    setIsActive(false);
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Pomodoro Complete!", {
        body: mode === "WORK" ? "Time for a break!" : "Time to get back to work!",
      });
    }
    
    const nextMode = mode === "WORK" ? "BREAK" : "WORK";
    setMode(nextMode);
    setTimeLeft(MODES[nextMode].time);
  };

  useEffect(() => {
    let interval = null;
    if (isActive && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0) {
      clearInterval(interval);
      setTimeout(() => handleTimerComplete(), 0);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isActive, timeLeft, handleTimerComplete]);

  const toggleTimer = () => setIsActive(!isActive);

  const resetTimer = () => {
    setIsActive(false);
    setTimeLeft(MODES[mode].time);
  };

  const switchMode = (newMode) => {
    setIsActive(false);
    setMode(newMode);
    setTimeLeft(MODES[newMode].time);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const progress = ((MODES[mode].time - timeLeft) / MODES[mode].time) * 100;

  return (
    <div className="fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "500px", margin: "0 auto" }}>
      <div className="glass" style={{ padding: "40px", borderRadius: "var(--radius-xl)", textAlign: "center" }}>
        {/* Mode Selector */}
        <div style={{ display: "flex", gap: "8px", background: "var(--bg-surface)", padding: "4px", borderRadius: "var(--radius-md)", marginBottom: "32px" }}>
          {Object.entries(MODES).map(([key, config]) => (
            <button
              key={key}
              onClick={() => switchMode(key)}
              style={{
                flex: 1,
                padding: "10px",
                borderRadius: "var(--radius-sm)",
                fontSize: "14px",
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                background: mode === key ? config.color : "transparent",
                color: mode === key ? "white" : "var(--text-dim)",
                transition: "all 0.2s"
              }}
            >
              {config.icon} {config.label}
            </button>
          ))}
        </div>

        {/* Timer Display */}
        <div style={{ position: "relative", width: "240px", height: "240px", margin: "0 auto 32px" }}>
          <svg style={{ transform: "rotate(-90deg)", width: "100%", height: "100%" }}>
            <circle
              cx="120"
              cy="120"
              r="110"
              fill="none"
              stroke="var(--border-main)"
              strokeWidth="8"
            />
            <motion.circle
              cx="120"
              cy="120"
              r="110"
              fill="none"
              stroke={MODES[mode].color}
              strokeWidth="8"
              strokeDasharray="691"
              strokeDashoffset={691 - (691 * progress) / 100}
              strokeLinecap="round"
            />
          </svg>
          <div style={{ 
            position: "absolute", 
            top: "50%", 
            left: "50%", 
            transform: "translate(-50%, -50%)",
            textAlign: "center"
          }}>
            <div style={{ fontSize: "56px", fontWeight: 800, fontFamily: "monospace", letterSpacing: "-2px" }}>
              {formatTime(timeLeft)}
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-dim)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
              {mode === "WORK" ? "Stay Focused" : "Rest Up"}
            </div>
          </div>
        </div>

        {/* Controls */}
        <div style={{ display: "flex", gap: "16px", justifyContent: "center" }}>
          <button 
            onClick={toggleTimer}
            className="flex-center"
            style={{ 
              width: "64px", 
              height: "64px", 
              borderRadius: "50%", 
              background: MODES[mode].color, 
              color: "white",
              boxShadow: `0 0 20px ${MODES[mode].color}44`
            }}
          >
            {isActive ? <Pause size={24} fill="white" /> : <Play size={24} fill="white" style={{ marginLeft: "4px" }} />}
          </button>
          <button 
            onClick={resetTimer}
            className="glass flex-center"
            style={{ width: "64px", height: "64px", borderRadius: "50%", color: "var(--text-dim)" }}
          >
            <RotateCcw size={24} />
          </button>
        </div>
      </div>

      <div className="glass" style={{ padding: "20px", borderRadius: "var(--radius-lg)", display: "flex", gap: "16px", alignItems: "center" }}>
        <div style={{ background: "var(--primary-muted)", padding: "10px", borderRadius: "12px", color: "var(--primary)" }}>
          <Bell size={20} />
        </div>
        <div>
          <h4 style={{ fontSize: "14px", marginBottom: "2px" }}>Enable Notifications</h4>
          <p style={{ fontSize: "12px", color: "var(--text-dim)" }}>Get alerted when your study or break session ends.</p>
        </div>
      </div>
    </div>
  );
}
