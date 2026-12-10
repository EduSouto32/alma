import assert from "node:assert/strict";
import { test } from "node:test";
import { bloqueado, casaCuringa, regrasDeLeitura, semComentarios } from "./bloqueiosDoOpencode.mjs";

test("tira comentários e vírgulas sobrando, mas não o que está dentro de texto", () => {
  const jsonc = '{\n  // linha\n  "url": "https://x.dev/a", /* bloco */\n  "lista": [1, 2,],\n}';
  assert.deepEqual(JSON.parse(semComentarios(jsonc)), { url: "https://x.dev/a", lista: [1, 2] });
});

test("aspas escapadas não confundem o fim do texto", () => {
  assert.deepEqual(JSON.parse(semComentarios('{ "a": "x\\"// y" }')), { a: 'x"// y' });
});

test("as regras de leitura vêm na ordem do arquivo", () => {
  const regras = regrasDeLeitura('{ "permission": { "read": { "*": "allow", "*.env": "deny" } } }');
  assert.deepEqual(regras, [{ padrao: "*", acao: "allow" }, { padrao: "*.env", acao: "deny" }]);
});

test("leitura como texto único vira uma regra para tudo", () => {
  assert.deepEqual(regrasDeLeitura('{ "permission": { "read": "deny" } }'), [{ padrao: "*", acao: "deny" }]);
});

test("configuração sem regra de leitura não bloqueia nada", () => {
  assert.deepEqual(regrasDeLeitura('{ "model": "x" }'), []);
});

test("configuração ilegível é erro, nunca 'sem bloqueio'", () => {
  assert.throws(() => regrasDeLeitura("{ quebrado"));
});

test("o curinga casa através de pastas e ignora maiúsculas", () => {
  assert.ok(casaCuringa("*.env", "a/b/.env"));
  assert.ok(casaCuringa("deploy/**", "deploy/x/y.sh"));
  assert.ok(casaCuringa("**/appsettings*.json", "/AppSettings.Development.json"));
  assert.ok(!casaCuringa("deploy/**", "frontend/deploy.ts"));
  assert.ok(casaCuringa("id_rs?", "id_rsa"));
});

test("pontos e parênteses do padrão são literais", () => {
  assert.ok(!casaCuringa("*.env", "a/benv"));
});

const REGRAS = [
  { padrao: "*", acao: "allow" },
  { padrao: "*.sql", acao: "deny" },
  { padrao: "**/appsettings*.json", acao: "deny" },
  { padrao: "deploy/**", acao: "deny" },
  { padrao: "db/migracoes/*.sql", acao: "allow" },
];

test("arquivo comum passa", () => {
  assert.equal(bloqueado("src/app.ts", REGRAS), false);
});

test("bloqueado por extensão, por pasta e na raiz", () => {
  assert.equal(bloqueado("dump.sql", REGRAS), true);
  assert.equal(bloqueado("deploy/painel.sh", REGRAS), true);
  assert.equal(bloqueado("appsettings.json", REGRAS), true);
});

test("a última regra que casa vale: a pasta liberada depois passa", () => {
  assert.equal(bloqueado("db/migracoes/001.sql", REGRAS), false);
});

test("barra invertida do Windows conta como barra", () => {
  assert.equal(bloqueado("deploy\\painel.sh", REGRAS), true);
});

test("sem regras, nada é bloqueado", () => {
  assert.equal(bloqueado(".env", []), false);
});
