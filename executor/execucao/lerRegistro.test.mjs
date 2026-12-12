import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planoParaTeste } from "../plano/planoParaTeste.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { lerRegistro } from "./lerRegistro.mjs";
import { ARQUIVO_DO_REGISTRO, atualizarEstadoDaParte, criarRegistroDaExecucao } from "./registroDaExecucao.mjs";

let raiz;
before(async () => {
  raiz = await mkdtemp(path.join(tmpdir(), "alma-ler-registro-"));
});
after(() => rm(raiz, { recursive: true, force: true, maxRetries: 3 }));

const registroBase = criarRegistroDaExecucao({
  id: "20260105-030409-a1b2",
  plano: planoParaTeste(),
  base: "main",
  inicio: "2026-01-05T03:04:09Z",
});

test("lê exatamente o registro gravado (inclusive depois de substituído)", async () => {
  const pasta = path.join(raiz, "ida-e-volta");
  await gravarRegistro(pasta, registroBase);
  assert.deepEqual(await lerRegistro(pasta), registroBase);

  const atualizado = atualizarEstadoDaParte(registroBase, {
    parte: "a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/a.log",
  });
  await gravarRegistro(pasta, atualizado);
  assert.deepEqual(await lerRegistro(pasta), atualizado);
});

test("aceita execucao.json gravado com BOM UTF-8", async () => {
  const pasta = path.join(raiz, "com-bom");
  await mkdir(pasta, { recursive: true });
  await writeFile(path.join(pasta, ARQUIVO_DO_REGISTRO), `\uFEFF${JSON.stringify(registroBase)}`, "utf8");
  assert.deepEqual(await lerRegistro(pasta), registroBase);
});

test("pasta sem execucao.json lança ErroDeExecucao com o caminho e ENOENT", async () => {
  const pasta = path.join(raiz, "ausente");
  await assert.rejects(
    lerRegistro(pasta),
    (erro) => erro instanceof ErroDeExecucao && erro.message.includes(ARQUIVO_DO_REGISTRO) && erro.message.includes("ENOENT"),
  );
});

test("JSON quebrado lança ErroDeExecucao com o caminho", async () => {
  const pasta = path.join(raiz, "quebrado");
  await mkdir(pasta, { recursive: true });
  await writeFile(path.join(pasta, ARQUIVO_DO_REGISTRO), "{ id: ", "utf8");
  await assert.rejects(
    lerRegistro(pasta),
    (erro) => erro instanceof ErroDeExecucao && erro.message.includes(ARQUIVO_DO_REGISTRO) && /JSON inválido/.test(erro.message),
  );
});

test("JSON válido fora da forma de registro lança ErroDeExecucao com o caminho", async () => {
  for (const [nome, conteudo] of [
    ["nulo", "null"],
    ["lista", "[]"],
    ["vazio", "{}"],
    ["id-vazio", JSON.stringify({ id: "   ", partes: [] })],
  ]) {
    const pasta = path.join(raiz, `forma-${nome}`);
    await mkdir(pasta, { recursive: true });
    await writeFile(path.join(pasta, ARQUIVO_DO_REGISTRO), conteudo, "utf8");
    await assert.rejects(
      lerRegistro(pasta),
      (erro) => erro instanceof ErroDeExecucao && erro.message.includes(ARQUIVO_DO_REGISTRO) && /inválido/.test(erro.message),
    );
  }
});

test("recusa partes inválidas (não objeto, id, papel ou estado desconhecido) citando o caminho", async () => {
  const casos = [
    ["parte-nula", [null], /partes\[0\] inválida/],
    ["id-vazio", [{ id: "", papel: "regra", estado: "pendente" }], /partes\[0\]\.id inválido/],
    ["id-espacos", [{ id: "   ", papel: "regra", estado: "pendente" }], /partes\[0\]\.id inválido/],
    ["id-numero", [{ id: 123, papel: "regra", estado: "pendente" }], /partes\[0\]\.id inválido/],
    [
      "id-repetido",
      [
        { id: "a", papel: "regra", estado: "pendente" },
        { id: "a", papel: "front", estado: "pendente" },
      ],
      /partes\[1\]\.id repetido/,
    ],
    ["papel-vazio", [{ id: "a", papel: "", estado: "pendente" }], /partes\[0\]\.papel inválido/],
    ["papel-desconhecido", [{ id: "a", papel: "desconhecido", estado: "pendente" }], /partes\[0\]\.papel inválido/],
    ["papel-prototype", [{ id: "a", papel: "toString", estado: "pendente" }], /partes\[0\]\.papel inválido/],
    ["estado-desconhecido", [{ id: "a", papel: "regra", estado: "desconhecido" }], /partes\[0\]\.estado inválido/],
    ["estado-prototype", [{ id: "a", papel: "regra", estado: "toString" }], /partes\[0\]\.estado inválido/],
    ["estado-nulo", [{ id: "a", papel: "regra", estado: null }], /partes\[0\]\.estado inválido/],
  ];

  for (const [nome, partes, padrao] of casos) {
    const pasta = path.join(raiz, `parte-${nome}`);
    await mkdir(pasta, { recursive: true });
    await writeFile(
      path.join(pasta, ARQUIVO_DO_REGISTRO),
      JSON.stringify({ ...registroBase, partes }),
      "utf8",
    );
    await assert.rejects(
      lerRegistro(pasta),
      (erro) => erro instanceof ErroDeExecucao && erro.message.includes(ARQUIVO_DO_REGISTRO) && padrao.test(erro.message),
      `esperava erro em ${nome}`,
    );
  }
});

test("recusa pasta vazia ou que não é texto", async () => {
  await assert.rejects(lerRegistro(""), ErroDeExecucao);
  await assert.rejects(lerRegistro("   "), ErroDeExecucao);
  await assert.rejects(lerRegistro(null), ErroDeExecucao);
});
