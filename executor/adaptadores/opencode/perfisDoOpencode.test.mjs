import assert from "node:assert/strict";
import { test } from "node:test";
import { AVISO_FIXO } from "./avisoFixo.mjs";
import { CONFIGURACAO_PRIVADA, MODELO_PRIVADO } from "./configuracaoPrivada.mjs";
import { montarAmbiente } from "./montarAmbiente.mjs";
import { montarArgumentos } from "./montarArgumentos.mjs";
import { montarPromptDoOpencode } from "./montarPromptDoOpencode.mjs";
import { PERFIL_PRIVADO, PERFIL_PUBLICO } from "./perfisDoOpencode.mjs";

const doAmbiente = (perfil) => JSON.parse(montarAmbiente({ pasta: "/p", pastaDeConfig: "/c", ambienteBase: {}, perfil }).OPENCODE_CONFIG_CONTENT);

test("sem perfil dito, o modelo e as permissões são os do privado", () => {
  const argumentos = montarArgumentos({ prompt: "p" });
  assert.equal(argumentos[argumentos.indexOf("-m") + 1], MODELO_PRIVADO);
  assert.deepEqual(doAmbiente(undefined), CONFIGURACAO_PRIVADA);
  assert.deepEqual(PERFIL_PRIVADO, { modelo: MODELO_PRIVADO, configuracao: CONFIGURACAO_PRIVADA, aviso: AVISO_FIXO });
});

test("o perfil público troca o modelo e só libera a leitura de páginas da web", () => {
  const argumentos = montarArgumentos({ prompt: "p", perfil: PERFIL_PUBLICO });
  assert.equal(argumentos[argumentos.indexOf("-m") + 1], "opencode/nemotron-3.5-super-vl-free");
  assert.deepEqual(doAmbiente(PERFIL_PUBLICO), {
    ...CONFIGURACAO_PRIVADA,
    permission: { ...CONFIGURACAO_PRIVADA.permission, webfetch: "allow" },
  });
});

test("só o prompt do perfil público libera as páginas da web", () => {
  assert.doesNotMatch(montarPromptDoOpencode({ tarefa: "T" }), /web/);
  assert.match(montarPromptDoOpencode({ tarefa: "T" }, PERFIL_PUBLICO), /Páginas da web que a tarefa pedir você pode e deve ler/);
});
