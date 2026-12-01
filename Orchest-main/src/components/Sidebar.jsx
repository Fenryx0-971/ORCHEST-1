import { motion } from "framer-motion";
import { 
  LayoutDashboard, 
  Calendar, 
  CheckSquare, 
  User, 
  Settings, 
  LogOut, 
  Sparkles,
  Users,
  Calculator,
  Timer,
  Trophy
} from "lucide-react";
import { auth } from "../firebase";

const NAV_ITEMS = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "timetable", label: "Schedule", icon: Calendar },
  { id: "activities", label: "Tasks", icon: CheckSquare },
  { id: "competitions", label: "Opportunities", icon: Trophy, highlight: true },
  { id: "gpa", label: "GPA Calc", icon: Calculator },
  { id: "pomodoro", label: "Study Timer", icon: Timer },
  { id: "ai-buddy", label: "Study AI", icon: Sparkles, highlight: true },
  { id: "profile", label: "Profile", icon: User },
];

const TEACHER_NAV_ITEMS = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "teacher-timetable", label: "My Timetable", icon: Calendar },
  { id: "my-classes", label: "My Classes", icon: Users },
  { id: "assignments", label: "Assignments", icon: CheckSquare },
  { id: "ai-buddy", label: "Study AI", icon: Sparkles, highlight: true },
  { id: "profile", label: "Profile", icon: User },
];

const ADMIN_NAV_ITEMS = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "admin", label: "Admin Panel", icon: Users },
  { id: "competitions", label: "Opportunities", icon: Trophy, highlight: true },
  { id: "ai-buddy", label: "Study AI", icon: Sparkles, highlight: true },
  { id: "profile", label: "Profile", icon: User },
];

export default function Sidebar({ active, setActive, profile, isCollapsed, setIsCollapsed }) {
  const isAdmin = profile?.role === "admin";
  const isTeacher = profile?.role === "teacher";
  const isCounselor = profile?.role === "student_counselor";
  
  const navItems = isAdmin 
    ? ADMIN_NAV_ITEMS
    : isCounselor
      ? [
          { id: "dashboard", label: "Overview", icon: LayoutDashboard },
          { id: "cohort", label: "Cohort", icon: Users },
          { id: "clubs", label: "Clubs", icon: Users },
          { id: "ai-buddy", label: "Study AI", icon: Sparkles, highlight: true },
          { id: "profile", label: "Profile", icon: User },
        ]
      : isTeacher 
        ? TEACHER_NAV_ITEMS
        : [
            ...NAV_ITEMS.slice(0, 3),
            { id: "clubs", label: "Clubs", icon: Users },
            ...NAV_ITEMS.slice(3),
          ];

  const handleLogout = () => auth.signOut();

  const toTitleCase = (str) => {
    if (!str) return "";
    return str.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  return (
    <aside className="glass" style={{
      width: isCollapsed ? "80px" : "260px",
      height: "100vh",
      position: "sticky",
      top: 0,
      display: "flex",
      flexDirection: "column",
      padding: "40px 0 32px 0",
      borderRight: "1px solid var(--border-main)",
      zIndex: 100,
      transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
      overflow: "visible",
      flexShrink: 0
    }}>
      {/* Logo Section - The Toggle */}
      <div 
        onClick={() => setIsCollapsed(!isCollapsed)}
        style={{ 
          padding: isCollapsed ? "0" : "0 16px", 
          marginBottom: "40px",
          display: "flex",
          alignItems: "center",
          gap: "16px",
          cursor: "pointer",
          justifyContent: "center",
          transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
          overflow: "visible",
          width: "100%"
        }}
      >
        <div style={{
          position: "relative",
          width: "44px",
          height: "44px",
          flexShrink: 0,
          overflow: "visible"
        }}>
          <div style={{
            position: "absolute",
            top: "0px",
            left: "-8px",
            right: "-8px",
            bottom: "-8px",
            background: "var(--primary-glow)",
            filter: "blur(14px)",
            borderRadius: "16px",
            opacity: 0.6,
            pointerEvents: "none",
            zIndex: 0
          }} />
          <img 
            src="/logo.png" 
            alt="OrchestAI Logo" 
            style={{ 
              width: "100%", 
              height: "100%", 
              borderRadius: "12px",
              objectFit: "cover",
              position: "relative",
              border: "1px solid var(--border-main)",
              boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
              zIndex: 1
            }} 
          />
        </div>
        
        <div style={{ 
          display: isCollapsed ? "none" : "flex",
          flexDirection: "column",
          opacity: isCollapsed ? 0 : 1,
          transition: "all 0.3s ease",
          whiteSpace: "nowrap",
          minWidth: 0,
          overflow: "hidden"
        }}>
          <h1 style={{ 
            fontSize: "20px", 
            fontWeight: 800, 
            letterSpacing: "-0.5px", 
            color: "var(--text-main)",
            lineHeight: 1
          }}>
            Orchest<span style={{ color: "var(--primary)" }}>.</span>
          </h1>
          <span style={{ 
            fontSize: "10px", 
            fontWeight: 700, 
            color: "var(--primary)", 
            textTransform: "uppercase", 
            letterSpacing: "1px",
            marginTop: "4px",
            opacity: 0.8
          }}>
            Student Hub
          </span>
        </div>
      </div>

      {/* Scrollable Content Area */}
      <div className="custom-scrollbar" style={{ 
        flex: 1, 
        display: "flex", 
        flexDirection: "column", 
        overflowY: "auto", 
        overflowX: "clip",
        width: "100%"
      }}>
        {/* Navigation */}
        <nav style={{ 
          display: "flex", 
          flexDirection: "column", 
          gap: "6px",
          padding: "0 12px"
        }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            
            return (
              <motion.button
                key={item.id}
                onClick={() => setActive(item.id)}
                whileHover={{ x: isCollapsed ? 0 : 4, background: "var(--bg-surface)" }}
                whileTap={{ scale: 0.98 }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: isCollapsed ? "center" : "flex-start",
                  gap: isCollapsed ? "0" : "12px",
                  padding: "12px", 
                  borderRadius: "12px",
                  fontSize: "14px",
                  fontWeight: 500,
                  color: isActive ? "var(--text-main)" : "var(--text-dim)",
                  background: isActive ? "var(--primary-muted)" : "transparent",
                  border: isActive ? "1px solid var(--primary-muted)" : "1px solid transparent",
                  position: "relative",
                  transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
                  width: "100%",
                  cursor: "pointer",
                  overflow: "hidden"
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="active-pill"
                    style={{
                      position: "absolute",
                      left: 0,
                      width: "4px",
                      height: "24px",
                      background: "var(--primary)",
                      borderRadius: "0 4px 4px 0"
                    }}
                  />
                )}
                <Icon size={20} style={{ 
                  color: isActive ? "var(--primary)" : "inherit", 
                  flexShrink: 0,
                  transition: "all 0.3s ease"
                }} />
                
                <span style={{ 
                  opacity: isCollapsed ? 0 : 1,
                  transform: isCollapsed ? "translateX(-10px)" : "translateX(0)",
                  transition: "all 0.3s ease",
                  visibility: isCollapsed ? "hidden" : "visible",
                  whiteSpace: "nowrap",
                  display: isCollapsed ? "none" : "block",
                  flex: 1
                }}>
                  {item.label}
                </span>


              </motion.button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "12px", padding: "20px 12px 0" }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: isCollapsed ? "center" : "flex-start",
            gap: isCollapsed ? "0" : "12px",
            padding: "12px",
            borderRadius: "14px",
            background: "var(--bg-surface)",
            border: "1px solid var(--border-main)",
            transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
            width: "100%"
          }}>
            <div style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              backgroundColor: profile?.avatarType === "logo" ? "white" : (profile?.avatarColor || "var(--primary)"),
              backgroundImage: profile?.avatarType === "logo" ? "url(/school_logo.png)" : "none",
              backgroundSize: "contain",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "13px",
              color: "white",
              flexShrink: 0,
              boxShadow: profile?.avatarType === "logo" ? "none" : `0 0 10px ${profile?.avatarColor}44`,
              padding: profile?.avatarType === "logo" ? "6px" : "0",
              border: profile?.avatarType === "logo" ? "1px solid var(--border-main)" : "none",
              margin: isCollapsed ? "0 auto" : "0"
            }}>
              {profile?.avatarType !== "logo" && (profile?.initials || profile?.name?.slice(0, 2).toUpperCase() || "?")}
            </div>

            <div style={{ 
              opacity: isCollapsed ? 0 : 1,
              display: isCollapsed ? "none" : "flex",
              flexDirection: "column",
              minWidth: 0,
              transition: "all 0.3s ease"
            }}>
              <div style={{ 
                fontSize: "13px", 
                fontWeight: 700, 
                whiteSpace: "nowrap", 
                overflow: "hidden",
                textOverflow: "ellipsis",
                color: "var(--text-main)"
              }}>
                {toTitleCase(profile?.name) || "Student"}
              </div>
              <div style={{ fontSize: "10px", color: "var(--text-dim)", marginTop: "1px" }}>
                {profile?.role === "admin"
                  ? "System Master"
                  : profile?.role === "teacher"
                  ? "Teacher"
                  : profile?.role === "student_counselor"
                  ? "Student Counselor"
                  : "Student"}
              </div>
            </div>
          </div>

          <button 
            onClick={handleLogout}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: isCollapsed ? "center" : "flex-start",
              gap: isCollapsed ? "0" : "12px",
              padding: "12px",
              borderRadius: "12px",
              fontSize: "13px",
              fontWeight: 600,
              color: "var(--error)",
              width: "100%",
              cursor: "pointer",
              transition: "all 0.35s cubic-bezier(0.4, 0, 0.2, 1)"
            }}
          >
            <LogOut size={18} style={{ flexShrink: 0 }} />
            <span style={{ display: isCollapsed ? "none" : "block" }}>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
