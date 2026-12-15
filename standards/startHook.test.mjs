import assert from "node:assert/strict";
import { test } from "node:test";
import { withStartHook } from "./startHook.mjs";

const SCRIPT = "C:\\Users\\User\\.claude\\standards\\sync.mjs";
const NA_ALMA = "C:\\Users\\User\\soul-agents\\standards\\sync.mjs";

test("troca o gancho que aponta para outra pasta e mantém os do Orca", () => {
  const antes = withStartHook({ hooks: { SessionStart: [DO_ORCA] } }, SCRIPT).settings;
  const { settings, mudou } = withStartHook(antes, NA_ALMA);
  assert.equal(mudou, true);
  assert.deepEqual(settings.hooks.SessionStart[0], DO_ORCA);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/soul-agents/standards/sync.mjs"]);
});

test("um gancho nosso dentro do grupo de outro sai sem levar o do outro", () => {
  const misto = { hooks: { SessionStart: [{ hooks: [DO_ORCA.hooks[0], { type: "command", command: "node", args: ["x/standards/sync.mjs"] }] }] } };
  const { settings } = withStartHook(misto, NA_ALMA);
  assert.deepEqual(settings.hooks.SessionStart[0].hooks, [DO_ORCA.hooks[0]]);
  assert.equal(settings.hooks.SessionStart[1].hooks[0].args[0], "C:/Users/User/soul-agents/standards/sync.mjs");
});

test("um gancho de uma versão antiga (padroes/sincronizar.mjs) é trocado, não duplicado", () => {
  const antigo = { hooks: { SessionStart: [DO_ORCA, { hooks: [{ type: "command", command: "node", args: ["C:/Users/User/alma/padroes/sincronizar.mjs"] }] }] } };
  const { settings, mudou } = withStartHook(antigo, NA_ALMA);
  assert.equal(mudou, true);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/soul-agents/standards/sync.mjs"]);
});

const DO_ORCA = { hooks: [{ type: "command", command: "C:\\WINDOWS\\System32\\cmd.exe", args: ["/c", "orca-agent-hook.exe"] }] };

test("acrescenta o gancho sem tirar os do Orca nem as outras chaves", () => {
  const { settings, mudou } = withStartHook(
    { model: "opus", hooks: { SessionStart: [DO_ORCA], Stop: [DO_ORCA] } },
    SCRIPT,
  );
  assert.equal(mudou, true);
  assert.equal(settings.model, "opus");
  assert.deepEqual(settings.hooks.Stop, [DO_ORCA]);
  assert.equal(settings.hooks.SessionStart.length, 2);
  assert.deepEqual(settings.hooks.SessionStart[0], DO_ORCA);
  assert.deepEqual(settings.hooks.SessionStart[1].hooks[0].args, ["C:/Users/User/.claude/standards/sync.mjs"]);
});

test("não duplica quando o gancho já está lá", () => {
  const uma = withStartHook({}, SCRIPT).settings;
  const { settings, mudou } = withStartHook(uma, SCRIPT);
  assert.equal(mudou, false);
  assert.equal(settings.hooks.SessionStart.length, 1);
});

test("funciona num settings vazio ou ausente", () => {
  assert.equal(withStartHook(undefined, SCRIPT).settings.hooks.SessionStart.length, 1);
});
