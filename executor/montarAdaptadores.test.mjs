import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { rodarNoAgy } from "./adaptadores/agy/rodarNoAgy.mjs";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";
import { montarAdaptadores } from "./montarAdaptadores.mjs";

const AGENTES_REAIS = new URL("../agentes", import.meta.url);
const parte = (papel, extras = {}) => ({ id: papel, papel, tarefa: "t", pronto: "p", ...extras });
const plano = (partes, check = "npm test") => ({ check, partes });

async function comAlma({ claude = "# Padrão\n@EU.md\n", eu = "Sou o dono.\n" } = {}, corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "alma-teste-"));
  const alma = path.join(raiz, "alma");
  const temporaria = path.join(raiz, "tmp");
  await mkdir(temporaria);
  await mkdir(alma);
  await cp(AGENTES_REAIS, path.join(alma, "agentes"), { recursive: true });
  if (claude !== null) await writeFile(path.join(alma, "CLAUDE.md"), claude);
  if (eu !== null) await writeFile(path.join(alma, "EU.md"), eu);
  try {
    await corpo({ pastaDaAlma: alma, pastaTemporaria: temporaria });
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
}

const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: { status: "PRONTO", resumo: "ok", pendente: "" } }) };

test("plano só de Gemini: só o adaptador do agy, sem revisor, sem exigir CLAUDE.md nem pasta temporária", async () => {
  const montagem = await montarAdaptadores({ plano: plano([parte("front"), parte("explorar")]), pastaDaAlma: path.join(tmpdir(), "nao-existe-alma") });
  assert.deepEqual(Object.keys(montagem.adaptadores), ["gemini"]);
  assert.equal(montagem.adaptadores.gemini, rodarNoAgy);
  assert.equal(montagem.revisor, undefined);
  await montagem.limpar();
});

test("regra e testes-de-dados ganham implementador e testador; o padrão passado ao claude tem o EU.md", () =>
  comAlma({}, async (opcoes) => {
    const montagem = await montarAdaptadores({ plano: plano([parte("front"), parte("regra", { revisar: true }), parte("testes-de-dados", { revisar: true })]), ...opcoes });
    assert.deepEqual(Object.keys(montagem.adaptadores).sort(), ["gemini", "implementador", "testador"]);
    assert.equal(typeof montagem.revisor, "function");

    const chamadas = [];
    const executarProcesso = async (pedido) => { chamadas.push(pedido); return sucesso; };
    await montagem.adaptadores.implementador(parte("regra"), { pasta: path.join(opcoes.pastaDaAlma, "parte"), registro: path.join(opcoes.pastaTemporaria, "..", "r.log"), executarProcesso, lerStatus: async () => "" });
    const argumentos = chamadas[0].argumentos;
    const arquivoDoPadrao = argumentos[argumentos.indexOf("--append-system-prompt-file") + 1];
    assert.ok(arquivoDoPadrao.startsWith(opcoes.pastaTemporaria));
    assert.match(await readFile(arquivoDoPadrao, "utf8"), /Sou o dono\./);
    assert.ok(argumentos.includes("Bash(npm test)"));

    await montagem.limpar();
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("parte do Gemini com revisar: true também ganha o revisor, e ele não leva terminal", () =>
  comAlma({}, async (opcoes) => {
    const montagem = await montarAdaptadores({ plano: plano([parte("front", { revisar: true })]), ...opcoes });
    assert.deepEqual(Object.keys(montagem.adaptadores), ["gemini"]);
    const chamadas = [];
    const resposta = { veredito: "PASSOU", achados: [], naoConferido: "" };
    await montagem.revisor(
      { parte: parte("front"), diff: "+x", modo: "normal" },
      { pasta: opcoes.pastaDaAlma, registro: path.join(opcoes.pastaTemporaria, "..", "r.log"), executarProcesso: async (p) => { chamadas.push(p); return { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: resposta }) }; } },
    );
    assert.ok(!chamadas[0].argumentos.some((a) => a.startsWith("Bash")));
    await montagem.limpar();
  }));

test("CLAUDE.md ausente recusa com mensagem, e sem EU.md a montagem segue", async () => {
  await comAlma({ claude: null }, async (opcoes) => {
    await assert.rejects(montarAdaptadores({ plano: plano([parte("regra", { revisar: true })]), ...opcoes }), (e) => e instanceof ErroDeMontagemDosAdaptadores && /CLAUDE\.md/.test(e.message));
  });
  await comAlma({ eu: null }, async (opcoes) => {
    const montagem = await montarAdaptadores({ plano: plano([parte("regra", { revisar: true })]), ...opcoes });
    await montagem.limpar();
  });
});

test("agente inválido recusa com o nome e os erros, sem deixar pasta temporária", () =>
  comAlma({}, async (opcoes) => {
    await writeFile(path.join(opcoes.pastaDaAlma, "agentes", "implementador.md"), "sem frontmatter");
    await assert.rejects(montarAdaptadores({ plano: plano([parte("regra", { revisar: true })]), ...opcoes }), (e) => e instanceof ErroDeMontagemDosAdaptadores && /agente "implementador" inválido/.test(e.message));
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("agente ausente recusa com mensagem", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agentes", "revisor.md"));
    await assert.rejects(montarAdaptadores({ plano: plano([parte("front", { revisar: true })]), ...opcoes }), /agente "revisor" inválido/);
  }));

test("check que não serve como regra recusa com mensagem e remove a pasta temporária", () =>
  comAlma({}, async (opcoes) => {
    await assert.rejects(montarAdaptadores({ plano: plano([parte("regra", { revisar: true })], "npm test (x)"), ...opcoes }), (e) => e instanceof ErroDeMontagemDosAdaptadores && /check/.test(e.message));
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("plano só de Gemini aceita um check que não serviria ao Claude", async () => {
  const montagem = await montarAdaptadores({ plano: plano([parte("front")], "npm test (x)") });
  assert.deepEqual(Object.keys(montagem.adaptadores), ["gemini"]);
});
