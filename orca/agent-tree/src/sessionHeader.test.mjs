import assert from "node:assert/strict";
import { test } from "node:test";
import { sessionHeader } from "./sessionHeader.mjs";

const lines = (...events) => events.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n");

test("uses the last title at the end of the file", () => {
  const fim = lines({ type: "ai-title", aiTitle: "Old" }, { type: "ai-title", aiTitle: "Producer migration" });
  assert.equal(sessionHeader({ inicio: "", fim }).titulo, "Producer migration");
});

test("a title renamed by the person takes precedence over the automatic one", () => {
  const fim = lines({ type: "custom-title", customTitle: "My name" }, { type: "ai-title", aiTitle: "Automatic" });
  assert.equal(sessionHeader({ inicio: "", fim }).titulo, "My name");
});

test("without a title at the end, looks at the start", () => {
  const inicio = lines({ type: "ai-title", aiTitle: "From the start" });
  assert.equal(sessionHeader({ inicio, fim: "" }).titulo, "From the start");
});

test("without a saved title, uses the person's first message, skipping the injected ones", () => {
  const inicio = lines(
    { type: "user", isMeta: true, message: { content: "meta" } },
    { type: "user", message: { content: "<command-name>/clear</command-name>" } },
    { type: "user", cwd: "/p/x", message: { content: [{ type: "text", text: "  let's   start\nthe migration " }] } },
  );
  assert.deepEqual(sessionHeader({ inicio, fim: "" }), { cwd: "/p/x", titulo: "let's start the migration" });
});

test("lines cut at the edges are ignored, and nothing readable gives an empty title", () => {
  assert.deepEqual(sessionHeader({ inicio: '{"type":"us', fim: 'tle":"x"}' }), { cwd: null, titulo: "" });
  assert.deepEqual(sessionHeader({}), { cwd: null, titulo: "" });
});

test("a long title is cut at 120 characters", () => {
  const fim = lines({ type: "ai-title", aiTitle: "a".repeat(300) });
  assert.equal(sessionHeader({ inicio: "", fim }).titulo.length, 120);
});
