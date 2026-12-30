import { useState, useEffect, useCallback, useRef } from "react";
import {
  Car, Wrench, AlertTriangle, CheckCircle2, MapPin, CreditCard, IdCard,
  Flag, Camera, Smartphone, Landmark, Banknote, Phone, History, Lock,
  Wallet, Download, Pencil, Mail, LocateFixed, X, Check, SearchX, Star,
} from "lucide-react";
import {
  G, G_DARK, G_LIGHT, ORANGE, RED, INK,
  AREAS, PROBLEMS, ID_TYPES, pGet, kmBetween, nearestArea,
  priceText, estPrice, isValidPhone, isValidEmail, bearingBetween, formatDate,
  loadState, saveState, clearState, shrinkImage, ImageQualityError,
} from "./data.js";
import { supabase, hasSupabase } from "./supabase.js";
import {
  dbLoad, dbSubscribe, dbIsAdmin, dbInsertMechanic, dbUpdateMechanic, dbDeleteMechanic,
  dbLoadMechanicIds, dbLoadAllMechanicIds, dbInsertMechanicId, dbLoadMechanicByOwner,
  dbInsertDriver, dbUpdateDriver, dbLoadDriverByOwner, dbLoadAllDrivers, dbDeleteDriver,
  rpcCreateRequest, rpcAcceptRequest, rpcUpdateRequestStage, rpcUpdateMechPos,
  rpcCompleteRequest, rpcCancelRequest, rpcSubmitReview, rpcReportJob,
} from "./store.js";
import { Pin, Logo, Btn, Field, AreaSelect, Select, VerifiedBadge, StarPick, Card, Shell, IdSection, ThemeToggle, TermsCheckbox, CompassWidget } from "./components.jsx";
import MapView from "./MapView.jsx";

/* All layout components are imported from module scope — nothing is
   defined inside App, so inputs keep focus while typing. */

const saved = loadState();

export default function App() {
  const [lang, setLang] = useState(saved?.lang ?? "en");
  const t = useCallback((en, am) => (lang === "am" && am ? am : en), [lang]);
  const pName = (id) => (lang === "am" ? pGet(id).am : pGet(id).en);

  const [view, _setView] = useState("landing");
  const setView = (v) => {
    _setView(v);
    window.history.pushState({ view: v }, "", "");
  };
  useEffect(() => {
    window.history.replaceState({ view: "landing" }, "", "");
    const onPop = (e) => _setView(e.state?.view || "landing");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [user, setUser] = useState(saved?.user ?? null);
  const [mechanics, setMechanics] = useState(saved?.mechanics ?? []);
  const [requests, setRequests] = useState(saved?.requests ?? []);
  const [history, setHistory] = useState(saved?.history ?? []);

  /* driver flow */
  const [problem, setProblem] = useState(null);
  const [driverPos, setDriverPos] = useState(saved?.driverPos ?? { ...AREAS.Bole });
  const [gpsMsg, setGpsMsg] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState(null);
  const [lockedMech, setLockedMech] = useState(null);
  const [active, setActive] = useState(null);
  const [payOpen, setPayOpen] = useState(false);
  const [paid, setPaid] = useState(null);
  const [rated, setRated] = useState(false);
  const [rateDriver, setRateDriver] = useState(null);

  /* auth form */
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const [idType, setIdType] = useState("national");
  const [idNumber, setIdNumber] = useState("");
  const [idPhoto, setIdPhoto] = useState(null);
  const [mechPrices, setMechPrices] = useState({});
  const [mechNeg, setMechNeg] = useState({});
  const [towPerKm, setTowPerKm] = useState("100");
  const [license, setLicense] = useState(false);
  const [licenseDoc, setLicenseDoc] = useState(null);
  const [mechPhoto, setMechPhoto] = useState(null);
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [mechPassword, setMechPassword] = useState("");
  const [mechLoginEmail, setMechLoginEmail] = useState("");
  const [mechLoginPassword, setMechLoginPassword] = useState("");
  const [mechLoginError, setMechLoginError] = useState("");
  const [mechLoginBusy, setMechLoginBusy] = useState(false);
  const [mechBusy, setMechBusy] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotError, setForgotError] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [adminMechIds, setAdminMechIds] = useState({}); // { [mechId]: {idType, idNumber, idPhoto, licenseDoc} }
  const [adminDrivers, setAdminDrivers] = useState([]);
  const [adminMechIdsLoaded, setAdminMechIdsLoaded] = useState(false);
  const [declinedIds, setDeclinedIds] = useState(() => new Set());
  const [pendingRating, setPendingRating] = useState(null);
  const [reviewText, setReviewText] = useState("");
  const [mechPendingRating, setMechPendingRating] = useState(null);
  const [mechReviewText, setMechReviewText] = useState("");
  const [reportingJob, setReportingJob] = useState(null);
  const [reportText, setReportText] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  /* Validate the shared auth form (name / phone / email / ID number).
     Returns an errors object; empty object means the form is valid. */
  const validateAuthForm = (role) => {
    const errs = {};
    if (!form.name.trim()) errs.name = t("Name is required", "ስም ያስፈልጋል");
    if (!form.phone.trim() && !form.email.trim()) {
      errs.phone = t("Enter a phone number or email", "ስልክ ወይም ኢሜይል ያስገቡ");
    } else {
      if (form.phone.trim() && !isValidPhone(form.phone)) {
        errs.phone = t("Enter a valid Ethiopian phone number, e.g. 0912345678", "ትክክለኛ ስልክ ቁጥር ያስገቡ፣ ለምሳሌ 0912345678");
      }
      if (form.email.trim() && !isValidEmail(form.email)) {
        errs.email = t("Enter a valid email address", "ትክክለኛ ኢሜይል ያስገቡ");
      }
    }
    if (!idNumber.trim()) errs.idNumber = t("ID number is required", "የመታወቂያ ቁጥር ያስፈልጋል");
    if (role === "mechanic" && form.phone.trim() && mechanics.some((m) => m.phone === form.phone.trim() && m.id !== user?.id)) {
      errs.phone = t("A mechanic is already registered with this phone number.", "ይህ ስልክ ቁጥር ቀድሞ በሌላ መካኒክ ተመዝግቧል።");
    }
    if (!agreedTerms) errs.terms = t("You must agree to the Terms of Service to continue", "ለመቀጠል የአጠቃቀም ደንቦችን መስማማት አለብዎት");
    // Both roles get a real login (so they can prove ownership of their
    // data and log back in later) whenever Supabase is connected.
    if ((role === "mechanic" || role === "driver") && hasSupabase) {
      if (!form.email.trim() || !isValidEmail(form.email)) {
        errs.email = t("A valid email is required to create your mechanic account", "የመካኒክ መለያ ለመክፈት ትክክለኛ ኢሜይል ያስፈልጋል");
      }
      if (!mechPassword || mechPassword.length < 8) {
        errs.mechPassword = t("Choose a password with at least 8 characters", "ቢያንስ 8 ፊደላት ያለው የይለፍ ቃል ይምረጡ");
      }
    }
    return errs;
  };

  const driverArea = nearestArea(driverPos);

  /* persist locally (offline cache / demo mode) */
  useEffect(() => {
    if (!hasSupabase) {
      saveState({ lang, user, mechanics, requests, history, driverPos });
      return;
    }
    /* Shared phones are common, so with a real database the browser keeps
       no ID details, contacts, requests or job history on disk. */
    const { idType, idNumber, idPhoto, licenseDoc, ...safeUser } = user || {}; // eslint-disable-line no-unused-vars
    saveState({ lang, user: user ? safeUser : null });
  }, [lang, user, mechanics, requests, history, driverPos]);

  /* Signed-in session, shared by drivers, mechanics and admins. */
  const [session, setSession] = useState(null);
  const [sessionReady, setSessionReady] = useState(!hasSupabase);
  const uid = session?.user?.id ?? null;
  /* Bumped after sign-up, when a new profile changes what we may see. */
  const [loadKey, setLoadKey] = useState(0);

  /* Supabase: load what this account may see, then live-sync changes.
     Runs again whenever someone signs in or out. */
  useEffect(() => {
    if (!hasSupabase || !uid) return;
    let mounted = true;
    dbLoad().then((d) => {
      if (!mounted || !d) return;
      setMechanics(d.mechanics);
      setRequests(d.requests);
      setHistory(d.jobs);
    });
    const off = dbSubscribe((table, type, row, oldId) => {
      const apply = (setter) =>
        setter((list) => {
          if (type === "DELETE") return list.filter((x) => x.id !== oldId);
          if (!row) return list;
          const i = list.findIndex((x) => x.id === row.id);
          if (i === -1) return [row, ...list];
          const copy = [...list];
          copy[i] = row;
          return copy;
        });
      if (table === "mechanics") apply(setMechanics);
      if (table === "jobs") apply(setHistory);
      if (table === "requests") {
        /* Keep contact details already merged in from request_private. */
        if (type === "DELETE" || !row) apply(setRequests);
        else setRequests((list) => list.some((x) => x.id === row.id)
          ? list.map((x) => (x.id === row.id ? { ...x, ...row } : x))
          : [row, ...list]);
      }
      if (table === "request_private" && type !== "DELETE" && row) {
        setRequests((list) => list.map((x) => (x.id === row.id ? { ...x, ...row } : x)));
      }
    });
    return () => { mounted = false; off(); };
  }, [uid, loadKey]);

  /* The saved profile is only valid while its session is. */
  useEffect(() => {
    if (!hasSupabase || !sessionReady || !user) return;
    if (!uid || (user.ownerId && user.ownerId !== uid)) {
      setUser(null); setActive(null); setMechanics([]); setRequests([]); setHistory([]);
      setView("landing");
    }
  }, [sessionReady, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ═══ Admin (hidden, auth-gated) ═══ */
  const [isAdmin, setIsAdmin] = useState(false);
  const adminSession = isAdmin ? session : null;
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);

  useEffect(() => {
    // Visiting getmech.vercel.app/#admin opens the hidden admin login.
    // Nothing in the normal UI links here.
    if (window.location.hash === "#admin") setView("adminLogin");
    if (window.location.hash.includes("type=recovery")) setView("mechResetPassword");
    if (!hasSupabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => sub.subscription.unsubscribe();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* Being signed in is not enough: check the admins table. The database
     enforces the same rule on every admin action. */
  useEffect(() => {
    if (!uid) { setIsAdmin(false); return; }
    let mounted = true;
    dbIsAdmin(uid).then((ok) => {
      if (!mounted) return;
      setIsAdmin(ok);
      if (ok && window.location.hash === "#admin") setView("admin");
    });
    return () => { mounted = false; };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isAdmin) { setAdminMechIds({}); setAdminDrivers([]); setAdminMechIdsLoaded(false); return; }
    dbLoadAllMechanicIds().then((rows) => {
      const map = {};
      for (const r of rows) map[r.id] = r;
      setAdminMechIds(map);
      setAdminMechIdsLoaded(true);
    });
    dbLoadAllDrivers().then(setAdminDrivers);
  }, [isAdmin]);

  const adminLogin = async () => {
    setAdminError(""); setAdminBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: adminEmail, password: adminPassword });
    if (error) { setAdminBusy(false); setAdminError(error.message); return; }
    const ok = await dbIsAdmin(data.user.id);
    setAdminBusy(false);
    setAdminPassword("");
    if (!ok) {
      await supabase.auth.signOut();
      setAdminError("This account is not an admin.");
      return;
    }
    setIsAdmin(true);
    setView("admin");
  };
  const adminLogout = async () => {
    await logout();
  };
  /* Save a listing. If the database refuses, put the old one back. */
  const saveMechanic = async (updated, before) => {
    setMechanics((list) => list.map((x) => (x.id === updated.id ? updated : x)));
    const res = await dbUpdateMechanic(updated);
    if (!res.ok) {
      if (before) setMechanics((list) => list.map((x) => (x.id === before.id ? before : x)));
      alert(t("Couldn't save — check your connection and try again.", "ማስቀመጥ አልተቻለም — ግንኙነትዎን ያረጋግጡ።"));
    }
    return res.ok;
  };
  const setMechVerified = (m, verified) => {
    const updated = { ...m, verified, licensePending: false };
    saveMechanic(updated, m);
  };
  const toggleAvailable = () => {
    const mine = mechanics.find((m) => m.id === user.id);
    if (!mine) return;
    const updated = { ...mine, available: mine.available === false };
    setUser({ ...user, available: updated.available });
    saveMechanic(updated, mine);
  };
  const deleteMechanic = (m) => {
    if (!window.confirm(`Remove ${m.name} from the platform? This can't be undone.`)) return;
    setMechanics(mechanics.filter((x) => x.id !== m.id));
    dbDeleteMechanic(m.id);
  };
  const toggleSuspend = (m) => {
    const updated = { ...m, suspended: !m.suspended };
    saveMechanic(updated, m);
  };
  const deleteDriverAccount = (d) => {
    if (!window.confirm(`Remove ${d.name}'s account from the platform? This can't be undone.`)) return;
    setAdminDrivers(adminDrivers.filter((x) => x.id !== d.id));
    dbDeleteDriver(d.id);
  };

  const sendPasswordReset = async () => {
    setForgotError(""); setForgotBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: window.location.origin + "/#type=recovery",
    });
    setForgotBusy(false);
    if (error) { setForgotError(error.message); return; }
    setForgotSent(true);
  };

  const updatePassword = async () => {
    setResetError(""); setResetBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setResetBusy(false);
    if (error) { setResetError(error.message); return; }
    setResetDone(true);
  };

  const driverLogin = async () => {
    setMechLoginError(""); setMechLoginBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: mechLoginEmail, password: mechLoginPassword });
    if (error) { setMechLoginBusy(false); setMechLoginError(error.message); return; }
    const ownerId = data.user.id;
    const driver = await dbLoadDriverByOwner(ownerId);
    setMechLoginBusy(false);
    if (!driver) {
      setMechLoginError(t("No driver profile found for this account.", "ለዚህ መለያ የአሽከርካሪ መገለጫ አልተገኘም።"));
      return;
    }
    setUser({ role: "driver", ownerId, ...driver });
    setMechLoginEmail(""); setMechLoginPassword("");
    setView("driverProblem");
  };

  const mechLogin = async () => {
    setMechLoginError(""); setMechLoginBusy(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: mechLoginEmail, password: mechLoginPassword });
    if (error) { setMechLoginBusy(false); setMechLoginError(error.message); return; }
    const ownerId = data.user.id;
    const mech = await dbLoadMechanicByOwner(ownerId);
    if (!mech) {
      setMechLoginBusy(false);
      setMechLoginError(t("No mechanic profile found for this account.", "ለዚህ መለያ የመካኒክ መገለጫ አልተገኘም።"));
      return;
    }
    const privateIds = await dbLoadMechanicIds(mech.id);
    setMechLoginBusy(false);
    setMechanics((prev) => {
      const i = prev.findIndex((x) => x.id === mech.id);
      if (i === -1) return [mech, ...prev];
      const copy = [...prev]; copy[i] = mech; return copy;
    });
    setUser({ role: "mechanic", ownerId, ...mech, ...(privateIds || {}) });
    setMechLoginEmail(""); setMechLoginPassword("");
    setView("mechHome");
  };

  const [mechGpsPos, setMechGpsPos] = useState(null);
  const [mechGpsMsg, setMechGpsMsg] = useState("");
  const useMechGPS = () => {
    if (!navigator.geolocation) { setMechGpsMsg(t("GPS not supported on this device", "GPS አይደገፍም")); return; }
    setMechGpsMsg(t("Locating…", "በመፈለግ ላይ…"));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        setMechGpsPos(pos);
        const area = nearestArea(pos);
        setForm((f) => ({ ...f, area }));
        setMechGpsMsg(t("Location set from GPS", "ቦታ ከGPS ተቀምጧል"));
      },
      () => setMechGpsMsg(t("Couldn't get GPS — pick your area manually below", "GPS አልተገኘም — አካባቢዎን ይምረጡ")),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  /* geolocation */
  const useGPS = () => {
    if (!navigator.geolocation) { setGpsMsg(t("GPS not supported on this device", "GPS አይደገፍም")); return; }
    setGpsMsg(t("Locating…", "በመፈለግ ላይ…"));
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        /* keep demo sensible: if user is far from Addis, keep pin but tell them */
        setDriverPos(pos);
        setGpsMsg(t("Location set from GPS", "ቦታ ከGPS ተቀምጧል"));
      },
      () => setGpsMsg(t("Couldn't get GPS — tap the map to set your location", "GPS አልተገኘም — ካርታውን ይንኩ")),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const readFile = (setter, errorKey) => async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      setter(await shrinkImage(f));
      if (errorKey) setFormErrors((prev) => ({ ...prev, [errorKey]: undefined }));
    } catch (err) {
      if (errorKey) {
        setFormErrors((prev) => ({ ...prev, [errorKey]: err instanceof ImageQualityError ? err.message : "Couldn't read that file." }));
      }
      e.target.value = "";
    }
  };

  const resetAuthForm = () => {
    setForm({ name: "", phone: "", email: "" });
    setIdType("national"); setIdNumber(""); setIdPhoto(null);
    setMechPrices({}); setMechNeg({}); setTowPerKm("100"); setLicense(false); setLicenseDoc(null);
    setAgreedTerms(false); setMechPassword(""); setMechLoginError("");
    setMechGpsPos(null); setMechGpsMsg(""); setMechPhoto(null);
    setFormErrors({});
  };

  /* End the real session too, not just the screen, and drop private data. */
  const logout = async () => {
    setUser(null); setActive(null); setView("landing");
    if (!hasSupabase) return;
    setMechanics([]); setRequests([]); setHistory([]); setIsAdmin(false);
    clearState();
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: "local" });
  };
  const toggleFavorite = (mechId) => {
    const favs = user.favorites || [];
    const nextFavs = favs.includes(mechId) ? favs.filter((id) => id !== mechId) : [...favs, mechId];
    const updatedUser = { ...user, favorites: nextFavs };
    setUser(updatedUser);
    if (hasSupabase && user.ownerId) {
      /* Start from the stored profile: ID details are not kept in the
         browser, so saving our copy would erase them. */
      dbLoadDriverByOwner(user.ownerId).then((current) => {
        if (current) dbUpdateDriver(user.id, { ...current, favorites: nextFavs });
      });
    }
  };

  const exportMyData = (data, filename) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };
  const deleteMyMechanicAccount = async () => {
    if (!window.confirm(t("Delete your mechanic account? This removes your listing and ID documents permanently and can't be undone.", "የመካኒክ መለያዎን ይሰርዙ? ይህ ሊቀለበስ አይችልም።"))) return;
    const res = await dbDeleteMechanic(user.id);
    if (!res.ok) { alert(t("Couldn't delete your account. Please try again.", "መለያዎን መሰረዝ አልተቻለም። እንደገና ይሞክሩ።")); return; }
    setMechanics(mechanics.filter((x) => x.id !== user.id));
    await logout();
  };
  const deleteMyDriverAccount = async () => {
    if (!window.confirm(t("Delete your account? This removes your profile and ID documents permanently and can't be undone.", "መለያዎን ይሰርዙ? ይህ ሊቀለበስ አይችልም።"))) return;
    const res = await dbDeleteDriver(user.id);
    if (!res.ok) { alert(t("Couldn't delete your account. Please try again.", "መለያዎን መሰረዝ አልተቻለም። እንደገና ይሞክሩ።")); return; }
    await logout();
  };

  const cancelRequest = () => {
    if (!window.confirm(t("Cancel this request?", "ይህን ጥያቄ ይሰርዙ?"))) return;
    const mine = requests.find((r) => r.id === active?.requestId);
    if (mine) {
      setRequests(requests.filter((x) => x.id !== mine.id));
      rpcCancelRequest(mine.id).then((res) => { if (!res.ok) alert(t("Couldn't cancel — check your connection and try again.", "መሰረዝ አልተቻለም — ግንኙነትዎን ያረጋግጡ።")); });
    }
    setActive(null); setPaid(null); setRated(false);
    setView("driverProblem");
  };
  const shellProps = {
    user, lang, t,
    onLang: () => setLang(lang === "en" ? "am" : "en"),
    onLogo: () => setView(user ? (user.role === "mechanic" ? "mechHome" : "driverProblem") : "landing"),
    onLogout: logout,
  };

  /* Keep the driver's tracking screen in sync with what the mechanic is
     actually doing (not a fake timer). "active.requestId" points at the
     real row in `requests`, which updates live via dbSubscribe. */
  useEffect(() => {
    if (view !== "driverTrack" || !active?.requestId) return;
    const req = requests.find((r) => r.id === active.requestId);
    if (!req) return; // mechanic marked it complete and it was removed
    setActive((a) => {
      if (!a) return a;
      let mech = a.mech;
      let status = a.status;
      if (req.status === "open") {
        status = a.sos ? "broadcast" : "requested";
      } else if (req.status === "accepted") {
        mech = mechanics.find((x) => x.id === req.by) || mech;
        status = req.stage === "otw" ? "otw" : req.stage === "arrived" ? "arrived" : "accepted";
      }
      const mechPos = req.mechPos || null;
      if (status === a.status && mech === a.mech && mechPos === a.mechPos) return a;
      return { ...a, status, mech, mechPos };
    });
  }, [requests, view, active?.requestId]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Mechanic side: while a job is accepted or en route, periodically push
     real GPS position onto that request so the driver's map moves for
     real (throttled to avoid hammering the database). */
  /* Prevents duplicate submissions when a slow connection makes someone
     tap a button twice before the screen changes (e.g. two identical
     requests). Wrap any critical one-shot action in guardedClick(). */
  const clickGuardRef = useRef(false);
  const guardedClick = (fn) => (...args) => {
    if (clickGuardRef.current) return;
    clickGuardRef.current = true;
    fn(...args);
    setTimeout(() => { clickGuardRef.current = false; }, 1500);
  };

  /* Stops duplicate requests: if this driver still has another open
     request (e.g. from going back and tapping Request again), clear
     it out before creating the new one. */
  const clearMyOtherOpenRequests = (exceptId) => {
    const mine = requests.filter((r) => (r.phone === user.phone || r.email === user.email) && r.status === "open" && r.id !== exceptId);
    if (mine.length === 0) return;
    setRequests((prev) => prev.filter((r) => !mine.some((m2) => m2.id === r.id)));
    /* The database clears a driver's older open request by itself. */
  };

  const requestsRef = useRef(requests);
  useEffect(() => { requestsRef.current = requests; }, [requests]);
  const trackingReq = user?.role === "mechanic"
    ? requests.find((r) => r.by === user.id && (r.stage === "accepted" || r.stage === "otw"))
    : null;
  const trackingReqId = trackingReq?.id ?? null;
  useEffect(() => {
    if (!trackingReqId || !navigator.geolocation) return;
    let lastSent = 0;
    const watchId = navigator.geolocation.watchPosition(
      (p) => {
        const now = Date.now();
        if (now - lastSent < 3000) return;
        lastSent = now;
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        const current = requestsRef.current.find((r) => r.id === trackingReqId);
        if (!current) return;
        const merged = { ...current, mechPos: pos };
        setRequests((prev) => prev.map((r) => (r.id === trackingReqId ? merged : r)));
        rpcUpdateMechPos(trackingReqId, user.id, pos.lat, pos.lng);
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [trackingReqId]);

  /* ═══ LANDING ═══ */
  if (view === "landing")
    return (
      <div className="min-h-screen bg-white flex flex-col" style={{ fontFamily: "system-ui, sans-serif" }}>
        <header className="p-5 flex justify-between items-center">
          <Logo small />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button onClick={() => setLang(lang === "en" ? "am" : "en")} className="text-xs font-bold px-2.5 py-1 rounded-full border-2" style={{ borderColor: G, color: G }}>
              {lang === "en" ? "አማርኛ" : "English"}
            </button>
          </div>
        </header>
        <main className="flex-1 flex flex-col items-center justify-center px-6 text-center">
          <Pin size={104} />
          <h1 className="mt-3 text-5xl font-extrabold tracking-tight" style={{ color: G }}>GetMech</h1>
          <p className="mt-2 text-gray-500 text-lg">{t("a mechanic, on the way", "መካኒክ፣ በመንገድ ላይ")}</p>
          <p className="mt-5 max-w-md text-sm text-gray-600">
            {t("Car trouble? We connect you with a trusted, verified mechanic near you — and you can watch them arrive live on the map.",
               "የመኪና ችግር? በአቅራቢያዎ ካለ የተረጋገጠ መካኒክ ጋር እናገናኝዎታለን — በካርታ ላይ በቀጥታ ሲመጡ ይመልከቱ።")}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3 w-full max-w-sm">
            <Btn full onClick={() => { resetAuthForm(); setView("driverAuth"); }}><Car size={15} className="inline -mt-0.5 mr-1" /> {t("I need a mechanic", "መካኒክ እፈልጋለሁ")}</Btn>
            <Btn full variant="outline" onClick={() => { resetAuthForm(); setView("mechAuth"); }}><Wrench size={15} className="inline -mt-0.5 mr-1" /> {t("I'm a mechanic", "መካኒክ ነኝ")}</Btn>
          </div>
          {hasSupabase && (
            <div className="mt-3 flex gap-4">
              <button className="text-xs underline text-gray-400" onClick={() => { resetAuthForm(); setView("driverLogin"); }}>
                {t("Already a driver? Log in", "ቀድሞ አሽከርካሪ ነዎት? ይግቡ")}
              </button>
              <button className="text-xs underline text-gray-400" onClick={() => { resetAuthForm(); setView("mechLogin"); }}>
                {t("Already a registered mechanic? Log in", "ቀድሞ የተመዘገቡ መካኒክ ነዎት? ይግቡ")}
              </button>
            </div>
          )}
          {user && (
            <button className="mt-4 text-sm font-semibold" style={{ color: G }}
              onClick={() => setView(user.role === "mechanic" ? "mechHome" : "driverProblem")}>
              → {t("Continue as", "ቀጥል እንደ")} {user.name}
            </button>
          )}
          <div className="mt-8 flex gap-5 text-xs text-gray-400">
            <span><Check size={14} className="inline -mt-0.5 mr-1" /> {t("Verified mechanics", "የተረጋገጡ መካኒኮች")}</span>
            <span><MapPin size={15} className="inline -mt-0.5 mr-1" /> {t("Live map tracking", "ቀጥታ ካርታ ክትትል")}</span>
            <span><CreditCard size={15} className="inline -mt-0.5 mr-1" /> Telebirr · CBE Birr</span>
          </div>
        </main>
        <footer className="py-5 text-center text-xs text-gray-400">
          GetMech · Addis Ababa, Ethiopia ·{" "}
          <button className="underline" onClick={() => { clearState(); window.location.reload(); }}>{t("Reset demo data", "ዳታ አጽዳ")}</button>
        </footer>
      </div>
    );

  /* ═══ DRIVER AUTH ═══ */
  if (view === "driverAuth")
    return (
      <Shell {...shellProps}>
        <Card title={t("Sign up as a driver", "እንደ አሽከርካሪ ይመዝገቡ")} subtitle={t("Your info is shared only with the mechanic you choose.", "መረጃዎ ለመረጡት መካኒክ ብቻ ይጋራል።")}>
          <Field label={t("Full name", "ሙሉ ስም")} placeholder="Meron Abebe" value={form.name} onChange={set("name")} autoComplete="name" error={formErrors.name} />
          <Field label={t("Phone number", "ስልክ ቁጥር")} placeholder="+251 9X XXX XXXX" value={form.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" error={formErrors.phone} />
          <Field label={t("Email", "ኢሜይል")} placeholder="you@example.com" type="email" value={form.email} onChange={set("email")} autoComplete="email" error={formErrors.email} />
          {hasSupabase && (
            <>
              <Field label={t("Password", "የይለፍ ቃል")} placeholder={t("At least 8 characters", "ቢያንስ 8 ፊደላት")} type="password" value={mechPassword} onChange={(e) => setMechPassword(e.target.value)} autoComplete="new-password" error={formErrors.mechPassword} />
              <p className="text-[11px] text-gray-400 -mt-1 mb-3">
                {t("This creates your account so you can log back in from any device.", "ይህ ከየትኛውም መሳሪያ መልሰው እንዲገቡ መለያዎን ይፈጥራል።")}{" "}
                <button type="button" className="underline font-semibold" style={{ color: G }} onClick={() => { resetAuthForm(); setView("driverLogin"); }}>
                  {t("Already have an account? Log in", "መለያ አለዎት? ይግቡ")}
                </button>
              </p>
            </>
          )}
          <p className="text-[11px] text-gray-400 -mt-1 mb-3">{t("Provide at least one: phone or email — so your mechanic can reach you.", "ቢያንስ አንዱን ያስገቡ፦ ስልክ ወይም ኢሜይል።")}</p>
          <IdSection t={t} lang={lang} idTypes={ID_TYPES} idType={idType} setIdType={setIdType}
            idNumber={idNumber} setIdNumber={setIdNumber} onIdPhoto={readFile(setIdPhoto, "idPhoto")} idPhoto={idPhoto} error={formErrors.idNumber} photoError={formErrors.idPhoto} />
          <TermsCheckbox t={t} checked={agreedTerms} onChange={setAgreedTerms} error={formErrors.terms} />
          <Btn full disabled={!form.name || (!form.phone && !form.email) || !idNumber || !agreedTerms || mechBusy} onClick={async () => {
            const errs = validateAuthForm("driver");
            if (Object.keys(errs).length) { setFormErrors(errs); return; }
            setFormErrors({});
            const id = Date.now();
            const driverData = { id, name: form.name, phone: form.phone, email: form.email, idType, idNumber, idPhoto };

            let ownerId = null;
            if (hasSupabase) {
              setMechBusy(true);
              const { data, error } = await supabase.auth.signUp({ email: form.email, password: mechPassword });
              if (error) {
                setMechBusy(false);
                setFormErrors({ mechPassword: error.message + (error.message.toLowerCase().includes("registered") ? t(" — try logging in instead.", " — ይልቁን ይግቡ።") : "") });
                return;
              }
              ownerId = data.user?.id ?? data.session?.user?.id ?? null;
              const r = ownerId ? await dbInsertDriver(id, ownerId, driverData) : { ok: true };
              setMechBusy(false);
              if (!r.ok) {
                setFormErrors({ mechPassword: t("Your account was created, but saving your profile failed. Check your inbox for a confirmation link, or ask the site owner to disable 'Confirm email' in Supabase Auth settings for the pilot.", "መለያዎ ተፈጥሯል፣ ነገር ግን ማስቀመጥ አልተሳካም። እባክዎ ኢሜይልዎን ያረጋግጡ።") });
                return;
              }
            }
            setLoadKey((k) => k + 1);
            setUser({ role: "driver", id, ownerId, ...driverData });
            setProblem(null); setActive(null); setLockedMech(null); setPaid(null); setRated(false);
            setView("driverProblem");
          }}>{mechBusy ? t("Creating account…", "መለያ በመፍጠር ላይ…") : t("Continue", "ቀጥል")}</Btn>
        </Card>
      </Shell>
    );

  /* ═══ MECHANIC AUTH ═══ */
  if (view === "mechAuth")
    return (
      <Shell {...shellProps}>
        <Card title={t("Sign up as a mechanic", "እንደ መካኒክ ይመዝገቡ")} subtitle={t("Set your prices — drivers see them before choosing you.", "ዋጋዎን ያስቀምጡ — አሽከርካሪዎች አስቀድመው ያዩታል።")}>
          <Field label={t("Full name", "ሙሉ ስም")} placeholder="Dawit Bekele" value={form.name} onChange={set("name")} autoComplete="name" error={formErrors.name} />
          <Field label={t("Phone number", "ስልክ ቁጥር")} placeholder="+251 9X XXX XXXX" value={form.phone} onChange={set("phone")} inputMode="tel" autoComplete="tel" error={formErrors.phone} />
          <Field label={t("Email", "ኢሜይል")} placeholder="you@example.com" type="email" value={form.email} onChange={set("email")} autoComplete="email" error={formErrors.email} />
          {hasSupabase && (
            <>
              <Field label={t("Password", "የይለፍ ቃል")} placeholder={t("At least 8 characters", "ቢያንስ 8 ፊደላት")} type="password" value={mechPassword} onChange={(e) => setMechPassword(e.target.value)} autoComplete="new-password" error={formErrors.mechPassword} />
              <p className="text-[11px] text-gray-400 -mt-1 mb-3">
                {t("This creates your mechanic account so you can log back in from any device.", "ይህ ከየትኛውም መሳሪያ መልሰው እንዲገቡ የመካኒክ መለያዎን ይፈጥራል።")}{" "}
                <button type="button" className="underline font-semibold" style={{ color: G }} onClick={() => { resetAuthForm(); setView("mechLogin"); }}>
                  {t("Already have an account? Log in", "መለያ አለዎት? ይግቡ")}
                </button>
              </p>
            </>
          )}
          <p className="text-[11px] text-gray-400 -mt-1 mb-3">{t("Provide at least one: phone or email — drivers use it to reach you.", "ቢያንስ አንዱን ያስገቡ፦ ስልክ ወይም ኢሜይል።")}</p>
          <button type="button" onClick={useMechGPS} className="text-xs font-bold px-3 py-1.5 rounded-full border-2 mb-2" style={{ borderColor: G, color: G }}><MapPin size={14} className="inline -mt-0.5 mr-1" /> {t("Use my current location", "የአሁኑን አካባቢዬ ተጠቀም")}
          </button>
          {mechGpsMsg && <p className="text-[11px] mb-2" style={{ color: G_DARK }}>{mechGpsMsg}</p>}
          <AreaSelect label={t("Your base area", "መነሻ አካባቢዎ")} value={form.area ?? "Bole"} onChange={(a) => { setForm({ ...form, area: a }); setMechGpsPos(null); }} />
          <IdSection t={t} lang={lang} idTypes={ID_TYPES} idType={idType} setIdType={setIdType}
            idNumber={idNumber} setIdNumber={setIdNumber} onIdPhoto={readFile(setIdPhoto, "idPhoto")} idPhoto={idPhoto} error={formErrors.idNumber} photoError={formErrors.idPhoto} />
          <TermsCheckbox t={t} checked={agreedTerms} onChange={setAgreedTerms} error={formErrors.terms} />

          <div className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: G_DARK }}>
            {t("Services, prices (ETB) & negotiable", "አገልግሎቶች እና ዋጋ (ብር)")}
          </div>
          <div className="grid grid-cols-2 gap-2 mb-3">
            {PROBLEMS.map((p) => (
              <div key={p.id} className="text-xs border-2 rounded-xl p-2" style={{ borderColor: "var(--border)" }}>
                <span className="text-gray-600 font-semibold">{p.icon} {pName(p.id)}</span>
                <input type="number" placeholder="ETB" value={mechPrices[p.id] || ""}
                  onChange={(e) => setMechPrices({ ...mechPrices, [p.id]: e.target.value })}
                  className="mt-1 w-full rounded-lg border-2 px-2 py-1.5" style={{ borderColor: "var(--border-soft)" }} />
                <label className="flex items-center gap-1 mt-1 text-[10px] text-gray-500">
                  <input type="checkbox" checked={!!mechNeg[p.id]} onChange={(e) => setMechNeg({ ...mechNeg, [p.id]: e.target.checked })} />
                  {t("negotiable", "ሊደራደር")}
                </label>
                {p.id === "towing" && (
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[10px] text-gray-500">+ETB/km</span>
                    <input type="number" value={towPerKm} onChange={(e) => setTowPerKm(e.target.value)}
                      className="w-14 rounded border px-1 py-0.5" style={{ borderColor: "var(--border-soft)" }} />
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-xl p-3 mb-4 text-xs flex items-center gap-3" style={{ background: "var(--panel)" }}>
            <div className="w-14 h-14 rounded-full flex items-center justify-center text-white font-bold shrink-0 overflow-hidden" style={{ background: G }}>
              {mechPhoto ? <img src={mechPhoto} alt="" className="w-full h-full object-cover" /> : <Camera size={20} />}
            </div>
            <div className="flex-1">
              <div className="font-bold mb-1" style={{ color: G_DARK }}>{t("Profile photo (optional)", "የመገለጫ ፎቶ (አማራጭ)")}</div>
              <p className="text-gray-500 mb-1">{t("Drivers trust a mechanic more when they can see a face.", "ደንበኞች ፊት ሲያዩ የበለጠ ያምናሉ።")}</p>
              <input type="file" accept="image/*" capture="user" onChange={readFile(setMechPhoto, "mechPhoto")} className="text-xs" />
              {formErrors.mechPhoto && <div className="font-semibold mt-1" style={{ color: RED }}>{formErrors.mechPhoto}</div>}
            </div>
          </div>

          <div className="rounded-xl p-3 mb-4 text-xs" style={{ background: G_LIGHT }}>
            <div className="font-bold mb-1" style={{ color: G_DARK }}><Wrench size={15} className="inline -mt-0.5 mr-1" /> {t("Get the Verified badge", "የተረጋገጠ ባጅ ያግኙ")}</div>
            <p className="text-gray-600 mb-2">{t("Upload a photo of your trade license. Verified mechanics are listed first.", "የንግድ ፍቃድዎን ፎቶ ይስቀሉ።")}</p>
            <input type="file" accept="image/*" capture="environment" onChange={async (e) => {
              const f = e.target.files[0];
              if (!f) return;
              try {
                setLicenseDoc(await shrinkImage(f));
                setLicense(true);
                setFormErrors((prev) => ({ ...prev, licenseDoc: undefined }));
              } catch (err) {
                setFormErrors((prev) => ({ ...prev, licenseDoc: err instanceof ImageQualityError ? err.message : "Couldn't read that file." }));
                e.target.value = "";
              }
            }} className="text-xs" />
            {formErrors.licenseDoc && <div className="mt-1 font-semibold" style={{ color: RED }}>{formErrors.licenseDoc}</div>}
            {licenseDoc && (
              <div className="mt-2">
                <img src={licenseDoc} alt="license" className="rounded-lg max-h-20" />
                <div className="mt-1 font-semibold" style={{ color: G }}><Check size={14} className="inline -mt-0.5 mr-1" /> {t("Uploaded — pending review", "ተሰቅሏል — በግምገማ ላይ")}</div>
              </div>
            )}
          </div>

          <Btn full disabled={!form.name || (!form.phone && !form.email) || !idNumber || !agreedTerms || mechBusy} onClick={async () => {
            const errs = validateAuthForm("mechanic");
            if (Object.keys(errs).length) { setFormErrors(errs); return; }
            setFormErrors({});
            const services = {};
            Object.entries(mechPrices).forEach(([k, v]) => { if (v) services[k] = Number(v); });
            const area = form.area ?? "Bole";
            const id = Date.now();
            const privateIds = { idType, idNumber, idPhoto, licenseDoc };

            let ownerId = null;
            if (hasSupabase) {
              setMechBusy(true);
              const { data, error } = await supabase.auth.signUp({ email: form.email, password: mechPassword });
              setMechBusy(false);
              if (error) {
                setFormErrors({ mechPassword: error.message + (error.message.toLowerCase().includes("registered") ? t(" — try logging in instead.", " — ይልቁን ይግቡ።") : "") });
                return;
              }
              ownerId = data.user?.id ?? data.session?.user?.id ?? null;
            }

            const me = {
              id, name: form.name, phone: form.phone, email: form.email, area, photo: mechPhoto,
              pos: mechGpsPos || { lat: AREAS[area].lat + 0.001, lng: AREAS[area].lng + 0.001 },
              rating: 5.0, jobs: 0, verified: false, licensePending: license,
              towPerKm: Number(towPerKm) || 100, services, neg: mechNeg,
              // In local demo mode (no Supabase) ID data stays on this same
              // object since it never leaves the browser anyway. When
              // Supabase is connected it's kept out of the public row and
              // written to the private mechanic_ids table instead.
              ...(hasSupabase ? {} : privateIds),
            };
            if (hasSupabase) {
              setMechBusy(true);
              const r1 = await dbInsertMechanic(me, ownerId);
              const r2 = r1.ok && ownerId ? await dbInsertMechanicId(id, ownerId, privateIds) : { ok: true };
              setMechBusy(false);
              if (!r1.ok || !r2.ok) {
                const isDupPhone = r1.error?.message?.includes("mechanics_unique_phone");
                setFormErrors({
                  mechPassword: isDupPhone
                    ? t("A mechanic is already registered with this phone number.", "ይህ ስልክ ቁጥር ቀድሞ በሌላ መካኒክ ተመዝግቧል።")
                    : t(
                        "Your account was created, but saving your listing failed. This usually means email confirmation is turned on in Supabase — check your inbox for a confirmation link, or ask the site owner to disable 'Confirm email' in Supabase Auth settings for the pilot. (" + (r1.error?.message || r2.error?.message || "") + ")",
                        "መለያዎ ተፈጥሯል፣ ነገር ግን ማስቀመጥ አልተሳካም። እባክዎ ኢሜይልዎን ያረጋግጡ።"
                      ),
                });
                return;
              }
            }
            setLoadKey((k) => k + 1);
            setMechanics([me, ...mechanics]);
            setUser({ role: "mechanic", ownerId, ...me, ...(hasSupabase ? {} : privateIds) });
            setView("mechHome");
          }}>{mechBusy ? t("Creating account…", "መለያ በመፍጠር ላይ…") : t("Go to my dashboard", "ወደ ዳሽቦርዴ")}</Btn>
        </Card>
      </Shell>
    );

  /* ═══ DRIVER: PROBLEM + LOCATION + SOS + HISTORY ═══ */
  if (view === "driverProblem") {
    const myHistory = history.filter((h) => (hasSupabase ? h.driverOwner === user.ownerId : h.driverPhone === user.phone));
    const lastMech = myHistory[0] && mechanics.find((m) => m.id === myHistory[0].mechId);
    return (
      <Shell {...shellProps}>
        <h2 className="text-2xl font-extrabold mb-1" style={{ color: INK }}>
          {t("What's the problem", "ችግሩ ምንድን ነው")}, {user.name.split(" ")[0]}?
        </h2>
        <p className="text-sm text-gray-500 mb-4">{t("Pick the closest match, or hit SOS in an emergency.", "የሚቀርበውን ይምረጡ ወይም ለአደጋ SOS ይጫኑ።")}</p>

        <button onClick={guardedClick(async () => {
          setProblem("idk");
          let reqId = Date.now();
          const req = { id: reqId, driver: user.name, phone: user.phone, email: user.email, problem: "idk", area: driverArea, pos: driverPos, note: "SOS", time: t("just now", "አሁን"), status: "open", sos: true };
          clearMyOtherOpenRequests(reqId);
          const res = await rpcCreateRequest(req);
          if (!res.ok) {
            alert(res.error?.message?.includes("wait a moment")
              ? t("Please wait a moment before requesting again.", "እባክዎ ትንሽ ይጠብቁ እና እንደገና ይሞክሩ።")
              : t("Couldn't send your request — check your connection and try again.", "ጥያቄውን መላክ አልተቻለም — ግንኙነትዎን ያረጋግጡ።"));
            return;
          }
          if (res.data) { reqId = res.data; req.id = reqId; }
          setActive({ id: reqId, requestId: reqId, sos: true, mech: null, status: "broadcast", mechPos: null, problem: "idk", price: null });
          setPaid(null); setRated(false);
          setRequests((list) => [req, ...list.filter((x) => x.id !== reqId && (!hasSupabase || x.status !== "open"))]);
          setView("driverTrack");
        })}
          className="w-full mb-4 rounded-2xl p-4 text-white font-extrabold text-lg flex items-center justify-center gap-2 animate-pulse"
          style={{ background: RED }}><AlertTriangle size={20} className="inline -mt-1 mr-1.5" /> {t("SOS — alert ALL nearby mechanics", "SOS — ሁሉንም መካኒኮች አስጠንቅቅ")}
        </button>

        {lockedMech && (
          <div className="mb-4 rounded-2xl p-3 text-sm flex items-center justify-between" style={{ background: "var(--tint-orange)" }}>
            <span><Wrench size={15} className="inline -mt-0.5 mr-1" /> {t("Requesting your mechanic:", "የእርስዎ መካኒክ:")} <b>{lockedMech.name}</b></span>
            <button className="text-xs font-bold" style={{ color: ORANGE }} onClick={() => setLockedMech(null)}><X size={16} /></button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {PROBLEMS.map((p) => (
            <button key={p.id} onClick={() => { setProblem(p.id); setPhoto(null); setNote(""); setView("driverMechanics"); }}
              className="rounded-2xl border-2 p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-lg"
              style={{ borderColor: p.id === "idk" ? ORANGE : "var(--border-soft)", background: p.id === "idk" ? "var(--tint-orange)" : "var(--card-bg)" }}>
              <div className="text-3xl">{p.icon}</div>
              <div className="font-bold mt-2 text-sm" style={{ color: INK }}>{pName(p.id)}</div>
              <div className="text-xs text-gray-500 mt-0.5">{lang === "am" ? p.dam : p.den}</div>
            </button>
          ))}
        </div>

        <div className="mt-6 flex items-center justify-between flex-wrap gap-2">
          <h3 className="font-extrabold" style={{ color: INK }}><MapPin size={15} className="inline -mt-0.5 mr-1" /> {t("Your location", "ቦታዎ")} · <span style={{ color: G }}>{driverArea}</span></h3>
          <Btn sm variant="outline" onClick={useGPS}><LocateFixed size={15} className="inline -mt-0.5 mr-1" /> {t("Use my GPS", "GPS ተጠቀም")}</Btn>
        </div>
        {gpsMsg && <p className="text-xs mt-1" style={{ color: G_DARK }}>{gpsMsg}</p>}
        <p className="text-xs text-gray-500 mt-1 mb-2">{t("Tap anywhere on the map to move your pin.", "ፒንዎን ለማንቀሳቀስ ካርታውን ይንኩ።")}</p>
        <MapView driverPos={driverPos} mechanics={mechanics} onPick={setDriverPos} height={300} />

        {myHistory.length > 0 && (
          <div className="mt-7">
            <h3 className="font-extrabold mb-2" style={{ color: INK }}><History size={15} className="inline -mt-0.5 mr-1" /> {t("My job history", "የስራ ታሪኬ")}</h3>
            {hasSupabase && user.ownerId && (
              <div className="mb-4 flex flex-wrap gap-2">
                <Btn sm variant="outline" onClick={async () => exportMyData((await dbLoadDriverByOwner(user.ownerId)) || user, `getmech-driver-${user.id}.json`)}><Download size={14} className="inline -mt-0.5 mr-1" /> {t("Export my data", "መረጃዬን አውርድ")}
                </Btn>
                <Btn sm variant="red" onClick={deleteMyDriverAccount}>
                  {t("Delete my account", "መለያዬን ሰርዝ")}
                </Btn>
              </div>
            )}
            {lastMech && (
              <button onClick={() => setLockedMech(lastMech)}
                className="mb-2 text-xs font-bold px-3 py-1.5 rounded-full text-white" style={{ background: G }}>
                ↺ {t("Request my mechanic again", "መካኒኬን እንደገና ጠይቅ")} — {lastMech.name}
              </button>
            )}
            {myHistory.map((h) => (
              <div key={h.id} className="bg-white border-2 rounded-xl p-3 mb-2 text-sm" style={{ borderColor: "var(--border)" }}>
                <div className="flex justify-between items-center">
                  <div>
                    <b>{pGet(h.problem).icon} {pName(h.problem)}</b> · {h.mechName}
                    <div className="text-xs text-gray-500">{h.date} · {h.pay}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold" style={{ color: G }}>{h.price} ETB</div>
                    <div className="text-amber-500 text-xs">{Array.from({length: h.rating}).map((_, i) => <Star key={i} size={12} className="inline fill-current" />)}</div>
                  </div>
                </div>
                {h.review && <p className="text-xs text-gray-500 mt-1.5 italic">"{h.review}"</p>}
                {h.disputed ? (
                  <p className="text-[11px] mt-1.5 font-semibold" style={{ color: RED }}><Flag size={15} className="inline -mt-0.5 mr-1" /> {t("Reported — an admin will review this", "ተመዝግቧል — አስተዳዳሪ ይገመግማል")}</p>
                ) : (
                  <button className="text-[11px] underline text-gray-400 mt-1.5" onClick={() => setReportingJob(h)}>{t("Report a problem", "ችግር ሪፖርት አድርግ")}</button>
                )}
              </div>
            ))}
          </div>
        )}
        {reportingJob && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[2000] p-4">
            <div className="bg-white rounded-3xl p-6 w-full max-w-sm">
              <h3 className="font-extrabold mb-1" style={{ color: INK }}><Flag size={15} className="inline -mt-0.5 mr-1" /> {t("Report a problem", "ችግር ሪፖርት አድርግ")}</h3>
              <p className="text-xs text-gray-500 mb-3">{t("This goes to GetMech admins for review — not shown publicly.", "ይህ ለGetMech አስተዳዳሪዎች ብቻ ይላካል።")}</p>
              <textarea value={reportText} onChange={(e) => setReportText(e.target.value)} rows={4}
                placeholder={t("What happened?", "ምን ተከሰተ?")}
                className="w-full rounded-xl border-2 px-3 py-2 text-sm mb-3" style={{ borderColor: "var(--border-soft)" }} />
              <div className="flex gap-2">
                <Btn variant="outline" onClick={() => { setReportingJob(null); setReportText(""); }}>{t("Cancel", "ሰርዝ")}</Btn>
                <Btn full variant="red" disabled={!reportText.trim()} onClick={() => {
                  const updated = { ...reportingJob, disputed: true, disputeNote: reportText.trim(), disputeBy: user.role };
                  setHistory(history.map((h) => (h.id === updated.id ? updated : h)));
                  rpcReportJob(reportingJob.id, reportText.trim());
                  setReportingJob(null); setReportText("");
                }}>{t("Submit report", "ሪፖርት አስገባ")}</Btn>
              </div>
            </div>
          </div>
        )}
      </Shell>
    );
  }
  if (view === "driverMechanics") {
    const favs = user.favorites || [];
    const list = mechanics
      .filter((m) => m.available !== false && !m.suspended)
      .filter((m) => (problem === "idk" ? true : m.services[problem] != null))
      .filter((m) => (lockedMech ? m.id === lockedMech.id : true))
      .map((m) => ({ ...m, dist: kmBetween(m.pos, driverPos) }))
      .sort((a, b) => (favs.includes(b.id) - favs.includes(a.id)) || (b.verified - a.verified) || a.dist - b.dist || b.rating - a.rating);
    return (
      <Shell {...shellProps}>
        <button className="text-sm mb-3 font-semibold" style={{ color: G }} onClick={() => setView("driverProblem")}>← {t("Change problem", "ችግር ቀይር")}</button>
        <h2 className="text-2xl font-extrabold" style={{ color: INK }}>{pGet(problem).icon} {pName(problem)} · {driverArea}</h2>
        <p className="text-sm text-gray-500 mb-3">{t("Closest mechanics first. Prices in ETB.", "በቅርበት ቅደም ተከተል። ዋጋ በብር።")}</p>

        <label className="block mb-2">
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: G_DARK }}>{t("Describe it (optional)", "ይግለጹት (አማራጭ)")}</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("e.g. near Edna Mall, rear-left tire", "ለምሳሌ፦ ኤድና ሞል አጠገብ")}
            className="mt-1 w-full rounded-xl border-2 px-4 py-2.5 text-sm outline-none" style={{ borderColor: "var(--border-soft)" }} />
        </label>

        <div className="mb-4 rounded-xl border-2 border-dashed p-3 text-xs" style={{ borderColor: problem === "idk" ? ORANGE : "var(--border-soft)", background: problem === "idk" ? "var(--tint-orange)" : "var(--card-bg)" }}>
          <div className="font-bold mb-1" style={{ color: INK }}><Camera size={15} className="inline -mt-0.5 mr-1" /> {t("Add a photo", "ፎቶ ጨምር")} {problem === "idk" && <span style={{ color: ORANGE }}>· {t("recommended!", "ይመከራል!")}</span>}</div>
          <p className="text-gray-500 mb-2">{t("Snap the warning light or damage — mechanics can quote before driving out.", "የማስጠንቀቂያ መብራቱን ወይም ጉዳቱን ፎቶ ያንሱ።")}</p>
          <input type="file" accept="image/*" capture="environment" onChange={readFile(setPhoto, "photo")} />
          {formErrors.photo && <div className="font-semibold mt-1" style={{ color: RED }}>{formErrors.photo}</div>}
          {photo && <img src={photo} alt="problem" className="mt-2 rounded-lg max-h-32" />}
        </div>

        <div className="space-y-3">
          {list.map((m) => (
            <div key={m.id} className="rounded-2xl border-2 p-4 bg-white" style={{ borderColor: m.dist < 2 ? G : "var(--border)" }}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="w-11 h-11 rounded-full flex items-center justify-center text-white font-bold shrink-0 overflow-hidden" style={{ background: G }}>
                  {m.photo ? <img src={m.photo} alt={m.name} className="w-full h-full object-cover" /> : m.name.split(" ").map((n) => n[0]).join("")}
                </div>
                <div className="flex-1">
                  <div className="font-bold flex items-center flex-wrap" style={{ color: INK }}>
                    {m.name}
                    {m.verified && <VerifiedBadge t={t} />}
                    {m.dist < 2 && <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full text-white" style={{ background: ORANGE }}>{t("nearby", "በአቅራቢያ")}</span>}
                  </div>
                  <div className="text-xs text-gray-500">
                    <MapPin size={11} className="inline -mt-0.5" /> {m.area} · <b>{m.dist} {t("km", "ኪ.ሜ")}</b> · <span className="text-amber-500 inline-flex items-center gap-0.5"><Star size={12} className="fill-current" /> {m.rating}</span> · {m.jobs} {t("jobs", "ስራዎች")}
                  </div>
                </div>
                <button onClick={() => toggleFavorite(m.id)} className="text-xl shrink-0" title={t("Save mechanic", "መካኒክ አስቀምጥ")}>
                  {(user.favorites || []).includes(m.id) ? <Star size={20} className="fill-current" style={{ color: ORANGE }} /> : <Star size={20} className="text-gray-300" />}
                </button>
                <div className="text-right">
                  <div className="font-extrabold text-lg leading-tight" style={{ color: G }}>
                    {priceText(m, problem, t)} <span className="text-xs font-semibold text-gray-400">ETB</span>
                  </div>
                  {problem === "towing" && m.services.towing != null && <div className="text-[11px] text-gray-400">≈ {estPrice(m, problem, m.dist)} ETB {t("to you", "ለእርስዎ")}</div>}
                  {m.neg?.[problem] && <div className="text-[11px]" style={{ color: ORANGE }}>{t("negotiable", "ሊደራደር")}</div>}
                  {problem === "idk" && <div className="text-[11px] text-gray-400">{t("diagnosis fee", "የምርመራ ክፍያ")}</div>}
                </div>
                <Btn onClick={guardedClick(async () => {
                  let reqId = Date.now();
                  const req = { id: reqId, driver: user.name, phone: user.phone, email: user.email, problem, area: driverArea, pos: driverPos, mechId: m.id, note: note || "—", time: t("just now", "አሁን"), status: "open", sos: false, photoUrl: photo };
                  clearMyOtherOpenRequests(reqId);
                  const res = await rpcCreateRequest(req);
                  if (!res.ok) {
                    alert(res.error?.message?.includes("wait a moment")
                      ? t("Please wait a moment before requesting again.", "እባክዎ ትንሽ ይጠብቁ እና እንደገና ይሞክሩ።")
                      : t("Couldn't send your request — check your connection and try again.", "ጥያቄውን መላክ አልተቻለም — ግንኙነትዎን ያረጋግጡ።"));
                    return;
                  }
                  if (res.data) { reqId = res.data; req.id = reqId; }
                  setActive({ id: reqId, requestId: reqId, sos: false, mech: m, status: "requested", mechPos: null, problem, price: estPrice(m, problem, m.dist), note });
                  setPaid(null); setRated(false);
                  setRequests((list) => [req, ...list.filter((x) => x.id !== reqId && (!hasSupabase || x.status !== "open"))]);
                  setLockedMech(null);
                  setView("driverTrack");
                })}>{t("Request", "ጠይቅ")}</Btn>
              </div>
            </div>
          ))}
          {list.length === 0 && (
            <div className="text-sm text-gray-500 p-6 text-center border-2 border-dashed rounded-2xl">
              {mechanics.length === 0
                ? t("No mechanics have registered on GetMech yet. Check back soon — or know a mechanic? Tell them to sign up!", "እስካሁን የተመዘገበ መካኒክ የለም። በቅርቡ ይመለሱ!")
                : t('No mechanics offer this service yet. Try "I don\'t know" — any mechanic can diagnose it.', "ይህን አገልግሎት የሚሰጥ መካኒክ የለም። «አላውቅም» ይሞክሩ።")}
            </div>
          )}
        </div>
      </Shell>
    );
  }

  /* ═══ DRIVER: LIVE TRACKING ═══ */
  if (view === "driverTrack" && active) {
    const st = active.status;
    const m = active.mech;
    const liveMechPos = active.mechPos || (m ? m.pos : null);
    const dist = m ? kmBetween(liveMechPos, driverPos) : 0;
    const etaMin = m ? Math.max(1, Math.round((dist / 30) * 60)) : null;
    const steps = [
      { id: "requested", en: "Requested", am: "ተጠይቋል" },
      { id: "accepted", en: "Accepted", am: "ተቀብሏል" },
      { id: "otw", en: "On the way", am: "በመንገድ ላይ" },
      { id: "arrived", en: "Arrived", am: "ደርሷል" },
      { id: "done", en: "Done", am: "ተጠናቋል" },
    ];
    const stepIdx = st === "broadcast" ? 0 : steps.findIndex((s) => s.id === st);

    return (
      <Shell {...shellProps}>
        {st === "nomech" ? (
          <div className="text-center rounded-3xl p-8 mt-4" style={{ background: "var(--tint-yellow)" }}>
            <SearchX size={40} className="mx-auto text-gray-300" />
            <h2 className="text-xl font-extrabold mt-2" style={{ color: INK }}>{t("No mechanics available yet", "እስካሁን መካኒክ የለም")}</h2>
            <p className="text-sm text-gray-600 mt-1 mb-4">{t("No mechanics have registered on GetMech in your area yet. Please try again later or call a garage directly.", "በአካባቢዎ የተመዘገበ መካኒክ የለም። እባክዎ ቆይተው ይሞክሩ።")}</p>
            <Btn variant="outline" full onClick={() => { setActive(null); setView("driverProblem"); }}>{t("Back", "ተመለስ")}</Btn>
          </div>
        ) : st === "broadcast" ? (
          <div className="text-center rounded-3xl p-6 mt-4" style={{ background: "var(--tint-red)" }}>
            <div className="animate-pulse"><AlertTriangle size={40} /></div>
            <h2 className="text-xl font-extrabold mt-2" style={{ color: RED }}>{t("Alerting all mechanics near", "ማስጠንቀቂያ በመላክ ላይ")} {driverArea}…</h2>
            <p className="text-sm text-gray-600 mt-1 mb-4">{t("The first available mechanic will take your job.", "የመጀመሪያው ነጻ መካኒክ ስራዎን ይወስዳል።")}</p>
            <MapView driverPos={driverPos} mechanics={mechanics} height={260} />
            <button className="mt-4 text-xs underline text-gray-500" onClick={cancelRequest}>{t("Cancel request", "ጥያቄ ሰርዝ")}</button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1 mb-4 mt-2">
              {steps.map((s, i) => (
                <div key={s.id} className="flex-1 text-center">
                  <div className="h-1.5 rounded-full mb-1" style={{ background: i <= stepIdx ? G : "var(--track-off)" }} />
                  <span className="text-[10px] font-semibold" style={{ color: i <= stepIdx ? G_DARK : "var(--track-off-text)" }}>{t(s.en, s.am)}</span>
                </div>
              ))}
            </div>

            <MapView driverPos={driverPos} mechanics={mechanics} activeMech={m} mechPos={active.mechPos} height={300} zoom={14} />

            <div className="mt-3 bg-white rounded-3xl border-2 p-4" style={{ borderColor: "var(--border)" }}>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold overflow-hidden" style={{ background: G }}>
                  {m.photo ? <img src={m.photo} alt={m.name} className="w-full h-full object-cover" /> : m.name.split(" ").map((n) => n[0]).join("")}
                </div>
                <div className="flex-1">
                  <div className="font-extrabold" style={{ color: INK }}>{m.name}{m.verified && <VerifiedBadge t={t} />}</div>
                  <div className="text-xs text-gray-500"><Star size={12} className="inline fill-current -mt-0.5" /> {m.rating} · {m.jobs} {t("jobs", "ስራዎች")} · {dist} {t("km away", "ኪ.ሜ ርቀት")}</div>
                </div>
                {m.phone ? (
                  <a href={`tel:${m.phone.replace(/\s/g, "")}`} className="font-extrabold text-sm px-3 py-2 rounded-xl text-white" style={{ background: ORANGE }}><Phone size={15} className="inline -mt-0.5 mr-1" /> {t("Call", "ደውል")}</a>
                ) : m.email ? (
                  <a href={`mailto:${m.email}`} className="font-extrabold text-sm px-3 py-2 rounded-xl text-white" style={{ background: ORANGE }}><Mail size={15} className="inline -mt-0.5 mr-1" /> {t("Email", "ኢሜይል")}</a>
                ) : null}
              </div>

              <div className="mt-3 rounded-2xl p-3 text-sm" style={{ background: G_LIGHT }}>
                {st === "requested" && <>⏳ {t("Waiting for the mechanic to accept…", "መካኒኩ እስኪቀበል በመጠበቅ ላይ…")}</>}
                {st === "accepted" && <><CheckCircle2 size={15} className="inline -mt-0.5 mr-1" /> {t("Accepted! Getting ready to leave…", "ተቀብሏል! ለመነሳት በመዘጋጀት ላይ…")}</>}
                {st === "otw" && <><Wrench size={15} className="inline -mt-0.5 mr-1" /> <b>{m.name.split(" ")[0]}</b> {t("is on the way", "በመንገድ ላይ ነው")} — <b>{etaMin} {t("min", "ደቂቃ")}</b> {t("away", "ይቀራል")}</>}
                {st === "arrived" && <><MapPin size={15} className="inline -mt-0.5 mr-1" /> <b>{m.name.split(" ")[0]}</b> {t("has arrived!", "ደርሷል!")}</>}
                {st === "done" && <><CheckCircle2 size={16} className="inline -mt-0.5 mr-1" /> {t("Job completed", "ስራው ተጠናቋል")}</>}
              </div>

              {active.price != null && (
                <div className="mt-2 text-sm flex justify-between px-1">
                  <span className="text-gray-500">{pGet(active.problem).icon} {pName(active.problem)}</span>
                  <b style={{ color: G }}>{active.price} ETB{m.neg?.[active.problem] ? ` · ${t("negotiable", "ሊደራደር")}` : ""}</b>
                </div>
              )}

              {st === "arrived" && !paid && (
                <div className="mt-3"><Btn full variant="orange" onClick={() => setPayOpen(true)}><CreditCard size={15} className="inline -mt-0.5 mr-1" /> {t("Job done — pay now", "ተጠናቋል — ክፈል")}</Btn></div>
              )}

              {(st === "requested" || st === "accepted" || st === "otw") && (
                <button className="mt-3 text-xs underline text-gray-400 block mx-auto" onClick={cancelRequest}>{t("Cancel request", "ጥያቄ ሰርዝ")}</button>
              )}

              {paid && !rated && (
                <div className="mt-4 text-center">
                  <div className="font-bold mb-1" style={{ color: INK }}>{t("Rate", "ደረጃ ስጥ")} {m.name.split(" ")[0]}</div>
                  <div className="flex justify-center">
                    <StarPick onChange={(n) => setPendingRating(n)} />
                  </div>
                  {pendingRating != null && (
                    <div className="mt-3 text-left max-w-xs mx-auto">
                      <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={2}
                        placeholder={t("Optional: share more (e.g. arrived on time, fair price)", "አማራጭ፦ የበለጠ ያካፍሉ")}
                        className="w-full rounded-xl border-2 px-3 py-2 text-sm" style={{ borderColor: "var(--border-soft)" }} />
                      <Btn full onClick={guardedClick(async () => {
                        setRated(true);
                        const nextRating = Math.round(((m.rating * m.jobs + pendingRating) / (m.jobs + 1)) * 10) / 10;
                        setMechanics(mechanics.map((x) => (x.id === m.id ? { ...x, rating: nextRating, jobs: x.jobs + 1 } : x)));
                        const job = { id: Date.now(), driverPhone: user.phone, driverName: user.name, mechId: m.id, mechName: m.name, problem: active.problem, price: active.price ?? "—", rating: pendingRating, review: reviewText.trim() || null, pay: paid, date: formatDate() };
                        const res = await rpcSubmitReview(active.requestId, job);
                        const savedJob = res.data || job;
                        if (res.ok) setHistory((list) => [savedJob, ...list.filter((x) => x.id !== savedJob.id)]);
                        else alert(t("Your review may not have saved — please check your connection.", "ግምገማዎ ላይቀመጥ ይችላል — ግንኙነትዎን ያረጋግጡ።"));
                        setPendingRating(null); setReviewText("");
                      })}>{t("Submit review", "ግምገማ አስገባ")}</Btn>
                    </div>
                  )}
                </div>
              )}
              {rated && (
                <div className="mt-4 text-center">
                  
                  <p className="text-sm text-gray-600">{t("Thanks! Saved to your job history.", "አመሰግናለሁ! በታሪክዎ ተቀምጧል።")}</p>
                  <div className="mt-3"><Btn full variant="outline" onClick={() => { setActive(null); setPaid(null); setRated(false); setView("driverProblem"); }}>
                    {t("Back to home", "ወደ መነሻ")}</Btn></div>
                </div>
              )}
            </div>
          </>
        )}

        {payOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-[2000] p-4" onClick={() => setPayOpen(false)}>
            <div className="bg-white rounded-3xl p-6 w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-extrabold text-lg" style={{ color: INK }}><CreditCard size={15} className="inline -mt-0.5 mr-1" /> {t("Pay", "ክፈል")} {active.price ?? "—"} ETB</h3>
              <p className="text-xs text-gray-500 mb-4">{t("Includes 10% GetMech service fee.", "10% የGetMech አገልግሎት ክፍያ ያካትታል።")}</p>
              {[["Telebirr", <Smartphone size={16} />], ["CBE Birr", <Landmark size={16} />], [t("Cash to mechanic", "ጥሬ ገንዘብ"), <Banknote size={16} />]].map(([pm, ic]) => (
                <button key={pm} onClick={() => { setPaid(pm); setPayOpen(false); setActive({ ...active, status: "done" }); }}
                  className="w-full mb-2 rounded-xl border-2 p-3 font-bold text-left hover:shadow-md transition-all" style={{ borderColor: "var(--border-soft)", color: INK }}>
                  {ic} {pm}
                </button>
              ))}
            </div>
          </div>
        )}
      </Shell>
    );
  }

  /* ═══ MECHANIC DASHBOARD ═══ */
  if (view === "mechHome") {
    const mine = mechanics.find((m) => m.id === user.id) || user;
    const sorted = [...requests]
      .filter((r) => !declinedIds.has(r.id))
      .filter((r) => !r.mechId || r.mechId === user.id || r.by === user.id)
      .sort((a, b) => (b.sos ? 1 : 0) - (a.sos ? 1 : 0));
    const myHistory = history.filter((h) => h.mechId === user.id);
    return (
      <Shell {...shellProps}>
        {!mine.verified && (
          <div className="mb-4 rounded-2xl p-3 text-xs flex items-center gap-2" style={{ background: "var(--tint-yellow)" }}><IdCard size={13} className="inline -mt-0.5 mr-1" /><span>{mine.licensePending
              ? t("Your license is under review — the Verified badge unlocks after approval.", "ፍቃድዎ በግምገማ ላይ ነው።")
              : t("Upload your trade license to get the Verified badge and be listed first.", "የንግድ ፍቃድዎን ይስቀሉ።")}</span>
          </div>
        )}

        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div>
            <h2 className="text-2xl font-extrabold" style={{ color: INK }}>{t("Requests near", "ጥያቄዎች በ")} {mine.area}</h2>
            <p className="text-sm text-gray-500">{t("Accept a request to see the driver's contact info.", "የአሽከርካሪውን መረጃ ለማየት ስራውን ይቀበሉ።")}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={toggleAvailable}
              className="text-xs font-bold px-3 py-1.5 rounded-full border-2 flex items-center gap-1.5"
              style={{ borderColor: mine.available === false ? "var(--border)" : G, color: mine.available === false ? "var(--muted-500)" : G }}>
              <span className="w-2 h-2 rounded-full" style={{ background: mine.available === false ? "var(--muted-400)" : G }} />
              {mine.available === false ? t("Offline", "ከመስመር ውጭ") : t("Online", "በመስመር ላይ")}
            </button>
            <button onClick={() => {
              setForm({ ...form, area: mine.area });
              setMechPrices(Object.fromEntries(Object.entries(mine.services || {}).map(([k, v]) => [k, String(v)])));
              setMechNeg(mine.neg || {});
              setTowPerKm(String(mine.towPerKm || 100));
              setMechPhoto(mine.photo || null);
              setView("mechEditProfile");
            }} className="text-xs font-bold px-3 py-1.5 rounded-full border-2" style={{ borderColor: G, color: G }}><Pencil size={13} className="inline -mt-0.5 mr-1" /> {t("Edit profile", "መገለጫ አርትዕ")}
            </button>
          </div>
        </div>
        <div className="mb-4"><MapView driverPos={mine.pos} mechanics={mechanics} height={240} /></div>

        <div className="space-y-3 mb-8">
          {sorted.length === 0 && (
            <div className="text-sm text-gray-500 p-6 text-center border-2 border-dashed rounded-2xl">
              {t("No requests yet. When a driver nearby asks for help, it will appear here.", "እስካሁን ጥያቄ የለም። አሽከርካሪ እርዳታ ሲጠይቅ እዚህ ይታያል።")}
            </div>
          )}
          {sorted.map((r) => {
            const rPos = AREAS[r.area] ?? mine.pos;
            const d = kmBetween(rPos, mine.pos);
            const isMine = r.by === user.id;
            return (
              <div key={r.id} className={`rounded-2xl border-2 p-4 bg-white ${r.sos && r.status === "open" ? "animate-pulse" : ""}`}
                style={{ borderColor: r.sos && r.status === "open" ? RED : d < 2 ? G : "var(--border)" }}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex-1">
                    <div className="font-bold" style={{ color: r.sos ? RED : INK }}>
                      {r.sos && <><AlertTriangle size={13} className="inline -mt-0.5" /> SOS · </>}{pGet(r.problem).icon} {pName(r.problem)}
                    </div>
                    <div className="text-xs text-gray-500"><MapPin size={15} className="inline -mt-0.5 mr-1" /> {r.area} · {d} {t("km", "ኪ.ሜ")} · {r.time} · "{r.note}"</div>
                    {r.photoUrl && <img src={r.photoUrl} alt="" className="mt-2 rounded-lg max-h-24" />}
                  </div>
                  {r.status === "open" ? (
                    <div className="flex gap-2 items-center">
                      <button className="text-xs text-gray-400 underline shrink-0" onClick={() => setDeclinedIds((prev) => new Set(prev).add(r.id))}>
                        {t("Decline", "አትቀበል")}
                      </button>
                      <Btn variant={r.sos ? "red" : "orange"} onClick={guardedClick(async () => {
                        const updated = { ...r, status: "accepted", by: user.id, stage: "accepted" };
                        setRequests(requests.map((x) => x.id === r.id ? updated : x));
                        const res = await rpcAcceptRequest(r.id, user.id);
                        if (res.ok && res.data) {
                          setRequests((list) => list.map((x) => (x.id === r.id ? { ...x, ...res.data } : x)));
                        }
                        if (!res.ok) {
                          setRequests(requests); // revert optimistic update
                          alert(t("Couldn't accept — it may have just been taken by someone else.", "መቀበል አልተቻለም — ምናልባት በሌላ ሰው ተይዟል።"));
                        }
                      })}>
                        {r.sos ? t("Respond to SOS", "ለSOS ምላሽ") : t("Accept job", "ስራ ተቀበል")}
                      </Btn>
                    </div>
                  ) : isMine ? (
                    <div className="text-right">
                      <div className="text-sm bg-green-50 rounded-xl px-4 py-2 mb-2">
                        <div className="font-bold" style={{ color: G_DARK }}>{r.driver}</div>
                        {r.phone && <a href={`tel:${r.phone.replace(/\s/g, "")}`} className="font-extrabold block" style={{ color: ORANGE }}>{r.phone}</a>}
                        {r.email && <a href={`mailto:${r.email}`} className="font-semibold block text-xs" style={{ color: ORANGE }}><Mail size={15} className="inline -mt-0.5 mr-1" /> {r.email}</a>}
                      </div>
                      <div className="flex gap-1 justify-end">
                        {r.stage === "accepted" && <Btn sm onClick={async () => {
                          const updated = { ...r, stage: "otw" };
                          setRequests(requests.map((x) => x.id === r.id ? updated : x));
                          const res = await rpcUpdateRequestStage(r.id, user.id, "otw");
                          if (!res.ok) { setRequests(requests); alert(t("Couldn't update — check your connection and try again.", "ማዘመን አልተቻለም — ግንኙነትዎን ያረጋግጡ።")); }
                        }}><Car size={15} className="inline -mt-0.5 mr-1" /> {t("On my way", "በመንገድ ላይ")}</Btn>}
                        {r.stage === "otw" && <Btn sm onClick={async () => {
                          const updated = { ...r, stage: "arrived" };
                          setRequests(requests.map((x) => x.id === r.id ? updated : x));
                          const res = await rpcUpdateRequestStage(r.id, user.id, "arrived");
                          if (!res.ok) { setRequests(requests); alert(t("Couldn't update — check your connection and try again.", "ማዘመን አልተቻለም — ግንኙነትዎን ያረጋግጡ።")); }
                        }}><MapPin size={15} className="inline -mt-0.5 mr-1" /> {t("Arrived", "ደርሻለሁ")}</Btn>}
                        {r.stage === "arrived" && <Btn sm variant="orange" onClick={guardedClick(() => {
                          setRateDriver(r);
                          rpcCompleteRequest(r.id, user.id).then((res) => {
                            if (res.ok) setRequests((list) => list.filter((x) => x.id !== r.id));
                            else alert(t("Couldn't update — check your connection and try again.", "ማዘመን አልተቻለም — ግንኙነትዎን ያረጋግጡ።"));
                          });
                        })}><CheckCircle2 size={15} className="inline -mt-0.5 mr-1" /> {t("Complete", "ጨርስ")}</Btn>}
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-gray-400 font-semibold">{t("Taken by another mechanic", "በሌላ መካኒክ ተይዟል")}</span>
                  )}
                </div>
                {isMine && (r.stage === "accepted" || r.stage === "otw") && (
                  <CompassWidget from={mine.pos} to={r.pos || rPos} t={t} />
                )}
              </div>
            );
          })}
        </div>

        {rateDriver && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[2000] p-4">
            <div className="bg-white rounded-3xl p-6 w-full max-w-sm text-center">
              <h3 className="font-extrabold" style={{ color: INK }}>{t("Rate driver", "አሽከርካሪውን ደረጃ ስጥ")} {rateDriver.driver}</h3>
              <p className="text-xs text-gray-500 mb-2">{t("Ratings keep the platform safe for both sides.", "ደረጃዎች መድረኩን ደህንነቱ የተጠበቀ ያደርጋሉ።")}</p>
              <div className="flex justify-center">
                <StarPick onChange={(n) => setMechPendingRating(n)} />
              </div>
              {mechPendingRating != null && (
                <div className="mt-3 text-left">
                  <textarea value={mechReviewText} onChange={(e) => setMechReviewText(e.target.value)} rows={2}
                    placeholder={t("Optional: share more (e.g. respectful, on time)", "አማራጭ፦ የበለጠ ያካፍሉ")}
                    className="w-full rounded-xl border-2 px-3 py-2 text-sm" style={{ borderColor: "var(--border-soft)" }} />
                  <Btn full onClick={guardedClick(async () => {
                    const job = { id: Date.now(), driverPhone: rateDriver.phone, driverName: rateDriver.driver, mechId: user.id, mechName: user.name, problem: rateDriver.problem, price: "—", rating: mechPendingRating, review: mechReviewText.trim() || null, pay: "—", date: formatDate() };
                    const res = await rpcSubmitReview(rateDriver.id, job);
                    const savedJob = res.data || job;
                    if (res.ok) setHistory((list) => [savedJob, ...list.filter((x) => x.id !== savedJob.id)]);
                    else alert(t("Your review may not have saved — please check your connection.", "ግምገማዎ ላይቀመጥ ይችላል — ግንኙነትዎን ያረጋግጡ።"));
                    setRateDriver(null);
                    setMechPendingRating(null); setMechReviewText("");
                  })}>{t("Submit review", "ግምገማ አስገባ")}</Btn>
                </div>
              )}
            </div>
          </div>
        )}

        {reportingJob && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[2000] p-4">
            <div className="bg-white rounded-3xl p-6 w-full max-w-sm">
              <h3 className="font-extrabold mb-1" style={{ color: INK }}><Flag size={15} className="inline -mt-0.5 mr-1" /> {t("Report a problem", "ችግር ሪፖርት አድርግ")}</h3>
              <p className="text-xs text-gray-500 mb-3">{t("This goes to GetMech admins for review — not shown publicly.", "ይህ ለGetMech አስተዳዳሪዎች ብቻ ይላካል።")}</p>
              <textarea value={reportText} onChange={(e) => setReportText(e.target.value)} rows={4}
                placeholder={t("What happened?", "ምን ተከሰተ?")}
                className="w-full rounded-xl border-2 px-3 py-2 text-sm mb-3" style={{ borderColor: "var(--border-soft)" }} />
              <div className="flex gap-2">
                <Btn variant="outline" onClick={() => { setReportingJob(null); setReportText(""); }}>{t("Cancel", "ሰርዝ")}</Btn>
                <Btn full variant="red" disabled={!reportText.trim()} onClick={() => {
                  const updated = { ...reportingJob, disputed: true, disputeNote: reportText.trim(), disputeBy: user.role };
                  setHistory(history.map((h) => (h.id === updated.id ? updated : h)));
                  rpcReportJob(reportingJob.id, reportText.trim());
                  setReportingJob(null); setReportText("");
                }}>{t("Submit report", "ሪፖርት አስገባ")}</Btn>
              </div>
            </div>
          </div>
        )}

        <h3 className="text-lg font-extrabold mb-2" style={{ color: INK }}><Wallet size={15} className="inline -mt-0.5 mr-1" /> {t("My services & prices", "አገልግሎቶቼ እና ዋጋዎቼ")}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-8">
          {PROBLEMS.map((p) => (
            <div key={p.id} className="text-xs bg-white border-2 rounded-xl p-3" style={{ borderColor: "var(--border)" }}>
              <span className="text-gray-600 font-semibold">{p.icon} {pName(p.id)}</span>
              <div className="flex items-center gap-1 mt-1">
                <input type="number" placeholder="—" value={mine.services[p.id] ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    let updatedMe = null;
                    const next = mechanics.map((mm) => {
                      if (mm.id !== user.id) return mm;
                      const s = { ...mm.services };
                      if (v) s[p.id] = Number(v); else delete s[p.id];
                      updatedMe = { ...mm, services: s };
                      return updatedMe;
                    });
                    setMechanics(next);
                    if (updatedMe) dbUpdateMechanic(updatedMe);
                  }}
                  className="w-full rounded-lg border px-2 py-1.5" style={{ borderColor: "var(--border-soft)" }} />
                <span className="text-gray-400">ETB</span>
              </div>
              <label className="flex items-center gap-1 mt-1 text-[10px] text-gray-500">
                <input type="checkbox" checked={!!mine.neg?.[p.id]}
                  onChange={(e) => {
                    let updatedMe = null;
                    const next = mechanics.map((mm) => {
                      if (mm.id !== user.id) return mm;
                      updatedMe = { ...mm, neg: { ...mm.neg, [p.id]: e.target.checked } };
                      return updatedMe;
                    });
                    setMechanics(next);
                    if (updatedMe) dbUpdateMechanic(updatedMe);
                  }} />
                {t("negotiable", "ሊደራደር")}
              </label>
              {p.id === "towing" && mine.services.towing != null && (
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-[10px] text-gray-500">+ETB/{t("km", "ኪ.ሜ")}</span>
                  <input type="number" value={mine.towPerKm}
                    onChange={(e) => {
                      let updatedMe = null;
                      const next = mechanics.map((mm) => {
                        if (mm.id !== user.id) return mm;
                        updatedMe = { ...mm, towPerKm: Number(e.target.value) || 0 };
                        return updatedMe;
                      });
                      setMechanics(next);
                      if (updatedMe) dbUpdateMechanic(updatedMe);
                    }}
                    className="w-14 rounded border px-1 py-0.5" style={{ borderColor: "var(--border-soft)" }} />
                </div>
              )}
            </div>
          ))}
        </div>

        {myHistory.length > 0 && (
          <>
            <h3 className="text-lg font-extrabold mb-2" style={{ color: INK }}><History size={15} className="inline -mt-0.5 mr-1" /> {t("Completed jobs", "የተጠናቀቁ ስራዎች")}</h3>
            {myHistory.map((h) => (
              <div key={h.id} className="bg-white border-2 rounded-xl p-3 mb-2 text-sm" style={{ borderColor: "var(--border)" }}>
                <div className="flex justify-between">
                  <div><b>{pGet(h.problem).icon} {pName(h.problem)}</b> · {h.driverName}<div className="text-xs text-gray-500">{h.date}</div></div>
                  <div className="text-amber-500 text-xs self-center">{Array.from({length: h.rating}).map((_, i) => <Star key={i} size={12} className="inline fill-current" />)}</div>
                </div>
                {h.review && <p className="text-xs text-gray-500 mt-1.5 italic">"{h.review}"</p>}
                {h.disputed ? (
                  <p className="text-[11px] mt-1.5 font-semibold" style={{ color: RED }}><Flag size={15} className="inline -mt-0.5 mr-1" /> {t("Reported — an admin will review this", "ተመዝግቧል — አስተዳዳሪ ይገመግማል")}</p>
                ) : (
                  <button className="text-[11px] underline text-gray-400 mt-1.5" onClick={() => setReportingJob(h)}>{t("Report a problem", "ችግር ሪፖርት አድርግ")}</button>
                )}
              </div>
            ))}
          </>
        )}
      </Shell>
    );
  }

  /* ═══ MECHANIC LOGIN (returning mechanics, when Supabase is connected) ═══ */
  /* ═══ MECHANIC: EDIT PROFILE ═══ */
  if (view === "mechEditProfile") {
    const mine = mechanics.find((m) => m.id === user.id) || user;
    return (
      <Shell {...shellProps}>
        <Card title={t("Edit profile", "መገለጫ አርትዕ")} subtitle={t("Update your area, prices, and towing rate.", "አካባቢዎን፣ ዋጋዎችን እና የመጎተቻ ዋጋን ያዘምኑ።")}>
          <div className="rounded-xl p-3 mb-4 text-xs flex items-center gap-3" style={{ background: "var(--panel)" }}>
            <div className="w-14 h-14 rounded-full flex items-center justify-center text-white font-bold shrink-0 overflow-hidden" style={{ background: G }}>
              {mechPhoto ? <img src={mechPhoto} alt="" className="w-full h-full object-cover" /> : <Camera size={20} />}
            </div>
            <div className="flex-1">
              <div className="font-bold mb-1" style={{ color: G_DARK }}>{t("Profile photo", "የመገለጫ ፎቶ")}</div>
              <input type="file" accept="image/*" capture="user" onChange={readFile(setMechPhoto, "mechPhoto")} className="text-xs" />
              {formErrors.mechPhoto && <div className="font-semibold mt-1" style={{ color: RED }}>{formErrors.mechPhoto}</div>}
            </div>
          </div>
          <button type="button" onClick={useMechGPS} className="text-xs font-bold px-3 py-1.5 rounded-full border-2 mb-2" style={{ borderColor: G, color: G }}><MapPin size={14} className="inline -mt-0.5 mr-1" /> {t("Use my current location", "የአሁኑን አካባቢዬ ተጠቀም")}
          </button>
          {mechGpsMsg && <p className="text-[11px] mb-2" style={{ color: G_DARK }}>{mechGpsMsg}</p>}
          <AreaSelect label={t("Your base area", "መነሻ አካባቢዎ")} value={form.area ?? mine.area} onChange={(a) => { setForm({ ...form, area: a }); setMechGpsPos(null); }} />
          <div className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: G_DARK }}>
            {t("Services, prices (ETB) & negotiable", "አገልግሎቶች እና ዋጋ (ብር)")}
          </div>
          <div className="grid grid-cols-2 gap-2 mb-4">
            {PROBLEMS.map((p) => (
              <div key={p.id} className="text-xs border-2 rounded-xl p-2" style={{ borderColor: "var(--border)" }}>
                <span className="text-gray-600 font-semibold">{p.icon} {pName(p.id)}</span>
                <input type="number" placeholder="ETB" value={mechPrices[p.id] || ""}
                  onChange={(e) => setMechPrices({ ...mechPrices, [p.id]: e.target.value })}
                  className="mt-1 w-full rounded-lg border-2 px-2 py-1.5" style={{ borderColor: "var(--border-soft)" }} />
                <label className="flex items-center gap-1 mt-1 text-[10px] text-gray-500">
                  <input type="checkbox" checked={!!mechNeg[p.id]} onChange={(e) => setMechNeg({ ...mechNeg, [p.id]: e.target.checked })} />
                  {t("negotiable", "ሊደራደር")}
                </label>
                {p.id === "towing" && (
                  <div className="flex items-center gap-1 mt-1">
                    <span className="text-[10px] text-gray-500">+ETB/km</span>
                    <input type="number" value={towPerKm} onChange={(e) => setTowPerKm(e.target.value)}
                      className="w-14 rounded border px-1 py-0.5" style={{ borderColor: "var(--border-soft)" }} />
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Btn variant="outline" onClick={() => setView("mechHome")}>{t("Cancel", "ሰርዝ")}</Btn>
            <Btn full onClick={() => {
              const services = {};
              Object.entries(mechPrices).forEach(([k, v]) => { if (v) services[k] = Number(v); });
              const area = form.area ?? mine.area;
              const updated = {
                ...mine, area, photo: mechPhoto,
                pos: mechGpsPos || { lat: AREAS[area].lat + 0.001, lng: AREAS[area].lng + 0.001 },
                towPerKm: Number(towPerKm) || 100, services, neg: mechNeg,
              };
              setUser({ ...user, area, photo: mechPhoto, towPerKm: updated.towPerKm, services, neg: mechNeg });
              saveMechanic(updated, mine);
              setView("mechHome");
            }}>{t("Save changes", "ለውጦችን አስቀምጥ")}</Btn>
          </div>

          <div className="mt-6 pt-4 border-t" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs font-bold uppercase tracking-wide mb-2 text-gray-500">{t("Your data", "የእርስዎ መረጃ")}</div>
            <div className="flex flex-wrap gap-2">
              <Btn sm variant="outline" onClick={() => exportMyData(mine, `getmech-mechanic-${mine.id}.json`)}><Download size={14} className="inline -mt-0.5 mr-1" /> {t("Export my data", "መረጃዬን አውርድ")}
              </Btn>
              <Btn sm variant="red" onClick={deleteMyMechanicAccount}>
                {t("Delete my account", "መለያዬን ሰርዝ")}
              </Btn>
            </div>
          </div>
        </Card>
      </Shell>
    );
  }

  /* ═══ DRIVER LOGIN (returning drivers, when Supabase is connected) ═══ */
  if (view === "driverLogin")
    return (
      <Shell {...shellProps}>
        <Card title={t("Log in", "ይግቡ")} subtitle={t("Welcome back — sign in to your driver account.", "እንኳን ደህና መጡ — ወደ አሽከርካሪ መለያዎ ይግቡ።")}>
          {!hasSupabase ? (
            <p className="text-sm" style={{ color: RED }}>
              {t("Supabase isn't connected on this deployment, so there are no driver accounts to log into yet.", "Supabase አልተገናኘም።")}
            </p>
          ) : forgotMode ? (
            forgotSent ? (
              <>
                <p className="text-sm mb-4" style={{ color: G_DARK }}>
                  {t("Check your email for a link to reset your password.", "የይለፍ ቃልዎን ለመቀየር ኢሜይልዎን ይመልከቱ።")}
                </p>
                <button className="text-xs underline text-gray-400" onClick={() => { setForgotMode(false); setForgotSent(false); }}>
                  {t("Back to log in", "ወደ መግቢያ ተመለስ")}
                </button>
              </>
            ) : (
              <>
                <Field label={t("Email", "ኢሜይል")} type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} autoComplete="username" error={forgotError} />
                <Btn full disabled={!forgotEmail || forgotBusy} onClick={sendPasswordReset}>
                  {forgotBusy ? t("Sending…", "በመላክ ላይ…") : t("Send reset link", "የመቀየሪያ ማገናኛ ላክ")}
                </Btn>
                <button className="mt-3 text-xs underline text-gray-400" onClick={() => setForgotMode(false)}>
                  {t("Back to log in", "ወደ መግቢያ ተመለስ")}
                </button>
              </>
            )
          ) : (
            <>
              <Field label={t("Email", "ኢሜይል")} type="email" value={mechLoginEmail} onChange={(e) => setMechLoginEmail(e.target.value)} autoComplete="username" />
              <Field label={t("Password", "የይለፍ ቃል")} type="password" value={mechLoginPassword} onChange={(e) => setMechLoginPassword(e.target.value)} autoComplete="current-password" error={mechLoginError} />
              <Btn full disabled={!mechLoginEmail || !mechLoginPassword || mechLoginBusy} onClick={driverLogin}>
                {mechLoginBusy ? t("Signing in…", "በመግባት ላይ…") : t("Sign in", "ግባ")}
              </Btn>
              <div className="flex items-center justify-between mt-3">
                <button className="text-xs underline text-gray-400" onClick={() => { resetAuthForm(); setView("driverAuth"); }}>
                  {t("New here? Register instead", "አዲስ ነዎት? ይመዝገቡ")}
                </button>
                <button className="text-xs underline text-gray-400" onClick={() => setForgotMode(true)}>
                  {t("Forgot password?", "የይለፍ ቃል ረሱ?")}
                </button>
              </div>
            </>
          )}
        </Card>
      </Shell>
    );

  if (view === "mechLogin")
    return (
      <Shell {...shellProps}>
        <Card title={t("Log in", "ይግቡ")} subtitle={t("Welcome back — sign in to your mechanic account.", "እንኳን ደህና መጡ — ወደ መካኒክ መለያዎ ይግቡ።")}>
          {!hasSupabase ? (
            <p className="text-sm" style={{ color: RED }}>
              {t("Supabase isn't connected on this deployment, so there are no mechanic accounts to log into yet.", "Supabase አልተገናኘም።")}
            </p>
          ) : forgotMode ? (
            forgotSent ? (
              <>
                <p className="text-sm mb-4" style={{ color: G_DARK }}>
                  {t("Check your email for a link to reset your password.", "የይለፍ ቃልዎን ለመቀየር ኢሜይልዎን ይመልከቱ።")}
                </p>
                <button className="text-xs underline text-gray-400" onClick={() => { setForgotMode(false); setForgotSent(false); }}>
                  {t("Back to log in", "ወደ መግቢያ ተመለስ")}
                </button>
              </>
            ) : (
              <>
                <Field label={t("Email", "ኢሜይል")} type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} autoComplete="username" error={forgotError} />
                <Btn full disabled={!forgotEmail || forgotBusy} onClick={sendPasswordReset}>
                  {forgotBusy ? t("Sending…", "በመላክ ላይ…") : t("Send reset link", "የመቀየሪያ ማገናኛ ላክ")}
                </Btn>
                <button className="mt-3 text-xs underline text-gray-400" onClick={() => setForgotMode(false)}>
                  {t("Back to log in", "ወደ መግቢያ ተመለስ")}
                </button>
              </>
            )
          ) : (
            <>
              <Field label={t("Email", "ኢሜይል")} type="email" value={mechLoginEmail} onChange={(e) => setMechLoginEmail(e.target.value)} autoComplete="username" />
              <Field label={t("Password", "የይለፍ ቃል")} type="password" value={mechLoginPassword} onChange={(e) => setMechLoginPassword(e.target.value)} autoComplete="current-password" error={mechLoginError} />
              <Btn full disabled={!mechLoginEmail || !mechLoginPassword || mechLoginBusy} onClick={mechLogin}>
                {mechLoginBusy ? t("Signing in…", "በመግባት ላይ…") : t("Sign in", "ግባ")}
              </Btn>
              <div className="flex items-center justify-between mt-3">
                <button className="text-xs underline text-gray-400" onClick={() => { resetAuthForm(); setView("mechAuth"); }}>
                  {t("New mechanic? Register instead", "አዲስ መካኒክ ነዎት? ይመዝገቡ")}
                </button>
                <button className="text-xs underline text-gray-400" onClick={() => setForgotMode(true)}>
                  {t("Forgot password?", "የይለፍ ቃል ረሱ?")}
                </button>
              </div>
            </>
          )}
        </Card>
      </Shell>
    );

  /* ═══ SET NEW PASSWORD (landed here from the email reset link) ═══ */
  if (view === "mechResetPassword")
    return (
      <Shell {...shellProps}>
        <Card title={t("Set a new password", "አዲስ የይለፍ ቃል ያዘጋጁ")} subtitle={t("Choose a new password for your mechanic account.", "ለመካኒክ መለያዎ አዲስ የይለፍ ቃል ይምረጡ።")}>
          {resetDone ? (
            <>
              <p className="text-sm mb-4" style={{ color: G_DARK }}>{t("Password updated. You can log in now.", "የይለፍ ቃል ተቀይሯል። አሁን መግባት ይችላሉ።")}</p>
              <Btn full onClick={() => { window.location.hash = ""; setView("mechLogin"); }}>{t("Go to log in", "ወደ መግቢያ ሂድ")}</Btn>
            </>
          ) : (
            <>
              <Field label={t("New password", "አዲስ የይለፍ ቃል")} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" error={resetError} />
              <Btn full disabled={!newPassword || newPassword.length < 8 || resetBusy} onClick={updatePassword}>
                {resetBusy ? t("Saving…", "በማስቀመጥ ላይ…") : t("Save new password", "አዲስ የይለፍ ቃል አስቀምጥ")}
              </Btn>
            </>
          )}
        </Card>
      </Shell>
    );

  /* ═══ ADMIN LOGIN (hidden — reach via /#admin, not linked in the UI) ═══ */
  if (view === "adminLogin")

    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "var(--bg)", fontFamily: "system-ui, sans-serif" }}>
        <div className="max-w-sm w-full bg-white rounded-3xl shadow-sm border-2 p-6" style={{ borderColor: "var(--border)" }}>
          <h2 className="text-xl font-extrabold mb-1" style={{ color: INK }}><Lock size={15} className="inline -mt-0.5 mr-1" /> GetMech Admin</h2>
          <p className="text-sm text-gray-500 mb-5">Staff login only.</p>
          {!hasSupabase ? (
            <p className="text-sm" style={{ color: RED }}>
              Supabase isn't connected on this deployment, so there's no admin account to log into yet.
              Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY and redeploy first.
            </p>
          ) : (
            <>
              <Field label="Email" type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} autoComplete="username" />
              <Field label="Password" type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} autoComplete="current-password" error={adminError} />
              <Btn full disabled={!adminEmail || !adminPassword || adminBusy} onClick={adminLogin}>
                {adminBusy ? "Signing in…" : "Sign in"}
              </Btn>
            </>
          )}
          <button className="mt-4 text-xs text-gray-400 underline" onClick={() => { window.location.hash = ""; setView("landing"); }}>
            ← Back to GetMech
          </button>
        </div>
      </div>
    );

  /* ═══ ADMIN DASHBOARD ═══ */
  if (view === "admin") {
    if (!adminSession) {
      return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
          <div className="text-center">
            <p className="mb-3 text-sm text-gray-600">You need to sign in to view this page.</p>
            <Btn onClick={() => setView("adminLogin")}>Go to admin login</Btn>
          </div>
        </div>
      );
    }
    const pending = mechanics.filter((m) => !m.verified);
    const verified = mechanics.filter((m) => m.verified);
    return (
      <div className="min-h-screen" style={{ background: "var(--bg)", fontFamily: "system-ui, sans-serif" }}>
        <header className="bg-white border-b px-4 py-2.5 flex items-center justify-between sticky top-0 z-[1000]" style={{ borderColor: "var(--border)" }}>
          <div className="font-extrabold" style={{ color: G }}><Lock size={15} className="inline -mt-0.5 mr-1" /> GetMech Admin</div>
          <div className="flex items-center gap-3 text-sm">
            <ThemeToggle />
            <span className="text-gray-500 hidden sm:inline">{adminSession.user?.email}</span>
            <button onClick={adminLogout} className="font-semibold" style={{ color: ORANGE }}>Log out</button>
          </div>
        </header>
        <main className="max-w-3xl mx-auto p-5 pb-16">
          <h2 className="text-xl font-extrabold mb-1" style={{ color: INK }}>Mechanic verification</h2>
          <p className="text-sm text-gray-500 mb-5">Review ID and trade license, then approve or reject.</p>

          <h3 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: G_DARK }}>
            Pending / unverified ({pending.length})
          </h3>
          {pending.length === 0 && <p className="text-sm text-gray-400 mb-5">Nothing pending.</p>}
          <div className="space-y-3 mb-8">
            {pending.map((m) => {
              const ids = adminMechIds[m.id]; // idType, idNumber, idPhoto, licenseDoc — private table
              return (
                <div key={m.id} className="rounded-2xl border-2 p-4 bg-white" style={{ borderColor: "var(--border)" }}>
                  <div className="font-bold" style={{ color: INK }}>{m.name} <span className="text-xs text-gray-400 font-normal">· {m.area}</span></div>
                  <div className="text-xs text-gray-500 mb-2">{m.phone} {m.email && `· ${m.email}`}</div>
                  {!hasSupabase ? (
                    <>
                      <div className="text-xs text-gray-500 mb-2">ID: {m.idType} — {m.idNumber}</div>
                      <div className="flex gap-3 mb-3">
                        {m.idPhoto && <img src={m.idPhoto} alt="ID" className="rounded-lg max-h-24 border-2" style={{ borderColor: "var(--border)" }} />}
                        {m.licenseDoc && <img src={m.licenseDoc} alt="license" className="rounded-lg max-h-24 border-2" style={{ borderColor: "var(--border)" }} />}
                        {!m.licenseDoc && <span className="text-xs text-gray-400 self-center">No trade license uploaded yet</span>}
                      </div>
                    </>
                  ) : ids ? (
                    <>
                      <div className="text-xs text-gray-500 mb-2">ID: {ids.idType} — {ids.idNumber}</div>
                      <div className="flex gap-3 mb-3">
                        {ids.idPhoto && <img src={ids.idPhoto} alt="ID" className="rounded-lg max-h-24 border-2" style={{ borderColor: "var(--border)" }} />}
                        {ids.licenseDoc && <img src={ids.licenseDoc} alt="license" className="rounded-lg max-h-24 border-2" style={{ borderColor: "var(--border)" }} />}
                        {!ids.licenseDoc && <span className="text-xs text-gray-400 self-center">No trade license uploaded yet</span>}
                      </div>
                    </>
                  ) : !adminMechIdsLoaded ? (
                    <div className="text-xs text-gray-400 mb-3">Loading ID details…</div>
                  ) : (
                    <div className="text-xs mb-3" style={{ color: RED }}>
                      No ID data on file — this mechanic likely registered before the ID-verification update. Ask them to log out and register again to submit their ID.
                    </div>
                  )}
                  <Btn sm onClick={() => setMechVerified(m, true)}><Check size={14} className="inline -mt-0.5 mr-1" /> Approve — mark Verified</Btn>
                  <Btn sm variant="red" onClick={() => deleteMechanic(m)}>Delete</Btn>
                </div>
              );
            })}
          </div>

          <h3 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: G_DARK }}>
            Verified ({verified.length})
          </h3>
          <div className="space-y-3 mb-8">
            {verified.map((m) => (
              <div key={m.id} className="rounded-2xl border-2 p-4 bg-white flex items-center justify-between flex-wrap gap-2" style={{ borderColor: m.suspended ? RED : "var(--border)" }}>
                <div>
                  <div className="font-bold" style={{ color: INK }}>
                    {m.name} <VerifiedBadge t={t} />
                    {m.suspended && <span className="ml-1.5 text-[10px] px-2 py-0.5 rounded-full text-white" style={{ background: RED }}>SUSPENDED</span>}
                  </div>
                  <div className="text-xs text-gray-500 flex items-center gap-1">{m.area} · {m.jobs} jobs · <Star size={11} className="fill-current" /> {m.rating}</div>
                </div>
                <div className="flex gap-2">
                  <Btn sm variant="outline" onClick={() => setMechVerified(m, false)}>Revoke</Btn>
                  <Btn sm variant={m.suspended ? "solid" : "orange"} onClick={() => toggleSuspend(m)}>{m.suspended ? "Unsuspend" : "Suspend"}</Btn>
                  <Btn sm variant="red" onClick={() => deleteMechanic(m)}>Delete</Btn>
                </div>
              </div>
            ))}
          </div>

          <h3 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: RED }}>
            <Flag size={13} className="inline -mt-0.5 mr-1" /> Disputes ({history.filter((h) => h.disputed).length})
          </h3>
          <div className="space-y-3 mb-8">
            {history.filter((h) => h.disputed).length === 0 && <p className="text-sm text-gray-400">None reported.</p>}
            {history.filter((h) => h.disputed).map((h) => (
              <div key={h.id} className="rounded-2xl border-2 p-4 bg-white text-sm" style={{ borderColor: RED }}>
                <div className="font-bold" style={{ color: INK }}>{pGet(h.problem)?.icon} {pName(h.problem)} · {h.driverName} ↔ {h.mechName}</div>
                <div className="text-xs text-gray-500 mb-1">{h.date} · reported by {h.disputeBy}</div>
                <p className="text-xs" style={{ color: RED }}>"{h.disputeNote}"</p>
              </div>
            ))}
          </div>

          <h3 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: G_DARK }}>
            Drivers ({adminDrivers.length})
          </h3>
          <div className="space-y-3 mb-8">
            {adminDrivers.length === 0 && <p className="text-sm text-gray-400">{hasSupabase ? "None registered yet." : "Local demo mode — driver accounts aren't stored server-side."}</p>}
            {adminDrivers.map((d) => (
              <div key={d.id} className="rounded-2xl border-2 p-4 bg-white" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <div className="font-bold" style={{ color: INK }}>{d.name}</div>
                    <div className="text-xs text-gray-500 mb-1">{d.phone} {d.email && `· ${d.email}`}</div>
                    <div className="text-xs text-gray-500">ID: {d.idType} — {d.idNumber}</div>
                  </div>
                  <Btn sm variant="red" onClick={() => deleteDriverAccount(d)}>Delete</Btn>
                </div>
                {d.idPhoto && <img src={d.idPhoto} alt="ID" className="mt-2 rounded-lg max-h-24 border-2" style={{ borderColor: "var(--border)" }} />}
              </div>
            ))}
          </div>

          <h3 className="text-sm font-bold uppercase tracking-wide mb-2" style={{ color: G_DARK }}>
            Platform activity
          </h3>
          <div className="rounded-2xl border-2 p-4 bg-white mb-3 text-sm" style={{ borderColor: "var(--border)" }}>
            <div className="grid grid-cols-3 gap-3 text-center mb-3">
              <div><div className="text-2xl font-extrabold" style={{ color: G }}>{mechanics.length}</div><div className="text-xs text-gray-500">mechanics</div></div>
              <div><div className="text-2xl font-extrabold" style={{ color: G }}>{requests.length}</div><div className="text-xs text-gray-500">open requests</div></div>
              <div><div className="text-2xl font-extrabold" style={{ color: G }}>{history.length}</div><div className="text-xs text-gray-500">completed jobs</div></div>
            </div>
            <div className="text-xs text-gray-400 border-t pt-2" style={{ borderColor: "var(--border)" }}>
              Data source: {hasSupabase ? "Supabase (shared across devices)" : "Local demo mode — data stays on this browser only, nothing is shared. Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY on your deployment to fix this."}
            </div>
          </div>

          {history.length > 0 && (() => {
            const byProblem = {};
            const byArea = {};
            let ratingSum = 0, ratingCount = 0;
            history.forEach((h) => {
              byProblem[h.problem] = (byProblem[h.problem] || 0) + 1;
              const mech = mechanics.find((m) => m.id === h.mechId);
              const area = mech?.area;
              if (area) byArea[area] = (byArea[area] || 0) + 1;
              if (h.rating) { ratingSum += h.rating; ratingCount++; }
            });
            const topProblems = Object.entries(byProblem).sort((a, b) => b[1] - a[1]).slice(0, 5);
            const topAreas = Object.entries(byArea).sort((a, b) => b[1] - a[1]).slice(0, 5);
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
                <div className="rounded-2xl border-2 p-4 bg-white text-sm" style={{ borderColor: "var(--border)" }}>
                  <div className="font-bold mb-2" style={{ color: INK }}>Most common problems</div>
                  {topProblems.map(([id, n]) => (
                    <div key={id} className="flex justify-between text-xs py-0.5">
                      <span>{pGet(id)?.icon} {pName(id)}</span><span className="font-semibold">{n}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border-2 p-4 bg-white text-sm" style={{ borderColor: "var(--border)" }}>
                  <div className="font-bold mb-2" style={{ color: INK }}>Busiest areas</div>
                  {topAreas.length === 0 && <div className="text-xs text-gray-400">Not enough data yet.</div>}
                  {topAreas.map(([area, n]) => (
                    <div key={area} className="flex justify-between text-xs py-0.5">
                      <span>{area}</span><span className="font-semibold">{n}</span>
                    </div>
                  ))}
                  {ratingCount > 0 && (
                    <div className="text-xs text-gray-500 mt-2 pt-2 border-t" style={{ borderColor: "var(--border)" }}>
                      Average rating: {(ratingSum / ratingCount).toFixed(1)} ({ratingCount} rated)
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {requests.length > 0 && (
            <>
              <h4 className="text-xs font-bold uppercase tracking-wide mb-2 text-gray-500">Open requests</h4>
              <div className="space-y-2 mb-6">
                {requests.map((r) => (
                  <div key={r.id} className="rounded-xl border-2 p-3 bg-white text-xs" style={{ borderColor: "var(--border)" }}>
                    <b>{r.driver}</b> · {r.phone || r.email} · {pGet(r.problem)?.icon} {pName(r.problem)} · {r.area}
                    {r.sos && <span className="ml-1 font-bold" style={{ color: RED }}><AlertTriangle size={15} className="inline -mt-0.5 mr-1" /> SOS</span>}
                  </div>
                ))}
              </div>
            </>
          )}

          {history.length > 0 && (
            <>
              <h4 className="text-xs font-bold uppercase tracking-wide mb-2 text-gray-500">Recent completed jobs</h4>
              <div className="space-y-2">
                {history.slice(0, 15).map((h) => (
                  <div key={h.id} className="rounded-xl border-2 p-3 bg-white text-xs" style={{ borderColor: "var(--border)" }}>
                    {pGet(h.problem)?.icon} {pName(h.problem)} · {h.driverName} → {h.mechName} · {h.date}
                  </div>
                ))}
              </div>
            </>
          )}
        </main>
      </div>
    );
  }

  return null;
}
