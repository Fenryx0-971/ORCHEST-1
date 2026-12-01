import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Send, Sparkles, User, Bot, Loader2, Trash2, Info, 
  Image as ImageIcon, X, Plus, MessageSquare, Search, PanelLeftClose, PanelLeftOpen,
  Volume2, VolumeX
} from "lucide-react";
import { doc, onSnapshot } from "firebase/firestore";
import { db, auth } from "../firebase";

const getRoleInfo = (role) => {
  switch (role) {
    case "admin":
      return {
        title: "AI Assistant",
        welcome: (name) => `Hi ${name}! I'm your AI Assistant for managing the school platform. How can I help you with admin tasks today?`,
        systemPrompt: "You are a helpful and professional AI Assistant for school administrators using the Orchest platform. Your goal is to help admins with user management, timetables, substitutions, announcements, and other platform-related tasks."
      };
    case "teacher":
      return {
        title: "AI Assistant",
        welcome: (name) => `Hi ${name}! I'm your AI Assistant for teaching and school management. How can I help you today?`,
        systemPrompt: "You are a helpful and professional AI Assistant for teachers using the Orchest platform. Your goal is to help teachers with timetables, substitutions, lesson planning, and classroom management tasks."
      };
    case "counselor":
      return {
        title: "AI Assistant",
        welcome: (name) => `Hi ${name}! I'm your AI Assistant for student counseling and club management. How can I help you today?`,
        systemPrompt: "You are a helpful and professional AI Assistant for student counselors using the Orchest platform. Your goal is to help counselors with student support, club management, and summons notifications."
      };
    case "student":
    default:
      return {
        title: "AI Study Buddy",
        welcome: (name) => `Hi ${name}! I'm your AI Study Buddy. How can I help you with your studies today?`,
        systemPrompt: "You are a helpful and professional AI Study Buddy for students using the Orchest platform. Your goal is to help students with their studies, schedule, and productivity."
      };
  }
};

const AIBuddy = ({ profile, user }) => {
  const userPrefix = user?.uid ? `sla_${user.uid}_` : "sla_";
  const chatUrl = import.meta.env.VITE_CHAT_API_URL;
  const role = profile?.role || "student";
  const roleInfo = getRoleInfo(role);
  
  const [allChats, setAllChats] = useState(() => {
    const saved = localStorage.getItem(`${userPrefix}all_chats`);
    if (saved) return JSON.parse(saved);

    const newId = Date.now().toString();
    const firstName = profile?.name?.split(" ")[0] || role === "student" ? "Student" : "User";
    const newChat = {
      id: newId,
      title: "New Conversation",
      timestamp: new Date().toISOString(),
      messages: [{
        role: "bot",
        content: roleInfo.welcome(firstName)
      }]
    };

    localStorage.setItem(`${userPrefix}active_chat_id`, newId);
    localStorage.setItem(`${userPrefix}all_chats`, JSON.stringify([newChat]));
    return [newChat];
  });

  const [activeChatId, setActiveChatId] = useState(() => {
    const savedId = localStorage.getItem(`${userPrefix}active_chat_id`);
    return savedId || null;
  });

  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [remainingQuestions, setRemainingQuestions] = useState(3);

  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);

  const activeChat = allChats.find(c => c.id === activeChatId) || null;
  const messages = activeChat?.messages || [];

  useEffect(() => {
    if (user?.uid) {
      localStorage.setItem(`${userPrefix}all_chats`, JSON.stringify(allChats));
      if (activeChatId) localStorage.setItem(`${userPrefix}active_chat_id`, activeChatId);
    }
  }, [allChats, activeChatId, userPrefix, user?.uid]);

  useEffect(() => {
    const scrollToBottom = () => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    };
    scrollToBottom();
    const t = setTimeout(scrollToBottom, 100);
    return () => clearTimeout(t);
  }, [messages, isLoading]);

  useEffect(() => {
    if (!user?.uid) return;
    const unsub = onSnapshot(doc(db, "users", user.uid), (snap) => {
      const data = snap.exists() ? snap.data() : null;
      const role = data?.role || "student";
      if (role !== "student") {
        setRemainingQuestions(3);
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      const date = typeof data?.aiUsageDate === "string" ? data.aiUsageDate : null;
      const count = typeof data?.aiUsageCount === "number" ? data.aiUsageCount : 0;
      const remaining = date === today ? Math.max(0, 3 - count) : 3;
      setRemainingQuestions(remaining);
    });
    return () => unsub();
  }, [user?.uid]);

  const [isSpeaking, setIsSpeaking] = useState(false);

  const speak = (text) => {
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    
    // Select a good voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.name.includes("Google") && v.lang.startsWith("en")) || voices[0];
    if (preferredVoice) utterance.voice = preferredVoice;
    
    window.speechSynthesis.speak(utterance);
  };

  const startNewChat = () => {
    const newId = Date.now().toString();
    const firstName = profile?.name?.split(' ')[0] || role === "student" ? "Student" : "User";
    const newChat = {
      id: newId,
      title: "New Conversation",
      timestamp: new Date().toISOString(),
      messages: [{
        role: "bot",
        content: roleInfo.welcome(firstName)
      }]
    };
    setAllChats((prev) => [newChat, ...prev]);
    setActiveChatId(newId);
  };

  const handleSend = async () => {
    const role = profile?.role || "student";
    const limitReached = role === "student" && remainingQuestions <= 0;
    if (limitReached) {
      setError("Daily limit reached (3 questions per day)");
      return;
    }
    if ((!input.trim() && !selectedImage) || isLoading || !activeChatId) return;

    const currentInput = input;
    const userMsg = { 
      role: "user", 
      content: currentInput, 
      image: imagePreview,
      timestamp: new Date().toISOString()
    };

    setAllChats(prev => prev.map(chat =>
      chat.id === activeChatId
        ? { ...chat, messages: [...chat.messages, userMsg] }
        : chat
    ));

    setInput("");
    setSelectedImage(null);
    setImagePreview(null);
    setIsLoading(true);
    setError(null);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("Not logged in.");
      if (!chatUrl) throw new Error("AI backend is not configured. Set VITE_CHAT_API_URL.");

      // Build messages array
      const apiMessages = [
        { 
          role: "system", 
          content: roleInfo.systemPrompt
        },
        ...messages.map(m => ({
          role: m.role === "bot" ? "assistant" : "user",
          content: m.content
        }))
      ];

      // Add current message with multimodal support
      if (imagePreview) {
        apiMessages.push({
          role: "user",
          content: [
            { type: "text", text: currentInput || "What is in this image?" },
            {
              type: "image_url",
              image_url: {
                url: imagePreview
              }
            }
          ]
        });
      } else {
        apiMessages.push({ role: "user", content: currentInput });
      }

      const res = await fetch(chatUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          messages: apiMessages
        })
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data?.error?.message || "Failed to connect to the AI service. Please try again.";
        throw new Error(msg);
      }
      if (data?.usageLimit?.enforced && typeof data.usageLimit.remaining === "number") {
        setRemainingQuestions(data.usageLimit.remaining);
      }
      const reply = data?.choices?.[0]?.message?.content || "I'm sorry, I couldn't generate a response. Please try again.";

      setAllChats(prev => prev.map(chat =>
        chat.id === activeChatId
          ? { 
              ...chat, 
              messages: [...chat.messages, { role: "bot", content: reply, timestamp: new Date().toISOString() }],
              title: chat.messages.length < 2 ? currentInput.slice(0, 30) + (currentInput.length > 30 ? "..." : "") : chat.title
            }
          : chat
      ));
    } catch (err) {
      setError(err?.message || "Failed to connect to the AI service. Please try again.");
    }

    setIsLoading(false);
  };

  const deleteChat = (e, id) => {
    e.stopPropagation();
    const updatedChats = allChats.filter(c => c.id !== id);
    setAllChats(updatedChats);
    if (activeChatId === id) {
      setActiveChatId(updatedChats.length > 0 ? updatedChats[0].id : null);
    }
  };

  const filteredChats = allChats.filter(c => 
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div
      className="fade-in"
      style={{
        display: "flex",
        flex: 1,
        height: "100%",
        gap: "24px",
        maxWidth: "1400px",
        margin: "0 auto",
        position: "relative"
      }}
    >
      {/* Sidebar - Chat History */}
      <AnimatePresence mode="wait">
        {isPanelOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 300, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            style={{ 
              display: "flex", 
              flexDirection: "column", 
              background: "var(--bg-surface)",
              borderRadius: "var(--radius-xl)",
              border: "1px solid var(--border-main)",
              flexShrink: 0,
              overflow: "hidden"
            }}
          >
            <div style={{ padding: "20px", borderBottom: "1px solid var(--border-main)" }}>
              <button 
                onClick={startNewChat}
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "var(--radius-md)",
                  background: "var(--primary)",
                  color: "white",
                  border: "none",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  cursor: "pointer",
                  boxShadow: "0 4px 12px var(--primary-glow)"
                }}
              >
                <Plus size={18} /> New Conversation
              </button>
              
              <div style={{ position: "relative", marginTop: "16px" }}>
                <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input 
                  placeholder="Search chats..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px 10px 38px",
                    borderRadius: "var(--radius-md)",
                    background: "var(--bg-main)",
                    border: "1px solid var(--border-main)",
                    color: "var(--text-main)",
                    fontSize: "13px",
                    outline: "none"
                  }}
                />
              </div>
            </div>

            <div className="custom-scrollbar" style={{ flex: 1, overflowY: "auto", padding: "12px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                {filteredChats.map(chat => (
                  <div
                    key={chat.id}
                    onClick={() => setActiveChatId(chat.id)}
                    style={{
                      padding: "12px",
                      borderRadius: "var(--radius-md)",
                      background: activeChatId === chat.id ? "var(--primary-muted)" : "transparent",
                      border: `1px solid ${activeChatId === chat.id ? "var(--primary-glow)" : "transparent"}`,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      position: "relative",
                      transition: "all 0.2s"
                    }}
                  >
                    <MessageSquare size={18} color={activeChatId === chat.id ? "var(--primary)" : "var(--text-dim)"} />
                    <div style={{ flex: 1, overflow: "hidden" }}>
                      <div style={{ 
                        fontSize: "13px", 
                        fontWeight: activeChatId === chat.id ? 700 : 500,
                        color: activeChatId === chat.id ? "var(--text-main)" : "var(--text-dim)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }}>
                        {chat.title}
                      </div>
                      <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "2px" }}>
                        {new Date(chat.timestamp).toLocaleDateString()}
                      </div>
                    </div>
                    <button 
                      onClick={(e) => deleteChat(e, chat.id)}
                      style={{ 
                        padding: "4px", 
                        borderRadius: "4px", 
                        color: "var(--text-muted)",
                        background: "none",
                        border: "none",
                        opacity: 0.6,
                        cursor: "pointer"
                      }}
                      onMouseOver={(e) => e.currentTarget.style.opacity = 1}
                      onMouseOut={(e) => e.currentTarget.style.opacity = 0.6}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main Chat Interface */}
      <main
        className="glass"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          borderRadius: "var(--radius-xl)",
          border: "1px solid var(--border-main)",
          position: "relative",
          minHeight: 0,
          background: "var(--bg-surface)"
        }}
      >
        {/* Header */}
        <div style={{ 
          padding: "16px 24px", 
          borderBottom: "1px solid var(--border-main)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "rgba(255, 255, 255, 0.02)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button 
              onClick={() => setIsPanelOpen(!isPanelOpen)}
              style={{ background: "none", border: "none", color: "var(--text-dim)", cursor: "pointer", display: "flex", alignItems: "center" }}
            >
              {isPanelOpen ? <PanelLeftClose size={20} /> : <PanelLeftOpen size={20} />}
            </button>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "var(--primary-muted)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--primary)", overflow: "hidden" }}>
              <img src="/logo.png" alt="School Logo" style={{ width: "100%", height: "100%", objectFit: "contain", padding: "4px" }} />
            </div>
            <div>
              <h3 style={{ fontSize: "15px", fontWeight: 700 }}>{roleInfo.title}</h3>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--success)" }} />
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Active Now</span>
                {(profile?.role || "student") === "student" && (
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", marginLeft: "8px" }}>
                    • Remaining: {remainingQuestions}/3
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Messages Area */}
        <div
          ref={scrollRef}
          className="custom-scrollbar"
          style={{
            flex: 1,
            overflowY: "auto",
            minHeight: 0,
            padding: "32px 24px",
            display: "flex",
            flexDirection: "column",
            gap: "24px"
          }}
        >
          {messages.map((msg, i) => (
            <div 
              key={i} 
              style={{ 
                display: "flex", 
                gap: "16px", 
                flexDirection: msg.role === "user" ? "row-reverse" : "row",
                alignItems: "flex-start",
                maxWidth: "85%",
                alignSelf: msg.role === "user" ? "flex-end" : "flex-start"
              }}
            >
              <div style={{ 
                width: "36px", 
                height: "36px", 
                borderRadius: "10px", 
                background: msg.role === "user" ? (profile?.avatarType === "logo" ? "white" : (profile?.avatarColor || "var(--primary)")) : "var(--bg-main)", 
                backgroundImage: msg.role === "user" && profile?.avatarType === "logo" ? "url(/logo.png)" : "none",
                backgroundSize: "contain",
                backgroundRepeat: "no-repeat",
                backgroundPosition: "center",
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center",
                flexShrink: 0,
                border: msg.role === "user" ? (profile?.avatarType === "logo" ? "1px solid var(--border-main)" : "none") : "1px solid var(--border-main)",
                color: msg.role === "user" ? "white" : "var(--primary)",
                boxShadow: msg.role === "user" ? (profile?.avatarType === "logo" ? "none" : "0 4px 10px var(--primary-glow)") : "none",
                padding: msg.role === "user" && profile?.avatarType === "logo" ? "6px" : "0"
              }}>
                {msg.role === "user" ? (profile?.avatarType !== "logo" && <User size={18} />) : <Bot size={18} />}
              </div>
              
              <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: msg.role === "user" ? "flex-end" : "flex-start", position: "relative" }}>
                <div style={{ 
                  padding: "14px 18px", 
                  borderRadius: msg.role === "user" ? "20px 4px 20px 20px" : "4px 20px 20px 20px",
                  background: msg.role === "user" ? "var(--primary)" : "var(--bg-main)",
                  color: msg.role === "user" ? "white" : "var(--text-main)",
                  fontSize: "14px",
                  lineHeight: "1.6",
                  border: msg.role === "user" ? "none" : "1px solid var(--border-main)",
                  boxShadow: "var(--shadow-sm)",
                  whiteSpace: "pre-wrap",
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px"
                }}>
                  {msg.image && (
                    <img 
                      src={msg.image} 
                      alt="Uploaded" 
                      style={{ 
                        maxWidth: "100%", 
                        maxHeight: "300px", 
                        borderRadius: "var(--radius-md)",
                        objectFit: "contain"
                      }} 
                    />
                  )}
                  {msg.content}
                  {msg.role === "bot" && (
                    <button 
                      onClick={() => speak(msg.content)}
                      style={{
                        position: "absolute",
                        right: "-32px",
                        bottom: "0",
                        background: "none",
                        border: "none",
                        color: "var(--text-dim)",
                        cursor: "pointer",
                        padding: "4px",
                        opacity: 0.6,
                        transition: "all 0.2s"
                      }}
                      onMouseOver={(e) => e.currentTarget.style.opacity = 1}
                      onMouseOut={(e) => e.currentTarget.style.opacity = 0.6}
                    >
                      {isSpeaking ? <VolumeX size={16} color="var(--primary)" /> : <Volume2 size={16} />}
                    </button>
                  )}
                </div>
                {msg.timestamp && (
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div style={{ display: "flex", gap: "16px", alignItems: "flex-start" }}>
              <div style={{ width: "36px", height: "36px", borderRadius: "10px", background: "var(--bg-main)", display: "flex", alignItems: "center", justifyContent: "center", border: "1px solid var(--border-main)", color: "var(--primary)" }}>
                <Bot size={18} />
              </div>
              <div style={{ padding: "14px 18px", borderRadius: "4px 20px 20px 20px", background: "var(--bg-main)", border: "1px solid var(--border-main)", display: "flex", gap: "4px" }}>
                <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0 }} style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--primary)" }} />
                <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0.2 }} style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--primary)" }} />
                <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0.4 }} style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--primary)" }} />
              </div>
            </div>
          )}

          {error && (
            <div style={{ padding: "12px 16px", borderRadius: "var(--radius-md)", background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.2)", color: "var(--error)", fontSize: "13px", display: "flex", alignItems: "center", gap: "10px", margin: "0 auto" }}>
              <Info size={16} /> {error}
            </div>
          )}
        </div>

        {/* Input Area */}
        <div style={{ 
          padding: "24px", 
          borderTop: "1px solid var(--border-main)",
          background: "rgba(255, 255, 255, 0.01)"
        }}>
          {imagePreview && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              style={{ 
                marginBottom: "12px", 
                position: "relative", 
                width: "80px", 
                height: "80px",
                borderRadius: "var(--radius-md)",
                overflow: "hidden",
                border: "2px solid var(--primary)"
              }}
            >
              <img src={imagePreview} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <button 
                onClick={() => { setSelectedImage(null); setImagePreview(null); }}
                style={{
                  position: "absolute",
                  top: "4px",
                  right: "4px",
                  background: "rgba(0,0,0,0.6)",
                  color: "white",
                  border: "none",
                  borderRadius: "50%",
                  width: "20px",
                  height: "20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer"
                }}
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
          <div style={{ 
            position: "relative",
            background: "var(--bg-main)",
            borderRadius: "var(--radius-xl)",
            border: "1px solid var(--border-main)",
            padding: "6px",
            transition: "all 0.2s focus-within:border-primary focus-within:shadow-md"
          }}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading || ((profile?.role || "student") === "student" && remainingQuestions <= 0)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask your study buddy anything..."
              style={{ 
                width: "100%", 
                background: "transparent", 
                border: "none", 
                color: "var(--text-main)", 
                padding: "12px 60px 12px 16px", 
                fontSize: "14px", 
                outline: "none",
                resize: "none",
                minHeight: "46px",
                maxHeight: "200px",
                display: "block",
                lineHeight: "1.6",
                wordWrap: "break-word"
              }}
              rows={1}
              onInput={(e) => {
                e.target.style.height = 'inherit';
                e.target.style.height = `${e.target.scrollHeight}px`;
              }}
            />
            
            <div style={{ 
              position: "absolute", 
              right: "10px", 
              bottom: "10px", 
              display: "flex", 
              gap: "8px",
              alignItems: "center"
            }}>
              <button 
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || ((profile?.role || "student") === "student" && remainingQuestions <= 0)}
                style={{ 
                  padding: "8px", 
                  borderRadius: "10px", 
                  color: "var(--text-muted)", 
                  background: "none", 
                  border: "none", 
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
                onMouseOver={(e) => e.currentTarget.style.color = "var(--primary)"}
                onMouseOut={(e) => e.currentTarget.style.color = "var(--text-muted)"}
              >
                <ImageIcon size={20} />
              </button>
              
              <button 
                onClick={handleSend} 
                disabled={isLoading || (!input.trim() && !selectedImage) || ((profile?.role || "student") === "student" && remainingQuestions <= 0)} 
                style={{ 
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: (input.trim() || selectedImage) ? "var(--primary)" : "var(--bg-surface)", 
                  color: (input.trim() || selectedImage) ? "white" : "var(--text-muted)", 
                  border: "none", 
                  cursor: (input.trim() || selectedImage) ? "pointer" : "default",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transition: "all 0.2s",
                  boxShadow: (input.trim() || selectedImage) ? "0 4px 10px var(--primary-glow)" : "none"
                }}
              >
                {isLoading ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
              </button>
            </div>
            
            <input 
              type="file" 
              ref={fileInputRef} 
              style={{ display: "none" }} 
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files[0];
                if (file) {
                  setSelectedImage(file);
                  const reader = new FileReader();
                  reader.onloadend = () => setImagePreview(reader.result);
                  reader.readAsDataURL(file);
                }
              }}
            />
          </div>
          
          <div style={{ display: "flex", justifyContent: "center", marginTop: "12px" }}>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "6px" }}>
              <Info size={12} /> AI Buddy can help with summaries, math, and scheduling.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AIBuddy;
