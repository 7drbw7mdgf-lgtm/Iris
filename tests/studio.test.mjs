import assert from "node:assert/strict";
import test from "node:test";
import { buildFigure } from "../src/plotlyGen.ts";
import { defaultSpec } from "../src/types.ts";
import { SAMPLE_DATASET as sample } from "../src/sampleIrisData.ts";
import { relayoutNotes, suggestAnalysis, templateStyle } from "../src/app/figureTools.ts";
import { inferSpecFromCode } from "../src/app/specInference.ts";

test("grouped raw marks retain their own row numbers and fitted traces have none", () => {
  const spec = { ...defaultSpec(sample), stat: "regression" };
  const { data } = buildFigure(spec, sample);
  assert.equal(data[1].customdata[0], 16);
  assert.equal(data[2].customdata[0], 32);
  assert.equal(data[3].customdata, undefined);
  const bar = buildFigure({ ...spec, graphType: "bar" }, sample);
  assert.equal(bar.data[0].customdata, undefined);
});

test("notes and multiple comparisons survive relayout on a negative axis", () => {
  const ds = { ...sample, rows: sample.rows.map(row => ({ ...row, "Sepal.Width": -row["Sepal.Width"] })) };
  const spec = {
    ...defaultSpec(ds), graphType: "box", notes: [{ text: "Note", x: 0.4, y: 0.6 }],
    comparisons: [
      { left: "setosa", right: "virginica", p: 0.003 },
      { left: "setosa", right: "versicolor", p: 0.12 },
    ],
  };
  const { layout } = buildFigure(spec, ds);
  assert.equal(layout.xaxis.title.text, "Species");
  assert.deepEqual(layout.annotations.map(a => a.text), ["Note", "**", "ns"]);
  assert.ok(layout.annotations[2].y > layout.annotations[1].y);
  assert.ok(layout.annotations[2].y < layout.yaxis.range[1]);
  assert.deepEqual(relayoutNotes(spec, { "annotations[0].x": 0.9, "annotations[1].text": "ignored" }, layout.annotations),
    [{ text: "Note", x: 0.9, y: 0.6 }]);
  assert.equal(buildFigure({ ...spec, orientation: "horizontal" }, ds).layout.annotations.length, 1);
});

test("figure-specific suggestions and templates preserve the meaning of source fields", () => {
  const spec = defaultSpec(sample);
  assert.equal(suggestAnalysis(spec, sample).tool, "correlation");
  assert.equal(suggestAnalysis({ ...spec, graphType: "box" }, sample).tool, "anova");
  const style = templateStyle({ ...spec, title: "Private", comparisons: [{ p: 0.03 }] });
  assert.equal(style.palette, spec.palette);
  for (const key of ["xVar", "title", "comparisons", "groupVar"]) assert.ok(!(key in style));
});

test("code inference keeps plot and axis titles distinct", () => {
  const edits = inferSpecFromCode('fig.update_layout(xaxis_title="Length", yaxis_title="Width")\nfig.update_layout(title="Plot")', sample);
  assert.equal(edits.title, "Plot");
  assert.equal(edits.xLabel, "Length");
  assert.equal(edits.yLabel, "Width");
});
