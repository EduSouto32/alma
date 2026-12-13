import assert from "node:assert/strict";
import { appendFileSync, existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { registrarUso } from "./registroDaSessao.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-registro-"));
after(() => rmSync(raiz, { recursive: true, force: true }));
const AGORA = Date.now();
const registrar = (pasta, sessao, id) => registrarUso({ pasta, sessao, uso: { id }, agora: AGORA });

test("cria a pasta na primeira vez e separa as sessões", () => {
  const pasta = join(raiz, "nova", "dentro");
  registrar(pasta, "s1", "a");
  assert.deepEqual(registrar(pasta, "s1", "b"), [{ id: "a" }, { id: "b" }]);
  assert.deepEqual(registrar(pasta, "s2", "c"), [{ id: "c" }]);
});

test("ignora a linha que outro gancho deixou pela metade", () => {
  const pasta = join(raiz, "metade");
  registrar(pasta, "s", "a");
  appendFileSync(join(pasta, "s.jsonl"), '{"id":\n');
  assert.deepEqual(registrar(pasta, "s", "b"), [{ id: "a" }, { id: "b" }]);
});

test("o nome da sessão não sai da pasta", () => {
  const pasta = join(raiz, "fuga");
  registrar(pasta, "../../x", "a");
  assert.equal(readdirSync(pasta).length, 1);
});

test("uma sessão nova apaga os registros com mais de 7 dias", () => {
  const pasta = join(raiz, "velhos");
  registrar(pasta, "recente", "a");
  const velho = join(pasta, "velho.jsonl");
  writeFileSync(velho, "");
  const oitoDias = new Date(AGORA - 8 * 24 * 60 * 60 * 1000);
  utimesSync(velho, oitoDias, oitoDias);
  registrar(pasta, "outra", "a");
  assert.equal(existsSync(velho), false);
  assert.equal(existsSync(join(pasta, "recente.jsonl")), true);
});
