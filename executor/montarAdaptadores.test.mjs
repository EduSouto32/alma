import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { rodarNoAgy } from "./adaptadores/agy/rodarNoAgy.mjs";
import { rodarNoOpencode } from "./adaptadores/opencode/rodarNoOpencode.mjs";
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

const comOpencode = () => "/bin/opencode";
const semOpencode = () => null;
const chavesDe = (montagem) => Object.keys(montagem.adaptadores).sort();

test("plano só de leitura no Gemini: agy e a reserva opencode, sem revisor, sem exigir CLAUDE.md nem pasta temporária", async () => {
  const montagem = await montarAdaptadores({ plano: plano([parte("explorar")]), pastaDaAlma: path.join(tmpdir(), "nao-existe-alma"), localizar: comOpencode });
  assert.deepEqual(chavesDe(montagem), ["gemini", "opencode"]);
  assert.equal(montagem.adaptadores.gemini, rodarNoAgy);
  assert.equal(montagem.adaptadores.opencode, rodarNoOpencode);
  assert.equal(montagem.revisor, undefined);
  assert.deepEqual(montagem.avisos, []);
  await montagem.limpar();
});

test("plano sem explorar não procura o OpenCode", () =>
  comAlma({}, async (opcoes) => {
    const localizar = () => assert.fail("não devia procurar o opencode");
    const montagem = await montarAdaptadores({ plano: plano([parte("front"), parte("regra", { revisar: true })]), ...opcoes, localizar });
    assert.deepEqual(montagem.avisos, []);
    await montagem.limpar();
  }));

test("front e mecanico ganham a reserva implementador, que roda com o check e o padrão, e limpar apaga a pasta", () =>
  comAlma({}, async (opcoes) => {
    for (const papel of ["front", "mecanico"]) {
      const montagem = await montarAdaptadores({ plano: plano([parte(papel)]), ...opcoes });
      assert.deepEqual(chavesDe(montagem), ["gemini", "implementador"]);
      assert.equal(montagem.revisor, undefined);
      assert.deepEqual(montagem.avisos, []);

      const chamadas = [];
      const executarProcesso = async (pedido) => { chamadas.push(pedido); return sucesso; };
      await montagem.adaptadores.implementador(parte(papel), { pasta: path.join(opcoes.pastaDaAlma, "parte"), registro: path.join(opcoes.pastaTemporaria, "..", "r.log"), executarProcesso, lerStatus: async () => "" });
      assert.ok(chamadas[0].argumentos.includes("Bash(npm test)"));

      await montagem.limpar();
      assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
    }
  }));

test("OpenCode não instalado: a reserva fica de fora e vira aviso", async () => {
  const montagem = await montarAdaptadores({ plano: plano([parte("explorar")]), localizar: semOpencode });
  assert.deepEqual(chavesDe(montagem), ["gemini"]);
  assert.equal(montagem.avisos.length, 1);
  assert.match(montagem.avisos[0], /reserva opencode indisponível: .*não foi encontrado no PATH/);
});

async function assertReservaImplementadorAusente(opcoes, motivo, planoDaMontagem = plano([parte("front")])) {
  const montagem = await montarAdaptadores({ plano: planoDaMontagem, ...opcoes });
  assert.deepEqual(chavesDe(montagem), ["gemini"]);
  assert.equal(montagem.avisos.length, 1);
  assert.match(montagem.avisos[0], /^reserva implementador indisponível: /);
  assert.match(montagem.avisos[0], motivo);
  assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  await montagem.limpar();
}

test("CLAUDE.md ausente: a reserva implementador vira aviso", () =>
  comAlma({ claude: null }, (opcoes) => assertReservaImplementadorAusente(opcoes, /CLAUDE\.md não encontrado/)));

test("agente implementador ausente: a reserva vira aviso", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agentes", "implementador.md"));
    await assertReservaImplementadorAusente(opcoes, /agente "implementador" inválido/);
  }));

test("agente implementador inválido: a reserva vira aviso", () =>
  comAlma({}, async (opcoes) => {
    await writeFile(path.join(opcoes.pastaDaAlma, "agentes", "implementador.md"), "sem frontmatter");
    await assertReservaImplementadorAusente(opcoes, /agente "implementador" inválido/);
  }));

test("check que o Claude não aceita: a reserva vira aviso e a pasta temporária é removida", () =>
  comAlma({}, (opcoes) => assertReservaImplementadorAusente(opcoes, /check/, plano([parte("front")], "npm test (x)"))));

test("erro inesperado ao preparar a reserva sobe, não vira aviso", () =>
  comAlma({ claude: null }, async (opcoes) => {
    await mkdir(path.join(opcoes.pastaDaAlma, "CLAUDE.md"));
    await assert.rejects(montarAdaptadores({ plano: plano([parte("front")]), ...opcoes }), (e) => e.code === "EISDIR");
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("reserva recusada pelo check não derruba o revisor, e limpar apaga a pasta dele", () =>
  comAlma({}, async (opcoes) => {
    const montagem = await montarAdaptadores({ plano: plano([parte("front", { revisar: true })], "npm test (x)"), ...opcoes });
    assert.deepEqual(chavesDe(montagem), ["gemini"]);
    assert.equal(typeof montagem.revisor, "function");
    assert.match(montagem.avisos[0], /reserva implementador indisponível/);
    await montagem.limpar();
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

test("sem o agente da reserva, o testador principal é montado mesmo assim", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agentes", "implementador.md"));
    const montagem = await montarAdaptadores({ plano: plano([parte("front"), parte("testes-de-dados", { revisar: true })]), ...opcoes });
    assert.deepEqual(chavesDe(montagem), ["gemini", "testador"]);
    assert.match(montagem.avisos[0], /reserva implementador indisponível/);
    await montagem.limpar();
  }));

test("implementador principal e reserva ao mesmo tempo continua obrigatório", () =>
  comAlma({}, async (opcoes) => {
    await rm(path.join(opcoes.pastaDaAlma, "agentes", "implementador.md"));
    await assert.rejects(
      montarAdaptadores({ plano: plano([parte("front"), parte("regra", { revisar: true })]), ...opcoes }),
      (e) => e instanceof ErroDeMontagemDosAdaptadores && /agente "implementador" inválido/.test(e.message),
    );
    assert.deepEqual(await readdir(opcoes.pastaTemporaria), []);
  }));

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
    assert.deepEqual(chavesDe(montagem), ["gemini", "implementador"]);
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
  assert.deepEqual(chavesDe(montagem), ["gemini"]);
  await montagem.limpar();
});
