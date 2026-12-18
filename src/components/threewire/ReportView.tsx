import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { allMachines, machineAbsenceReasons, listClients, listLocations, searchMachines, visitsInRange, type MachineRow } from "@/lib/db";
import type { Cell, Sheet } from "@/lib/export";
import { categoryLabel, type VisitCategory } from "@/lib/nav";
import {
  areaProgress, compliance, filterMachines, machineProgress, monthsCovered, summarizeByDay, summarizeByMachine, totalProgress, VISITS_PER_MONTH,
  type AreaProgress, type ProgressTotal, type ReportMachine, type ReportVisit,
} from "@/lib/reports";
import { can } from "@/lib/permissions";
import { absenceReasonText, visibleAbsenceReason, type MachineAbsenceReason } from "@/lib/absence-reasons";
import { AbsenceReasonCell } from "./AbsenceReasonCell";
import { MachineReview } from "./MachineReviewView";
import { errorText, ExportButtons, useAccount, useDebounced, useToast } from "./ui";

export type ReportKind = "visits" | "monthly" | "daily";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Filters = { from: string; to: string; client: string; mainArea: string; area: string; title: string; serial: string; zeroOnly: boolean };

type Progress = { total: ProgressTotal; areas: AreaProgress[]; months: number };
type Report = { sheet: Sheet; progress?: Progress; filters?: Filters; zeroMachines?: { id: number; serial: string; reason: MachineAbsenceReason | null }[] };

async function buildReport(kind: ReportKind, category: VisitCategory, title: string, f: Filters): Promise<Report> {
  const visits = await visitsInRange(category, f.from, f.to);
  const subtitle = `${categoryLabel(category)} visits • ${f.from} to ${f.to}`;

  if (kind === "visits") {
    const serial = f.serial.trim().toLowerCase();
    const list = serial ? visits.filter((v) => v.serial.toLowerCase().includes(serial)) : visits;
    return { sheet: {
      title, subtitle,
      headers: ["Visit Date", "Machine Serial", "Machine Name", "Client", "Location", "Inspector", "Status", "Photos"],
      rows: list.map((v) => [v.date, v.serial, v.machine, v.client, v.location, v.inspector, v.status, v.photos]),
    } };
  }

  const machines: ReportMachine[] = filterMachines(
    (await allMachines()).map((m) => ({ id: m.id, serial: m.serial, name: m.name, client: m.client, location: m.location, mainArea: m.mainArea })),
    { client: f.client, mainArea: f.mainArea, area: f.area, title: f.title },
  );
  const ids = new Set(machines.map((m) => m.id));
  const scoped: ReportVisit[] = visits.filter((v) => ids.has(v.machineId)).map((v) => ({ id: v.id, visitDate: v.date, status: v.status, machineId: v.machineId }));

  if (kind === "monthly") {
    const months = monthsCovered(f.from, f.to);
    const all = machineProgress(machines, scoped, VISITS_PER_MONTH * months);
    const rows = f.zeroOnly ? all.filter((r) => r.done === 0) : all;
    const reasons = f.zeroOnly ? await machineAbsenceReasons() : [];
    const reasonFor = (id: number) => visibleAbsenceReason(reasons.find((r) => r.machineId === id), f.to);
    return {
      sheet: {
        title, subtitle: [subtitle, f.client, f.zeroOnly ? "machines with zero visits" : ""].filter(Boolean).join(" • "),
        headers: ["Machine Serial", "ATM Title", "Area", "Visits Done", "Target", "Remaining", "Achievement", "Last Visit", ...(f.zeroOnly ? ["Reason for no visits"] : [])],
        rows: rows.map((r) => [r.serial, r.name, r.location, r.done, r.target, r.remaining, `${r.percent}%`, r.lastVisit || "—", ...(f.zeroOnly ? [absenceReasonText(reasonFor(r.id))] : [])]),
      },
      progress: { total: totalProgress(all), areas: areaProgress(all), months },
      filters: { ...f },
      ...(f.zeroOnly ? { zeroMachines: rows.map((r) => ({ id: r.id, serial: r.serial, reason: reasonFor(r.id) })) } : {}),
    };
  }

  if (f.zeroOnly) {
    const rows = summarizeByMachine(machines, scoped, true);
    return { sheet: {
      title, subtitle: f.zeroOnly ? `${subtitle} • machines with zero visits` : subtitle,
      headers: ["Machine Serial", "ATM Title", "Client", "Location", "Main Area", "Visits", "Completed", "Pending", "Compliance", "Last Visit"],
      rows: rows.map((r) => [r.serial, r.name, r.client, r.location, r.mainArea, r.total, r.completed, r.pending, compliance(r.completed, r.total), r.lastVisit || "—"]),
    } };
  }

  return { sheet: {
    title, subtitle,
    headers: ["Date", "Visits", "Completed", "In Progress", "Scheduled", "Pending", "Compliance"],
    rows: summarizeByDay(scoped).map((d) => [d.date, d.total, d.completed, d.inProgress, d.scheduled, d.pending, compliance(d.completed, d.total)]),
  } };
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <span className="progress-cell">
      <span className={`progress-track ${percent >= 100 ? "is-done" : percent === 0 ? "is-zero" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <span className="progress-fill" style={{ width: `${percent}%` }} />
      </span>
      <strong className="tabular-nums">{percent}%</strong>
    </span>
  );
}

export function ReportView({ title, kind, category }: { title: string; kind: ReportKind; category: VisitCategory }) {
  const toast = useToast();
  const account = useAccount();
  /** Accounts without report access (the bank) only review one machine at a time. */
  const fullReports = can(account.role, "view_reports");
  const wide = kind !== "visits";
  const initial = (): Filters => {
    const now = new Date();
    return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now), client: "", mainArea: "", area: "", title: "", serial: "", zeroOnly: false };
  };
  const [f, setF] = useState<Filters>(initial);
  const [report, setReport] = useState<Report | null>(null);
  const result = report?.sheet ?? null;
  const progress = report?.progress;
  const [busy, setBusy] = useState(false);
  const [machine, setMachine] = useState<MachineRow | null>(null);
  const [review, setReview] = useState<{ machine: MachineRow; from: string; to: string } | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const term = useDebounced(f.serial.trim());
  const picked = machine !== null && f.serial.trim() === machine.serial ? machine : null;
  const matches = useQuery({ queryKey: ["machine-search", term, 8], queryFn: () => searchMachines(term, 8), enabled: !wide && pickerOpen && term.length > 0 && !picked });
  const locations = useQuery({ queryKey: ["locations"], queryFn: listLocations, enabled: wide });
  const clients = useQuery({ queryKey: ["clients"], queryFn: listClients, enabled: wide });

  useEffect(() => {
    setReport(null);
    setReview(null);
  }, [kind, category]);

  const openReview = (m: MachineRow) => {
    if (f.from > f.to) return toast("From Date must be before To Date");
    setReport(null);
    setReview({ machine: m, from: f.from, to: f.to });
  };
  const pick = (m: MachineRow) => {
    setMachine(m);
    setF({ ...f, serial: m.serial });
    setPickerOpen(false);
    openReview(m);
  };

  const mainAreas = [...new Set((locations.data ?? []).map((l) => l.mainArea).filter(Boolean))];
  const areas = (locations.data ?? []).filter((l) => !f.mainArea || l.mainArea === f.mainArea);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.from > f.to) return toast("From Date must be before To Date");
    if (!wide && picked) return openReview(picked);
    if (!fullReports && !(kind === "monthly" && account.role === "bank")) return toast("Type a machine name or serial and choose the machine from the list");
    setReview(null);
    setBusy(true);
    try {
      setReport(await buildReport(kind, category, title, f));
      toast("Report generated");
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const cell = (value: Cell, i: number, rowIndex: number) => {
    const header = result?.headers[i] ?? "";
    const zeroMachine = report?.zeroMachines?.[rowIndex];
    if (header === "Reason for no visits" && zeroMachine && report?.filters) return <AbsenceReasonCell machineId={zeroMachine.id} serial={zeroMachine.serial} reason={zeroMachine.reason} defaultDate={report.filters.from} onSaved={async () => { if (report.filters) setReport(await buildReport(kind, category, title, report.filters)); }} />;
    if (header === "Achievement") return <ProgressBar percent={parseFloat(String(value))} />;
    if (header === "Compliance" || header === "Status") return <span className={`badge ${value === "Completed" || (typeof value === "string" && value.endsWith("%") && parseFloat(value) >= 90) ? "badge-success" : "badge-neutral"}`}>{value}</span>;
    if (header.includes("Serial")) return <span className="mono-code">{value}</span>;
    return value;
  };

  return (
    <div className="stack-layout">
      <section className="surface-card no-print">
        <div className="card-head">
          <div>
            <h2 className="card-title">{title}</h2>
            <p className="card-subtitle">{wide ? "Select date range and area filters to generate report output" : "Choose the dates, then type a machine name or serial to review its visits and photos"}</p>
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
                  <label className="field-label" htmlFor="rClient">Client</label>
                  <select id="rClient" className="control" value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}>
                    <option value="">All Clients</option>
                    {(clients.data ?? []).map((c) => <option key={c.id}>{c.name}</option>)}
                  </select>
                </div>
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
              <div className="field machine-picker">
                <label className="field-label" htmlFor="rSerial">Machine</label>
                <input
                  id="rSerial" className="control" type="search" dir="auto" autoComplete="off" placeholder="Type a machine name or serial…"
                  value={f.serial}
                  onChange={(e) => { setF({ ...f, serial: e.target.value }); setPickerOpen(true); }}
                  onFocus={() => setPickerOpen(true)}
                  onBlur={() => setPickerOpen(false)}
                />
                {pickerOpen && term && !picked ? (
                  <div className="machine-picker-list">
                    {matches.isPending ? <p className="machine-picker-empty">Searching…</p> : (matches.data ?? []).length === 0 ? (
                      <p className="machine-picker-empty">No machine matches “{term}”.</p>
                    ) : (matches.data ?? []).map((m) => (
                      <button key={m.id} type="button" className="machine-picker-option" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(m)}>
                        <strong dir="auto">{m.name}</strong>
                        <span>{m.serial} • {m.client} • {m.location}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
          <div className="form-footer">
            {wide ? (
              <label className="switch-wrap">
                <input className="switch-input" type="checkbox" checked={f.zeroOnly} onChange={(e) => setF({ ...f, zeroOnly: e.target.checked })} />
                <span>Show Only Zero Visits</span>
              </label>
            ) : <span className="table-meta">{fullReports ? "Choose a machine to review its visits, or leave it blank to list every visit" : "Choose a machine to review its visits"}</span>}
            <div className="btn-row">
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Searching…" : "Search"}</button>
            </div>
          </div>
        </form>
      </section>

      {review ? (
        <MachineReview key={`${review.machine.id}-${review.from}-${review.to}-${category}`} machine={review.machine} category={category} from={review.from} to={review.to} />
      ) : (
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
              {progress ? (
                <>
                  <div className="kpi-grid progress-kpis">
                    <article className="kpi-card accent-blue">
                      <div className="kpi-value tabular-nums" data-testid="progress-machines">{progress.total.machines.toLocaleString("en-US")}</div>
                      <div className="kpi-label">Machines</div>
                      <div className="kpi-sub">{VISITS_PER_MONTH * progress.months} visits each{progress.months > 1 ? ` (${progress.months} months)` : " this month"}</div>
                    </article>
                    <article className="kpi-card accent-cyan">
                      <div className="kpi-value tabular-nums" data-testid="progress-percent">{progress.total.percent}%</div>
                      <div className="kpi-label">Achievement</div>
                      <div className="kpi-sub progress-kpi-bar"><ProgressBar percent={progress.total.percent} /></div>
                    </article>
                    <article className="kpi-card accent-purple">
                      <div className="kpi-value tabular-nums" data-testid="progress-visits">{progress.total.done.toLocaleString("en-US")} / {progress.total.target.toLocaleString("en-US")}</div>
                      <div className="kpi-label">Visits Done</div>
                      <div className="kpi-sub">{(progress.total.target - progress.total.done).toLocaleString("en-US")} remaining</div>
                    </article>
                    <article className="kpi-card accent-coral">
                      <div className="kpi-value tabular-nums" data-testid="progress-zero">{progress.total.zero.toLocaleString("en-US")}</div>
                      <div className="kpi-label">Machines With 0 Visits</div>
                      <div className="kpi-sub">Leaves this count after the first visit</div>
                    </article>
                  </div>
                  {progress.areas.length > 0 ? (
                    <div className="table-scroll" style={{ marginBottom: 18 }}>
                      <table className="data-table" aria-label="Achievement by area">
                        <thead><tr><th>Area</th><th>Main Area</th><th>Machines</th><th>Visits Done</th><th>Target</th><th>0 Visits</th><th>Achievement</th></tr></thead>
                        <tbody>
                          {progress.areas.map((a) => (
                            <tr key={a.location}>
                              <td dir="auto"><strong>{a.location}</strong></td>
                              <td dir="auto">{a.mainArea}</td>
                              <td className="tabular-nums">{a.machines}</td>
                              <td className="tabular-nums">{a.done}</td>
                              <td className="tabular-nums">{a.target}</td>
                              <td className="tabular-nums">{a.zero}</td>
                              <td><ProgressBar percent={a.percent} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              ) : null}
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr>{result.headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {result.rows.length === 0 ? (
                      <tr><td colSpan={result.headers.length}><div className="empty-state"><h4>No data to display</h4><p>Nothing matches these filters in the selected dates.</p></div></td></tr>
                    ) : result.rows.map((row, r) => (
                      <tr key={r}>{row.map((value, i) => <td key={i} dir="auto" className={typeof value === "number" ? "tabular-nums" : undefined}>{cell(value, i, r)}</td>)}</tr>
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
            <h4>{wide ? "Ready to generate report" : "Choose a machine to start"}</h4>
            {wide ? <p>Choose your filters above and click <strong>Search</strong> to preview {title}.</p> : <p>Type a machine name or serial above. Its details and its visits in the selected dates appear here.</p>}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
