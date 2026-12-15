// The PDF report of one visit: the machine and visit details, then each note with its photo.
import logo from "@/assets/threewire-logo.png.asset.json";
import type { Photo, VisitRow } from "@/lib/db";
import type { PhotoKind } from "@/lib/photos";

/** Largest size that fits a w×h picture inside a box without stretching it. */
export function fitInside(w: number, h: number, boxW: number, boxH: number): { w: number; h: number } {
  if (w <= 0 || h <= 0) return { w: 0, h: 0 };
  const scale = Math.min(boxW / w, boxH / h);
  return { w: w * scale, h: h * scale };
}

type Noted = { kind: PhotoKind; slot: number | null; note: string };

/** The report prints one photo per note: the report photos that carry a note, in the order they were added. Review photos stay out. */
export function notedPhotos<T extends Noted>(photos: readonly T[]): T[] {
  return photos
    .filter((p) => p.kind === "report" && p.note.trim() !== "")
    .sort((x, y) => (x.slot ?? Number.MAX_SAFE_INTEGER) - (y.slot ?? Number.MAX_SAFE_INTEGER));
}

export const reportFileName = (v: { visitId: string; serial: string }) =>
  `visit-report-${`${v.visitId}-${v.serial}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.pdf`;

const stamp = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—");

function el(tag: string, css: string, text?: string) {
  const node = document.createElement(tag);
  node.style.cssText = css;
  if (text !== undefined) node.textContent = text;
  return node;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}

/** Downloads a photo and shrinks it so the report stays a reasonable size. */
async function photoData(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const objectUrl = URL.createObjectURL(await res.blob());
    try {
      const img = await loadImage(objectUrl);
      const size = fitInside(img.naturalWidth, img.naturalHeight, Math.min(img.naturalWidth, 1400), Math.min(img.naturalHeight, 1400));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(size.w);
      canvas.height = Math.round(size.h);
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { data: canvas.toDataURL("image/jpeg", 0.85), w: canvas.width, h: canvas.height };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

/** The top of the report as a DOM block, turned into an image so Arabic names and notes render correctly. */
async function detailsBlock(v: VisitRow): Promise<HTMLElement> {
  const block = el("div", 'width:900px;padding:8px 4px 4px;background:#fff;color:#0f172a;font-family:"Plus Jakarta Sans",Arial,sans-serif;font-size:15px;');

  const head = el("div", "display:flex;justify-content:space-between;align-items:center;padding-bottom:14px;border-bottom:3px solid #0b192e;margin-bottom:18px;");
  const brand = el("div", "display:flex;align-items:center;gap:12px;");
  try {
    const img = await loadImage(logo.url);
    img.style.cssText = "height:46px;width:auto;";
    brand.appendChild(img);
  } catch {
    // The report is still complete without the logo.
  }
  const names = el("div", "");
  names.append(el("div", "font-size:22px;font-weight:700;", "Visit Report"), el("div", "font-size:13px;color:#64748b;margin-top:2px;", "Three Wire ATM"));
  brand.appendChild(names);
  const idBox = el("div", "text-align:right;");
  idBox.append(el("div", "font-size:20px;font-weight:700;", v.visitId), el("div", "font-size:13px;color:#64748b;margin-top:2px;", `Generated ${stamp(new Date().toISOString())}`));
  head.append(brand, idBox);
  block.appendChild(head);

  const rows: [string, string][] = [
    ["Client", v.client], ["Visit Date", v.date],
    ["Machine Serial", v.serial], ["Machine Name", v.machine],
    ["Governorate", v.location], ["Verification Code", v.code],
    ["Reviewed", stamp(v.verifiedAt)],
  ];
  const grid = el("div", "display:grid;grid-template-columns:1fr 1fr;gap:0 24px;margin-bottom:18px;");
  for (const [label, value] of rows) {
    const cell = el("div", "display:flex;gap:10px;padding:8px 0;border-bottom:1px solid #e2e8f0;");
    const val = el("div", "font-weight:600;flex:1;", value);
    val.dir = "auto";
    cell.append(el("div", "width:140px;color:#64748b;font-size:13px;", label), val);
    grid.appendChild(cell);
  }
  block.appendChild(grid);

  // Notes written on the visit itself, before notes moved onto the photos.
  const notes = v.notes.trim();
  if (notes) {
    block.appendChild(el("div", "font-size:16px;font-weight:700;margin-bottom:8px;", "General Notes"));
    const box = el("div", "padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;white-space:pre-wrap;line-height:1.6;", notes);
    box.dir = "auto";
    block.appendChild(box);
  }
  return block;
}

/** One note with its photo, as a DOM card. */
async function noteCard(index: number, note: string, url: string): Promise<HTMLElement> {
  const card = el("div", 'width:440px;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;font-family:"Plus Jakarta Sans",Arial,sans-serif;font-size:15px;');
  const frame = el("div", "height:300px;background:#f8fafc;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:13px;");
  const photo = await photoData(url);
  if (photo) {
    const img = await loadImage(photo.data);
    img.style.cssText = "max-width:100%;max-height:100%;display:block;";
    frame.appendChild(img);
  } else {
    frame.textContent = "Photo could not be loaded";
  }
  const body = el("div", "padding:10px 12px 12px;");
  const text = el("div", "white-space:pre-wrap;line-height:1.6;overflow-wrap:anywhere;", note);
  text.dir = "auto";
  body.append(el("div", "font-size:12px;font-weight:700;color:#64748b;margin-bottom:4px;", `Note ${index}`), text);
  card.append(frame, body);
  return card;
}

export async function buildVisitReport(v: VisitRow, photos: readonly Photo[]): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const margin = 12;
  const width = 210 - margin * 2;
  const bottom = 297 - margin;

  const host = el("div", "position:fixed;left:-20000px;top:0;width:908px;background:#fff;");
  document.body.appendChild(host);
  let y = margin;
  try {
    const block = await detailsBlock(v);
    host.appendChild(block);
    const canvas = await html2canvas(block, { scale: 2, backgroundColor: "#ffffff" });
    const size = fitInside(canvas.width, canvas.height, width, bottom - margin);
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, size.w, size.h);
    y += size.h + 8;
  } finally {
    host.remove();
  }

  const gap = 6;
  const cellW = (width - gap) / 2;
  const noted = notedPhotos(photos);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`Notes & Photos (${noted.length})`, margin, y + 5);
  y += 9;
  if (noted.length === 0) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(100, 116, 139);
    pdf.text("No notes were written for this visit.", margin, y + 4);
  }

  const cardHost = el("div", "position:fixed;left:-20000px;top:0;width:440px;background:#fff;");
  document.body.appendChild(cardHost);
  try {
    for (let i = 0; i < noted.length; i += 2) {
      const row: { data: string; h: number }[] = [];
      for (const [offset, p] of noted.slice(i, i + 2).entries()) {
        const card = await noteCard(i + offset + 1, p.note.trim(), p.url);
        cardHost.replaceChildren(card);
        const canvas = await html2canvas(card, { scale: 2, backgroundColor: "#ffffff" });
        const size = fitInside(canvas.width, canvas.height, cellW, bottom - margin);
        row.push({ data: canvas.toDataURL("image/jpeg", 0.9), h: size.h });
      }
      const rowH = Math.max(...row.map((c) => c.h));
      if (y + rowH > bottom) {
        pdf.addPage();
        y = margin;
      }
      row.forEach((c, col) => {
        const scale = c.h > 0 ? Math.min(1, (bottom - margin) / c.h) : 1;
        pdf.addImage(c.data, "JPEG", margin + col * (cellW + gap), y, cellW * scale, c.h * scale);
      });
      y += rowH + gap;
    }
  } finally {
    cardHost.remove();
  }
  return pdf.output("blob");
}
