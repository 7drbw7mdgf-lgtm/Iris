import { useEffect } from "react";
import type { IrisState } from "../hooks/useIrisState";
import { SAMPLE_DATASET } from "../../sampleIrisData";
import { graphLibraryLabel } from "../graphMetaUtils";
import type { WorkspaceTab } from "../types";

const modes = ["Data", "Analyse", "Visualise", "Compose", "Code", "Publish"] as const;
type Mode = typeof modes[number];

function selectSheet(state: IrisState, tab: WorkspaceTab) {
  state.setAppView("workspace");
  state.setActiveTabId(tab.id);
  state.setRailSheetFilter(tab.type);
}

export function StudioNavigation({ state: s }: { state: IrisState }) {
  const current = s.appView === "publish" ? "Publish" : s.appView === "dashboard" ? "Compose"
    : s.activeTab.type === "data" ? "Data" : s.activeTab.type === "stats" ? "Analyse"
    : s.activeTab.type === "asset" ? "Compose" : s.activeGraph.showBottom ? "Code" : "Visualise";
  function visit(mode: Mode) {
    if (mode === "Compose") return s.setAppView("dashboard");
    const type = mode === "Data" ? "data" : mode === "Analyse" ? "stats" : "graph";
    const preferred = type === "data" ? s.activeDataTabId : type === "stats" ? s.activeTabId : s.activeGraphId;
    const tab = s.workspaceTabs.find(t => t.type === type && t.id === preferred)
      ?? s.workspaceTabs.find(t => t.type === type) ?? s.addTab(type);
    selectSheet(s, tab);
    if (mode === "Publish") s.setAppView("publish");
    else if (type === "graph") {
      s.updateGraph(tab.id, { showBottom: mode === "Code",
        ...(mode === "Visualise" && !s.activeGraph.scriptBacked ? { mode: "live" } : {}) });
    }
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || document.querySelector('[role="dialog"], .modal-backdrop')) return;
      const mode = modes[Number(e.key) - 1];
      if (!mode && e.key !== ",") return;
      e.preventDefault();
      if (mode) visit(mode);
      else s.setSettingsModalOpen(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  return <nav className="command-tabs" aria-label="Primary workspace mode">
    {modes.map((mode, i) => <button key={mode} className={current === mode ? "active" : ""}
      aria-pressed={current === mode} title={mode + " (⌘" + (i + 1) + ")"} onClick={() => visit(mode)}>{mode}</button>)}
  </nav>;
}

interface RibbonProps {
  state: IrisState;
  left: boolean;
  right: boolean;
  focus: boolean;
  toggleLeft: () => void;
  toggleRight: () => void;
  toggleFocus: () => void;
  addNote: () => void;
}

export function StudioRibbon({ state: s, left, right, focus, toggleLeft, toggleRight, toggleFocus, addNote }: RibbonProps) {
  const graph = s.activeTab.type === "graph" && s.appView === "workspace";
  const { dashboard: d } = s;
  const selected = d.dashboardItems.filter(item => d.dashboardSelectedItemIds.includes(item.id));
  function align(kind: "left" | "top" | "size") {
    const first = selected[0];
    for (const item of selected.slice(1)) {
      if (kind === "size") d.resizeDashboardItem(item.id, first.w, first.h);
      else d.updateDashboardItem(item.id, kind === "left" ? { x: first.x } : { y: first.y });
    }
  }
  return <div className="studio-ribbon" role="toolbar" aria-label="Workspace tools">
    <button aria-pressed={left} onClick={toggleLeft} title="Toggle project explorer">Explorer</button>
    <div className="document-tabs" aria-label="Project sheets">
      {s.workspaceTabs.map(tab => <button key={tab.id} title={tab.title}
        aria-pressed={s.activeTabId === tab.id && s.appView === "workspace"}
        onClick={() => selectSheet(s, tab)}>{tab.title}</button>)}
    </div>
    {graph && <>
      <button onClick={() => s.chartPalette.setChartPaletteOpen(true)}>Chart type</button>
      {s.isPlotlyLibrary && !s.activeGraph.scriptBacked && <button onClick={addNote}>+ Note</button>}
      <button onClick={() => { d.addGraphToDashboard(s.activeGraphId); s.setAppView("dashboard"); }}>Add to layout</button>
      <button aria-pressed={right} onClick={toggleRight}>{s.activeGraph.showBottom ? "Editor" : "Inspector"}</button>
    </>}
    {s.appView === "workspace" && s.activeTab.type === "data" && <>
      {!s.activeDataset.rows.length && !s.activeDataset.columns.length &&
        <button onClick={() => s.persistence.loadDataset(SAMPLE_DATASET)}>Load iris sample</button>}
      <button onClick={() => s.addTab("data")}>+ Table</button>
      <button onClick={() => s.addTab("graph")}>+ Figure</button>
    </>}
    {s.appView === "dashboard" && <>
      <button disabled={selected.length < 2} onClick={() => align("left")}>Align left</button>
      <button disabled={selected.length < 2} onClick={() => align("top")}>Align top</button>
      <button disabled={selected.length < 2} onClick={() => align("size")}>Match size</button>
      <button onClick={s.dashExport.beginDashboardExportSelection}>Export area</button>
    </>}
    <button aria-pressed={focus} onClick={toggleFocus}>{focus ? "Exit focus" : "Focus"}</button>
  </div>;
}

export function StudioStatus({ state: s }: { state: IrisState }) {
  const { width, height, dpi } = s.exportSettings;
  const draft = s.activeGraph.showBottom && s.activeGraph.scriptBacked && s.activeGraphDataset.rows.length > 0 &&
    (s.activeGraph.mode === "python" && !s.activeGraph.pythonImage || s.activeGraph.mode === "ggplot" && !s.activeGraph.ggplotImage);
  const status = s.renderer.rendering ? "Rendering…" : s.renderer.renderError ? s.renderer.renderError.kind
    : draft ? "Inferred preview · render to verify" : s.activeGraph.mode === "live" ? "Live preview" : s.activeGraph.mode === "python" && s.activeGraph.pythonImage
      || s.activeGraph.mode === "ggplot" && s.activeGraph.ggplotImage ? "Rendered" : "Awaiting render";
  const figure = s.appView === "publish" || s.activeTab.type === "graph" && s.appView === "workspace";
  return <footer className="studio-status">
    <span>{s.activeDataset.name} · {s.activeDataset.rows.length} rows</span>
    {figure && <span>{graphLibraryLabel(s.activeGraph.graphLibrary)}</span>}
    <span>{width} × {height} in · {dpi} dpi</span>
    {figure && <span role="status">{status}</span>}
  </footer>;
}
