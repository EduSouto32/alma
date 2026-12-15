import assert from "node:assert/strict";
import { test } from "node:test";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";
import { buildEnvironment } from "./buildEnvironment.mjs";
import { buildArguments } from "./buildArguments.mjs";
import { buildOpencodePrompt } from "./buildOpencodePrompt.mjs";
import { PRIVATE_PROFILE, PUBLIC_PROFILE } from "./opencodeProfiles.mjs";

const doAmbiente = (perfil) => JSON.parse(buildEnvironment({ pasta: "/p", pastaDeConfig: "/c", ambienteBase: {}, perfil }).OPENCODE_CONFIG_CONTENT);

test("sem perfil dito, o modelo e as permissões são os do privado", () => {
  const argumentos = buildArguments({ prompt: "p" });
  assert.equal(argumentos[argumentos.indexOf("-m") + 1], PRIVATE_MODEL);
  assert.deepEqual(doAmbiente(undefined), PRIVATE_CONFIG);
  assert.deepEqual(PRIVATE_PROFILE, { modelo: PRIVATE_MODEL, configuracao: PRIVATE_CONFIG, aviso: PINNED_NOTICE });
});

test("o perfil público troca o modelo e só libera a leitura de páginas da web", () => {
  const argumentos = buildArguments({ prompt: "p", perfil: PUBLIC_PROFILE });
  assert.equal(argumentos[argumentos.indexOf("-m") + 1], "opencode/nemotron-3.5-super-vl-free");
  assert.deepEqual(doAmbiente(PUBLIC_PROFILE), {
    ...PRIVATE_CONFIG,
    permission: { ...PRIVATE_CONFIG.permission, webfetch: "allow" },
  });
});

test("só o prompt do perfil público libera as páginas da web", () => {
  assert.doesNotMatch(buildOpencodePrompt({ tarefa: "T" }), /web/);
  assert.match(buildOpencodePrompt({ tarefa: "T" }, PUBLIC_PROFILE), /Páginas da web que a tarefa pedir você pode e deve ler/);
});
