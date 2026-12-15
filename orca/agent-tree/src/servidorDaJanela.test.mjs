import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { iniciarServidorDaJanela } from "./servidorDaJanela.mjs";

let pasta, servidor, base, token;
const dados = { sessoes: [], geradoEm: 1 };

function pedir(caminho, { host } = {}) {
  const u = new URL(base);
  return new Promise((resolver, rejeitar) => {
    http
      .get({ host: "127.0.0.1", port: u.port, path: caminho, headers: { Host: host ?? u.host } }, (res) => {
        let corpo = "";
        res.on("data", (c) => (corpo += c));
        res.on("end", () => resolver({ status: res.statusCode, headers: res.headers, corpo }));
      })
      .on("error", rejeitar);
  });
}

before(async () => {
  pasta = mkdtempSync(join(tmpdir(), "janela-"));
  writeFileSync(join(pasta, "index.html"), "<h1>ok</h1>");
  writeFileSync(join(pasta, "janela.js"), "export {};");
  writeFileSync(join(pasta, "segredo.txt"), "nao");
  servidor = await iniciarServidorDaJanela({ pastaDaJanela: pasta, obterDados: () => dados });
  const u = new URL(servidor.url);
  token = u.pathname.split("/")[1];
  base = `http://${u.host}`;
});

after(async () => {
  await servidor.fechar();
  rmSync(pasta, { recursive: true, force: true });
});

test("escuta em 127.0.0.1 e a url traz um token de 32 bytes", () => {
  assert.match(servidor.url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{64}\/$/);
});

test("recusa pedido sem token", async () => {
  assert.equal((await pedir("/")).status, 403);
});

test("recusa pedido com token errado", async () => {
  assert.equal((await pedir("/errado/dados")).status, 403);
});

test("recusa Host diferente do esperado", async () => {
  assert.equal((await pedir(`/${token}/dados`, { host: "exemplo.com" })).status, 403);
});

test("devolve 404 para tentativa de sair da pasta com ..", async () => {
  assert.equal((await pedir(`/${token}/..%2Fpackage.json`)).status, 404);
  // Normalizado para /package.json: sai do prefixo do token e é recusado antes de procurar arquivo.
  assert.equal((await pedir(`/${token}/../package.json`)).status, 403);
});

test("devolve 404 para arquivo fora da lista", async () => {
  assert.equal((await pedir(`/${token}/segredo.txt`)).status, 404);
  assert.equal((await pedir(`/${token}/inexistente.js`)).status, 404);
});

test("serve index.html na raiz e arquivos estáticos da lista", async () => {
  const raiz = await pedir(`/${token}/`);
  assert.equal(raiz.status, 200);
  assert.equal(raiz.corpo, "<h1>ok</h1>");
  assert.match(raiz.headers["content-type"], /text\/html/);
  const js = await pedir(`/${token}/janela.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers["content-type"], /text\/javascript/);
});

test("/dados com token certo devolve o JSON e os cabeçalhos de segurança", async () => {
  const r = await pedir(`/${token}/dados`);
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.corpo), dados);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.equal(r.headers["x-content-type-options"], "nosniff");
  assert.match(r.headers["content-security-policy"], /default-src 'self'/);
});

test("chamar de novo reaproveita a mesma instância", async () => {
  const outra = await iniciarServidorDaJanela({ pastaDaJanela: pasta, obterDados: () => ({}) });
  assert.equal(outra.url, servidor.url);
});
