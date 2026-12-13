import assert from "node:assert/strict";
import { test } from "node:test";
import { comGanchoDeDelegacao } from "./ganchoDeDelegacao.mjs";

const SCRIPT = "C:\\Users\\User\\alma\\delegacao\\avisar.mjs";
const DO_ORCA = { hooks: [{ type: "command", command: "orca-agent-hook.exe" }] };

test("entra no PostToolUse com as ferramentas que conta, sem tirar o do Orca", () => {
  const { settings, mudou } = comGanchoDeDelegacao({ hooks: { PostToolUse: [DO_ORCA] } }, SCRIPT);
  assert.equal(mudou, true);
  const [orca, nosso] = settings.hooks.PostToolUse;
  assert.deepEqual(orca, DO_ORCA);
  assert.ok(nosso.matcher.split("|").includes("Read"));
  assert.deepEqual(nosso.hooks[0].args, ["C:/Users/User/alma/delegacao/avisar.mjs"]);
});

test("não duplica quando já está lá, e troca o que tem outro matcher", () => {
  const { settings } = comGanchoDeDelegacao({}, SCRIPT);
  assert.equal(comGanchoDeDelegacao(settings, SCRIPT).mudou, false);

  const antigo = structuredClone(settings);
  antigo.hooks.PostToolUse[0].matcher = "Read";
  const trocado = comGanchoDeDelegacao(antigo, SCRIPT);
  assert.equal(trocado.mudou, true);
  assert.deepEqual(trocado.settings, settings);
});
