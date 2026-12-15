import { useEffect, useRef, useState } from "react";
import Inspector from "../../components/Inspector";
import { ERROR_METRICS, type InspectorPanel } from "../../components/inspector/inspectorHelpers";
import type { IrisState } from "../hooks/useIrisState";
import { graphTypeLabel } from "../graphMetaUtils";
import type { PlotSpec } from "../../types";
import { comparisonGroups, templateStyle } from "../figureTools";
import type { GraphComponentSelection } from "../types";

export interface InspectorTarget { feature: string; panel: InspectorPanel }

function Brackets({ state: s }: { state: IrisState }) {
  const spec = s.activeGraph.spec;
  const groups = comparisonGroups(spec, s.activeGraphDataset);
  const comparisons = spec.comparisons ?? [];
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [value, setValue] = useState("");
  const left = groups.includes(first) ? first : groups[0];
  const right = groups.includes(second) ? second : groups[1];
  if (groups.length < 2 && !comparisons.length) return null;
  const p = Number(value);
  return <details className="studio-section">
    <summary>Significance brackets ({comparisons.length})</summary>
    {groups.length >= 2 && <>
      <div className="studio-row">
        <select aria-label="First group" value={left} onChange={e => setFirst(e.target.value)}>
          {groups.map(g => <option key={g}>{g}</option>)}
        </select>
        <select aria-label="Second group" value={right} onChange={e => setSecond(e.target.value)}>
          {groups.map(g => <option key={g}>{g}</option>)}
        </select>
      </div>
      <div className="studio-row">
        <input aria-label="Comparison p-value" type="number" min="0" max="1" step="any" placeholder="p-value"
          value={value} onChange={e => setValue(e.target.value)} />
        <button className="btn small" disabled={!value || !Number.isFinite(p) || p < 0 || p > 1 || left === right}
          onClick={() => { s.patch({ comparisons: [...comparisons, { left, right, p }] }); setValue(""); }}>Add bracket</button>
      </div>
      <small>Use the pairwise p-value, adjusted where appropriate.</small>
    </>}
    {comparisons.map((item, i) => <div className="studio-row" key={i}>
      <span>{item.left} / {item.right} · p = {item.p}</span>
      <button className="btn small" onClick={() => s.patch({ comparisons: comparisons.filter((_, j) => j !== i) })}>Remove</button>
    </div>)}
  </details>;
}

const storageKey = "iris.figure-templates.v1";
type Templates = Record<string, Partial<PlotSpec>>;
function readTemplates(): Templates {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}

function TemplatesPanel({ state: s }: { state: IrisState }) {
  const [templates, setTemplates] = useState(readTemplates);
  const [name, setName] = useState("");
  const key = name.trim();
  function save(next: Templates) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setTemplates(next);
      setName("");
    } catch { s.notify("Could not save templates on this device."); }
  }
  return <details className="studio-section">
    <summary>Style templates</summary>
    <div className="studio-row">
      <input aria-label="Template name" placeholder="Template name" value={name} onChange={e => setName(e.target.value)} />
      <button className="btn small" disabled={!key || key in templates}
        onClick={() => save({ ...templates, [key]: templateStyle(s.activeGraph.spec) })}>Save style</button>
    </div>
    {Object.entries(templates).map(([title, style]) => <div className="studio-row" key={title}>
      <button className="btn small" onClick={() => s.patch({ ...templateStyle(style), legendX: undefined, legendY: undefined })}>{title}</button>
      <button className="btn small" onClick={() => {
        if (!confirm('Delete template “' + title + '”?')) return;
        const next = { ...templates };
        delete next[title];
        save(next);
      }}>Delete</button>
    </div>)}
  </details>;
}

interface Props {
  state: IrisState;
  target?: InspectorTarget;
  marks: GraphComponentSelection[];
  clear: () => void;
  jump: (index: number) => void;
}

export function StudioInspector({ state: s, target, marks, clear, jump }: Props) {
  const { activeGraph: g, graphCtrl: ctrl } = s;
  const { spec } = g;
  const selected = marks[marks.length - 1] ?? null;
  const keys = marks.map(mark => ctrl.componentEditScope === "series" ? "trace:" + mark.key.split(":")[1] : mark.key);
  const whole = ctrl.componentEditScope === "graph";
  const color = (whole ? spec.markColor : g.componentColors[keys[0]]) || "#7c3aed";
  const visual = s.isPlotlyLibrary && !g.scriptBacked;
  function paint(value: string) {
    if (whole) {
      s.patch({ markColor: value, lineColor: value });
      return;
    }
    const componentColors = { ...g.componentColors };
    for (const key of keys) {
      if (value) componentColors[key] = value;
      else delete componentColors[key];
    }
    s.updateGraph(s.activeGraphId, { componentColors });
  }
  const notes = spec.notes ?? [];
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!target) return;
    rail.current?.scrollTo(0, 0);
    if (target.feature.endsWith("axis")) {
      const input = rail.current?.querySelector<HTMLSelectElement>(target.feature === "x-axis" ? '[aria-label="X scale"]' : '[aria-label="Y scale"]');
      input?.focus({ preventScroll: true });
    }
  }, [target]);
  return <aside className="studio-inspector" ref={rail}>
    {g.scriptBacked && <div className="studio-selection">
      <label><input type="checkbox" checked={s.styleOverridesCode}
        onChange={e => s.setStyleOverridesCode(e.target.checked)} /> Apply style overrides on render</label>
    </div>}
    {selected && <div className="studio-selection">
      <div className="studio-row">
        <strong>{marks.length > 1 ? marks.length + " marks selected" : selected.label}</strong>
        <button className="btn small" onClick={clear}>Clear</button>
      </div>
      <div className="studio-row">
        {selected.rowIndex != null && <button className="btn small" onClick={() => jump(selected.rowIndex!)}>
          Row {selected.rowIndex + 1} ↗</button>}
        {visual && <>
          <input type="color" aria-label="Selection colour" value={color} onChange={e => paint(e.target.value)} />
          <button className="btn small" onClick={() => paint("")}>Auto</button>
        </>}
      </div>
      <small>Shift-click to select more marks</small>
    </div>}
    {target?.feature === "error" && <label className="studio-row">Error bars
      <select value={spec.errorMetric} onChange={e => s.patch({ errorMetric: e.target.value as PlotSpec["errorMetric"],
        barError: e.target.value === "sd" ? "sd" : "sem" })}>
        {ERROR_METRICS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
      </select>
    </label>}
    {visual && notes.map((note, i) => <div className="studio-row" key={i}>
      <input aria-label={"Note " + (i + 1)} value={note.text} onChange={e => s.patch({
        notes: notes.map((n, j) => i === j ? { ...n, text: e.target.value } : n),
      })} />
      <button className="btn small" onClick={() => s.patch({ notes: notes.filter((_, j) => i !== j) })}>Remove</button>
    </div>)}
    {visual && <Brackets state={s} />}
    <TemplatesPanel state={s} />
    <Inspector target={target} spec={spec} patch={s.patch} dataset={s.activeGraphDataset} collapsed={false}
      graphLibrary={g.graphLibrary} onGraphLibraryChange={ctrl.portActiveGraphToLibrary}
      chartTypeLabel={graphTypeLabel(spec.graphType)} onChangeType={() => s.chartPalette.setChartPaletteOpen(true)}
      componentEditScope={ctrl.componentEditScope} onComponentEditScopeChange={ctrl.setComponentEditScope}
      selectedComponent={selected} selectedComponentColor={color} onSelectedComponentColorChange={paint}
      onResetSelectedComponentColor={() => paint("")} onClearSelectedComponent={clear} />
  </aside>;
}
