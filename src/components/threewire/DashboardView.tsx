import { useQuery } from "@tanstack/react-query";
import { CheckCircle, ClipboardList, MapPin, Server } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { renderBarChart, renderDonutChart, setHighlightedSlice, type MonthDatum } from "@/lib/charts";
import { dashboardCounts, monthlyVisits } from "@/lib/db";

const MONTHS: [string, string, string][] = [
  ["January", "Jan", "#2563eb"], ["February", "Feb", "#dc2626"], ["March", "Mar", "#65a30d"], ["April", "Apr", "#6d28d9"],
  ["May", "May", "#0891b2"], ["June", "Jun", "#ea580c"], ["July", "Jul", "#3b82f6"], ["August", "Aug", "#e11d48"],
  ["September", "Sep", "#84cc16"], ["October", "Oct", "#8b5cf6"], ["November", "Nov", "#06b6d4"], ["December", "Dec", "#f59e0b"],
];

export function DashboardView() {
  const year = new Date().getFullYear();
  const counts = useQuery({ queryKey: ["dashboard", "counts"], queryFn: dashboardCounts });
  const months = useQuery({ queryKey: ["dashboard", "monthly", year], queryFn: () => monthlyVisits(year) });
  const [hover, setHover] = useState(-1);
  const barRef = useRef<HTMLCanvasElement>(null);
  const donutRef = useRef<HTMLCanvasElement>(null);

  const monthly: MonthDatum[] = useMemo(() => {
    const values = months.data ?? Array.from({ length: 12 }, () => 0);
    const total = values.reduce((a, b) => a + b, 0);
    return MONTHS.map(([month, short, color], i) => {
      const visits = values[i] ?? 0;
      return { month, short, color, visits, pct: total ? Math.round((visits / total) * 10000) / 100 : 0 };
    });
  }, [months.data]);
  const yearTotal = monthly.reduce((a, m) => a + m.visits, 0);

  useEffect(() => {
    const bar = barRef.current;
    const donut = donutRef.current;
    if (!bar || !donut) return;
    const tip = document.getElementById("chartTooltip");
    const draw = () => {
      renderBarChart(bar, monthly, tip);
      renderDonutChart(donut, monthly, tip, setHover);
    };
    draw();
    const ro = new ResizeObserver(draw);
    if (bar.parentElement) ro.observe(bar.parentElement);
    const mo = new MutationObserver(draw);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [monthly]);

  const highlight = (idx: number) => {
    setHighlightedSlice(idx);
    setHover(idx);
    const donut = donutRef.current;
    if (donut) renderDonutChart(donut, monthly, document.getElementById("chartTooltip"), setHover);
  };

  const c = counts.data;
  const rate = c && c.created > 0 ? `${Math.round((c.confirmed / c.created) * 10000) / 100}% Rate` : "No visits yet";
  const kpis = [
    { key: "created", label: "Created Visits", value: c?.created, accent: "cyan", badge: "Live Total", sub: "Total scheduled ATM visits", icon: <ClipboardList size={19} /> },
    { key: "confirmed", label: "Confirmed Visits", value: c?.confirmed, accent: "purple", badge: rate, sub: "Verified field completions", icon: <CheckCircle size={19} /> },
    { key: "machines", label: "Machines", value: c?.machines, accent: "blue", badge: "Active Fleet", sub: "Registered ATM terminals", icon: <Server size={19} /> },
    { key: "locations", label: "Locations", value: c?.locations, accent: "coral", badge: "Regions", sub: "Active operational regions", icon: <MapPin size={19} /> },
  ];
  const active = hover >= 0 ? monthly[hover] : undefined;

  return (
    <>
      <section className="kpi-grid" aria-label="Key Performance Indicators">
        {kpis.map((kpi) => (
          <article key={kpi.key} className={`kpi-card accent-${kpi.accent}`}>
            <div className="kpi-top">
              <span className="kpi-icon-badge" aria-hidden="true">{kpi.icon}</span>
              <span className="kpi-trend-pill">{kpi.badge}</span>
            </div>
            <div className="kpi-value tabular-nums" data-testid={`kpi-${kpi.key}`}>{kpi.value === undefined ? "—" : kpi.value.toLocaleString("en-US")}</div>
            <div className="kpi-label">{kpi.label}</div>
            <div className="kpi-sub">{kpi.sub}</div>
          </article>
        ))}
      </section>

      <section className="charts-grid" aria-label="Visits Analytics">
        <article className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Visits Statistics</h2>
              <p className="card-subtitle">Monthly distribution across the ATM network in {year}</p>
            </div>
            <span className="legend-pill"><span className="legend-swatch" />Visits By Month</span>
          </div>
          <div className="bar-chart-stage"><canvas ref={barRef} /></div>
        </article>

        <article className="surface-card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Visits Monthly</h2>
              <p className="card-subtitle">Percentage share by calendar month</p>
            </div>
          </div>
          <div className="donut-stage">
            <div className="donut-canvas-wrap">
              <canvas ref={donutRef} />
              <div className="donut-center">
                <span className="donut-center-value tabular-nums">{active ? `${active.pct}%` : yearTotal.toLocaleString("en-US")}</span>
                <span className="donut-center-label">{active ? active.month : `Visits in ${year}`}</span>
              </div>
            </div>
            <div className="donut-legend-grid">
              {monthly.map((m, idx) => (
                <div key={m.short} className={`donut-legend-item ${idx === hover ? "is-highlighted" : ""}`} onMouseEnter={() => highlight(idx)} onMouseLeave={() => highlight(-1)}>
                  <span className="donut-legend-left">
                    <span className="donut-dot" style={{ background: m.color }} />
                    <span className="donut-month">{m.short}</span>
                  </span>
                  <span className="donut-pct">{m.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </article>
      </section>
    </>
  );
}
