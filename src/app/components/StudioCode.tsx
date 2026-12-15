import { isTauriRuntime } from "../exportUtils";
import BottomPanel from "../../components/BottomPanel";
import type { IrisState } from "../hooks/useIrisState";
import { LIBRARIES } from "../../components/inspector/inspectorHelpers";
import type { GraphLibrary } from "../types";

export function StudioCode({ state: s }: { state: IrisState }) {
  const { activeGraph: g, graphCtrl: ctrl } = s;
  return <aside className="studio-code">
    <div className="studio-code-tools">
      <select aria-label="Render engine" value={g.graphLibrary}
        onChange={e => ctrl.portActiveGraphToLibrary(e.target.value as GraphLibrary)}>
        {LIBRARIES.map(lib => <option key={lib.id} value={lib.id}>{lib.label}</option>)}
      </select>
      <label title="Runs edited scripts in the desktop app"><input type="checkbox" disabled={!isTauriRuntime()} checked={s.renderer.autoRender}
        onChange={e => s.renderer.setAutoRender(e.target.checked)} /> Auto-render edits</label>
    </div>
    <BottomPanel key={s.activeGraphId} variant="full" dataset={s.activeGraphDataset} spec={g.spec}
      graphLibrary={g.graphLibrary} pythonLibrary={g.graphLibrary === "ggplot2" ? "plotly" : g.graphLibrary}
      code={g.rCodeDirty || g.loadedRScriptName ? g.rCode : s.generatedCode} codeDirty={g.rCodeDirty}
      pythonCode={s.pythonCode} pythonCodeDirty={g.pythonCodeDirty}
      rLibraries={g.rLibraries} loadedRScriptName={g.loadedRScriptName} loadedPythonScriptName={g.loadedPythonScriptName}
      onRLibrariesChange={rLibraries => s.updateGraph(s.activeGraphId, { rLibraries })}
      onCodeChange={code => { ctrl.updateRCode(code); s.renderer.requestAutoRender("r", code); }}
      onPythonCodeChange={code => { ctrl.updatePythonCode(code); s.renderer.requestAutoRender("py", code); }}
      onLoadRScript={ctrl.loadRScript} onLoadPythonScript={ctrl.loadPythonScript}
      onResetCode={ctrl.resetRCode} onResetPythonCode={ctrl.resetPythonCode}
      linkedFeature={ctrl.codeFigureLinking ? ctrl.linkedCodeFeature : null}
      onHoverFeature={ctrl.codeFigureLinking ? ctrl.setLinkedCodeFeature : undefined} />
  </aside>;
}
