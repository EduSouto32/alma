import { test } from "node:test";
import assert from "node:assert/strict";
import { abrirEmJanela, localizarNavegador, MENSAGEM_SEM_NAVEGADOR } from "./abrirEmJanela.mjs";

test("falha com mensagem clara quando não há navegador", () => {
  assert.throws(() => abrirEmJanela("http://127.0.0.1:1/", { localizar: () => null }), { message: MENSAGEM_SEM_NAVEGADOR });
});

test("abre em modo app sem shell", () => {
  let chamada;
  const processo = { on() {}, unref() {} };
  abrirEmJanela("http://127.0.0.1:1/?t=x", {
    localizar: () => "C:\\chrome\\chrome.exe",
    iniciar: (...args) => ((chamada = args), processo),
  });
  assert.equal(chamada[0], "C:\\chrome\\chrome.exe");
  assert.deepEqual(chamada[1], ["--app=http://127.0.0.1:1/?t=x", "--new-window"]);
  assert.equal(chamada[2].shell, false);
});

test("sem nenhum navegador, devolve null", () => {
  assert.equal(localizarNavegador({}, () => false), null);
});

test("prefere o Edge quando os dois existem", () => {
  assert.match(localizarNavegador({ ProgramFiles: "C:\\PF" }, () => true), /msedge\.exe$/);
});

test("sem Edge, acha o Chrome, inclusive instalado só para o usuário", () => {
  const achado = localizarNavegador({ ProgramFiles: "C:\\PF", LOCALAPPDATA: "C:\\U\\L" }, (c) => c.startsWith("C:\\U\\L") && c.endsWith("chrome.exe"));
  assert.match(achado, /chrome\.exe$/);
});

test("sem as variáveis do Windows, usa os caminhos padrão", () => {
  const achado = localizarNavegador({}, (c) => c === "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
  assert.equal(achado, "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
});
