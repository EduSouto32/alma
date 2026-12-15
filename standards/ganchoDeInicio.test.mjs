import assert from "node:assert/strict";
import { test } from "node:test";
import { comGanchoDeInicio } from "./ganchoDeInicio.mjs";

const SCRIPT = "C:\\Users\\User\\.claude\\standards\\sincronizar.mjs";
const NA_ALMA = "C:\\Users\\User\\alma\\standards\\sincronizar.mjs";

test("troca o gancho que aponta para outra pasta e mantém os do Orca", () => {
  const antes = comGanchoDeInicio({ hooks: { SessionStart: [DO_ORCA] } }, SCRIPT).settings;
  const { settings, mudou } = comGanchoDeInicio(antes, NA_ALMA);
  assert.equal(mudou, true);
  assert.deepEqual(settings.hooks.SessionStart[0], DO_ORCA);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/alma/standards/sincronizar.mjs"]);
});

test("um gancho nosso dentro do grupo de outro sai sem levar o do outro", () => {
  const misto = { hooks: { SessionStart: [{ hooks: [DO_ORCA.hooks[0], { type: "command", command: "node", args: ["x/standards/sincronizar.mjs"] }] }] } };
  const { settings } = comGanchoDeInicio(misto, NA_ALMA);
  assert.deepEqual(settings.hooks.SessionStart[0].hooks, [DO_ORCA.hooks[0]]);
  assert.equal(settings.hooks.SessionStart[1].hooks[0].args[0], "C:/Users/User/alma/standards/sincronizar.mjs");
});
const DO_ORCA = { hooks: [{ type: "command", command: "C:\\WINDOWS\\System32\\cmd.exe", args: ["/c", "orca-agent-hook.exe"] }] };

test("acrescenta o gancho sem tirar os do Orca nem as outras chaves", () => {
  const { settings, mudou } = comGanchoDeInicio(
    { model: "opus", hooks: { SessionStart: [DO_ORCA], Stop: [DO_ORCA] } },
    SCRIPT,
  );
  assert.equal(mudou, true);
  assert.equal(settings.model, "opus");
  assert.deepEqual(settings.hooks.Stop, [DO_ORCA]);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[0], DO_ORCA);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/.claude/standards/sincronizar.mjs"]);
});

test("não duplica quando o gancho já está lá", () => {
  const uma = comGanchoDeInicio({}, SCRIPT).settings;
  const { settings, mudou } = comGanchoDeInicio(uma, SCRIPT);
  assert.equal(mudou, false);
  assert.equal(settings.hooks.SessionStart.length, 1);
});

test("funciona num settings vazio ou ausente", () => {
  assert.equal(comGanchoDeInicio(undefined, SCRIPT).settings.hooks.SessionStart.length, 1);
});
