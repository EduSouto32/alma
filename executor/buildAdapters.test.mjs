import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runOnAgy } from "./adapters/agy/runOnAgy.mjs";
import { runOnOpencode } from "./adapters/opencode/runOnOpencode.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { buildAdapters } from "./buildAdapters.mjs";

const AGENTES_REAIS = new URL("../agents", import.meta.url);
const parte = (papel, extras = {}) => ({ id: papel, papel, tarefa: "t", pronto: "p", ...extras });
const plano = (partes, check = "npm test") => ({ check, partes });

async function comAlma({ claude = "# Padrão\n@EU.md\n", eu = "Sou o dono.\n" } = {}, corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "soul-agents-teste-"));
  const soulAgents = path.join(raiz, "soul-agents");
  const temporaria = path.join(raiz, "tmp");
  await mkdir(temporaria);
  await mkdir(soulAgents);
  await cp(AGENTES_REAIS, path.join(soulAgents, "agents"), { recursive: true });
  if (claude !== null) await writeFile(path.join(soulAgents, "CLAUDE.md"), claude);
  if (eu !== null) await writeFile(path.join(soulAgents, "EU.md"), eu);
  try {
    await corpo({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria });
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
}

const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: { status: "PRONTO", resumo: "ok", pendente: "" } }) };

const comOpencode = () => "/bin/opencode";
const semOpencode = () => null;
const chavesDe = (montagem) => Object.keys(montagem.adaptadores).sort();

test("plano só de leitura no Gemini: agy e a reserva opencode, sem reviewer, sem exigir CLAUDE.md nem pasta temporária", async () => {
  const montagem = await buildAdapters({ plano: plano([parte("explorar")]), pastaDaAlma: path.join(tmpdir(), "nao-existe-alma"), localizar: comOpencode });
  assert.deepEqual(chavesDe(montagem), ["gemini", "opencode"]);
  assert.equal(montagem.adaptadores.gemini, runOnAgy);
  assert.equal(montagem.adaptadores.opencode, runOnOpencode);
  assert.equal(montagem.reviewer, undefined);
  assert.deepEqual(montagem.avisos, []);
  await montagem.limpar();
});

test("plano sem explorar não procura o OpenCode", () =>
  comAlma({}, async (opcoes) => {
    const localizar = () => assert.fail("não devia procurar o opencode");
    const montagem = await buildAdapters({ plano: plano([parte("front"), parte("regra", { revisar: true })]), ...opcoes, localizar });
    assert.deepEqual(montagem.avisos, []);
    await montagem.limpar();
  }));

test("front e mecanico ganham a reserva implementer, que roda com o check e o padrão, e limpar apaga a pasta", () =>
  comAlma({}, async (opcoes) => {
    for (const papel of ["front", "mecanico"]) {
      const montagem = await buildAdapters({ plano: plano([parte(papel)]), ...opcoes });
      assert.deepEqual(chavesDe(montagem), ["gemini", "implementer"]);
      assert.equal(montagem.reviewer, undefined);
      assert.deepEqual(montagem.avisos, []);

      const chamadas = [];
      const executarProcesso = async (pedido) => { chamadas.push(pedido); return sucesso; };
      await montagem.adaptadores.implementer(parte(papel), { pasta: path.join(opcoes.pastaDaAlma, "parte"), registro: path.join(opcoes.pastaTemporaria, "..", "r.log"), executarProcesso, readStatus: async () => "" });
      assert.ok(chamadas[0].argumentos.includes("Bash(npm test)"));

      await montagem.limpar();
      assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
    }
  }));

test("OpenCode não instalado: a reserva fica de fora e vira aviso", async () => {
  const montagem = await buildAdapters({ plano: plano([parte("explorar")]), localizar: semOpencode });
  assert.deepEqual(chavesDe(montagem), ["gemini"]);
  assert.equal(montagem.avisos.length, 1);
  assert.match(montagem.avisos[0], /reserva opencode indisponível: .*não foi encontrado no PATH/);
});

async function assertReservaImplementadorAusente(opcoes, motivo, planoDaMontagem = plano([parte("front")])) {
  const montagem = await buildAdapters({ plano: planoDaMontagem, ...opcoes });
  assert.deepEqual(chavesDe(montagem), ["gemini"]);
  assert.equal(montagem.avisos.length, 1);
  assert.match(montagem.avisos[0], /^reserva implementer indisponível: /);
  assert.match(montagem.avisos[0], motivo);
  assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  await montagem.limpar();
}

test("CLAUDE.md ausente: a reserva implementer vira aviso", () =>
  comAlma({ claude: null }, (opcoes) => assertReservaImplementadorAusente(opcoes, /CLAUDE\.md não encontrado/)));

test("agente implementer ausente: a reserva vira aviso", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agents", "implementer.md"));
    await assertReservaImplementadorAusente(opcoes, /agente "implementer" inválido/);
  }));

test("agente implementer inválido: a reserva vira aviso", () =>
  comAlma({}, async (opcoes) => {
    await writeFile(path.join(opcoes.pastaDaAlma, "agents", "implementer.md"), "sem frontmatter");
    await assertReservaImplementadorAusente(opcoes, /agente "implementer" inválido/);
  }));

test("check que o Claude não aceita: a reserva vira aviso e a pasta temporária é removida", () =>
  comAlma({}, (opcoes) => assertReservaImplementadorAusente(opcoes, /check/, plano([parte("front")], "npm test (x)"))));

test("erro inesperado ao preparar a reserva sobe, não vira aviso", () =>
  comAlma({ claude: null }, async (opcoes) => {
    await mkdir(path.join(opcoes.pastaDaAlma, "CLAUDE.md"));
    await assert.rejects(buildAdapters({ plano: plano([parte("front")]), ...opcoes }), (e) => e.code === "EISDIR");
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("reserva recusada pelo check não derruba o reviewer, e limpar apaga a pasta dele", () =>
  comAlma({}, async (opcoes) => {
    const montagem = await buildAdapters({ plano: plano([parte("front", { revisar: true })], "npm test (x)"), ...opcoes });
    assert.deepEqual(chavesDe(montagem), ["gemini"]);
    assert.equal(typeof montagem.reviewer, "function");
    assert.match(montagem.avisos[0], /reserva implementer indisponível/);
    await montagem.limpar();
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("sem o agente da reserva, o tester principal é montado mesmo assim", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agents", "implementer.md"));
    const montagem = await buildAdapters({ plano: plano([parte("front"), parte("testes-de-dados", { revisar: true })]), ...opcoes });
    assert.deepEqual(chavesDe(montagem), ["gemini", "tester"]);
    assert.match(montagem.avisos[0], /reserva implementer indisponível/);
    await montagem.limpar();
  }));

test("implementer principal e reserva ao mesmo tempo continua obrigatório", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agents", "implementer.md"));
    await assert.rejects(
      buildAdapters({ plano: plano([parte("front"), parte("regra", { revisar: true })]), ...opcoes }),
      (e) => e instanceof AdapterBuildError && /agente "implementer" inválido/.test(e.message),
    );
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("regra e testes-de-dados ganham implementer e tester; o padrão passado ao claude tem o EU.md", () =>
  comAlma({}, async (opcoes) => {
    const montagem = await buildAdapters({ plano: plano([parte("front"), parte("regra", { revisar: true }), parte("testes-de-dados", { revisar: true })]), ...opcoes });
    assert.deepEqual(Object.keys(montagem.adaptadores).sort(), ["gemini", "implementer", "tester"]);
    assert.equal(typeof montagem.reviewer, "function");

    const chamadas = [];
    const executarProcesso = async (pedido) => { chamadas.push(pedido); return sucesso; };
    await montagem.adaptadores.implementer(parte("regra"), { pasta: path.join(opcoes.pastaDaAlma, "parte"), registro: path.join(opcoes.pastaTemporaria, "..", "r.log"), executarProcesso, readStatus: async () => "" });
    const argumentos = chamadas[0].argumentos;
    const arquivoDoPadrao = argumentos[argumentos.indexOf("--append-system-prompt-file") + 1];
    assert.ok(arquivoDoPadrao.startsWith(opcoes.pastaTemporaria));
    assert.match(await readFile(arquivoDoPadrao, "utf8"), /Sou o dono\./);
    assert.ok(argumentos.includes("Bash(npm test)"));

    await montagem.limpar();
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("parte do Gemini com revisar: true também ganha o reviewer, e ele não leva terminal", () =>
  comAlma({}, async (opcoes) => {
    const montagem = await buildAdapters({ plano: plano([parte("front", { revisar: true })]), ...opcoes });
    assert.deepEqual(chavesDe(montagem), ["gemini", "implementer"]);
    const chamadas = [];
    const resposta = { veredito: "PASSOU", achados: [], naoConferido: "" };
    await montagem.reviewer(
      { parte: parte("front"), diff: "+x", modo: "normal" },
      { pasta: opcoes.pastaDaAlma, registro: path.join(opcoes.pastaTemporaria, "..", "r.log"), executarProcesso: async (p) => { chamadas.push(p); return { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: resposta }) }; } },
    );
    assert.ok(!chamadas[0].argumentos.some((a) => a.startsWith("Bash")));
    await montagem.limpar();
  }));

test("CLAUDE.md ausente recusa com mensagem, e sem EU.md a montagem segue", async () => {
  await comAlma({ claude: null }, async (opcoes) => {
    await assert.rejects(buildAdapters({ plano: plano([parte("regra", { revisar: true })]), ...opcoes }), (e) => e instanceof AdapterBuildError && /CLAUDE\.md/.test(e.message));
  });
  await comAlma({ eu: null }, async (opcoes) => {
    const montagem = await buildAdapters({ plano: plano([parte("regra", { revisar: true })]), ...opcoes });
    await montagem.limpar();
  });
});

test("agente inválido recusa com o nome e os erros, sem deixar pasta temporária", () =>
  comAlma({}, async (opcoes) => {
    await writeFile(path.join(opcoes.pastaDaAlma, "agents", "implementer.md"), "sem frontmatter");
    await assert.rejects(buildAdapters({ plano: plano([parte("regra", { revisar: true })]), ...opcoes }), (e) => e instanceof AdapterBuildError && /agente "implementer" inválido/.test(e.message));
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("agente ausente recusa com mensagem", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agents", "reviewer.md"));
    await assert.rejects(buildAdapters({ plano: plano([parte("front", { revisar: true })]), ...opcoes }), /agente "reviewer" inválido/);
  }));

test("check que não serve como regra recusa com mensagem e remove a pasta temporária", () =>
  comAlma({}, async (opcoes) => {
    await assert.rejects(buildAdapters({ plano: plano([parte("regra", { revisar: true })], "npm test (x)"), ...opcoes }), (e) => e instanceof AdapterBuildError && /check/.test(e.message));
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("plano só de Gemini aceita um check que não serviria ao Claude", async () => {
  const montagem = await buildAdapters({ plano: plano([parte("front")], "npm test (x)") });
  assert.deepEqual(chavesDe(montagem), ["gemini"]);
  await montagem.limpar();
});
