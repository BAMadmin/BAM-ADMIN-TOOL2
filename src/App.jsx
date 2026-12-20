import React, { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard, Users, UserCircle2, CalendarDays, PackageSearch,
  Plus, X, Search, Pencil, Trash2, ChevronLeft, ChevronRight,
  CheckCircle2, Circle, AlertTriangle, CreditCard, Clock, ShieldCheck,
  ShoppingBag, Boxes, Camera, Receipt, Minus, Download, PackagePlus, LogOut, Wallet, Percent, Goal, MapPin, Trophy, HelpCircle, History, ChevronDown, Archive, ArchiveRestore, Bell, UserPlus, PackageMinus, CalendarClock
} from "lucide-react";
import { supabase } from "./supabaseClient";
import { VERSION_NOTES } from "./versionNotes";
import { HELP_SECTIONS, HELP_GLOSSARY, HELP_KEYWORDS } from "./helpContent";

/* --------------------------------- Helpers -------------------------------- */
function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const todayStr = () => ymd(new Date());
const addDays = (dateStr, days) => { const d = new Date(dateStr + "T00:00:00"); d.setDate(d.getDate() + days); return ymd(d); };
const addMonths = (dateStr, months) => { const d = new Date(dateStr + "T00:00:00"); d.setMonth(d.getMonth() + months); return ymd(d); };
// Next unpaid installment's due date, relative to the enrollment's own start date, works for
// any package with more than one term (Performance Quarterly/Semi Annual, and Season plans).
function nextDueInfo(enr) {
  if (!enr || enr.terms <= 1 || enr.terms_paid >= enr.terms) return null;
  const monthsPerTerm = 12 / enr.terms;
  const dueDate = addMonths(enr.start_date, monthsPerTerm * enr.terms_paid);
  return { dueDate, termNumber: enr.terms_paid + 1, amount: enr.amount / enr.terms };
}
const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
const fmtMoney = (n) => "₱" + Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (s) => new Date(s + "T00:00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDOB = (s) => { if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || ""; const [y, m, d] = s.split("-"); return `${d}-${MON3[Number(m) - 1]}-${y}`; };
const fmtDateTimeCSV = (iso) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}-${MON3[d.getMonth()]}-${d.getFullYear()} ${d.toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" })}`; };
const fmtDateTime = (iso) => new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
const monthLabel = (key) => { const [y, m] = key.split("-"); return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-PH", { month: "long", year: "numeric" }); };
const age = (birthDate) => {
  const b = new Date(birthDate + "T00:00:00"); const t = new Date();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a;
};
function enrollmentStatus(enr, asOf) {
  if (enr.refunded_at) return "refunded";
  if (enr.credits !== null && enr.credits_remaining <= 0) return "used-up";
  if (daysBetween(asOf, enr.expiry_date) < 0) return "expired";
  return "active";
}
function activeEnrollmentFor(enrollments, playerId, date) {
  return enrollments.filter((e) => e.player_id === playerId)
    .filter((e) => enrollmentStatus(e, date) === "active" && e.start_date <= date)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0] || null;
}
const campsActiveOn = (packages, date) => packages.filter((p) => p.category === "camp" && p.camp_start_date && p.camp_end_date && p.camp_start_date <= date && date <= p.camp_end_date);
const campEnrollmentFor = (enrollments, playerId, campPackageId) => enrollments.find((e) => e.player_id === playerId && e.package_id === campPackageId) || null;
const specialProgramsActiveOn = (packages, enrollments, date) => packages.filter((p) => p.category === "special_program" && enrollments.some((e) => e.package_id === p.id && enrollmentStatus(e, date) === "active" && e.start_date <= date));
const programEnrollmentFor = (enrollments, playerId, programPackageId, date) => enrollments.find((e) => e.player_id === playerId && e.package_id === programPackageId && enrollmentStatus(e, date) === "active" && e.start_date <= date) || null;
function nonCampActiveEnrollmentFor(enrollments, packages, playerId, date) {
  const filtered = enrollments.filter((e) => { const p = packages.find((pk) => pk.id === e.package_id); return !p || (p.category !== "camp" && p.category !== "special_program"); });
  return activeEnrollmentFor(filtered, playerId, date);
}
const sessionTypeColor = (type) => (type === "match" ? { fg: "var(--maroon)", bg: "#FBEAE9" } : { fg: "var(--blue)", bg: "#E9EFF9" });
const LOCATION_COLORS = [
  { fg: "#154284", bg: "#E9EFF9" }, // Arca, main blue
  { fg: "#1C7293", bg: "#E4F2F5" }, // Ateneo, teal-blue
  { fg: "#5A7FBF", bg: "#EDF1FA" }, // Polo Club, soft periwinkle
  { fg: "#2D6CB5", bg: "#E7F0FA" }, // any location beyond the first three
];
const locationColor = (index) => LOCATION_COLORS[index % LOCATION_COLORS.length];
const CAMP_COLORS = [
  { fg: "#7A3B8A", bg: "#F3E9F6" },
  { fg: "#B5651D", bg: "#FBEEE1" },
  { fg: "#3B7A5A", bg: "#E7F5EE" },
];
const campColor = (index) => CAMP_COLORS[index % CAMP_COLORS.length];
const PROGRAM_COLORS = [
  { fg: "#B7791F", bg: "#FBF1DE" },
  { fg: "#8B6D0F", bg: "#F7F0DC" },
  { fg: "#A16207", bg: "#FAF0DA" },
];
const programColor = (index) => PROGRAM_COLORS[index % PROGRAM_COLORS.length];
const FULL_KIT_PRICE = 4500;
const SEASON_PLANS = [
  { key: "annual", label: "Annual", terms: 1, amountField: "annual_amount" },
  { key: "semi_annual", label: "Semi Annual", terms: 2, amountField: "semi_annual_amount" },
  { key: "quarterly", label: "Quarterly", terms: 4, amountField: "quarterly_amount" },
];
const planLabel = (key) => SEASON_PLANS.find((p) => p.key === key)?.label || "";
const STANDARD_SIZES = ["XS Kids", "S Kids", "M Kids", "L Kids", "XL Kids", "S Adult", "M Adult", "L Adult", "XL Adult"];
const SOCK_SIZES = ["S", "M", "L", "XL"];
// Display order for sizes: Kids first (S, M, L, XL), then Adult (S, M, L, XL). Plain S, M, L, XL (socks) sort by letter.
const SIZE_LETTERS = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const SIZE_WORDS = { SMALL: "S", MEDIUM: "M", LARGE: "L", XLARGE: "XL", "X-LARGE": "XL", "X-SMALL": "XS", XSMALL: "XS" };
function sizeRank(size) {
  // Works whatever the word order ("S Kids", "Kids S", "S - Adult") and with number sizes (6, 8, 10)
  const t = String(size || "").trim().toUpperCase().replace(/[-,()\/]/g, " ").split(/\s+/).filter(Boolean).map((w) => SIZE_WORDS[w] || w);
  const li = t.map((w) => SIZE_LETTERS.indexOf(w)).find((i) => i >= 0);
  const group = t.includes("ADULT") || t.includes("ADULTS") || t.includes("MEN") || t.includes("WOMEN") ? 1 : 0;
  if (li === undefined) {
    const num = t.map((w) => parseFloat(w)).find((n) => !isNaN(n));
    return num !== undefined ? 100 + group * 20 + num / 100 : 1000;
  }
  return group * 20 + li;
}
// Shows sizes as "Kids XS", "Adult M" (stored as "XS Kids", "M Adult"). Socks and bags stay as they are.
function displaySize(size) {
  const m = String(size || "").trim().match(/^(\S+)\s+(kids?|adults?)$/i);
  if (!m) return size;
  return (/^kid/i.test(m[2]) ? "Kids" : "Adult") + " " + m[1].toUpperCase();
}
const ORD = ["1st", "2nd", "3rd", "4th"];
const sessionName = (n) => (ORD[n - 1] || n + "th") + " session";
const locSessions = (loc) => Math.max(1, Number(loc && loc.sessions_per_day) || 1);
const parseTraining = (colKey) => { const [, locId, n] = colKey.split(":"); return { locId, n: Number(n) || 1 }; };
const sortMerch = (rows) => [...rows].sort((a, b) => (a.item_order ?? 9999) - (b.item_order ?? 9999) || String(a.item).localeCompare(String(b.item)) || sizeRank(a.size) - sizeRank(b.size) || String(a.size).localeCompare(String(b.size)));

function squareCropResize(file, size = 400) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
      canvas.toBlob((blob) => { URL.revokeObjectURL(url); blob ? resolve(blob) : reject(new Error("Could not process image.")); }, "image/jpeg", 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not load image.")); };
    img.src = url;
  });
}
function resizeMax(file, max = 600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => { URL.revokeObjectURL(url); blob ? resolve(blob) : reject(new Error("Could not process image.")); }, "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not load image.")); };
    img.src = url;
  });
}
// One photo per item: use the first size row that has one
const itemPhotoFor = (merch, itemName) => (merch.find((m) => m.item === itemName && m.photo_url) || {}).photo_url || null;
function Thumb({ url, size = 48, radius = 8 }) {
  return url
    ? <img src={url} alt="" style={{ width: size, height: size, objectFit: "contain", background: "#fff", border: "1px solid var(--line)", borderRadius: radius, flex: "none", display: "block" }} />
    : <div style={{ width: size, height: size, background: "#EEF0F7", borderRadius: radius, display: "grid", placeItems: "center", color: "#9AA0BC", flex: "none" }}><ShoppingBag size={Math.round(size * 0.4)} strokeWidth={1.5} /></div>;
}
/* Neat grouped item picker: items in order, sizes in order, stock and price lined up in columns */
/* ============================ v5.1.0 shared pickers ============================ */
function useClickAway(ref, open, close) {
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
}

/* Searchable player picker: type part of a name or nickname to find a player fast. */
function PlayerSelect({ players, value, onChange, placeholder = "Select player…", style }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const ref = useRef(null);
  const inputRef = useRef(null);
  useClickAway(ref, open, () => setOpen(false));
  useEffect(() => { if (open) { setQ(""); setHi(0); setTimeout(() => inputRef.current && inputRef.current.focus(), 0); } }, [open]);
  const sel = players.find((p) => p.id === value);
  const term = q.trim().toLowerCase();
  const list = players.filter((p) => !term || p.name.toLowerCase().includes(term) || (p.nickname || "").toLowerCase().includes(term)).slice(0, 100);
  const pick = (p) => { onChange(p.id); setOpen(false); };
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(list.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (list[hi]) pick(list[hi]); }
  };
  return (
    <div ref={ref} className="bam-ms" style={style}>
      <button type="button" className="bam-input bam-ms-trigger" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        {sel ? <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}><Avatar player={sel} size={22} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sel.name}</span></span> : <span className="bam-ms-muted" style={{ fontSize: 13.5 }}>{placeholder}</span>}
        <ChevronDown size={15} style={{ flex: "none", color: "var(--muted)" }} />
      </button>
      {open && (
        <div className="bam-ms-panel" role="listbox" style={{ maxHeight: 360 }}>
          <div style={{ position: "sticky", top: 0, background: "#fff", padding: 8, borderBottom: "1px solid var(--line)", zIndex: 1 }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 9, top: 10, color: "#9494AA" }} />
              <input ref={inputRef} className="bam-input" style={{ paddingLeft: 28 }} placeholder="Type a name to search" value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={onKey} />
            </div>
          </div>
          {list.length === 0 && <div className="bam-ms-empty">No players match.</div>}
          {list.map((p, i) => (
            <button type="button" key={p.id} role="option" aria-selected={p.id === value} className={"bam-ps-row" + (p.id === value ? " selected" : "") + (i === hi ? " hi" : "")} onMouseEnter={() => setHi(i)} onClick={() => pick(p)}>
              <Avatar player={p} size={24} />
              <span className="n">{p.name}{p.nickname ? <span className="bam-ms-muted"> ({p.nickname})</span> : null}</span>
            </button>
          ))}
          {players.length > 100 && !term && <div className="bam-ms-empty" style={{ fontSize: 12 }}>Showing the first 100. Type to narrow down.</div>}
        </div>
      )}
    </div>
  );
}

/* A clean, modern date picker (Monday first). Value is YYYY-MM-DD. */
function DOBPick({ value, onChange, style }) {
  const parse = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-") : ["", "", ""]);
  const [parts, setParts] = useState(() => { const [y, m, d] = parse(value); return { y, m, d }; });
  const thisYear = new Date().getFullYear();
  const upd = (patch) => {
    const n = { ...parts, ...patch };
    if (n.y && n.m && n.d) { const max = new Date(Number(n.y), Number(n.m), 0).getDate(); n.d = String(Math.min(Number(n.d), max)).padStart(2, "0"); }
    setParts(n);
    onChange(n.y && n.m && n.d ? `${n.y}-${n.m}-${n.d}` : "");
  };
  const cls = "bam-input";
  return (
    <div style={{ display: "flex", gap: 8, ...style }}>
      <select className={cls} style={{ flex: 1, minWidth: 0 }} value={parts.d} onChange={(e) => upd({ d: e.target.value })}>
        <option value="">Day</option>
        {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <select className={cls} style={{ flex: 1.3, minWidth: 0 }} value={parts.m} onChange={(e) => upd({ m: e.target.value })}>
        <option value="">Month</option>
        {MON3.map((x, i) => <option key={x} value={String(i + 1).padStart(2, "0")}>{x}</option>)}
      </select>
      <select className={cls} style={{ flex: 1.3, minWidth: 0 }} value={parts.y} onChange={(e) => upd({ y: e.target.value })}>
        <option value="">Year</option>
        {Array.from({ length: 70 }, (_, i) => String(thisYear - i)).map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  );
}

function DatePick({ value, onChange, style }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickAway(ref, open, () => setOpen(false));
  const base = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : todayStr();
  const [cursor, setCursor] = useState(() => new Date(base + "T00:00:00"));
  useEffect(() => { if (open) setCursor(new Date(base + "T00:00:00")); }, [open]);
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(`${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  const today = todayStr();
  const monthName = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const pick = (d) => { onChange(d); setOpen(false); };
  return (
    <div ref={ref} className="bam-ms" style={style}>
      <button type="button" className="bam-input bam-ms-trigger" onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}><CalendarDays size={15} style={{ color: "var(--muted)" }} />{value ? fmtDate(value) : "Choose a date"}</span>
        <ChevronDown size={15} style={{ flex: "none", color: "var(--muted)" }} />
      </button>
      {open && (
        <div className="bam-dp" role="dialog">
          <div className="bam-dp-head">
            <button type="button" className="bam-btn bam-btn-ghost" style={{ padding: 5 }} title="Previous month" onClick={() => setCursor(new Date(y, m - 1, 1))}><ChevronLeft size={15} /></button>
            <b>{monthName}</b>
            <button type="button" className="bam-btn bam-btn-ghost" style={{ padding: 5 }} title="Next month" onClick={() => setCursor(new Date(y, m + 1, 1))}><ChevronRight size={15} /></button>
          </div>
          <div className="bam-dp-grid">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="w">{d}</div>)}
            {cells.map((d, i) => d ? (
              <button type="button" key={d} className={"d" + (d === value ? " sel" : "") + (d === today ? " today" : "") + (i % 7 >= 5 ? " we" : "")} onClick={() => pick(d)}>{Number(d.slice(8))}</button>
            ) : <div key={"e" + i} />)}
          </div>
          <div className="bam-dp-foot">
            <button type="button" className="bam-btn bam-btn-ghost" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => pick(today)}>Today</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================ Notifications (administrator only) ============================ */
const NOTIFY_TABLES = ["locations", "packages", "refunds", "sales", "players", "profiles"];
function noticeFor(r, nameOf) {
  const who = r.user_id ? nameOf(r.user_id) : "Someone";
  const d = r.new_data || r.old_data || {};
  const t = r.table_name, a = r.action;
  if (t === "locations") return `${who} ${a === "insert" ? "added" : a === "delete" ? "deleted" : "edited"} the location ${d.name || ""}`;
  if (t === "packages") return `${who} ${a === "insert" ? "added" : a === "delete" ? "deleted" : "edited"} the package ${d.name || ""}`;
  if (t === "refunds" && a === "insert") return `${who} saved a ${d.kind === "enrollment" ? "package" : "merchandise"} refund of ${fmtMoney(d.amount)}`;
  if (t === "sales" && a === "delete") return `${who} voided a sale of ${fmtMoney((r.old_data || {}).total)}`;
  if (t === "players" && a === "update" && (r.changed || []).includes("archived_at")) return `${who} ${r.new_data && r.new_data.archived_at ? "archived" : "restored"} the player ${d.name || ""}`;
  if (t === "profiles" && a === "insert") return `${who} invited ${d.username || "a new user"}${d.email ? " (" + d.email + ")" : ""}`;
  return null;
}
function NotifBell({ user, myProfile, nameOf, collapsed, onGoto, onSeen }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickAway(ref, open, () => setOpen(false));
  const load = async () => {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const { data, error } = await supabase.from("activity_log").select("id, created_at, user_id, table_name, action, changed, old_data, new_data").in("table_name", NOTIFY_TABLES).gt("created_at", since).order("created_at", { ascending: false }).limit(200);
    if (error) return;
    setItems((data || []).filter((r) => r.user_id !== user.id).map((r) => ({ r, text: noticeFor(r, nameOf) })).filter((x) => x.text).slice(0, 40));
  };
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);
  useEffect(() => { if (open) load(); }, [open]);
  const seen = myProfile && myProfile.notif_seen_at ? new Date(myProfile.notif_seen_at).getTime() : 0;
  const unread = items.filter((x) => new Date(x.r.created_at).getTime() > seen).length;
  const markRead = async () => {
    const { error } = await supabase.from("profiles").update({ notif_seen_at: new Date().toISOString() }).eq("id", user.id);
    if (error) { alert("Could not mark as read: " + error.message + "\n\nIf this is the first time, run migration_admin_roles.sql in Supabase."); return; }
    await onSeen();
  };
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button className="bam-toggle" title="Notifications" onClick={() => setOpen((o) => !o)}>
        <span style={{ position: "relative", display: "inline-flex" }}>
          <Bell size={17} strokeWidth={1.6} />
          {unread > 0 && <span className="bam-bell-n">{unread > 9 ? "9+" : unread}</span>}
        </span>
        <span className="bam-label-txt">Notifications</span>
      </button>
      {open && (
        <div className="bam-bell-pop">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderBottom: "1px solid var(--line)" }}>
            <b style={{ fontSize: 14 }}>Notifications</b>
            <button className="bam-btn bam-btn-ghost" style={{ padding: "3px 9px", fontSize: 12 }} disabled={unread === 0} onClick={markRead}>Mark all as read</button>
          </div>
          <div style={{ maxHeight: 360, overflowY: "auto" }} className="bam-scroll">
            {items.length === 0 && <div style={{ padding: 18, color: "var(--muted)", fontSize: 13 }}>Nothing new in the last 14 days.</div>}
            {items.map(({ r, text }) => {
              const isNew = new Date(r.created_at).getTime() > seen;
              return (
                <div key={r.id} style={{ padding: "9px 14px", borderBottom: "1px solid #F0F1F7", background: isNew ? "#F2F6FC" : "#fff", fontSize: 13 }}>
                  <div style={{ fontWeight: isNew ? 600 : 400 }}>{text}</div>
                  <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>{fmtDateTime(r.created_at)}</div>
                </div>
              );
            })}
          </div>
          <div style={{ padding: "8px 14px", borderTop: "1px solid var(--line)" }}>
            <button className="bam-btn bam-btn-ghost" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => { setOpen(false); onGoto("activity"); }}>Open Activity Log</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================ Users (administrator only) ============================ */
function UsersTab({ profiles, onInvited }) {
  const [invite, setInvite] = useState(false);
  const sorted = [...profiles].sort((a, b) => (a.role === "admin" ? -1 : 0) - (b.role === "admin" ? -1 : 0) || (a.username || "").localeCompare(b.username || ""));
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Users</h2>
          <p style={{ color: "var(--muted)", margin: "4px 0 0" }}>Only people you invite here can sign in. Administrators can open the Activity Log and invite users.</p>
        </div>
        <button className="bam-btn bam-btn-primary" onClick={() => setInvite(true)}><UserPlus size={15} /> Invite user</button>
      </div>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Name</th><th>Email</th><th>Access</th><th>Added</th></tr></thead>
          <tbody>
            {sorted.map((p) => (
              <tr key={p.id}>
                <td style={{ fontWeight: 600 }}>{p.username}</td>
                <td style={{ color: "var(--muted)" }}>{p.email}</td>
                <td>{p.role === "admin" ? <span className="bam-badge" style={{ background: "#E9EFF9", color: "var(--blue)" }}>Administrator</span> : <span className="bam-badge" style={{ background: "#EEF0F6", color: "#666982" }}>Staff</span>}</td>
                <td style={{ color: "var(--muted)" }}>{p.created_at ? fmtDate(p.created_at.slice(0, 10)) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {invite && <InviteUserModal onClose={() => setInvite(false)} onDone={async () => { await onInvited(); }} />}
    </div>
  );
}
function InviteUserModal({ onClose, onDone }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const send = async () => {
    if (!name.trim()) { setMsg({ bad: true, t: "Enter the person's name." }); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setMsg({ bad: true, t: "Enter a valid email address." }); return; }
    setBusy(true); setMsg(null);
    try {
      const { data, error } = await supabase.functions.invoke("invite-user", { body: { email: email.trim(), username: name.trim(), redirectTo: window.location.origin } });
      let text = data && data.error ? data.error : error ? error.message : null;
      if (error && error.context && typeof error.context.json === "function") { try { const j = await error.context.json(); if (j && j.error) text = j.error; } catch (e) {} }
      if (text) {
        if (/not found|404|Failed to send|FunctionsFetchError|FunctionsRelayError/i.test(text)) text = "The invitation service is not set up yet. Follow the Supabase steps for the invite-user function, then try again.";
        setMsg({ bad: true, t: text });
      } else {
        setMsg({ bad: false, t: `Invitation sent to ${email.trim()}. They will get an email with a link to choose a password.` });
        setName(""); setEmail("");
        await onDone();
      }
    } catch (e) { setMsg({ bad: true, t: e.message || "Could not send the invitation." }); }
    setBusy(false);
  };
  return (
    <Modal title="Invite user" onClose={onClose}>
      <label className="bam-label">Name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Joel" />
      <label className="bam-label">Email</label>
      <input type="email" className="bam-input" style={{ marginBottom: 12 }} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
      <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 0 }}>They will receive an email. After clicking the link they choose their own password. New users get Staff access.</p>
      {msg && <div style={{ fontSize: 13, marginBottom: 12, padding: "9px 12px", borderRadius: 8, background: msg.bad ? "#FBEAE9" : "#E6F3EC", color: msg.bad ? "#7A0F1E" : "#1E6B45" }}>{msg.t}</div>}
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={send}>{busy ? "Sending…" : "Send invitation"}</button>
    </Modal>
  );
}

/* ============================ Parents: details ============================ */
const RELATIONSHIPS = ["Mother", "Father", "Guardian", "Other"];
function ParentDetailModal({ parent, kids, onClose, onEdit }) {
  return (
    <Modal title={parent.name} onClose={onClose}>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 14px", fontSize: 13.5, marginBottom: 16 }}>
        <span style={{ color: "var(--muted)" }}>Role</span><span>{parent.relationship || "Parent"}</span>
        <span style={{ color: "var(--muted)" }}>Phone</span><span>{parent.phone || ""}</span>
        <span style={{ color: "var(--muted)" }}>Email</span><span>{parent.email || ""}</span>
      </div>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Linked players</div>
      {kids.length === 0 && <div style={{ color: "#9494AA", fontSize: 13 }}>No players linked.</div>}
      {kids.map((k) => (
        <div key={k.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--line)" }}>
          <Avatar player={k} size={28} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{k.name}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>Born {fmtDOB(k.birth_date)}, age {age(k.birth_date)}</div>
          </div>
        </div>
      ))}
      <button className="bam-btn bam-btn-ghost" style={{ marginTop: 14 }} onClick={onEdit}><Pencil size={13} /> Edit</button>
    </Modal>
  );
}

/* ============================ Schedule ============================ */
const KINDS = {
  training: { label: "Training", color: "#154284", bg: "#E9EFF9" },
  camp: { label: "Camp", color: "#8A6D1F", bg: "#FFF6DC" },
  match_day: { label: "Match day", color: "#CF122D", bg: "#FBEAE9" },
  friendly: { label: "Friendly match", color: "#181733", bg: "#E8E8F0" },
  other: { label: "Other", color: "#666982", bg: "#F0F1F6" },
};
const fmtTime = (t) => { if (!t) return ""; const [h, m] = t.split(":"); const hh = Number(h); return `${((hh + 11) % 12) + 1}:${m} ${hh >= 12 ? "PM" : "AM"}`; };
const eventTime = (e) => (e.start_time ? fmtTime(e.start_time) + (e.end_time ? " to " + fmtTime(e.end_time) : "") : "All day");
const dowOf = (d) => (new Date(d + "T00:00:00").getDay() + 6) % 7; // Monday = 0
const weekStartOf = (d) => addDays(d, -dowOf(d));
const monthStartOf = (d) => d.slice(0, 8) + "01";
const daysInMonth = (d) => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0).getDate();
const eventsOn = (events, d) => events.filter((e) => e.start_date <= d && e.end_date >= d).sort((a, b) => (a.start_time || "") < (b.start_time || "") ? -1 : (a.start_time || "") > (b.start_time || "") ? 1 : a.title.localeCompare(b.title));
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const longDay = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" });

function rangeFor(view, anchor) {
  if (view === "day") return [anchor, anchor];
  if (view === "week") { const s = weekStartOf(anchor); return [s, addDays(s, 6)]; }
  if (view === "month") { const s = weekStartOf(monthStartOf(anchor)); return [s, addDays(s, 41)]; }
  const y = anchor.slice(0, 4); return [y + "-01-01", y + "-12-31"];
}
function titleFor(view, anchor) {
  if (view === "day") return longDay(anchor);
  if (view === "week") { const s = weekStartOf(anchor); return `${fmtDate(s).replace(/, \d{4}$/, "")} to ${fmtDate(addDays(s, 6))}`; }
  if (view === "month") return new Date(anchor + "T00:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return anchor.slice(0, 4);
}

function EventChip({ e, onClick, showTime = true, compact }) {
  const k = KINDS[e.kind] || KINDS.other;
  return (
    <button type="button" onClick={onClick} title={`${e.title}, ${eventTime(e)}${e.place ? ", " + e.place : ""}`}
      style={{ display: "block", width: "100%", textAlign: "left", border: 0, borderLeft: `3px solid ${k.color}`, background: k.bg, color: "var(--ink)", borderRadius: 6, padding: compact ? "1px 5px" : "2px 6px", marginBottom: 2, fontFamily: "inherit", fontSize: compact ? 9 : 9.5, lineHeight: 1.25, cursor: "pointer", overflow: "hidden" }}>
      {showTime && e.start_time && <span style={{ color: k.color, fontWeight: 600 }}>{fmtTime(e.start_time)} </span>}
      <span style={{ fontWeight: 500 }}>{e.title}</span>
      {e.place && !compact && <span style={{ color: "var(--muted)" }}> · {e.place}</span>}
    </button>
  );
}

function ScheduleView({ canEdit, compact, onOpenFull, locations = [], user, startView = "week" }) {
  const [view, setView] = useState(startView);
  const [anchor, setAnchor] = useState(todayStr());
  const [events, setEvents] = useState([]);
  const [err, setErr] = useState(null);
  const [modal, setModal] = useState(null);
  const [from, to] = rangeFor(view, anchor);
  const load = async () => {
    const { data, error } = await supabase.from("schedule_events").select("*").lte("start_date", to).gte("end_date", from).order("start_date").limit(3000);
    if (error) { setErr(error.message); return; }
    setErr(null); setEvents(data || []);
  };
  useEffect(() => { load(); }, [view, anchor]);
  const step = (n) => setAnchor((a) => view === "day" ? addDays(a, n) : view === "week" ? addDays(a, 7 * n) : view === "month" ? addMonths(monthStartOf(a), n) : `${Number(a.slice(0, 4)) + n}-01-01`);
  const today = todayStr();
  const open = (e) => { if (compact) onOpenFull && onOpenFull(); else if (canEdit) setModal({ event: e }); };
  const pad = compact ? 6 : 10;

  const DayView = () => {
    const list = eventsOn(events, anchor);
    return (
      <div>
        {list.length === 0 && <div style={{ padding: 22, color: "#9494AA", textAlign: "center" }}>Nothing scheduled for this day.{canEdit && !compact ? " Click Add event to plan something." : ""}</div>}
        {list.map((e) => {
          const k = KINDS[e.kind] || KINDS.other;
          const multi = e.end_date > e.start_date;
          return (
            <div key={e.id} onClick={() => open(e)} style={{ display: "flex", gap: 14, padding: "12px 16px", borderBottom: "1px solid var(--line)", cursor: "pointer", borderLeft: `4px solid ${k.color}` }}>
              <div style={{ width: 120, flex: "none", fontWeight: 600, color: k.color, fontSize: 13 }}>{multi ? "All day" : eventTime(e)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{e.title}</div>
                <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{k.label}{e.place ? ", " + e.place : ""}{multi ? `, ${fmtDate(e.start_date)} to ${fmtDate(e.end_date)}` : ""}</div>
                {e.notes && <div style={{ fontSize: 12.5, marginTop: 3 }}>{e.notes}</div>}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const WeekView = () => {
    const s = weekStartOf(anchor);
    return (
      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(118px, 1fr))", minWidth: 826 }}>
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(s, i); const list = eventsOn(events, d);
            return (
              <div key={d} style={{ borderLeft: i ? "1px solid var(--line)" : 0, minHeight: compact ? 96 : 220, padding: pad, background: d === today ? "#F5F8FD" : i >= 5 ? "#FAFAFC" : "#fff" }}>
                <button type="button" onClick={() => { setAnchor(d); setView("day"); }} style={{ border: 0, background: "none", padding: 0, marginBottom: 6, fontFamily: "inherit", cursor: "pointer", color: d === today ? "var(--red)" : "var(--ink)", fontWeight: 600, fontSize: 12.5 }}>
                  {WEEKDAYS[i]} {Number(d.slice(8))}
                </button>
                {list.map((e) => <EventChip key={e.id} e={e} compact={compact} onClick={() => open(e)} />)}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const MonthView = () => {
    const s = weekStartOf(monthStartOf(anchor));
    const rows = Math.ceil((dowOf(monthStartOf(anchor)) + daysInMonth(anchor)) / 7);
    const max = compact ? 2 : 3;
    return (
      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 700 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderBottom: "1px solid var(--line)" }}>
            {WEEKDAYS.map((w) => <div key={w} style={{ padding: "6px 8px", fontSize: 11.5, color: "var(--muted)" }}>{w}</div>)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
            {Array.from({ length: rows * 7 }, (_, i) => {
              const d = addDays(s, i); const inMonth = d.slice(0, 7) === anchor.slice(0, 7); const list = eventsOn(events, d);
              return (
                <div key={d} style={{ minHeight: compact ? 74 : 104, padding: 5, borderRight: i % 7 < 6 ? "1px solid var(--line)" : 0, borderBottom: "1px solid var(--line)", background: !inMonth ? "#FAFAFC" : d === today ? "#F5F8FD" : "#fff", opacity: inMonth ? 1 : 0.55 }}>
                  <button type="button" onClick={() => { setAnchor(d); setView("day"); }} style={{ border: 0, background: d === today ? "var(--red)" : "none", color: d === today ? "#fff" : "var(--ink)", borderRadius: 10, minWidth: 20, height: 20, padding: "0 5px", marginBottom: 3, fontFamily: "inherit", fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}>{Number(d.slice(8))}</button>
                  {list.slice(0, max).map((e) => <EventChip key={e.id} e={e} compact onClick={() => open(e)} />)}
                  {list.length > max && <button type="button" onClick={() => { setAnchor(d); setView("day"); }} style={{ border: 0, background: "none", padding: "0 2px", fontFamily: "inherit", fontSize: 11, color: "var(--blue)", cursor: "pointer" }}>+{list.length - max} more</button>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const YearView = () => {
    const y = anchor.slice(0, 4);
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 14, padding: 14 }}>
        {Array.from({ length: 12 }, (_, mi) => {
          const ms = `${y}-${String(mi + 1).padStart(2, "0")}-01`;
          const lead = dowOf(ms), n = daysInMonth(ms);
          const count = events.filter((e) => e.start_date <= `${ms.slice(0, 8)}${n}` && e.end_date >= ms).length;
          return (
            <div key={ms} style={{ border: "1px solid var(--line)", borderRadius: 10, padding: 10, background: "#fff" }}>
              <button type="button" onClick={() => { setAnchor(ms); setView("month"); }} style={{ border: 0, background: "none", padding: 0, marginBottom: 6, fontFamily: "inherit", fontWeight: 600, fontSize: 13, color: "var(--navy)", cursor: "pointer", display: "flex", justifyContent: "space-between", width: "100%" }}>
                <span>{new Date(ms + "T00:00:00").toLocaleDateString("en-US", { month: "long" })}</span>
                {count > 0 && <span style={{ fontWeight: 400, color: "var(--muted)", fontSize: 12 }}>{count} event{count > 1 ? "s" : ""}</span>}
              </button>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 1, fontSize: 10.5, textAlign: "center" }}>
                {["M", "T", "W", "T", "F", "S", "S"].map((w, i) => <div key={i} style={{ color: "var(--muted)" }}>{w}</div>)}
                {Array.from({ length: lead }, (_, i) => <div key={"e" + i} />)}
                {Array.from({ length: n }, (_, di) => {
                  const d = `${y}-${String(mi + 1).padStart(2, "0")}-${String(di + 1).padStart(2, "0")}`;
                  const list = eventsOn(events, d); const first = list[0]; const k = first ? (KINDS[first.kind] || KINDS.other) : null;
                  return (
                    <button type="button" key={d} title={list.map((e) => e.title).join(", ")} onClick={() => { setAnchor(d); setView("day"); }}
                      style={{ border: d === today ? "1.5px solid var(--red)" : 0, background: k ? k.bg : "transparent", color: k ? k.color : "var(--ink)", fontWeight: k ? 700 : 400, borderRadius: 5, height: 22, padding: 0, fontFamily: "inherit", fontSize: 11, cursor: "pointer" }}>{di + 1}</button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 0 }}>
          {[["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]].map(([id, label], i, a) => (
            <button key={id} className="bam-btn" onClick={() => setView(id)} style={{ borderRadius: i === 0 ? "8px 0 0 8px" : i === a.length - 1 ? "0 8px 8px 0" : 0, marginLeft: i ? -1 : 0, padding: compact ? "5px 12px" : undefined, background: view === id ? "var(--navy)" : "#fff", color: view === id ? "#fff" : "var(--navy)", border: "1px solid var(--line)" }}>{label}</button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button className="bam-btn bam-btn-ghost" style={{ padding: 6 }} title="Previous" onClick={() => step(-1)}><ChevronLeft size={15} /></button>
          <button className="bam-btn bam-btn-ghost" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setAnchor(todayStr())}>Today</button>
          <button className="bam-btn bam-btn-ghost" style={{ padding: 6 }} title="Next" onClick={() => step(1)}><ChevronRight size={15} /></button>
        </div>
        <div style={{ fontWeight: 600, fontSize: 15, minWidth: 150 }}>{titleFor(view, anchor)}</div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          {compact && <button className="bam-btn bam-btn-ghost" style={{ padding: "5px 12px", fontSize: 12 }} onClick={onOpenFull}>Open Schedule</button>}
          {!compact && canEdit && <button className="bam-btn bam-btn-primary" onClick={() => setModal({ date: anchor })}><Plus size={15} /> Add event</button>}
        </div>
      </div>
      {err && (
        <div className="bam-card" style={{ padding: 16, borderLeft: "3px solid var(--red)", marginBottom: 12 }}>
          The schedule could not be loaded. {/schedule_events|relation|schema cache/i.test(err) ? <span>Run <b>migration_schedule.sql</b> in Supabase (SQL Editor), then refresh this page.</span> : err}
        </div>
      )}
      <div className="bam-card" style={{ overflow: "hidden" }}>
        {view === "day" && DayView()}
        {view === "week" && WeekView()}
        {view === "month" && MonthView()}
        {view === "year" && YearView()}
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10, fontSize: 12, color: "var(--muted)" }}>
        {Object.entries(KINDS).map(([id, k]) => <span key={id} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: k.color }} />{k.label}</span>)}
      </div>
      {modal && <EventModal event={modal.event} defaultDate={modal.date} locations={locations} user={user} onClose={() => setModal(null)} onSaved={async () => { setModal(null); await load(); }} />}
    </div>
  );
}

function SchedulePage({ locations, user }) {
  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Schedule</h2>
        <p style={{ color: "var(--muted)", margin: "4px 0 0" }}>Trainings, camps, match days and other club activities.</p>
      </div>
      <ScheduleView canEdit locations={locations} user={user} startView="month" />
    </div>
  );
}

function EventModal({ event, defaultDate, locations, user, onClose, onSaved }) {
  const editing = !!(event && event.id);
  const [title, setTitle] = useState(editing ? event.title : "");
  const [kind, setKind] = useState(editing ? event.kind : "training");
  const [place, setPlace] = useState(editing ? (event.place || "") : "");
  const [startDate, setStartDate] = useState(editing ? event.start_date : (defaultDate || todayStr()));
  const [multi, setMulti] = useState(editing ? event.end_date > event.start_date : false);
  const [endDate, setEndDate] = useState(editing ? event.end_date : (defaultDate || todayStr()));
  const [allDay, setAllDay] = useState(editing ? !event.start_time : false);
  const [slots, setSlots] = useState(editing ? [{ start: (event.start_time || "").slice(0, 5), end: (event.end_time || "").slice(0, 5) }] : [{ start: "16:00", end: "17:30" }]);
  const [notes, setNotes] = useState(editing ? (event.notes || "") : "");
  const [repeat, setRepeat] = useState(false);
  const [repDays, setRepDays] = useState([]);
  const [until, setUntil] = useState(addDays(defaultDate || todayStr(), 56));
  const [scope, setScope] = useState("one");
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);
  const inSeries = editing && !!event.series_id;
  const eff = multi ? endDate : startDate;

  useEffect(() => { if (!editing && repeat && repDays.length === 0) setRepDays([dowOf(startDate)]); }, [repeat]);
  useEffect(() => { if (!multi) setEndDate(startDate); else if (endDate < startDate) setEndDate(startDate); }, [startDate, multi]);

  const occurrences = () => {
    if (!repeat) return [startDate];
    const out = []; let d = startDate;
    while (d <= until && out.length < 400) { if (repDays.includes(dowOf(d))) out.push(d); d = addDays(d, 1); }
    return out;
  };
  const count = editing ? 1 : occurrences().length * (allDay ? 1 : slots.length);
  const places = [...new Set([...(locations || []).map((l) => l.name)])];

  const validate = () => {
    if (!title.trim()) return "Enter the event name.";
    if (eff < startDate) return "The end date cannot be before the start date.";
    if (!allDay) for (const s of slots) {
      if (!s.start) return "Enter a start time for each session, or tick All day.";
      if (s.end && s.end < s.start) return "An end time cannot be before its start time.";
    }
    if (!editing && repeat) {
      if (repDays.length === 0) return "Choose at least one day of the week to repeat on.";
      if (until < startDate) return "Repeat until must be on or after the start date.";
      if (occurrences().length === 0) return "No dates match those days. Check the days and the until date.";
      if (occurrences().length >= 400) return "That is too many events at once. Choose an earlier until date.";
    }
    return null;
  };
  const save = async () => {
    const bad = validate(); if (bad) { alert(bad); return; }
    setBusy(true);
    const base = { title: title.trim(), kind, place: place.trim() || null, notes: notes.trim() || null };
    let error = null;
    if (editing) {
      const t = allDay ? { start_time: null, end_time: null } : { start_time: slots[0].start, end_time: slots[0].end || null };
      const stamp = { updated_by: user.id, updated_at: new Date().toISOString() };
      if (inSeries && scope === "series") ({ error } = await supabase.from("schedule_events").update({ ...base, ...t, ...stamp }).eq("series_id", event.series_id));
      else ({ error } = await supabase.from("schedule_events").update({ ...base, ...t, start_date: startDate, end_date: eff, ...stamp }).eq("id", event.id));
    } else {
      const rows = [];
      const slotList = allDay ? [{ start: null, end: null }] : slots;
      slotList.forEach((s) => {
        const sid = repeat ? uid() : null;
        occurrences().forEach((d) => rows.push({ ...base, series_id: sid, start_date: d, end_date: repeat ? d : eff, start_time: s.start, end_time: s.end || null, created_by: user.id }));
      });
      for (let i = 0; i < rows.length && !error; i += 200) ({ error } = await supabase.from("schedule_events").insert(rows.slice(i, i + 200)));
    }
    setBusy(false);
    if (error) { alert("Could not save: " + error.message + (/schedule_events|relation/i.test(error.message) ? "\n\nRun migration_schedule.sql in Supabase first." : "")); return; }
    await onSaved();
  };
  const del = async (all) => {
    setBusy(true);
    const q = supabase.from("schedule_events").delete();
    const { error } = all ? await q.eq("series_id", event.series_id) : await q.eq("id", event.id);
    setBusy(false);
    if (error) { alert("Could not delete: " + error.message); return; }
    await onSaved();
  };
  const toggleDay = (i) => setRepDays((r) => r.includes(i) ? r.filter((x) => x !== i) : [...r, i]);

  return (
    <Modal title={editing ? "Edit event" : "Add event"} onClose={onClose} wide>
      <label className="bam-label">Event name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Training at Arca, Cebu Camp, Unity League match" />
      <div style={{ display: "flex", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 180px" }}>
          <label className="bam-label">Type</label>
          <select className="bam-input" value={kind} onChange={(e) => { setKind(e.target.value); if (e.target.value === "camp") setMulti(true); }}>
            {Object.entries(KINDS).map(([id, k]) => <option key={id} value={id}>{k.label}</option>)}
          </select>
        </div>
        <div style={{ flex: "2 1 220px" }}>
          <label className="bam-label">Place (optional)</label>
          <input className="bam-input" list="bam-places" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="e.g. Arca, Cebu" />
          <datalist id="bam-places">{places.map((p) => <option key={p} value={p} />)}</datalist>
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 6, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 180px" }}><label className="bam-label">{multi ? "Starts" : "Date"}</label><DatePick value={startDate} onChange={setStartDate} /></div>
        {multi && <div style={{ flex: "1 1 180px" }}><label className="bam-label">Ends</label><DatePick value={endDate} onChange={(d) => setEndDate(d < startDate ? startDate : d)} /></div>}
      </div>
      {!(inSeries && scope === "series") && !repeat && (
        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, marginBottom: 12 }}><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> Several days (for example a camp)</label>
      )}
      <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, marginBottom: 8 }}><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day</label>
      {!allDay && (
        <div style={{ marginBottom: 12 }}>
          {slots.map((s, i) => (
            <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, color: "var(--muted)", width: 74 }}>{slots.length > 1 ? `Session ${i + 1}` : "Time"}</span>
              <input type="time" className="bam-input" style={{ width: 130 }} value={s.start} onChange={(e) => setSlots((l) => l.map((x, j) => j === i ? { ...x, start: e.target.value } : x))} />
              <span style={{ fontSize: 12.5 }}>to</span>
              <input type="time" className="bam-input" style={{ width: 130 }} value={s.end} onChange={(e) => setSlots((l) => l.map((x, j) => j === i ? { ...x, end: e.target.value } : x))} />
              {slots.length > 1 && <button type="button" title="Remove session" className="bam-btn bam-btn-danger" style={{ padding: 4 }} onClick={() => setSlots((l) => l.filter((_, j) => j !== i))}><X size={12} /></button>}
            </div>
          ))}
          {!editing && slots.length < 4 && <button type="button" className="bam-btn bam-btn-ghost" style={{ padding: "3px 10px", fontSize: 12 }} onClick={() => setSlots((l) => [...l, { start: "", end: "" }])}><Plus size={12} /> Add another session</button>}
        </div>
      )}
      {!editing && !multi && (
        <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, marginBottom: 12, background: "#F9F9FC" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13.5, fontWeight: 500 }}><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Repeat every week</label>
          {repeat && (
            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                {WEEKDAYS.map((w, i) => (
                  <button type="button" key={w} onClick={() => toggleDay(i)} className="bam-btn" style={{ padding: "4px 10px", fontSize: 12.5, background: repDays.includes(i) ? "var(--blue)" : "#fff", color: repDays.includes(i) ? "#fff" : "var(--blue)", border: "1px solid var(--blue)" }}>{w}</button>
                ))}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 13 }}>Repeat until</span>
                <div style={{ width: 180 }}><DatePick value={until} onChange={setUntil} /></div>
              </div>
            </div>
          )}
        </div>
      )}
      <label className="bam-label">Notes (optional)</label>
      <textarea className="bam-input" rows={2} style={{ marginBottom: 12, resize: "vertical" }} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {inSeries && (
        <div style={{ background: "#FFF6DC", borderRadius: 8, padding: "10px 12px", marginBottom: 12, fontSize: 13 }}>
          <b>This event repeats.</b> Apply your changes to:
          <label style={{ display: "flex", gap: 7, marginTop: 6 }}><input type="radio" checked={scope === "one"} onChange={() => setScope("one")} /> Only this event</label>
          <label style={{ display: "flex", gap: 7, marginTop: 4 }}><input type="radio" checked={scope === "series"} onChange={() => setScope("series")} /> All events in the series (name, type, place, time and notes, not dates)</label>
        </div>
      )}
      {!editing && count > 1 && <div style={{ fontSize: 13, color: "var(--blue)", background: "#E9EFF9", padding: "9px 12px", borderRadius: 8, marginBottom: 12 }}>This will add {count} events.</div>}
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={save}>{editing ? "Save changes" : count > 1 ? `Add ${count} events` : "Add event"}</button>
      {editing && !confirmDel && <button className="bam-btn bam-btn-danger" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} onClick={() => setConfirmDel(true)}><Trash2 size={13} /> Delete</button>}
      {editing && confirmDel && (
        <div style={{ marginTop: 10, padding: 12, border: "1px solid var(--red)", borderRadius: 8 }}>
          <div style={{ fontSize: 13.5, marginBottom: 8 }}>Delete this event?</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="bam-btn bam-btn-danger" disabled={busy} onClick={() => del(false)}>Delete this event</button>
            {inSeries && <button className="bam-btn bam-btn-danger" disabled={busy} onClick={() => del(true)}>Delete all events in the series</button>}
            <button className="bam-btn bam-btn-ghost" onClick={() => setConfirmDel(false)}>Cancel</button>
          </div>
        </div>
      )}
    </Modal>
  );
}


function MerchSelect({ options, value, onChange, placeholder, stockOf, showPrice, style }) {
  const [open, setOpen] = useState(false);
  const [openItem, setOpenItem] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    setOpenItem((options.find((m) => m.id === value) || {}).item || null);
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const ordered = sortMerch(options);
  const groups = [];
  ordered.forEach((m) => { const g = groups.find((x) => x.item === m.item); if (g) g.rows.push(m); else groups.push({ item: m.item, rows: [m] }); });
  const sel = options.find((m) => m.id === value);
  const stock = (m) => (stockOf ? stockOf(m) : m.stock);
  return (
    <div ref={ref} className="bam-ms" style={style}>
      <button type="button" className="bam-input bam-ms-trigger" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}>
        {sel
          ? <span className="bam-ms-selected"><span>{sel.item}, {displaySize(sel.size)}</span><span className="bam-ms-muted">{stock(sel)} in stock{showPrice ? " · " + fmtMoney(sel.price) : ""}</span></span>
          : <span className="bam-ms-muted">{placeholder}</span>}
        <ChevronDown size={15} style={{ flex: "none", color: "var(--muted)" }} />
      </button>
      {open && (
        <div className="bam-ms-panel" role="listbox">
          {groups.length === 0 && <div className="bam-ms-empty">No items available.</div>}
          {groups.map((g) => {
            const row = (m, single) => {
              const n = stock(m); const out = n <= 0;
              return (
                <button type="button" key={m.id} role="option" aria-selected={m.id === value} disabled={out}
                  className={"bam-ms-row" + (single ? " single" : "") + (m.id === value ? " selected" : "")}
                  onClick={() => { onChange(m.id); setOpen(false); }}>
                  <span className="size">{single ? m.item : displaySize(m.size)}</span>
                  <span className={"stock" + (out ? " out" : "")}>{out ? "Out of stock" : n + " in stock"}</span>
                  {showPrice && <span className="price">{fmtMoney(m.price)}</span>}
                </button>
              );
            };
            if (g.rows.length === 1) return <div key={g.item}>{row(g.rows[0], true)}</div>;
            const isOpen = openItem === g.item;
            return (
              <div key={g.item}>
                <button type="button" className={"bam-ms-group" + (isOpen ? " open" : "")} aria-expanded={isOpen} onClick={() => setOpenItem(isOpen ? null : g.item)}>
                  <ChevronDown size={15} className="chev" />
                  <span className="name">{g.item}</span>
                  <span className="count">{g.rows.length} sizes</span>
                </button>
                {isOpen && g.rows.map((m) => row(m, false))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
function downloadCSV(filename, rows) {
  const csv = rows.map((r) => r.map((cell) => {
    const s = String(cell ?? "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => `${d}-${MON3[Number(m) - 1]}-${y}`);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* --------------------------------- Styling -------------------------------- */
const APP_VERSION = VERSION_NOTES[0].version;
const APP_DATE = VERSION_NOTES[0].date;
const FONT_STACK = "'FC Barcelona','Segoe UI',system-ui,-apple-system,Arial,sans-serif";

const Style = () => (
  <style>{`
    @font-face { font-family:'FC Barcelona'; src:url('/fonts/FCBARCELONA-Light.otf') format('opentype'); font-weight:300; font-display:swap; }
    @font-face { font-family:'FC Barcelona'; src:url('/fonts/FCBARCELONA-Regular.otf') format('opentype'); font-weight:400; font-display:swap; }
    @font-face { font-family:'FC Barcelona'; src:url('/fonts/FCBARCELONA-Semibold.otf') format('opentype'); font-weight:500 600; font-display:swap; }
    @font-face { font-family:'FC Barcelona'; src:url('/fonts/FCBARCELONA-Bold.otf') format('opentype'); font-weight:700 800; font-display:swap; }
    * { box-sizing: border-box; }
    body { margin: 0; }
    .bam-root { --navy:#181733; --maroon:#CF122D; --blue:#154284; --red:#CF122D; --yellow:#FDC52C; --white:#FFFFFF; --black:#000000;
      --ink:#181733; --muted:#666982; --line:#E4E6F0; --bg:#F5F6FA; --used:#DADCE9; --side-w:232px; --rail-w:64px;
      font-family:${FONT_STACK}; font-size:13.5px; font-weight:400; color:var(--ink); background:var(--bg); min-height:100vh; }
    .bam-root button, .bam-root input, .bam-root select, .bam-root textarea { font-family:inherit; }
    .bam-root h2, .bam-root h3 { font-weight:500; }
    .bam-display { font-family:inherit; font-weight:500; letter-spacing:0; }
    .bam-scroll::-webkit-scrollbar { width:8px; height:8px; }
    .bam-scroll::-webkit-scrollbar-thumb { background:#D6D6E2; border-radius:8px; }
    .bam-btn { display:inline-flex; align-items:center; gap:6px; padding:7px 13px; border-radius:8px; font-weight:500; font-size:13px; cursor:pointer; border:1px solid transparent; transition:all .15s ease; }
    .bam-btn:active { transform:scale(.97); }
    .bam-btn:disabled { opacity:.5; cursor:not-allowed; }
    .bam-btn-primary { background:var(--red); color:var(--white); }
    .bam-btn-primary:hover { background:#A80F25; }
    .bam-btn-secondary { background:var(--blue); color:var(--white); }
    .bam-btn-secondary:hover { background:#103467; }
    .bam-btn-ghost { background:#fff; color:var(--navy); border-color:var(--line); }
    .bam-btn-ghost:hover { background:#EEF0F7; }
    .bam-btn-danger { background:#fff; color:var(--red); border-color:#F3C4CB; }
    .bam-btn-danger:hover { background:#FDEEF0; }
    .bam-card { background:var(--white); border:1px solid var(--line); border-radius:12px; }
    .bam-input { width:100%; border:1px solid #D8DBE8; border-radius:8px; padding:7px 10px; font-size:13.5px; background:#fff; color:var(--ink); }
    .bam-ms { position:relative; width:100%; min-width:0; }
    .bam-ms-trigger { display:flex; align-items:center; justify-content:space-between; gap:8px; text-align:left; cursor:pointer; font-family:inherit; }
    .bam-ms-selected { display:flex; flex-direction:column; min-width:0; line-height:1.25; }
    .bam-ms-muted { color:var(--muted); font-size:12px; }
    .bam-ms-trigger > .bam-ms-muted { font-size:13.5px; }
    .bam-ms-panel { position:absolute; left:0; right:0; top:calc(100% + 4px); z-index:60; background:#fff; border:1px solid var(--line); border-radius:10px; box-shadow:0 10px 28px rgba(24,23,51,.16); max-height:340px; overflow:auto; min-width:260px; }
    .bam-ms-group { display:flex; align-items:center; gap:8px; width:100%; background:#F5F6FA; padding:9px 12px; font-family:inherit; font-size:13.5px; font-weight:600; color:var(--navy); border:0; border-bottom:1px solid var(--line); cursor:pointer; text-align:left; }
    .bam-ms-group:hover { background:#EDEFF7; }
    .bam-ms-group .chev { flex:none; color:var(--muted); transform:rotate(-90deg); transition:transform .12s ease; }
    .bam-ms-group.open .chev { transform:rotate(0deg); }
    .bam-ms-group .name { flex:1; }
    .bam-ms-group .count { font-size:12px; font-weight:400; color:var(--muted); }
    .bam-ms-row.single { padding-left:35px; font-weight:600; background:#F5F6FA; border-bottom:1px solid var(--line); }
    .bam-ms-row.single:hover:not(:disabled) { background:#EDEFF7; }
    .bam-ms-row.single.selected { background:#E9EFF9; }
    .bam-ms-row { display:grid; grid-template-columns:minmax(80px,1fr) auto auto; column-gap:16px; align-items:center; width:100%; padding:8px 12px 8px 35px; background:#fff; border:0; border-bottom:1px solid #F0F1F7; font-family:inherit; font-size:13.5px; color:var(--ink); text-align:left; cursor:pointer; }
    .bam-ms-row:hover:not(:disabled) { background:#EEF3FB; }
    .bam-ms-row.selected { background:#E9EFF9; font-weight:600; }
    .bam-ms-row:disabled { cursor:not-allowed; color:#A3A7BD; }
    .bam-ms-row .stock { color:var(--muted); font-size:12.5px; text-align:right; min-width:84px; font-variant-numeric:tabular-nums; }
    .bam-ms-row .stock.out { color:var(--red); }
    .bam-ms-row .price { text-align:right; min-width:84px; font-variant-numeric:tabular-nums; }
    .bam-ms-row:disabled .price { color:#A3A7BD; }
    .bam-ms-empty { padding:14px; color:var(--muted); font-size:13px; }
    .bam-input:focus { outline:2px solid var(--blue); outline-offset:1px; border-color:var(--blue); }
    .bam-label { font-size:12px; font-weight:500; color:var(--muted); margin-bottom:4px; display:block; }
    .bam-badge { display:inline-flex; align-items:center; gap:4px; padding:2px 9px; border-radius:20px; font-size:11.5px; font-weight:500; }
    .bam-modal-overlay { position:fixed; inset:0; background:rgba(24,23,51,0.55); display:flex; align-items:center; justify-content:center; z-index:50; padding:16px; }
    .bam-table th { text-align:left; font-size:12.5px; color:var(--muted); font-weight:500; padding:9px 12px; border-bottom:1px solid var(--line); white-space:nowrap; }
    .bam-table td { padding:9px 12px; font-size:13.5px; border-bottom:1px solid var(--line); }
    .bam-table tr:hover td { background:#F9FAFD; }
    .bam-day { border:1px solid var(--line); border-radius:8px; min-height:74px; padding:6px; cursor:pointer; background:#fff; transition:all .12s ease; }
    .bam-day.weekend { background:#E9EBF3; }
    .bam-day:hover { border-color:var(--blue); box-shadow:0 0 0 2px #DCE6F5; }
    .bam-day.today { border-color:var(--red); border-width:2px; }
    .bam-lowstock { color:var(--red); font-weight:500; }
    .bam-root h2 { margin-top:0; }
    .bam-table.compact { table-layout:fixed; }
    .bam-table.compact th { padding:5px 10px; font-size:12px; }
    .bam-table.compact td { padding:4px 10px; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; }
    .bam-ps-row { display:flex; align-items:center; gap:10px; width:100%; padding:7px 12px; background:#fff; border:0; border-bottom:1px solid #F0F1F7; font-family:inherit; font-size:13.5px; cursor:pointer; text-align:left; color:var(--ink); }
    .bam-ps-row.hi, .bam-ps-row:hover { background:#EEF3FB; }
    .bam-ps-row.selected { background:#E9EFF9; font-weight:600; }
    .bam-ps-row .n { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .bam-dp { position:absolute; z-index:60; top:calc(100% + 4px); left:0; width:268px; background:#fff; border:1px solid var(--line); border-radius:12px; box-shadow:0 10px 28px rgba(24,23,51,.16); padding:10px; }
    .bam-dp-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; font-size:13.5px; }
    .bam-dp-grid { display:grid; grid-template-columns:repeat(7,1fr); gap:2px; }
    .bam-dp-grid .w { font-size:11px; color:var(--muted); text-align:center; padding:4px 0; }
    .bam-dp-grid .d { height:32px; border:0; background:transparent; border-radius:8px; font-family:inherit; font-size:13px; color:var(--ink); cursor:pointer; }
    .bam-dp-grid .d:hover { background:#EEF3FB; }
    .bam-dp-grid .d.we { color:var(--muted); }
    .bam-dp-grid .d.today { box-shadow:inset 0 0 0 1.5px var(--red); }
    .bam-dp-grid .d.sel { background:var(--blue); color:#fff; font-weight:600; }
    .bam-dp-foot { display:flex; justify-content:flex-end; margin-top:6px; }
    .bam-bell-n { position:absolute; top:-6px; right:-8px; min-width:16px; height:16px; padding:0 4px; border-radius:8px; background:var(--red); color:#fff; font-size:10px; font-weight:600; display:grid; place-items:center; }
    .bam-bell-pop { position:fixed; left:calc(var(--side-w) + 8px); bottom:96px; width:340px; background:#fff; color:var(--ink); border:1px solid var(--line); border-radius:12px; box-shadow:0 14px 36px rgba(24,23,51,.22); z-index:80; overflow:hidden; }
    .collapsed .bam-bell-pop { left:calc(var(--rail-w) + 8px); }

    /* Sidebar */
    .bam-side { width:var(--side-w); flex:none; background:linear-gradient(180deg,#181733 0%,#18285a 62%,#154284 100%); color:#fff; display:flex; flex-direction:column; padding:18px 12px 12px; position:sticky; top:0; height:100vh; transition:width .2s ease; overflow:hidden; }
    .bam-brand { padding:0 2px 16px; border-bottom:1px solid var(--red); margin-bottom:12px; display:flex; flex-direction:column; gap:18px; min-height:64px; }
    .bam-lockup { display:flex; align-items:center; gap:12px; width:100%; }
    .bam-lockup img.full { height:37px; display:block; flex:none; }
    .bam-lockup .city { font-weight:500; font-size:15px; letter-spacing:.1em; color:var(--yellow); }
    .bam-lockup img.crest { height:30px; display:none; }
    .bam-product { font-weight:700; font-size:11.5px; letter-spacing:.18em; color:#fff; padding-left:2px; white-space:nowrap; }
    .bam-nav { display:flex; flex-direction:column; gap:2px; flex:1; overflow-y:auto; scrollbar-width:none; }
    .bam-nav::-webkit-scrollbar { display:none; }
    .bam-nav-item { display:flex; align-items:center; gap:11px; padding:8px 10px; border-radius:8px; font-size:13.5px; color:#C7CDE8; cursor:pointer; position:relative; white-space:nowrap; }
    .bam-nav-item:hover { background:rgba(255,255,255,.07); color:#fff; }
    .bam-nav-item.active { background:rgba(255,255,255,.11); color:#fff; font-weight:500; }
    .bam-nav-item.active::before { content:""; position:absolute; left:-12px; top:8px; bottom:8px; width:3px; border-radius:0 3px 3px 0; background:var(--yellow); }
    .bam-side-foot { padding-top:8px; display:flex; flex-direction:column; gap:6px; }
    .bam-toggle { display:flex; align-items:center; gap:11px; padding:8px 10px; font-size:13px; border:0; background:transparent; color:#AEBBE0; border-radius:8px; white-space:nowrap; cursor:pointer; }
    .bam-toggle:hover { background:rgba(255,255,255,.07); color:#fff; }
    .bam-toggle svg { transition:transform .2s; }
    .bam-who { border-top:1px solid var(--red); margin-top:8px; padding:12px 10px 4px; display:flex; align-items:center; gap:10px; white-space:nowrap; margin-bottom:22px; }
    .bam-who .dot { width:28px; height:28px; border-radius:50%; background:rgba(255,255,255,.14); display:grid; place-items:center; font-weight:500; font-size:13px; flex:none; }
    .bam-who .txt { min-width:0; }
    .bam-who .txt b { display:block; font-weight:500; font-size:13px; color:#fff; overflow:hidden; text-overflow:ellipsis; }
    .bam-who .txt button { display:block; background:none; border:0; padding:0; color:#AEBBE0; font-size:11.5px; cursor:pointer; text-align:left; }
    .bam-who .txt button:hover { color:#fff; text-decoration:underline; }
    .bam-ver { font-size:10.5px; color:#8E9BC4; padding:2px 10px; white-space:nowrap; background:none; border:0; text-align:left; cursor:pointer; font-family:inherit; border-radius:6px; }
    .bam-ver:hover { color:#fff; text-decoration:underline; }
    .bam-root.collapsed .bam-side { width:var(--rail-w); }
    .bam-root.collapsed .bam-lockup img.full, .bam-root.collapsed .bam-lockup .city, .bam-root.collapsed .bam-product, .bam-root.collapsed .bam-label-txt, .bam-root.collapsed .bam-who .txt { display:none; }
    .bam-root.collapsed .bam-lockup { justify-content:center; }
    .bam-root.collapsed .bam-lockup img.crest { display:block; }
    .bam-root.collapsed .bam-brand { padding:0 0 20px; align-items:center; }
    .bam-root.collapsed .bam-nav-item { justify-content:center; padding:9px 0; }
    .bam-root.collapsed .bam-toggle { justify-content:center; padding:9px 0; }
    .bam-root.collapsed .bam-toggle svg { transform:rotate(180deg); }
    .bam-root.collapsed .bam-who { justify-content:center; padding:12px 0 4px; }
    .bam-root.collapsed .bam-ver { text-align:center; padding:2px 0 0; }
    @media (max-width:1000px) { .bam-toggle { display:none; } }
    @media (prefers-reduced-motion:reduce) { .bam-side, .bam-toggle svg { transition:none; } }

    /* Dashboard */
    .bam-kpis { margin-bottom:26px; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr)); background:#fff; border:1px solid var(--line); border-radius:12px; }
    .bam-kpi { padding:16px 20px; border-right:1px solid var(--line); min-width:0; }
    .bam-kpi:last-child { border-right:0; }
    .bam-kpi .k { color:var(--muted); font-size:13px; }
    .bam-kpi .v { font-weight:500; font-size:25px; line-height:1.15; margin-top:4px; font-variant-numeric:tabular-nums; }
    .bam-kpi .s { color:var(--muted); font-size:12.5px; margin-top:4px; }
    .bam-kpi .s b { color:var(--ink); font-weight:500; }
    .bam-h { font-weight:500; font-size:15px; margin:0 0 4px; }
    .bam-sub { color:var(--muted); font-size:12.5px; margin:0 0 12px; }
    .bam-sec { margin-bottom:26px; }
    .bam-chip { display:inline-block; font-size:11.5px; font-weight:500; padding:2px 10px; border-radius:20px; white-space:nowrap; }
    .bam-chip.y { background:var(--yellow); color:#3A2D00; } .bam-chip.r { background:#FBE0E4; color:#8D1A17; } .bam-chip.b { background:#E1E9F7; color:var(--blue); } .bam-chip.g { background:#E6E7EE; color:#454766; }
    .bam-stripes { display:flex; gap:3px; align-items:flex-end; }
    .bam-stripes i { display:block; width:5px; height:19px; border-radius:1.5px; background:var(--used); }
    .bam-stripes i.a { background:var(--blue); } .bam-stripes i.b { background:var(--red); }
    .bam-bar { display:inline-block; width:90px; height:8px; border-radius:4px; background:var(--used); vertical-align:middle; overflow:hidden; }
    .bam-bar i { display:block; height:100%; background:linear-gradient(90deg,var(--blue),var(--red)); }
    .bam-three { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr)); gap:14px; }
    .bam-fu { padding:14px 16px; min-width:0; }
    .bam-fu h4 { margin:0 0 2px; font-weight:500; font-size:13.5px; }
    .bam-fu .d { color:var(--muted); font-size:12px; margin-bottom:8px; }
    .bam-fu-row { display:flex; justify-content:space-between; gap:8px; padding:4px 0; border-top:1px solid var(--line); font-size:12.5px; }
    .bam-fu-row span:first-child { min-width:0; overflow:hidden; text-overflow:ellipsis; }
    .bam-wk { min-width:820px; padding:6px 34px 10px 18px; }
    .bam-wk-row { display:grid; grid-template-columns:170px repeat(7,1fr) 56px; align-items:end; gap:6px; padding:8px 0; border-top:1px solid var(--line); }
    .bam-wk-row.head { border-top:0; align-items:center; color:var(--muted); font-size:12px; padding-bottom:4px; }
    .bam-wk-name { display:flex; align-items:center; gap:8px; font-weight:500; align-self:center; }
    .bam-wk-name i { width:9px; height:9px; border-radius:50%; flex:none; }
    .bam-wk-cell { display:flex; flex-direction:column; align-items:center; gap:3px; text-align:center; }
    .bam-wk-n { font-size:12px; color:var(--muted); height:15px; font-variant-numeric:tabular-nums; }
    .bam-wk-track { width:16px; height:34px; display:flex; align-items:flex-end; background:#F0F1F7; border-radius:3px; overflow:hidden; }
    .bam-wk-track i { display:block; width:100%; }
    .bam-wk-row.sub { border-top:0; padding:3px 0; background:#F4F7FC; }
    .bam-wk-row.sub .bam-wk-name { font-weight:400; color:var(--muted); font-size:12.5px; padding-left:14px; }
    .bam-wk-row.sub .bam-wk-track { height:18px; width:12px; }
    .bam-wk-row.sub .bam-wk-n { height:13px; font-size:11px; }
    .bam-wk-row.sub .bam-wk-sum { font-weight:400; color:var(--muted); }
    .bam-wk-sum { text-align:right; font-weight:500; align-self:center; font-variant-numeric:tabular-nums; }
    .bam-key-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr)); gap:22px; }
    .bam-key-t { font-weight:500; font-size:13px; margin-bottom:6px; }
    .bam-key-i { display:flex; align-items:center; gap:10px; font-size:12.5px; color:var(--muted); padding:4px 0; }
    .bam-key-i > * { flex:none; }
    .bam-key-i .sw { width:11px; height:11px; border-radius:3px; }
    @media (max-width:700px) { .bam-kpi { border-right:0; border-bottom:1px solid var(--line); } .bam-kpi:last-child { border-bottom:0; } }
  `}</style>
);

const AVATAR_COLORS = ["#154284", "#CF122D", "#18285a", "#181733", "#666982", "#2F5FA8"];
function avatarColorFor(name) {
  const sum = (name || "").split("").reduce((s, ch) => s + ch.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}
function initialsFor(name) {
  return (name || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("");
}
function Avatar({ player, size = 32 }) {
  if (player?.photo_url) {
    return <img src={player.photo_url} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0, border: "1px solid var(--line)" }} />;
  }
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: avatarColorFor(player?.name), color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.38, fontWeight: 700, flexShrink: 0, fontFamily: "inherit" }}>
      {initialsFor(player?.name) || "?"}
    </div>
  );
}

function Modal({ title, onClose, children, wide, size }) {
  const width = size === "xl" ? "92vw" : size === "lg" ? "min(900px, 94vw)" : wide ? 680 : 460;
  const maxWidth = size === "xl" ? 1600 : undefined;
  return (
    <div className="bam-modal-overlay" onClick={onClose}>
      <div className="bam-card bam-scroll" style={{ width, maxWidth, maxHeight: "88vh", overflowY: "auto", padding: 20 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 className="bam-display" style={{ fontSize: 17, margin: 0 }}>{title}</h3>
          <button title="Close" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={onClose}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ==================================================================== */
/*  AUTH, real Supabase Auth (email/password), username stored in profiles */
/* ==================================================================== */
function AuthScreen() {
  const [mode, setMode] = useState("signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (/error_code=otp_expired|error=access_denied/.test(window.location.hash || "")) {
      setError("That reset link has expired or was already used. Click Forgot password? to get a new one.");
      setMode("signin");
      try { window.history.replaceState(null, "", window.location.pathname); } catch (e) {}
    }
  }, []);

  const sendReset = async () => {
    setError(""); setNotice("");
    if (!email.trim()) { setError("Enter your email address."); return; }
    setBusy(true);
    try {
      const { error: rErr } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
      if (rErr) throw rErr;
      setNotice("If that email has an account, a reset link is on its way. Check your inbox and spam folder, then click the link.");
    } catch (err) {
      setError(err.message || "Could not send the reset email.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (mode === "forgot") { await sendReset(); return; }
    setError(""); setNotice("");
    if (!email.trim() || !password) { setError("Enter an email and password."); return; }
    setBusy(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInErr) throw signInErr;
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };
  const onKeyDown = (e) => { if (e.key === "Enter") submit(); };

  return (
    <div className="bam-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
      <Style />
      <div className="bam-card" style={{ width: 340, padding: 26 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
          <img src="/logos/bam-crest.png" alt="" style={{ height: 34 }} />
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".16em", color: "var(--navy)" }}>BAM ADMIN TOOL</span>
        </div>
        {mode === "forgot" && (
          <div style={{ fontWeight: 500, fontSize: 15, marginBottom: 6 }}>Reset your password</div>
        )}
        {mode === "forgot" && <p style={{ color: "var(--muted)", fontSize: 12.5, marginTop: 0, marginBottom: 14 }}>Enter the email you sign in with. We will send you a link to choose a new password.</p>}
        {mode !== "forgot" && <div style={{ fontWeight: 500, fontSize: 15, marginBottom: 14 }}>Sign in</div>}
        <label className="bam-label">Email</label>
        <input type="email" className="bam-input" style={{ marginBottom: 12 }} value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={onKeyDown} autoFocus />
        {mode !== "forgot" && <>
        <label className="bam-label">Password</label>
        <input type="password" className="bam-input" style={{ marginBottom: 6 }} value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={onKeyDown} minLength={6} />
        </>}
        {mode === "signin" && (
          <div style={{ marginBottom: 14 }}>
            <button type="button" onClick={() => { setMode("forgot"); setError(""); setNotice(""); }} style={{ background: "none", border: 0, padding: 0, color: "var(--blue)", fontSize: 12.5, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Forgot password?</button>
          </div>
        )}
        {mode === "signin" && <p style={{ fontSize: 12, color: "var(--muted)", margin: "0 0 12px" }}>Access is by invitation only. Ask an administrator if you need an account.</p>}
        {error && <div style={{ color: "var(--red)", fontSize: 13, marginBottom: 12 }}>{error}</div>}
        {notice && <div style={{ color: "var(--blue)", fontSize: 13, marginBottom: 12 }}>{notice}</div>}
        <button type="button" className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={submit}>
          {busy ? "Please wait…" : mode === "forgot" ? "Send reset link" : "Sign in"}
        </button>
        {mode === "forgot" && (
          <div style={{ marginTop: 12, textAlign: "center" }}>
            <button type="button" onClick={() => { setMode("signin"); setError(""); setNotice(""); }} style={{ background: "none", border: 0, padding: 0, color: "var(--blue)", fontSize: 12.5, cursor: "pointer", fontFamily: "inherit", textDecoration: "underline" }}>Back to sign in</button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================================================================== */
function VersionNotesModal({ onClose }) {
  return (
    <Modal title="Version notes" onClose={onClose}>
      <div style={{ maxHeight: "60vh", overflowY: "auto", paddingRight: 4 }} className="bam-scroll">
        {VERSION_NOTES.map((v, i) => (
          <div key={v.version} style={{ paddingBottom: 14, marginBottom: 14, borderBottom: i < VERSION_NOTES.length - 1 ? "1px solid var(--line)" : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 500, fontSize: 15 }}>v{v.version}</span>
              {i === 0 && <span className="bam-chip b">Current</span>}
              <span style={{ color: "var(--muted)", fontSize: 12.5 }}>{v.date}</span>
            </div>
            <div style={{ fontWeight: 500, fontSize: 13.5, margin: "4px 0 6px" }}>{v.title}</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, color: "var(--ink)" }}>
              {v.changes.map((c, k) => <li key={k} style={{ marginBottom: 3 }}>{c}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function SetPasswordScreen({ title, intro, onDone, onCancel, asModal }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setError("");
    if (pw.length < 6) { setError("Use at least 6 characters."); return; }
    if (pw !== pw2) { setError("The two passwords do not match."); return; }
    setBusy(true);
    const { error: uErr } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (uErr) { setError(uErr.message); return; }
    onDone();
  };
  const body = (
    <>
      {intro && <p style={{ color: "var(--muted)", fontSize: 12.5, marginTop: 0, marginBottom: 14 }}>{intro}</p>}
      <label className="bam-label">New password</label>
      <input type="password" className="bam-input" style={{ marginBottom: 12 }} value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      <label className="bam-label">Type it again</label>
      <input type="password" className="bam-input" style={{ marginBottom: 14 }} value={pw2} onChange={(e) => setPw2(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
      {error && <div style={{ color: "var(--red)", fontSize: 13, marginBottom: 12 }}>{error}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        {onCancel && <button type="button" className="bam-btn bam-btn-ghost" onClick={onCancel}>Cancel</button>}
        <button type="button" className="bam-btn bam-btn-primary" style={{ flex: 1, justifyContent: "center" }} disabled={busy} onClick={save}>{busy ? "Please wait…" : "Save new password"}</button>
      </div>
    </>
  );
  if (asModal) return <Modal title={title} onClose={onCancel}>{body}</Modal>;
  return (
    <div className="bam-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
      <Style />
      <div className="bam-card" style={{ width: 340, padding: 26 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 18 }}>
          <img src="/logos/bam-crest.png" alt="" style={{ height: 34 }} />
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".16em", color: "var(--navy)" }}>BAM ADMIN TOOL</span>
        </div>
        <div style={{ fontWeight: 500, fontSize: 15, marginBottom: 6 }}>{title}</div>
        {body}
      </div>
    </div>
  );
}

export default function App() {
  const [recovery, setRecovery] = useState(() => { try { return /type=invite/.test(window.location.hash || ""); } catch (e) { return false; } });
  const [session, setSession] = useState(undefined);
  const [connError, setConnError] = useState(null);

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => setSession(data.session))
      .catch((err) => setConnError(err.message || "Could not connect to Supabase."));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => { if (event === "PASSWORD_RECOVERY") setRecovery(true); setSession(s); });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (connError) {
    return (
      <div className="bam-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", padding: 24 }}>
        <Style />
        <div className="bam-card" style={{ maxWidth: 480, padding: 24 }}>
          <h3 className="bam-display" style={{ color: "var(--red)", fontSize: 18, marginBottom: 10 }}>Can't reach Supabase</h3>
          <p style={{ fontSize: 14, color: "var(--muted)", marginBottom: 10 }}>{connError}</p>
          <p style={{ fontSize: 13, color: "var(--muted)" }}>
            Check your <code>.env</code> file (or Vercel Environment Variables): <code>VITE_SUPABASE_URL</code> should be just your project's base URL,
            e.g. <code>https://xxxxxxxxxxxx.supabase.co</code>, with nothing added after <code>.co</code>.
          </p>
        </div>
      </div>
    );
  }
  if (session === undefined) return <div className="bam-root" style={{ minHeight: "100vh" }}><Style /></div>;
  if (!session) return <AuthScreen />;
  if (recovery) return <SetPasswordScreen title="Choose your password" intro="Welcome to BAM Admin Tool. Choose a password to finish setting up your account." onDone={() => { try { window.history.replaceState(null, "", window.location.pathname); } catch (e) {} setRecovery(false); }} />;
  return <ClubApp user={session.user} />;
}

/* ==================================================================== */
function ClubApp({ user }) {
  const [tab, setTab] = useState("dashboard");
  const [pwModal, setPwModal] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [wantCollapsed, setWantCollapsed] = useState(() => { try { return localStorage.getItem("bam_side_collapsed") === "1"; } catch (e) { return false; } });
  const [narrow, setNarrow] = useState(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(max-width:1000px)").matches : false));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(max-width:1000px)");
    const on = (e) => setNarrow(e.matches);
    mq.addEventListener ? mq.addEventListener("change", on) : mq.addListener(on);
    return () => { mq.removeEventListener ? mq.removeEventListener("change", on) : mq.removeListener(on); };
  }, []);
  const toggleSide = () => setWantCollapsed((v) => { const nv = !v; try { localStorage.setItem("bam_side_collapsed", nv ? "1" : "0"); } catch (e) {} return nv; });
  const collapsed = narrow || wantCollapsed;
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [parents, setParents] = useState([]);
  const [players, setPlayers] = useState([]); // active players only
  const [allPlayers, setAllPlayers] = useState([]); // everyone, including archived (for names in history)
  const [packages, setPackages] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [merch, setMerch] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [locations, setLocations] = useState([]);
  const [myProfile, setMyProfile] = useState(null);

  const [playerModal, setPlayerModal] = useState(null);
  const [parentModal, setParentModal] = useState(null);
  const [enrollModal, setEnrollModal] = useState(null);
  const [extendModal, setExtendModal] = useState(null);
  const [refundModal, setRefundModal] = useState(null);
  const [dayModal, setDayModal] = useState(null);
  const [merchModal, setMerchModal] = useState(null);
  const [stockModal, setStockModal] = useState(null);
  const [removeStockModal, setRemoveStockModal] = useState(null);
  const [packageModal, setPackageModal] = useState(null);
  const [locationModal, setLocationModal] = useState(null);
  const [search, setSearch] = useState("");
  const [invStart, setInvStart] = useState("stock");
  const [invNonce, setInvNonce] = useState(0);
  const isAdmin = !!(myProfile && myProfile.role === "admin");

  const profileName = (id) => profiles.find((p) => p.id === id)?.username || "Unknown";
  const parentById = (id) => parents.find((p) => p.id === id);
  const playerById = (id) => allPlayers.find((p) => p.id === id);

  const fetchCore = async () => {
    try {
      const [pa, pl, pk, en, me, pr, myPr, loc] = await Promise.all([
        supabase.from("parents").select("*").order("name"),
        supabase.from("players").select("*").order("name"),
        supabase.from("packages").select("*").order("sort_order"),
        supabase.from("enrollments").select("*"),
        supabase.from("merchandise").select("*").order("item"),
        supabase.from("profiles").select("*"),
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("locations").select("*").order("sort_order"),
      ]);
      for (const r of [pa, pl, pk, en, me, pr, loc]) if (r.error) throw r.error;
      setParents(pa.data); setAllPlayers(pl.data); setPlayers(pl.data.filter((x) => !x.archived_at)); setPackages(pk.data); setEnrollments(en.data); setMerch(sortMerch(me.data || [])); setProfiles(pr.data);
      setLocations(loc.data);
      setMyProfile(myPr.data || null);
      setError(null);
    } catch (e) {
      setError(e.message || "Failed to load data.");
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => { fetchCore(); }, []);

  /* ---- parents / players ---- */
  const upsertParent = async (parent) => {
    let res;
    if (parent.id) res = await supabase.from("parents").update({ name: parent.name, relationship: parent.relationship, phone: parent.phone, email: parent.email || null, updated_by: user.id, updated_at: new Date().toISOString() }).eq("id", parent.id);
    else res = await supabase.from("parents").insert({ name: parent.name, relationship: parent.relationship, phone: parent.phone, email: parent.email || null, created_by: user.id });
    if (res.error) alert("Could not save: " + res.error.message + (/relationship/.test(res.error.message) ? "\n\nRun migration_parent_roles.sql in Supabase first." : ""));
    await fetchCore();
  };
  const deleteParent = async (id) => {
    if (allPlayers.some((p) => p.parent_id === id || p.parent2_id === id)) { alert("This parent still has players linked. Reassign or remove those players first."); return; }
    await supabase.from("parents").delete().eq("id", id);
    await fetchCore();
  };
  const upsertPlayer = async (player) => {
    const row = { name: player.name, nickname: player.nickname, birth_date: player.birthDate, parent_id: player.parentId, parent2_id: player.parent2Id || null };
    let res;
    if (player.id) res = await supabase.from("players").update({ ...row, updated_by: user.id, updated_at: new Date().toISOString() }).eq("id", player.id);
    else res = await supabase.from("players").insert({ ...row, created_by: user.id });
    if (res.error) alert("Could not save: " + res.error.message + (/parent2_id/.test(res.error.message) ? "\n\nRun migration_parent_roles.sql in Supabase first." : ""));
    await fetchCore();
  };
  const archivePlayer = async (id) => {
    const { error } = await supabase.from("players").update({ archived_at: new Date().toISOString(), archived_by: user.id }).eq("id", id);
    if (error) { alert("Could not archive: " + error.message + "\n\nIf this is the first time, run migration_archive_players.sql in Supabase."); return; }
    await fetchCore();
  };
  const restorePlayer = async (id) => {
    const { error } = await supabase.from("players").update({ archived_at: null, archived_by: null }).eq("id", id);
    if (error) { alert("Could not restore: " + error.message); return; }
    await fetchCore();
  };
  const uploadPlayerPhoto = async (playerId, file) => {
    try {
      const blob = await squareCropResize(file, 400);
      const path = `${playerId}.jpg`;
      const { error: upErr } = await supabase.storage.from("player-photos").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (upErr) { alert(upErr.message); return; }
      const { data } = supabase.storage.from("player-photos").getPublicUrl(path);
      const photoUrl = data.publicUrl + "?t=" + Date.now();
      await supabase.from("players").update({ photo_url: photoUrl }).eq("id", playerId);
      await fetchCore();
    } catch (e) {
      alert(e.message || "Could not upload photo.");
    }
  };

  const uploadMerchPhoto = async (itemName, file) => {
    try {
      const blob = await resizeMax(file, 600);
      const path = `${uid()}.jpg`;
      const { error: upErr } = await supabase.storage.from("merch-photos").upload(path, blob, { upsert: true, contentType: "image/jpeg" });
      if (upErr) { alert(upErr.message); return; }
      const { data } = supabase.storage.from("merch-photos").getPublicUrl(path);
      const { error } = await supabase.from("merchandise").update({ photo_url: data.publicUrl }).eq("item", itemName);
      if (error) { alert(error.message); return; }
      await fetchCore();
    } catch (e) { alert(e.message || "Could not upload photo."); }
  };
  const removeMerchPhoto = async (itemName) => {
    if (!confirm(`Remove the photo of ${itemName}?`)) return;
    await supabase.from("merchandise").update({ photo_url: null }).eq("item", itemName);
    await fetchCore();
  };

  /* ---- packages ---- */
  const upsertPackage = async (pkg) => {
    const isCamp = pkg.category === "camp";
    const isSeason = pkg.category === "season";
    const row = {
      id: pkg.id, name: pkg.name, description: pkg.description, amount: pkg.amount,
      credits: (isCamp || isSeason) ? null : pkg.credits, expiry_days: pkg.expiryDays, terms: (isCamp || isSeason) ? 1 : pkg.terms,
      sort_order: pkg.sortOrder, category: pkg.category || "standard",
      camp_start_date: (isCamp || isSeason) ? pkg.campStartDate : null, camp_end_date: (isCamp || isSeason) ? pkg.campEndDate : null,
      annual_amount: isSeason ? pkg.annualAmount : null, semi_annual_amount: isSeason ? pkg.semiAnnualAmount : null, quarterly_amount: isSeason ? pkg.quarterlyAmount : null,
    };
    const exists = packages.some((p) => p.id === pkg.id);
    if (exists) await supabase.from("packages").update(row).eq("id", pkg.id);
    else await supabase.from("packages").insert({ ...row, id: row.id || uid() });
    await fetchCore();
  };
  const deletePackage = async (id) => {
    if (enrollments.some((e) => e.package_id === id)) { alert("Players have enrollments under this package, so it can't be deleted. You can still edit its details."); return; }
    await supabase.from("packages").delete().eq("id", id);
    await fetchCore();
  };

  /* ---- locations ---- */
  const upsertLocation = async (loc) => {
    const row = { name: loc.name, enabled: loc.enabled, sort_order: loc.sortOrder, sessions_per_day: Number(loc.sessionsPerDay) || 1 };
    if (loc.id) await supabase.from("locations").update(row).eq("id", loc.id);
    else await supabase.from("locations").insert(row);
    await fetchCore();
  };
  const deleteLocation = async (id) => {
    const { data } = await supabase.from("attendance").select("id").eq("location_id", id).limit(1);
    if (data && data.length) { alert("This location has attendance records and can't be deleted. You can disable it instead so it stops appearing in new attendance."); return; }
    await supabase.from("locations").delete().eq("id", id);
    await fetchCore();
  };

  /* ---- enrollments / payments ---- */
  const enrollPlayer = async (playerId, packageId, startDate, kit, options = {}) => {
    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) return;
    const isCamp = pkg.category === "camp";
    const isSeason = pkg.category === "season";
    const { plan, prorateAdjustment = 0, discount = 0 } = options;

    let finalStart, finalExpiry, terms, amount, credits;
    if (isCamp) {
      finalStart = pkg.camp_start_date; finalExpiry = pkg.camp_end_date;
      terms = pkg.terms; amount = pkg.amount; credits = pkg.credits;
    } else if (isSeason) {
      const planDef = SEASON_PLANS.find((p) => p.key === plan) || SEASON_PLANS[0];
      finalStart = startDate; finalExpiry = addDays(startDate, 365);
      terms = planDef.terms;
      const perTerm = Number(pkg[planDef.amountField]) || 0;
      amount = perTerm * planDef.terms;
      credits = null;
    } else {
      finalStart = startDate; finalExpiry = addDays(startDate, pkg.expiry_days);
      terms = pkg.terms; amount = pkg.amount; credits = pkg.credits;
    }

    const { data: enrData, error: enrErr } = await supabase.from("enrollments").insert({
      player_id: playerId, package_id: pkg.id, package_name: pkg.name, start_date: finalStart,
      expiry_date: finalExpiry, credits, credits_remaining: credits,
      terms, terms_paid: 1, amount,
      discount: Number(discount) || 0, prorate_adjustment: isSeason ? (Number(prorateAdjustment) || 0) : 0,
      plan: isSeason ? plan : null,
      kit_jersey_sku_id: kit?.jerseySkuId || null, kit_shorts_sku_id: kit?.shortsSkuId || null,
      created_by: user.id,
    }).select().single();
    if (enrErr) { alert(enrErr.message); return; }
    if (isCamp && kit?.jerseySkuId && kit?.shortsSkuId) {
      const j = merch.find((m) => m.id === kit.jerseySkuId);
      const s = merch.find((m) => m.id === kit.shortsSkuId);
      if (j) await supabase.from("merchandise").update({ stock: j.stock - 1 }).eq("id", j.id);
      if (s) await supabase.from("merchandise").update({ stock: s.stock - 1 }).eq("id", s.id);
    }
    const baseTermAmount = terms > 1 ? amount / terms : amount;
    const totalReduction = (Number(discount) || 0) + (isSeason ? (Number(prorateAdjustment) || 0) : 0);
    const firstPaymentAmount = Math.max(0, baseTermAmount - totalReduction);
    await supabase.from("payment_log").insert({
      player_id: playerId, enrollment_id: enrData.id, package_name: pkg.name, amount: firstPaymentAmount, discount: totalReduction,
      term_label: terms > 1 ? `Term 1 of ${terms}` : "Full payment", created_by: user.id,
    });
    await fetchCore();
  };
  const payNextTerm = async (enr) => {
    if (enr.terms_paid >= enr.terms) return;
    const newTermsPaid = enr.terms_paid + 1;
    await supabase.from("enrollments").update({ terms_paid: newTermsPaid }).eq("id", enr.id);
    await supabase.from("payment_log").insert({
      player_id: enr.player_id, enrollment_id: enr.id, package_name: enr.package_name, amount: enr.amount / enr.terms,
      term_label: `Term ${newTermsPaid} of ${enr.terms}`, created_by: user.id,
    });
    await fetchCore();
  };

  // Extend an enrollment's expiry date. Does NOT touch start_date / terms, so payment due dates stay as they were.
  const extendEnrollment = async (enr, f) => {
    let credits = enr.credits, remaining = enr.credits_remaining;
    const free = Number(f.freeSessions) || 0;
    if (f.type === "flexible" && free > 0 && credits !== null) { credits += free; remaining += free; }
    // Retroactive credits: attach past "No package" attendance to this enrollment, oldest first, while credits last
    let applied = 0;
    const ids = [...(f.retroRecords || [])].sort((a, b) => a.date.localeCompare(b.date));
    const creditedDays = new Set();
    for (const r of ids) {
      const dayKey = r.date + ":" + (r.session_type === "match" ? "match" : "training");
      const shares = creditedDays.has(dayKey);
      if (!shares && credits !== null && remaining <= 0) break;
      const { error: aErr } = await supabase.from("attendance").update({ enrollment_id: enr.id, shared_credit: shares }).eq("id", r.id);
      if (aErr) { alert(aErr.message); break; }
      if (!shares && credits !== null) remaining -= 1;
      creditedDays.add(dayKey);
      applied += 1;
    }
    const { error: eErr } = await supabase.from("enrollments").update({ expiry_date: f.newExpiry, credits, credits_remaining: remaining }).eq("id", enr.id);
    if (eErr) { alert(eErr.message); return; }
    const amount = f.paymentRequired ? Math.max(0, Number(f.amount) || 0) : 0;
    const discount = f.paymentRequired ? Math.max(0, Number(f.discount) || 0) : 0;
    await supabase.from("enrollment_extensions").insert({
      enrollment_id: enr.id, player_id: enr.player_id, extension_type: f.type,
      old_expiry_date: enr.expiry_date, new_expiry_date: f.newExpiry, free_sessions: f.type === "flexible" ? free : 0,
      payment_required: !!f.paymentRequired, amount, discount, retro_applied: applied, note: f.note, created_by: user.id,
    });
    if (f.paymentRequired && amount - discount > 0) {
      await supabase.from("payment_log").insert({
        player_id: enr.player_id, enrollment_id: enr.id, package_name: enr.package_name,
        amount: Math.max(0, amount - discount), discount, term_label: "Extension", created_by: user.id,
      });
    }
    await fetchCore();
    return applied;
  };

  /* ---- merchandise / inventory ---- */
  const upsertMerch = async (sku) => {
    await supabase.from("merchandise").update({ item: sku.item, size: sku.size, price: sku.price, stock: sku.stock }).eq("id", sku.id);
    await fetchCore();
  };
  const addProductBulk = async (item, price, sizes, initialStock) => {
    const same = merch.find((m) => m.item === item);
    const order = same && same.item_order != null ? same.item_order : Math.max(0, ...merch.map((m) => m.item_order || 0)) + 1;
    let res = await supabase.from("merchandise").insert(sizes.map((size) => ({ item, size, price, stock: initialStock, item_order: order })));
    if (res.error && /item_order/.test(res.error.message)) res = await supabase.from("merchandise").insert(sizes.map((size) => ({ item, size, price, stock: initialStock })));
    if (res.error) alert("Could not add product: " + res.error.message);
    await fetchCore();
  };
  const itemNames = () => { const out = []; merch.forEach((m) => { if (!out.includes(m.item)) out.push(m.item); }); return out; };
  const moveItem = async (itemName, dir) => {
    const names = itemNames(); const i = names.indexOf(itemName); const j = i + dir;
    if (i < 0 || j < 0 || j >= names.length) return;
    [names[i], names[j]] = [names[j], names[i]];
    for (let k = 0; k < names.length; k++) {
      const cur = merch.find((m) => m.item === names[k]);
      if (cur && cur.item_order === k + 1) continue;
      const { error } = await supabase.from("merchandise").update({ item_order: k + 1 }).eq("item", names[k]);
      if (error) { alert("Could not change the order: " + error.message + "\n\nIf this is the first time, run migration_item_order.sql in Supabase."); break; }
    }
    await fetchCore();
  };
  const renameItem = async (oldName) => {
    const nn = (prompt("New name for this item (all sizes will be renamed):", oldName) || "").trim();
    if (!nn || nn === oldName) return;
    if (merch.some((m) => m.item === nn)) { alert("There is already an item called " + nn + "."); return; }
    const { error } = await supabase.from("merchandise").update({ item: nn }).eq("item", oldName);
    if (error) { alert("Could not rename: " + error.message); return; }
    await fetchCore();
  };
  const deleteMerch = async (id) => { await supabase.from("merchandise").delete().eq("id", id); await fetchCore(); };
  const addStock = async (sku, qty, note) => {
    await supabase.from("merchandise").update({ stock: sku.stock + qty }).eq("id", sku.id);
    await supabase.from("stock_log").insert({ sku_id: sku.id, item: sku.item, size: sku.size, qty, reason: "restock", note, created_by: user.id });
    await fetchCore();
  };
  const removeStock = async (sku, qty, reason, note) => {
    const capped = Math.min(qty, sku.stock); // never go below 0
    await supabase.from("merchandise").update({ stock: sku.stock - capped }).eq("id", sku.id);
    await supabase.from("stock_log").insert({ sku_id: sku.id, item: sku.item, size: sku.size, qty: -capped, reason, note, created_by: user.id });
    await fetchCore();
  };

  /* ---- attendance (scoped per-day; enrollments updated directly) ---- */
  const toggleAttendance = async (playerId, date, sessionType, noCredit, existingRecord) => {
    if (existingRecord) {
      if (existingRecord.enrollment_id) {
        const enr = enrollments.find((e) => e.id === existingRecord.enrollment_id);
        if (enr && enr.credits !== null) await supabase.from("enrollments").update({ credits_remaining: enr.credits_remaining + 1 }).eq("id", enr.id);
      }
      await supabase.from("attendance").delete().eq("id", existingRecord.id);
    } else {
      let enrollmentId = null;
      if (!noCredit) {
        const enr = activeEnrollmentFor(enrollments, playerId, date);
        if (enr) {
          enrollmentId = enr.id;
          if (enr.credits !== null) await supabase.from("enrollments").update({ credits_remaining: enr.credits_remaining - 1 }).eq("id", enr.id);
        }
      }
      await supabase.from("attendance").insert({ player_id: playerId, date, session_type: sessionType, enrollment_id: enrollmentId, no_credit: !!noCredit, created_by: user.id });
    }
    await fetchCore(); // refresh enrollments' credit counts
  };

  /* ---- sales ---- */
  const recordSale = async (sale) => {
    const { error: saleErr } = await supabase.from("sales").insert({
      date: sale.date, player_id: sale.playerId, lines: sale.lines, discount: sale.discount, subtotal: sale.subtotal, total: sale.total, created_by: user.id,
    });
    if (saleErr) { alert(saleErr.message); return; }
    for (const line of sale.lines) {
      const ids = line.kind === "kit" ? [line.jerseySkuId, line.shortSkuId] : [line.skuId];
      for (const skuId of ids) {
        const m = merch.find((x) => x.id === skuId);
        if (m) await supabase.from("merchandise").update({ stock: m.stock - line.qty }).eq("id", skuId);
      }
    }
    await fetchCore();
  };
  const voidSale = async (sale) => {
    for (const line of sale.lines) {
      const ids = line.kind === "kit" ? [line.jerseySkuId, line.shortSkuId] : [line.skuId];
      for (const skuId of ids) {
        const m = merch.find((x) => x.id === skuId);
        if (m) await supabase.from("merchandise").update({ stock: m.stock + line.qty }).eq("id", skuId);
      }
    }
    await supabase.from("sales").delete().eq("id", sale.id);
    await fetchCore();
  };

  if (!loaded) {
    return <div className="bam-root" style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}><Style /><div style={{ color: "#6B6B78" }}>Loading BAM Admin Tool…</div></div>;
  }

  const NAV = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "players", label: "Players", icon: Users },
    { id: "parents", label: "Parents", icon: UserCircle2 },
    { id: "attendance", label: "Attendance", icon: CalendarDays },
    { id: "schedule", label: "Schedule", icon: CalendarClock },
    { id: "packages", label: "Packages", icon: PackageSearch },
    { id: "locations", label: "Locations", icon: MapPin },
    { id: "merch", label: "Merchandise", icon: ShoppingBag },
    { id: "inventory", label: "Inventory", icon: Boxes },
    { id: "sales", label: "Daily Sales", icon: Receipt },
    { id: "matchdays", label: "Match Days", icon: Trophy },
    { id: "revenue", label: "Enrollment", icon: Wallet },
    ...(isAdmin ? [{ id: "activity", label: "Activity Log", icon: History }, { id: "users", label: "Users", icon: UserPlus }] : []),
    { id: "help", label: "Help / Manual", icon: HelpCircle },
  ];

  return (
    <div className={"bam-root" + (collapsed ? " collapsed" : "")} style={{ display: "flex", minHeight: "100vh" }}>
      <Style />
      <aside className="bam-side">
        <div className="bam-brand">
          <div className="bam-lockup">
            <img className="full" src="/logos/bam-logo-horizontal-white.png" alt="Barça Academy" />
            <span className="city">MANILA</span>
            <img className="crest" src="/logos/bam-crest.png" alt="Barça Academy Manila" />
          </div>
          <div className="bam-product">BAM ADMIN TOOL</div>
        </div>
        <nav className="bam-nav">
          {NAV.map((n) => (
            <div key={n.id} title={n.label} className={"bam-nav-item" + (tab === n.id ? " active" : "")} onClick={() => setTab(n.id)}>
              <n.icon size={17} strokeWidth={1.6} /> <span className="bam-label-txt">{n.label}</span>
            </div>
          ))}
        </nav>
        <div className="bam-side-foot">
          <button className="bam-toggle" onClick={toggleSide} title={collapsed ? "Expand menu" : "Collapse menu"}>
            <ChevronLeft size={17} strokeWidth={1.6} /> <span className="bam-label-txt">Collapse menu</span>
          </button>
          {isAdmin && <NotifBell user={user} myProfile={myProfile} nameOf={profileName} collapsed={collapsed} onGoto={setTab} onSeen={fetchCore} />}
          <div className="bam-who">
            <div className="dot">{(myProfile?.username || user.email || "?").slice(0, 1).toUpperCase()}</div>
            <div className="txt">
              <b>{myProfile?.username || user.email}</b>
              <button onClick={() => setPwModal(true)}>Change password</button>
              <button onClick={() => supabase.auth.signOut()}>Sign out</button>
            </div>
          </div>
          <button className="bam-ver" title="See what changed in each version" onClick={() => setNotesOpen(true)}>{collapsed ? "v" + APP_VERSION.split(".").slice(0, 2).join(".") : "BAM ADMIN Tool v" + APP_VERSION + ", " + APP_DATE}</button>
        </div>
      </aside>

      <div className="bam-scroll" style={{ flex: 1, minWidth: 0, padding: "26px 30px", overflowY: "auto", background: "var(--bg)" }}>
        {error && <div className="bam-badge" style={{ background: "#FDEEF0", color: "var(--red)", marginBottom: 12 }}><AlertTriangle size={12} /> {error}</div>}

        {tab === "dashboard" && <Dashboard players={players} allPlayers={allPlayers} parents={parents} enrollments={enrollments.filter((e) => players.some((p) => p.id === e.player_id))} merch={merch} packages={packages} locations={locations} user={user} onGoto={setTab} />}
        {tab === "players" && (
          <PlayersTab players={players} archivedPlayers={allPlayers.filter((p) => p.archived_at)} profileName={profileName} enrollments={enrollments} packages={packages} parentById={parentById}
            search={search} setSearch={setSearch}
            onAdd={() => setPlayerModal({})} onEdit={(p) => setPlayerModal(p)}
            onArchive={(p) => { if (confirm(`Archive ${p.name}?\n\nThey will be hidden from every list, but their history stays safe. You can restore them anytime from the Archived tab on the Players page.`)) archivePlayer(p.id); }}
            onRestore={(p) => restorePlayer(p.id)}
            onEnroll={(id) => setEnrollModal(id)} onPayTerm={payNextTerm} onExtend={(enr) => setExtendModal(enr)} onRefund={(enr) => setRefundModal(enr)} profileName={profileName} />
        )}
        {tab === "parents" && <ParentsTab parents={parents} players={allPlayers.filter((p) => !p.archived_at)} onAdd={() => setParentModal({})} onEdit={(p) => setParentModal(p)} onDelete={deleteParent} />}
        {tab === "schedule" && <SchedulePage locations={locations} user={user} />}
        {tab === "attendance" && <AttendanceTab players={players} allPlayers={allPlayers} enrollments={enrollments} packages={packages} locations={locations} user={user} onDataChanged={fetchCore} />}
        {tab === "packages" && <PackagesTab packages={packages} enrollments={enrollments} onAdd={() => setPackageModal({ sortOrder: Math.max(0, ...packages.map((p) => p.sort_order || 0)) + 1 })} onEdit={(p) => setPackageModal(p)} onDelete={deletePackage} />}
        {tab === "locations" && <LocationsTab locations={locations} onAdd={() => setLocationModal({ sortOrder: Math.max(0, ...locations.map((l) => l.sort_order || 0)) + 1 })} onEdit={(l) => setLocationModal(l)} onDelete={deleteLocation} />}
        {tab === "merch" && <MerchTab merch={merch} onAdd={() => setMerchModal({ bulk: true })} onEdit={(m) => setMerchModal(m)} onDelete={deleteMerch} onPhoto={uploadMerchPhoto} onRemovePhoto={removeMerchPhoto} onMove={moveItem} onRename={renameItem} />}
        {tab === "inventory" && <InventoryHub key={invNonce} initialView={invStart} merch={merch} allPlayers={allPlayers} onAddStock={(m) => setStockModal(m)} onRemoveStock={(m) => setRemoveStockModal(m)} onChanged={fetchCore} profileName={profileName} />}
        {tab === "sales" && <SalesTab players={players} allPlayers={allPlayers} merch={merch} user={user} onSaleRecorded={fetchCore} onEnroll={(id) => setEnrollModal(id)} />}
        {tab === "matchdays" && <MatchDaysTab players={players} allPlayers={allPlayers} user={user} />}
        {tab === "revenue" && <RevenueTab players={allPlayers} />}
        {tab === "users" && isAdmin && <UsersTab profiles={profiles} onInvited={fetchCore} />}
        {tab === "activity" && isAdmin && <ActivityTab profiles={profiles} players={allPlayers} parents={parents} locations={locations} packages={packages} merch={merch} profileName={profileName} />}
        {tab === "help" && <HelpTab />}
      </div>

      {notesOpen && <VersionNotesModal onClose={() => setNotesOpen(false)} />}
      {pwModal && <SetPasswordScreen asModal title="Change password" intro="Choose a new password for your own account." onCancel={() => setPwModal(false)} onDone={() => { setPwModal(false); alert("Your password has been changed."); }} />}
      {playerModal && <PlayerModal player={playerModal} parents={parents} onClose={() => setPlayerModal(null)} onSave={async (p) => { await upsertPlayer(p); setPlayerModal(null); }} onNewParent={() => setParentModal({})} onUploadPhoto={uploadPlayerPhoto} />}
      {parentModal && <ParentModal parent={parentModal} onClose={() => setParentModal(null)} onSave={async (p) => { await upsertParent(p); setParentModal(null); }} />}
      {enrollModal && <EnrollModal player={playerById(enrollModal)} packages={packages} merch={merch} onClose={() => setEnrollModal(null)} onSave={async (pkgId, start, kit, options) => { await enrollPlayer(enrollModal, pkgId, start, kit, options); setEnrollModal(null); }} />}
      {refundModal && <RefundPackageModal enr={refundModal} playerName={((allPlayers.find((p) => p.id === refundModal.player_id)) || {}).name || "Player"} onClose={() => setRefundModal(null)} onSaved={async () => { setRefundModal(null); await fetchCore(); }} />}
      {extendModal && <ExtendExpiryModal enr={extendModal} pkg={packages.find((p) => p.id === extendModal.package_id)} onClose={() => setExtendModal(null)} onSave={async (f) => { const n = await extendEnrollment(extendModal, f); setExtendModal(null); if (n) alert(`Extension saved. ${n} past attendance record(s) were credited to this package.`); }} />}
      {packageModal && <PackageModal pkg={packageModal} onClose={() => setPackageModal(null)} onSave={async (p) => { await upsertPackage(p); setPackageModal(null); }} />}
      {locationModal && <LocationModal loc={locationModal} onClose={() => setLocationModal(null)} onSave={async (l) => { await upsertLocation(l); setLocationModal(null); }} />}
      {merchModal && (
        merchModal.bulk
          ? <AddProductModal onClose={() => setMerchModal(null)} onSave={async (item, price, sizes, stock) => { await addProductBulk(item, price, sizes, stock); setMerchModal(null); }} />
          : <EditMerchModal sku={merchModal} onClose={() => setMerchModal(null)} onSave={async (m) => { await upsertMerch(m); setMerchModal(null); }} />
      )}
      {stockModal && <AddStockModal sku={stockModal} onGoOrders={() => { setStockModal(null); setInvStart("orders"); setInvNonce((n) => n + 1); setTab("inventory"); }} onClose={() => setStockModal(null)} onSave={async (qty, note) => { await addStock(stockModal, qty, note); setStockModal(null); }} />}
      {removeStockModal && <RemoveStockModal sku={removeStockModal} onClose={() => setRemoveStockModal(null)} onSave={async (qty, reason, note) => { await removeStock(removeStockModal, qty, reason, note); setRemoveStockModal(null); }} />}
    </div>
  );
}

/* Discount entry: choose peso or percent. Always reports the peso amount to the parent. */
function DiscountField({ label, base, onChange, hint }) {
  const [mode, setMode] = useState("peso");
  const [raw, setRaw] = useState("");
  const baseNum = Number(base) || 0;
  const toPeso = (m, r) => {
    const n = Math.max(0, Number(r) || 0);
    if (m === "pct") return Math.round(baseNum * Math.min(100, n)) / 100;
    return n;
  };
  useEffect(() => { onChange(String(toPeso(mode, raw))); }, [mode, baseNum]);
  const peso = toPeso(mode, raw);
  const pctOfBase = baseNum > 0 ? Math.round((peso / baseNum) * 1000) / 10 : 0;
  const seg = (m, text) => (
    <button type="button" onClick={() => setMode(m)} style={{ border: "1px solid var(--line)", background: mode === m ? "var(--blue)" : "#fff", color: mode === m ? "#fff" : "var(--ink)", padding: "0 11px", cursor: "pointer", fontSize: 13, fontFamily: "inherit", borderRadius: m === "peso" ? "8px 0 0 8px" : "0 8px 8px 0", marginLeft: m === "pct" ? -1 : 0 }}>{text}</button>
  );
  return (
    <div style={{ marginBottom: 8 }}>
      {label && <label className="bam-label">{label}</label>}
      <div style={{ display: "flex", alignItems: "stretch", gap: 8 }}>
        <input type="number" min="0" max={mode === "pct" ? 100 : undefined} step="any" className="bam-input" value={raw} placeholder={mode === "pct" ? "Percent" : "Amount in pesos"}
          onChange={(e) => { setRaw(e.target.value); onChange(String(toPeso(mode, e.target.value))); }} />
        <div style={{ display: "flex", flex: "none" }}>{seg("peso", "₱")}{seg("pct", "%")}</div>
      </div>
      {peso > 0 && baseNum > 0 && (
        <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 3 }}>
          {mode === "pct" ? `${raw}% = ${fmtMoney(peso)} off` : `${fmtMoney(peso)} is ${pctOfBase}% of ${fmtMoney(baseNum)}`}{hint ? ` ${hint}` : ""}
        </div>
      )}
    </div>
  );
}

/* -------------------------------- Dashboard -------------------------------- */
function Stripes({ credits, remaining }) {
  if (credits === null || credits === undefined) return <span style={{ color: "var(--muted)", fontSize: 12.5 }}>Unlimited</span>;
  if (credits > 15) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <span className="bam-bar"><i style={{ width: Math.max(0, Math.min(100, (remaining / credits) * 100)) + "%" }} /></span>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>{remaining} of {credits}</span>
      </span>
    );
  }
  return (
    <span className="bam-stripes" title={`${remaining} of ${credits} credits left`}>
      {Array.from({ length: credits }).map((_, i) => <i key={i} className={i < remaining ? (i % 2 ? "b" : "a") : ""} />)}
    </span>
  );
}

function packageTypeOf(enr) {
  const n = (enr.package_name || "").toLowerCase();
  if (n.includes("flex")) return "flexible";
  if (n.includes("unlimited") || n.includes("scholar")) return "unlimited";
  if (n.includes("performance")) return "performance";
  return null;
}

function Dashboard({ players, allPlayers, parents, enrollments, merch, packages, locations, user, onGoto }) {
  const [recent, setRecent] = useState({ sales: [], payments: [], match: [] });
  const [weekRows, setWeekRows] = useState([]);
  const today = todayStr();
  const thisMonth = today.slice(0, 7);
  const [weekOffset, setWeekOffset] = useState(0);
  const thisWeekStart = addDays(today, -((new Date(today + "T00:00:00").getDay() + 6) % 7)); // Monday of this week
  const weekStart = addDays(thisWeekStart, weekOffset * 7);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  useEffect(() => {
    (async () => {
      const [sales, pays, matches, att] = await Promise.all([
        supabase.from("sales").select("id, player_id, lines, total, created_at").order("created_at", { ascending: false }).limit(8),
        supabase.from("payment_log").select("id, player_id, package_name, amount, term_label, created_at").order("created_at", { ascending: false }).limit(8),
        supabase.from("match_payments").select("id, player_id, amount, discount, created_at").order("created_at", { ascending: false }).limit(8),
        supabase.from("attendance").select("player_id, date, session_type, location_id, session_no").gte("date", weekStart).lte("date", addDays(weekStart, 6)),
      ]);
      setRecent({ sales: sales.data || [], payments: pays.data || [], match: matches.data || [] });
      setWeekRows(att.data || []);
    })();
  }, [weekOffset]);

  const activeEnrs = enrollments.filter((e) => enrollmentStatus(e, today) === "active" && e.start_date <= today);
  const activeCount = players.filter((p) => activeEnrollmentFor(enrollments, p.id, today)).length;
  const lowStock = merch.filter((m) => m.stock <= (m.critical_level != null ? m.critical_level : 3));
  const playerName = (id) => ((allPlayers || players).find((p) => p.id === id) || {}).name || "Unknown player";
  const pkgCategory = (e) => (packages.find((p) => p.id === e.package_id) || {}).category;
  const isNonCamp = (e) => !["camp", "special_program"].includes(pkgCategory(e));

  // Players enrolled by package type (a player counts once per type)
  const enrolledBy = { performance: new Set(), unlimited: new Set(), flexible: new Set() };
  activeEnrs.forEach((e) => { const t = packageTypeOf(e); if (t) enrolledBy[t].add(e.player_id); });
  const enrolledTotal = enrolledBy.performance.size + enrolledBy.unlimited.size + enrolledBy.flexible.size;
  const pct = (n) => (enrolledTotal ? Math.round((n / enrolledTotal) * 100) + "%" : "0%");

  // Follow-ups
  const inMonth = (e) => (e.expiry_date || "").slice(0, 7) === thisMonth;
  const creditsExpiring = activeEnrs.filter((e) => packageTypeOf(e) === "flexible" && e.credits !== null && e.credits_remaining > 0 && inMonth(e) && isNonCamp(e));
  const packagesExpiring = activeEnrs.filter((e) => ["performance", "unlimited"].includes(packageTypeOf(e)) && inMonth(e) && isNonCamp(e));
  const lowCredits = activeEnrs.filter((e) => e.credits !== null && e.credits_remaining >= 1 && e.credits_remaining <= 5 && isNonCamp(e)).sort((a, b) => a.credits_remaining - b.credits_remaining);

  const paymentsDueSoon = enrollments
    .map((e) => ({ e, due: nextDueInfo(e) }))
    .filter(({ e, due }) => due && enrollmentStatus(e, today) !== "expired" && daysBetween(today, due.dueDate) <= 30)
    .sort((a, b) => a.due.dueDate.localeCompare(b.due.dueDate));

  // Recent transactions
  const when = (iso) => (iso ? fmtDateTime(iso) : "");
  const latestSales = recent.sales.map((x) => ({ id: x.id, who: playerName(x.player_id), what: (x.lines || []).map((l) => l.label).filter(Boolean).slice(0, 1).join("") + ((x.lines || []).length > 1 ? ` and ${(x.lines || []).length - 1} more` : ""), at: x.created_at }));
  const latestEnrollments = [...enrollments].filter((e) => e.created_at).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8)
    .map((e) => ({ id: e.id, who: playerName(e.player_id), what: e.package_name + (e.plan ? ` (${planLabel(e.plan)})` : ""), at: e.created_at }));
  const latestPayments = [
    ...recent.payments.map((x) => ({ id: "p" + x.id, who: playerName(x.player_id), what: x.term_label === "Extension" ? "Extension payment" : "Enrollment payment", amt: x.amount, at: x.created_at })),
    ...recent.sales.map((x) => ({ id: "s" + x.id, who: playerName(x.player_id), what: "Merchandise", amt: x.total, at: x.created_at })),
    ...recent.match.map((x) => ({ id: "m" + x.id, who: playerName(x.player_id), what: "Match day", amt: Math.max(0, Number(x.amount || 0) - Number(x.discount || 0)), at: x.created_at })),
  ].filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8);
  const recentCol = (title, desc, list, empty, showAmt) => (
    <div className="bam-card bam-fu">
      <h4>{title}</h4>
      <div className="d">{desc}</div>
      {list.length === 0 && <div style={{ color: "var(--muted)", fontSize: 12.5, padding: "6px 0" }}>{empty}</div>}
      {list.map((x) => (
        <div key={x.id} className="bam-fu-row" style={{ alignItems: "flex-start" }}>
          <span style={{ minWidth: 0 }}>
            {x.who} <span style={{ color: "var(--muted)" }}>{x.what}</span>
            <div style={{ fontSize: 11.5, color: "var(--muted)" }}>{when(x.at)}</div>
          </span>
          {showAmt && <span style={{ flex: "none", fontWeight: 500 }}>{fmtMoney(x.amt)}</span>}
        </div>
      ))}
    </div>
  );

  // Weekly attendance rows: one per enabled training location, then match day
  const enabledLocs = (locations || []).filter((l) => l.enabled !== false);
  const trainingRows = weekRows.filter((r) => r.session_type === "training");
  const wkLines = [];
  enabledLocs.forEach((l) => {
    const rows = trainingRows.filter((r) => r.location_id === l.id);
    const maxNo = Math.max(locSessions(l), ...rows.map((r) => r.session_no || 1));
    wkLines.push({ key: l.id, name: "Training " + l.name, color: "var(--blue)", rows });
    if (maxNo > 1) {
      for (let n = 1; n <= maxNo; n++) wkLines.push({ key: l.id + ":" + n, name: sessionName(n), sub: true, color: "#5A7FBF", rows: rows.filter((r) => (r.session_no || 1) === n) });
    }
  });
  const unplaced = trainingRows.filter((r) => !r.location_id || !enabledLocs.some((l) => l.id === r.location_id));
  if (unplaced.length) wkLines.push({ key: "none", name: "Training (other)", color: "var(--blue)", rows: unplaced });
  wkLines.push({ key: "match", name: "Match day", color: "var(--red)", rows: weekRows.filter((r) => r.session_type === "match") });
  const wkCount = (line, d) => line.rows.filter((r) => r.date === d).length;
  const wkMax = Math.max(1, ...wkLines.flatMap((l) => weekDays.map((d) => wkCount(l, d))));
  const dayLabel = (d) => { const dt = new Date(d + "T00:00:00"); return { weekday: dt.toLocaleDateString("en-US", { weekday: "short" }), date: dt.toLocaleDateString("en-US", { month: "short" }) + " " + dt.getDate() }; };
  const wkStartDt = new Date(weekDays[0] + "T00:00:00"), wkEndDt = new Date(weekDays[6] + "T00:00:00");
  const monthShort = (d) => d.toLocaleDateString("en-US", { month: "short" });
  const weekRange = monthShort(wkStartDt) + " " + wkStartDt.getDate() + " to " + (wkStartDt.getMonth() === wkEndDt.getMonth() ? "" : monthShort(wkEndDt) + " ") + wkEndDt.getDate();
  const weekName = weekOffset === 0 ? "Current week" : weekOffset === -1 ? "Last week" : weekOffset === 1 ? "Next week" : weekOffset < 0 ? Math.abs(weekOffset) + " weeks ago" : "In " + weekOffset + " weeks";

  const dateParts = new Date(today + "T00:00:00");
  const longDate = dateParts.toLocaleDateString("en-US", { weekday: "long" }) + ", " + dateParts.getDate() + " " + dateParts.toLocaleDateString("en-US", { month: "long" }) + " " + dateParts.getFullYear();

  const followCol = (title, desc, list, render, empty) => (
    <div className="bam-card bam-fu">
      <h4>{title} <span style={{ color: "var(--muted)", fontWeight: 400 }}>({list.length})</span></h4>
      <div className="d">{desc}</div>
      {list.length === 0 && <div style={{ color: "var(--muted)", fontSize: 12.5, padding: "6px 0" }}>{empty}</div>}
      {list.slice(0, 8).map((e) => (
        <div key={e.id} className="bam-fu-row">
          <span>{playerName(e.player_id)} <span style={{ color: "var(--muted)" }}>{render.sub(e)}</span></span>
          <span style={{ flex: "none" }}>{render.right(e)}</span>
        </div>
      ))}
      {list.length > 8 && <div style={{ fontSize: 12, color: "var(--muted)", paddingTop: 6 }}>and {list.length - 8} more</div>}
    </div>
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
        <div>
          <h2 style={{ fontSize: 24, fontWeight: 500, margin: 0 }}>Dashboard</h2>
          <div style={{ color: "var(--muted)", marginTop: 2 }}>{longDate}</div>
        </div>
      </div>

      <div className="bam-kpis" style={{ gridTemplateColumns: "minmax(0, 360px)" }}>
        <div className="bam-kpi">
          <div className="k">Active players</div>
          <div className="v">{activeCount}</div>
          <div className="s">of <b>{players.length}</b> players on file</div>
        </div>
      </div>

      <div className="bam-sec">
        <h3 className="bam-h">Schedule</h3>
        <div className="bam-sub">What is planned for the day, week, month or year.</div>
        <ScheduleView compact canEdit={false} onOpenFull={() => onGoto("schedule")} />
      </div>

      <div className="bam-sec">
        <h3 className="bam-h">Players enrolled</h3>
        <div className="bam-sub">Players with an active package, by package type.</div>
        <div className="bam-kpis" style={{ marginBottom: 0 }}>
          {[["Performance package", "performance"], ["Unlimited package", "unlimited"], ["Flexible package", "flexible"]].map(([label, key]) => (
            <div className="bam-kpi" key={key}>
              <div className="k">{label}</div>
              <div className="v">{enrolledBy[key].size}</div>
              <div className="s">{pct(enrolledBy[key].size)} of enrolled players</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bam-sec">
        <h3 className="bam-h">Packages to follow up</h3>
        <div className="bam-sub">Players to contact about renewing or topping up.</div>
        <div className="bam-three">
          {followCol("Credits expiring this month", "Flexible packages that end this month with credits left", creditsExpiring,
            { sub: (e) => "", right: (e) => <span style={{ color: "var(--muted)", fontSize: 12.5 }}>{e.credits_remaining} left · ends {fmtDate(e.expiry_date)}</span> }, "No flexible credits expiring this month.")}
          {followCol("Packages expiring this month", "Performance and Unlimited packages ending this month", packagesExpiring,
            { sub: (e) => "· " + e.package_name, right: (e) => <span style={{ color: "var(--muted)", fontSize: 12.5 }}>ends {fmtDate(e.expiry_date)}</span> }, "No packages expiring this month.")}
          {followCol("5 or fewer credits left", "Active packages running low on sessions", lowCredits,
            { sub: (e) => "", right: (e) => <Stripes credits={e.credits} remaining={e.credits_remaining} /> }, "Nobody is running low on credits.")}
        </div>
      </div>

      <div className="bam-sec">
        <h3 className="bam-h">Recent transactions</h3>
        <div className="bam-sub">The latest activity across sales, enrollments and payments.</div>
        <div className="bam-three">
          {recentCol("Latest sales", "Merchandise sold", latestSales, "No sales yet.", false)}
          {recentCol("Latest enrollments", "Players newly enrolled", latestEnrollments, "No enrollments yet.", false)}
          {recentCol("Latest payments received", "Enrollment, merchandise and match day payments", latestPayments, "No payments yet.", true)}
        </div>
      </div>

      <div className="bam-sec">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <h3 className="bam-h">Attendance ({weekName.toLowerCase()})</h3>
            <div className="bam-sub" style={{ margin: 0 }}>Players marked present per day, by location.</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {weekOffset !== 0 && <button className="bam-btn bam-btn-ghost" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setWeekOffset(0)}>Back to current week</button>}
            <button title="Previous week" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => setWeekOffset((w) => w - 1)}><ChevronLeft size={15} /></button>
            <span style={{ fontWeight: 500, minWidth: 190, textAlign: "center" }}>{weekName} - {weekRange}</span>
            <button title="Next week" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => setWeekOffset((w) => w + 1)}><ChevronRight size={15} /></button>
          </div>
        </div>
        <div className="bam-card" style={{ overflowX: "auto" }}>
          <div className="bam-wk">
            <div className="bam-wk-row head">
              <div />
              {weekDays.map((d) => <div key={d} style={{ textAlign: "center", whiteSpace: "nowrap", color: d === today ? "var(--ink)" : undefined, fontWeight: d === today ? 500 : 400 }}><div>{dayLabel(d).date}</div><div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 400 }}>{dayLabel(d).weekday}</div></div>)}
              <div className="bam-wk-sum">Total</div>
            </div>
            {wkLines.map((l) => {
              const counts = weekDays.map((d) => wkCount(l, d));
              return (
                <div className={"bam-wk-row" + (l.sub ? " sub" : "")} key={l.key}>
                  <div className="bam-wk-name">{l.sub ? <span style={{ width: 9 }} /> : <i style={{ background: l.color }} />}{l.name}</div>
                  {counts.map((n, i) => (
                    <div className="bam-wk-cell" key={i}>
                      <div className="bam-wk-n">{n || ""}</div>
                      <div className="bam-wk-track"><i style={{ height: n ? Math.max(8, (n / wkMax) * 100) + "%" : 0, background: l.color }} /></div>
                    </div>
                  ))}
                  <div className="bam-wk-sum">{counts.reduce((a, b) => a + b, 0)}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bam-three bam-sec" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(320px,100%),1fr))" }}>
        <div className="bam-card bam-fu">
          <h4>Payments due soon</h4>
          <div className="d">Instalments due in the next 30 days</div>
          {paymentsDueSoon.length === 0 && <div style={{ color: "var(--muted)", fontSize: 12.5, padding: "6px 0" }}>No payments due in the next 30 days.</div>}
          {paymentsDueSoon.slice(0, 8).map(({ e, due }) => {
            const days = daysBetween(today, due.dueDate);
            return (
              <div key={e.id} className="bam-fu-row">
                <span>{playerName(e.player_id)} <span style={{ color: "var(--muted)" }}>· term {due.termNumber} of {e.terms}, {fmtMoney(due.amount)}</span></span>
                <span className={"bam-chip " + (days <= 7 ? "r" : "y")}>{days < 0 ? "overdue" : days === 0 ? "due today" : `in ${days}d`}</span>
              </div>
            );
          })}
        </div>
        <div className="bam-card bam-fu">
          <h4>Low merchandise stock</h4>
          <div className="d">Items at or below their critical level</div>
          {lowStock.length === 0 && <div style={{ color: "var(--muted)", fontSize: 12.5, padding: "6px 0" }}>All items well stocked.</div>}
          {lowStock.slice(0, 8).map((m) => (
            <div key={m.id} className="bam-fu-row">
              <span>{m.item} <span style={{ color: "var(--muted)" }}>· {displaySize(m.size)}</span></span>
              <span className="bam-lowstock">{m.stock} left</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bam-card" style={{ padding: "16px 20px" }}>
        <h3 className="bam-h" style={{ marginBottom: 10 }}>Legend</h3>
        <div className="bam-key-grid">
          <div>
            <div className="bam-key-t">Session credits</div>
            <div className="bam-key-i"><span className="bam-stripes"><i className="a" /><i className="b" /><i className="a" /><i /><i /></span>One stripe per credit. Blue and red are credits left, grey are used.</div>
            <div className="bam-key-i"><span className="bam-bar"><i style={{ width: "60%" }} /></span>Packages over 15 credits show a bar and a count.</div>
          </div>
          <div>
            <div className="bam-key-t">Player status</div>
            <div className="bam-key-i"><span className="bam-chip b">Active</span>Package is valid and has credits.</div>
            <div className="bam-key-i"><span className="bam-chip y">Follow up</span>Expiring soon or low on credits.</div>
            <div className="bam-key-i"><span className="bam-chip g">Used up</span>No credits left.</div>
            <div className="bam-key-i"><span className="bam-chip r">Expired</span>Past the end date.</div>
          </div>
          <div>
            <div className="bam-key-t">Attendance colors</div>
            <div className="bam-key-i"><i className="sw" style={{ background: "var(--blue)" }} />Training (all locations)</div>
            <div className="bam-key-i"><i className="sw" style={{ background: "var(--red)" }} />Match day</div>
          </div>
        </div>
      </div>
      <div style={{ marginTop: 14, fontSize: 12, color: "var(--muted)" }}>Parents on file: {parents.length}</div>
    </div>
  );
}

/* --------------------------------- Players --------------------------------- */
function PlayersTab({ players, archivedPlayers, enrollments, packages, parentById, search, setSearch, onAdd, onEdit, onArchive, onRestore, onEnroll, onPayTerm, onExtend, onRefund, profileName }) {
  const [expanded, setExpanded] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [reportPlayer, setReportPlayer] = useState(null);
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const [coverageFrom, setCoverageFrom] = useState(todayStr().slice(0, 8) + "01");
  const [coverageTo, setCoverageTo] = useState(todayStr());
  const [exporting, setExporting] = useState(false);
  const today = todayStr();
  const pkgById = (id) => packages.find((p) => p.id === id);
  const filtered = players.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()) || (p.nickname || "").toLowerCase().includes(search.toLowerCase()));

  const packageNameFor = (p) => { const enr = activeEnrollmentFor(enrollments, p.id, today); return enr ? enr.package_name : ""; };
  const sorted = [...filtered].sort((a, b) => {
    let av, bv;
    if (sortKey === "birthDate") { av = a.birth_date || ""; bv = b.birth_date || ""; }
    else if (sortKey === "package") { av = (packageNameFor(a) || "\uffff").toLowerCase(); bv = (packageNameFor(b) || "\uffff").toLowerCase(); }
    else { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
    if (av < bv) return sortDir === "asc" ? -1 : 1;
    if (av > bv) return sortDir === "asc" ? 1 : -1;
    return 0;
  });
  const clickSort = (key) => { if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc")); else { setSortKey(key); setSortDir("asc"); } };
  const arrow = (key) => (sortKey === key ? (sortDir === "asc" ? " ▲" : " ▼") : "");

  const exportData = async () => {
    setExporting(true);
    try {
      const { data: trainingRows } = await supabase.from("attendance").select("player_id, date").eq("session_type", "training").gte("date", coverageFrom).lte("date", coverageTo);
      const allDates = new Set((trainingRows || []).map((r) => r.date));
      const byPlayer = {};
      (trainingRows || []).forEach((r) => { (byPlayer[r.player_id] = byPlayer[r.player_id] || new Set()).add(r.date); });
      const pctFor = (playerId) => (allDates.size ? Math.round(((byPlayer[playerId]?.size || 0) / allDates.size) * 100) : null);

      const rows = [["Player Name", "Nickname", "Birthday", "Age", "Package", "Credits Remaining", "Expiry Date", "Parent", "Parent Phone", `Attendance % (${coverageFrom} to ${coverageTo})`]];
      sorted.forEach((p) => {
        const enr = activeEnrollmentFor(enrollments, p.id, today);
        const parent = parentById(p.parent_id);
        const pct = pctFor(p.id);
        rows.push([p.name, p.nickname || "", fmtDOB(p.birth_date), age(p.birth_date), enr ? (enr.package_name + (enr.plan ? `, ${planLabel(enr.plan)}` : "")) : "", enr ? (enr.credits !== null ? `${enr.credits_remaining}/${enr.credits}` : "Unlimited") : "", enr ? enr.expiry_date : "", parent ? parent.name : "", parent ? (parent.phone || "") : "", pct === null ? "" : pct + "%"]);
      });
      downloadCSV("players.csv", rows);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Players</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <Search size={14} style={{ position: "absolute", left: 9, top: 10, color: "#9494AA" }} />
            <input className="bam-input" style={{ paddingLeft: 28, width: 190 }} placeholder="Search players" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>Coverage</span>
            <input type="date" className="bam-input" style={{ width: 138 }} value={coverageFrom} onChange={(e) => setCoverageFrom(e.target.value)} />
            <span style={{ fontSize: 12, color: "var(--muted)" }}>to</span>
            <input type="date" className="bam-input" style={{ width: 138 }} value={coverageTo} onChange={(e) => setCoverageTo(e.target.value)} />
          </div>
          <button className="bam-btn bam-btn-ghost" disabled={exporting} onClick={exportData}><Download size={14} /> {exporting ? "Preparing…" : "Export Data"}</button>
          <button className="bam-btn bam-btn-primary" onClick={onAdd}><Plus size={15} /> Add Player</button>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        {[["active", `Active players (${players.length})`], ["archived", `Archived (${archivedPlayers.length})`]].map(([id, label]) => {
          const on = (id === "archived") === showArchived;
          return <button key={id} className="bam-btn" style={{ background: on ? "var(--navy)" : "#fff", color: on ? "#fff" : "var(--navy)", border: "1px solid var(--line)" }} onClick={() => { setShowArchived(id === "archived"); setExpanded(null); }}>{label}</button>;
        })}
      </div>
      {showArchived && (
        <>
          <p style={{ fontSize: 12, color: "#9494AA", marginTop: 0, marginBottom: 12 }}>Archived players are hidden from every list, but their history is kept. Click Restore to bring a player back.</p>
          <div className="bam-card" style={{ overflow: "hidden" }}>
            <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th>Name</th><th>Nickname</th><th>Birthday</th><th>Archived on</th><th>Archived by</th><th></th></tr></thead>
              <tbody>
                {archivedPlayers.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()) || (p.nickname || "").toLowerCase().includes(search.toLowerCase())).map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}><div style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar player={p} size={28} />{p.name}</div></td>
                    <td style={{ color: "var(--muted)" }}>{p.nickname || ""}</td>
                    <td>{fmtDOB(p.birth_date)}</td>
                    <td>{fmtDateTime(p.archived_at)}</td>
                    <td>{p.archived_by ? profileName(p.archived_by) : ""}</td>
                    <td><button className="bam-btn bam-btn-ghost" onClick={() => onRestore(p)}><ArchiveRestore size={14} /> Restore</button></td>
                  </tr>
                ))}
                {archivedPlayers.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No archived players.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!showArchived && (<>
      <p style={{ fontSize: 12, color: "#9494AA", marginTop: 0, marginBottom: 12 }}>Click Name, Birthday, or Package to sort. Coverage dates set the attendance-% window used in the export.</p>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ cursor: "pointer" }} onClick={() => clickSort("name")}>Name{arrow("name")}</th>
              <th>Nickname</th>
              <th style={{ cursor: "pointer" }} onClick={() => clickSort("birthDate")}>Birthday{arrow("birthDate")}</th>
              <th>Age</th>
              <th style={{ cursor: "pointer" }} onClick={() => clickSort("package")}>Package{arrow("package")}</th>
              <th>Credits / Expiry</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((p) => {
              const enr = activeEnrollmentFor(enrollments, p.id, today);
              const parent = parentById(p.parent_id);
              const isOpen = expanded === p.id;
              return (
                <React.Fragment key={p.id}>
                  <tr style={{ cursor: "pointer" }} onClick={() => setExpanded(isOpen ? null : p.id)}>
                    <td style={{ fontWeight: 600 }}><div style={{ display: "flex", alignItems: "center", gap: 10 }}><Avatar player={p} size={28} />{p.name}</div></td>
                    <td style={{ color: "var(--muted)" }}>{p.nickname || ""}</td>
                    <td>{fmtDOB(p.birth_date)}</td>
                    <td>{age(p.birth_date)}</td>
                    <td>{enr ? <>{enr.package_name}{enr.plan && <span style={{ color: "var(--muted)" }}>, {planLabel(enr.plan)}</span>}</> : <span className="bam-badge" style={{ background: "#FDEEF0", color: "var(--red)" }}>No package</span>}</td>
                    <td>{enr ? <span className="bam-badge" style={{ background: "#E9EFF9", color: "var(--blue)" }}>{enr.credits !== null ? `${enr.credits_remaining}/${enr.credits} credits` : "Unlimited"} · exp {fmtDate(enr.expiry_date)}</span> : "-"}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button className="bam-btn bam-btn-ghost" style={{ padding: 6 }} title="Attendance report" onClick={() => setReportPlayer(p)}><Percent size={13} /></button>
                        <button title="Enroll" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => onEnroll(p.id)}><CreditCard size={13} /></button>
                        <button title="Edit" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => onEdit(p)}><Pencil size={13} /></button>
                        <button title="Archive" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => onArchive(p)}><Archive size={13} /></button>
                      </div>
                    </td>
                  </tr>
                  {isOpen && <tr><td colSpan={7} style={{ background: "#F9F9FC" }}><PlayerDetail player={p} contacts={[parentById(p.parent_id), parentById(p.parent2_id)].filter(Boolean)} enrollments={enrollments.filter((e) => e.player_id === p.id)} packages={packages} onPayTerm={onPayTerm} onExtend={onExtend} onRefund={onRefund} profileName={profileName} /></td></tr>}
                </React.Fragment>
              );
            })}
            {sorted.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No players found.</td></tr>}
          </tbody>
        </table>
      </div>
      </>)}
      {reportPlayer && <AttendanceReportModal player={reportPlayer} onClose={() => setReportPlayer(null)} />}
    </div>
  );
}

function PlayerDetail({ player, contacts = [], enrollments, packages, onPayTerm, onExtend, onRefund, profileName }) {
  const [extensions, setExtensions] = useState([]);
  const expiryKey = enrollments.map((e) => e.expiry_date + e.credits_remaining).join("|");
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("enrollment_extensions").select("*").eq("player_id", player.id).order("created_at", { ascending: false });
      setExtensions(data || []);
    })();
  }, [player.id, expiryKey]);
  const [recentAttendance, setRecentAttendance] = useState([]);
  const [loadingAtt, setLoadingAtt] = useState(true);
  const hist = [...enrollments].sort((a, b) => b.start_date.localeCompare(a.start_date));

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("attendance").select("*").eq("player_id", player.id).order("date", { ascending: false }).limit(8);
      setRecentAttendance(data || []);
      setLoadingAtt(false);
    })();
  }, [player.id]);

  return (
    <div style={{ padding: "12px 16px 18px", display: "flex", gap: 24, flexWrap: "wrap" }}>
      <div style={{ flex: "0 0 auto" }}>
        <Avatar player={player} size={80} />
      </div>
      <div style={{ flex: "0 1 230px", minWidth: 190 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 8, textTransform: "uppercase" }}>Parent or guardian</div>
        {contacts.length === 0 && <div style={{ fontSize: 13, color: "var(--red)" }}>No parent assigned.</div>}
        {contacts.map((c) => (
          <div key={c.id} style={{ fontSize: 13, padding: "5px 0", borderBottom: "1px solid var(--line)" }}>
            <div style={{ fontWeight: 600 }}>{c.name} <span style={{ fontWeight: 400, color: "var(--muted)" }}>({c.relationship || "Parent"})</span></div>
            <div style={{ color: "var(--muted)" }}>{c.phone || "No phone"}{c.email ? ` · ${c.email}` : ""}</div>
          </div>
        ))}
      </div>
      <div style={{ flex: 1, minWidth: 260 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 8, textTransform: "uppercase" }}>Package history</div>
        {hist.length === 0 && <div style={{ fontSize: 13, color: "#9494AA" }}>No enrollments yet.</div>}
        {hist.map((e) => {
          const status = enrollmentStatus(e, todayStr());
          const color = status === "active" ? "var(--blue)" : (status === "expired" || status === "refunded") ? "var(--red)" : "#8A6D1F";
          return (
            <div key={e.id} style={{ fontSize: 13, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><strong>{e.package_name}</strong><span style={{ color, fontWeight: 700, textTransform: "capitalize" }}>{status.replace("-", " ")}</span></div>
              <div style={{ color: "var(--muted)" }}>{fmtDate(e.start_date)} → {fmtDate(e.expiry_date)} · {e.credits !== null ? `${e.credits_remaining}/${e.credits} credits` : "Unlimited"}</div>
              <div style={{ color: "#9494AA", fontSize: 11 }}>Enrolled by {profileName(e.created_by)} · {fmtDateTime(e.created_at)}</div>
              {(() => { const pk = packages.find((p) => p.id === e.package_id); return !(pk && (pk.category === "camp")) ? (
                <div style={{ marginTop: 4 }}><button className="bam-btn bam-btn-ghost" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => onExtend(e)}>Extend expiry</button>{" "}<button className="bam-btn bam-btn-ghost" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => onRefund && onRefund(e)}>Refund a package</button></div>
              ) : null; })()}
              {extensions.filter((x) => x.enrollment_id === e.id).map((x) => (
                <div key={x.id} style={{ marginTop: 4, padding: "4px 8px", background: "#FFF8E5", borderLeft: "3px solid var(--yellow)", fontSize: 12 }}>
                  <strong>Extended</strong> {fmtDate(x.old_expiry_date)} → {fmtDate(x.new_expiry_date)}
                  {x.free_sessions > 0 ? ` · +${x.free_sessions} free session${x.free_sessions > 1 ? "s" : ""}` : ""}
                  {" · "}{x.payment_required ? `Paid ${fmtMoney(Math.max(0, x.amount - x.discount))}${x.discount > 0 ? ` (discount ${fmtMoney(x.discount)})` : ""}` : "No payment"}
                  {x.retro_applied > 0 ? ` · ${x.retro_applied} past attendance credited` : ""}
                  <div style={{ color: "var(--muted)" }}>"{x.note}", {profileName(x.created_by)}, {fmtDateTime(x.created_at)}</div>
                </div>
              ))}
              {e.terms > 1 && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                  <span style={{ color: "var(--muted)" }}>Payment terms: {e.terms_paid}/{e.terms} paid ({fmtMoney(e.amount / e.terms)} each)</span>
                  {e.terms_paid < e.terms && <button className="bam-btn bam-btn-ghost" style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => onPayTerm(e)}>Mark next term paid</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", marginBottom: 8, textTransform: "uppercase" }}>Recent attendance</div>
        {loadingAtt && <div style={{ fontSize: 13, color: "#9494AA" }}>Loading…</div>}
        {!loadingAtt && recentAttendance.length === 0 && <div style={{ fontSize: 13, color: "#9494AA" }}>No attendance logged.</div>}
        {recentAttendance.map((a) => {
          const isCamp = a.session_type === "camp";
          const campPkg = isCamp ? packages.find((p) => p.id === a.camp_package_id) : null;
          const c = isCamp ? campColor(0) : sessionTypeColor(a.session_type);
          return (
            <div key={a.id} style={{ fontSize: 13, padding: "5px 0", borderBottom: "1px solid var(--line)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{fmtDate(a.date)}</span>
                <span className="bam-badge" style={{ background: c.bg, color: c.fg }}>{isCamp ? (campPkg ? campPkg.name : "Camp") : a.session_type.charAt(0).toUpperCase() + a.session_type.slice(1)}</span>
              </div>
              {a.no_credit && <div style={{ color: "var(--blue)", fontSize: 11 }}>Attendance only, no credit deducted</div>}
              {!a.no_credit && !a.enrollment_id && <div style={{ color: "var(--red)", fontSize: 11 }}>No active package, nothing deducted</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* --------------------------- Help / Manual --------------------------- */
/* --------------------------------- Activity Log --------------------------------- */
const ACT_GROUPS = [
  { id: "all", label: "Everything", tables: null },
  { id: "sales", label: "Merchandise sales", tables: ["sales"] },
  { id: "enroll", label: "Enrollments and package payments", tables: ["enrollments", "payment_log", "enrollment_extensions"] },
  { id: "match", label: "Match day payments", tables: ["match_payments"] },
  { id: "attendance", label: "Attendance", tables: ["attendance"] },
  { id: "stock", label: "Stock changes", tables: ["stock_log"] },
  { id: "people", label: "Players and parents", tables: ["players", "parents"] },
  { id: "setup", label: "Packages, locations, merchandise", tables: ["packages", "locations", "merchandise"] },
  { id: "supply", label: "Orders and printer", tables: ["supply_orders", "supply_jobs", "supply_events", "supply_issues"] },
  { id: "refunds", label: "Refunds and returns", tables: ["refunds", "sale_returns"] },
  { id: "users", label: "Users", tables: ["profiles"] },
  { id: "schedule", label: "Schedule", tables: ["schedule_events"] },
];
const ACT_TABLE_LABEL = { sales: "Sale", enrollments: "Enrollment", payment_log: "Package payment", enrollment_extensions: "Extension", match_payments: "Match day payment", attendance: "Attendance", stock_log: "Stock", players: "Player", parents: "Parent", packages: "Package", locations: "Location", merchandise: "Merchandise", supply_orders: "Order", supply_jobs: "Printer trip", supply_events: "Supply movement", supply_issues: "Issue", refunds: "Refund", sale_returns: "Return", profiles: "User", schedule_events: "Schedule" };
const ACT_ACTION = { insert: { label: "Added", bg: "#E9EFF9", fg: "#154284" }, update: { label: "Edited", bg: "#FFF6DC", fg: "#8A6D1F" }, delete: { label: "Deleted", bg: "#FBEAE9", fg: "#CF122D" } };
const ACT_FIELD = { name: "Name", nickname: "Nickname", birth_date: "Birth date", parent_id: "Parent", phone: "Phone", email: "Email", photo_url: "Photo", start_date: "Start date", expiry_date: "Expiry date", credits: "Credits", amount: "Amount", discount: "Discount", price: "Price", stock: "Stock", item: "Item", size: "Size", sort_order: "Order", sessions_per_day: "Sessions per day", package_name: "Package", note: "Note", date: "Date", total: "Total", subtotal: "Subtotal", lines: "Items", terms: "Payments", plan: "Plan", active: "Active", session_type: "Session type", no_credit: "No credit deduction", shared_credit: "Shares the day's credit", session_no: "Session" };
const ACT_HIDDEN = ["id", "created_at", "created_by", "updated_at", "updated_by", "archived_by"];
const ordinalSession = (n) => (n === 1 ? "1st session" : n === 2 ? "2nd session" : n === 3 ? "3rd session" : n + "th session");

function ActivityTab({ profiles, players, parents, locations, packages, merch = [], profileName }) {
  const today = todayStr();
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [who, setWho] = useState("");
  const [group, setGroup] = useState("all");
  const [act, setAct] = useState("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(300);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = async () => {
    setLoading(true); setErr("");
    let q = supabase.from("activity_log").select("*")
      .gte("created_at", new Date(from + "T00:00:00").toISOString())
      .lt("created_at", new Date(addDays(to, 1) + "T00:00:00").toISOString())
      .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit);
    if (who) q = q.eq("user_id", who);
    if (act) q = q.eq("action", act);
    const tables = ACT_GROUPS.find((g) => g.id === group)?.tables;
    if (tables) q = q.in("table_name", tables);
    const { data, error } = await q;
    if (error) { setErr(error.message); setRows([]); } else setRows(data || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, [from, to, who, group, act, limit]);

  const money = (n) => fmtMoney(n);
  const fmtVal = (key, v) => {
    if (v === null || v === undefined || v === "") return "empty";
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (key === "parent_id") return parents.find((p) => p.id === v)?.name || "a parent";
    if (key === "photo_url") return "photo";
    if (["amount", "discount", "price", "total", "subtotal"].includes(key)) return money(v);
    if (/_date$/.test(key) || key === "date") return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? fmtDate(v) : String(v);
    if (key === "lines" && Array.isArray(v)) return v.map((l) => `${l.label} ×${l.qty}`).join(", ");
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  };
  const label = (k) => ACT_FIELD[k] || (k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " "));
  const changesText = (r) => {
    const keys = (r.changed || []).filter((k) => !ACT_HIDDEN.includes(k));
    if (keys.length === 0) return "";
    return keys.map((k) => `${label(k)}: ${fmtVal(k, r.old_data?.[k])} to ${fmtVal(k, r.new_data?.[k])}`).join("; ");
  };

  const describe = (r) => {
    const d = r.new_data || r.old_data || {};
    const pn = r.player_name || players.find((p) => p.id === d.player_id)?.name || "a deleted player";
    const loc = locations.find((l) => l.id === d.location_id);
    const pkgName = (id) => packages.find((p) => p.id === id)?.name || "a package";
    const ch = r.action === "update" ? changesText(r) : "";
    const A = r.action;
    const t = r.table_name;
    let text = "", detail = "";
    if (t === "sales") {
      const items = (d.lines || []).map((l) => `${l.label} ×${l.qty}`).join(", ") || "items";
      text = A === "insert" ? `Sold ${items} to ${pn}` : A === "delete" ? `Voided the sale of ${items} to ${pn}` : `Edited the sale to ${pn}`;
      detail = `Total ${money(d.total)}${Number(d.discount) > 0 ? `, discount ${money(d.discount)}` : ""}, sale date ${d.date ? fmtDate(d.date) : ""}`;
      if (ch) detail = ch;
    } else if (t === "payment_log") {
      text = A === "insert" ? `Package payment from ${pn}` : A === "delete" ? `Removed a package payment of ${pn}` : `Edited a package payment of ${pn}`;
      detail = `${d.package_name || ""}${d.term_label ? ", " + d.term_label : ""}, ${money(d.amount)}${Number(d.discount) > 0 ? `, discount ${money(d.discount)}` : ""}`;
      if (ch) detail = ch;
    } else if (t === "match_payments") {
      text = A === "insert" ? `Match day payment from ${pn}` : A === "delete" ? `Voided the match day payment of ${pn}` : `Edited the match day payment of ${pn}`;
      detail = `${money(Math.max(0, Number(d.amount || 0) - Number(d.discount || 0)))}${d.date ? ", match date " + fmtDate(d.date) : ""}${d.note ? ", " + d.note : ""}`;
      if (ch) detail = ch;
    } else if (t === "enrollments") {
      text = A === "insert" ? `Enrolled ${pn} in ${d.package_name || "a package"}` : A === "delete" ? `Deleted the enrollment of ${pn} in ${d.package_name || "a package"}` : `Edited the enrollment of ${pn} in ${d.package_name || "a package"}`;
      detail = A === "update" ? ch : `${d.start_date ? "Starts " + fmtDate(d.start_date) : ""}${d.expiry_date ? ", expires " + fmtDate(d.expiry_date) : ""}${d.amount !== undefined ? ", " + money(d.amount) : ""}`;
    } else if (t === "enrollment_extensions") {
      text = A === "insert" ? `Extended the expiry of ${pn}` : A === "delete" ? `Deleted an extension record of ${pn}` : `Edited an extension record of ${pn}`;
      detail = A === "update" ? ch : `${d.old_expiry_date ? fmtDate(d.old_expiry_date) : ""} to ${d.new_expiry_date ? fmtDate(d.new_expiry_date) : ""}${Number(d.free_sessions) > 0 ? `, ${d.free_sessions} free sessions` : ""}${d.note ? `, "${d.note}"` : ""}`;
    } else if (t === "attendance") {
      let what = "session";
      if (d.session_type === "training") what = `training${loc ? " at " + loc.name : ""}${(d.session_no > 1 || (loc && loc.sessions_per_day > 1)) ? ", " + ordinalSession(d.session_no || 1) : ""}`;
      else if (d.session_type === "match") what = "match day";
      else if (d.session_type === "camp") what = `camp, ${pkgName(d.camp_package_id)}`;
      else if (d.session_type === "special_program") what = `program, ${pkgName(d.special_program_package_id)}`;
      text = A === "insert" ? `Marked ${pn} present` : A === "delete" ? `Removed the attendance of ${pn}` : `Edited the attendance of ${pn}`;
      detail = `${d.date ? fmtDate(d.date) + ", " : ""}${what}${d.no_credit ? ", no credit deduction" : ""}${A === "update" ? ", " + ch : ""}`;
    } else if (t === "stock_log") {
      const nm = `${d.item || "Item"}${d.size ? " " + displaySize(d.size) : ""}`;
      const q = Number(d.qty || 0);
      text = A === "insert" ? (q >= 0 ? `Added stock: ${nm}` : `Removed stock: ${nm}`) : A === "delete" ? `Deleted a stock record: ${nm}` : `Edited a stock record: ${nm}`;
      detail = `${q > 0 ? "+" : ""}${q}${d.reason && d.reason !== "restock" ? ", " + d.reason : ""}${d.note ? ", " + d.note : ""}`;
    } else if (t === "players") {
      const archivedNow = A === "update" && (r.changed || []).includes("archived_at");
      text = A === "insert" ? `Added player ${d.name}` : A === "delete" ? `Deleted player ${d.name}` : archivedNow ? (r.new_data?.archived_at ? `Archived player ${d.name}` : `Restored player ${d.name}`) : `Edited player ${d.name}`;
      detail = archivedNow ? "" : ch;
    } else if (t === "parents") {
      text = A === "insert" ? `Added parent ${d.name}` : A === "delete" ? `Deleted parent ${d.name}` : `Edited parent ${d.name}`;
      detail = ch;
    } else if (t === "packages") {
      text = A === "insert" ? `Added package ${d.name}` : A === "delete" ? `Deleted package ${d.name}` : `Edited package ${d.name}`;
      detail = ch;
    } else if (t === "locations") {
      text = A === "insert" ? `Added location ${d.name}` : A === "delete" ? `Deleted location ${d.name}` : `Edited location ${d.name}`;
      detail = ch;
    } else if (t === "merchandise") {
      const nm = `${d.item || "item"}${d.size ? " " + displaySize(d.size) : ""}`;
      text = A === "insert" ? `Added merchandise ${nm}` : A === "delete" ? `Deleted merchandise ${nm}` : `Edited merchandise ${nm}`;
      detail = ch;
    } else if (t === "schedule_events") {
      text = `${A === "insert" ? "Added" : A === "delete" ? "Deleted" : "Edited"} the event ${d.title || ""}`;
      detail = `${(KINDS[d.kind] || KINDS.other).label}${d.start_date ? ", " + fmtDate(d.start_date) : ""}${d.end_date && d.end_date !== d.start_date ? " to " + fmtDate(d.end_date) : ""}`;
    } else if (t === "profiles") {
      text = A === "insert" ? `Invited ${d.username || "a new user"}` : `Edited the user ${d.username || ""}`;
      detail = d.email || "";
    } else if (t === "supply_orders") {
      text = A === "insert" ? `Placed order ${d.order_no}${d.supplier ? " with " + d.supplier : ""}` : A === "delete" ? `Deleted order ${d.order_no}` : (r.new_data?.closed_at && !r.old_data?.closed_at) ? `Closed order ${d.order_no}` : `Edited order ${d.order_no}`;
      detail = A === "insert" ? `${d.tracking_no ? "Tracking " + d.tracking_no : ""}${d.expected_date ? ", expected " + fmtDate(d.expected_date) : ""}` : "";
    } else if (t === "supply_jobs") {
      text = A === "insert" ? `Sent items to the printer${d.printer ? ", " + d.printer : ""}` : `${A === "delete" ? "Deleted" : "Edited"} a printer trip`;
      detail = d.expected_date ? `Expected back ${fmtDate(d.expected_date)}` : "";
    } else if (t === "supply_events") {
      const m = merch.find((x) => x.id === d.sku_id);
      const nm = m ? `${m.item}, ${displaySize(m.size)}` : "an item";
      const T = { receive_good_print: "Received for printing", receive_good_ready: "Received, added to On hand", receive_rejected: "Received damaged or wrong", send_print: "Sent to printer", return_print_good: "Back from printer, added to On hand", return_print_reject: "Back from printer, misprinted", print_writeoff: "Lost at the printer", customer_return_hold: "Customer return put on hold", hold_to_printer: "Sent held items back to printer", hold_to_stock: "Fixed items put back On hand", hold_writeoff: "Wrote off held items", hold_replacement: "Replacement expected from supplier" };
      text = `${T[d.type] || d.type}: ${nm}`;
      detail = `${d.qty} piece${Number(d.qty) === 1 ? "" : "s"}${d.event_date ? ", " + fmtDate(d.event_date) : ""}`;
    } else if (t === "supply_issues") {
      const m = merch.find((x) => x.id === d.sku_id);
      const nm = m ? `${m.item}, ${displaySize(m.size)}` : "an item";
      const K = { supplier_shortage: "Short delivery", supplier_reject: "Damaged or wrong from supplier", printer_shortage: "Printer shortage", printer_reject: "Misprint", customer_return: "Customer return" };
      text = A === "insert" ? `Issue opened, ${K[d.kind] || d.kind}: ${nm}` : r.new_data?.status === "resolved" ? `Issue resolved, ${K[d.kind] || d.kind}: ${nm}` : r.new_data?.status === "reported" && r.old_data?.status !== "reported" ? `Marked as reported, ${K[d.kind] || d.kind}: ${nm}` : `Updated issue, ${K[d.kind] || d.kind}: ${nm}`;
      detail = `${d.qty_original || d.qty} piece${Number(d.qty_original || d.qty) === 1 ? "" : "s"}${d.resolution ? ", " + d.resolution : ""}`;
    } else if (t === "refunds") {
      text = `Refund of ${money(d.amount)} to ${pn}`;
      detail = `${d.kind === "sale" ? "Merchandise" : "Package"}${d.reason ? ", " + d.reason : ""}${d.refund_date ? ", " + fmtDate(d.refund_date) : ""}`;
    } else if (t === "sale_returns") {
      const m = merch.find((x) => x.id === d.sku_id);
      text = `Return: ${m ? m.item + ", " + displaySize(m.size) : "an item"} x${d.qty}`;
      detail = `${d.resolution === "refund" ? "Cash refund" : "Replaced"}${d.reason ? ", " + d.reason : ""}${d.goes_to === "hold" ? ", put on hold" : ", back On hand"}`;
    } else {
      text = `${A} ${t}`;
    }
    return { text, detail };
  };

  const term = search.trim().toLowerCase();
  const shown = rows.map((r) => ({ r, ...describe(r) })).filter((x) => !term || (x.text + " " + x.detail + " " + (r_name(x.r))).toLowerCase().includes(term));
  function r_name(r) { return r.user_id ? profileName(r.user_id) : "Supabase"; }
  const who_ = (r) => (r.user_id ? profileName(r.user_id) : "Done in Supabase");

  const exportCSV = () => {
    const csv = [["Date/Time", "Who", "Action", "Type", "What happened", "Details"]];
    shown.forEach((x) => csv.push([fmtDateTimeCSV(x.r.created_at), who_(x.r), ACT_ACTION[x.r.action]?.label || x.r.action, ACT_TABLE_LABEL[x.r.table_name] || x.r.table_name, x.text, x.detail]));
    downloadCSV(`activity_log_${from}_to_${to}.csv`, csv);
  };

  return (
    <div>
      <h2 className="bam-display" style={{ fontSize: 21, marginBottom: 4 }}>Activity Log</h2>
      <div className="bam-sub" style={{ marginBottom: 16 }}>Every add, edit and delete, with who did it and when. Entries cannot be changed or removed.</div>
      <div className="bam-card" style={{ padding: 16, marginBottom: 16, display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>Dates</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" className="bam-input" style={{ width: 150 }} value={from} onChange={(e) => { setLimit(300); setFrom(e.target.value); }} />
            <span style={{ color: "var(--muted)", fontSize: 13 }}>to</span>
            <input type="date" className="bam-input" style={{ width: 150 }} value={to} onChange={(e) => { setLimit(300); setTo(e.target.value); }} />
          </div>
        </div>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>Who</div>
          <select className="bam-input" style={{ width: 160 }} value={who} onChange={(e) => { setLimit(300); setWho(e.target.value); }}>
            <option value="">Everyone</option>
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.username}</option>)}
          </select>
        </div>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>What</div>
          <select className="bam-input" style={{ width: 230 }} value={group} onChange={(e) => { setLimit(300); setGroup(e.target.value); }}>
            {ACT_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </div>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>Action</div>
          <select className="bam-input" style={{ width: 130 }} value={act} onChange={(e) => { setLimit(300); setAct(e.target.value); }}>
            <option value="">All</option>
            <option value="insert">Added</option>
            <option value="update">Edited</option>
            <option value="delete">Deleted</option>
          </select>
        </div>
        <div style={{ position: "relative", minWidth: 180 }}>
          <div className="bam-label" style={{ marginBottom: 6 }}>Search these results</div>
          <Search size={14} style={{ position: "absolute", left: 10, top: 34, color: "var(--muted)" }} />
          <input className="bam-input" style={{ paddingLeft: 30 }} placeholder="Player, item, name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button className="bam-btn bam-btn-ghost" style={{ marginLeft: "auto" }} onClick={exportCSV}><Download size={14} /> Export Data</button>
      </div>
      {err && <div style={{ color: "var(--maroon)", fontSize: 13, marginBottom: 12 }}>Could not load the log: {err}. If this is the first time, run migration_activity_log.sql in Supabase.</div>}
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Date and time</th><th>Who</th><th>Action</th><th>What happened</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={4} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>Loading…</td></tr> : shown.map((x) => {
              const a = ACT_ACTION[x.r.action] || { label: x.r.action, bg: "#F2F2F5", fg: "var(--muted)" };
              return (
                <tr key={x.r.id}>
                  <td style={{ whiteSpace: "nowrap", fontSize: 13 }}>{fmtDateTime(x.r.created_at)}</td>
                  <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{who_(x.r)}</td>
                  <td style={{ whiteSpace: "nowrap" }}><span className="bam-badge" style={{ background: a.bg, color: a.fg }}>{a.label}</span></td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{x.text}</div>
                    {x.detail && <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>{(ACT_TABLE_LABEL[x.r.table_name] || "") + (x.detail ? ": " : "")}{x.detail}</div>}
                  </td>
                </tr>
              );
            })}
            {!loading && shown.length === 0 && <tr><td colSpan={4} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No activity found for these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {!loading && rows.length >= limit && (
        <div style={{ textAlign: "center", marginTop: 14 }}><button className="bam-btn bam-btn-ghost" onClick={() => setLimit(limit + 300)}>Show more</button></div>
      )}
    </div>
  );
}

function HelpTab() {
  const [q, setQ] = useState("");
  const [view, setView] = useState("manual"); // manual | glossary | keywords
  const [open, setOpen] = useState(HELP_SECTIONS[0]?.title);
  const term = q.trim().toLowerCase();
  const matches = (sec) => !term || sec.title.toLowerCase().includes(term) || sec.blocks.some((b) => b.x.toLowerCase().includes(term));
  const shown = HELP_SECTIONS.filter(matches);
  const goTo = (title) => { setView("manual"); setQ(""); setOpen(title); setTimeout(() => { const el = document.getElementById("help-" + title); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50); };
  const tabBtn = (id, label) => (
    <button className="bam-btn" style={{ background: view === id ? "var(--navy)" : "#fff", color: view === id ? "#fff" : "var(--navy)", border: "1px solid var(--navy)" }} onClick={() => setView(id)}>{label}</button>
  );
  const links = (arr) => arr.map((t, i) => (
    <span key={t}>{i > 0 && " · "}<a style={{ color: "var(--blue)", cursor: "pointer", textDecoration: "underline" }} onClick={() => goTo(t)}>{t}</a></span>
  ));
  const gl = HELP_GLOSSARY.filter((g) => !term || g.term.toLowerCase().includes(term) || g.def.toLowerCase().includes(term));
  const kws = HELP_KEYWORDS.filter((k) => !term || k.k.toLowerCase().includes(term) || k.in.some((t) => t.toLowerCase().includes(term)));
  return (
    <div>
      <h2 className="bam-display" style={{ fontSize: 22, margin: "0 0 4px" }}>Help / Manual</h2>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>Step-by-step guides for every tab, a glossary of terms, and a keyword index that shows which topic to read.</div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>{tabBtn("manual", "Manual")}{tabBtn("glossary", "Glossary")}{tabBtn("keywords", "Keyword index")}</div>
      <div style={{ position: "relative", maxWidth: 420, marginBottom: 16 }}>
        <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: "var(--muted)" }} />
        <input className="bam-input" style={{ paddingLeft: 30 }} placeholder="Search (e.g. extend, discount, photo)…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {view === "manual" && shown.length === 0 && <div style={{ color: "var(--muted)", fontSize: 14 }}>Nothing matches "{q}".</div>}
      {view === "manual" && shown.map((sec) => {
        const isOpen = term ? true : open === sec.title;
        return (
          <div id={"help-" + sec.title} key={sec.title} className="bam-card" style={{ marginBottom: 10, padding: 0, overflow: "hidden" }}>
            <div onClick={() => setOpen(isOpen && !term ? null : sec.title)} style={{ padding: "12px 16px", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 700, color: "var(--maroon)", fontSize: 15 }}>
              <span>{sec.title}</span><span style={{ color: "var(--muted)", fontSize: 12 }}>{isOpen ? "▲" : "▼"}</span>
            </div>
            {isOpen && (
              <div style={{ padding: "0 16px 14px", fontSize: 14, lineHeight: 1.5, maxWidth: 820 }}>
                {sec.blocks.map((b, i) => {
                  if (b.t === "sub") return <div key={i} style={{ fontWeight: 700, color: "var(--navy)", margin: "12px 0 4px" }}>{b.x}</div>;
                  if (b.t === "step") return <div key={i} style={{ margin: "3px 0" }}><strong style={{ color: "var(--maroon)" }}>{b.n}</strong> {b.x}</div>;
                  if (b.t === "q") return <div key={i} style={{ fontWeight: 700, color: "var(--navy)", margin: "12px 0 2px" }}>{b.x}</div>;
                  return <div key={i} style={{ margin: "6px 0" }}>{b.x}</div>;
                })}
              </div>
            )}
          </div>
        );
      })}
      {view === "glossary" && (
        <div className="bam-card" style={{ padding: "6px 16px 14px", maxWidth: 820 }}>
          {gl.length === 0 && <div style={{ color: "var(--muted)", fontSize: 14, paddingTop: 10 }}>Nothing matches "{q}".</div>}
          {gl.map((g) => (
            <div key={g.term} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)", fontSize: 14 }}>
              <div style={{ fontWeight: 700, color: "var(--navy)" }}>{g.term}</div>
              <div style={{ margin: "2px 0" }}>{g.def}</div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>Found in: {links(g.in)}</div>
            </div>
          ))}
        </div>
      )}
      {view === "keywords" && (
        <div className="bam-card" style={{ padding: "6px 16px 14px", maxWidth: 820 }}>
          {kws.length === 0 && <div style={{ color: "var(--muted)", fontSize: 14, paddingTop: 10 }}>Nothing matches "{q}".</div>}
          {kws.map((k) => (
            <div key={k.k} style={{ padding: "7px 0", borderBottom: "1px solid var(--line)", fontSize: 14 }}>
              <strong style={{ color: "var(--maroon)" }}>{k.k}</strong>
              <span style={{ color: "var(--muted)" }}> : </span>{links(k.in)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* --------------------------- Extend expiry --------------------------- */
function ExtendExpiryModal({ enr, pkg, onClose, onSave }) {
  const nm = (enr.package_name || "").toLowerCase();
  const guess = nm.includes("flexible") ? "flexible" : nm.includes("unlimited") ? "unlimited" : "performance";
  const [type, setType] = useState(guess);
  const [newExpiry, setNewExpiry] = useState("");
  const [free, setFree] = useState(0);
  const [note, setNote] = useState("");
  const [paid, setPaid] = useState(false);
  const [amount, setAmount] = useState("");
  const [discount, setDiscount] = useState("");
  const [retro, setRetro] = useState([]);
  const [useRetro, setUseRetro] = useState(true);
  const [busy, setBusy] = useState(false);

  // Past attendance (training/match) that was saved with no package, inside the extended window
  useEffect(() => {
    if (!newExpiry || newExpiry <= enr.expiry_date) { setRetro([]); return; }
    (async () => {
      const { data } = await supabase.from("attendance").select("id,date,session_type")
        .eq("player_id", enr.player_id).is("enrollment_id", null).eq("no_credit", false)
        .in("session_type", ["training", "match"]).gte("date", enr.start_date).lte("date", newExpiry).order("date");
      setRetro(data || []);
    })();
  }, [newExpiry]);

  const submit = async () => {
    if (!newExpiry || newExpiry <= enr.expiry_date) { alert("Enter a new end date that is later than the current one (" + fmtDate(enr.expiry_date) + ")."); return; }
    if (!note.trim()) { alert("Please enter a note explaining why this extension was created."); return; }
    if (type === "flexible" && (Number(free) < 0 || isNaN(Number(free)))) { alert("Free sessions must be 0 or more."); return; }
    if (paid && Number(discount || 0) > Number(amount || 0)) { alert("Discount cannot be more than the amount."); return; }
    setBusy(true);
    await onSave({ type, newExpiry, freeSessions: free, note: note.trim(), paymentRequired: paid, amount, discount, retroRecords: useRetro ? retro : [] });
    setBusy(false);
  };
  const net = Math.max(0, (Number(amount) || 0) - (Number(discount) || 0));
  return (
    <Modal title={`Extended expiry: ${enr.package_name}`} onClose={onClose}>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>
        Current: {fmtDate(enr.start_date)} → <strong>{fmtDate(enr.expiry_date)}</strong> · {enr.credits !== null ? `${enr.credits_remaining}/${enr.credits} credits left` : "Unlimited"}
      </div>
      <label className="bam-label">Extension for</label>
      <select className="bam-input" style={{ marginBottom: 12 }} value={type} onChange={(e) => setType(e.target.value)}>
        <option value="performance">1. Performance package</option>
        <option value="flexible">2. Flexible package</option>
        <option value="unlimited">3. Unlimited package</option>
      </select>
      <label className="bam-label">New end date</label>
      <input type="date" className="bam-input" style={{ marginBottom: 12 }} value={newExpiry} onChange={(e) => setNewExpiry(e.target.value)} />
      {type === "flexible" && (
        <>
          <label className="bam-label">Free sessions to add</label>
          <input type="number" min="0" className="bam-input" style={{ marginBottom: 12 }} value={free} onChange={(e) => setFree(e.target.value)} />
        </>
      )}
      <label className="bam-label">Notes: why is this extension being given?</label>
      <textarea className="bam-input" rows={3} style={{ marginBottom: 12 }} placeholder="e.g. Player was injured for 6 weeks" value={note} onChange={(e) => setNote(e.target.value)} />
      <label className="bam-label">Payment</label>
      <select className="bam-input" style={{ marginBottom: 12 }} value={paid ? "yes" : "no"} onChange={(e) => setPaid(e.target.value === "yes")}>
        <option value="no">No payment required</option>
        <option value="yes">With payment</option>
      </select>
      {paid && (
        <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
          <div style={{ flex: 1 }}><label className="bam-label">Amount (₱)</label><input type="number" min="0" className="bam-input" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div style={{ flex: 1 }}><DiscountField label="Discount" base={Number(amount) || 0} onChange={setDiscount} /></div>
        </div>
      )}
      {paid && <div style={{ fontSize: 13, marginBottom: 12 }}>Amount to collect: <strong>{fmtMoney(net)}</strong>, recorded in Enrollment today.</div>}
      {retro.length > 0 && (
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, background: "#E9EFF9", padding: 10, borderRadius: 6, marginBottom: 12 }}>
          <input type="checkbox" checked={useRetro} onChange={(e) => setUseRetro(e.target.checked)} style={{ marginTop: 3 }} />
          <span>This player has <strong>{retro.length}</strong> past attendance record(s) saved with no package/credit up to the new end date. Apply them to this package{enr.credits !== null ? " (deducts credits, oldest first, while credits last)" : ""}?</span>
        </label>
      )}
      <div style={{ fontSize: 12, color: "#9494AA", marginBottom: 12 }}>Payment due dates for remaining terms do not change.</div>
      <button className="bam-btn bam-btn-primary" disabled={busy} style={{ width: "100%", justifyContent: "center" }} onClick={submit}>{busy ? "Saving…" : "Save extension"}</button>
    </Modal>
  );
}

/* --------------------------- Attendance % report (scoped queries, quick view) --------------------------- */
function AttendanceReportModal({ player, onClose }) {
  const [coverageFrom, setCoverageFrom] = useState(() => todayStr().slice(0, 4) + "-01-01");
  const [coverageTo, setCoverageTo] = useState(todayStr());
  const [monthsMap, setMonthsMap] = useState({});
  const [loaded, setLoadedR] = useState(false);

  useEffect(() => {
    (async () => {
      setLoadedR(false);
      const [clubWide, mine] = await Promise.all([
        supabase.from("attendance").select("date").eq("session_type", "training").gte("date", coverageFrom).lte("date", coverageTo),
        supabase.from("attendance").select("date").eq("session_type", "training").eq("player_id", player.id).gte("date", coverageFrom).lte("date", coverageTo),
      ]);
      const map = {};
      (clubWide.data || []).forEach((a) => { const k = a.date.slice(0, 7); if (!map[k]) map[k] = { all: new Set(), mine: new Set() }; map[k].all.add(a.date); });
      (mine.data || []).forEach((a) => { const k = a.date.slice(0, 7); if (!map[k]) map[k] = { all: new Set(), mine: new Set() }; map[k].mine.add(a.date); });
      setMonthsMap(map);
      setLoadedR(true);
    })();
  }, [player.id, coverageFrom, coverageTo]);

  const months = Object.keys(monthsMap).sort().reverse();
  let totalAll = 0, totalMine = 0;
  months.forEach((k) => { totalAll += monthsMap[k].all.size; totalMine += monthsMap[k].mine.size; });
  const overallPct = totalAll ? Math.round((totalMine / totalAll) * 100) : 0;

  return (
    <Modal title={`Attendance Report: ${player.name}`} onClose={onClose} wide>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: "var(--muted)" }}>Coverage</span>
        <input type="date" className="bam-input" style={{ width: 150 }} value={coverageFrom} onChange={(e) => setCoverageFrom(e.target.value)} />
        <span style={{ fontSize: 12, color: "var(--muted)" }}>to</span>
        <input type="date" className="bam-input" style={{ width: 150 }} value={coverageTo} onChange={(e) => setCoverageTo(e.target.value)} />
      </div>
      {!loaded ? <p style={{ color: "#9494AA" }}>Loading…</p> : (
        <>
          <div className="bam-card" style={{ padding: 14, marginBottom: 14, background: "#E9EFF9" }}>
            <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Training attendance in this range</div>
            <div className="bam-display" style={{ fontSize: 22 }}>{overallPct}%</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{totalMine} of {totalAll} training days</div>
          </div>
          <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th>Month</th><th>Training Days Held</th><th>Days Attended</th><th>Attendance %</th></tr></thead>
            <tbody>
              {months.map((k) => {
                const { all, mine } = monthsMap[k]; const pct = all.size ? Math.round((mine.size / all.size) * 100) : 0;
                return (<tr key={k}><td>{monthLabel(k)}</td><td>{all.size}</td><td>{mine.size}</td><td style={{ fontWeight: 700, color: pct >= 75 ? "var(--blue)" : pct >= 50 ? "var(--navy)" : "var(--red)" }}>{pct}%</td></tr>);
              })}
              {months.length === 0 && <tr><td colSpan={4} style={{ textAlign: "center", color: "#9494AA", padding: 20 }}>No training attendance logged in this range.</td></tr>}
            </tbody>
          </table>
          <p style={{ fontSize: 11, color: "#9494AA", marginTop: 10 }}>This is a quick view. The full attendance-% figure is already included in the Players tab's Export Data file.</p>
        </>
      )}
    </Modal>
  );
}

/* --------------------------------- Parents --------------------------------- */
function ParentsTab({ parents, players, onAdd, onEdit, onDelete }) {
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState(null);
  const kidsOf = (pa) => players.filter((p) => p.parent_id === pa.id || p.parent2_id === pa.id);
  const filtered = parents.filter((pa) => pa.name.toLowerCase().includes(search.toLowerCase()) || (pa.phone || "").includes(search) || (pa.email || "").toLowerCase().includes(search.toLowerCase()));
  const exportCSV = () => {
    const rows = [["Name", "Parent or Guardian", "Phone", "Email", "Players"]];
    filtered.forEach((pa) => { const kids = kidsOf(pa).map((k) => k.name).join("; "); rows.push([pa.name, pa.relationship || "Parent", pa.phone || "", pa.email || "", kids]); });
    downloadCSV("parents.csv", rows);
  };
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Parents</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ position: "relative" }}>
            <Search size={14} style={{ position: "absolute", left: 9, top: 10, color: "#9494AA" }} />
            <input className="bam-input" style={{ paddingLeft: 28, width: 190 }} placeholder="Search parents" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className="bam-btn bam-btn-ghost" onClick={exportCSV}><Download size={14} /> Export Data</button>
          <button className="bam-btn bam-btn-primary" onClick={onAdd}><Plus size={15} /> Add Parent</button>
        </div>
      </div>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Name</th><th>Parent or guardian</th><th>Phone</th><th>Email</th><th>Players</th><th></th></tr></thead>
          <tbody>
            {filtered.map((pa) => {
              const kids = kidsOf(pa);
              return (
                <tr key={pa.id} style={{ cursor: "pointer" }} onClick={() => setDetail(pa)}>
                  <td style={{ fontWeight: 600 }}>{pa.name}</td>
                  <td>{pa.relationship || "Parent"}</td>
                  <td>{pa.phone || <span style={{ color: "var(--red)" }}>Missing</span>}</td>
                  <td style={{ color: "var(--muted)" }}>{pa.email || ""}</td>
                  <td>{kids.length === 0 ? <span style={{ color: "#9494AA" }}>None linked</span> : kids.map((k) => k.name).join(", ")}</td>
                  <td onClick={(e) => e.stopPropagation()}><div style={{ display: "flex", gap: 6 }}>
                    <button title="Edit" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => onEdit(pa)}><Pencil size={13} /></button>
                    <button title="Delete" className="bam-btn bam-btn-danger" style={{ padding: 6 }} onClick={() => onDelete(pa.id)}><Trash2 size={13} /></button>
                  </div></td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No parents found.</td></tr>}
          </tbody>
        </table>
      </div>
      {detail && <ParentDetailModal parent={detail} kids={kidsOf(detail)} onClose={() => setDetail(null)} onEdit={() => { const d = detail; setDetail(null); onEdit(d); }} />}
    </div>
  );
}

/* -------------------------------- Attendance (month-scoped) -------------------------------- */
function AttendanceTab({ players, allPlayers, enrollments, packages, locations, user, onDataChanged }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });
  const [monthAttendance, setMonthAttendance] = useState([]);
  const [dayModalDate, setDayModalDate] = useState(null);
  const year = cursor.getFullYear(), month = cursor.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const monthLabelStr = cursor.toLocaleDateString("en-PH", { month: "long", year: "numeric" });
  const today = todayStr();
  const monthStart = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const monthEnd = `${year}-${String(month + 1).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  const enabledLocations = locations.filter((l) => l.enabled).sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99));
  const [exportFrom, setExportFrom] = useState(monthStart);
  const [exportTo, setExportTo] = useState(monthEnd);
  const [exporting, setExporting] = useState(false);

  const loadMonth = async () => {
    const { data } = await supabase.from("attendance").select("date, session_type, location_id, session_no, camp_package_id, special_program_package_id").gte("date", monthStart).lte("date", monthEnd);
    setMonthAttendance(data || []);
  };
  useEffect(() => { loadMonth(); }, [year, month]);

  // Camps/programs active at any point in the visible month, for the legend
  const campsThisMonth = [];
  const programsThisMonth = [];
  { const seenCamp = new Set(), seenProg = new Set();
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      campsActiveOn(packages, ds).forEach((c) => { if (!seenCamp.has(c.id)) { seenCamp.add(c.id); campsThisMonth.push(c); } });
      specialProgramsActiveOn(packages, enrollments, ds).forEach((p) => { if (!seenProg.has(p.id)) { seenProg.add(p.id); programsThisMonth.push(p); } });
    }
  }

  const linesFor = (day) => {
    const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayRecords = monthAttendance.filter((a) => a.date === ds);
    const lines = [];
    enabledLocations.forEach((loc, i) => {
      const c = locationColor(i);
      const recs = dayRecords.filter((a) => a.session_type === "training" && a.location_id === loc.id);
      const n = recs.length;
      const maxNo = Math.max(locSessions(loc), ...recs.map((a) => a.session_no || 1));
      const parts = maxNo > 1 ? Array.from({ length: maxNo }, (_, k) => ({ name: sessionName(k + 1), n: recs.filter((a) => (a.session_no || 1) === k + 1).length })) : null;
      if (n > 0) lines.push({ label: loc.name, count: n, color: c.fg, tint: c.bg, parts });
    });
    campsActiveOn(packages, ds).forEach((camp, i) => {
      const n = dayRecords.filter((a) => a.session_type === "camp" && a.camp_package_id === camp.id).length;
      if (n > 0) lines.push({ label: camp.name, count: n, color: campColor(i).fg, tint: campColor(i).bg });
    });
    specialProgramsActiveOn(packages, enrollments, ds).forEach((prog, i) => {
      const n = dayRecords.filter((a) => a.session_type === "special_program" && a.special_program_package_id === prog.id).length;
      if (n > 0) lines.push({ label: prog.name, count: n, color: programColor(i).fg, tint: programColor(i).bg });
    });
    const matchCount = dayRecords.filter((a) => a.session_type === "match").length;
    if (matchCount > 0) lines.push({ label: "Match day", count: matchCount, color: "var(--maroon)", tint: "#FBEAE9" });
    return lines;
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const { data } = await supabase.from("attendance").select("*").gte("date", exportFrom).lte("date", exportTo);
      const rows = data || [];
      const grouped = {};
      rows.forEach((a) => {
        const key = a.player_id + "|" + a.date;
        if (!grouped[key]) grouped[key] = { player_id: a.player_id, date: a.date, flags: new Set() };
        if (a.session_type === "training") grouped[key].flags.add(`loc:${a.location_id}:${a.session_no || 1}`);
        else if (a.session_type === "match") grouped[key].flags.add("match");
        else if (a.session_type === "camp") grouped[key].flags.add(`camp:${a.camp_package_id}`);
        else if (a.session_type === "special_program") grouped[key].flags.add(`prog:${a.special_program_package_id}`);
      });
      const locIds = new Set(rows.filter((r) => r.session_type === "training").map((r) => r.location_id));
      const campIds = new Set(rows.filter((r) => r.session_type === "camp").map((r) => r.camp_package_id));
      const progIds = new Set(rows.filter((r) => r.session_type === "special_program").map((r) => r.special_program_package_id));
      const hasMatch = rows.some((r) => r.session_type === "match");

      const locCols = [];
      locations.filter((l) => locIds.has(l.id)).sort((a, b) => (a.sort_order ?? 99) - (b.sort_order ?? 99)).forEach((l) => {
        const nums = new Set(rows.filter((r) => r.session_type === "training" && r.location_id === l.id).map((r) => r.session_no || 1));
        const maxNo = Math.max(locSessions(l), ...nums);
        for (let n = 1; n <= maxNo; n++) {
          if (maxNo === 1) locCols.push({ key: `loc:${l.id}:1`, header: `Training Session ${l.name}` });
          else locCols.push({ key: `loc:${l.id}:${n}`, header: `Training Session ${l.name}, ${sessionName(n)}` });
        }
      });
      const campCols = packages.filter((p) => p.category === "camp" && campIds.has(p.id)).map((p) => ({ key: `camp:${p.id}`, header: p.name }));
      const progCols = packages.filter((p) => p.category === "special_program" && progIds.has(p.id)).map((p) => ({ key: `prog:${p.id}`, header: p.name }));
      const cols = [...locCols, ...campCols, ...progCols, ...(hasMatch ? [{ key: "match", header: "Match Day" }] : [])];

      const csvRows = [["Date", "Player Name", "Nickname", "Birthday", ...cols.map((c) => c.header)]];
      Object.values(grouped)
        .sort((a, b) => a.date.localeCompare(b.date) || a.player_id.localeCompare(b.player_id))
        .forEach((g) => {
          const player = (allPlayers || players).find((p) => p.id === g.player_id);
          if (!player) return;
          csvRows.push([g.date, player.name, player.nickname || "", fmtDOB(player.birth_date), ...cols.map((c) => (g.flags.has(c.key) ? "Yes" : ""))]);
        });
      downloadCSV(`attendance_${exportFrom}_to_${exportTo}.csv`, csvRows);
    } finally {
      setExporting(false);
    }
  };

  const legendRow = (label, color) => (
    <div key={label} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>
      <span style={{ width: 9, height: 9, borderRadius: 3, background: color, display: "inline-block", flexShrink: 0 }} /> {label}
    </div>
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Attendance Calendar</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button title="Previous month" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => setCursor(new Date(year, month - 1, 1))}><ChevronLeft size={15} /></button>
          <span style={{ fontWeight: 700, minWidth: 150, textAlign: "center" }}>{monthLabelStr}</span>
          <button title="Next month" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => setCursor(new Date(year, month + 1, 1))}><ChevronRight size={15} /></button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8, marginBottom: 6 }}>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} style={{ fontSize: 12, fontWeight: 500, color: d === "Sat" || d === "Sun" ? "var(--ink)" : "var(--muted)", textAlign: "center" }}>{d}</div>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 8 }}>
        {cells.map((day, i) => {
          if (!day) return <div key={i} />;
          const ds = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const lines = linesFor(day);
          return (
            <div key={i} className={"bam-day" + (ds === today ? " today" : "") + (i % 7 >= 5 ? " weekend" : "")} onClick={() => setDayModalDate(ds)}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{day}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 6 }}>
                {lines.map((l) => (
                  <div key={l.label} style={{ marginTop: 4, border: `1px solid ${l.color}33`, background: l.tint || "#F6F7FB", borderRadius: 6, padding: "3px 6px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6, fontSize: 10, fontWeight: 700, color: l.color }}>
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{l.label}</span><span>{l.count}</span>
                    </div>
                    {l.parts && l.parts.map((pt) => (
                      <div key={pt.name} style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, color: "var(--muted)" }}><span>{pt.name}</span><span>{pt.n}</span></div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, marginTop: 18, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 260px" }}>
          <p style={{ fontSize: 12, color: "#9494AA", margin: "0 0 10px" }}>Click any day to mark players present.</p>
          {enabledLocations.map((loc, i) => legendRow(`Training Session ${loc.name}`, locationColor(i).fg))}
          {campsThisMonth.map((camp, i) => legendRow(camp.name, campColor(i).fg))}
          {programsThisMonth.map((prog, i) => legendRow(prog.name, programColor(i).fg))}
          {legendRow("Match Day", "var(--maroon)")}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          <div className="bam-label" style={{ marginBottom: 0 }}>Export coverage</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" className="bam-input" style={{ width: 150 }} value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
            <span style={{ color: "var(--muted)", fontSize: 13 }}>to</span>
            <input type="date" className="bam-input" style={{ width: 150 }} value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
          </div>
          <button className="bam-btn bam-btn-ghost" disabled={exporting} onClick={exportData}><Download size={14} /> {exporting ? "Preparing…" : "Export Data"}</button>
        </div>
      </div>

      {dayModalDate && (
        <DayModal date={dayModalDate} players={players} enrollments={enrollments} packages={packages} locations={enabledLocations} user={user}
          onClose={() => setDayModalDate(null)}
          onChanged={async () => { await loadMonth(); await onDataChanged(); }} />
      )}
    </div>
  );
}

function DayModal({ date, players, enrollments, packages, locations, user, onClose, onChanged }) {
  const [noCreditSet, setNoCreditSet] = useState(new Set()); // keys: `${playerId}:${colKey}`
  const [records, setRecords] = useState([]);
  const [loadingDay, setLoadingDay] = useState(true);
  const [busyKey, setBusyKey] = useState(null); // prevents double-click while a write is in flight
  const [search, setSearch] = useState("");
  const rowRefs = useRef({});
  const activeCamps = campsActiveOn(packages, date);
  const activePrograms = specialProgramsActiveOn(packages, enrollments, date);

  const loadDay = async () => {
    const { data } = await supabase.from("attendance").select("*").eq("date", date);
    setRecords(data || []);
    setLoadingDay(false);
  };
  useEffect(() => { loadDay(); }, [date]);

  // colKey identifies a column: "training:<locationId>" | "match" | "camp:<packageId>" | "program:<packageId>"
  const recordFor = (playerId, colKey) => records.find((r) => {
    if (r.player_id !== playerId) return false;
    if (colKey === "match") return r.session_type === "match";
    if (colKey.startsWith("training:")) { const t = parseTraining(colKey); return r.session_type === "training" && r.location_id === t.locId && (r.session_no || 1) === t.n; }
    if (colKey.startsWith("camp:")) return r.session_type === "camp" && r.camp_package_id === colKey.slice(5);
    if (colKey.startsWith("program:")) return r.session_type === "special_program" && r.special_program_package_id === colKey.slice(8);
    return false;
  });
  const toggleNoCredit = (playerId, colKey) => setNoCreditSet((prev) => { const key = `${playerId}:${colKey}`; const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; });
  const countFor = (colKey) => records.filter((r) => {
    if (colKey === "match") return r.session_type === "match";
    if (colKey.startsWith("training:")) { const t = parseTraining(colKey); return r.session_type === "training" && r.location_id === t.locId && (r.session_no || 1) === t.n; }
    if (colKey.startsWith("camp:")) return r.session_type === "camp" && r.camp_package_id === colKey.slice(5);
    if (colKey.startsWith("program:")) return r.session_type === "special_program" && r.special_program_package_id === colKey.slice(8);
    return false;
  }).length;

  // Why a player would not get a credit on this date (null = fine)
  const creditProblem = (playerId) => {
    if (nonCampActiveEnrollmentFor(enrollments, packages, playerId, date)) return null;
    const mine = enrollments.filter((e) => e.player_id === playerId).filter((e) => { const p = packages.find((pk) => pk.id === e.package_id); return !p || (p.category !== "camp" && p.category !== "special_program"); });
    if (mine.length === 0) return "has no package.";
    if (mine.some((e) => e.start_date <= date && e.credits !== null && e.credits_remaining <= 0 && daysBetween(date, e.expiry_date) >= 0)) return "has NO CREDITS LEFT on their package.";
    const latest = [...mine].sort((a, b) => b.expiry_date.localeCompare(a.expiry_date))[0];
    if (latest.start_date > date) return "has no package that was active on this date.";
    return `package EXPIRED on ${fmtDate(latest.expiry_date)}.`;
  };
  const handleToggle = async (playerId, colKey, existing) => {
    const sameDayTraining = records.some((r) => r.player_id === playerId && r.session_type === "training");
    if (!existing && (colKey === "match" || (colKey.startsWith("training:") && !sameDayTraining)) && !noCreditSet.has(`${playerId}:${colKey}`)) {
      const problem = creditProblem(playerId);
      if (problem) {
        const pl = players.find((p) => p.id === playerId);
        if (!confirm(`${pl ? pl.name : "This player"} ${problem}\n\nNo credit will be deducted. Mark present anyway?\n\n(Tip: if the package was extended, use "Extend expiry" on the player's page first.)`)) return;
      }
    }
    setBusyKey(`${playerId}:${colKey}`);
    try {
      if (existing) {
        if (existing.enrollment_id && !existing.shared_credit) {
          // This record holds the day's credit. If another session today shares it, pass the credit on; otherwise refund it.
          const other = existing.session_type === "training" ? records.find((r) => r.id !== existing.id && r.player_id === playerId && r.session_type === "training" && r.shared_credit) : null;
          if (other) {
            await supabase.from("attendance").update({ shared_credit: false }).eq("id", other.id);
          } else {
            const enr = enrollments.find((e) => e.id === existing.enrollment_id);
            if (enr && enr.credits !== null) await supabase.from("enrollments").update({ credits_remaining: enr.credits_remaining + 1 }).eq("id", enr.id);
          }
        }
        await supabase.from("attendance").delete().eq("id", existing.id);
      } else if (colKey === "match") {
        const noCredit = noCreditSet.has(`${playerId}:match`);
        let enrollmentId = null;
        if (!noCredit) {
          const enr = nonCampActiveEnrollmentFor(enrollments, packages, playerId, date);
          if (enr) { enrollmentId = enr.id; if (enr.credits !== null) await supabase.from("enrollments").update({ credits_remaining: enr.credits_remaining - 1 }).eq("id", enr.id); }
        }
        await supabase.from("attendance").insert({ player_id: playerId, date, session_type: "match", enrollment_id: enrollmentId, no_credit: noCredit, created_by: user.id });
      } else if (colKey.startsWith("training:")) {
        const { locId: locationId, n: sessionNo } = parseTraining(colKey);
        const noCredit = noCreditSet.has(`${playerId}:${colKey}`);
        let enrollmentId = null;
        let shared = false;
        if (!noCredit) {
          // One credit per day: a 2nd session the same day shares the credit already taken
          const holder = records.find((r) => r.player_id === playerId && r.session_type === "training" && !r.no_credit && !r.shared_credit && r.enrollment_id);
          if (holder) { enrollmentId = holder.enrollment_id; shared = true; }
          else {
            const enr = nonCampActiveEnrollmentFor(enrollments, packages, playerId, date);
            if (enr) { enrollmentId = enr.id; if (enr.credits !== null) await supabase.from("enrollments").update({ credits_remaining: enr.credits_remaining - 1 }).eq("id", enr.id); }
          }
        }
        await supabase.from("attendance").insert({ player_id: playerId, date, session_type: "training", location_id: locationId, session_no: sessionNo, shared_credit: shared, enrollment_id: enrollmentId, no_credit: noCredit, created_by: user.id });
      } else if (colKey.startsWith("camp:")) {
        const campPackageId = colKey.slice(5);
        const campEnr = campEnrollmentFor(enrollments, playerId, campPackageId);
        if (!campEnr) return; // not enrolled, button should be disabled anyway
        await supabase.from("attendance").insert({ player_id: playerId, date, session_type: "camp", camp_package_id: campPackageId, enrollment_id: campEnr.id, no_credit: false, created_by: user.id });
      } else if (colKey.startsWith("program:")) {
        const programPackageId = colKey.slice(8);
        const progEnr = programEnrollmentFor(enrollments, playerId, programPackageId, date);
        if (!progEnr) return; // not enrolled, button should be disabled anyway
        if (progEnr.credits !== null) await supabase.from("enrollments").update({ credits_remaining: progEnr.credits_remaining - 1 }).eq("id", progEnr.id);
        await supabase.from("attendance").insert({ player_id: playerId, date, session_type: "special_program", special_program_package_id: programPackageId, enrollment_id: progEnr.id, no_credit: false, created_by: user.id });
      }
      await loadDay();
      await onChanged();
    } finally {
      setBusyKey(null);
    }
  };

  const countBlock = (label, count, color) => (
    <div style={{ textAlign: "center", minWidth: 100 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color, textTransform: "uppercase", letterSpacing: ".03em" }}>{label}</div>
      <div className="bam-display" style={{ fontSize: 20, color }}>{count}</div>
      <div style={{ fontSize: 10, color: "var(--muted)" }}>present</div>
    </div>
  );

  const columns = [
    ...locations.flatMap((loc, i) => {
      const maxNo = Math.max(locSessions(loc), ...records.filter((r) => r.session_type === "training" && r.location_id === loc.id).map((r) => r.session_no || 1));
      return Array.from({ length: maxNo }, (_, k) => ({ locId: maxNo > 1 ? loc.id : null, locName: loc.name, tint: locationColor(i).bg, key: `training:${loc.id}:${k + 1}`, label: maxNo > 1 ? `${loc.name}: ${sessionName(k + 1)}` : `Training Session ${loc.name}`, group: "Training Session", color: locationColor(i).fg }));
    }),
    { key: "match", label: "Match Day", group: "Match Day", color: "var(--maroon)" },
    ...activeCamps.map((camp, i) => ({ key: `camp:${camp.id}`, label: camp.name, group: "Camps", color: campColor(i).fg })),
    ...activePrograms.map((prog, i) => ({ key: `program:${prog.id}`, label: prog.name, group: "Special Programs", color: programColor(i).fg })),
  ];

  const LEFT_W = 210;
  const COL_W = 128;
  const [hScrolled, setHScrolled] = useState(false);
  const colGroups = [];
  columns.forEach((col) => {
    const last = colGroups[colGroups.length - 1];
    if (col.locId && last && last.locId === col.locId) last.cols.push(col);
    else colGroups.push({ key: col.key, locId: col.locId, locName: col.locName, tint: col.tint, cols: [col] });
  });
  const grp = (g, children, header) => (g.cols.length > 1
    ? <div key={g.key} style={{ display: "flex", gap: 10, background: g.tint, borderRadius: 10, flexShrink: 0, padding: "6px 8px", margin: "-6px 0" }}>{children}</div>
    : <div key={g.key} style={{ display: "contents" }}>{children}</div>);
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const clickSort = (key) => { if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc")); else { setSortKey(key); setSortDir("asc"); } };
  const sortArrow = (key) => (sortKey === key ? (sortDir === "asc" ? " ▲" : " ▼") : "");
  const isMatch = (p) => search.trim() && (p.name.toLowerCase().includes(search.trim().toLowerCase()) || (p.nickname || "").toLowerCase().includes(search.trim().toLowerCase()));
  const sortedPlayers = [...players].sort((a, b) => {
    let av, bv;
    if (sortKey === "birthDate") { av = a.birth_date || ""; bv = b.birth_date || ""; }
    else { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
    if (av < bv) return sortDir === "asc" ? -1 : 1;
    if (av > bv) return sortDir === "asc" ? 1 : -1;
    return 0;
  });
  useEffect(() => {
    if (!search.trim()) return;
    const firstMatch = sortedPlayers.find(isMatch);
    if (firstMatch && rowRefs.current[firstMatch.id]) {
      rowRefs.current[firstMatch.id].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [search]);

  return (
    <Modal title={`Attendance · ${fmtDate(date)}`} onClose={onClose} size="xl">
      <div style={{ position: "relative", minWidth: 220, maxWidth: 320, marginBottom: 12 }}>
        <Search size={14} style={{ position: "absolute", left: 9, top: 10, color: "#9494AA" }} />
        <input className="bam-input" style={{ paddingLeft: 28 }} placeholder="Search player…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div style={{ overflow: "auto", maxHeight: "68vh" }} className="bam-scroll" onScroll={(e) => { const v = e.currentTarget.scrollLeft > 4; if (v !== hScrolled) setHScrolled(v); }}>
        <div style={{ minWidth: LEFT_W + 10 + 90 + 10 + 100 + 10 + columns.length * (COL_W + 10) + colGroups.filter((g) => g.cols.length > 1).length * 16 + 20, paddingTop: 8 }}>
          <div style={{ position: "sticky", top: 0, zIndex: 6, background: "#fff", paddingBottom: 8 }}>
            {/* Summary: sits above each location column */}
            <div style={{ display: "flex", alignItems: "stretch", gap: 10, marginBottom: 12 }}>
              <div style={{ width: LEFT_W, flexShrink: 0, position: "sticky", left: 0, zIndex: 7, background: "#fff" }} />
              <div style={{ width: 90, flexShrink: 0 }} />
              <div style={{ width: 100, flexShrink: 0 }} />
              {colGroups.map((g) => {
                const first = g.cols[0];
                const widthPx = g.cols.length * COL_W + (g.cols.length - 1) * 10 + (g.cols.length > 1 ? 16 : 0);
                if (g.cols.length > 1) {
                  const recs = records.filter((r) => r.session_type === "training" && r.location_id === g.locId);
                  const distinct = new Set(recs.map((r) => r.player_id)).size;
                  const blk = (label, n, sub) => (
                    <div key={label} style={{ flex: 1, textAlign: "center" }}>
                      <div style={{ fontSize: 11, color: "var(--muted)", height: 15 }}>{label}</div>
                      <div style={{ fontSize: 19, fontWeight: 500, color: first.color, height: 26, lineHeight: "26px" }}>{n}</div>
                      <div style={{ fontSize: 10.5, color: "var(--muted)", height: 14 }}>{sub || "\u00a0"}</div>
                    </div>
                  );
                  return (
                    <div key={g.key} style={{ width: widthPx, flexShrink: 0, boxSizing: "border-box", background: g.tint, border: "1px solid var(--line)", borderTop: `3px solid ${first.color}`, borderRadius: 10, padding: "6px 8px 8px" }}>
                      <div style={{ fontSize: 12, fontWeight: 500, color: first.color, textAlign: "center", height: 17, marginBottom: 2 }}>{g.locName}</div>
                      <div style={{ display: "flex", gap: 6 }}>
                        {g.cols.map((c, k) => blk(sessionName(k + 1), countFor(c.key)))}
                        {blk("Total", recs.length, distinct !== recs.length ? `${distinct} players` : "")}
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={g.key} style={{ width: COL_W, flexShrink: 0, boxSizing: "border-box", border: "1px solid var(--line)", borderTop: `3px solid ${first.color}`, borderRadius: 10, padding: "6px 8px 8px", textAlign: "center" }}>
                    <div style={{ fontSize: 12, fontWeight: 500, color: first.color, height: 17, marginBottom: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{first.locName || first.label}</div>
                    <div style={{ fontSize: 11, color: "var(--muted)", height: 15 }}>Present</div>
                    <div style={{ fontSize: 19, fontWeight: 500, color: first.color, height: 26, lineHeight: "26px" }}>{countFor(first.key)}</div>
                    <div style={{ fontSize: 10.5, color: "var(--muted)", height: 14 }}>{"\u00a0"}</div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 0 2px", fontSize: 11, fontWeight: 500, color: "var(--muted)" }}>
              <div style={{ width: LEFT_W, flexShrink: 0, position: "sticky", left: 0, zIndex: 7, background: "#fff", display: "flex", alignItems: "center", alignSelf: "stretch", gap: 10, boxSizing: "border-box", cursor: "pointer", margin: "-8px 0 -8px", padding: "8px 0 8px 4px" }} onClick={() => clickSort("name")}>
                <div style={{ width: 32, flexShrink: 0 }} />Player{sortArrow("name")}
              </div>
              <div style={{ width: 90, flexShrink: 0 }}>Nickname</div>
              <div style={{ width: 100, flexShrink: 0, cursor: "pointer" }} onClick={() => clickSort("birthDate")}>Birthday{sortArrow("birthDate")}</div>
              {colGroups.map((g) => grp(g, g.cols.map((col) => <div key={col.key} style={{ width: COL_W, textAlign: "center", flexShrink: 0 }}>{col.label}</div>), true))}
            </div>
          </div>
          {loadingDay ? <p style={{ color: "#9494AA" }}>Loading…</p> : (
            <div>
              {sortedPlayers.map((p) => {
                const enr = nonCampActiveEnrollmentFor(enrollments, packages, p.id, date);
                const matched = isMatch(p);
                return (
                  <div key={p.id} ref={(el) => { rowRefs.current[p.id] = el; }} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 4px", borderBottom: "1px solid var(--line)", background: matched ? "#FFF6DC" : "#fff", borderRadius: matched ? 6 : 0, transition: "background .2s ease" }}>
                    <div style={{ width: LEFT_W, flexShrink: 0, position: "sticky", left: 0, zIndex: 5, background: matched ? "#FFF6DC" : "#fff", display: "flex", alignItems: "center", alignSelf: "stretch", gap: 10, boxSizing: "border-box", boxShadow: hScrolled ? "6px 0 6px -6px rgba(24,23,51,.25)" : "none", margin: "-6px 0 -6px -4px", padding: "6px 4px 6px 8px" }}>
                      <div style={{ width: 32, flexShrink: 0 }}><Avatar player={p} size={32} /></div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 500, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</div>
                        <div style={{ fontSize: 11, color: enr ? "var(--muted)" : "var(--red)" }}>{enr ? `${enr.package_name} · ${enr.credits !== null ? enr.credits_remaining + " credits left" : "unlimited"}` : "No active package"}</div>
                      </div>
                    </div>
                    <div style={{ width: 90, flexShrink: 0, fontSize: 12, color: "var(--muted)" }}>{p.nickname || ""}</div>
                    <div style={{ width: 100, flexShrink: 0, fontSize: 12, color: "var(--muted)" }}>{fmtDOB(p.birth_date)}</div>
                    {colGroups.map((g) => grp(g, g.cols.map((col) => {
                      const isCampCol = col.key.startsWith("camp:");
                      const isProgramCol = col.key.startsWith("program:");
                      const isUnlimitedGroupCol = isCampCol || isProgramCol;
                      const campEnr = isCampCol ? campEnrollmentFor(enrollments, p.id, col.key.slice(5)) : null;
                      const progEnr = isProgramCol ? programEnrollmentFor(enrollments, p.id, col.key.slice(8), date) : null;
                      const notEnrolled = (isCampCol && !campEnr) || (isProgramCol && !progEnr);
                      const rec = recordFor(p.id, col.key);
                      const isPresent = !!rec;
                      const busy = busyKey === `${p.id}:${col.key}`;
                      return (
                        <div key={col.key} style={{ width: COL_W, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, flexShrink: 0 }}>
                          <button className="bam-btn" disabled={busy || notEnrolled} title={notEnrolled ? "Not enrolled" : ""} style={{ width: "100%", justifyContent: "center", background: isPresent ? col.color : "#fff", color: isPresent ? "#fff" : col.color, border: `1px solid ${col.color}`, fontSize: 11.5, padding: "4px 6px" }} onClick={() => handleToggle(p.id, col.key, rec)}>
                            {isPresent ? <><CheckCircle2 size={13} /> Present</> : notEnrolled ? "Not enrolled" : <><Circle size={13} /> Mark present</>}
                          </button>
                          {!isPresent && !isUnlimitedGroupCol && (
                            <label style={{ fontSize: 10, display: "flex", alignItems: "center", gap: 4, color: "var(--muted)", cursor: "pointer", textAlign: "center" }}>
                              <input type="checkbox" checked={noCreditSet.has(`${p.id}:${col.key}`)} onChange={() => toggleNoCredit(p.id, col.key)} /> No credit deduction
                            </label>
                          )}
                          {isPresent && rec.no_credit && <div style={{ fontSize: 10, color: "var(--red)", textAlign: "center" }}>No credit deducted</div>}
                          {isPresent && rec.shared_credit && <div style={{ fontSize: 10, color: "var(--muted)", textAlign: "center" }}>Shares the day's credit</div>}
                          {isPresent && !rec.no_credit && !isUnlimitedGroupCol && !rec.enrollment_id && <div style={{ fontSize: 10, color: col.color, textAlign: "center" }}>Credit deducted</div>}
                        </div>
                      );
                    })))}
                  </div>
                );
              })}
              {sortedPlayers.length === 0 && <p style={{ color: "#9494AA", fontSize: 13 }}>Add players first.</p>}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

/* --------------------------------- Packages --------------------------------- */
function PackagesTab({ packages, enrollments, onAdd, onEdit, onDelete }) {
  const CATEGORY_LABELS = { standard: "Standard Packages", special_program: "Special Programs", camp: "Camps", season: "Season Packages" };
  const CATEGORY_ORDER = ["standard", "special_program", "camp", "season"];
  const grouped = {};
  packages.forEach((pkg) => { const cat = pkg.category || "standard"; (grouped[cat] = grouped[cat] || []).push(pkg); });
  Object.values(grouped).forEach((list) => list.sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999)));

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Packages</h2>
        <button className="bam-btn bam-btn-primary" onClick={onAdd}><Plus size={15} /> Add Package</button>
      </div>
      {CATEGORY_ORDER.filter((cat) => grouped[cat]?.length).map((cat) => (
        <div key={cat} style={{ marginBottom: 22 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 10 }}>{CATEGORY_LABELS[cat]}</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {grouped[cat].map((pkg) => {
              const active = enrollments.filter((e) => e.package_id === pkg.id && enrollmentStatus(e, todayStr()) === "active").length;
              return (
                <div key={pkg.id} className="bam-card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
                  <div style={{ flex: "2 1 220px", minWidth: 200 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{pkg.name}</div>
                    <div style={{ fontSize: 13, color: "var(--muted)" }}>{pkg.description}</div>
                  </div>
                  <div style={{ flex: "1 1 220px", fontSize: 12, color: "#9494AA", minWidth: 200 }}>
                    {cat === "camp"
                      ? `${fmtDate(pkg.camp_start_date)} → ${fmtDate(pkg.camp_end_date)} · kit included`
                      : cat === "season"
                      ? `${fmtDate(pkg.camp_start_date)} → ${fmtDate(pkg.camp_end_date)} · Annual ${fmtMoney(pkg.annual_amount)} · Semi Annual ${fmtMoney(pkg.semi_annual_amount)}×2 · Quarterly ${fmtMoney(pkg.quarterly_amount)}×4`
                      : <>{pkg.credits !== null ? `${pkg.credits} credits · ` : "Unlimited · "}{pkg.expiry_days} days{pkg.terms > 1 ? ` · ${pkg.terms} terms of ${fmtMoney(pkg.amount / pkg.terms)}` : ""}</>}
                  </div>
                  <div className="bam-display" style={{ fontSize: 17, minWidth: 100, textAlign: "right" }}>{cat === "season" ? fmtMoney(pkg.annual_amount) : fmtMoney(pkg.amount)}</div>
                  <div className="bam-badge" style={{ background: "#E9EFF9", color: "var(--blue)", flexShrink: 0 }}>{active} active</div>
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button title="Edit" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => onEdit({ id: pkg.id, name: pkg.name, description: pkg.description, amount: pkg.amount, credits: pkg.credits, expiryDays: pkg.expiry_days, terms: pkg.terms, sortOrder: pkg.sort_order, category: pkg.category, campStartDate: pkg.camp_start_date, campEndDate: pkg.camp_end_date, annualAmount: pkg.annual_amount, semiAnnualAmount: pkg.semi_annual_amount, quarterlyAmount: pkg.quarterly_amount })}><Pencil size={13} /></button>
                    <button title="Delete" className="bam-btn bam-btn-danger" style={{ padding: 6 }} onClick={() => { if (confirm(`Remove ${pkg.name}?`)) onDelete(pkg.id); }}><Trash2 size={13} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function PackageModal({ pkg, onClose, onSave }) {
  const [name, setName] = useState(pkg.name || "");
  const [description, setDescription] = useState(pkg.description || "");
  const [amount, setAmount] = useState(pkg.amount ?? 0);
  const [category, setCategory] = useState(pkg.category || "standard");
  const [unlimited, setUnlimited] = useState(pkg.credits === null || pkg.credits === undefined);
  const [credits, setCredits] = useState(pkg.credits ?? 10);
  const [expiryDays, setExpiryDays] = useState(pkg.expiryDays ?? 30);
  const [terms, setTerms] = useState(pkg.terms ?? 1);
  const [sortOrder, setSortOrder] = useState(pkg.sortOrder ?? 99);
  const [campStartDate, setCampStartDate] = useState(pkg.campStartDate || todayStr());
  const [campEndDate, setCampEndDate] = useState(pkg.campEndDate || todayStr());
  const [annualAmount, setAnnualAmount] = useState(pkg.annualAmount ?? 81600);
  const [semiAnnualAmount, setSemiAnnualAmount] = useState(pkg.semiAnnualAmount ?? 43200);
  const [quarterlyAmount, setQuarterlyAmount] = useState(pkg.quarterlyAmount ?? 22800);
  const isCamp = category === "camp";
  const isSeason = category === "season";

  const submit = () => {
    if (!name.trim()) { alert("Package name is required."); return; }
    if (isCamp || isSeason) {
      if (!campStartDate || !campEndDate) { alert(`Set both ${isSeason ? "season" : "camp"} dates.`); return; }
      if (campEndDate < campStartDate) { alert("End date must be on or after the start date."); return; }
    } else if (!expiryDays || expiryDays <= 0) { alert("Expiry days must be greater than 0."); return; }
    onSave({
      id: pkg.id || uid(), name: name.trim(), description: description.trim(), amount: Number(amount) || 0,
      category, credits: (isCamp || isSeason) ? null : (unlimited ? null : (Number(credits) || 0)),
      expiryDays: isSeason ? 365 : (Number(expiryDays) || 1), terms: (isCamp || isSeason) ? 1 : (Number(terms) || 1), sortOrder: Number(sortOrder) || 0,
      campStartDate: (isCamp || isSeason) ? campStartDate : null, campEndDate: (isCamp || isSeason) ? campEndDate : null,
      annualAmount: isSeason ? (Number(annualAmount) || 0) : null,
      semiAnnualAmount: isSeason ? (Number(semiAnnualAmount) || 0) : null,
      quarterlyAmount: isSeason ? (Number(quarterlyAmount) || 0) : null,
    });
  };
  return (
    <Modal title={pkg.id ? "Edit Package" : "Add Package"} onClose={onClose}>
      <label className="bam-label">Category</label>
      <select className="bam-input" style={{ marginBottom: 12 }} value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="standard">Standard Package</option>
        <option value="special_program">Special Program</option>
        <option value="camp">Camp</option>
        <option value="season">Season (e.g. Performance Package)</option>
      </select>
      <label className="bam-label">Package Name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={name} onChange={(e) => setName(e.target.value)} placeholder={isSeason ? "e.g. Performance Package (Season 2026-2027)" : ""} />
      <label className="bam-label">Description</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={description} onChange={(e) => setDescription(e.target.value)} />

      {isSeason ? (
        <>
          <div className="bam-card" style={{ padding: 12, marginBottom: 12, background: "#F9F9FC" }}>
            <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>Season packages run on a fixed calendar window (for reference and to keep next year's season separate). Each player's own coverage still runs 1 year from whenever they actually enroll, and unlimited attendance during that year.</div>
            <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
              <div style={{ flex: 1 }}><label className="bam-label">Season Start Date</label><input type="date" className="bam-input" value={campStartDate} onChange={(e) => setCampStartDate(e.target.value)} /></div>
              <div style={{ flex: 1 }}><label className="bam-label">Season End Date</label><input type="date" className="bam-input" value={campEndDate} onChange={(e) => setCampEndDate(e.target.value)} /></div>
            </div>
            <label className="bam-label">Annual: one-time payment (₱)</label>
            <input type="number" className="bam-input" style={{ marginBottom: 10 }} value={annualAmount} onChange={(e) => setAnnualAmount(e.target.value)} />
            <label className="bam-label">Semi Annual: per payment, 2 total (₱)</label>
            <input type="number" className="bam-input" style={{ marginBottom: 10 }} value={semiAnnualAmount} onChange={(e) => setSemiAnnualAmount(e.target.value)} />
            <label className="bam-label">Quarterly: per payment, 4 total (₱)</label>
            <input type="number" className="bam-input" value={quarterlyAmount} onChange={(e) => setQuarterlyAmount(e.target.value)} />
          </div>
        </>
      ) : isCamp ? (
        <>
          <label className="bam-label">Amount (₱)</label>
          <input type="number" className="bam-input" style={{ marginBottom: 12 }} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="bam-card" style={{ padding: 12, marginBottom: 12, background: "#F9F9FC" }}>
            <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 8 }}>Camps run on fixed dates (the same for every player) and include unlimited attendance plus a kit, issued at enrollment.</div>
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ flex: 1 }}><label className="bam-label">Camp Start Date</label><input type="date" className="bam-input" value={campStartDate} onChange={(e) => setCampStartDate(e.target.value)} /></div>
              <div style={{ flex: 1 }}><label className="bam-label">Camp End Date</label><input type="date" className="bam-input" value={campEndDate} onChange={(e) => setCampEndDate(e.target.value)} /></div>
            </div>
          </div>
        </>
      ) : (
        <>
          <label className="bam-label">Amount (₱)</label>
          <input type="number" className="bam-input" style={{ marginBottom: 12 }} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <label className="bam-label">Session Credits</label>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13 }}><input type="checkbox" checked={unlimited} onChange={(e) => setUnlimited(e.target.checked)} /> Unlimited</label>
            {!unlimited && <input type="number" className="bam-input" style={{ maxWidth: 120 }} value={credits} onChange={(e) => setCredits(e.target.value)} />}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ flex: 1 }}><label className="bam-label">Expiry (days)</label><input type="number" className="bam-input" style={{ marginBottom: 16 }} value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)} /></div>
            <div style={{ flex: 1 }}><label className="bam-label">Payment Terms</label><input type="number" min="1" className="bam-input" style={{ marginBottom: 16 }} value={terms} onChange={(e) => setTerms(e.target.value)} /></div>
          </div>
          {Number(terms) > 1 && <p style={{ fontSize: 11, color: "var(--muted)", marginTop: -10, marginBottom: 16 }}>More than 1 term means payment due dates and Dashboard reminders turn on automatically, spaced evenly across 12 months from each player's enrollment date.</p>}
        </>
      )}

      <label className="bam-label">Position in list</label>
      <input type="number" className="bam-input" style={{ marginBottom: 6 }} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
      <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 0, marginBottom: 16 }}>Lower numbers show first within its category section.</p>
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Save Package</button>
    </Modal>
  );
}

/* --------------------------------- Locations --------------------------------- */
function LocationsTab({ locations, onAdd, onEdit, onDelete }) {
  const sorted = [...locations].sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Locations</h2>
        <button className="bam-btn bam-btn-primary" onClick={onAdd}><Plus size={15} /> Add Location</button>
      </div>
      <p style={{ fontSize: 12, color: "#9494AA", marginTop: -8, marginBottom: 16 }}>Disabled locations are kept for future use but won't appear in Attendance until enabled.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {sorted.map((loc, i) => {
          const c = locationColor(i);
          return (
            <div key={loc.id} className="bam-card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14 }}>
              <span style={{ width: 12, height: 12, borderRadius: 4, background: loc.enabled ? c.fg : "#D6D6E2", flexShrink: 0 }} />
              <div style={{ flex: 1, fontWeight: 700, fontSize: 15 }}>{loc.name}</div>
              <span className="bam-badge" style={{ background: loc.enabled ? "#E9EFF9" : "#F2F2F5", color: loc.enabled ? "var(--blue)" : "#9494AA" }}>{loc.enabled ? "Enabled" : "Disabled"}</span>
              {locSessions(loc) > 1 && <span className="bam-badge" style={{ background: "#FFF6DC", color: "#7A5A00" }}>{locSessions(loc)} sessions per day</span>}
              <div style={{ display: "flex", gap: 6 }}>
                <button title="Edit" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => onEdit({ id: loc.id, name: loc.name, enabled: loc.enabled, sessionsPerDay: loc.sessions_per_day || 1, sortOrder: loc.sort_order })}><Pencil size={13} /></button>
                <button title="Delete" className="bam-btn bam-btn-danger" style={{ padding: 6 }} onClick={() => { if (confirm(`Remove ${loc.name}?`)) onDelete(loc.id); }}><Trash2 size={13} /></button>
              </div>
            </div>
          );
        })}
        {sorted.length === 0 && <p style={{ color: "#9494AA" }}>No locations yet.</p>}
      </div>
    </div>
  );
}

function LocationModal({ loc, onClose, onSave }) {
  const [name, setName] = useState(loc.name || "");
  const [enabled, setEnabled] = useState(loc.enabled ?? true);
  const [sortOrder, setSortOrder] = useState(loc.sortOrder ?? 99);
  const [sessionsPerDay, setSessionsPerDay] = useState(loc.sessionsPerDay ?? 1);
  const submit = () => {
    if (!name.trim()) { alert("Location name is required."); return; }
    onSave({ id: loc.id, name: name.trim(), enabled, sessionsPerDay: Number(sessionsPerDay) || 1, sortOrder: Number(sortOrder) || 0 });
  };
  return (
    <Modal title={loc.id ? "Edit Location" : "Add Location"} onClose={onClose}>
      <label className="bam-label">Location Name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={name} onChange={(e) => setName(e.target.value)} />
      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, marginBottom: 12 }}>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Enabled: appears in Attendance
      </label>
      <label className="bam-label">Sessions per day</label>
      <select className="bam-input" style={{ marginBottom: 4 }} value={sessionsPerDay} onChange={(e) => setSessionsPerDay(e.target.value)}>
        <option value={1}>1 session</option>
        <option value={2}>2 sessions (1st session and 2nd session)</option>
        <option value={3}>3 sessions</option>
        <option value={4}>4 sessions</option>
      </select>
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>With 2 or more, Attendance shows a button for each session. A player who attends both uses 1 credit for the day.</div>
      <label className="bam-label">Position in list</label>
      <input type="number" className="bam-input" style={{ marginBottom: 16 }} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Save Location</button>
    </Modal>
  );
}

/* ------------------------------- Merchandise -------------------------------- */
function MerchTab({ merch, onAdd, onEdit, onDelete, onPhoto, onRemovePhoto, onMove, onRename }) {
  const grouped = {};
  merch.forEach((m) => { (grouped[m.item] = grouped[m.item] || []).push(m); });
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 className="bam-display" style={{ fontSize: 21, margin: 0 }}>Merchandise</h2>
        <button className="bam-btn bam-btn-primary" onClick={onAdd}><Plus size={15} /> Add Product</button>
      </div>
      <div className="bam-card" style={{ padding: 12, marginBottom: 16, background: "#E9EFF9" }}>
        <strong>Full Kit (Jersey and Short)</strong> · {fmtMoney(FULL_KIT_PRICE)} · built from any jersey + shorts variant, sold from the Daily Sales tab. Stock is deducted from those individual items.
      </div>
      {Object.keys(grouped).map((itemName, idx, arr) => (
        <div key={itemName} className="bam-card" style={{ marginBottom: 14, overflow: "hidden" }}>
          <div style={{ padding: "6px 14px", borderBottom: "1px solid var(--line)", background: "#F9FAFD", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <button title="Move item up" className="bam-btn bam-btn-ghost" style={{ padding: 3 }} disabled={idx === 0} onClick={() => onMove(itemName, -1)}><ChevronDown size={14} style={{ transform: "rotate(180deg)" }} /></button>
              <button title="Move item down" className="bam-btn bam-btn-ghost" style={{ padding: 3 }} disabled={idx === arr.length - 1} onClick={() => onMove(itemName, 1)}><ChevronDown size={14} /></button>
            </div>
            <Thumb url={itemPhotoFor(merch, itemName)} size={44} />
            <div style={{ fontWeight: 500, fontSize: 13.5, flex: 1, minWidth: 140 }}>{itemName}</div>
            <button title="Rename item" className="bam-btn bam-btn-ghost" style={{ padding: 7 }} onClick={() => onRename(itemName)}><Pencil size={13} /></button>
            <label className="bam-btn bam-btn-ghost" style={{ cursor: "pointer" }}>
              <Camera size={14} /> {itemPhotoFor(merch, itemName) ? "Change photo" : "Add photo"}
              <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) onPhoto(itemName, f); }} />
            </label>
            {itemPhotoFor(merch, itemName) && <button title="Remove photo" className="bam-btn bam-btn-danger" style={{ padding: 7 }} onClick={() => onRemovePhoto(itemName)}><Trash2 size={13} /></button>}
          </div>
          <table className="bam-table compact" style={{ width: "100%", borderCollapse: "collapse" }}>
            <colgroup><col style={{ width: "30%" }} /><col style={{ width: "25%" }} /><col style={{ width: "20%" }} /><col style={{ width: "25%" }} /></colgroup>
            <thead><tr><th>Size</th><th>Price</th><th>Stock</th><th></th></tr></thead>
            <tbody>
              {grouped[itemName].map((m) => (
                <tr key={m.id}>
                  <td>{displaySize(m.size)}</td>
                  <td>{fmtMoney(m.price)}</td>
                  <td className={m.stock <= (m.critical_level != null ? m.critical_level : 3) ? "bam-lowstock" : ""}>{m.stock}</td>
                  <td>
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                      <button title="Edit" className="bam-btn bam-btn-ghost" style={{ padding: 4 }} onClick={() => onEdit(m)}><Pencil size={13} /></button>
                      <button title="Delete" className="bam-btn bam-btn-danger" style={{ padding: 4 }} onClick={() => { if (confirm(`Remove ${itemName} (${displaySize(m.size)})?`)) onDelete(m.id); }}><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {merch.length === 0 && <p style={{ color: "#9494AA" }}>No products yet, add your first one.</p>}
    </div>
  );
}

function EditMerchModal({ sku, onClose, onSave }) {
  const [item, setItem] = useState(sku.item);
  const [size, setSize] = useState(sku.size);
  const [price, setPrice] = useState(sku.price);
  const [stock, setStock] = useState(sku.stock);
  return (
    <Modal title="Edit Product" onClose={onClose}>
      <label className="bam-label">Item Name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={item} onChange={(e) => setItem(e.target.value)} />
      <label className="bam-label">Size</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={size} onChange={(e) => setSize(e.target.value)} />
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}><label className="bam-label">Price (₱)</label><input type="number" className="bam-input" style={{ marginBottom: 16 }} value={price} onChange={(e) => setPrice(Number(e.target.value))} /></div>
        <div style={{ flex: 1 }}><label className="bam-label">Stock on hand</label><input type="number" className="bam-input" style={{ marginBottom: 16 }} value={stock} onChange={(e) => setStock(Number(e.target.value))} /></div>
      </div>
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={() => onSave({ ...sku, item, size, price, stock })}>Save Changes</button>
    </Modal>
  );
}

function AddProductModal({ onClose, onSave }) {
  const [item, setItem] = useState("");
  const [price, setPrice] = useState(0);
  const [sizeMode, setSizeMode] = useState("standard");
  const [customSizes, setCustomSizes] = useState("");
  const [initialStock, setInitialStock] = useState(0);
  const resolvedSizes = sizeMode === "standard" ? STANDARD_SIZES : sizeMode === "socks" ? SOCK_SIZES : sizeMode === "onesize" ? ["One Size"] : customSizes.split(",").map((s) => s.trim()).filter(Boolean);
  const submit = () => {
    if (!item.trim()) { alert("Item name is required."); return; }
    if (resolvedSizes.length === 0) { alert("Add at least one size."); return; }
    onSave(item.trim(), Number(price) || 0, resolvedSizes, Number(initialStock) || 0);
  };
  return (
    <Modal title="Add Product" onClose={onClose}>
      <label className="bam-label">Item Name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} placeholder="e.g. Jersey (White)" value={item} onChange={(e) => setItem(e.target.value)} />
      <label className="bam-label">Price (₱): applies to all sizes below</label>
      <input type="number" className="bam-input" style={{ marginBottom: 12 }} value={price} onChange={(e) => setPrice(e.target.value)} />
      <label className="bam-label">Sizes</label>
      <select className="bam-input" style={{ marginBottom: 10 }} value={sizeMode} onChange={(e) => setSizeMode(e.target.value)}>
        <option value="standard">Standard apparel sizes (XS to XL, Kids and Adult)</option>
        <option value="socks">Sock sizes (S, M, L, XL)</option>
        <option value="onesize">One size</option>
        <option value="custom">Custom (comma-separated)</option>
      </select>
      {sizeMode === "custom" && <input className="bam-input" style={{ marginBottom: 12 }} placeholder="e.g. 32, 34, 36" value={customSizes} onChange={(e) => setCustomSizes(e.target.value)} />}
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>Will create: {resolvedSizes.join(", ") || "none"}</div>
      <label className="bam-label">Initial stock per size</label>
      <input type="number" className="bam-input" style={{ marginBottom: 16 }} value={initialStock} onChange={(e) => setInitialStock(e.target.value)} />
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Add Product</button>
    </Modal>
  );
}

/* -------------------------------- Inventory (recent restock log) --------------------------------- */
/* ============================ Inventory hub: stock, orders, outlook, issues ============================ */
const TONES = { blue: ["#E9EFF9", "#154284"], yellow: ["#FFF6DC", "#8A6D1F"], red: ["#FBEAE9", "#CF122D"], grey: ["#EEF0F6", "#666982"], green: ["#E6F3EC", "#1E6B45"] };
const Pill = ({ tone = "grey", children }) => <span className="bam-badge" style={{ background: TONES[tone][0], color: TONES[tone][1], whiteSpace: "nowrap" }}>{children}</span>;
const ISSUE_LABEL = { supplier_shortage: "Short delivery", supplier_reject: "Damaged or wrong", printer_shortage: "Printer shortage", printer_reject: "Misprint", customer_return: "Customer return" };
const ISSUE_TONE = { supplier_shortage: "yellow", supplier_reject: "red", printer_shortage: "yellow", printer_reject: "red", customer_return: "red" };
const ISSUE_STATUS = { to_report: ["red", "To report"], reported: ["blue", "Reported"], resolved: ["grey", "Resolved"] };
const skuLabel = (m) => (m ? `${m.item}, ${displaySize(m.size)}` : "Unknown item");
const num = (v) => { const n = parseInt(v, 10); return isNaN(n) || n < 0 ? 0 : n; };
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);

async function callRpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    const missing = /schema cache|does not exist|Could not find the function|42883|PGRST202/i.test(error.message + (error.code || ""));
    alert(error.message + (missing ? "\n\nIf this is the first time, run migration_supply_chain.sql in Supabase." : ""));
    return { ok: false };
  }
  return { ok: true, data };
}
function groupByItem(rows) {
  const out = [];
  rows.forEach((m) => { let g = out.find((x) => x.item === m.item); if (!g) { g = { item: m.item, rows: [] }; out.push(g); } g.rows.push(m); });
  return out;
}
const NumBox = ({ value, onChange, max, width = 70 }) => (
  <input type="number" min="0" max={max} className="bam-input" style={{ width, padding: "5px 8px", textAlign: "right" }} value={value} onChange={(e) => onChange(e.target.value)} />
);

function InventoryHub({ merch, allPlayers, onAddStock, onRemoveStock, onChanged, profileName, initialView = "stock" }) {
  const [view, setView] = useState(initialView);
  const [pools, setPools] = useState({});
  const [issues, setIssues] = useState([]);
  const [ready, setReady] = useState(true);
  const [modal, setModal] = useState(null);
  const [version, setVersion] = useState(0);

  const reload = async () => {
    const [p, i] = await Promise.all([
      supabase.from("supply_pools").select("*"),
      supabase.from("supply_issues").select("*").order("created_at", { ascending: false }).limit(500),
    ]);
    if (p.error || i.error) { setReady(false); return; }
    setReady(true);
    const map = {}; (p.data || []).forEach((r) => { map[r.sku_id] = r; });
    setPools(map); setIssues(i.data || []); setVersion((v) => v + 1);
  };
  useEffect(() => { reload(); }, []);
  const afterChange = async () => { setModal(null); await reload(); await onChanged(); };
  const openIssues = issues.filter((i) => i.status !== "resolved");
  const tabs = [["stock", "Stock"], ["orders", "Orders"], ["outlook", "Outlook"], ["issues", "Issues"]];

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <h2 className="bam-display" style={{ fontSize: 21, marginBottom: 4 }}>Inventory</h2>
        <p style={{ color: "var(--muted)", marginTop: 0 }}>Track every item from order to shelf.</p>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {tabs.map(([id, label]) => (
          <button key={id} className="bam-btn" style={{ background: view === id ? "var(--navy)" : "#fff", color: view === id ? "#fff" : "var(--navy)", border: "1px solid var(--line)" }} onClick={() => setView(id)}>
            {label}{id === "issues" && openIssues.length > 0 && <span style={{ marginLeft: 6, background: "var(--red)", color: "#fff", borderRadius: 10, padding: "0 7px", fontSize: 11 }}>{openIssues.length}</span>}
          </button>
        ))}
      </div>
      {!ready && view !== "stock" && (
        <div className="bam-card" style={{ padding: 18, marginBottom: 16, borderLeft: "3px solid var(--red)" }}>
          Supply tracking is not set up yet. Run <strong>migration_supply_chain.sql</strong> in Supabase (SQL Editor), then refresh this page.
        </div>
      )}
      {view === "stock" && <InventoryTab merch={merch} pools={pools} embedded onAddStock={onAddStock} onRemoveStock={onRemoveStock} />}
      {view === "orders" && ready && <OrdersView merch={merch} pools={pools} issues={issues} version={version} setModal={setModal} profileName={profileName} />}
      {view === "outlook" && ready && <OutlookView merch={merch} pools={pools} onChanged={onChanged} />}
      {view === "issues" && ready && <IssuesView issues={issues} merch={merch} allPlayers={allPlayers} setModal={setModal} onChanged={afterChange} profileName={profileName} />}
      {modal === "order" && <NewOrderModal merch={merch} onClose={() => setModal(null)} onSaved={afterChange} />}
      {modal && modal.receive && <ReceiveDeliveryModal merch={merch} orderId={modal.orderId} onClose={() => setModal(null)} onSaved={afterChange} />}
      {modal === "send" && <SendToPrinterModal merch={merch} pools={pools} onClose={() => setModal(null)} onSaved={afterChange} />}
      {modal === "fromprinter" && <ReceiveFromPrinterModal merch={merch} pools={pools} onClose={() => setModal(null)} onSaved={afterChange} />}
      {modal && modal.resolve && <ResolveIssueModal issue={modal.resolve} merch={merch} pools={pools} onClose={() => setModal(null)} onSaved={afterChange} />}
    </div>
  );
}

/* ---------------------------------- Orders ---------------------------------- */
function OrdersView({ merch, pools, issues, version, setModal }) {
  const [orders, setOrders] = useState([]);
  const [lines, setLines] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobProg, setJobProg] = useState([]);
  const [open, setOpen] = useState(null);
  const skuById = (id) => merch.find((m) => m.id === id);

  const load = async () => {
    const o = await supabase.from("supply_orders").select("*").order("created_at", { ascending: false }).limit(60);
    const ids = (o.data || []).map((x) => x.id);
    const l = ids.length ? await supabase.from("supply_line_progress").select("*").in("order_id", ids) : { data: [] };
    const j = await supabase.from("supply_jobs").select("*").order("created_at", { ascending: false }).limit(30);
    const jids = (j.data || []).map((x) => x.id);
    const jp = jids.length ? await supabase.from("supply_job_progress").select("*").in("job_id", jids) : { data: [] };
    setOrders(o.data || []); setLines(l.data || []); setJobs(j.data || []); setJobProg(jp.data || []);
  };
  useEffect(() => { load(); }, [version]);

  const P = Object.values(pools);
  const cards = [
    ["On order", sum(P, (p) => p.on_order), "not arrived yet"],
    ["Arrived, waiting to print", sum(P, (p) => p.waiting), "ready to send"],
    ["At the printer", sum(P, (p) => p.at_printer), "being printed"],
    ["On hand (sellable)", sum(merch, (m) => m.stock), "in stock now"],
  ];
  const status = (o) => {
    const ls = lines.filter((l) => l.order_id === o.id);
    const ordered = sum(ls, (l) => l.qty_ordered), arrived = sum(ls, (l) => l.arrived);
    const short = issues.find((i) => i.order_id === o.id && i.kind === "supplier_shortage" && i.status !== "resolved");
    if (o.closed_at) return ["grey", "Closed"];
    if (ordered > 0 && arrived >= ordered) return ["grey", "Complete"];
    if (short) return ["red", short.status === "to_report" ? "Short, to report" : "Short, reported"];
    if (arrived > 0) return ["yellow", `Partly arrived, ${arrived} of ${ordered}`];
    if (o.expected_date && o.expected_date < todayStr()) return ["yellow", "Late"];
    return ["blue", "On the way"];
  };
  const closeOrder = async (o) => {
    if (!confirm(`Close order ${o.order_no}? Anything that has not arrived will no longer be expected.`)) return;
    const r = await callRpc("supply_close_order", { p_order: o.id });
    if (r.ok) { await load(); }
  };

  return (
    <div>
      <div style={{ display: "flex", marginBottom: 16, flexWrap: "wrap" }}>
        {cards.map(([k, v, s], i) => (
          <div key={k} className="bam-card" style={{ flex: 1, minWidth: 150, padding: "14px 16px", borderRadius: 0, borderTopLeftRadius: i === 0 ? 12 : 0, borderBottomLeftRadius: i === 0 ? 12 : 0, borderTopRightRadius: i === 3 ? 12 : 0, borderBottomRightRadius: i === 3 ? 12 : 0, marginLeft: i === 0 ? 0 : -1, background: i === 3 ? "#E9EFF9" : "#fff" }}>
            <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{k}</div>
            <div className="bam-display" style={{ fontSize: 26 }}>{v}</div>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>{s}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <button className="bam-btn bam-btn-primary" onClick={() => setModal("order")}><Plus size={14} /> New order</button>
        <button className="bam-btn bam-btn-secondary" onClick={() => setModal({ receive: true })}>Receive delivery</button>
        <button className="bam-btn bam-btn-secondary" onClick={() => setModal("send")}>Send to printer</button>
        <button className="bam-btn bam-btn-secondary" onClick={() => setModal("fromprinter")}>Receive from printer</button>
      </div>
      <div className="bam-card" style={{ overflow: "hidden", marginBottom: 20 }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Order</th><th>Tracking number</th><th>Supplier</th><th>Ordered</th><th>Expected</th><th style={{ textAlign: "right" }}>Pieces</th><th>Status</th></tr></thead>
          <tbody>
            {orders.map((o) => {
              const ls = lines.filter((l) => l.order_id === o.id); const [tone, text] = status(o); const isOpen = open === o.id;
              return (
                <React.Fragment key={o.id}>
                  <tr style={{ cursor: "pointer" }} onClick={() => setOpen(isOpen ? null : o.id)}>
                    <td style={{ fontWeight: 600 }}>Order {o.order_no}</td>
                    <td>{o.tracking_no || ""}</td>
                    <td>{o.supplier || ""}</td>
                    <td>{fmtDate(o.ordered_date)}</td>
                    <td>{o.expected_date ? fmtDate(o.expected_date) : ""}</td>
                    <td style={{ textAlign: "right" }}>{sum(ls, (l) => l.qty_ordered)}</td>
                    <td><Pill tone={tone}>{text}</Pill></td>
                  </tr>
                  {isOpen && (
                    <tr><td colSpan={7} style={{ background: "#F9FAFD", padding: "10px 16px 14px" }}>
                      <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead><tr><th>Item</th><th style={{ textAlign: "right" }}>Ordered</th><th style={{ textAlign: "right" }}>Arrived</th><th style={{ textAlign: "right" }}>Damaged or wrong</th><th style={{ textAlign: "right" }}>Still expected</th><th>Printing</th></tr></thead>
                        <tbody>
                          {ls.map((l) => (
                            <tr key={l.line_id}>
                              <td>{skuLabel(skuById(l.sku_id))}</td>
                              <td style={{ textAlign: "right" }}>{l.qty_ordered}</td>
                              <td style={{ textAlign: "right" }}>{l.arrived}</td>
                              <td style={{ textAlign: "right" }}>{l.rejected}</td>
                              <td style={{ textAlign: "right", fontWeight: 600 }}>{o.closed_at ? 0 : Math.max(0, l.qty_ordered - l.arrived)}</td>
                              <td>{l.needs_printing ? "Yes" : "No, straight to On hand"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {o.note && <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 8 }}>Note: {o.note}</div>}
                      {!o.closed_at && (
                        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                          <button className="bam-btn bam-btn-secondary" style={{ padding: "5px 12px", fontSize: 12 }} onClick={() => setModal({ receive: true, orderId: o.id })}>Receive this order</button>
                          <button className="bam-btn bam-btn-ghost" style={{ padding: "5px 12px", fontSize: 12 }} onClick={() => closeOrder(o)}>Close order</button>
                        </div>
                      )}
                    </td></tr>
                  )}
                </React.Fragment>
              );
            })}
            {orders.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No orders yet. Click New order to add your first one.</td></tr>}
          </tbody>
        </table>
      </div>
      <h3 style={{ fontSize: 15, marginBottom: 10 }}>Printer trips</h3>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Printer</th><th>Sent</th><th>Expected back</th><th style={{ textAlign: "right" }}>Pieces sent</th><th style={{ textAlign: "right" }}>Back</th><th style={{ textAlign: "right" }}>Still out</th></tr></thead>
          <tbody>
            {jobs.map((j) => {
              const p = jobProg.find((x) => x.job_id === j.id) || { sent: 0, returned: 0, written_off: 0 };
              const out = Math.max(0, p.sent - p.returned - p.written_off);
              return (
                <tr key={j.id}>
                  <td style={{ fontWeight: 600 }}>{j.printer || "Printer"}{j.note && /Redo/.test(j.note) ? <span style={{ color: "var(--muted)", fontWeight: 400 }}> (redo)</span> : null}</td>
                  <td>{fmtDate(j.sent_date)}</td>
                  <td>{j.expected_date ? fmtDate(j.expected_date) : ""}</td>
                  <td style={{ textAlign: "right" }}>{p.sent}</td>
                  <td style={{ textAlign: "right" }}>{p.returned}</td>
                  <td style={{ textAlign: "right", fontWeight: 600, color: out > 0 ? "var(--red)" : undefined }}>{out}</td>
                </tr>
              );
            })}
            {jobs.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>Nothing sent to the printer yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 12, color: "#9494AA", marginTop: 10 }}>Items from different orders get mixed at the printer, so a printer trip shows pieces, not orders.</p>
    </div>
  );
}

/* ---------------------------------- New order ---------------------------------- */
function NewOrderModal({ merch, onClose, onSaved }) {
  const [supplier, setSupplier] = useState("");
  const [tracking, setTracking] = useState("");
  const [ordered, setOrdered] = useState(todayStr());
  const [expected, setExpected] = useState("");
  const [note, setNote] = useState("");
  const groups = groupByItem(merch);
  const [item, setItem] = useState(groups[0] ? groups[0].item : "");
  const [needsPrint, setNeedsPrint] = useState(true);
  const [qtys, setQtys] = useState({});
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setNeedsPrint(!/sock/i.test(item)); setQtys({}); }, [item]);
  const sizes = (groups.find((g) => g.item === item) || { rows: [] }).rows;

  const addToOrder = () => {
    const add = sizes.filter((m) => num(qtys[m.id]) > 0).map((m) => ({ sku_id: m.id, qty: num(qtys[m.id]), needs_printing: needsPrint }));
    if (add.length === 0) { alert("Enter a quantity for at least one size."); return; }
    setLines((ls) => [...ls.filter((l) => !add.some((a) => a.sku_id === l.sku_id)), ...add]);
    setQtys({});
  };
  const save = async () => {
    if (lines.length === 0) { alert("Add at least one item to the order."); return; }
    setBusy(true);
    const r = await callRpc("supply_create_order", { p_supplier: supplier, p_tracking: tracking, p_ordered: ordered || null, p_expected: expected || null, p_note: note, p_lines: lines });
    setBusy(false);
    if (r.ok) await onSaved();
  };
  const orderedLines = sortMerch(lines.map((l) => ({ ...merch.find((m) => m.id === l.sku_id), line: l })));

  return (
    <Modal title="New order" onClose={onClose} wide>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <div style={{ flex: "1 1 200px" }}><label className="bam-label">Supplier</label><input className="bam-input" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="e.g. Kitworld Online" /></div>
        <div style={{ flex: "1 1 200px" }}><label className="bam-label">Tracking number</label><input className="bam-input" value={tracking} onChange={(e) => setTracking(e.target.value)} /></div>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ flex: "1 1 150px" }}><label className="bam-label">Order date</label><input type="date" className="bam-input" value={ordered} onChange={(e) => setOrdered(e.target.value)} /></div>
        <div style={{ flex: "1 1 150px" }}><label className="bam-label">Expected arrival</label><input type="date" className="bam-input" value={expected} onChange={(e) => setExpected(e.target.value)} /></div>
        <div style={{ flex: "2 1 220px" }}><label className="bam-label">Note (optional)</label><input className="bam-input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      </div>
      <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, background: "#F9F9FC", marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <select className="bam-input" style={{ flex: "1 1 220px" }} value={item} onChange={(e) => setItem(e.target.value)}>
            {groups.map((g) => <option key={g.item} value={g.item}>{g.item}</option>)}
          </select>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}><input type="checkbox" checked={needsPrint} onChange={(e) => setNeedsPrint(e.target.checked)} /> Needs printing</label>
        </div>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Size</th><th style={{ textAlign: "right" }}>On hand</th><th style={{ textAlign: "right" }}>Order qty</th></tr></thead>
          <tbody>
            {sizes.map((m) => (
              <tr key={m.id}><td>{displaySize(m.size)}</td><td style={{ textAlign: "right" }}>{m.stock}</td><td style={{ textAlign: "right" }}><NumBox value={qtys[m.id] ?? ""} onChange={(v) => setQtys((q) => ({ ...q, [m.id]: v }))} /></td></tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}><button className="bam-btn bam-btn-secondary" onClick={addToOrder}><Plus size={14} /> Add to order</button></div>
        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>Item not listed, like a new Umbrella? Add it first in Merchandise with 0 stock, then come back.</div>
      </div>
      {orderedLines.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div className="bam-label" style={{ marginBottom: 6 }}>In this order ({sum(lines, (l) => l.qty)} pieces)</div>
          {orderedLines.map((m) => (
            <div key={m.line.sku_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 2px", borderBottom: "1px solid var(--line)", fontSize: 13 }}>
              <span>{skuLabel(m)} <span style={{ color: "var(--muted)" }}>× {m.line.qty}{m.line.needs_printing ? "" : ", no printing"}</span></span>
              <button title="Remove" className="bam-btn bam-btn-danger" style={{ padding: 4 }} onClick={() => setLines((ls) => ls.filter((l) => l.sku_id !== m.line.sku_id))}><X size={12} /></button>
            </div>
          ))}
        </div>
      )}
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={save}>Save order</button>
    </Modal>
  );
}

/* ---------------------------------- Receive delivery ---------------------------------- */
function ReceiveDeliveryModal({ merch, orderId, onClose, onSaved }) {
  const [orders, setOrders] = useState(null);
  const [prog, setProg] = useState([]);
  const [search, setSearch] = useState("");
  const [oid, setOid] = useState(orderId || "");
  const [date, setDate] = useState(todayStr());
  const [good, setGood] = useState({});
  const [bad, setBad] = useState({});
  const [report, setReport] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => { (async () => {
    const o = await supabase.from("supply_orders").select("*").is("closed_at", null).order("created_at", { ascending: false });
    const ids = (o.data || []).map((x) => x.id);
    const l = ids.length ? await supabase.from("supply_line_progress").select("*").in("order_id", ids) : { data: [] };
    const open = (o.data || []).filter((x) => (l.data || []).some((y) => y.order_id === x.id && y.arrived < y.qty_ordered));
    setOrders(open); setProg(l.data || []);
  })(); }, []);

  const term = search.trim().toLowerCase();
  const matches = (orders || []).filter((o) => !term || `${o.order_no} ${o.tracking_no || ""} ${o.supplier || ""}`.toLowerCase().includes(term));
  useEffect(() => { if (!orderId && term && matches.length === 1) setOid(matches[0].id); }, [search, orders]);
  useEffect(() => { setGood({}); setBad({}); }, [oid]);
  const order = (orders || []).find((o) => o.id === oid);
  const ls = sortMerch(prog.filter((l) => l.order_id === oid).map((l) => ({ ...merch.find((m) => m.id === l.sku_id), p: l })));
  const remainingOf = (l) => Math.max(0, l.p.qty_ordered - l.p.arrived);
  const anyShort = ls.some((l) => num(good[l.p.line_id]) + num(bad[l.p.line_id]) < remainingOf(l));
  const totalIn = sum(ls, (l) => num(good[l.p.line_id]) + num(bad[l.p.line_id]));
  const totalBad = sum(ls, (l) => num(bad[l.p.line_id]));
  const fillAll = () => { const g = {}; ls.forEach((l) => { g[l.p.line_id] = String(remainingOf(l)); }); setGood(g); setBad({}); };

  const save = async () => {
    if (!order) { alert("Choose the order that arrived."); return; }
    for (const l of ls) { if (num(good[l.p.line_id]) + num(bad[l.p.line_id]) > remainingOf(l)) { alert(`${skuLabel(l)}: more arrived than the ${remainingOf(l)} still expected.`); return; } }
    if (totalIn === 0 && !(report && anyShort)) { alert("Enter what arrived."); return; }
    setBusy(true);
    const items = ls.map((l) => ({ line_id: l.p.line_id, good: num(good[l.p.line_id]), rejected: num(bad[l.p.line_id]) }));
    const r = await callRpc("supply_receive_delivery", { p_order: oid, p_date: date, p_items: items, p_report_missing: report && anyShort });
    setBusy(false);
    if (r.ok) await onSaved();
  };

  return (
    <Modal title="Receive delivery" onClose={onClose} size="lg">
      {orders === null ? <div style={{ color: "var(--muted)" }}>Loading…</div> : (
        <>
          {!orderId && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
              <div style={{ flex: "1 1 220px" }}><label className="bam-label">Find by tracking number</label><input className="bam-input" placeholder="Type or paste the tracking number" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
              <div style={{ flex: "2 1 280px" }}>
                <label className="bam-label">Order</label>
                <select className="bam-input" value={oid} onChange={(e) => setOid(e.target.value)}>
                  <option value="">Choose the order…</option>
                  {matches.map((o) => <option key={o.id} value={o.id}>Order {o.order_no}{o.tracking_no ? `, ${o.tracking_no}` : ""}{o.supplier ? `, ${o.supplier}` : ""}</option>)}
                </select>
              </div>
            </div>
          )}
          {orders.length === 0 && <div style={{ color: "var(--muted)", marginBottom: 12 }}>There are no open orders waiting for a delivery.</div>}
          {order && (
            <>
              <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
                <div><strong>Order {order.order_no}</strong>{order.supplier ? `, ${order.supplier}` : ""}{order.tracking_no ? `, tracking ${order.tracking_no}` : ""}</div>
                <div style={{ marginLeft: "auto" }}><label className="bam-label" style={{ display: "inline", marginRight: 8 }}>Date received</label><input type="date" className="bam-input" style={{ width: 150, display: "inline-block" }} value={date} onChange={(e) => setDate(e.target.value)} /></div>
              </div>
              <div className="bam-card" style={{ overflow: "auto", marginBottom: 10 }}>
                <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><th>Item</th><th style={{ textAlign: "right" }}>Still expected</th><th style={{ textAlign: "right" }}>Arrived good</th><th style={{ textAlign: "right" }}>Damaged or wrong</th><th>Goes to</th></tr></thead>
                  <tbody>
                    {ls.map((l) => (
                      <tr key={l.p.line_id}>
                        <td>{skuLabel(l)}</td>
                        <td style={{ textAlign: "right" }}>{remainingOf(l)}</td>
                        <td style={{ textAlign: "right" }}><NumBox value={good[l.p.line_id] ?? ""} max={remainingOf(l)} onChange={(v) => setGood((g) => ({ ...g, [l.p.line_id]: v }))} /></td>
                        <td style={{ textAlign: "right" }}><NumBox value={bad[l.p.line_id] ?? ""} max={remainingOf(l)} onChange={(v) => setBad((g) => ({ ...g, [l.p.line_id]: v }))} /></td>
                        <td>{l.p.needs_printing ? <Pill tone="yellow">Waiting to print</Pill> : <Pill tone="green">On hand, no printing</Pill>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button className="bam-btn bam-btn-ghost" style={{ marginBottom: 10 }} onClick={fillAll}>Everything arrived, fill in</button>
              {totalBad > 0 && <div className="note" style={{ background: "#FBEAE9", color: "#7A0F1E", padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 8 }}>{totalBad} damaged or wrong item{totalBad > 1 ? "s" : ""} will be put on hold and added to Issues so you can report them to the supplier.</div>}
              {anyShort && (
                <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, background: "#FFF6DC", padding: "10px 12px", borderRadius: 8, marginBottom: 10 }}>
                  <input type="checkbox" checked={report} onChange={(e) => setReport(e.target.checked)} style={{ marginTop: 3 }} />
                  <span>Some items are missing. Report the missing items to the supplier (adds them to Issues). The order stays open until they arrive.<br /><span style={{ color: "var(--muted)" }}>Untick this if the rest is simply still on its way.</span></span>
                </label>
              )}
              <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 10 }}>Items marked "no printing" are added to On hand right away and appear in the stock history.</div>
              <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={save}>Save delivery</button>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

/* ---------------------------------- Send to printer ---------------------------------- */
function SendToPrinterModal({ merch, pools, onClose, onSaved }) {
  const [printer, setPrinter] = useState("");
  const [sent, setSent] = useState(todayStr());
  const [expected, setExpected] = useState("");
  const [note, setNote] = useState("");
  const [qty, setQty] = useState({});
  const [busy, setBusy] = useState(false);
  const rows = merch.filter((m) => (pools[m.id]?.waiting || 0) > 0);
  const total = sum(rows, (m) => num(qty[m.id]));
  const save = async () => {
    for (const m of rows) if (num(qty[m.id]) > pools[m.id].waiting) { alert(`${skuLabel(m)}: only ${pools[m.id].waiting} waiting to be printed.`); return; }
    if (total === 0) { alert("Enter how many of each item you are sending."); return; }
    setBusy(true);
    const r = await callRpc("supply_send_to_printer", { p_printer: printer, p_sent: sent, p_expected: expected || null, p_note: note, p_items: rows.filter((m) => num(qty[m.id]) > 0).map((m) => ({ sku_id: m.id, qty: num(qty[m.id]) })) });
    setBusy(false);
    if (r.ok) await onSaved();
  };
  return (
    <Modal title="Send to printer" onClose={onClose} size="lg">
      {rows.length === 0 ? <div style={{ color: "var(--muted)" }}>Nothing is waiting to be printed. Receive a delivery first.</div> : (
        <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <div style={{ flex: "2 1 200px" }}><label className="bam-label">Printer</label><input className="bam-input" value={printer} onChange={(e) => setPrinter(e.target.value)} placeholder="e.g. Print Shop Manila" /></div>
            <div style={{ flex: "1 1 150px" }}><label className="bam-label">Date sent</label><input type="date" className="bam-input" value={sent} onChange={(e) => setSent(e.target.value)} /></div>
            <div style={{ flex: "1 1 150px" }}><label className="bam-label">Expected back</label><input type="date" className="bam-input" value={expected} onChange={(e) => setExpected(e.target.value)} /></div>
          </div>
          <div className="bam-card" style={{ overflow: "auto", marginBottom: 10 }}>
            <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th>Item</th><th style={{ textAlign: "right" }}>Waiting to print</th><th style={{ textAlign: "right" }}>Send now</th><th style={{ textAlign: "right" }}>Left waiting</th></tr></thead>
              <tbody>
                {groupByItem(rows).map((g) => (
                  <React.Fragment key={g.item}>
                    <tr><td colSpan={4} style={{ background: "#F5F6FA", fontWeight: 600, color: "var(--navy)" }}>{g.item}</td></tr>
                    {g.rows.map((m) => (
                      <tr key={m.id}>
                        <td style={{ paddingLeft: 24 }}>{displaySize(m.size)}</td>
                        <td style={{ textAlign: "right" }}>{pools[m.id].waiting}</td>
                        <td style={{ textAlign: "right" }}><NumBox value={qty[m.id] ?? ""} max={pools[m.id].waiting} onChange={(v) => setQty((q) => ({ ...q, [m.id]: v }))} /></td>
                        <td style={{ textAlign: "right" }}>{pools[m.id].waiting - num(qty[m.id])}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <button className="bam-btn bam-btn-ghost" style={{ marginBottom: 10 }} onClick={() => { const q = {}; rows.forEach((m) => { q[m.id] = String(pools[m.id].waiting); }); setQty(q); }}>Send everything that is waiting</button>
          <label className="bam-label">Note (optional)</label>
          <input className="bam-input" style={{ marginBottom: 12 }} value={note} onChange={(e) => setNote(e.target.value)} />
          <div style={{ fontSize: 13, color: "var(--blue)", background: "#E9EFF9", padding: "10px 12px", borderRadius: 8, marginBottom: 12 }}>Sending {total} piece{total === 1 ? "" : "s"}. They move from Waiting to print to At the printer.</div>
          <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={save}>Send to printer</button>
        </>
      )}
    </Modal>
  );
}

/* ---------------------------------- Receive from printer ---------------------------------- */
function ReceiveFromPrinterModal({ merch, pools, onClose, onSaved }) {
  const [date, setDate] = useState(todayStr());
  const [good, setGood] = useState({});
  const [bad, setBad] = useState({});
  const [miss, setMiss] = useState({});
  const [busy, setBusy] = useState(false);
  const rows = merch.filter((m) => (pools[m.id]?.at_printer || 0) > 0);
  const totalGood = sum(rows, (m) => num(good[m.id]));
  const totalBad = sum(rows, (m) => num(bad[m.id]));
  const still = (m) => pools[m.id].at_printer - num(good[m.id]) - num(bad[m.id]);
  const save = async () => {
    for (const m of rows) {
      if (still(m) < 0) { alert(`${skuLabel(m)}: you counted more than the ${pools[m.id].at_printer} at the printer.`); return; }
      if (num(miss[m.id]) > still(m)) { alert(`${skuLabel(m)}: you can only report up to ${still(m)} as missing.`); return; }
    }
    if (totalGood + totalBad === 0 && !rows.some((m) => num(miss[m.id]) > 0)) { alert("Enter what came back from the printer."); return; }
    setBusy(true);
    const items = rows.filter((m) => num(good[m.id]) + num(bad[m.id]) + num(miss[m.id]) > 0).map((m) => ({ sku_id: m.id, good: num(good[m.id]), misprint: num(bad[m.id]), missing: num(miss[m.id]) }));
    const r = await callRpc("supply_receive_from_printer", { p_date: date, p_items: items });
    setBusy(false);
    if (r.ok) await onSaved();
  };
  return (
    <Modal title="Receive from printer" onClose={onClose} size="lg">
      {rows.length === 0 ? <div style={{ color: "var(--muted)" }}>Nothing is at the printer right now.</div> : (
        <>
          <div style={{ marginBottom: 12 }}><label className="bam-label" style={{ display: "inline", marginRight: 8 }}>Date back</label><input type="date" className="bam-input" style={{ width: 150, display: "inline-block" }} value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="bam-card" style={{ overflow: "auto", marginBottom: 10 }}>
            <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th>Item</th><th style={{ textAlign: "right" }}>At printer</th><th style={{ textAlign: "right" }}>Counted good</th><th style={{ textAlign: "right" }}>Misprinted</th><th style={{ textAlign: "right" }}>Still at printer</th><th style={{ textAlign: "right" }}>Report missing</th></tr></thead>
              <tbody>
                {groupByItem(rows).map((g) => (
                  <React.Fragment key={g.item}>
                    <tr><td colSpan={6} style={{ background: "#F5F6FA", fontWeight: 600, color: "var(--navy)" }}>{g.item}</td></tr>
                    {g.rows.map((m) => (
                      <tr key={m.id}>
                        <td style={{ paddingLeft: 24 }}>{displaySize(m.size)}</td>
                        <td style={{ textAlign: "right" }}>{pools[m.id].at_printer}</td>
                        <td style={{ textAlign: "right" }}><NumBox value={good[m.id] ?? ""} onChange={(v) => setGood((q) => ({ ...q, [m.id]: v }))} /></td>
                        <td style={{ textAlign: "right" }}><NumBox value={bad[m.id] ?? ""} onChange={(v) => setBad((q) => ({ ...q, [m.id]: v }))} /></td>
                        <td style={{ textAlign: "right", fontWeight: 600, color: still(m) < 0 ? "var(--red)" : undefined }}>{still(m)}</td>
                        <td style={{ textAlign: "right" }}><NumBox value={miss[m.id] ?? ""} onChange={(v) => setMiss((q) => ({ ...q, [m.id]: v }))} /></td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--muted)", marginBottom: 10 }}>Items from different orders can come back mixed. Just count each item and size. "Report missing" adds items you expected but did not get to Issues, so you can follow up with the printer.</div>
          {totalBad > 0 && <div style={{ background: "#FBEAE9", color: "#7A0F1E", padding: "10px 12px", borderRadius: 8, fontSize: 13, marginBottom: 8 }}>{totalBad} misprinted item{totalBad > 1 ? "s" : ""} will be put on hold and added to Issues.</div>}
          <div style={{ fontSize: 13, color: "var(--blue)", background: "#E9EFF9", padding: "10px 12px", borderRadius: 8, marginBottom: 12 }}>Adding <strong>{totalGood}</strong> good piece{totalGood === 1 ? "" : "s"} to On hand. This is the step that makes them sellable, and the stock history is updated for you.</div>
          <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={save}>Add to inventory</button>
        </>
      )}
    </Modal>
  );
}

/* ---------------------------------- Outlook ---------------------------------- */
function OutlookView({ merch, pools, onChanged }) {
  const [crit, setCrit] = useState({});
  const rowsFor = (m) => { const p = pools[m.id] || { waiting: 0, at_printer: 0, on_order: 0, on_hold: 0 }; return { ...p, total: m.stock + p.waiting + p.at_printer + p.on_order }; };
  const saveCrit = async (ids, value) => {
    const v = value === "" || value === null ? null : Math.max(0, parseInt(value, 10) || 0);
    const { error } = await supabase.from("merchandise").update({ critical_level: v }).in("id", ids);
    if (error) { alert("Could not save: " + error.message + "\n\nIf this is the first time, run migration_supply_chain.sql in Supabase."); return; }
    setCrit((c) => { const n = { ...c }; ids.forEach((id) => delete n[id]); return n; });
    await onChanged();
  };
  const exportCSV = () => {
    const out = [["Item", "Size", "On hand", "Waiting to print", "At printer", "On order", "On hold", "Total expected", "Critical level"]];
    merch.forEach((m) => { const r = rowsFor(m); out.push([m.item, displaySize(m.size), m.stock, r.waiting, r.at_printer, r.on_order, r.on_hold, r.total, m.critical_level ?? ""]); });
    downloadCSV("inventory_outlook.csv", out);
  };
  const below = merch.filter((m) => m.critical_level != null && rowsFor(m).total <= m.critical_level).length;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
        <div style={{ fontSize: 13, color: "var(--muted)" }}>Total expected = On hand + Waiting to print + At printer + On order. Items on hold are not counted.{below > 0 && <strong style={{ color: "var(--red)", marginLeft: 8 }}>{below} item{below > 1 ? "s" : ""} below the critical level</strong>}</div>
        <button className="bam-btn bam-btn-ghost" onClick={exportCSV}><Download size={14} /> Export Data</button>
      </div>
      <div className="bam-card" style={{ overflow: "auto" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Item</th><th style={{ textAlign: "right" }}>On hand</th><th style={{ textAlign: "right" }}>Waiting to print</th><th style={{ textAlign: "right" }}>At printer</th><th style={{ textAlign: "right" }}>On order</th><th style={{ textAlign: "right" }}>On hold</th><th style={{ textAlign: "right" }}>Total expected</th><th style={{ textAlign: "right" }}>Critical level</th><th></th></tr></thead>
          <tbody>
            {groupByItem(merch).map((g) => (
              <React.Fragment key={g.item}>
                <tr>
                  <td colSpan={7} style={{ background: "#F5F6FA", fontWeight: 600, color: "var(--navy)" }}>{g.item}</td>
                  <td colSpan={2} style={{ background: "#F5F6FA", textAlign: "right", fontSize: 12, color: "var(--muted)" }}>
                    Set for all sizes <input type="number" min="0" className="bam-input" style={{ width: 64, padding: "3px 6px", marginLeft: 6, textAlign: "right", display: "inline-block" }} placeholder="0"
                      onKeyDown={(e) => { if (e.key === "Enter") { saveCrit(g.rows.map((m) => m.id), e.target.value); e.target.value = ""; } }} /> <span style={{ marginLeft: 2 }}>press Enter</span>
                  </td>
                </tr>
                {g.rows.map((m) => {
                  const r = rowsFor(m); const isLow = m.critical_level != null && r.total <= m.critical_level;
                  return (
                    <tr key={m.id} style={isLow ? { background: "#FFF9F9" } : undefined}>
                      <td style={{ paddingLeft: 24 }}>{displaySize(m.size)}</td>
                      <td style={{ textAlign: "right" }}>{m.stock}</td>
                      <td style={{ textAlign: "right" }}>{r.waiting}</td>
                      <td style={{ textAlign: "right" }}>{r.at_printer}</td>
                      <td style={{ textAlign: "right" }}>{r.on_order}</td>
                      <td style={{ textAlign: "right" }}>{r.on_hold}</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{r.total}</td>
                      <td style={{ textAlign: "right" }}>
                        <input type="number" min="0" className="bam-input" style={{ width: 86, padding: "5px 8px", textAlign: "right" }} placeholder="Not set"
                          value={crit[m.id] !== undefined ? crit[m.id] : (m.critical_level ?? "")}
                          onChange={(e) => setCrit((c) => ({ ...c, [m.id]: e.target.value }))}
                          onBlur={(e) => { if (crit[m.id] !== undefined) saveCrit([m.id], e.target.value); }}
                          onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} />
                      </td>
                      <td>{isLow && <Pill tone="red">Below critical level</Pill>}</td>
                    </tr>
                  );
                })}
              </React.Fragment>
            ))}
            {merch.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No merchandise yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 12, color: "#9494AA", marginTop: 10 }}>The critical level is the number at or below which you need to order more. It is checked against Total expected, so items already on the way count.</p>
    </div>
  );
}

/* ---------------------------------- Issues ---------------------------------- */
function IssuesView({ issues, merch, allPlayers, setModal, onChanged }) {
  const [orders, setOrders] = useState([]);
  const [showResolved, setShowResolved] = useState(false);
  useEffect(() => { (async () => {
    const ids = [...new Set(issues.map((i) => i.order_id).filter(Boolean))];
    if (ids.length === 0) { setOrders([]); return; }
    const { data } = await supabase.from("supply_orders").select("*").in("id", ids);
    setOrders(data || []);
  })(); }, [issues]);
  const list = issues.filter((i) => showResolved || i.status !== "resolved");
  const reference = (i) => {
    const o = orders.find((x) => x.id === i.order_id);
    if (o) return `Order ${o.order_no}${o.tracking_no ? ", " + o.tracking_no : ""}`;
    if (i.kind === "customer_return") return `Returned by ${(allPlayers || []).find((p) => p.id === i.player_id)?.name || "a customer"}`;
    if (i.kind === "printer_reject" || i.kind === "printer_shortage") return `Printer, ${fmtDate(i.created_at.slice(0, 10))}`;
    return "";
  };
  const whoToTell = (i) => {
    const o = orders.find((x) => x.id === i.order_id);
    if (i.kind.startsWith("supplier")) return o?.supplier || "Supplier";
    if (i.kind.startsWith("printer")) return "Printer";
    return "Your decision";
  };
  const markReported = async (i) => { const r = await callRpc("supply_resolve_issue", { p_issue: i.id, p_action: "reported", p_qty: null, p_printer: null, p_expected: null, p_note: null }); if (r.ok) await onChanged(); };
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
        <div style={{ fontSize: 13, color: "var(--muted)" }}>Everything to report to your supplier or printer, and every item on hold.</div>
        <label style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Show resolved</label>
      </div>
      <div className="bam-card" style={{ overflow: "auto" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Date</th><th>Type</th><th>Item</th><th style={{ textAlign: "right" }}>Qty</th><th>Who to tell</th><th>Reference</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {list.map((i) => {
              const [tone, text] = ISSUE_STATUS[i.status];
              return (
                <tr key={i.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDate(i.created_at.slice(0, 10))}</td>
                  <td><Pill tone={ISSUE_TONE[i.kind]}>{ISSUE_LABEL[i.kind]}</Pill></td>
                  <td>{skuLabel(merch.find((m) => m.id === i.sku_id))}</td>
                  <td style={{ textAlign: "right", fontWeight: 600 }}>{i.status === "resolved" ? i.qty_original : i.qty}</td>
                  <td>{whoToTell(i)}</td>
                  <td style={{ fontSize: 13, color: "var(--muted)" }}>{reference(i)}{i.note && i.kind === "customer_return" ? `, ${i.note}` : ""}</td>
                  <td><Pill tone={tone}>{text}</Pill>{i.status === "resolved" && i.resolution && <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>{i.resolution}</div>}</td>
                  <td>
                    {i.status !== "resolved" && (
                      <div style={{ display: "flex", gap: 6 }}>
                        {i.status === "to_report" && <button className="bam-btn bam-btn-ghost" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => markReported(i)}>Mark as reported</button>}
                        <button className="bam-btn bam-btn-secondary" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => setModal({ resolve: i })}>Resolve</button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && <tr><td colSpan={8} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No open issues.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ResolveIssueModal({ issue, merch, pools, onClose, onSaved }) {
  const sku = merch.find((m) => m.id === issue.sku_id);
  const holdKinds = ["supplier_reject", "printer_reject", "customer_return"];
  const actions = holdKinds.includes(issue.kind)
    ? [["send_printer", "Send back to the printer to redo"], ...(issue.kind === "supplier_reject" && issue.order_line_id ? [["replacement", "Replacement coming from the supplier"]] : []), ["fixed", "Fixed in the office, add to On hand"], ["writeoff", "Write off, it cannot be sold"]]
    : issue.kind === "supplier_shortage" ? [["cancel_missing", "Supplier will not send it, cancel the missing items"]]
    : [["lost", "Lost at the printer, write off"]];
  const [action, setAction] = useState(actions[0][0]);
  const [qty, setQty] = useState(String(issue.qty));
  const [printer, setPrinter] = useState("");
  const [expected, setExpected] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const q = num(qty);
    if (q < 1 || q > issue.qty) { alert(`Quantity must be between 1 and ${issue.qty}.`); return; }
    setBusy(true);
    const r = await callRpc("supply_resolve_issue", { p_issue: issue.id, p_action: action, p_qty: q, p_printer: printer, p_expected: expected || null, p_note: note });
    setBusy(false);
    if (r.ok) await onSaved();
  };
  return (
    <Modal title={`Resolve: ${ISSUE_LABEL[issue.kind]}`} onClose={onClose}>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>{skuLabel(sku)}, {issue.qty} open</div>
      {actions.map(([id, label]) => (
        <label key={id} style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 12px", border: "1px solid " + (action === id ? "var(--blue)" : "var(--line)"), background: action === id ? "#F2F6FC" : "#fff", borderRadius: 9, marginBottom: 8, cursor: "pointer", fontSize: 14 }}>
          <input type="radio" name="act" checked={action === id} onChange={() => setAction(id)} /> {label}
        </label>
      ))}
      {issue.qty > 1 && (<div style={{ margin: "10px 0" }}><label className="bam-label">How many</label><input type="number" min="1" max={issue.qty} className="bam-input" style={{ width: 100 }} value={qty} onChange={(e) => setQty(e.target.value)} /></div>)}
      {action === "send_printer" && (
        <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
          <div style={{ flex: 2 }}><label className="bam-label">Printer</label><input className="bam-input" value={printer} onChange={(e) => setPrinter(e.target.value)} /></div>
          <div style={{ flex: 1 }}><label className="bam-label">Expected back</label><input type="date" className="bam-input" value={expected} onChange={(e) => setExpected(e.target.value)} /></div>
        </div>
      )}
      {action === "writeoff" && (<div style={{ marginBottom: 10 }}><label className="bam-label">Reason (optional)</label><input className="bam-input" value={note} onChange={(e) => setNote(e.target.value)} /></div>)}
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 6 }} disabled={busy} onClick={save}>Save</button>
    </Modal>
  );
}

/* ---------------------------------- Customer return and refunds ---------------------------------- */
const RETURN_REASONS = ["Badge coming off", "Misprint", "Wrong size", "Damaged", "Other"];
function ReturnModal({ sale, merch, playerName, onClose, onSaved }) {
  const [done, setDone] = useState(null);
  useEffect(() => { (async () => { const { data } = await supabase.from("sale_returns").select("sku_id, qty").eq("sale_id", sale.id); setDone(data || []); })(); }, []);
  const soldBy = {};
  (sale.lines || []).forEach((l) => {
    const ids = l.kind === "kit" ? [l.jerseySkuId, l.shortSkuId] : [l.skuId];
    ids.forEach((id) => { if (id) soldBy[id] = (soldBy[id] || 0) + l.qty; });
  });
  const returned = (id) => sum((done || []).filter((r) => r.sku_id === id), (r) => r.qty);
  const options = Object.keys(soldBy).map((id) => ({ id, left: soldBy[id] - returned(id), m: merch.find((m) => m.id === id) })).filter((o) => o.m && o.left > 0);
  const [skuId, setSkuId] = useState("");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [reasonNote, setReasonNote] = useState("");
  const [resolution, setResolution] = useState("refund");
  const [refund, setRefund] = useState("");
  const [replaceId, setReplaceId] = useState("");
  const [goes, setGoes] = useState("hold");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!skuId && options[0]) setSkuId(options[0].id); }, [done]);
  const sel = options.find((o) => o.id === skuId);
  const unit = (() => { const line = (sale.lines || []).find((l) => l.skuId === skuId); return line ? line.unitPrice : (sel ? sel.m.price : 0); })();
  useEffect(() => { setRefund(String(unit * num(qty))); }, [skuId, qty, done]);
  const save = async () => {
    if (!sel) return;
    const q = num(qty);
    if (q < 1 || q > sel.left) { alert(`You can return between 1 and ${sel.left} of this item.`); return; }
    if (resolution === "refund" && !(Number(refund) > 0)) { alert("Enter the refund amount."); return; }
    if (resolution === "replace" && !replaceId) { alert("Choose the replacement item."); return; }
    setBusy(true);
    const r = await callRpc("supply_customer_return", { p_sale: sale.id, p_sku: skuId, p_qty: q, p_reason: reason === "Other" ? (reasonNote || "Other") : reason + (reasonNote ? ": " + reasonNote : ""), p_resolution: resolution, p_refund: resolution === "refund" ? Number(refund) : null, p_replace_sku: resolution === "replace" ? replaceId : null, p_goes: goes, p_date: todayStr() });
    setBusy(false);
    if (r.ok) await onSaved();
  };
  const Radio = ({ id, cur, set, children }) => (
    <label style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: "9px 12px", border: "1px solid " + (cur === id ? "var(--blue)" : "var(--line)"), background: cur === id ? "#F2F6FA" : "#fff", borderRadius: 9, marginBottom: 8, cursor: "pointer", fontSize: 13.5 }}>
      <input type="radio" style={{ marginTop: 3 }} checked={cur === id} onChange={() => set(id)} /><span>{children}</span>
    </label>
  );
  return (
    <Modal title="Return an item" onClose={onClose}>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>Sale to {playerName(sale.player_id)} on {fmtDate(sale.date)}</div>
      {done === null ? <div style={{ color: "var(--muted)" }}>Loading…</div> : options.length === 0 ? <div>Everything from this sale has already been returned.</div> : (
        <>
          <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
            <div style={{ flex: 3 }}><label className="bam-label">Item returned</label>
              <select className="bam-input" value={skuId} onChange={(e) => setSkuId(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{skuLabel(o.m)} ({o.left} can be returned)</option>)}</select></div>
            <div style={{ flex: 1 }}><label className="bam-label">Quantity</label><input type="number" min="1" max={sel ? sel.left : 1} className="bam-input" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          </div>
          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            <div style={{ flex: 1 }}><label className="bam-label">Reason</label><select className="bam-input" value={reason} onChange={(e) => setReason(e.target.value)}>{RETURN_REASONS.map((r) => <option key={r}>{r}</option>)}</select></div>
            <div style={{ flex: 1 }}><label className="bam-label">Details (optional)</label><input className="bam-input" value={reasonNote} onChange={(e) => setReasonNote(e.target.value)} /></div>
          </div>
          <label className="bam-label">What does the customer get?</label>
          <Radio id="refund" cur={resolution} set={setResolution}><b>Cash refund.</b> Taken off Revenue on today's date.</Radio>
          {resolution === "refund" && (<div style={{ margin: "-2px 0 10px 4px" }}><label className="bam-label">Refund amount (₱)</label><input type="number" className="bam-input" style={{ width: 160 }} value={refund} onChange={(e) => setRefund(e.target.value)} /></div>)}
          <Radio id="replace" cur={resolution} set={setResolution}><b>Replace with another item.</b> No money changes hands.</Radio>
          {resolution === "replace" && (<div style={{ margin: "-2px 0 10px 4px" }}><label className="bam-label">Replacement item</label><MerchSelect options={merch} value={replaceId} onChange={setReplaceId} placeholder="Choose the replacement…" /></div>)}
          <label className="bam-label" style={{ marginTop: 6 }}>Where does the returned item go?</label>
          <Radio id="on_hand" cur={goes} set={setGoes}>Back to On hand. There is nothing wrong with it.</Radio>
          <Radio id="hold" cur={goes} set={setGoes}><b>On hold.</b> It has a defect. It appears in Issues so you can send it for a fix or report it.</Radio>
          <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 8 }} disabled={busy} onClick={save}>Save return</button>
        </>
      )}
    </Modal>
  );
}

function RefundPackageModal({ enr, playerName, onClose, onSaved }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [end, setEnd] = useState(true);
  const [date, setDate] = useState(todayStr());
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!(Number(amount) > 0)) { alert("Enter the refund amount."); return; }
    if (!reason.trim()) { alert("Enter the reason for the refund."); return; }
    setBusy(true);
    const r = await callRpc("supply_refund_enrollment", { p_enrollment: enr.id, p_amount: Number(amount), p_reason: reason, p_end: end, p_date: date });
    setBusy(false);
    if (r.ok) await onSaved();
  };
  return (
    <Modal title="Refund a package" onClose={onClose}>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>{playerName}, {enr.package_name}, {fmtDate(enr.start_date)} to {fmtDate(enr.expiry_date)}</div>
      <div className="bam-card" style={{ padding: "10px 14px", background: "#F9FAFD", marginBottom: 12, fontSize: 13 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}><span>Package price</span><b>{fmtMoney(enr.amount)}</b></div>
        {enr.credits !== null && <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}><span>Sessions used</span><b>{enr.credits - enr.credits_remaining} of {enr.credits}</b></div>}
      </div>
      <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
        <div style={{ flex: 1 }}><label className="bam-label">Refund amount (₱)</label><input type="number" className="bam-input" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div style={{ flex: 1 }}><label className="bam-label">Refund date</label><input type="date" className="bam-input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      <label className="bam-label">Reason</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Moved away" />
      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13.5, marginBottom: 10 }}>
        <input type="checkbox" style={{ marginTop: 3 }} checked={end} onChange={(e) => setEnd(e.target.checked)} />
        <span>End this enrollment. It will show as Refunded and no longer counts as active. Attendance history stays.</span>
      </label>
      <div style={{ fontSize: 12.5, color: "var(--blue)", background: "#E9EFF9", padding: "10px 12px", borderRadius: 8, marginBottom: 12 }}>The refund is taken off Revenue on the refund date. The original payment stays in the records, and the Activity Log shows who did it.</div>
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy} onClick={save}>Save refund</button>
    </Modal>
  );
}


function InventoryTab({ merch, onAddStock, onRemoveStock, pools = {}, embedded }) {
  const [recentLog, setRecentLog] = useState([]);
  useEffect(() => { (async () => { const { data } = await supabase.from("stock_log").select("*").order("created_at", { ascending: false }).limit(300); setRecentLog(data || []); })(); }, []);

  const totalUnits = merch.reduce((s, m) => s + m.stock, 0);
  const totalValue = merch.reduce((s, m) => s + m.stock * m.price, 0);
  const grouped = {};
  merch.forEach((m) => { (grouped[m.item] = grouped[m.item] || []).push(m); });
  const lastRestock = (skuId) => recentLog.find((l) => l.sku_id === skuId && l.qty > 0) || null;
  const latest = recentLog[0];
  const REASON_LABELS = { restock: "Restock", damaged: "Damaged (returned)", lost: "Lost/stolen", correction: "Stock count correction", other: "Other", delivery: "Delivery (no printing)", printer_return: "Back from printer", fixed: "Fixed and put back", customer_return: "Customer return", exchange: "Exchange" };
  const critOf = (m) => (m.critical_level != null ? m.critical_level : 3);
  const isLow = (m) => m.stock <= critOf(m);

  const exportCSV = () => {
    const rows = [["Item", "Size", "Price", "Remaining Stock", "Last Restocked"]];
    Object.keys(grouped).forEach((itemName) => grouped[itemName].forEach((m) => {
      const lr = lastRestock(m.id);
      rows.push([itemName, displaySize(m.size), m.price, m.stock, lr ? fmtDateTime(lr.created_at) : ""]);
    }));
    downloadCSV("inventory.csv", rows);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 4 }}>
        <div>
          {!embedded && <h2 className="bam-display" style={{ fontSize: 21, marginBottom: 4 }}>Inventory</h2>}
          <p style={{ color: "var(--muted)", marginTop: 0, fontSize: 12.5 }}>Items on hand and ready to sell. Use the Add stock icon for items you already have or for corrections. New orders go through the Orders tab.</p>
        </div>
        <button className="bam-btn bam-btn-ghost" onClick={exportCSV}><Download size={14} /> Export Data</button>
      </div>
      <div style={{ display: "flex", gap: 14, marginBottom: 20, flexWrap: "wrap" }}>
        <div className="bam-card" style={{ padding: 16, flex: 1, minWidth: 160 }}><div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Total units in stock</div><div className="bam-display" style={{ fontSize: 24 }}>{totalUnits}</div></div>
        <div className="bam-card" style={{ padding: 16, flex: 1, minWidth: 160 }}><div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Inventory value</div><div className="bam-display" style={{ fontSize: 24 }}>{fmtMoney(totalValue)}</div></div>
        <div className="bam-card" style={{ padding: 16, flex: 1, minWidth: 160 }}><div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Items at or below critical level</div><div className="bam-display" style={{ fontSize: 24, color: "var(--red)" }}>{merch.filter(isLow).length}</div></div>
        <div className="bam-card" style={{ padding: 16, flex: 1.4, minWidth: 220 }}>
          <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600, marginBottom: 4 }}>Latest stock activity</div>
          {latest ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{latest.item}, {displaySize(latest.size)} <span style={{ color: latest.qty >= 0 ? "var(--blue)" : "var(--red)" }}>{latest.qty >= 0 ? "+" : ""}{latest.qty}</span></div>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>{fmtDateTime(latest.created_at)} · {REASON_LABELS[latest.reason] || latest.reason}{latest.note ? ` · ${latest.note}` : ""}</div>
            </>
          ) : <div style={{ fontSize: 13, color: "#9494AA" }}>No stock activity logged yet.</div>}
        </div>
      </div>
      {Object.keys(grouped).map((itemName) => (
        <div key={itemName} className="bam-card" style={{ marginBottom: 14, overflow: "hidden" }}>
          <div style={{ padding: "7px 14px", fontWeight: 500, fontSize: 13.5, borderBottom: "1px solid var(--line)", background: "#F9FAFD" }}>{itemName}</div>
          <div style={{ display: "flex", alignItems: "stretch", flexWrap: "wrap" }}>
            <div style={{ padding: 10, display: "flex", alignItems: "flex-start", justifyContent: "center", flex: "none" }}>
              <Thumb url={itemPhotoFor(merch, itemName)} size={96} radius={10} />
            </div>
            <div style={{ flex: 1, minWidth: 320, overflowX: "auto" }}>
              <table className="bam-table compact" style={{ width: "100%", borderCollapse: "collapse" }}>
                <colgroup><col style={{ width: "17%" }} /><col style={{ width: "21%" }} /><col style={{ width: "13%" }} /><col style={{ width: "33%" }} /><col style={{ width: "16%" }} /></colgroup>
                <thead><tr><th>Size</th><th>Remaining stock</th><th>On the way</th><th>Last restocked</th><th></th></tr></thead>
                <tbody>
                  {grouped[itemName].map((m) => {
                    const lr = lastRestock(m.id);
                    return (
                      <tr key={m.id}>
                        <td>{displaySize(m.size)}</td>
                        <td className={isLow(m) ? "bam-lowstock" : ""}>{m.stock}{isLow(m) && <span className="bam-badge" style={{ marginLeft: 6, background: "#FDEEF0", color: "var(--red)" }}>Low</span>}</td>
                        <td style={{ color: "var(--muted)", fontSize: 12 }}>{(() => { const q = pools[m.id]; const n = q ? q.on_order + q.waiting + q.at_printer : 0; return n > 0 ? n : ""; })()}</td>
                        <td style={{ color: "var(--muted)", fontSize: 12 }}>{lr ? `${fmtDateTime(lr.created_at)} (+${lr.qty})` : "Never"}</td>
                        <td>
                          <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                            <button title="Add stock" aria-label="Add stock" className="bam-btn bam-btn-secondary" style={{ padding: 4 }} onClick={() => onAddStock(m)}><PackagePlus size={15} /></button>
                            <button title="Remove stock" aria-label="Remove stock" className="bam-btn bam-btn-danger" style={{ padding: 4 }} onClick={() => onRemoveStock(m)}><PackageMinus size={15} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ))}
      {merch.length === 0 && <p style={{ color: "#9494AA" }}>No merchandise yet.</p>}
    </div>
  );
}

function RemoveStockModal({ sku, onClose, onSave }) {
  const [qty, setQty] = useState(1);
  const [reason, setReason] = useState("damaged");
  const [note, setNote] = useState("");
  const submit = () => {
    const n = Number(qty);
    if (!n || n <= 0) { alert("Enter a quantity greater than 0."); return; }
    onSave(n, reason, note.trim());
  };
  return (
    <Modal title={`Remove Stock: ${sku.item} (${displaySize(sku.size)})`} onClose={onClose}>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 14 }}>Current stock: <strong>{sku.stock}</strong></div>
      <label className="bam-label">Quantity to remove</label>
      <input type="number" min="1" className="bam-input" style={{ marginBottom: 12 }} value={qty} onChange={(e) => setQty(e.target.value)} />
      <label className="bam-label">Reason</label>
      <select className="bam-input" style={{ marginBottom: 12 }} value={reason} onChange={(e) => setReason(e.target.value)}>
        <option value="damaged">Damaged (returned by customer)</option>
        <option value="lost">Lost / stolen</option>
        <option value="correction">Stock count correction</option>
        <option value="other">Other</option>
      </select>
      <label className="bam-label">Note (optional)</label>
      <input className="bam-input" style={{ marginBottom: 16 }} placeholder="e.g. Torn jersey returned by parent" value={note} onChange={(e) => setNote(e.target.value)} />
      <div style={{ fontSize: 12, color: "#9494AA", marginBottom: 12 }}>This item won't go back into sellable stock. Logged with today's date, time, and your username automatically.</div>
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Remove Stock</button>
    </Modal>
  );
}

function AddStockModal({ sku, onClose, onSave, onGoOrders }) {
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const submit = () => { const n = Number(qty); if (!n || n <= 0) { alert("Enter a quantity greater than 0."); return; } onSave(n, note.trim()); };
  return (
    <Modal title={`Add Stock: ${sku.item} (${displaySize(sku.size)})`} onClose={onClose}>
      <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 12 }}>Current stock: <strong>{sku.stock}</strong></div>
      <div style={{ background: "#FFF6DC", color: "#5E4A12", borderRadius: 8, padding: "10px 12px", fontSize: 13, marginBottom: 14 }}>
        <b>Did these come from the printer or a supplier?</b> Items that came back from the printer should go through Orders, then Receive from printer, so the order and printer counts stay correct. Use Add Stock only for items you already have, or for a count correction.
        {onGoOrders && <div style={{ marginTop: 8 }}><button type="button" className="bam-btn bam-btn-ghost" style={{ padding: "4px 10px", fontSize: 12, background: "#fff" }} onClick={onGoOrders}>Go to Orders</button></div>}
      </div>
      <label className="bam-label">Quantity to add</label>
      <input type="number" min="1" className="bam-input" style={{ marginBottom: 12 }} value={qty} onChange={(e) => setQty(e.target.value)} />
      <label className="bam-label">Note (optional)</label>
      <input className="bam-input" style={{ marginBottom: 16 }} placeholder="e.g. Restock from supplier" value={note} onChange={(e) => setNote(e.target.value)} />
      <div style={{ fontSize: 12, color: "#9494AA", marginBottom: 12 }}>Logged with today's date, time, and your username automatically.</div>
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Add stock anyway</button>
    </Modal>
  );
}

/* -------------------------------- Daily Sales (date-range scoped) -------------------------------- */
function SalesTab({ players, allPlayers, merch, user, onSaleRecorded, onEnroll }) {
  const [mode, setMode] = useState("merch");
  const [date, setDate] = useState(todayStr());
  const [playerId, setPlayerId] = useState("");
  const [lines, setLines] = useState([]);
  const [discountPeso, setDiscountPeso] = useState(0);
  const [saleResetN, setSaleResetN] = useState(0);
  const [discountNote, setDiscountNote] = useState("");
  const [pickerKind, setPickerKind] = useState("single");
  const [pickerSkuId, setPickerSkuId] = useState("");
  const [pickerJerseyId, setPickerJerseyId] = useState("");
  const [pickerShortId, setPickerShortId] = useState("");
  const [pickerQty, setPickerQty] = useState(1);
  const thumbFor = (skuId) => { const m = merch.find((x) => x.id === skuId); return m ? itemPhotoFor(merch, m.item) : null; };
  const [dayList, setDayList] = useState([]);
  const [returnsBySale, setReturnsBySale] = useState({});
  const [refundsToday, setRefundsToday] = useState([]);
  const [returnSale, setReturnSale] = useState(null);
  const [exportFrom, setExportFrom] = useState(todayStr());
  const [exportTo, setExportTo] = useState(todayStr());

  const loadDay = async () => {
    const { data } = await supabase.from("sales").select("*").eq("date", date).order("created_at", { ascending: false });
    setDayList(data || []);
    const ids = (data || []).map((x) => x.id);
    const rr = ids.length ? await supabase.from("sale_returns").select("sale_id, sku_id, qty, resolution, reason").in("sale_id", ids) : { data: [] };
    const map = {}; (rr.data || []).forEach((x) => { (map[x.sale_id] = map[x.sale_id] || []).push(x); });
    setReturnsBySale(map);
    const rf = await supabase.from("refunds").select("*").eq("refund_date", date).order("created_at", { ascending: false });
    setRefundsToday(rf.error ? [] : (rf.data || []));
  };
  useEffect(() => { loadDay(); }, [date]);

  const jerseyOptions = merch.filter((m) => m.item.toLowerCase().includes("jersey"));
  const shortOptions = merch.filter((m) => m.item.toLowerCase().includes("short"));
  const reserved = (skuId) => lines.reduce((s, l) => s + ((l.skuId === skuId || l.jerseySkuId === skuId || l.shortSkuId === skuId) ? l.qty : 0), 0);
  const availableStock = (skuId) => { const m = merch.find((x) => x.id === skuId); return m ? m.stock - reserved(skuId) : 0; };

  const addLine = () => {
    if (pickerKind === "single") {
      if (!pickerSkuId) { alert("Choose an item."); return; }
      const m = merch.find((x) => x.id === pickerSkuId);
      if (availableStock(pickerSkuId) < pickerQty) { alert(`Only ${availableStock(pickerSkuId)} left in stock.`); return; }
      setLines((ls) => [...ls, { id: uid(), kind: "single", skuId: pickerSkuId, label: `${m.item}, ${displaySize(m.size)}`, unitPrice: m.price, qty: pickerQty }]);
    } else {
      if (!pickerJerseyId || !pickerShortId) { alert("Choose both a jersey and a short for the kit."); return; }
      if (availableStock(pickerJerseyId) < pickerQty || availableStock(pickerShortId) < pickerQty) { alert("Not enough stock for one of the kit components."); return; }
      const j = merch.find((x) => x.id === pickerJerseyId); const s = merch.find((x) => x.id === pickerShortId);
      setLines((ls) => [...ls, { id: uid(), kind: "kit", jerseySkuId: pickerJerseyId, shortSkuId: pickerShortId, label: `Full Kit: ${j.item} (${displaySize(j.size)}) + ${s.item} (${displaySize(s.size)})`, unitPrice: FULL_KIT_PRICE, qty: pickerQty }]);
    }
    setPickerSkuId(""); setPickerJerseyId(""); setPickerShortId(""); setPickerQty(1);
  };
  const removeLine = (id) => setLines((ls) => ls.filter((l) => l.id !== id));
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const discountAmount = Math.min(subtotal, Math.max(0, Number(discountPeso) || 0));
  const discountPct = subtotal > 0 ? Math.round((discountAmount / subtotal) * 10000) / 100 : 0;
  const total = Math.max(0, subtotal - discountAmount);

  const completeSale = async () => {
    if (!playerId) { alert("Select the player this sale is connected to."); return; }
    if (lines.length === 0) { alert("Add at least one item."); return; }
    const { error: saleErr } = await supabase.from("sales").insert({ date, player_id: playerId, lines, discount: discountAmount, discount_pct: discountPct, discount_note: discountNote.trim() || null, subtotal, total, created_by: user.id });
    if (saleErr) { alert(saleErr.message); return; }
    for (const line of lines) {
      const ids = line.kind === "kit" ? [line.jerseySkuId, line.shortSkuId] : [line.skuId];
      for (const skuId of ids) {
        const m = merch.find((x) => x.id === skuId);
        if (m) await supabase.from("merchandise").update({ stock: m.stock - line.qty }).eq("id", skuId);
      }
    }
    setLines([]); setDiscountPeso(0); setSaleResetN((n) => n + 1); setDiscountNote(""); setPlayerId("");
    await loadDay();
    await onSaleRecorded();
  };

  const voidSale = async (sale) => {
    if (returnsBySale[sale.id]) { alert("This sale has a return or refund recorded, so it cannot be voided. The return already adjusted stock and Revenue."); return; }
    if (!confirm("Void this sale? Stock will be restored.")) return;
    for (const line of sale.lines) {
      const ids = line.kind === "kit" ? [line.jerseySkuId, line.shortSkuId] : [line.skuId];
      for (const skuId of ids) {
        const m = merch.find((x) => x.id === skuId);
        if (m) await supabase.from("merchandise").update({ stock: m.stock + line.qty }).eq("id", skuId);
      }
    }
    await supabase.from("sales").delete().eq("id", sale.id);
    await loadDay();
    await onSaleRecorded();
  };

  const playerName = (id) => (allPlayers || players).find((p) => p.id === id)?.name || "Unknown";

  const exportCSV = async () => {
    const { data } = await supabase.from("sales").select("*").gte("date", exportFrom).lte("date", exportTo).order("date");
    const rows = [["Date", "Player", "Items", "Subtotal", "Discount %", "Discount Amount", "Discount Note", "Total"]];
    (data || []).forEach((s) => rows.push([s.date, playerName(s.player_id), s.lines.map((l) => `${l.label} ×${l.qty}`).join("; "), s.subtotal, s.discount_pct || "", s.discount, s.discount_note || "", s.total]));
    downloadCSV(`sales_${exportFrom}_to_${exportTo}.csv`, rows);
  };

  return (
    <div>
      <h2 className="bam-display" style={{ fontSize: 21, marginBottom: 16 }}>Daily Sales</h2>
      <div className="bam-card" style={{ padding: 18, marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          {[["enroll", "Enrollment"], ["merch", "Merchandise"]].map(([id, label]) => (
            <button key={id} className="bam-btn" style={{ background: mode === id ? "var(--blue)" : "#fff", color: mode === id ? "#fff" : "var(--blue)", border: "1px solid var(--blue)" }} onClick={() => setMode(id)}>{label}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          {mode === "merch" && <div style={{ flex: "1 1 160px" }}><label className="bam-label">Date</label><DatePick value={date} onChange={setDate} /></div>}
          <div style={{ flex: "2 1 220px" }}>
            <label className="bam-label">Player</label>
            <PlayerSelect players={players} value={playerId} onChange={setPlayerId} />
          </div>
        </div>
        {mode === "enroll" && (
          <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 14, background: "#F9F9FC" }}>
            <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 10 }}>Enroll the player in a package, camp or season package. This is the same as Enroll on the Players page: you choose the package, the start date and any discount, and the first payment is recorded.</div>
            <button className="bam-btn bam-btn-primary" onClick={() => { if (!playerId) { alert("Select the player to enroll."); return; } onEnroll(playerId); }}><CreditCard size={14} /> Choose package and enroll</button>
          </div>
        )}
        <div style={{ display: mode === "merch" ? "block" : "none" }}>
        <div style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 12, marginBottom: 14, background: "#F9F9FC" }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <button className="bam-btn" style={{ background: pickerKind === "single" ? "var(--navy)" : "#fff", color: pickerKind === "single" ? "#fff" : "var(--navy)", border: "1px solid var(--line)" }} onClick={() => setPickerKind("single")}>Single item</button>
            <button className="bam-btn" style={{ background: pickerKind === "kit" ? "var(--navy)" : "#fff", color: pickerKind === "kit" ? "#fff" : "var(--navy)", border: "1px solid var(--line)" }} onClick={() => setPickerKind("kit")}>Full Kit</button>
          </div>
          {pickerKind === "single" ? (
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 10 }}>
              <Thumb url={thumbFor(pickerSkuId)} size={56} />
              <MerchSelect options={merch} value={pickerSkuId} onChange={setPickerSkuId} placeholder="Choose item…" stockOf={(m) => availableStock(m.id)} showPrice />
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
              <Thumb url={thumbFor(pickerJerseyId)} size={56} />
              <MerchSelect style={{ flex: 1, minWidth: 180 }} options={jerseyOptions} value={pickerJerseyId} onChange={setPickerJerseyId} placeholder="Choose jersey…" stockOf={(m) => availableStock(m.id)} />
              <Thumb url={thumbFor(pickerShortId)} size={56} />
              <MerchSelect style={{ flex: 1, minWidth: 180 }} options={shortOptions} value={pickerShortId} onChange={setPickerShortId} placeholder="Choose short…" stockOf={(m) => availableStock(m.id)} />
            </div>
          )}
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <label className="bam-label" style={{ margin: 0 }}>Qty</label>
            <button title="Less" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => setPickerQty((q) => Math.max(1, q - 1))}><Minus size={13} /></button>
            <span style={{ minWidth: 24, textAlign: "center", fontWeight: 700 }}>{pickerQty}</span>
            <button title="More" className="bam-btn bam-btn-ghost" style={{ padding: 6 }} onClick={() => setPickerQty((q) => q + 1)}><Plus size={13} /></button>
            <button className="bam-btn bam-btn-secondary" style={{ marginLeft: "auto" }} onClick={addLine}><Plus size={14} /> Add to sale</button>
          </div>
        </div>
        {lines.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            {lines.map((l) => (
              <div key={l.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 4px", borderBottom: "1px solid var(--line)", fontSize: 13 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Thumb url={thumbFor(l.kind === "kit" ? l.jerseySkuId : l.skuId)} size={36} radius={6} /><span>{l.label} <span style={{ color: "var(--muted)" }}>× {l.qty}</span></span></span>
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>{fmtMoney(l.unitPrice * l.qty)}<button title="Remove from sale" className="bam-btn bam-btn-danger" style={{ padding: 4 }} onClick={() => removeLine(l.id)}><X size={12} /></button></span>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: 280 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}><span>Subtotal</span><span>{fmtMoney(subtotal)}</span></div>
            <DiscountField key={"sd" + saleResetN} label="Discount" base={subtotal} onChange={setDiscountPeso} />
            {discountAmount > 0 && (
              <input className="bam-input" style={{ marginBottom: 10, fontSize: 12 }} placeholder="Reason for discount (optional)" value={discountNote} onChange={(e) => setDiscountNote(e.target.value)} />
            )}
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 16, borderTop: "1px solid var(--line)", paddingTop: 8, marginBottom: 12 }}><span>Total</span><span>{fmtMoney(total)}</span></div>
            <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={completeSale}>Complete Sale</button>
          </div>
        </div>
        </div>
      </div>
      <h3 style={{ fontSize: 15, marginBottom: 10 }}>Sales on {fmtDate(date)}</h3>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Player</th><th>Items</th><th>Discount</th><th>Total</th><th></th></tr></thead>
          <tbody>
            {dayList.map((s) => (
              <tr key={s.id}>
                <td style={{ fontWeight: 600 }}>{playerName(s.player_id)}</td>
                <td style={{ fontSize: 13, color: "var(--muted)" }}>{s.lines.map((l) => `${l.label} ×${l.qty}`).join(", ")}
                  {(returnsBySale[s.id] || []).map((r, i) => { const m = merch.find((x) => x.id === r.sku_id); return <div key={i} style={{ color: "var(--red)", marginTop: 2 }}>Returned: {m ? `${m.item}, ${displaySize(m.size)}` : "item"} ×{r.qty}, {r.resolution === "refund" ? "refunded" : "replaced"}</div>; })}
                </td>
                <td>{fmtMoney(s.discount)}</td>
                <td style={{ fontWeight: 700 }}>{fmtMoney(s.total)}</td>
                <td><div style={{ display: "flex", gap: 6 }}>
                  <button title="Return an item from this sale" className="bam-btn bam-btn-ghost" style={{ padding: "5px 10px", fontSize: 12 }} onClick={() => setReturnSale(s)}>Return</button>
                  <button title="Void sale" className="bam-btn bam-btn-danger" style={{ padding: 6 }} onClick={() => voidSale(s)}><Trash2 size={13} /></button>
                </div></td>
              </tr>
            ))}
            {dayList.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No sales recorded for this date.</td></tr>}
          </tbody>
        </table>
      </div>
      {refundsToday.length > 0 && (
        <div className="bam-card" style={{ padding: "12px 16px", marginTop: 12, borderLeft: "3px solid var(--red)" }}>
          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>Refunds on {fmtDate(date)}</div>
          {refundsToday.map((r) => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "3px 0" }}>
              <span>{playerName(r.player_id)}, {r.kind === "sale" ? "merchandise" : "package"}{r.reason ? `, ${r.reason}` : ""}</span>
              <b style={{ color: "var(--red)" }}>-{fmtMoney(r.amount)}</b>
            </div>
          ))}
        </div>
      )}
      {returnSale && <ReturnModal sale={returnSale} merch={merch} playerName={playerName} onClose={() => setReturnSale(null)} onSaved={async () => { setReturnSale(null); await loadDay(); await onSaleRecorded(); }} />}

      <div className="bam-card" style={{ padding: 16, marginTop: 16, display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>Export sales report</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" className="bam-input" style={{ width: 150 }} value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
            <span style={{ color: "var(--muted)", fontSize: 13 }}>to</span>
            <input type="date" className="bam-input" style={{ width: 150 }} value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
          </div>
        </div>
        <button className="bam-btn bam-btn-ghost" onClick={exportCSV}><Download size={14} /> Export Data</button>
      </div>
    </div>
  );
}

/* --------------------------------- Match Days --------------------------------- */
function MatchDaysTab({ players, allPlayers, user }) {
  const [date, setDate] = useState(todayStr());
  const [playerId, setPlayerId] = useState("");
  const [amount, setAmount] = useState("");
  const [discount, setDiscount] = useState(0);
  const [resetN, setResetN] = useState(0);
  const [note, setNote] = useState("");
  const [dayList, setDayList] = useState([]);
  const [exportFrom, setExportFrom] = useState(todayStr());
  const [exportTo, setExportTo] = useState(todayStr());

  const loadDay = async () => {
    const { data } = await supabase.from("match_payments").select("*").eq("date", date).order("created_at", { ascending: false });
    setDayList(data || []);
  };
  useEffect(() => { loadDay(); }, [date]);

  const total = Math.max(0, (Number(amount) || 0) - (Number(discount) || 0));
  const playerName = (id) => (allPlayers || players).find((p) => p.id === id)?.name || "Unknown";

  const submit = async () => {
    if (!playerId) { alert("Select the player this payment is connected to."); return; }
    if (!amount || Number(amount) <= 0) { alert("Enter an amount."); return; }
    const { error } = await supabase.from("match_payments").insert({ date, player_id: playerId, amount: Number(amount), discount: Number(discount) || 0, note: note.trim() || null, created_by: user.id });
    if (error) { alert(error.message); return; }
    setPlayerId(""); setAmount(""); setDiscount(0); setNote(""); setResetN((n) => n + 1);
    await loadDay();
  };

  const voidPayment = async (mp) => {
    if (!confirm("Void this payment?")) return;
    await supabase.from("match_payments").delete().eq("id", mp.id);
    await loadDay();
  };

  const exportData = async () => {
    const { data } = await supabase.from("match_payments").select("*").gte("date", exportFrom).lte("date", exportTo).order("date");
    const rows = [["Date", "Player", "Amount", "Discount", "Total", "Note"]];
    (data || []).forEach((mp) => rows.push([mp.date, playerName(mp.player_id), mp.amount, mp.discount, Math.max(0, mp.amount - mp.discount), mp.note || ""]));
    downloadCSV(`match_days_${exportFrom}_to_${exportTo}.csv`, rows);
  };

  return (
    <div>
      <h2 className="bam-display" style={{ fontSize: 21, marginBottom: 16 }}>Match Days</h2>
      <p style={{ fontSize: 12, color: "#9494AA", marginTop: -10, marginBottom: 16 }}>For one-off tournament/match fees, not tied to attendance marking.</p>
      <div className="bam-card" style={{ padding: 18, marginBottom: 20 }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <div style={{ flex: "1 1 160px" }}><label className="bam-label">Date</label><DatePick value={date} onChange={setDate} /></div>
          <div style={{ flex: "2 1 220px" }}>
            <label className="bam-label">Player</label>
            <PlayerSelect players={players} value={playerId} onChange={setPlayerId} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <div style={{ flex: "1 1 160px" }}><label className="bam-label">Amount (₱)</label><input type="number" className="bam-input" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></div>
          <div style={{ flex: "1 1 220px" }}><DiscountField key={"md" + resetN} label="Discount" base={Number(amount) || 0} onChange={setDiscount} /></div>
        </div>
        <label className="bam-label">Notes: what this payment is for (e.g. tournament name)</label>
        <input className="bam-input" style={{ marginBottom: 14 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Milo Cup Regional Qualifiers" />
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: 220 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 16, borderTop: "1px solid var(--line)", paddingTop: 8, marginBottom: 12 }}><span>Total</span><span>{fmtMoney(total)}</span></div>
            <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Record Payment</button>
          </div>
        </div>
      </div>
      <h3 style={{ fontSize: 15, marginBottom: 10 }}>Payments on {fmtDate(date)}</h3>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Player</th><th>Note</th><th>Discount</th><th>Total</th><th></th></tr></thead>
          <tbody>
            {dayList.map((mp) => (
              <tr key={mp.id}>
                <td style={{ fontWeight: 600 }}>{playerName(mp.player_id)}</td>
                <td style={{ fontSize: 13, color: "var(--muted)" }}>{mp.note || ""}</td>
                <td>{fmtMoney(mp.discount)}</td>
                <td style={{ fontWeight: 700 }}>{fmtMoney(Math.max(0, mp.amount - mp.discount))}</td>
                <td><button title="Void payment" className="bam-btn bam-btn-danger" style={{ padding: 6 }} onClick={() => voidPayment(mp)}><Trash2 size={13} /></button></td>
              </tr>
            ))}
            {dayList.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No match day payments recorded for this date.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="bam-card" style={{ padding: 16, marginTop: 16, display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>Export match day payments</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" className="bam-input" style={{ width: 150 }} value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
            <span style={{ color: "var(--muted)", fontSize: 13 }}>to</span>
            <input type="date" className="bam-input" style={{ width: 150 }} value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
          </div>
        </div>
        <button className="bam-btn bam-btn-ghost" onClick={exportData}><Download size={14} /> Export Data</button>
      </div>
    </div>
  );
}

/* --------------------------------- Revenue (date-range scoped) --------------------------------- */
function RevenueTab({ players }) {
  const [rangeFrom, setRangeFrom] = useState(todayStr());
  const [rangeTo, setRangeTo] = useState(todayStr());
  const [rows, setRows] = useState([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [totalToday, setTotalToday] = useState(0);
  const [totalMonth, setTotalMonth] = useState(0);
  const [totalAllTime, setTotalAllTime] = useState(0);
  const playerName = (id) => players.find((p) => p.id === id)?.name || "Unknown";
  const today = todayStr();
  const thisMonth = today.slice(0, 7);

  const loadRange = async () => {
    setLoadingRows(true);
    const [pay, sales, matches, refs] = await Promise.all([
      supabase.from("payment_log").select("*").gte("created_at", rangeFrom).lt("created_at", addDays(rangeTo, 1)),
      supabase.from("sales").select("*").gte("date", rangeFrom).lte("date", rangeTo),
      supabase.from("match_payments").select("*").gte("date", rangeFrom).lte("date", rangeTo),
      supabase.from("refunds").select("*").gte("refund_date", rangeFrom).lte("refund_date", rangeTo),
    ]);
    const combined = [
      ...((refs.data || []).map((r) => ({ id: r.id, date: r.refund_date, at: r.created_at, type: "Refund", player: playerName(r.player_id), description: `${r.kind === "sale" ? "Merchandise refund" : "Package refund"}${r.reason ? ", " + r.reason : ""}`, amount: -Number(r.amount) }))),
      ...(pay.data || []).map((p) => ({ id: p.id, date: p.created_at.slice(0, 10), at: p.created_at, type: "Enrollment", player: playerName(p.player_id), description: `${p.package_name}, ${p.term_label}`, amount: p.amount })),
      ...(sales.data || []).map((s) => ({ id: s.id, date: s.date, at: s.created_at, type: "Merchandise", player: playerName(s.player_id), description: s.lines.map((l) => `${l.label} ×${l.qty}`).join(", "), amount: s.total })),
      ...(matches.data || []).map((m) => ({ id: m.id, date: m.date, at: m.created_at, type: "Match Day", player: playerName(m.player_id), description: m.note || "Match day payment", amount: Math.max(0, m.amount - m.discount) })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    setRows(combined);
    setLoadingRows(false);
  };
  useEffect(() => { loadRange(); }, [rangeFrom, rangeTo]);

  useEffect(() => {
    (async () => {
      const [payToday, saleToday, matchToday, payMonth, saleMonth, matchMonth, payAll, saleAll, matchAll, refToday, refMonth, refAll] = await Promise.all([
        supabase.from("payment_log").select("amount").gte("created_at", today).lt("created_at", addDays(today, 1)),
        supabase.from("sales").select("total").eq("date", today),
        supabase.from("match_payments").select("amount, discount").eq("date", today),
        supabase.from("payment_log").select("amount").gte("created_at", thisMonth + "-01"),
        supabase.from("sales").select("total").gte("date", thisMonth + "-01"),
        supabase.from("match_payments").select("amount, discount").gte("date", thisMonth + "-01"),
        supabase.from("payment_log").select("amount"),
        supabase.from("sales").select("total"),
        supabase.from("match_payments").select("amount, discount"),
        supabase.from("refunds").select("amount").eq("refund_date", today),
        supabase.from("refunds").select("amount").gte("refund_date", thisMonth + "-01"),
        supabase.from("refunds").select("amount"),
      ]);
      const sum = (r, key) => (r.data || []).reduce((s, x) => s + Number(x[key] || 0), 0);
      const matchNet = (r) => (r.data || []).reduce((s, x) => s + Math.max(0, Number(x.amount || 0) - Number(x.discount || 0)), 0);
      setTotalToday(sum(payToday, "amount") + sum(saleToday, "total") + matchNet(matchToday) - sum(refToday, "amount"));
      setTotalMonth(sum(payMonth, "amount") + sum(saleMonth, "total") + matchNet(matchMonth) - sum(refMonth, "amount"));
      setTotalAllTime(sum(payAll, "amount") + sum(saleAll, "total") + matchNet(matchAll) - sum(refAll, "amount"));
    })();
  }, []);

  const rangeTotal = rows.reduce((s, x) => s + x.amount, 0);
  const exportCSV = () => {
    const csvRows = [["Date/Time", "Type", "Player", "Description", "Amount"]];
    rows.forEach((x) => csvRows.push([fmtDateTimeCSV(x.at), x.type, x.player, x.description, x.amount]));
    downloadCSV(`enrollment_${rangeFrom}_to_${rangeTo}.csv`, csvRows);
  };

  const stat = (label, value, color) => (
    <div className="bam-card" style={{ padding: 16, flex: 1, minWidth: 160 }}>
      <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600, marginBottom: 6 }}>{label}</div>
      <div className="bam-display" style={{ fontSize: 22, color }}>{fmtMoney(value)}</div>
    </div>
  );

  const typeBadge = (type) => {
    const map = { Enrollment: { bg: "#E9EFF9", fg: "var(--blue)" }, Merchandise: { bg: "#FFF6DC", fg: "#8A6D1F" }, "Match Day": { bg: "#FBEAE9", fg: "var(--maroon)" }, Refund: { bg: "#FBEAE9", fg: "var(--red)" } };
    const c = map[type] || { bg: "#F2F2F5", fg: "var(--muted)" };
    return <span className="bam-badge" style={{ background: c.bg, color: c.fg }}>{type}</span>;
  };

  return (
    <div>
      <h2 className="bam-display" style={{ fontSize: 21, marginBottom: 16 }}>Enrollment</h2>
      <div style={{ display: "flex", gap: 14, marginBottom: 20, flexWrap: "wrap" }}>
        {stat("Today", totalToday, "var(--maroon)")}
        {stat("This Month", totalMonth, "var(--blue)")}
        {stat("All-Time", totalAllTime, "var(--navy)")}
      </div>
      <div className="bam-card" style={{ padding: 16, marginBottom: 16, display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div className="bam-label" style={{ marginBottom: 6 }}>Coverage dates</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" className="bam-input" style={{ width: 150 }} value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} />
            <span style={{ color: "var(--muted)", fontSize: 13 }}>to</span>
            <input type="date" className="bam-input" style={{ width: 150 }} value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} />
          </div>
        </div>
        <span style={{ fontSize: 13, color: "var(--muted)" }}>{rows.length} transaction{rows.length === 1 ? "" : "s"} · {fmtMoney(rangeTotal)} total</span>
        <button className="bam-btn bam-btn-ghost" style={{ marginLeft: "auto" }} onClick={exportCSV}><Download size={14} /> Export Data</button>
      </div>
      <div className="bam-card" style={{ overflow: "hidden" }}>
        <table className="bam-table" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Player</th><th>Description</th><th>Amount</th></tr></thead>
          <tbody>
            {loadingRows ? <tr><td colSpan={6} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>Loading…</td></tr> : rows.map((x) => (
              <tr key={x.type + x.id}>
                <td>{fmtDate(x.date)}</td>
                <td>{new Date(x.at).toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit" })}</td>
                <td>{typeBadge(x.type)}</td>
                <td style={{ fontWeight: 600 }}>{x.player}</td>
                <td style={{ fontSize: 13, color: "var(--muted)" }}>{x.description}</td>
                <td style={{ fontWeight: 700, color: x.amount < 0 ? "var(--red)" : undefined }}>{x.amount < 0 ? "-" + fmtMoney(-x.amount) : fmtMoney(x.amount)}</td>
              </tr>
            ))}
            {!loadingRows && rows.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "#9494AA", padding: 24 }}>No transactions in this date range.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* --------------------------------- Modals: forms --------------------------------- */
function PlayerModal({ player, parents, onClose, onSave, onNewParent, onUploadPhoto }) {
  const [name, setName] = useState(player.name || "");
  const [nickname, setNickname] = useState(player.nickname || "");
  const [birthDate, setBirthDate] = useState(player.birth_date || "");
  const [parentId, setParentId] = useState(player.parent_id || "");
  const [parent2Id, setParent2Id] = useState(player.parent2_id || "");
  const [uploading, setUploading] = useState(false);
  const submit = () => {
    if (!name || !birthDate || !parentId) { alert("Name, birth date, and parent are all required."); return; }
    if (parent2Id && parent2Id === parentId) { alert("The second parent or guardian must be a different person."); return; }
    onSave({ id: player.id, name, nickname: nickname.trim(), birthDate, parentId, parent2Id });
  };
  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    await onUploadPhoto(player.id, file);
    setUploading(false);
  };
  return (
    <Modal title={player.id ? "Edit Player" : "Add Player"} onClose={onClose}>
      {player.id ? (
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
          <Avatar player={player} size={64} />
          <div>
            <label className="bam-label" style={{ marginBottom: 6 }}>Photo</label>
            <label className="bam-btn bam-btn-ghost" style={{ cursor: "pointer", display: "inline-flex" }}>
              {uploading ? "Uploading…" : "Choose photo…"}
              <input type="file" accept="image/*" onChange={handlePhoto} disabled={uploading} style={{ display: "none" }} />
            </label>
            <p style={{ fontSize: 11, color: "var(--muted)", marginTop: 6, marginBottom: 0 }}>Automatically cropped to a square.</p>
          </div>
        </div>
      ) : (
        <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>Save the player first, then reopen Edit to add a photo.</p>
      )}
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 2 }}><label className="bam-label">Player's Name</label><input className="bam-input" style={{ marginBottom: 12 }} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div style={{ flex: 1 }}><label className="bam-label">Nickname</label><input className="bam-input" style={{ marginBottom: 12 }} placeholder="Optional" value={nickname} onChange={(e) => setNickname(e.target.value)} /></div>
      </div>
      <label className="bam-label">Birth Date</label>
      <DOBPick style={{ marginBottom: 12 }} value={birthDate} onChange={setBirthDate} />
      <label className="bam-label">Parent or guardian</label>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <select className="bam-input" value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">Select parent or guardian…</option>
          {parents.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.relationship || "Parent"})</option>)}
        </select>
        <button className="bam-btn bam-btn-ghost" onClick={onNewParent}><Plus size={14} /> New</button>
      </div>
      <label className="bam-label">Second parent or guardian (optional)</label>
      <select className="bam-input" style={{ marginBottom: 16 }} value={parent2Id} onChange={(e) => setParent2Id(e.target.value)}>
        <option value="">None</option>
        {parents.filter((p) => p.id !== parentId).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.relationship || "Parent"})</option>)}
      </select>
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Save Player</button>
    </Modal>
  );
}

function ParentModal({ parent, onClose, onSave }) {
  const [name, setName] = useState(parent.name || "");
  const [phone, setPhone] = useState(parent.phone || "");
  const [email, setEmail] = useState(parent.email || "");
  const [relationship, setRelationship] = useState(parent.relationship || "Mother");
  const submit = () => {
    if (!name.trim()) { alert("The name is required."); return; }
    if (!phone.trim()) { alert("A phone number is required."); return; }
    onSave({ id: parent.id, name: name.trim(), relationship, phone: phone.trim(), email: email.trim() });
  };
  return (
    <Modal title={parent.id ? "Edit Parent or Guardian" : "Add Parent or Guardian"} onClose={onClose}>
      <label className="bam-label">Name</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={name} onChange={(e) => setName(e.target.value)} />
      <label className="bam-label">Parent or guardian</label>
      <select className="bam-input" style={{ marginBottom: 12 }} value={relationship} onChange={(e) => setRelationship(e.target.value)}>
        {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
        {!RELATIONSHIPS.includes(relationship) && <option value={relationship}>{relationship}</option>}
      </select>
      <label className="bam-label">Phone</label>
      <input className="bam-input" style={{ marginBottom: 12 }} value={phone} onChange={(e) => setPhone(e.target.value)} />
      <label className="bam-label">Email (optional)</label>
      <input className="bam-input" style={{ marginBottom: 16 }} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Save</button>
    </Modal>
  );
}

function EnrollModal({ player, packages, merch, onClose, onSave }) {
  const [packageId, setPackageId] = useState(packages[0]?.id || "");
  const [start, setStart] = useState(todayStr());
  const [jerseySkuId, setJerseySkuId] = useState("");
  const [shortSkuId, setShortSkuId] = useState("");
  const [plan, setPlan] = useState("annual");
  const [prorateAdjustment, setProrateAdjustment] = useState(0);
  const [discount, setDiscount] = useState(0);
  const pkg = packages.find((p) => p.id === packageId);
  const isCamp = pkg?.category === "camp";
  const isSeason = pkg?.category === "season";

  const jerseyOptions = merch.filter((m) => m.item.toLowerCase().includes("jersey"));
  const shortOptions = merch.filter((m) => m.item.toLowerCase().includes("short"));

  // Figure out what the very first payment would be, before submitting
  let baseFirstPayment = 0, planTerms = 1;
  if (isSeason) {
    const planDef = SEASON_PLANS.find((p) => p.key === plan);
    planTerms = planDef.terms;
    baseFirstPayment = Number(pkg?.[planDef.amountField]) || 0; // per-term amount, already what's due first
  } else if (pkg) {
    planTerms = pkg.terms;
    baseFirstPayment = pkg.terms > 1 ? pkg.amount / pkg.terms : pkg.amount;
  }
  const totalReduction = (Number(discount) || 0) + (isSeason ? (Number(prorateAdjustment) || 0) : 0);
  const firstPaymentDue = Math.max(0, baseFirstPayment - totalReduction);

  const submit = () => {
    if (!packageId) { alert("Choose a package."); return; }
    if (isCamp) {
      if (!jerseySkuId || !shortSkuId) { alert("Choose the jersey and shorts size for this player's camp kit."); return; }
      onSave(packageId, pkg.camp_start_date, { jerseySkuId, shortsSkuId: shortSkuId }, { discount });
    } else if (isSeason) {
      onSave(packageId, start, null, { plan, prorateAdjustment, discount });
    } else {
      onSave(packageId, start, null, { discount });
    }
  };

  return (
    <Modal title={`Enroll ${player ? player.name : ""}`} onClose={onClose}>
      <label className="bam-label">Package</label>
      <select className="bam-input" style={{ marginBottom: 12 }} value={packageId} onChange={(e) => setPackageId(e.target.value)}>
        {packages.map((p) => <option key={p.id} value={p.id}>{p.name}{p.category !== "season" ? `, ${fmtMoney(p.amount)}` : ""}</option>)}
      </select>
      {pkg && (
        <div className="bam-card" style={{ padding: 12, marginBottom: 12, background: "#F9F9FC" }}>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>{pkg.description}</div>
          <div style={{ fontSize: 13, marginTop: 4 }}>
            {isCamp
              ? `${fmtDate(pkg.camp_start_date)} → ${fmtDate(pkg.camp_end_date)} · unlimited attendance · kit included`
              : isSeason
              ? `Season window: ${fmtDate(pkg.camp_start_date)} → ${fmtDate(pkg.camp_end_date)} · this player's own coverage runs 1 year from their start date below`
              : <>{pkg.credits !== null ? `${pkg.credits} credits` : "Unlimited sessions"} · expires {pkg.expiry_days} days after start{pkg.terms > 1 ? ` · ${pkg.terms} terms of ${fmtMoney(pkg.amount / pkg.terms)}` : ""}</>}
          </div>
        </div>
      )}

      {isCamp ? (
        <>
          <label className="bam-label">Jersey (kit)</label>
          <div style={{ marginBottom: 12 }}><MerchSelect options={jerseyOptions} value={jerseySkuId} onChange={setJerseySkuId} placeholder="Choose jersey size…" /></div>
          <label className="bam-label">Shorts (kit)</label>
          <div style={{ marginBottom: 16 }}><MerchSelect options={shortOptions} value={shortSkuId} onChange={setShortSkuId} placeholder="Choose shorts size…" /></div>
          <p style={{ fontSize: 11, color: "var(--muted)", marginTop: -10, marginBottom: 16 }}>One of each will be deducted from inventory automatically.</p>
        </>
      ) : isSeason ? (
        <>
          <label className="bam-label">Player's Start Date</label>
          <input type="date" className="bam-input" style={{ marginBottom: 12 }} value={start} onChange={(e) => setStart(e.target.value)} />
          <label className="bam-label">Payment Plan</label>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {SEASON_PLANS.map((p) => (
              <button key={p.key} type="button" className="bam-btn" style={{ flex: 1, justifyContent: "center", background: plan === p.key ? "var(--navy)" : "#fff", color: plan === p.key ? "#fff" : "var(--navy)", border: "1px solid var(--line)" }} onClick={() => setPlan(p.key)}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="bam-card" style={{ padding: 10, marginBottom: 12, background: "#F9F9FC", fontSize: 12, color: "var(--muted)" }}>
            {plan === "annual" && `One-time payment of ${fmtMoney(pkg[SEASON_PLANS[0].amountField])}. Coverage: ${fmtDate(start)} → ${fmtDate(addDays(start, 365))}.`}
            {plan === "semi_annual" && `2 payments of ${fmtMoney(pkg[SEASON_PLANS[1].amountField])} each. 2nd payment due ${fmtDate(addMonths(start, 6))}. Coverage: ${fmtDate(start)} → ${fmtDate(addDays(start, 365))}.`}
            {plan === "quarterly" && `4 payments of ${fmtMoney(pkg[SEASON_PLANS[2].amountField])} each, due every 3 months from the start date. Coverage: ${fmtDate(start)} → ${fmtDate(addDays(start, 365))}.`}
          </div>
          <label className="bam-label">Pro-rated Adjustment (₱): if joining after the season already started</label>
          <input type="number" className="bam-input" style={{ marginBottom: 12 }} value={prorateAdjustment} onChange={(e) => setProrateAdjustment(e.target.value)} />
          <DiscountField label="Total discount: e.g. returning player, sibling discount" base={baseFirstPayment} onChange={setDiscount} />
          <div className="bam-card" style={{ padding: 12, marginBottom: 16, background: "#E9EFF9" }}>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>First payment due today</div>
            <div className="bam-display" style={{ fontSize: 20 }}>{fmtMoney(firstPaymentDue)}</div>
          </div>
        </>
      ) : (
        <>
          <label className="bam-label">Start Date</label>
          <input type="date" className="bam-input" style={{ marginBottom: 12 }} value={start} onChange={(e) => setStart(e.target.value)} />
          <DiscountField label="Discount" base={baseFirstPayment} onChange={setDiscount} />
          {pkg && (
            <div className="bam-card" style={{ padding: 12, marginBottom: 16, background: "#E9EFF9" }}>
              <div style={{ fontSize: 12, color: "var(--muted)" }}>{pkg.terms > 1 ? "First payment due today" : "Amount due today"}</div>
              <div className="bam-display" style={{ fontSize: 20 }}>{fmtMoney(firstPaymentDue)}</div>
            </div>
          )}
        </>
      )}
      <button className="bam-btn bam-btn-primary" style={{ width: "100%", justifyContent: "center" }} onClick={submit}>Confirm Enrollment</button>
    </Modal>
  );
}
