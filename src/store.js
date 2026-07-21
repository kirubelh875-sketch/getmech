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

export function dbUpsert(table, row) {
  if (!hasSupabase || !row?.id) return;
  supabase
    .from(table)
    .upsert({ id: row.id, data: row })
    .then(({ error }) => error && console.error(`Supabase upsert ${table}:`, error));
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
