import assert from "node:assert/strict";
import { test } from "node:test";
import { usoDaFerramenta } from "./usoDaFerramenta.mjs";

const bash = (command) => usoDaFerramenta("Bash", { command });

test("Read lê, Edit e Write mudam", () => {
  assert.deepEqual(usoDaFerramenta("Read", { file_path: "src/a.ts" }), { lidos: ["src/a.ts"], mudados: [], delegou: false });
  for (const f of ["Edit", "Write"]) assert.deepEqual(usoDaFerramenta(f, { file_path: "src/a.ts" }).mudados, ["src/a.ts"]);
});

test("abrir um agente é delegar, menos o revisor", () => {
  assert.equal(usoDaFerramenta("Agent", { subagent_type: "implementador" }).delegou, true);
  assert.equal(usoDaFerramenta("Agent", {}).delegou, true);
  assert.equal(usoDaFerramenta("Agent", { subagent_type: "revisor" }), null);
});

test("rodar o chamar ou o executor da alma é delegar; só ler o arquivo dele, não", () => {
  assert.equal(bash("node ~/alma/executor/chamar.mjs gemini --modo leitura").delegou, true);
  assert.equal(bash('node "C:/Users/U/alma/executor/executar.mjs" plano.json').delegou, true);
  assert.equal(usoDaFerramenta("PowerShell", { command: "node C:\\alma\\executor\\chamar.mjs opencode" }).delegou, true);
  assert.equal(bash("cat executor/chamar.mjs").delegou, false);
});

test("o que não lê, não muda e não delega não vira uso", () => {
  assert.equal(bash("git status"), null);
  assert.equal(usoDaFerramenta("Grep", { pattern: "x" }), null);
  assert.equal(usoDaFerramenta("Read", undefined), null);
});
