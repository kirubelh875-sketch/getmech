/* GetMech data, constants, and persistence */

export const G = "var(--g)";
export const G_DARK = "var(--g-dark)";
export const G_LIGHT = "var(--g-light)";
export const ORANGE = "var(--orange)";
export const RED = "var(--red)";
export const INK = "var(--ink)";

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

/* Compass bearing from point a to point b, in degrees (0=N, 90=E). */
export function bearingBetween(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => (r * 180) / Math.PI;
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}
export function compassDir(deg) {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
}

/* Fixed date format, independent of the device's locale settings —
   toLocaleDateString() was showing "23/07/2026" on some phones and
   "7/23/2026" on others for the exact same date. */
export function formatDate(d = new Date()) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/* Form validation */
export function isValidPhone(phone) {
  const cleaned = phone.replace(/[\s-]/g, "");
  // Ethiopian mobile numbers: +2519XXXXXXXX, 2519XXXXXXXX, or 09XXXXXXXX (9 or 7 series)
  return /^(\+251|251|0)[79]\d{8}$/.test(cleaned);
}
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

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
/* Thrown when an uploaded photo fails a basic sanity check (blank,
   too small, or unreadable). Caught by callers to show a message —
   this does NOT verify a document is a genuine/real ID, only that
   it's a real, non-blank photo of *something*. Actual document
   authenticity still needs a human reviewer (see the admin panel)
   or a paid ID-verification service (e.g. Smile ID, Onfido). */
export class ImageQualityError extends Error {}

export function shrinkImage(file, maxDim = 800, quality = 0.7) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new ImageQualityError("Please upload an image file (JPG or PNG)."));
      return;
    }
    if (file.size < 8000) {
      reject(new ImageQualityError("That file is too small to be a real photo — please upload a clear photo of the document."));
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (img.width < 300 || img.height < 200) {
          reject(new ImageQualityError("That image is too low-resolution — please upload a clearer photo."));
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);

        // Reject near-blank / single-color images (e.g. a screenshot of a
        // blank screen, or an all-white/black placeholder) using a quick
        // grayscale variance check over the downsized image.
        const { data } = ctx.getImageData(0, 0, c.width, c.height);
        let sum = 0, sumSq = 0;
        const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
          sum += gray; sumSq += gray * gray;
        }
        const mean = sum / n;
        const variance = sumSq / n - mean * mean;
        if (variance < 60) {
          reject(new ImageQualityError("That image looks blank or a single flat color — please upload an actual photo of the document."));
          return;
        }

        resolve(c.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => reject(new ImageQualityError("Couldn't read that file as an image."));
      img.src = r.result;
    };
    r.onerror = () => reject(new ImageQualityError("Couldn't read that file."));
    r.readAsDataURL(file);
  });
}
