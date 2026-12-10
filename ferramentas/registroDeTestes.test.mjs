import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { gravarRegistro, lerCabecalho, registrosDesde } from "./registroDeTestes.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-registros-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const dados = (extra) => ({ projeto: "/p/um", alvo: ".", pilha: "node", codigo: 0, quando: "2026-12-09T10:00:00.000Z", ...extra });

test("grava a saída inteira com o cabeçalho e lê o cabeçalho de volta", () => {
  const pasta = join(raiz, "gravar");
  const caminho = gravarRegistro(dados(), "linha 1\nlinha 2", pasta);
  assert.deepEqual(lerCabecalho(caminho), dados());
  assert.ok(readFileSync(caminho, "utf8").endsWith("linha 1\nlinha 2"));
});

test("arquivo que não é registro da alma não tem cabeçalho", () => {
  const caminho = join(raiz, "outro.log");
  writeFileSync(caminho, "qualquer coisa\n");
  assert.equal(lerCabecalho(caminho), null);
});

test("registros desde um instante: só os do projeto, só os novos, em ordem", () => {
  const pasta = join(raiz, "desde");
  const antigo = gravarRegistro(dados({ quando: "2026-12-09T09:00:00.000Z" }), "", pasta);
  utimesSync(antigo, new Date("2020-01-01"), new Date("2020-01-01"));
  gravarRegistro(dados({ quando: "2026-12-09T10:00:02.000Z" }), "", pasta);
  gravarRegistro(dados({ quando: "2026-12-09T10:00:01.000Z" }), "", pasta);
  gravarRegistro(dados({ projeto: "/p/outro", quando: "2026-12-09T10:00:03.000Z" }), "", pasta);
  writeFileSync(join(pasta, "lixo.log"), "sem cabeçalho");
  const achados = registrosDesde("/P/UM", new Date("2026-01-01"), pasta).map((r) => r.dados.quando);
  assert.deepEqual(achados, ["2026-12-09T10:00:01.000Z", "2026-12-09T10:00:02.000Z"]);
});

test("sem pasta de registros, nenhum registro", () => {
  assert.deepEqual(registrosDesde("/p/um", new Date(0), join(raiz, "nao-existe")), []);
});
