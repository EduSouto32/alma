import assert from "node:assert/strict";
import { test } from "node:test";
import { describeReview } from "./describeReview.mjs";

test("brings the verdict, each finding with file:line, the observation marked, and what was not checked", () => {
  const text = describeReview("review", {
    verdict: "FAILED",
    findings: [
      { file: "a/x.js", line: 7, defect: "no validation", fix: "validate", blocks: true },
      { file: "a/y.js", line: null, defect: "name bad", fix: "rename", blocks: false },
    ],
    notChecked: "concurrency",
  });
  assert.equal(text, "review: FAILED\n- a/x.js:7 no validation\n- observation: a/y.js name bad\nnot checked: concurrency");
});

test("without findings and without what was not checked, only the verdict", () => {
  assert.equal(describeReview("re-review", { verdict: "PASSED", findings: [], notChecked: "  " }), "re-review: PASSED");
});
