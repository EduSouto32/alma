import assert from "node:assert/strict";
import { test } from "node:test";
import { validarRespostaDoRevisor } from "./validarRespostaDoRevisor.mjs";

const achado = (bloqueia) => ({ arquivo: "a.js", linha: 1, defeito: "d", correcao: "c", bloqueia });
const resposta = (veredito, achados = [], naoConferido = "") => ({ veredito, achados, naoConferido });

test("respostas coerentes são válidas, inclusive PASSOU com observação e naoConferido", () => {
  assert.equal(validarRespostaDoRevisor(resposta("PASSOU", [achado(false)], "carga")), null);
  assert.equal(validarRespostaDoRevisor(resposta("FALHOU", [achado(true), achado(false)])), null);
  assert.equal(validarRespostaDoRevisor(resposta("NAO_PROVADO")), null);
});

test("PASSOU com achado que bloqueia e FALHOU sem nenhum são inválidos", () => {
  assert.match(validarRespostaDoRevisor(resposta("PASSOU", [achado(true)])), /PASSOU com achado que bloqueia/);
  assert.match(validarRespostaDoRevisor(resposta("FALHOU", [achado(false)])), /sem nenhum achado que bloqueie/);
  assert.match(validarRespostaDoRevisor(resposta("FALHOU")), /sem nenhum achado que bloqueie/);
});

test("forma errada: não objeto, veredito desconhecido, achados fora de lista, achado sem bloqueia", () => {
  assert.ok(validarRespostaDoRevisor(null));
  assert.ok(validarRespostaDoRevisor({ veredito: "TALVEZ", achados: [] }));
  assert.ok(validarRespostaDoRevisor({ veredito: "PASSOU", achados: "nada" }));
  assert.match(validarRespostaDoRevisor(resposta("FALHOU", [{ arquivo: "a", defeito: "d" }])), /bloqueia/);
});
