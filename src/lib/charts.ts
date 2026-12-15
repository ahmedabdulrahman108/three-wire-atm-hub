// Canvas charts from the original Three Wire dashboard, with the axis scaled to the real numbers.
export type MonthDatum = { month: string; short: string; visits: number; pct: number; color: string };

let activeBarIndex = -1;
let activeSliceIndex = -1;

function getThemeColors() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  return {
    grid: isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)",
    axisText: isDark ? "#94a3b8" : "#64748b",
    barTop: isDark ? "#60a5fa" : "#3b82f6",
    barBottom: isDark ? "#2563eb" : "#1d4ed8",
    barHoverTop: isDark ? "#93c5fd" : "#60a5fa",
    barHoverBottom: isDark ? "#3b82f6" : "#2563eb",
    ringBg: isDark ? "#0f1b2d" : "#ffffff",
    emptyRing: isDark ? "rgba(148, 163, 184, 0.18)" : "rgba(15, 23, 42, 0.07)",
  };
}

function showTooltip(el: HTMLElement | null, x: number, y: number, html: string) {
  if (!el) return;
  el.innerHTML = html;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.classList.add("is-visible");
}

function hideTooltip(el: HTMLElement | null) {
  el?.classList.remove("is-visible");
}

/** Axis top and step: ten even steps that clear the largest bar. */
export function axisScale(maxValue: number): { max: number; step: number } {
  if (maxValue <= 10) return { max: 10, step: 1 };
  const rough = maxValue / 10;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 3, 5, 10].find((m) => m * pow >= rough) ?? 10) * pow;
  return { max: step * 10, step };
}

function roundedTop(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

export function renderBarChart(canvas: HTMLCanvasElement, data: MonthDatum[], tooltipEl: HTMLElement | null) {
  const rect = canvas.parentElement?.getBoundingClientRect();
  if (!rect || !rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  const pad = { top: 18, right: 16, bottom: 38, left: 54 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const { max: maxVal, step } = axisScale(Math.max(0, ...data.map((d) => d.visits)));
  const colors = getThemeColors();

  ctx.clearRect(0, 0, w, h);
  ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let v = 0; v <= maxVal; v += step) {
    const y = pad.top + plotH - (v / maxVal) * plotH;
    ctx.save();
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    if (v > 0) ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = colors.axisText;
    ctx.fillText(v.toLocaleString("en-US"), pad.left - 10, y);
  }

  const slotW = plotW / data.length;
  const barW = Math.min(34, Math.max(14, slotW * 0.56));
  const hitBoxes: { x: number; w: number; item: MonthDatum; idx: number }[] = [];

  data.forEach((item, idx) => {
    const barH = item.visits > 0 ? Math.max(4, (item.visits / maxVal) * plotH) : 0;
    const x = pad.left + idx * slotW + (slotW - barW) / 2;
    const y = pad.top + plotH - barH;
    const isHovered = idx === activeBarIndex;

    if (isHovered) {
      ctx.fillStyle = "rgba(37, 99, 235, 0.07)";
      ctx.fillRect(pad.left + idx * slotW + 2, pad.top, slotW - 4, plotH);
    }
    if (barH > 0) {
      const grad = ctx.createLinearGradient(0, y, 0, y + barH);
      grad.addColorStop(0, isHovered ? colors.barHoverTop : colors.barTop);
      grad.addColorStop(1, isHovered ? colors.barHoverBottom : colors.barBottom);
      ctx.fillStyle = grad;
      roundedTop(ctx, x, y, barW, barH, 7);
      ctx.fill();
    }

    ctx.fillStyle = isHovered ? colors.barTop : colors.axisText;
    ctx.font = isHovered ? '700 11.5px "Plus Jakarta Sans", sans-serif' : '500 11.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(item.short, x + barW / 2, pad.top + plotH + 11);
    hitBoxes.push({ x: pad.left + idx * slotW, w: slotW, item, idx });
  });

  canvas.onmousemove = (e) => {
    const bounds = canvas.getBoundingClientRect();
    const mx = e.clientX - bounds.left;
    const hit = hitBoxes.find((b) => mx >= b.x && mx <= b.x + b.w);
    if (hit) {
      if (activeBarIndex !== hit.idx) {
        activeBarIndex = hit.idx;
        renderBarChart(canvas, data, tooltipEl);
      }
      showTooltip(tooltipEl, e.clientX, e.clientY - 8, `<strong>${hit.item.month}</strong><br>${hit.item.visits.toLocaleString("en-US")} visits (${hit.item.pct}%)`);
    } else {
      if (activeBarIndex !== -1) {
        activeBarIndex = -1;
        renderBarChart(canvas, data, tooltipEl);
      }
      hideTooltip(tooltipEl);
    }
  };
  canvas.onmouseleave = () => {
    if (activeBarIndex !== -1) {
      activeBarIndex = -1;
      renderBarChart(canvas, data, tooltipEl);
    }
    hideTooltip(tooltipEl);
  };
}

export function renderDonutChart(
  canvas: HTMLCanvasElement,
  data: MonthDatum[],
  tooltipEl: HTMLElement | null,
  onHoverSlice: (idx: number) => void,
) {
  const rect = canvas.parentElement?.getBoundingClientRect();
  if (!rect || !rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const size = Math.min(rect.width, rect.height);
  const cx = rect.width / 2;
  const cy = rect.height / 2;
  const outerR = size * 0.44;
  const innerR = size * 0.275;
  const colors = getThemeColors();
  const total = data.reduce((acc, d) => acc + d.visits, 0);

  ctx.clearRect(0, 0, rect.width, rect.height);

  if (total === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR, Math.PI * 2, 0, true);
    ctx.closePath();
    ctx.fillStyle = colors.emptyRing;
    ctx.fill();
    canvas.onmousemove = null;
    canvas.onmouseleave = null;
    return;
  }

  let startAngle = -Math.PI / 2;
  const slices: { startAngle: number; endAngle: number; item: MonthDatum; idx: number }[] = [];
  data.forEach((item, idx) => {
    if (item.visits === 0) return;
    const endAngle = startAngle + (item.visits / total) * Math.PI * 2;
    const rOut = idx === activeSliceIndex ? outerR + 6 : outerR;
    ctx.beginPath();
    ctx.arc(cx, cy, rOut, startAngle, endAngle);
    ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = item.color;
    ctx.fill();
    ctx.strokeStyle = colors.ringBg;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    slices.push({ startAngle, endAngle, item, idx });
    startAngle = endAngle;
  });

  const clear = () => {
    if (activeSliceIndex !== -1) {
      activeSliceIndex = -1;
      renderDonutChart(canvas, data, tooltipEl, onHoverSlice);
      onHoverSlice(-1);
    }
    hideTooltip(tooltipEl);
  };

  canvas.onmousemove = (e) => {
    const bounds = canvas.getBoundingClientRect();
    const mx = e.clientX - bounds.left - cx;
    const my = e.clientY - bounds.top - cy;
    const dist = Math.hypot(mx, my);
    if (dist >= innerR && dist <= outerR + 10) {
      let ang = Math.atan2(my, mx);
      if (ang < -Math.PI / 2) ang += Math.PI * 2;
      const hit = slices.find((s) => ang >= s.startAngle && ang <= s.endAngle);
      if (hit) {
        if (activeSliceIndex !== hit.idx) {
          activeSliceIndex = hit.idx;
          renderDonutChart(canvas, data, tooltipEl, onHoverSlice);
          onHoverSlice(hit.idx);
        }
        showTooltip(tooltipEl, e.clientX, e.clientY - 8, `<strong>${hit.item.month}</strong><br>${hit.item.pct}% &bull; ${hit.item.visits.toLocaleString("en-US")} visits`);
        return;
      }
    }
    clear();
  };
  canvas.onmouseleave = clear;
}

export function setHighlightedSlice(idx: number) {
  activeSliceIndex = idx;
}
