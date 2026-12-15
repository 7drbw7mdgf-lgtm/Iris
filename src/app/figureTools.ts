import type { Dataset, PlotSpec } from "../types";
import type { PlotlyFigure } from "../plotlyGen/types";
import { buildPlotlySignificanceShapes, calculateSignificanceBrackets } from "../statsSignificanceBars";
import type { ToolkitConfig } from "../statsToolkit";

export function highlightMarks(data: PlotlyFigure["data"], keys: string[]) {
  if (!keys.length) return;
  const selected = new Set(keys);
  data.forEach((trace, i) => {
    if (!["scatter", "bar"].includes(trace.type) || !Array.isArray(trace.x)) return;
    const line = trace.marker?.line ?? {};
    const widths = trace.x.map((_: unknown, j: number) =>
      selected.has("point:" + i + ":" + j) ? 3 : Array.isArray(line.width) ? line.width[j] : line.width ?? 0);
    const colors = trace.x.map((_: unknown, j: number) =>
      selected.has("point:" + i + ":" + j) ? "#7c3aed" : Array.isArray(line.color) ? line.color[j] : line.color ?? "#444");
    trace.marker = { ...trace.marker, line: { ...line, width: widths, color: colors } };
  });
}

export function comparisonGroups(spec: PlotSpec, ds: Dataset) {
  if (!["box", "violin", "bar"].includes(spec.graphType) || spec.orientation === "horizontal"
      || spec.yScale !== "linear" || spec.logY || spec.yReverse || spec.yAxisBreak1Start
      || spec.stacked || ds.types[spec.yVar] !== "numeric") return [];
  const field = spec.graphType === "bar" ? spec.xVar : spec.groupVar || spec.xVar;
  if (ds.types[field] !== "categorical") return [];
  return [...new Set(ds.rows.map(row => String(row[field] ?? "")).filter(Boolean))];
}

export function annotateFigure(fig: PlotlyFigure, spec: PlotSpec, ds: Dataset) {
  const { layout } = fig;
  const notes = (spec.notes ?? []).map((note, index) => ({
    ...note, name: "iris-note-" + index, xref: "paper", yref: "paper", showarrow: false,
    font: { size: spec.labelSize }, bgcolor: "rgba(255,255,255,.85)", borderpad: 3,
  }));
  if (notes.length) layout.annotations = [...(layout.annotations ?? []), ...notes];
  if (!spec.comparisons?.length) return fig;
  const groups = comparisonGroups(spec, ds);
  if (!groups.length) return fig;
  const valid = spec.comparisons.filter(c => groups.includes(c.left) && groups.includes(c.right)
    && c.left !== c.right && Number.isFinite(c.p) && c.p >= 0 && c.p <= 1);
  if (!valid.length) return fig;
  let low = Infinity;
  let high = -Infinity;
  for (const row of ds.rows) {
    const raw = row[spec.yVar];
    if (raw == null || raw === "" || !Number.isFinite(Number(raw))) continue;
    low = Math.min(low, Number(raw));
    high = Math.max(high, Number(raw));
  }
  if (!Number.isFinite(high)) return fig;
  if (spec.graphType === "bar") {
    low = Math.min(low, 0);
    high = Math.max(high, 0);
    for (const trace of fig.data) {
      trace.y?.forEach((value: number, i: number) => {
        const top = Number(value) + Number(trace.error_y?.array?.[i] ?? 0);
        if (Number.isFinite(top)) high = Math.max(high, top);
      });
    }
  }
  const span = high - low || Math.abs(high) || 1;
  const comparisons = valid.map((item, index) => ({
    group1: groups.indexOf(item.left), group2: groups.indexOf(item.right),
    pValue: item.p, yPosition: high + span * (0.1 + index * 0.14), barHeight: span * 0.03,
  }));
  const { shapes, annotations } = buildPlotlySignificanceShapes(calculateSignificanceBrackets(comparisons, 0));
  layout.xaxis = { ...layout.xaxis, type: "category", categoryorder: "array", categoryarray: groups };
  if (!spec.yMax && !spec.yMin) {
    layout.yaxis = { ...layout.yaxis, range: [low - span * 0.06, high + span * (0.09 + valid.length * 0.14)] };
  }
  layout.shapes = [...(layout.shapes ?? []), ...shapes];
  layout.annotations = [...(layout.annotations ?? []), ...annotations];
  return fig;
}

export function relayoutNotes(spec: PlotSpec, changes: Record<string, unknown>, annotations: { name?: string }[]) {
  if (!spec.notes?.length) return;
  const notes = spec.notes.slice();
  let changed = false;
  for (const [key, value] of Object.entries(changes)) {
    const match = /^annotations\[(\d+)\]\.(x|y|text)$/.exec(key);
    if (!match) continue;
    const name = annotations[Number(match[1])]?.name;
    if (!name?.startsWith("iris-note-")) continue;
    const index = Number(name.slice(10));
    if (!notes[index]) continue;
    if (match[2] === "text" ? typeof value !== "string" : !Number.isFinite(value)) continue;
    notes[index] = { ...notes[index], [match[2]]: value };
    changed = true;
  }
  return changed ? notes : undefined;
}

export function suggestAnalysis(spec: PlotSpec, ds: Dataset): Partial<ToolkitConfig> | null {
  const { xVar: x, yVar: y, graphType } = spec;
  if (["scatter", "bubble", "connected"].includes(graphType) && ds.types[x] === "numeric"
    && ds.types[y] === "numeric" && x !== y) return { tool: "correlation", numVar: x, numVar2: y };
  if (["box", "bar", "violin", "beeswarm", "strip"].includes(graphType) && ds.types[y] === "numeric") {
    const group = graphType === "bar" ? x : spec.groupVar || x;
    if (ds.types[group] !== "categorical") return null;
    const n = new Set(ds.rows.filter(r => r[group] != null && r[group] !== "" && r[y] != null && r[y] !== "")
      .map(r => r[group])).size;
    if (n >= 2) return { tool: n === 2 ? "ttest2" : "anova", numVar: y, groupVar: group };
  }
  if (["histogram", "density", "qq"].includes(graphType) && ds.types[x] === "numeric") {
    return { tool: "normality", numVar: x, groupVar: "" };
  }
  return null;
}

const styleFields = [
  "theme", "palette", "markColor", "lineColor", "backgroundColor", "showGrid", "frameStyle",
  "fontFamily", "baseFontSize", "axisTickFontSize", "axisTitleFontSize", "axisTitleColor", "axisTickColor",
  "axisTitleWeight", "pointSymbol", "pointSize", "pointStroke", "lineWidth", "linePattern", "labelSize",
  "opacity", "legendPos", "barWidth", "barBorderWidth", "fillPattern", "contColorScale",
] as const;

export function templateStyle(spec: Partial<PlotSpec>) {
  return Object.fromEntries(styleFields.filter(key => spec[key] != null).map(key => [key, spec[key]])) as Partial<PlotSpec>;
}
