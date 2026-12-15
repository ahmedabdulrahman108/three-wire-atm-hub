// A visit carries 8 review photos (4 before the work, 4 after it). Its report is separate:
// 3 to 6 notes, each with a photo of its own.
export type PhotoKind = "before" | "after" | "report";
/** The two groups of review photos. */
export const PHOTO_KINDS: readonly PhotoKind[] = ["before", "after"];
/** The positions inside each group of review photos. */
export const PHOTO_SLOTS: readonly number[] = [1, 2, 3, 4];
export const PHOTOS_PER_VISIT = PHOTO_KINDS.length * PHOTO_SLOTS.length;
export const KIND_LABEL: Record<PhotoKind, string> = { before: "Before", after: "After", report: "Report" };
/** Longest note that can be written on one report photo. */
export const PHOTO_NOTE_MAX = 500;
/** The report takes between this many notes… */
export const REPORT_NOTES_MIN = 3;
/** …and this many, each with its photo. */
export const REPORT_NOTES_MAX = 6;

type Placed = { kind: PhotoKind; slot: number | null; note: string };

/** How many of the 8 review positions are filled. */
export function filledSlots(photos: readonly Placed[]): number {
  const seen = new Set<string>();
  for (const p of photos) if (PHOTO_KINDS.includes(p.kind) && p.slot !== null && PHOTO_SLOTS.includes(p.slot)) seen.add(`${p.kind}-${p.slot}`);
  return seen.size;
}

/** A visit is complete once its 4 before and 4 after photos are saved; report notes are not needed for that. */
export function photosComplete(photos: readonly Placed[]): boolean {
  return filledSlots(photos) === PHOTOS_PER_VISIT;
}

/** How many report notes are saved with their photo. */
export function reportNotes(photos: readonly Placed[]): number {
  return photos.filter((p) => p.kind === "report" && p.note.trim() !== "").length;
}

/** The report can be downloaded when it has 3 to 6 notes. */
export function reportReady(photos: readonly Placed[]): boolean {
  const n = reportNotes(photos);
  return n >= REPORT_NOTES_MIN && n <= REPORT_NOTES_MAX;
}
