/* GetMech data, constants, and persistence */

export const G = "#1B7A5E";
export const G_DARK = "#14604A";
export const G_LIGHT = "#E6F2EE";
export const ORANGE = "#D65A2A";
export const RED = "#C93A2B";
export const INK = "#22312C";

/* Real Addis Ababa coordinates */
export const AREAS = {
  Piassa: { lat: 9.0356, lng: 38.75 },
  Kazanchis: { lat: 9.0161, lng: 38.7699 },
  Megenagna: { lat: 9.0204, lng: 38.8018 },
  CMC: { lat: 9.0192, lng: 38.8296 },
  Ayat: { lat: 9.0296, lng: 38.8724 },
  Bole: { lat: 8.9936, lng: 38.7873 },
  Gerji: { lat: 8.9955, lng: 38.8146 },
  Sarbet: { lat: 8.9899, lng: 38.742 },
};
export const AREA_NAMES = Object.keys(AREAS);
export const ADDIS_CENTER = { lat: 9.01, lng: 38.79 };

/* Haversine distance in km between two {lat,lng} points */
export function kmBetween(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)) * 10) / 10;
}

export function nearestArea(pos) {
  let best = AREA_NAMES[0], bd = Infinity;
  for (const n of AREA_NAMES) {
    const d = kmBetween(pos, AREAS[n]);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

export const PROBLEMS = [
  { id: "wheel", en: "Wheel change", am: "ጎማ መቀየር", icon: "🛞", den: "Flat tire or wheel swap", dam: "የተነፈሰ ጎማ" },
  { id: "battery", en: "Battery problem", am: "የባትሪ ችግር", icon: "🔋", den: "Dead battery, jump start", dam: "ባትሪ ሞቷል" },
  { id: "towing", en: "Car towing", am: "መኪና መጎተት", icon: "🚛", den: "Tow to a garage", dam: "ወደ ጋራዥ መጎተት" },
  { id: "engine", en: "Engine trouble", am: "የሞተር ችግር", icon: "⚙️", den: "Won't start, overheating", dam: "አይነሳም / ይሞቃል" },
  { id: "fuel", en: "Out of fuel", am: "ነዳጅ አልቋል", icon: "⛽", den: "Fuel delivery", dam: "ነዳጅ ማድረስ" },
  { id: "idk", en: "I don't know", am: "አላውቅም", icon: "❓", den: "A mechanic will diagnose it", dam: "መካኒክ ይመረምረዋል" },
];
export const pGet = (id) => PROBLEMS.find((p) => p.id === id);

export const ID_TYPES = [
  { id: "national", en: "National ID (Fayda)", am: "ብሔራዊ መታወቂያ (ፋይዳ)" },
  { id: "kebele", en: "Kebele ID", am: "የቀበሌ መታወቂያ" },
  { id: "license", en: "Driver's License", am: "የመንጃ ፍቃድ" },
  { id: "passport", en: "Passport", am: "ፓስፖርት" },
];

/* No fake seed data — the platform starts empty and fills up as real
   drivers and mechanics register. */

/* Price helpers */
export function priceText(m, problem, t) {
  const p = m.services[problem];
  if (p == null) return t("quote on call", "በስልክ ዋጋ");
  if (problem === "towing") return `${p} + ${m.towPerKm}/${t("km", "ኪ.ሜ")}`;
  if (m.neg?.[problem]) return `${t("from", "ከ")} ${p}`;
  return `${p}`;
}
export function estPrice(m, problem, dist) {
  const p = m.services[problem];
  if (p == null) return null;
  if (problem === "towing") return Math.round(p + m.towPerKm * dist);
  return p;
}

/* localStorage persistence (safe in a real deployed site) */
const KEY = "getmech:v1";
export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable — app still works in memory */
  }
}
export function clearState() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/* Shrink an uploaded image before storing (max 800px, JPEG 70%) so ID
   and problem photos stay small enough for the database and realtime. */
export function shrinkImage(file, maxDim = 800, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = r.result;
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}
