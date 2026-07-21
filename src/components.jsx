/* Shared UI — all components live at MODULE scope so React never
   remounts them mid-typing (this was the cause of the input bug). */
import { G, G_DARK, ORANGE, RED, INK, AREA_NAMES } from "./data.js";

export function Pin({ size = 56 }) {
  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 100 110" fill="none">
      <path d="M50 4C27 4 9 22 9 45c0 29 41 61 41 61s41-32 41-61C91 22 73 4 50 4Z" fill={G} />
      <circle cx="50" cy="43" r="25" fill="white" stroke="#8ECBB4" strokeWidth="3.5" />
      <line x1="41" y1="34" x2="59" y2="52" stroke={G} strokeWidth="11" strokeLinecap="round" />
      <circle cx="41" cy="34" r="6.5" fill="white" stroke={G} strokeWidth="5" />
      <circle cx="59" cy="52" r="6.5" fill="white" stroke={G} strokeWidth="5" />
      <circle cx="79" cy="15" r="8.5" fill={ORANGE} />
    </svg>
  );
}

export function Logo({ small }) {
  return (
    <div className="flex items-center gap-2">
      <Pin size={small ? 30 : 44} />
      <div className="font-extrabold tracking-tight leading-none" style={{ color: G, fontSize: small ? 21 : 28 }}>
        GetMech
      </div>
    </div>
  );
}

export function Btn({ children, onClick, variant = "solid", full, disabled, sm, type = "button" }) {
  const styles =
    variant === "solid" ? { background: disabled ? "#9CC5B8" : G, color: "white" }
    : variant === "orange" ? { background: ORANGE, color: "white" }
    : variant === "red" ? { background: RED, color: "white" }
    : { background: "white", color: G, border: `2px solid ${G}` };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`font-semibold rounded-xl transition-all ${sm ? "px-3 py-1.5 text-xs" : "px-5 py-3 text-sm"} ${full ? "w-full" : ""} hover:opacity-90 active:scale-95`}
      style={styles}>{children}</button>
  );
}

export function Field({ label, ...props }) {
  return (
    <label className="block mb-3">
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: G_DARK }}>{label}</span>
      <input {...props} className="mt-1 w-full rounded-xl border-2 px-4 py-2.5 text-sm outline-none focus:shadow-md"
        style={{ borderColor: "#CFE5DD", color: INK }} />
    </label>
  );
}

export function Select({ label, value, onChange, children }) {
  return (
    <label className="block mb-3">
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: G_DARK }}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border-2 px-4 py-2.5 text-sm outline-none bg-white"
        style={{ borderColor: "#CFE5DD", color: INK }}>
        {children}
      </select>
    </label>
  );
}

export function AreaSelect({ label, value, onChange }) {
  return (
    <Select label={label} value={value} onChange={onChange}>
      {AREA_NAMES.map((a) => <option key={a}>{a}</option>)}
    </Select>
  );
}

export function VerifiedBadge({ t }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full text-white ml-1.5" style={{ background: G }}>
      ✓ {t("Verified", "የተረጋገጠ")}
    </span>
  );
}

export function StarPick({ onChange }) {
  return (
    <div className="text-3xl select-none">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} onClick={() => onChange(n)} className="px-0.5 transition-transform hover:scale-125">
          <span style={{ color: "#F5A623" }}>★</span>
        </button>
      ))}
    </div>
  );
}

export function Card({ title, subtitle, children }) {
  return (
    <div className="max-w-md mx-auto bg-white rounded-3xl shadow-sm border-2 p-6 mt-4" style={{ borderColor: "#E3EFEA" }}>
      <h2 className="text-xl font-extrabold" style={{ color: INK }}>{title}</h2>
      <p className="text-sm text-gray-500 mb-5">{subtitle}</p>
      {children}
    </div>
  );
}

export function Shell({ children, user, lang, onLang, onLogo, onLogout, t }) {
  return (
    <div className="min-h-screen" style={{ background: "#F7FBF9", fontFamily: "system-ui, sans-serif" }}>
      <header className="bg-white border-b px-4 py-2.5 flex items-center justify-between sticky top-0 z-[1000]" style={{ borderColor: "#E3EFEA" }}>
        <button onClick={onLogo}><Logo small /></button>
        <div className="flex items-center gap-3 text-sm">
          <button onClick={onLang} className="text-xs font-bold px-2.5 py-1 rounded-full border-2" style={{ borderColor: G, color: G }}>
            {lang === "en" ? "አማ" : "EN"}
          </button>
          {user && (<>
            <span className="text-gray-600 hidden sm:inline">{user.role === "mechanic" ? "🔧" : "🚗"} {user.name}</span>
            <button onClick={onLogout} className="font-semibold" style={{ color: ORANGE }}>{t("Log out", "ውጣ")}</button>
          </>)}
        </div>
      </header>
      <main className="max-w-3xl mx-auto p-5 pb-16">{children}</main>
    </div>
  );
}

export function IdSection({ t, idTypes, idType, setIdType, idNumber, setIdNumber, onIdPhoto, idPhoto, lang }) {
  return (
    <div className="rounded-xl p-3 mb-4 text-xs" style={{ background: "#F1F7F4" }}>
      <div className="font-bold mb-2" style={{ color: G_DARK }}>🪪 {t("Identification (required)", "መታወቂያ (ግዴታ)")}</div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <select value={idType} onChange={(e) => setIdType(e.target.value)}
          className="rounded-lg border-2 px-2 py-2 bg-white" style={{ borderColor: "#CFE5DD" }}>
          {idTypes.map((i) => <option key={i.id} value={i.id}>{lang === "am" ? i.am : i.en}</option>)}
        </select>
        <input placeholder={t("ID number", "የመታወቂያ ቁጥር")} value={idNumber} onChange={(e) => setIdNumber(e.target.value)}
          className="rounded-lg border-2 px-2 py-2" style={{ borderColor: "#CFE5DD" }} />
      </div>
      <div className="text-gray-500 mb-1">{t("Photo of your ID (front side)", "የመታወቂያዎ ፎቶ (የፊት ገጽ)")}</div>
      <input type="file" accept="image/*" onChange={onIdPhoto} />
      {idPhoto && <img src={idPhoto} alt="ID" className="mt-2 rounded-lg max-h-20" />}
      <p className="text-[10px] text-gray-400 mt-1.5">
        {t("Used only to verify your identity and keep the platform safe. Never shown publicly.", "ማንነትዎን ለማረጋገጥ ብቻ ይውላል። በይፋ አይታይም።")}
      </p>
    </div>
  );
}
