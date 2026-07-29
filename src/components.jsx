/* Shared UI — all components live at MODULE scope so React never
   remounts them mid-typing (this was the cause of the input bug). */
import { useState } from "react";
import { Car, Wrench, IdCard, Check, Star, Sun, Moon } from "lucide-react";
import { G, G_DARK, ORANGE, RED, INK, AREA_NAMES, bearingBetween, compassDir, kmBetween } from "./data.js";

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
    : { background: "var(--card-bg)", color: G, border: `2px solid ${G}` };
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`font-semibold rounded-xl transition-all ${sm ? "px-3 py-1.5 text-xs" : "px-5 py-3 text-sm"} ${full ? "w-full" : ""} hover:opacity-90 active:scale-95`}
      style={styles}>{children}</button>
  );
}

export function Field({ label, error, ...props }) {
  return (
    <label className="block mb-3">
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: G_DARK }}>{label}</span>
      <input {...props} className="mt-1 w-full rounded-xl border-2 px-4 py-2.5 text-sm outline-none focus:shadow-md"
        style={{ borderColor: error ? RED : "var(--border-soft)", color: INK }} />
      {error && (
        <span className="block mt-1 text-[11px] font-semibold" style={{ color: RED }}>{error}</span>
      )}
    </label>
  );
}

export function Select({ label, value, onChange, children }) {
  return (
    <label className="block mb-3">
      <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: G_DARK }}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border-2 px-4 py-2.5 text-sm outline-none bg-white"
        style={{ borderColor: "var(--border-soft)", color: INK }}>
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
      <Check size={11} className="inline -mt-0.5" /> {t("Verified", "የተረጋገጠ")}
    </span>
  );
}

export function StarPick({ onChange }) {
  return (
    <div className="text-3xl select-none">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} onClick={() => onChange(n)} className="px-0.5 transition-transform hover:scale-125">
          <Star size={26} style={{ color: "#F5A623" }} className="fill-current" />
        </button>
      ))}
    </div>
  );
}

export function Card({ title, subtitle, children }) {
  return (
    <div className="max-w-md mx-auto bg-white rounded-3xl shadow-sm border-2 p-6 mt-4" style={{ borderColor: "var(--border)" }}>
      <h2 className="text-xl font-extrabold" style={{ color: INK }}>{title}</h2>
      <p className="text-sm text-gray-500 mb-5">{subtitle}</p>
      {children}
    </div>
  );
}

export function CompassWidget({ from, to, t }) {
  if (!from || !to) return null;
  const bearing = bearingBetween(from, to);
  const dist = kmBetween(from, to);
  const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}&travelmode=driving`;
  return (
    <div className="rounded-2xl border-2 p-3 flex items-center gap-3 mt-2" style={{ borderColor: "var(--border-soft)", background: "var(--panel)" }}>
      <svg width="44" height="44" viewBox="0 0 44 44" style={{ flexShrink: 0 }}>
        <circle cx="22" cy="22" r="20" fill="var(--card-bg)" stroke="var(--border)" strokeWidth="2" />
        <g transform={`rotate(${bearing} 22 22)`}>
          <path d="M22 8 L28 26 L22 21 L16 26 Z" fill={ORANGE} />
        </g>
      </svg>
      <div className="flex-1">
        <div className="text-sm font-bold" style={{ color: INK }}>
          {t("Head", "አቅጣጫ")} {compassDir(bearing)} · {dist} {t("km", "ኪ.ሜ")}
        </div>
        <a href={gmapsUrl} target="_blank" rel="noreferrer" className="text-xs underline font-semibold" style={{ color: G }}>
          {t("Open turn-by-turn in Google Maps →", "በGoogle Maps ውስጥ ክፈት →")}
        </a>
      </div>
    </div>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(document.documentElement.getAttribute("data-theme") === "dark");
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
    try { localStorage.setItem("getmech:theme", next ? "dark" : "light"); } catch { /* ignore */ }
  };
  return (
    <button onClick={toggle} aria-label="Toggle dark mode"
      className="text-xs font-bold px-2.5 py-1 rounded-full border-2" style={{ borderColor: G, color: G }}>
      {dark ? <Sun size={14} /> : <Moon size={14} />}
    </button>
  );
}

export function Shell({ children, user, lang, onLang, onLogo, onLogout, t }) {
  return (
    <div className="min-h-screen" style={{ background: "var(--bg)", fontFamily: "system-ui, sans-serif" }}>
      <header className="bg-white border-b px-4 py-2.5 flex items-center justify-between sticky top-0 z-[1000]" style={{ borderColor: "var(--border)" }}>
        <button onClick={onLogo}><Logo small /></button>
        <div className="flex items-center gap-3 text-sm">
          <ThemeToggle />
          <button onClick={onLang} className="text-xs font-bold px-2.5 py-1 rounded-full border-2" style={{ borderColor: G, color: G }}>
            {lang === "en" ? "አማ" : "EN"}
          </button>
          {user && (<>
            <span className="text-gray-600 hidden sm:inline">{user.role === "mechanic" ? <Wrench size={13} className="inline" /> : <Car size={13} className="inline" />} {user.name}</span>
            <button onClick={onLogout} className="font-semibold" style={{ color: ORANGE }}>{t("Log out", "ውጣ")}</button>
          </>)}
        </div>
      </header>
      <main className="max-w-3xl mx-auto p-5 pb-16">{children}</main>
    </div>
  );
}

export function TermsCheckbox({ t, checked, onChange, error }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4">
      <label className="flex items-start gap-2 text-xs" style={{ color: INK }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5" />
        <span>
          {t("I agree to the ", "እስማማለሁ ")}
          <button type="button" onClick={() => setOpen(true)} className="underline font-semibold" style={{ color: G }}>
            {t("Terms of Service", "አጠቃቀም ደንቦች")}
          </button>
          {t(", including how my ID and contact info are used.", "፣ መታወቂያዬ እና የመገኛ መረጃዬ እንዴት ጥቅም ላይ እንደሚውል ጨምሮ።")}
        </span>
      </label>
      {error && <div className="mt-1 text-[11px] font-semibold" style={{ color: RED }}>{error}</div>}
      {open && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.5)" }} onClick={() => setOpen(false)}>
          <div className="max-w-md w-full max-h-[80vh] overflow-y-auto rounded-2xl p-5" style={{ background: "var(--card-bg)" }} onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold mb-3" style={{ color: INK }}>{t("Terms of Service", "አጠቃቀም ደንቦች")}</h3>
            <div className="text-xs space-y-2 text-gray-600">
              <p>{t("GetMech connects drivers with independent mechanics in Addis Ababa. GetMech does not employ mechanics and is not a party to the repair agreement between a driver and a mechanic.", "GetMech በአዲስ አበባ አሽከርካሪዎችን ከገለልተኛ መካኒኮች ጋር ያገናኛል።")}</p>
              <p>{t("You confirm the name, phone/email, and ID information you provide are accurate and belong to you.", "የሚያቀርቡት ስም፣ ስልክ/ኢሜይል እና የመታወቂያ መረጃ ትክክለኛ እና የእርስዎ መሆኑን ያረጋግጣሉ።")}</p>
              <p>{t("ID documents are collected only to verify identity and are visible only to you and GetMech administrators — never shown publicly or to other drivers/mechanics.", "የመታወቂያ ሰነዶች ማንነትን ለማረጋገጥ ብቻ ይሰበሰባሉ እና ለእርስዎ እና ለGetMech አስተዳዳሪዎች ብቻ ይታያሉ።")}</p>
              <p>{t("Prices are set by each mechanic and negotiated between the driver and mechanic directly; GetMech may charge a service fee on completed jobs.", "ዋጋዎች በእያንዳንዱ መካኒክ ይወሰናሉ።")}</p>
              <p>{t("Being marked 'Verified' reflects that a trade license was reviewed by GetMech staff; it is not a guarantee of work quality, and GetMech is not liable for disputes, damages, or losses arising from a repair.", "'የተረጋገጠ' ምልክት የንግድ ፍቃድ በሠራተኞች እንደተገመገመ ያሳያል፤ የስራ ጥራት ዋስትና አይደለም።")}</p>
              <p>{t("Misrepresenting your identity, submitting fraudulent ID documents, or misusing the platform may result in account removal.", "ማንነትዎን በስህተት ማቅረብ ወይም መድረኩን አላግባብ መጠቀም መለያ እንዲወገድ ሊያደርግ ይችላል።")}</p>
              <p>{t("This is a pilot service; features and terms may change as GetMech grows.", "ይህ የሙከራ አገልግሎት ነው፤ ባህሪያት እና ደንቦች GetMech እያደገ ሲሄድ ሊለወጡ ይችላሉ።")}</p>
            </div>
            <Btn full onClick={() => setOpen(false)} sm={false}>{t("Close", "ዝጋ")}</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

export function IdSection({ t, idTypes, idType, setIdType, idNumber, setIdNumber, onIdPhoto, idPhoto, lang, error, photoError }) {
  return (
    <div className="rounded-xl p-3 mb-4 text-xs" style={{ background: "var(--panel)" }}>
      <div className="font-bold mb-2" style={{ color: G_DARK }}><IdCard size={15} className="inline -mt-0.5 mr-1" /> {t("Identification (required)", "መታወቂያ (ግዴታ)")}</div>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <select value={idType} onChange={(e) => setIdType(e.target.value)}
          className="rounded-lg border-2 px-2 py-2 bg-white" style={{ borderColor: "var(--border-soft)" }}>
          {idTypes.map((i) => <option key={i.id} value={i.id}>{lang === "am" ? i.am : i.en}</option>)}
        </select>
        <input placeholder={t("ID number", "የመታወቂያ ቁጥር")} value={idNumber} onChange={(e) => setIdNumber(e.target.value)}
          className="rounded-lg border-2 px-2 py-2" style={{ borderColor: error ? RED : "var(--border-soft)" }} />
      </div>
      {error && <div className="font-semibold mb-1" style={{ color: RED }}>{error}</div>}
      <div className="text-gray-500 mb-1">{t("Photo of your ID (front side)", "የመታወቂያዎ ፎቶ (የፊት ገጽ)")}</div>
      <input type="file" accept="image/*" capture="environment" onChange={onIdPhoto} />
      {photoError && <div className="font-semibold mt-1" style={{ color: RED }}>{photoError}</div>}
      {idPhoto && <img src={idPhoto} alt="ID" className="mt-2 rounded-lg max-h-20" />}
      <p className="text-[10px] text-gray-400 mt-1.5">
        {t("Used only to verify your identity and keep the platform safe. Never shown publicly.", "ማንነትዎን ለማረጋገጥ ብቻ ይውላል። በይፋ አይታይም።")}
      </p>
    </div>
  );
}
