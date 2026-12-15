import assert from "node:assert/strict";
import { test } from "node:test";
import { decidirPelaCota } from "./decidirPelaCota.mjs";

test("limite exato: 79 fica normal e 80 entra no limite em qualquer janela", () => {
  assert.equal(
    decidirPelaCota({ claude: { sessao: 79, semana: 79 }, gemini: { sessao: 79, semana: 79 } }),
    "normal",
  );
  assert.equal(
    decidirPelaCota({ claude: { sessao: 80, semana: 10 }, gemini: { sessao: 79, semana: 79 } }),
    "claude-no-limite",
  );
  assert.equal(
    decidirPelaCota({ claude: { sessao: 10, semana: 80 }, gemini: { sessao: 79, semana: 79 } }),
    "claude-no-limite",
  );
  assert.equal(
    decidirPelaCota({ claude: { sessao: 79, semana: 79 }, gemini: { sessao: 80, semana: 10 } }),
    "gemini-no-limite",
  );
  assert.equal(
    decidirPelaCota({ claude: { sessao: 79, semana: 79 }, gemini: { sessao: 10, semana: 80 } }),
    "gemini-no-limite",
  );
  assert.equal(
    decidirPelaCota({ claude: { sessao: 80, semana: 10 }, gemini: { sessao: 10, semana: 80 } }),
    "os-dois-no-limite",
  );
});

test("cota desconhecida (null) não conta como no limite", () => {
  assert.equal(decidirPelaCota({ claude: null, gemini: null }), "normal");
  assert.equal(decidirPelaCota({ claude: null, gemini: { sessao: 80, semana: 0 } }), "gemini-no-limite");
  assert.equal(decidirPelaCota({ claude: { sessao: 0, semana: 80 }, gemini: null }), "claude-no-limite");
  assert.equal(
    decidirPelaCota({ claude: { sessao: null, semana: null }, gemini: { sessao: null, semana: 90 } }),
    "gemini-no-limite",
  );
});

test("respeita limite customizado", () => {
  assert.equal(
    decidirPelaCota({ claude: { sessao: 69, semana: 50 }, gemini: { sessao: 70, semana: 20 }, limite: 70 }),
    "gemini-no-limite",
  );
  assert.equal(
    decidirPelaCota({ claude: { sessao: 85, semana: 85 }, gemini: { sessao: 85, semana: 85 }, limite: 90 }),
    "normal",
  );
});
