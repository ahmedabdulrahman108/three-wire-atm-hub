import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { allMachines, listLocations, visitsInRange } from "@/lib/db";
import type { Cell, Sheet } from "@/lib/export";
import { categoryLabel, type VisitCategory } from "@/lib/nav";
import { compliance, filterMachines, summarizeByDay, summarizeByMachine, type ReportMachine, type ReportVisit } from "@/lib/reports";
import { errorText, ExportButtons, useToast } from "./ui";

export type ReportKind = "visits" | "monthly" | "daily";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Filters = { from: string; to: string; mainArea: string; area: string; title: string; serial: string; zeroOnly: boolean };

async function buildReport(kind: ReportKind, category: VisitCategory, title: string, f: Filters): Promise<Sheet> {
  const visits = await visitsInRange(category, f.from, f.to);
  const subtitle = `${categoryLabel(category)} visits • ${f.from} to ${f.to}`;

  if (kind === "visits") {
    const serial = f.serial.trim().toLowerCase();
    const list = serial ? visits.filter((v) => v.serial.toLowerCase().includes(serial)) : visits;
    return {
      title, subtitle,
      headers: ["Visit ID", "Visit Date", "Machine Serial", "Machine Name", "Client", "Location", "Inspector", "Status", "Photos"],
      rows: list.map((v) => [v.visitId, v.date, v.serial, v.machine, v.client, v.location, v.inspector, v.status, v.photos]),
    };
  }

  const machines: ReportMachine[] = filterMachines(
    (await allMachines()).map((m) => ({ id: m.id, serial: m.serial, name: m.name, client: m.client, location: m.location, mainArea: m.mainArea })),
    { mainArea: f.mainArea, area: f.area, title: f.title },
  );
  const ids = new Set(machines.map((m) => m.id));
  const scoped: ReportVisit[] = visits.filter((v) => ids.has(v.machineId)).map((v) => ({ id: v.id, visitDate: v.date, status: v.status, machineId: v.machineId }));

  if (kind === "monthly" || f.zeroOnly) {
    const rows = summarizeByMachine(machines, scoped, f.zeroOnly);
    return {
      title, subtitle: f.zeroOnly ? `${subtitle} • machines with zero visits` : subtitle,
      headers: ["Machine Serial", "ATM Title", "Client", "Location", "Main Area", "Visits", "Completed", "Pending", "Compliance", "Last Visit"],
      rows: rows.map((r) => [r.serial, r.name, r.client, r.location, r.mainArea, r.total, r.completed, r.pending, compliance(r.completed, r.total), r.lastVisit || "—"]),
    };
  }

  return {
    title, subtitle,
    headers: ["Date", "Visits", "Completed", "In Progress", "Scheduled", "Pending", "Compliance"],
    rows: summarizeByDay(scoped).map((d) => [d.date, d.total, d.completed, d.inProgress, d.scheduled, d.pending, compliance(d.completed, d.total)]),
  };
}

export function ReportView({ title, kind, category }: { title: string; kind: ReportKind; category: VisitCategory }) {
  const toast = useToast();
  const wide = kind !== "visits";
  const initial = (): Filters => {
    const now = new Date();
    return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now), mainArea: "", area: "", title: "", serial: "", zeroOnly: false };
  };
  const [f, setF] = useState<Filters>(initial);
  const [result, setResult] = useState<Sheet | null>(null);
  const [busy, setBusy] = useState(false);
  const locations = useQuery({ queryKey: ["locations"], queryFn: listLocations, enabled: wide });

  useEffect(() => setResult(null), [kind, category]);

  const mainAreas = [...new Set((locations.data ?? []).map((l) => l.mainArea).filter(Boolean))];
  const areas = (locations.data ?? []).filter((l) => !f.mainArea || l.mainArea === f.mainArea);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.from > f.to) return toast("From Date must be before To Date");
    setBusy(true);
    try {
      setResult(await buildReport(kind, category, title, f));
      toast("Report generated");
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const cell = (value: Cell, i: number) => {
    const header = result?.headers[i] ?? "";
    if (header === "Compliance" || header === "Status") return <span className={`badge ${value === "Completed" || (typeof value === "string" && value.endsWith("%") && parseFloat(value) >= 90) ? "badge-success" : "badge-neutral"}`}>{value}</span>;
    if (header.includes("Serial") || header === "Visit ID") return <span className="mono-code">{value}</span>;
    return value;
  };

  return (
    <div className="stack-layout">
      <section className="surface-card no-print">
        <div className="card-head">
          <div>
            <h2 className="card-title">{title}</h2>
            <p className="card-subtitle">Select date range and area filters to generate report output</p>
          </div>
        </div>
        <form onSubmit={submit}>
          <div className={`form-grid ${wide ? "cols-4" : ""}`}>
            <div className="field">
              <label className="field-label" htmlFor="rFrom">From Date</label>
              <input id="rFrom" className="control" type="date" required value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="rTo">To Date</label>
              <input id="rTo" className="control" type="date" required value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
            </div>
            {wide ? (
              <>
                <div className="field">
                  <label className="field-label" htmlFor="rMain">Main Area</label>
                  <select id="rMain" className="control" value={f.mainArea} onChange={(e) => setF({ ...f, mainArea: e.target.value, area: "" })}>
                    <option value="">All Main Areas</option>
                    {mainAreas.map((a) => <option key={a}>{a}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="rArea">Area</label>
                  <select id="rArea" className="control" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })}>
                    <option value="">All Areas</option>
                    {areas.map((a) => <option key={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div className="field span-2">
                  <label className="field-label" htmlFor="rTitle">ATM Title</label>
                  <input id="rTitle" className="control" type="text" dir="auto" placeholder="Search ATM title or leave blank for all..." value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
                </div>
              </>
            ) : (
              <div className="field">
                <label className="field-label" htmlFor="rSerial">Machine Serial</label>
                <input id="rSerial" className="control" type="text" placeholder="e.g. 03190497 (optional)" value={f.serial} onChange={(e) => setF({ ...f, serial: e.target.value })} />
              </div>
            )}
          </div>
          <div className="form-footer">
            {wide ? (
              <label className="switch-wrap">
                <input className="switch-input" type="checkbox" checked={f.zeroOnly} onChange={(e) => setF({ ...f, zeroOnly: e.target.checked })} />
                <span>Show Only Zero Visits</span>
              </label>
            ) : <span className="table-meta">Leave serial blank to include all terminals</span>}
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
            </div>
          </div>
        </form>
      </section>

      <section className="surface-card">
        {result ? (
          <>
            <div className="doc-viewer-toolbar">
              <div className="btn-row">
                <button type="button" className="export-btn" onClick={() => window.print()}>Print</button>
                <ExportButtons className="btn-row" getSheet={async () => result} />
              </div>
              <span className="table-meta">{result.rows.length.toLocaleString("en-US")} rows • Generated {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
            </div>
            <div className="doc-sheet">
              <div className="card-head" style={{ marginBottom: 14 }}>
                <div>
                  <h3 className="card-title">{result.title}</h3>
                  <p className="card-subtitle">Three Wire ATM • {result.subtitle}</p>
                </div>
                <span className="badge badge-success">Live Data</span>
              </div>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr>{result.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {result.rows.length === 0 ? (
                      <tr><td colSpan={result.headers.length}><div className="empty-state"><h4>No data to display</h4><p>Nothing matches these filters in the selected dates.</p></div></td></tr>
                    ) : result.rows.map((row, r) => (
                      <tr key={r}>{row.map((value, i) => <td key={i} dir="auto" className={typeof value === "number" ? "tabular-nums" : undefined}>{cell(value, i)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <div className="empty-state-icon">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
            </div>
            <h4>Ready to generate report</h4>
            <p>Choose your filters above and click <strong>Search</strong> to preview {title}.</p>
          </div>
        )}
      </section>
    </div>
  );
}
