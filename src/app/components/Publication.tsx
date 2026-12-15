import { useRef, useState, type ReactNode } from "react";
import { JOURNAL_EXPORT_PRESETS, findPreset } from "../exportPresets";
import { graphTypeLabel } from "../graphMetaUtils";
import type { IrisState } from "../hooks/useIrisState";
import { getChartCapabilities } from "../../components/Inspector";
import { parseStatOutput } from "../../statsToolkit";

const simulations = {
  Original: "",
  Protanopia: "0.152 1.053 -0.205 0 0 0.115 0.786 0.099 0 0 -0.004 -0.048 1.052 0 0 0 0 0 1 0",
  Deuteranopia: "0.367 0.861 -0.228 0 0 0.280 0.673 0.047 0 0 -0.012 0.043 0.969 0 0 0 0 0 1 0",
  Tritanopia: "1.256 -0.077 -0.179 0 0 -0.078 0.931 0.147 0 0 0.005 0.691 0.304 0 0 0 0 0 1 0",
};

export function Publication({ state: s, children }: { state: IrisState; children: ReactNode }) {
  const { activeGraph: g, activeGraphDataset: data, exportSettings: size } = s;
  const spec = g.spec;
  const [vision, setVision] = useState<keyof typeof simulations>("Original");
  const [preset, setPreset] = useState("custom");
  const captionEdit = g.captionOverride;
  const setCaptionEdit = (captionOverride?: string) => s.updateGraph(s.activeGraphId, { captionOverride });
  const drag = useRef<{ x: number; y: number; w: number; h: number; scale: number } | undefined>(undefined);
  const [scale, setScale] = useState<number>();
  const [resultIndex, setResultIndex] = useState("");
  const results = s.statsResults.filter(r => r.sourceDataTabId === s.sourceDataTabId && !r.stale && r.output && !/exited non-zero/i.test(r.output));
  const result = resultIndex ? results[Number(resultIndex)] : undefined;
  const distribution = ["box", "violin"].includes(spec.graphType);
  const univariate = ["histogram", "density", "qq", "ecdf", "rug"].includes(spec.graphType);
  const fields = univariate ? [spec.xVar] : distribution && spec.groupVar ? [spec.yVar] : [spec.xVar, spec.yVar].filter(Boolean);
  const groups = spec.groupVar ? " grouped by " + spec.groupVar : "";
  const summary = result && parseStatOutput(result.output, result.tool);
  const caption = [graphTypeLabel(spec.graphType) + " of " + fields.join(" and ") + groups + ".",
    "Source table: " + data.name + " (" + data.rows.length + " rows).",
    result ? result.title + ". " + (summary?.apaReport || summary?.pString || "") : "",
    spec.comparisons?.length ? "Pairwise comparisons: " + spec.comparisons.map(c => c.left + " vs " + c.right + " (p = " + c.p + ")").join(", ") + "." : "",
  ].filter(Boolean).join(" ");
  const checks = [];
  const ready = data.rows.length > 0 || g.scriptBacked;
  if (!ready) checks.push("Load a dataset or a script to export a figure.");
  if (captionEdit !== undefined) checks.push("Review the edited caption against the current figure before submission.");
  if (size.dpi < 300) checks.push("Raster resolution is below 300 dpi.");
  if (getChartCapabilities(spec.graphType).hasCartesianAxes && !g.scriptBacked) {
    if (!spec.xLabel || !spec.yLabel) checks.push("Check axis names and units. Some labels use field names.");
    if (spec.axisTickFontSize < 7) checks.push("Tick labels are smaller than 7. Check readability at print size.");
  }
  if (spec.comparisons?.length && (spec.yMax || spec.yMin)) checks.push("Check bracket visibility against fixed axis limits.");
  if (spec.groupVar && spec.legendPos === "none") checks.push("The group legend is hidden.");
  if (g.scriptBacked || !s.isPlotlyLibrary) {
    if (spec.notes?.length || spec.comparisons?.length || Object.keys(g.componentColors).length)
      checks.push("Plotly annotations and individual colour overrides require live Plotly export.");
    if (g.mode === "live") checks.push("Review the engine render in the export preview.");
  }
  if (s.renderer.renderError) checks.push(s.renderer.renderError.summary);
  return <main className="app-shell-grid publication">
    <div className="publication-paper">
      <svg width="0" height="0" aria-hidden="true"><filter id="vision"><feColorMatrix type="matrix"
        values={simulations[vision]} /></filter></svg>
      <div className="publication-figure" style={{ aspectRatio: size.width / size.height,
        width: scale ? size.width * scale : "100%", filter: vision === "Original" ? undefined : "url(#vision)" }}>
        {children}
        <button className="paper-resize" title="Drag to resize the figure" aria-label="Resize figure"
          onPointerDown={e => {
            const width = e.currentTarget.parentElement!.getBoundingClientRect().width;
            drag.current = { x: e.clientX, y: e.clientY, w: size.width, h: size.height, scale: width / size.width };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            const start = drag.current;
            if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const inches = (n: number) => Math.max(1, Math.min(30, Math.round(n * 100) / 100));
            setScale(start.scale);
            setPreset("custom");
            s.setExportSettings({ ...size, width: inches(start.w + (e.clientX - start.x) / start.scale),
              height: inches(start.h + (e.clientY - start.y) / start.scale) });
          }}
          onLostPointerCapture={() => { drag.current = undefined; }}
          onClick={e => { if (e.detail === 0) e.currentTarget.closest("main")?.querySelector<HTMLInputElement>("input")?.focus(); }} />
      </div>
    </div>
    <aside className="publication-options">
      <h2>Publish figure</h2>
      <label>Journal preset<select value={preset} onChange={e => {
        const selected = findPreset(e.target.value);
        if (!selected) return;
        setScale(undefined);
        setPreset(selected.id);
        if (selected.id !== "custom") s.setExportSettings({
          width: selected.widthIn, height: selected.heightIn, dpi: selected.dpi,
        });
      }}>{JOURNAL_EXPORT_PRESETS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
      <div className="studio-row">{(["width", "height", "dpi"] as const).map(key =>
        <label key={key}>{key === "dpi" ? "DPI" : key === "width" ? "Width (in)" : "Height (in)"}
          <input type="number" value={size[key]} min={key === "dpi" ? 72 : 1} max={key === "dpi" ? 1200 : 30}
            step={key === "dpi" ? 1 : 0.01} onChange={e => {
              const n = e.target.valueAsNumber;
              if (!Number.isFinite(n) || n < Number(e.target.min) || n > Number(e.target.max)) return;
              setPreset("custom");
              s.setExportSettings({ ...size, [key]: n });
            }} /></label>)}</div>
      {scale && <button className="btn small" onClick={() => setScale(undefined)}>Fit preview</button>}
      <label>Colour vision preview<select value={vision} onChange={e => setVision(e.target.value as keyof typeof simulations)}>
        {Object.keys(simulations).map(v => <option key={v}>{v}</option>)}
      </select></label>
      <h3>Figure caption</h3>
      {results.length > 0 && <label>Include analysis<select value={resultIndex}
        onChange={e => { setResultIndex(e.target.value); setCaptionEdit(undefined); }}>
        <option value="">Figure only</option>
        {results.map((r, i) => <option key={i} value={i}>{r.title} · {r.fields.join(", ")}</option>)}
      </select></label>}
      <textarea aria-label="Figure caption" value={captionEdit ?? caption} rows={5} onChange={e => setCaptionEdit(e.target.value)} />
      <div className="studio-row">
        <button className="btn small" onClick={async () => {
          try { await navigator.clipboard.writeText(captionEdit ?? caption); s.notify("Caption copied"); }
          catch { s.notify("Select the caption and copy it manually."); }
        }}>Copy caption</button>
        <button className="btn small" onClick={() => setCaptionEdit(undefined)}>Regenerate</button>
      </div>
      <h3>Preflight</h3>
      {checks.length ? <ul>{checks.map(check => <li key={check}>{check}</li>)}</ul> : <p>Basic checks passed.</p>}
      <button className="btn primary" disabled={!ready} onClick={() => void s.exportFig.openExportDialog()}>Preview export</button>
      <button className="btn" onClick={s.dashExport.beginDashboardExportSelection}>Export composition area</button>
    </aside>
  </main>;
}
