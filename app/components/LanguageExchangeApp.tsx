// @ts-nocheck
"use client";

import "../language-exchange.css";
import { useState, useEffect, useRef } from "react";
import {
  AppIcon,
  Bell,
  ChevronRight,
  Globe,
  Heart,
  HelpCircle,
  LanguageBadge,
  Languages,
  Lock,
  MapPin,
  MessageCircle,
  Sparkles,
  UserRound,
  Users,
} from "./AppIcons";
import { langAbbrev } from "@/lib/languages";

const LANGUAGES = [
  { code: "es", name: "Spanish", color: "#E8705A" },
  { code: "fr", name: "French", color: "#5A8AE8" },
  { code: "ja", name: "Japanese", color: "#E85A8A" },
  { code: "ko", name: "Korean", color: "#8A5AE8" },
  { code: "pt", name: "Portuguese", color: "#5AE88A" },
  { code: "zh", name: "Mandarin", color: "#E8B45A" },
  { code: "de", name: "German", color: "#5AE8D4" },
  { code: "it", name: "Italian", color: "#A5E85A" },
  { code: "ar", name: "Arabic", color: "#E8835A" },
  { code: "hi", name: "Hindi", color: "#E8C45A" },
  { code: "ru", name: "Russian", color: "#5A9EE8" },
  { code: "en", name: "English", color: "#7A5AE8" },
];

function profileInitial(name: string): string {
  return name.trim()[0]?.toUpperCase() ?? "?";
}

const MOCK_PROFILES = [
  {
    id: 1, name: "Yuna", age: 26, city: "Seoul",
    bg: "#FFE4EC",
    speaks: ["ko"], learning: ["en", "fr"],
    bio: "Coffee addict — I'll teach you K-pop slang if you help me with French pronunciation!",
    interests: ["music", "baking", "hiking"],
    online: true,
  },
  {
    id: 2, name: "Marco", age: 29, city: "Milan",
    bg: "#E4F5E4",
    speaks: ["it", "fr"], learning: ["en", "ja"],
    bio: "Architect by day, language nerd by night. Let's swap idioms over virtual espresso.",
    interests: ["design", "cooking", "travel"],
    online: true,
  },
  {
    id: 3, name: "Amara & Kai", age: null, city: "London",
    bg: "#F0E4FF",
    speaks: ["fr", "en"], learning: ["ja", "ko"],
    couple: true,
    bio: "We're a bilingual couple (French/English) learning East Asian languages together. Mixed-language household looking for language friends!",
    interests: ["films", "cooking", "yoga"],
    online: false,
  },
  {
    id: 4, name: "Sofía", age: 24, city: "Buenos Aires",
    bg: "#FFF4E4",
    speaks: ["es", "pt"], learning: ["de", "en"],
    bio: "Med student surviving on mate and dreams. Will trade perfect Buenos Aires accent for help with German grammar.",
    interests: ["medicine", "dance", "books"],
    online: true,
  },
  {
    id: 5, name: "Tariq", age: 31, city: "Dubai",
    bg: "#E4F0FF",
    speaks: ["ar", "en"], learning: ["es", "fr"],
    bio: "Pilot who's obsessed with Spanish cinema. Looking for native speakers to practice conversation.",
    interests: ["aviation", "films", "food"],
    online: false,
  },
  {
    id: 6, name: "Hana", age: 27, city: "Tokyo",
    bg: "#FFE4F5",
    speaks: ["ja", "ko"], learning: ["en", "es"],
    bio: "Graphic designer and Studio Ghibli enthusiast. Will gladly explain kanji if you help me understand Spanish verb tenses.",
    interests: ["art", "anime", "music"],
    online: true,
  },
];

const MOCK_MESSAGES = [
  { id: 1, from: "Yuna", fromLang: "ko", text: "안녕하세요! 오늘 어때요?", translation: "Hello! How are you today?", mine: false, time: "10:02" },
  { id: 2, from: "me", text: "I'm great! How do you say 'it's a beautiful day' in Korean?", mine: true, time: "10:04" },
  { id: 3, from: "Yuna", fromLang: "ko", text: "날씨가 정말 좋아요! (Nalssiga jeongmal joayo!) It literally means 'the weather is really good!'", mine: false, time: "10:05" },
  { id: 4, from: "me", text: "날씨가 정말 좋아요! Did I spell that right?", mine: true, time: "10:06" },
  { id: 5, from: "Yuna", fromLang: "ko", text: "완벽해요! (Wanbyeokhaeyo!) — 'Perfect!' You're a natural! Now, how do you say merci in a more casual way in French?", mine: false, time: "10:07" },
];


function NavBar({ tab, setTab }) {
  const tabs = [
    { id: "discover", label: "Discover", icon: <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg> },
    { id: "matches", label: "Matches", icon: <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> },
    { id: "chat", label: "Chats", icon: <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg> },
    { id: "profile", label: "Me", icon: <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> },
  ];
  return (
    <nav className="nav">
      {tabs.map(t => (
        <button key={t.id} className={`nav-btn ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>
          {t.icon}
          {t.label}
        </button>
      ))}
    </nav>
  );
}

function LangTag({ lang, type }) {
  const l = LANGUAGES.find(x => x.code === lang);
  if (!l) return null;
  return (
    <span className={`lang-tag ${type}`}>
      <LanguageBadge code={lang} /> {l.name}
    </span>
  );
}

function DiscoverPage({ onOpenProfile }) {
  const [activeFilter, setActiveFilter] = useState("all");
  const filters = ["all", "friends", "couples", "partners"];

  const filtered = MOCK_PROFILES.filter(p => {
    if (activeFilter === "couples") return p.couple;
    if (activeFilter === "friends") return !p.couple;
    return true;
  });

  return (
    <div className="page">
      <div className="discover-header">
        <h1>
          Find your <br />
          language twin
        </h1>
        <p>Connect, converse, grow together</p>
      </div>
      <div className="filter-row">
        {filters.map(f => {
          const Icon =
            f === "all"
              ? Globe
              : f === "friends"
                ? Users
                : f === "couples"
                  ? Heart
                  : MessageCircle;
          const label =
            f === "all"
              ? "Everyone"
              : f === "friends"
                ? "Language Friends"
                : f === "couples"
                  ? "Couples"
                  : "Exchange Partners";
          return (
            <button
              key={f}
              className={`filter-chip ${activeFilter === f ? "active" : ""}`}
              onClick={() => setActiveFilter(f)}
            >
              <span className="icon-btn">
                <AppIcon icon={Icon} size={14} className="app-icon-muted" />
                {label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="cards">
        {filtered.map((p, i) => (
          <div key={p.id} className="profile-card animate-in" style={{ animationDelay: `${i * 0.05}s` }} onClick={() => onOpenProfile(p)}>
            <div className="card-top">
              <div className="avatar" style={{ background: p.bg }}>
                {profileInitial(p.name)}
              </div>
              <div className="card-info">
                <div className="card-name">
                  {p.name}
                  {p.online && <span className="online-dot" title="Online"/>}
                  {p.couple && (
                    <span className="couple-badge icon-btn">
                      <AppIcon icon={Heart} size={12} className="app-icon-accent" />
                      couple
                    </span>
                  )}
                </div>
                <div className="card-meta">{p.city}{p.age ? ` · ${p.age}` : ""}</div>
                <div className="card-bio">{p.bio}</div>
              </div>
            </div>
            <div className="card-langs">
              <span style={{ fontSize: 12, color: "var(--text-light)", marginRight: 2 }}>Speaks</span>
              {p.speaks.map(l => <LangTag key={l} lang={l} type="speaks" />)}
              <span className="lang-divider">→</span>
              <span style={{ fontSize: 12, color: "var(--text-light)", marginRight: 2 }}>Learning</span>
              {p.learning.map(l => <LangTag key={l} lang={l} type="learning" />)}
            </div>
            <div className="card-actions">
              <button className="card-action-btn" onClick={e => { e.stopPropagation(); }}>
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                Connect
              </button>
              <button className="card-action-btn primary" onClick={e => { e.stopPropagation(); }}>
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Message
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MatchesPage({ onOpenChat }) {
  const matches = MOCK_PROFILES.slice(0, 4);
  return (
    <div className="page">
      <div className="section-header">
        <h1>Your matches</h1>
        <p>People who want to exchange languages with you</p>
      </div>
      <div className="match-list">
        {matches.map((p, i) => (
          <div key={p.id} className="match-item animate-in" style={{ animationDelay: `${i * 0.06}s` }} onClick={() => onOpenChat(p)}>
            <div className="match-avatar" style={{ background: p.bg }}>
              {profileInitial(p.name)}
            </div>
            <div className="match-info">
              <div className="match-name">{p.name}</div>
              <div className="match-preview">{p.bio}</div>
              <div className="lang-exchange-badge">
                {p.speaks.map((l: string) => langAbbrev(l)).join(" · ")}
                <span aria-hidden>↔</span>
                {p.learning.map((l: string) => langAbbrev(l)).join(" · ")}
              </div>
            </div>
            <div className="match-time">{["2m", "1h", "3h", "1d"][i]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChatPage({ profile, onBack }) {
  const [messages, setMessages] = useState(MOCK_MESSAGES);
  const [input, setInput] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [hintText, setHintText] = useState("");
  const [loadingHint, setLoadingHint] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, showHint]);

  const sendMessage = () => {
    if (!input.trim()) return;
    const newMsg = { id: Date.now(), from: "me", text: input, mine: true, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
    setMessages(m => [...m, newMsg]);
    setInput("");
    setShowHint(false);
  };

  const getHint = async () => {
    setLoadingHint(true);
    setShowHint(true);
    setHintText("");
    try {
      const lastMsg = messages.filter((m) => !m.mine).slice(-1)[0];
      const res = await fetch("/api/language-tip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileName: profile.name,
          speaks: profile.speaks.map(
            (l: string) => LANGUAGES.find((x) => x.code === l)?.name ?? l,
          ),
          learning: profile.learning.map(
            (l: string) => LANGUAGES.find((x) => x.code === l)?.name ?? l,
          ),
          lastMessage: lastMsg?.text || "안녕하세요! 오늘 어때요?",
        }),
      });
      const data = await res.json();
      setHintText(
        data.text ||
          "Try asking them about their day in their language!",
      );
    } catch {
      setHintText(
        "Try responding with a question about their language or culture! It keeps the conversation flowing.",
      );
    }
    setLoadingHint(false);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", background: "var(--warm-bg)" }}>
      <div className="chat-header">
        <button className="back-btn" onClick={onBack}>
          <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div className="chat-avatar" style={{ background: profile.bg }}>
          {profileInitial(profile.name)}
        </div>
        <div>
          <div className="chat-name">{profile.name}</div>
          <div className="chat-lang-hint">
            {profile.speaks.map((l: string) => langAbbrev(l)).join(" · ")} ↔{" "}
            {profile.learning.map((l: string) => langAbbrev(l)).join(" · ")}
          </div>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 8 }}>
        <div className="lang-hint-bar" style={{ padding: "12px 0 4px" }}>
          <span className="lang-hint-pill">
            <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></svg>
            Speak your language, learn theirs together
          </span>
        </div>
        <div className="chat-messages">
          {messages.map(msg => (
            <div key={msg.id} className={`msg-wrap ${msg.mine ? "mine" : ""}`}>
              <div>
                <div className={`msg-bubble ${msg.mine ? "mine" : "theirs"}`}>{msg.text}</div>
                {msg.translation && (
                  <div className="msg-translation icon-btn">
                    <AppIcon icon={Sparkles} size={12} className="app-icon-muted" />
                    {msg.translation}
                  </div>
                )}
                <div className="msg-time">{msg.time}</div>
              </div>
            </div>
          ))}
          {showHint && (
            <div className="ai-hint-box">
              <div className="hint-label icon-btn">
                <AppIcon icon={Sparkles} size={12} className="app-icon-muted" />
                Language tip
              </div>
              {loadingHint ? "Finding a helpful tip..." : hintText}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div>
        <div style={{ padding: "0 16px 4px", display: "flex", gap: 8 }}>
          <button className="ai-hint-btn" onClick={getHint}>
            <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="M12 2a10 10 0 1 0 10 10"/><path d="M12 6v6l4 2"/></svg>
            Language tip
          </button>
        </div>
        <div className="chat-input-wrap">
          <textarea
            className="chat-input"
            rows={1}
            placeholder="Say something... in any language!"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            style={{ maxHeight: 80 }}
          />
          <button className="send-btn" onClick={sendMessage}>
            <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2.2}><path d="M22 2 11 13M22 2 15 22l-4-9-9-4 20-7z"/></svg>
          </button>
        </div>
      </div>
    </div>
  );
}

function ProfilePage() {
  return (
    <div className="page">
      <div className="my-profile">
        <div className="profile-card-big">
          <div className="profile-avatar-big">
            <AppIcon icon={UserRound} size={40} className="app-icon-muted" />
          </div>
          <div className="profile-name-big">You</div>
          <div className="profile-city icon-btn">
            <AppIcon icon={MapPin} size={14} className="app-icon-muted" />
            Your City
          </div>
          <div className="profile-stat-row">
            <div className="stat-box"><div className="stat-num">4</div><div className="stat-lbl">Matches</div></div>
            <div className="stat-box"><div className="stat-num">12</div><div className="stat-lbl">Chats</div></div>
            <div className="stat-box"><div className="stat-num">3</div><div className="stat-lbl">Languages</div></div>
          </div>
          <div className="profile-langs-section">
            <div className="section-label">You speak</div>
            <div className="langs-wrap"><LangTag lang="en" type="speaks" /></div>
            <div className="section-label" style={{ marginTop: 12 }}>You're learning</div>
            <div className="langs-wrap">
              <LangTag lang="ja" type="learning" />
              <LangTag lang="es" type="learning" />
            </div>
          </div>
        </div>
      </div>
      <div className="settings-section">
        <div className="section-label" style={{ marginBottom: 8 }}>Settings</div>
        <div className="settings-card">
          {[
            { icon: Languages, label: "Languages", sub: "Manage your languages" },
            { icon: Bell, label: "Notifications", sub: "Match & message alerts" },
            { icon: Heart, label: "Couple mode", sub: "Learn together" },
            { icon: Lock, label: "Privacy", sub: "Who can see your profile" },
            { icon: HelpCircle, label: "Help", sub: "FAQ & support" },
          ].map(item => (
            <div key={item.label} className="settings-item">
              <div className="settings-item-left">
                <div className="settings-icon">
                  <AppIcon icon={item.icon} size={18} className="app-icon-muted" />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</div>
                  <div style={{ fontSize: 12, color: "var(--text-light)", marginTop: 1 }}>{item.sub}</div>
                </div>
              </div>
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: "var(--text-light)" }}><path d="m9 18 6-6-6-6"/></svg>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Onboarding({ onDone }) {
  const [step, setStep] = useState(0);
  const [speaks, setSpeaks] = useState([]);
  const [learning, setLearning] = useState([]);
  const [name, setName] = useState("");
  const [isCouple, setIsCouple] = useState(false);

  const toggleLang = (code, list, setList) => {
    setList(prev => prev.includes(code) ? prev.filter(x => x !== code) : [...prev, code]);
  };

  const steps = [
    {
      title: <><em>Hello!</em> Which languages do you speak?</>,
      subtitle: "Select all that apply — these are what you'll teach others.",
      content: (
        <div className="onboarding-langs">
          {LANGUAGES.map(l => (
            <button key={l.code} className={`lang-pick-btn ${speaks.includes(l.code) ? "selected" : ""}`} onClick={() => toggleLang(l.code, speaks, setSpeaks)}>
              <LanguageBadge code={l.code} />
              {l.name}
            </button>
          ))}
        </div>
      ),
      valid: speaks.length > 0,
    },
    {
      title: <>Which language do you <em>want to learn?</em></>,
      subtitle: "This is what your match will teach you!",
      content: (
        <div className="onboarding-langs">
          {LANGUAGES.filter(l => !speaks.includes(l.code)).map(l => (
            <button key={l.code} className={`lang-pick-btn ${learning.includes(l.code) ? "selected" : ""}`} onClick={() => toggleLang(l.code, learning, setLearning)}>
              <LanguageBadge code={l.code} />
              {l.name}
            </button>
          ))}
        </div>
      ),
      valid: learning.length > 0,
    },
    {
      title: <>What's your <em>name?</em></>,
      subtitle: "This is how you'll appear to others.",
      content: (
        <>
          <input className="text-input-field" placeholder="Your name..." value={name} onChange={e => setName(e.target.value)} />
          <div style={{ marginTop: 20 }}>
            <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text-dark)", marginBottom: 4 }}>Are you learning as a couple?</div>
            <div style={{ fontSize: 13, color: "var(--text-mid)", marginBottom: 8 }}>
              Mixed-language couples can share a profile and learn each other&apos;s
              languages together.
            </div>
            <div className={`couple-toggle ${isCouple ? "on" : ""}`} onClick={() => setIsCouple(x => !x)}>
              <div className="toggle-dot" />
              <div>
                <div style={{ fontWeight: 500, fontSize: 14, color: isCouple ? "#7C4AB8" : "var(--text-dark)" }}>Couple mode {isCouple ? "on" : "off"}</div>
                <div style={{ fontSize: 12, color: "var(--text-mid)" }}>Learn together, grow together</div>
              </div>
            </div>
          </div>
        </>
      ),
      valid: name.trim().length > 0,
    },
  ];

  const curr = steps[step];

  return (
    <div className="onboarding">
      {step > 0 && (
        <button className="back-link" onClick={() => setStep(s => s - 1)}>
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path d="m15 18-6-6 6-6"/></svg>
          Back
        </button>
      )}
      <div style={{ flex: 1 }}>
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 13, color: "var(--peach)", fontWeight: 600, marginBottom: 8 }}>Step {step + 1} of {steps.length}</div>
          <h1 className="animate-in">{curr.title}</h1>
          <p>{curr.subtitle}</p>
        </div>
        <div className="animate-in" key={step}>{curr.content}</div>
      </div>
      <div>
        <div className="step-dots">
          {steps.map((_, i) => <div key={i} className={`step-dot ${i === step ? "active" : ""}`} />)}
        </div>
        <button className="onboarding-btn" disabled={!curr.valid} onClick={() => step < steps.length - 1 ? setStep(s => s + 1) : onDone()}>
          <span className="icon-btn">
            {step < steps.length - 1 ? (
              <>
                Continue
                <AppIcon icon={ChevronRight} size={14} />
              </>
            ) : (
              <>
                Find my matches
                <AppIcon icon={Sparkles} size={14} className="app-icon-accent" />
              </>
            )}
          </span>
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [onboarded, setOnboarded] = useState(false);
  const [tab, setTab] = useState("discover");
  const [openProfile, setOpenProfile] = useState(null);
  const [chatWith, setChatWith] = useState(null);

  if (!onboarded) return (
    <>
      <div className="app"><Onboarding onDone={() => setOnboarded(true)} /></div>
    </>
  );

  if (chatWith) return (
    <>
      <div className="app">
        <ChatPage profile={chatWith} onBack={() => setChatWith(null)} />
      </div>
    </>
  );

  return (
    <>
      <div className="app">
        {tab === "discover" && <DiscoverPage onOpenProfile={p => setOpenProfile(p)} />}
        {tab === "matches" && <MatchesPage onOpenChat={p => setChatWith(p)} />}
        {tab === "chat" && <MatchesPage onOpenChat={p => setChatWith(p)} />}
        {tab === "profile" && <ProfilePage />}
        <NavBar tab={tab} setTab={setTab} />
      </div>
    </>
  );
}
