// All reads and writes to Lovable Cloud made from the browser. Row-level rules in the database
// decide what each account may see or change; these helpers only shape the data for the screens.
import { supabase } from "@/integrations/supabase/client";
import type { VisitCategory } from "@/lib/nav";
import type { PhotoKind } from "@/lib/photos";
import { primaryRole, type Role } from "@/lib/permissions";
import { allowedLocations, newVisitRows, type NewVisitInput } from "@/lib/visits";

import type { BankLocation, UserBankLocation } from "./bank-scope";
import type { AbsenceReason, MachineAbsenceReason } from "./absence-reasons";

export const PAGE_SIZE = 20;
const like = (v: string) => `%${v.trim().replace(/[%_\\]/g, (m) => `\\${m}`)}%`;

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- account
export type Account = {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  status: string;
  role: Role | null;
  clientId: number | null;
};

export async function getAccount(): Promise<Account | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;
  const [profile, roles] = await Promise.all([
    supabase.from("profiles").select("username, full_name, email, status, client_id").eq("id", user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
  ]);
  fail(profile.error);
  fail(roles.error);
  const p = profile.data;
  const active = p?.status === "Active";
  return {
    userId: user.id,
    username: p?.username ?? user.email ?? "",
    fullName: p?.full_name ?? user.email ?? "",
    email: p?.email ?? user.email ?? "",
    status: p?.status ?? "Pending",
    role: active ? primaryRole((roles.data ?? []).map((r) => r.role)) : null,
    clientId: p?.client_id ?? null,
  };
}

// ---------------------------------------------------------------- clients & locations
export type ClientRow = { id: number; name: string; code: string; contactEmail: string; status: string; machines: number };
export type LocationRow = { id: number; name: string; mainArea: string; inspectors: number; status: string; machines: number };

export async function listClients(): Promise<ClientRow[]> {
  const { data, error } = await supabase.from("clients").select("id, name, code, contact_email, status, machines(count)").order("id");
  fail(error);
  return (data ?? []).map((c) => ({
    id: c.id, name: c.name, code: c.code, contactEmail: c.contact_email, status: c.status,
    machines: (c.machines as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export async function listLocations(): Promise<LocationRow[]> {
  const { data, error } = await supabase.from("locations").select("id, name, main_area, inspectors, status, machines(count)").order("id");
  fail(error);
  return (data ?? []).map((l) => ({
    id: l.id, name: l.name, mainArea: l.main_area, inspectors: l.inspectors, status: l.status,
    machines: (l.machines as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export async function saveClient(input: { id?: number; name: string; code: string; contactEmail: string }) {
  const row = { name: input.name, code: input.code, contact_email: input.contactEmail };
  const { error } = input.id
    ? await supabase.from("clients").update(row).eq("id", input.id)
    : await supabase.from("clients").insert(row);
  fail(error);
}

export async function saveLocation(input: { id?: number; name: string; mainArea: string; inspectors: number }) {
  const row = { name: input.name, main_area: input.mainArea, inspectors: input.inspectors };
  const { error } = input.id
    ? await supabase.from("locations").update(row).eq("id", input.id)
    : await supabase.from("locations").insert(row);
  fail(error);
}

export async function deleteClient(id: number) {
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw new Error(error.code === "23503" ? "This client still has machines or visits, so it cannot be deleted." : error.message);
}

export async function deleteLocation(id: number) {
  const { error } = await supabase.from("locations").delete().eq("id", id);
  if (error) throw new Error(error.code === "23503" ? "This location still has machines or visits, so it cannot be deleted." : error.message);
}

// ---------------------------------------------------------------- machines
const MACHINE_SELECT =
  "id, serial, name, type, category, comments, send_mail, client_id, location_id, clients!inner(name), locations!inner(name, main_area)";

type RawMachine = {
  id: number; serial: string; name: string; type: string; category: string; comments: string; send_mail: boolean;
  client_id: number; location_id: number; clients: { name: string }; locations: { name: string; main_area: string };
};

export type MachineRow = {
  id: number; serial: string; name: string; type: string; category: string; comments: string; sendMail: boolean;
  clientId: number; locationId: number; client: string; location: string; mainArea: string;
};

const toMachine = (m: RawMachine): MachineRow => ({
  id: m.id, serial: m.serial, name: m.name, type: m.type, category: m.category, comments: m.comments, sendMail: m.send_mail,
  clientId: m.client_id, locationId: m.location_id, client: m.clients.name, location: m.locations.name, mainArea: m.locations.main_area,
});

export type MachineFilters = Partial<Record<"id" | "name" | "client" | "location" | "serial" | "type" | "category", string>>;

function machineQuery(f: MachineFilters) {
  let q = supabase.from("machines").select(MACHINE_SELECT, { count: "exact" });
  if (f.id?.trim() && /^\d+$/.test(f.id.trim())) q = q.eq("id", Number(f.id.trim()));
  if (f.name?.trim()) q = q.ilike("name", like(f.name));
  if (f.client?.trim()) q = q.ilike("clients.name", like(f.client));
  if (f.location?.trim()) q = q.ilike("locations.name", like(f.location));
  if (f.serial?.trim()) q = q.ilike("serial", like(f.serial));
  if (f.type?.trim()) q = q.ilike("type", like(f.type));
  if (f.category?.trim()) q = q.ilike("category", like(f.category));
  return q.order("id", { ascending: false });
}

export async function listMachines(page: number, filters: MachineFilters): Promise<{ rows: MachineRow[]; total: number }> {
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await machineQuery(filters).range(from, from + PAGE_SIZE - 1);
  fail(error);
  return { rows: ((data ?? []) as unknown as RawMachine[]).map(toMachine), total: count ?? 0 };
}

const MAX_ROWS = 20_000;

/** Reads every matching row, a thousand at a time (the database returns at most 1000 per request). */
async function readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += 1000) {
    const { data, error } = await page(from, from + 999);
    fail(error);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function allMachines(filters: MachineFilters = {}): Promise<MachineRow[]> {
  const raw = await readAll<RawMachine>((from, to) => machineQuery(filters).range(from, to));
  return raw.map(toMachine);
}

export async function searchMachines(term: string, limit = 12): Promise<MachineRow[]> {
  let q = supabase.from("machines").select(MACHINE_SELECT).order("id", { ascending: false }).limit(limit);
  const t = term.trim();
  if (t) q = q.or(`serial.ilike.${like(t).replace(/[,()]/g, " ")},name.ilike.${like(t).replace(/[,()]/g, " ")}`);
  const { data, error } = await q;
  fail(error);
  return ((data ?? []) as unknown as RawMachine[]).map(toMachine);
}

/** Active governorates (locations) the signed-in account may create visits in. */
export async function myLocations(userId: string, role: Role | null): Promise<{ id: number; name: string }[]> {
  const [locs, mine] = await Promise.all([
    supabase.from("locations").select("id, name").eq("status", "Active").order("name"),
    supabase.from("user_locations").select("location_id").eq("user_id", userId),
  ]);
  fail(locs.error); fail(mine.error);
  if (role === "admin" || role === "team_leader") return locs.data ?? []; // RLS filters explicit bank/governorate assignments.
  return allowedLocations(locs.data ?? [], (mine.data ?? []).map((l) => l.location_id), role === "operations_manager");
}

export async function machinesInLocation(locationId: number): Promise<MachineRow[]> {
  const raw = await readAll<RawMachine>((from, to) =>
    supabase.from("machines").select(MACHINE_SELECT).eq("location_id", locationId).order("serial").range(from, to),
  );
  return raw.map(toMachine);
}

export type MachineInput = {
  id?: number; serial: string; name: string; clientId: number; locationId: number; type: string; category: string; comments: string; sendMail: boolean;
};

export async function saveMachine(input: MachineInput): Promise<number> {
  const row = {
    serial: input.serial, name: input.name, client_id: input.clientId, location_id: input.locationId,
    type: input.type, category: input.category, comments: input.comments, send_mail: input.sendMail,
  };
  const { data, error } = input.id
    ? await supabase.from("machines").update(row).eq("id", input.id).select("id").single()
    : await supabase.from("machines").insert(row).select("id").single();
  if (error) throw new Error(error.code === "23505" ? "A machine with this serial number already exists." : error.message);
  return data.id;
}

export async function deleteMachine(id: number) {
  const { error } = await supabase.from("machines").delete().eq("id", id);
  fail(error);
}

// ---------------------------------------------------------------- visits
const VISIT_SELECT =
  "id, category, visit_type, visit_date, inspector, status, confirmed_at, verified_at, follow_up_comment, notes, created_by_name, machine_id, machines!inner(serial, name), clients!inner(name), locations!inner(name, main_area), visit_photos(count)";

type RawVisit = {
  id: number; category: VisitCategory; visit_type: string; visit_date: string; inspector: string; status: string;
  confirmed_at: string | null; verified_at: string | null; follow_up_comment: string; notes: string; created_by_name: string;
  machine_id: number; machines: { serial: string; name: string }; clients: { name: string }; locations: { name: string; main_area: string };
  visit_photos: { count: number }[];
};

export type VisitRow = {
  id: number; category: VisitCategory; visitType: string; date: string; inspector: string; status: string;
  confirmedAt: string | null; verifiedAt: string | null; comment: string; notes: string; user: string; machineId: number; serial: string; machine: string;
  client: string; location: string; mainArea: string; photos: number;
};

const toVisit = (v: RawVisit): VisitRow => ({
  id: v.id, category: v.category, visitType: v.visit_type, date: v.visit_date, inspector: v.inspector, status: v.status,
  confirmedAt: v.confirmed_at, verifiedAt: v.verified_at, comment: v.follow_up_comment, notes: v.notes, user: v.created_by_name,
  machineId: v.machine_id, serial: v.machines.serial, machine: v.machines.name, client: v.clients.name, location: v.locations.name,
  mainArea: v.locations.main_area, photos: v.visit_photos[0]?.count ?? 0,
});

/** Which visits a queue page lists. */
export type QueueKind = "created" | "confirm" | "control" | "pending" | "followup" | "comments";
export type VisitFilters = Partial<Record<"date" | "client" | "location" | "serial" | "inspector", string>>;

function visitQuery(kind: QueueKind, category: VisitCategory | null, f: VisitFilters) {
  let q = supabase.from("visits").select(VISIT_SELECT, { count: "exact" });
  if (category) q = q.eq("category", category);
  if (kind === "confirm") q = q.in("status", ["Scheduled", "In Progress"]);
  if (kind === "control") q = q.eq("status", "Completed").is("verified_at", null);
  if (kind === "pending") q = q.eq("status", "Pending");
  if (kind === "followup") q = q.neq("status", "Completed");
  if (kind === "comments") q = q.neq("follow_up_comment", "");
  if (f.date?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(f.date.trim())) q = q.eq("visit_date", f.date.trim());
  if (f.client?.trim()) q = q.ilike("clients.name", like(f.client));
  if (f.location?.trim()) q = q.ilike("locations.name", like(f.location));
  if (f.serial?.trim()) q = q.ilike("machines.serial", like(f.serial));
  if (f.inspector?.trim()) q = q.ilike("inspector", like(f.inspector));
  return q.order("id", { ascending: false });
}

export async function listVisits(kind: QueueKind, category: VisitCategory | null, page: number, filters: VisitFilters = {}) {
  const from = (page - 1) * PAGE_SIZE;
  const { data, error, count } = await visitQuery(kind, category, filters).range(from, from + PAGE_SIZE - 1);
  fail(error);
  return { rows: ((data ?? []) as unknown as RawVisit[]).map(toVisit), total: count ?? 0 };
}

export async function allVisits(kind: QueueKind, category: VisitCategory | null, filters: VisitFilters = {}): Promise<VisitRow[]> {
  const raw = await readAll<RawVisit>((from, to) => visitQuery(kind, category, filters).range(from, to));
  return raw.map(toVisit);
}

export async function visitsInRange(category: VisitCategory, fromDate: string, toDate: string): Promise<VisitRow[]> {
  const raw = await readAll<RawVisit>((from, to) =>
    supabase.from("visits").select(VISIT_SELECT).eq("category", category).gte("visit_date", fromDate).lte("visit_date", toDate)
      .order("visit_date").order("id").range(from, to),
  );
  return raw.map(toVisit);
}

/** Completed visits to one machine between two dates, oldest first: what the bank reviews in Visits Report. */
export async function machineVisits(machineId: number, category: VisitCategory, fromDate: string, toDate: string): Promise<VisitRow[]> {
  const raw = await readAll<RawVisit>((from, to) =>
    supabase.from("visits").select(VISIT_SELECT).eq("machine_id", machineId).eq("category", category).eq("status", "Completed")
      .gte("visit_date", fromDate).lte("visit_date", toDate).order("visit_date").order("id").range(from, to),
  );
  return raw.map(toVisit);
}

export async function getVisit(id: number): Promise<VisitRow | null> {
  const { data, error } = await supabase.from("visits").select(VISIT_SELECT).eq("id", id).maybeSingle();
  fail(error);
  return data ? toVisit(data as unknown as RawVisit) : null;
}

/** Creates one visit per picked machine in a single save and returns the new visit numbers. */
export async function createVisits(input: NewVisitInput): Promise<number[]> {
  const rows = newVisitRows(input);
  if (rows.length === 0) return [];
  const { data, error } = await supabase.from("visits").insert(rows).select("id");
  fail(error);
  return (data ?? []).map((r) => r.id).sort((x, y) => x - y);
}

export type VisitPatch = { status?: string; confirmed?: boolean; verified?: boolean; comment?: string; notes?: string };

export async function updateVisits(ids: number[], patch: VisitPatch) {
  const now = new Date().toISOString();
  const row = {
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.confirmed ? { status: "Completed", confirmed_at: now } : {}),
    ...(patch.verified ? { verified_at: now } : {}),
    ...(patch.comment !== undefined ? { follow_up_comment: patch.comment } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
  };
  const { error } = await supabase.from("visits").update(row).in("id", ids);
  fail(error);
}

/** Changes the details of a visit; its photos are changed from the visit's photo page. */
export async function editVisit(id: number, input: { date: string; inspector: string; visitType: string }) {
  const { error } = await supabase.from("visits").update({ visit_date: input.date, inspector: input.inspector.trim(), visit_type: input.visitType }).eq("id", id);
  fail(error);
}

/** Marks a completed visit as reviewed. Reviewers may do this without being able to change anything else. */
export async function verifyVisit(id: number) {
  const { error } = await supabase.rpc("verify_visit", { _visit_id: id });
  fail(error);
}

export async function deleteVisits(ids: number[]) {
  const { data, error } = await supabase.from("visits").delete().in("id", ids).select("id");
  fail(error);
  return data.length;
}

export async function inspectorNames(): Promise<string[]> {
  const { data, error } = await supabase.from("visits").select("inspector").neq("inspector", "").order("id", { ascending: false }).limit(300);
  fail(error);
  return [...new Set((data ?? []).map((r) => r.inspector))].sort();
}

// ---------------------------------------------------------------- dashboard
export async function dashboardCounts() {
  const head = { count: "exact" as const, head: true };
  const [created, confirmed, machines, locations] = await Promise.all([
    supabase.from("visits").select("id", head),
    supabase.from("visits").select("id", head).eq("status", "Completed"),
    supabase.from("machines").select("id", head),
    supabase.from("locations").select("id", head),
  ]);
  fail(created.error); fail(confirmed.error); fail(machines.error); fail(locations.error);
  return { created: created.count ?? 0, confirmed: confirmed.count ?? 0, machines: machines.count ?? 0, locations: locations.count ?? 0 };
}

export async function monthlyVisits(year: number): Promise<number[]> {
  const { data, error } = await supabase.rpc("visits_monthly", { _year: year });
  fail(error);
  const out = Array.from({ length: 12 }, () => 0);
  for (const r of data ?? []) if (r.month >= 1 && r.month <= 12) out[r.month - 1] = Number(r.visits);
  return out;
}

// ---------------------------------------------------------------- photos
const BUCKET = "visit-photos";
export type Photo = { id: string; path: string; url: string; kind: PhotoKind; slot: number | null; note: string };
type PhotoRecord = { id: string; storage_path: string; kind: string; slot: number | null; note: string };

export async function visitPhotos(visitId: number): Promise<Photo[]> {
  const { data, error } = await supabase.from("visit_photos").select("id, storage_path, kind, slot, note").eq("visit_id", visitId).order("kind", { ascending: false }).order("slot").order("created_at");
  fail(error);
  return signPhotos(data ?? []);
}

async function signPhotos(rows: PhotoRecord[]): Promise<Photo[]> {
  if (rows.length === 0) return [];
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 3600);
  fail(error);
  const urls = new Map((data ?? []).map((d) => [d.path ?? "", d.signedUrl]));
  return rows
    .map((r): Photo => ({ id: r.id, path: r.storage_path, url: urls.get(r.storage_path) ?? "", kind: r.kind === "before" || r.kind === "report" ? r.kind : "after", slot: r.slot, note: r.note }))
    .filter((p) => p.url);
}

export async function uploadVisitPhoto(visitId: number, file: File, userId: string, kind: PhotoKind, slot: number | null, note = "") {
  if (!file.type.startsWith("image/")) throw new Error("Only image files can be uploaded.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Each photo must be under 10 MB.");
  const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${visitId}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  fail(up.error);
  const { error } = await supabase.from("visit_photos").insert({ visit_id: visitId, storage_path: path, uploaded_by: userId, kind, slot, note: note.trim() });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error(error.code === "23505" ? "This photo position was already filled. Reload the page to see it." : error.message);
  }
}

/** Changes the note written on a saved photo. */
export async function savePhotoNote(photoId: string, note: string) {
  const { error } = await supabase.from("visit_photos").update({ note: note.trim() }).eq("id", photoId);
  fail(error);
}

export async function deleteVisitPhoto(photo: Photo) {
  const { error } = await supabase.from("visit_photos").delete().eq("id", photo.id);
  fail(error);
  await supabase.storage.from(BUCKET).remove([photo.path]);
}

// ---------------------------------------------------------------- users (Operations Manager only)
export type UserRow = {
  id: string; username: string; fullName: string; email: string; status: string; emailNotify: boolean;
  clientId: number | null; role: Role | null; locationIds: number[];
};

export async function listUsers(): Promise<UserRow[]> {
  const [profiles, roles, locs] = await Promise.all([
    supabase.from("profiles").select("id, username, full_name, email, status, email_notify, client_id").order("created_at"),
    supabase.from("user_roles").select("user_id, role"),
    supabase.from("user_locations").select("user_id, location_id"),
  ]);
  fail(profiles.error); fail(roles.error); fail(locs.error);
  return (profiles.data ?? []).map((p) => ({
    id: p.id, username: p.username, fullName: p.full_name, email: p.email, status: p.status, emailNotify: p.email_notify, clientId: p.client_id,
    role: primaryRole((roles.data ?? []).filter((r) => r.user_id === p.id).map((r) => r.role)),
    locationIds: (locs.data ?? []).filter((l) => l.user_id === p.id).map((l) => l.location_id),
  }));
}

export async function updateUserProfile(id: string, patch: { status?: string; emailNotify?: boolean; clientId?: number | null }) {
  const row = {
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.emailNotify !== undefined ? { email_notify: patch.emailNotify } : {}),
    ...(patch.clientId !== undefined ? { client_id: patch.clientId } : {}),
  };
  const { error } = await supabase.from("profiles").update(row).eq("id", id);
  fail(error);
}

export async function setUserRole(id: string, role: Role) {
  const del = await supabase.from("user_roles").delete().eq("user_id", id).neq("role", role);
  fail(del.error);
  const { error } = await supabase.from("user_roles").upsert({ user_id: id, role }, { onConflict: "user_id,role" });
  fail(error);
}

export async function setUserLocations(id: string, locationIds: number[]) {
  const del = await supabase.from("user_locations").delete().eq("user_id", id);
  fail(del.error);
  if (locationIds.length === 0) return;
  const { error } = await supabase.from("user_locations").insert(locationIds.map((location_id) => ({ user_id: id, location_id })));
  fail(error);
}

// ---------------------------------------------------------------- zero-visit reasons (manager-only writes under RLS)
export async function machineAbsenceReasons(): Promise<MachineAbsenceReason[]> {
  const rows = await readAll<{ machine_id: number; reason: string; note: string; effective_date: string; cleared_on: string | null; updated_by_name: string; updated_at: string }>((from, to) =>
    supabase.from("machine_absence_reasons").select("machine_id, reason, note, effective_date, cleared_on, updated_by_name, updated_at").order("machine_id").range(from, to));
  return rows.map((r) => ({ machineId: r.machine_id, reason: r.reason as AbsenceReason, note: r.note, effectiveDate: r.effective_date, clearedOn: r.cleared_on, updatedByName: r.updated_by_name, updatedAt: r.updated_at }));
}
export async function saveMachineAbsenceReason(input: { machineId: number; reason: AbsenceReason; note: string; effectiveDate: string }) {
  const { data, error } = await supabase.from("machine_absence_reasons").upsert({ machine_id: input.machineId, reason: input.reason, note: input.note.trim(), effective_date: input.effectiveDate }).select("machine_id").single();
  fail(error);
  return data;
}
export async function removeMachineAbsenceReason(machineId: number) {
  const { data, error } = await supabase.from("machine_absence_reasons").delete().eq("machine_id", machineId).select("machine_id").single();
  fail(error);
  return data;
}

// Explicit paired access; database RPC validates the caller and saves the entire set atomically.
export async function listUserBankLocations(): Promise<UserBankLocation[]> {
  const rows = await readAll<{ user_id: string; client_id: number; location_id: number }>((from, to) =>
    supabase.from("user_bank_locations").select("user_id, client_id, location_id").order("user_id").order("client_id").order("location_id").range(from, to));
  return rows.map((r) => ({ userId: r.user_id, clientId: r.client_id, locationId: r.location_id }));
}
export async function saveUserBankLocations(userId: string, assignments: BankLocation[]) {
  const { error } = await supabase.rpc("set_user_bank_locations", { _user_id: userId, _assignments: assignments.map((a) => ({ client_id: a.clientId, location_id: a.locationId })) });
  fail(error);
}
