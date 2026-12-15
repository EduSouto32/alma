import assert from "node:assert/strict";
import { test } from "node:test";
import { toolAction } from "./toolAction.mjs";

test("a file becomes just its name, with forward or backward slashes", () => {
  assert.deepEqual(toolAction({ name: "Read", input: { file_path: "C:\\p\\src\\worker.mjs" } }), { ferramenta: "Read", alvo: "worker.mjs" });
  assert.deepEqual(toolAction({ name: "Edit", input: { file_path: "/p/src/panel.js" } }), { ferramenta: "Edit", alvo: "panel.js" });
});

test("a command shows only its first two words", () => {
  assert.deepEqual(toolAction({ name: "Bash", input: { command: "curl -H 'Authorization: x' https://a" } }), { ferramenta: "Bash", alvo: "curl -H" });
});

test("a search shows the pattern, cut at the limit", () => {
  const action = toolAction({ name: "Grep", input: { pattern: "x".repeat(60) } });
  assert.equal(action.alvo.length, 48);
});

test("an address shows only the domain", () => {
  assert.equal(toolAction({ name: "WebFetch", input: { url: "https://code.claude.com/docs/x?y=1" } }).alvo, "code.claude.com");
});

test("a block without a name is ignored and an unknown input has no target", () => {
  assert.equal(toolAction({ input: {} }), null);
  assert.equal(toolAction(null), null);
  assert.deepEqual(toolAction({ name: "Outra", input: { x: 1 } }), { ferramenta: "Outra", alvo: "" });
});
