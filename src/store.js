/* Shared-database layer. Rows are stored as { id, data jsonb }.
   In local demo mode (no Supabase keys) every function is a safe no-op.

   The browser only writes its own profile rows directly. Requests, jobs
   and ratings go through the Postgres functions in supabase/schema.sql,
   which check who is calling. */
import { supabase, hasSupabase } from "./supabase.js";

const OK = { ok: true };

async function run(label, query) {
  if (!hasSupabase) return OK;
  try {
    const { data, error } = await query();
    if (error) { console.error(`Supabase ${label}:`, error); return { ok: false, error }; }
    return { ok: true, data };
  } catch (error) {
    console.error(`Supabase ${label}:`, error);
    return { ok: false, error };
  }
}

/* An update or delete that row security filters out returns no error and
   no rows, so ask for the id back to know whether it really happened. */
async function runOne(label, query) {
  const res = await run(label, query);
  if (hasSupabase && res.ok && !res.data?.length) return { ok: false, error: new Error("Nothing was changed") };
  return res;
}

/* ── Reading ── */
export async function dbLoad() {
  if (!hasSupabase) return null;
  const rows = (table) => run(`load ${table}`, () =>
    supabase.from(table).select("id,data").order("id", { ascending: false }));
  const [mechanics, requests, contacts, jobs] = await Promise.all(
    ["mechanics", "requests", "request_private", "jobs"].map(rows)
  );
  if (![mechanics, requests, contacts, jobs].every((r) => r.ok)) return null;
  const contactById = new Map(contacts.data.map((r) => [r.id, r.data]));
  return {
    mechanics: mechanics.data.map((r) => r.data),
    requests: requests.data.map((r) => ({ ...r.data, ...contactById.get(r.id) })),
    jobs: jobs.data.map((r) => r.data),
  };
}

/* Fires onChange(table, eventType, rowData|null, oldId|null) for changes
   this account is allowed to see. Returns unsubscribe. */
export function dbSubscribe(onChange) {
  if (!hasSupabase) return () => {};
  const ch = supabase.channel("getmech-live");
  for (const table of ["mechanics", "requests", "request_private", "jobs"]) {
    ch.on("postgres_changes", { event: "*", schema: "public", table }, (p) => {
      const row = p.new?.data ? { ...p.new.data, id: p.new.id } : null;
      onChange(table, p.eventType, row, p.old?.id ?? null);
    });
  }
  ch.subscribe();
  return () => supabase.removeChannel(ch);
}

export async function dbIsAdmin(userId) {
  if (!hasSupabase || !userId) return false;
  const res = await run("check admin", () => supabase.from("admins").select("user_id").eq("user_id", userId));
  return Boolean(res.ok && res.data?.length);
}

/* ── Mechanics ── */
export const dbInsertMechanic = (row, ownerId) =>
  run("add mechanic", () => supabase.from("mechanics").insert({ id: row.id, owner_id: ownerId, data: row }));

export const dbUpdateMechanic = (row) =>
  runOne("save mechanic", () => supabase.from("mechanics").update({ data: row }).eq("id", row.id).select("id"));

export const dbDeleteMechanic = (id) =>
  runOne("delete mechanic", () => supabase.from("mechanics").delete().eq("id", id).select("id"));

async function firstByOwner(table, ownerId) {
  if (!hasSupabase) return null;
  const res = await run(`load own ${table}`, () =>
    supabase.from(table).select("id,data").eq("owner_id", ownerId).order("id").limit(1));
  return res.ok ? res.data[0]?.data ?? null : null;
}
export const dbLoadMechanicByOwner = (ownerId) => firstByOwner("mechanics", ownerId);

/* ── ID documents: the owner and admins only ── */
export const dbInsertMechanicId = (mechId, ownerId, data) =>
  run("add mechanic ID", () => supabase.from("mechanic_ids").insert({ id: mechId, owner_id: ownerId, data }));

export async function dbLoadMechanicIds(mechId) {
  if (!hasSupabase) return null;
  const res = await run("load mechanic ID", () => supabase.from("mechanic_ids").select("id,data").eq("id", mechId).limit(1));
  return res.ok ? res.data[0]?.data ?? null : null;
}

export async function dbLoadAllMechanicIds() {
  if (!hasSupabase) return [];
  const res = await run("load mechanic IDs", () => supabase.from("mechanic_ids").select("id,data"));
  return res.ok ? res.data.map((r) => ({ ...r.data, id: r.id })) : [];
}

/* ── Drivers: the owner and admins only ── */
export const dbInsertDriver = (id, ownerId, data) =>
  run("add driver", () => supabase.from("drivers").insert({ id, owner_id: ownerId, data }));

export const dbUpdateDriver = (id, data) =>
  runOne("save driver", () => supabase.from("drivers").update({ data }).eq("id", id).select("id"));

export const dbDeleteDriver = (id) =>
  runOne("delete driver", () => supabase.from("drivers").delete().eq("id", id).select("id"));

export const dbLoadDriverByOwner = (ownerId) => firstByOwner("drivers", ownerId);

export async function dbLoadAllDrivers() {
  if (!hasSupabase) return [];
  const res = await run("load drivers", () => supabase.from("drivers").select("id,data"));
  return res.ok ? res.data.map((r) => ({ ...r.data, id: r.id })) : [];
}

/* ── Actions checked by the database. Each returns { ok, data?, error? } ── */
const rpc = (name, args) => run(name, () => supabase.rpc(name, args));

/* Returns the new request id. Contact details come from the driver's own
   profile on the server, so they are not sent here. */
export const rpcCreateRequest = ({ problem, area, pos, note, time, photoUrl, mechId, sos }) =>
  rpc("rpc_create_request", { p_request: { problem, area, pos, note, time, photoUrl, mechId, sos } });

/* Returns the driver's contact details and position. */
export const rpcAcceptRequest = (requestId, mechanicId) =>
  rpc("rpc_accept_request", { p_request_id: requestId, p_mechanic_id: mechanicId });

export const rpcUpdateRequestStage = (requestId, mechanicId, stage) =>
  rpc("rpc_update_request_stage", { p_request_id: requestId, p_mechanic_id: mechanicId, p_stage: stage });

export const rpcUpdateMechPos = (requestId, mechanicId, lat, lng) =>
  rpc("rpc_update_mech_pos", { p_request_id: requestId, p_mechanic_id: mechanicId, p_lat: lat, p_lng: lng });

export const rpcCompleteRequest = (requestId, mechanicId) =>
  rpc("rpc_complete_request", { p_request_id: requestId, p_mechanic_id: mechanicId });

export const rpcCancelRequest = (requestId) => rpc("rpc_cancel_request", { p_request_id: requestId });

/* Returns the saved job record. */
export const rpcSubmitReview = (requestId, { rating, review, price, pay }) =>
  rpc("rpc_submit_review", {
    p_request_id: requestId, p_rating: rating, p_review: review,
    p_price: price == null ? null : String(price), p_pay: pay,
  });

export const rpcReportJob = (jobId, note) => rpc("rpc_report_job", { p_job_id: jobId, p_note: note });
