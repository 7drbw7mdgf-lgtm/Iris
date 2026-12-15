import { useEffect, useMemo, useState } from "react";
import { useIrisState } from "./app/hooks/useIrisState";
import { useIrisProps } from "./app/hooks/useIrisProps";
import { TopMenuBar } from "./app/components/TopMenuBar";
import { LeftRail } from "./app/components/LeftRail";
import { WorkspaceMainView } from "./app/components/WorkspaceMainView";
import { RightInspectorRail } from "./app/components/RightInspectorRail";
import { AppModals } from "./app/modals/AppModals";
import { ChartTypePaletteModal } from "./app/modals/ChartTypePaletteModal";
import { StudioRibbon, StudioStatus } from "./app/components/StudioNavigation";
import { StudioInspector, type InspectorTarget } from "./app/components/StudioInspector";
import { StudioCode } from "./app/components/StudioCode";
import { StudioContext } from "./app/studioSelection";
import { Publication } from "./app/components/Publication";
import { plotFeatureFromTarget } from "./components/plotPreview/plotPreviewHelpers";
import type { GraphComponentSelection } from "./app/types";

export default function App() {
  const state = useIrisState();
  const props = useIrisProps(state);
  const [left, setLeft] = useState(true);
  const [right, setRight] = useState(true);
  const [focus, setFocus] = useState(false);
  const [target, setTarget] = useState<InspectorTarget>();
  const [menu, setMenu] = useState<{ x: number; y: number }>();
  const [marks, setMarks] = useState<GraphComponentSelection[]>([]);
  const [focusRow, setFocusRow] = useState<number>();
  const { activeGraph: g, activeGraphId: id, appView } = state;
  const graph = appView === "workspace" && state.activeTab.type === "graph";
  const showRight = graph && right && !focus;
  const special = state.activeLiveSplitPanels.length > 0 ||
    (state.renderer.selectedPythonArtist?.graphId === id && state.renderer.pythonArtists[id]?.length > 0);
  const selectedKeys = useMemo(() => marks.map(m => m.key), [marks]);
  useEffect(() => {
    setMarks([]);
    setTarget(undefined);
  }, [id, g.spec.xVar, g.spec.yVar, g.spec.groupVar, g.spec.graphType, state.activeGraphDataset]);
  useEffect(() => {
    setMenu(undefined);
    if (state.activeTab.type !== "data") setFocusRow(undefined);
    if (g.showBottom) setRight(true);
  }, [state.activeTabId, appView, g.showBottom]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenu(undefined); setFocus(false); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  function inspect(feature: string) {
    setTarget({ feature, panel: feature.endsWith("axis") || feature === "grid" ? "axes"
      : feature === "legend" ? "legend" : "style" });
    if (state.graphCtrl.codeFigureLinking) state.graphCtrl.setLinkedCodeFeature(feature);
    setRight(true);
    setFocus(false);
    setMenu(undefined);
  }
  function selectMark(mark: GraphComponentSelection, extend: boolean) {
    setMarks(prev => !extend ? [mark] : prev.some(m => m.key === mark.key)
      ? prev.filter(m => m.key !== mark.key) : [...prev, mark]);
    inspect("trace");
  }
  function jump(index: number) {
    setFocusRow(index);
    state.setActiveTabId(state.sourceDataTabId);
    state.setRailSheetFilter("data");
  }
  function addNote() {
    const notes = g.spec.notes ?? [];
    state.patch({ notes: [...notes, { text: "Note", x: 0.5, y: Math.max(0.1, 0.95 - notes.length * 0.08) }] });
    state.updateGraph(id, { showBottom: false });
    inspect("annotation");
  }
  return (
    <StudioContext.Provider value={{ focusRow, selectMark, selectedKeys }}>
      <div className="app iris-shell studio" data-theme={state.theme}
        data-paper-canvas={state.settings.paperCanvas ? "true" : "false"}
        data-paper-tone={state.settings.paperCanvasTone || "white"}
        data-canvas-shadow={state.settings.canvasShadow || "soft"}
        data-ui-density={state.settings.uiDensity} data-focus={focus}
        onPointerDown={e => { if (!(e.target as Element).closest(".studio-menu")) setMenu(undefined); }}>
        <TopMenuBar {...props.topMenuBarProps} />
        <StudioRibbon state={state} left={left && !focus} right={showRight} focus={focus}
          toggleLeft={() => { setLeft(!left || focus); setFocus(false); }}
          toggleRight={() => { setRight(!right || focus); setFocus(false); }}
          toggleFocus={() => setFocus(!focus)} addNote={addNote} />
        <div className="app-body" data-code={graph && g.showBottom}
          onClickCapture={e => {
            if (!graph) return;
            const host = (e.target as Element).closest(".plotly-host");
            if (!host) return;
            const feature = plotFeatureFromTarget(e.target);
            if (feature) return inspect(feature);
            // Plotly places a transparent pan/zoom surface above the error bars.
            if (!["bar", "errorBar"].includes(g.spec.graphType)) return;
            for (const path of host.querySelectorAll(".errorbar path")) {
              const box = path.getBoundingClientRect();
              if (box.width + box.height > 0 && e.clientX >= box.left - 2 && e.clientX <= box.right + 2
                  && e.clientY >= box.top - 2 && e.clientY <= box.bottom + 2) {
                inspect("error");
                break;
              }
            }
          }}
          onContextMenu={e => {
            if (!graph || !(e.target as Element).closest(".preview-stage")) return;
            e.preventDefault();
            setMenu({ x: Math.min(e.clientX, window.innerWidth - 195), y: Math.min(e.clientY, window.innerHeight - 220) });
          }}>
          {left && !focus && <LeftRail {...props.leftRailProps} />}
          {appView === "publish" ? <Publication key={id} state={state}>
            {props.workspaceMainViewProps.renderGraphPreview(id, true)}
          </Publication> : <WorkspaceMainView {...props.workspaceMainViewProps} />}
          {showRight && (g.showBottom ? <StudioCode state={state} /> : special
            ? <RightInspectorRail {...props.rightInspectorRailProps} />
            : <StudioInspector key={id} state={state} target={target} marks={marks} jump={jump} clear={() => setMarks([])} />)}
        </div>
        <StudioStatus state={state} />
        {menu && <div className="studio-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
          {["Marks", "X-axis", "Y-axis", "Legend", "Error bars"].map((name, i) =>
            <button key={name} role="menuitem" onClick={() => {
              state.updateGraph(id, { showBottom: false });
              inspect(["trace", "x-axis", "y-axis", "legend", "error"][i]);
            }}>{name}</button>)}
          {state.isPlotlyLibrary && !g.scriptBacked && <button role="menuitem" onClick={addNote}>Add note</button>}
        </div>}
        <AppModals {...props.appModalsProps} />
        <ChartTypePaletteModal {...props.chartPaletteModalProps} />
        {state.actionNotice && <div className="action-toast">{state.actionNotice}</div>}
      </div>
    </StudioContext.Provider>
  );
}
