import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { partForTest as part, planForTest as plan } from "./planForTest.mjs";
import { validatePlan } from "./validatePlan.mjs";

/** Validates and checks that some error matches the pattern. */
function refuse(input, pattern) {
  const result = validatePlan(input);
  assert.equal(result.valid, false, "should be invalid");
  assert.equal(result.waves, null);
  assert.ok(result.errors.some((error) => pattern.test(error)), `no error matches ${pattern}: ${JSON.stringify(result.errors)}`);
  return result;
}

test("the example plan is valid and has two waves", async () => {
  const example = JSON.parse(await readFile(new URL("./example.json", import.meta.url), "utf8"));
  assert.deepEqual(validatePlan(example), {
    valid: true,
    errors: [],
    waves: [["where-is-the-order"], ["cancel-order", "cancel-button"]],
  });
});

test("a minimal plan with one part is valid", () => {
  assert.deepEqual(validatePlan(plan()), { valid: true, errors: [], waves: [["a"]] });
});

test("refuses what is not an object", () => {
  for (const input of [null, [], "x", 1]) refuse(input, /JSON object/);
});

test("refuses a format other than the current one, and a missing goal and check", () => {
  refuse(plan(undefined, { format: 2 }), /plan\.format/);
  refuse(plan(undefined, { objective: " " }), /plan\.objective/);
  refuse(plan(undefined, { check: undefined }), /plan\.check/);
});

test("refuses a plan without parts", () => {
  refuse(plan([]), /at least one part/);
  refuse(plan(undefined, { parts: undefined }), /at least one part/);
});

test("refuses an unknown field in the plan and in a part (a typo does not pass silently)", () => {
  refuse(plan(undefined, { obejtivo: "x" }), /plan\.obejtivo: unknown field/);
  refuse(plan([part("a", { dependedOn: [] })]), /part "a"\.dependedOn: unknown field/);
});

test("returns all the errors at once, not only the first", () => {
  const { errors } = validatePlan(plan([part("a", { role: "x", done: "" }), part("B")], { check: "" }));
  assert.ok(errors.length >= 4, JSON.stringify(errors));
});

test("refuses an id outside the shape and a repeated id", () => {
  refuse(plan([part("Domain")]), /parts\[0\]\.id/);
  refuse(plan([part("a b")]), /parts\[0\]\.id/);
  refuse(plan([part("a"), part("a", { files: ["other/"] })]), /part "a": repeated id/);
});

test("refuses a role that is not in the table", () => {
  refuse(plan([part("a", { role: "review" })]), /role: "review" does not exist/);
});

test("task: requires text and accepts up to 15 lines, not 16", () => {
  refuse(plan([part("a", { task: "" })]), /task: write the task/);
  assert.equal(validatePlan(plan([part("a", { task: Array(15).fill("line").join("\n") })])).valid, true);
  refuse(plan([part("a", { task: Array(16).fill("line").join("\r\n") })]), /16 lines/);
});

test("requires a done criterion", () => {
  refuse(plan([part("a", { done: undefined })]), /done: state the done criterion/);
});

test("startPaths: accepts up to 3 paths, not 4", () => {
  assert.equal(validatePlan(plan([part("a", { startPaths: ["x", "y", "z"] })])).valid, true);
  refuse(plan([part("a", { startPaths: ["w", "x", "y", "z"] })]), /startPaths: 4 paths/);
});

test("refuses an invalid or secret path in files and in startPaths", () => {
  refuse(plan([part("a", { files: ["../outside/"] })]), /files\[0\].*leaves the repository/);
  refuse(plan([part("a", { startPaths: [".env"] })]), /startPaths\[0\].*secret/);
});

test("a role that writes must declare its files", () => {
  refuse(plan([part("a", { files: [] })]), /the role "rule" writes/);
  refuse(plan([part("a", { role: "front", files: undefined })]), /the role "front" writes/);
});

test("rule and data-tests require review: true; front and mechanical do not", () => {
  refuse(plan([part("a", { review: undefined })]), /"rule" an error loses data/);
  refuse(plan([part("a", { role: "data-tests", review: false })]), /"data-tests" an error loses data/);
  assert.equal(validatePlan(plan([part("a", { role: "front", review: undefined })])).valid, true);
  assert.equal(validatePlan(plan([part("a", { role: "mechanical", review: false })])).valid, true);
});

test("files that is not a list gives a single error", () => {
  const { errors } = validatePlan(plan([part("a", { files: "src/" })]));
  assert.deepEqual(errors, ['part "a".files: a list of paths']);
});

test("a role that only reads declares no files and asks for no review", () => {
  assert.equal(validatePlan(plan([part("a", { role: "explore", files: undefined, review: undefined })])).valid, true);
  refuse(plan([part("a", { role: "explore", review: undefined })]), /only reads; remove the files/);
  refuse(plan([part("a", { role: "explore", files: undefined, review: true })]), /there is no diff to review/);
});

test("review only accepts a boolean", () => {
  refuse(plan([part("a", { review: "sim" })]), /review: true or false/);
});

test("dependsOn: a list of ids, without the part itself and without an id that does not exist", () => {
  refuse(plan([part("a", { dependsOn: "b" })]), /dependsOn: a list/);
  refuse(plan([part("a", { dependsOn: ["a"] })]), /cannot depend on itself/);
  refuse(plan([part("a", { dependsOn: ["ghost"] })]), /part "ghost" does not exist/);
});

test("refuses a cycle and shows the path", () => {
  const cycle = [part("a", { dependsOn: ["b"] }), part("b", { dependsOn: ["a"] })];
  refuse(plan(cycle), /cycle: a → b → a/);
});

test("refuses two parts that can run together touching the same file", () => {
  const parts = [part("a", { files: ["src/record.ts"] }), part("b", { files: ["src/"] })];
  refuse(plan(parts), /"a" and "b" can run together.*src\/record\.ts/);
});

test("refuses a conflict between parallel parts even in different waves", () => {
  // c is in wave 2, d in wave 1, but d does not wait for c nor c for d.
  const parts = [
    part("a", { files: ["src/a/"] }),
    part("c", { files: ["src/shared.ts"], dependsOn: ["a"] }),
    part("d", { files: ["src/shared.ts"] }),
  ];
  refuse(plan(parts), /"c" and "d" can run together/);
});

test("accepts the same file in parts in sequence, even indirectly", () => {
  const parts = [
    part("a", { files: ["src/shared.ts"] }),
    part("b", { files: ["src/b/"], dependsOn: ["a"] }),
    part("c", { files: ["src/shared.ts"], dependsOn: ["b"] }),
  ];
  assert.deepEqual(validatePlan(plan(parts)).waves, [["a"], ["b"], ["c"]]);
});
