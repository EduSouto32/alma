import assert from "node:assert/strict";
import { test } from "node:test";
import { ClaudeInvalidCheckError } from "./claudeErrors.mjs";
import { buildPermissionRules } from "./buildPermissionRules.mjs";

const FULL = ["Read", "Grep", "Glob", "Edit", "Write", "Bash"];

test("with a terminal, removes bare Bash and puts only the exact check and reading git, each rule on its own item", () => {
  assert.deepEqual(buildPermissionRules({ ferramentas: FULL, check: "npm test" }), [
    "Read", "Grep", "Glob", "Edit", "Write", "Bash(npm test)", "Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)",
  ]);
});

test("with a terminal and no check, only reading git", () => {
  assert.deepEqual(buildPermissionRules({ ferramentas: ["Bash"] }), ["Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);
});

test("without a terminal, no Bash, and the given check is ignored even when invalid", () => {
  assert.deepEqual(buildPermissionRules({ ferramentas: ["Read", "Grep"], check: "a (b)" }), ["Read", "Grep"]);
});

test("never returns bare Bash", () => {
  assert.ok(!buildPermissionRules({ ferramentas: FULL, check: "npm test" }).includes("Bash"));
});

test("a check with parentheses, a line break or empty is an explicit error", () => {
  for (const check of ["npm test (x)", "a\nb", "a\rb", "npm run (x", "npm *", "", "   ", 5]) {
    assert.throws(() => buildPermissionRules({ ferramentas: ["Bash"], check }), ClaudeInvalidCheckError, JSON.stringify(check));
  }
});

test("spaces at the ends of the check are removed from the rule", () => {
  assert.ok(buildPermissionRules({ ferramentas: ["Bash"], check: "  npm test  " }).includes("Bash(npm test)"));
});

test("no terminal rule is a prefix rule: no :* and no wildcard", () => {
  const rules = buildPermissionRules({ ferramentas: FULL, check: "npm test" });
  assert.ok(rules.filter((r) => r.startsWith("Bash(")).every((r) => !r.includes("*")));
});

test("a compound check goes whole into the exact rule", () => {
  assert.ok(buildPermissionRules({ ferramentas: ["Bash"], check: "npm run a && npm run b; npm run c" }).includes("Bash(npm run a && npm run b; npm run c)"));
});
