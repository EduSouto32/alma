import assert from "node:assert/strict";
import { test } from "node:test";
import { comGanchosGlobais, ganchosGlobaisDe } from "./ganchosGlobais.mjs";

const PASTA = "C:\\Users\\User\\.claude\\hooks";
const GUARD = { type: "command", command: 'python3 "C:\\Users\\User\\.claude\\hooks\\hm-orbit\\guard_destructive.py"', timeout: 5, onFailure: "block" };
const INICIO = { type: "command", command: 'python3 "C:\\Users\\User\\.claude\\hooks\\hm-orbit\\session_start.py"', timeout: 5 };
const DO_ORCA = { type: "command", command: "C:\\WINDOWS\\System32\\cmd.exe", args: ["/c", "orca-agent-hook.exe"] };

const ORIGEM = {
  hooks: {
    SessionStart: [{ hooks: [DO_ORCA] }, { hooks: [INICIO] }],
    PreToolUse: [{ matcher: "Bash|Write|Edit", hooks: [GUARD] }],
  },
};

test("acha só os ganchos que rodam scripts da pasta global, com o matcher", () => {
  const achados = ganchosGlobaisDe(ORIGEM, PASTA);
  assert.deepEqual(achados.map((a) => [a.evento, a.matcher]), [["SessionStart", undefined], ["PreToolUse", "Bash|Write|Edit"]]);
});

test("leva os globais ao perfil sem tirar os do Orca", () => {
  const perfil = { model: "opus", hooks: { SessionStart: [{ hooks: [DO_ORCA] }] } };
  const { settings, mudou } = comGanchosGlobais(perfil, ganchosGlobaisDe(ORIGEM, PASTA));
  assert.equal(mudou, true);
  assert.equal(settings.model, "opus");
  assert.deepEqual(settings.hooks.SessionStart[0].hooks[0], DO_ORCA);
  assert.deepEqual(settings.hooks.PreToolUse, [{ matcher: "Bash|Write|Edit", hooks: [GUARD] }]);
  assert.deepEqual(perfil.hooks.SessionStart.length, 1, "não muda o objeto recebido");
});

test("não duplica quando o perfil já está em dia", () => {
  const globais = ganchosGlobaisDe(ORIGEM, PASTA);
  const uma = comGanchosGlobais({}, globais).settings;
  const { settings, mudou } = comGanchosGlobais(uma, globais);
  assert.equal(mudou, false);
  assert.equal(settings.hooks.PreToolUse.length, 1);
});

test("troca a versão antiga do mesmo gancho pela da origem", () => {
  const antigo = { ...GUARD, timeout: 2 };
  delete antigo.onFailure;
  const perfil = { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [antigo] }] } };
  const { settings, mudou } = comGanchosGlobais(perfil, ganchosGlobaisDe(ORIGEM, PASTA));
  assert.equal(mudou, true);
  assert.deepEqual(settings.hooks.PreToolUse, [{ matcher: "Bash|Write|Edit", hooks: [GUARD] }]);
});
