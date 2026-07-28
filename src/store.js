/* Shared-database layer. Every row is stored as { id, data jsonb } so
   the app's JS objects sync to Supabase without any column mapping.
   All functions are safe no-ops in local demo mode. */
import { supabase, hasSupabase } from "./supabase.js";

const TABLES = ["mechanics", "requests", "jobs"];

export async function dbLoad() {
  if (!hasSupabase) return null;
  try {
    const results = await Promise.all(
      TABLES.map((t) => supabase.from(t).select("id,data").order("id", { ascending: false }))
    );
    if (results.some((r) => r.error)) {
      console.error("Supabase load error:", results.find((r) => r.error)?.error);
      return null;
    }
    const rows = (r) => r.data.map((x) => x.data);
    return { mechanics: rows(results[0]), requests: rows(results[1]), jobs: rows(results[2]) };
  } catch (e) {
    console.error("Supabase load failed:", e);
    return null;
  }
}

export function dbUpsert(table, row, ownerId) {
  if (!hasSupabase || !row?.id) return Promise.resolve({ ok: true });
  const record = { id: row.id, data: row };
  if (ownerId) record.owner_id = ownerId;
  return supabase
    .from(table)
    .upsert(record)
    .then(({ error }) => {
      if (error) { console.error(`Supabase upsert ${table}:`, error); return { ok: false, error }; }
      return { ok: true };
    });
}

export function dbDelete(table, id) {
  if (!hasSupabase || id == null) return;
  supabase
    .from(table)
    .delete()
    .eq("id", id)
    .then(({ error }) => error && console.error(`Supabase delete ${table}:`, error));
}

/* Realtime: fires onChange(table, eventType, rowData|null, oldId|null)
   for every insert/update/delete made by ANY device. Returns unsubscribe. */
export function dbSubscribe(onChange) {
  if (!hasSupabase) return () => {};
  const ch = supabase.channel("getmech-live");
  for (const table of TABLES) {
    ch.on("postgres_changes", { event: "*", schema: "public", table }, (p) => {
      onChange(table, p.eventType, p.new?.data ?? null, p.old?.id ?? null);
    });
  }
  ch.subscribe();
  return () => supabase.removeChannel(ch);
}

/* mechanic_ids: private table (ID number, ID photo, license photo).
   RLS only lets the owning mechanic or an admin see rows here, so
   these are separate, narrower functions rather than reusing the
   generic TABLES loop above. */
export async function dbLoadMechanicIds(mechId) {
  if (!hasSupabase) return null;
  const { data, error } = await supabase.from("mechanic_ids").select("id,data").eq("id", mechId).maybeSingle();
  if (error) { console.error("Supabase load mechanic_ids:", error); return null; }
  return data ? data.data : null;
}

/* Admin-only in practice: RLS silently limits this to rows the
   logged-in user is allowed to see (their own, or all if admin). */
export async function dbLoadAllMechanicIds() {
  if (!hasSupabase) return [];
  const { data, error } = await supabase.from("mechanic_ids").select("id,data");
  if (error) { console.error("Supabase load all mechanic_ids:", error); return []; }
  return data.map((r) => ({ id: r.id, ...r.data }));
}

export function dbUpsertMechanicId(mechId, ownerId, data) {
  if (!hasSupabase || !mechId || !ownerId) return Promise.resolve({ ok: true });
  return supabase.from("mechanic_ids").upsert({ id: mechId, owner_id: ownerId, data })
    .then(({ error }) => {
      if (error) { console.error("Supabase upsert mechanic_ids:", error); return { ok: false, error }; }
      return { ok: true };
    });
}

/* Used when a mechanic logs back in — finds their own listing by the
   Supabase Auth user id that owns it. */
export async function dbLoadMechanicByOwner(ownerId) {
  if (!hasSupabase) return null;
  const { data, error } = await supabase.from("mechanics").select("id,data").eq("owner_id", ownerId).maybeSingle();
  if (error) { console.error("Supabase load mechanic by owner:", error); return null; }
  return data ? data.data : null;
}

/* Drivers table mirrors the mechanic pattern but is private end-to-end
   (no public read policy) since drivers don't need to be listed. */
export function dbUpsertDriver(driverId, ownerId, data) {
  if (!hasSupabase || !driverId || !ownerId) return Promise.resolve({ ok: true });
  return supabase.from("drivers").upsert({ id: driverId, owner_id: ownerId, data })
    .then(({ error }) => {
      if (error) { console.error("Supabase upsert drivers:", error); return { ok: false, error }; }
      return { ok: true };
    });
}

export async function dbLoadDriverByOwner(ownerId) {
  if (!hasSupabase) return null;
  const { data, error } = await supabase.from("drivers").select("id,data").eq("owner_id", ownerId).maybeSingle();
  if (error) { console.error("Supabase load driver by owner:", error); return null; }
  return data ? data.data : null;
}

/* Admin-only in practice — RLS limits this to rows the logged-in user
   is allowed to see (all rows, if admin). */
export async function dbLoadAllDrivers() {
  if (!hasSupabase) return [];
  const { data, error } = await supabase.from("drivers").select("id,data");
  if (error) { console.error("Supabase load all drivers:", error); return []; }
  return data.map((r) => ({ id: r.id, ...r.data }));
}

export function dbDeleteDriver(driverId) {
  if (!hasSupabase) return;
  supabase.from("drivers").delete().eq("id", driverId)
    .then(({ error }) => error && console.error("Supabase delete driver:", error));
}

/* Validated cross-party actions — these call SECURITY DEFINER Postgres
   functions that check the caller's real identity (auth.uid()) before
   making the change, rather than relying on a broad table policy.
   Each returns { ok, error? } so the caller can show a real error
   instead of pretending it worked. */
async function rpc(name, args) {
  if (!hasSupabase) return { ok: true };
  const { error } = await supabase.rpc(name, args);
  if (error) { console.error(`Supabase rpc ${name}:`, error); return { ok: false, error }; }
  return { ok: true };
}
export const rpcAcceptRequest = (requestId, mechanicId) =>
  rpc("rpc_accept_request", { p_request_id: requestId, p_mechanic_id: mechanicId });
export const rpcUpdateRequestStage = (requestId, mechanicId, stage) =>
  rpc("rpc_update_request_stage", { p_request_id: requestId, p_mechanic_id: mechanicId, p_stage: stage });
export const rpcUpdateMechPos = (requestId, mechanicId, lat, lng) =>
  rpc("rpc_update_mech_pos", { p_request_id: requestId, p_mechanic_id: mechanicId, p_lat: lat, p_lng: lng });
export const rpcCompleteRequest = (requestId, mechanicId) =>
  rpc("rpc_complete_request", { p_request_id: requestId, p_mechanic_id: mechanicId });
export const rpcCancelRequest = (requestId) =>
  rpc("rpc_cancel_request", { p_request_id: requestId });
export const rpcSubmitMechanicRating = (mechanicId, rating) =>
  rpc("rpc_submit_mechanic_rating", { p_mechanic_id: mechanicId, p_rating: rating });
export const rpcInsertJob = (job) =>
  rpc("rpc_insert_job", { p_job: job });
export const rpcReportJob = (jobId, note, by) =>
  rpc("rpc_report_job", { p_job_id: jobId, p_note: note, p_by: by });
