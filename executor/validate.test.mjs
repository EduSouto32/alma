import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const cli = fileURLToPath(new URL("./validate.mjs", import.meta.url));
const example = fileURLToPath(new URL("./plan/example.json", import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });

test("valid plan exits with 0 and shows the waves with who executes them", () => {
  const { status, stdout } = run(example);
  assert.equal(status, 0);
  assert.match(stdout, /Valid plan: 3 parts in 2 waves\. Check: npm test/);
  assert.match(stdout, /Wave 2: cancel-order \(implementer\), cancel-button \(gemini\)/);
});

test("the parts of explore are split between gemini and opencode", () => {
  const folder = mkdtempSync(join(tmpdir(), "soul-agents-plan-"));
  try {
    const planPath = join(folder, "plan.json");
    const parts = ["a", "b", "c"].map((id) => ({ id, role: "explore", task: `Where is ${id}?`, done: "The list." }));
    writeFileSync(planPath, JSON.stringify({ format: 1, objective: "x", check: "npm test", parts }));
    const { status, stdout } = run(planPath);
    assert.equal(status, 0);
    assert.match(stdout, /Wave 1: a \(gemini\), b \(opencode\), c \(gemini\)/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("invalid plan exits with 1 and lists the errors", () => {
  const folder = mkdtempSync(join(tmpdir(), "soul-agents-plan-"));
  try {
    const planPath = join(folder, "plan.json");
    writeFileSync(planPath, JSON.stringify({ format: 1, objective: "x", check: "y", parts: [] }));
    const { status, stderr } = run(planPath);
    assert.equal(status, 1);
    assert.match(stderr, /Invalid plan \(1 error\):\n- plan\.parts/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("no argument exits with 2 and shows the usage", () => {
  const { status, stderr } = run();
  assert.equal(status, 2);
  assert.match(stderr, /Usage: node executor\/validate\.mjs <plan\.json>/);
});
