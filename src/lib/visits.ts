// Rules for creating visits. One visit is created for every machine picked in the Create Visit form.
import type { VisitCategory } from "@/lib/nav";

export type VisitMachine = { id: number; clientId: number; locationId: number };

export type NewVisitInput = {
  category: VisitCategory; visitType: string; date: string; machines: VisitMachine[]; inspector: string; userId: string; userName: string;
};

/** The rows to save: one per machine, each carrying that machine's own client and governorate. */
export function newVisitRows(input: NewVisitInput) {
  const seen = new Set<number>();
  return input.machines
    .filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)))
    .map((m) => ({
      category: input.category, visit_type: input.visitType, visit_date: input.date, machine_id: m.id,
      client_id: m.clientId, location_id: m.locationId, inspector: input.inspector,
      created_by: input.userId, created_by_name: input.userName,
    }));
}

/** Governorates an account may create visits in: its assigned ones, or all when none are assigned. */
export function allowedLocations<T extends { id: number }>(all: T[], assignedIds: number[], seesAll: boolean): T[] {
  if (seesAll || assignedIds.length === 0) return all;
  return all.filter((l) => assignedIds.includes(l.id));
}

/** Machine numbers pasted from a list (one per line, or separated by commas or spaces): which machines they match, and which numbers were not found. */
export function matchPastedSerials<T extends { id: number; serial: string }>(text: string, machines: T[]): { ids: number[]; missing: string[] } {
  const bySerial = new Map(machines.map((m) => [m.serial.trim().toLowerCase(), m.id]));
  const ids: number[] = [];
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[\s,;،]+/)) {
    const key = raw.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const id = bySerial.get(key);
    if (id === undefined) missing.push(raw.trim());
    else ids.push(id);
  }
  return { ids, missing };
}
