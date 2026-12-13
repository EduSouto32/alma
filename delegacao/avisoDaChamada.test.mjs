import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { avisoDaChamada } from "./avisoDaChamada.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-aviso-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const MUITOS = { session_id: "s", tool_use_id: "t1", tool_name: "Bash", tool_input: { command: "cat a.cs b.cs c.cs d.cs e.cs f.cs g.cs h.cs" } };
const avisar = (nome, chamada) => avisoDaChamada(chamada, { pasta: join(raiz, nome), agora: Date.now() });

test("a sessão principal que lê demais é avisada", () => {
  assert.match(avisar("principal", MUITOS), /Aviso da alma/);
});

test("dentro de um agente, ou numa sessão aberta com --agent, não conta nem registra", () => {
  assert.equal(avisar("agente", { ...MUITOS, agent_id: "a1", agent_type: "explorador" }), null);
  assert.equal(avisar("agente", { ...MUITOS, agent_type: "implementador" }), null);
  assert.equal(existsSync(join(raiz, "agente")), false);
});

test("chamada sem sessão ou sem id não avisa", () => {
  assert.equal(avisar("sem", { ...MUITOS, session_id: undefined }), null);
  assert.equal(avisar("sem", { ...MUITOS, tool_use_id: undefined }), null);
});
