import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Account } from "@/lib/db";
import { buildExport, downloadBlob, slug, type ExportFormat, type Sheet } from "@/lib/export";

// ------------------------------------------------------------ account
const AccountContext = createContext<Account | null>(null);
export const AccountProvider = AccountContext.Provider;
export function useAccount(): Account {
  const a = useContext(AccountContext);
  if (!a) throw new Error("useAccount must be used inside the signed-in area");
  return a;
}

// ------------------------------------------------------------ toasts (original .toast styles)
type Toast = { id: number; message: string };
const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((message: string) => {
    const id = next.current++;
    setItems((list) => [...list, { id, message }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="toast">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

// ------------------------------------------------------------ small helpers
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function statusBadge(status: string): string {
  if (status === "Completed" || status === "Active") return "badge-success";
  if (status === "In Progress") return "badge-info";
  if (status === "Pending") return "badge-warning";
  if (status === "Inactive") return "badge-danger";
  return "badge-neutral";
}

export function Modal({ title, subtitle, wide, onClose, children }: { title: string; subtitle?: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="tw-modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`tw-modal ${wide ? "is-wide" : ""}`}>
        <div className="tw-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="row-action-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Pagination({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  return (
    <div className="pagination">
      <button type="button" className="page-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>«</button>
      {shown.map((p, i) => (
        <span key={p} style={{ display: "contents" }}>
          {i > 0 && p - (shown[i - 1] ?? p) > 1 ? <span className="page-btn" aria-hidden="true">…</span> : null}
          <button type="button" className={`page-btn ${p === page ? "is-active" : ""}`} aria-current={p === page ? "page" : undefined} onClick={() => onPage(p)}>{p}</button>
        </span>
      ))}
      <button type="button" className="page-btn" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>»</button>
    </div>
  );
}

const EXT: Record<ExportFormat, string> = { PDF: "pdf", XLSX: "xlsx", CSV: "csv" };
const FORMATS: ExportFormat[] = ["PDF", "XLSX", "CSV"];

/** Builds the file first; if that took long enough for the browser to refuse an automatic download, the button turns into "Download". */
export function ExportButtons({ getSheet, className = "export-pills" }: { getSheet: () => Promise<Sheet>; className?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [ready, setReady] = useState<{ format: ExportFormat; blob: Blob; name: string } | null>(null);

  const run = async (format: ExportFormat) => {
    if (ready?.format === format) {
      downloadBlob(ready.blob, ready.name);
      setReady(null);
      return;
    }
    setBusy(format);
    const started = Date.now();
    try {
      const sheet = await getSheet();
      const blob = await buildExport(format, sheet);
      const name = `${slug(sheet.title) || "threewire"}.${EXT[format]}`;
      if (Date.now() - started < 900) {
        downloadBlob(blob, name);
        toast(`Downloaded ${name}`);
      } else {
        setReady({ format, blob, name });
        toast(`${format} file is ready — press Download ${format}`);
      }
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={className}>
      {FORMATS.map((fmt) => (
        <button key={fmt} type="button" className="export-btn" disabled={busy !== null} onClick={() => void run(fmt)}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{busy === fmt ? `Preparing ${fmt}…` : ready?.format === fmt ? `Download ${fmt}` : `Export to ${fmt}`}</span>
        </button>
      ))}
    </div>
  );
}

export function EmptyRow({ colSpan, title, text }: { colSpan: number; title: string; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <div className="empty-state">
          <div className="empty-state-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12" /></svg>
          </div>
          <h4>{title}</h4>
          <p>{text}</p>
        </div>
      </td>
    </tr>
  );
}

export function LoadingRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan}><div className="row-loading">Loading…</div></td>
    </tr>
  );
}
