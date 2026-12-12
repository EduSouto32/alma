import assert from "node:assert/strict";
import { test } from "node:test";
import { parteParaTeste, planoParaTeste } from "../plano/planoParaTeste.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { anotarEsperaDaParte, atualizarEstadoDaParte, criarRegistroDaExecucao } from "./registroDaExecucao.mjs";

const plano = planoParaTeste([
  parteParaTeste("parte-a", { papel: "explorar", arquivos: undefined, revisar: undefined }),
  parteParaTeste("parte-b", { papel: "regra" }),
]);

const entradaInicial = {
  id: "20260105-030409-a1b2",
  plano,
  base: "main",
  inicio: new Date(Date.UTC(2026, 0, 5, 3, 4, 9)),
};

test("cria o registro inicial a partir do plano com todas as partes pendentes", () => {
  const registro = criarRegistroDaExecucao(entradaInicial);
  assert.deepEqual(registro, {
    id: "20260105-030409-a1b2",
    objetivo: plano.objetivo,
    check: plano.check,
    base: "main",
    seguirNoLimite: false,
    inicio: "2026-01-05T03:04:09.000Z",
    partes: [
      { id: "parte-a", papel: "explorar", estado: "pendente", tentativas: 0, inicio: null, fim: null, atualizadoEm: null, resumo: null, log: null, worktree: null, sha: null, executor: null, motivoDaTroca: null, historico: [] },
      { id: "parte-b", papel: "regra", estado: "pendente", tentativas: 0, inicio: null, fim: null, atualizadoEm: null, resumo: null, log: null, worktree: null, sha: null, executor: null, motivoDaTroca: null, historico: [] },
    ],
  });
});

test("aceita seguirNoLimite true e normaliza instantes com toISOString", () => {
  const registro = criarRegistroDaExecucao({
    ...entradaInicial,
    seguirNoLimite: true,
    inicio: "2026-01-05T00:04:09-03:00",
  });
  assert.equal(registro.seguirNoLimite, true);
  assert.equal(registro.inicio, "2026-01-05T03:04:09.000Z");

  const rodando = atualizarEstadoDaParte(registro, {
    parte: "parte-a",
    estado: "rodando",
    instante: "2026-01-05T00:05:00-03:00",
  });
  assert.equal(rodando.partes[0].inicio, "2026-01-05T03:05:00.000Z");
  assert.equal(rodando.partes[0].atualizadoEm, "2026-01-05T03:05:00.000Z");
});

test("aplica transições de estado devolvendo um registro novo sem alterar o anterior", () => {
  const inicial = criarRegistroDaExecucao(entradaInicial);
  const copiaDoInicial = structuredClone(inicial);

  const rodando = atualizarEstadoDaParte(inicial, {
    parte: "parte-a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/parte-a.log",
  });

  assert.deepEqual(inicial, copiaDoInicial);
  assert.notEqual(rodando, inicial);
  assert.notEqual(rodando.partes, inicial.partes);
  assert.deepEqual(rodando.partes[0], {
    id: "parte-a",
    papel: "explorar",
    estado: "rodando",
    tentativas: 1,
    inicio: "2026-01-05T03:05:00.000Z",
    fim: null,
    atualizadoEm: "2026-01-05T03:05:00.000Z",
    resumo: null,
    log: "logs/parte-a.log",
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [],
  });
  assert.equal(rodando.partes[1].estado, "pendente");

  const copiaDoRodando = structuredClone(rodando);
  const pronta = atualizarEstadoDaParte(rodando, {
    parte: "parte-a",
    estado: "pronta",
    instante: new Date(Date.UTC(2026, 0, 5, 3, 6, 30)),
    resumo: "Lista de arquivos devolvida.",
  });

  assert.deepEqual(rodando, copiaDoRodando);
  assert.deepEqual(pronta.partes[0], {
    id: "parte-a",
    papel: "explorar",
    estado: "pronta",
    tentativas: 1,
    inicio: "2026-01-05T03:05:00.000Z",
    fim: "2026-01-05T03:06:30.000Z",
    atualizadoEm: "2026-01-05T03:06:30.000Z",
    resumo: "Lista de arquivos devolvida.",
    log: "logs/parte-a.log",
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [],
  });
});

test("nova tentativa após falha ou revisão sobe tentativas e guarda tentativas anteriores no histórico", () => {
  const inicial = criarRegistroDaExecucao(entradaInicial);
  const rodando1 = atualizarEstadoDaParte(inicial, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/parte-b-1.log",
  });
  const falhou1 = atualizarEstadoDaParte(rodando1, {
    parte: "parte-b",
    estado: "falhou",
    instante: "2026-01-05T03:06:00Z",
    resumo: "Teste de validação quebrou.",
  });
  const copiaDoFalhou1 = structuredClone(falhou1);

  const rodando2 = atualizarEstadoDaParte(falhou1, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:07:00Z",
    log: "logs/parte-b-2.log",
  });
  assert.deepEqual(falhou1, copiaDoFalhou1);
  assert.deepEqual(rodando2.partes[1], {
    id: "parte-b",
    papel: "regra",
    estado: "rodando",
    tentativas: 2,
    inicio: "2026-01-05T03:07:00.000Z",
    fim: null,
    atualizadoEm: "2026-01-05T03:07:00.000Z",
    resumo: null,
    log: "logs/parte-b-2.log",
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [
      {
        estado: "falhou",
        inicio: "2026-01-05T03:05:00.000Z",
        fim: "2026-01-05T03:06:00.000Z",
        resumo: "Teste de validação quebrou.",
        log: "logs/parte-b-1.log",
        worktree: null,
        sha: null,
        executor: null,
        motivoDaTroca: null,
      },
    ],
  });

  const revisao = atualizarEstadoDaParte(rodando2, {
    parte: "parte-b",
    estado: "aguardando-revisao",
    instante: "2026-01-05T03:08:00Z",
    resumo: "Implementação pronta para revisão.",
  });
  const rodando3 = atualizarEstadoDaParte(revisao, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:09:00Z",
    log: "logs/parte-b-3.log",
  });
  const revisao2 = atualizarEstadoDaParte(rodando3, {
    parte: "parte-b",
    estado: "aguardando-revisao",
    instante: "2026-01-05T03:10:00Z",
    resumo: "Correções da revisão aplicadas.",
  });
  const pronta = atualizarEstadoDaParte(revisao2, {
    parte: "parte-b",
    estado: "pronta",
    instante: "2026-01-05T03:11:00Z",
    resumo: "Aprovada na revisão.",
  });

  assert.deepEqual(pronta.partes[1], {
    id: "parte-b",
    papel: "regra",
    estado: "pronta",
    tentativas: 3,
    inicio: "2026-01-05T03:09:00.000Z",
    fim: "2026-01-05T03:11:00.000Z",
    atualizadoEm: "2026-01-05T03:11:00.000Z",
    resumo: "Aprovada na revisão.",
    log: "logs/parte-b-3.log",
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [
      {
        estado: "falhou",
        inicio: "2026-01-05T03:05:00.000Z",
        fim: "2026-01-05T03:06:00.000Z",
        resumo: "Teste de validação quebrou.",
        log: "logs/parte-b-1.log",
        worktree: null,
        sha: null,
        executor: null,
        motivoDaTroca: null,
      },
      {
        estado: "aguardando-revisao",
        inicio: "2026-01-05T03:07:00.000Z",
        fim: "2026-01-05T03:08:00.000Z",
        resumo: "Implementação pronta para revisão.",
        log: "logs/parte-b-2.log",
        worktree: null,
        sha: null,
        executor: null,
        motivoDaTroca: null,
      },
    ],
  });
});

test("bloqueio antes de rodar não cria tentativa nem histórico; bloqueio depois de rodar arquiva a tentativa ao retomar", () => {
  const inicial = criarRegistroDaExecucao(entradaInicial);
  const bloqueadaAntes = atualizarEstadoDaParte(inicial, {
    parte: "parte-b",
    estado: "bloqueada",
    instante: "2026-01-05T03:05:00Z",
    resumo: "Dependência falhou.",
  });
  assert.equal(bloqueadaAntes.partes[1].tentativas, 0);
  assert.equal(bloqueadaAntes.partes[1].inicio, null);
  assert.equal(bloqueadaAntes.partes[1].fim, null);
  assert.deepEqual(bloqueadaAntes.partes[1].historico, []);

  const voltouPendente = atualizarEstadoDaParte(bloqueadaAntes, {
    parte: "parte-b",
    estado: "pendente",
    instante: "2026-01-05T03:06:00Z",
  });
  assert.equal(voltouPendente.partes[1].tentativas, 0);
  assert.deepEqual(voltouPendente.partes[1].historico, []);

  const rodando1 = atualizarEstadoDaParte(voltouPendente, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:07:00Z",
    log: "logs/parte-b-1.log",
  });
  const bloqueadaDepois = atualizarEstadoDaParte(rodando1, {
    parte: "parte-b",
    estado: "bloqueada",
    instante: "2026-01-05T03:08:00Z",
    resumo: "Aguardando decisão.",
  });
  const pendenteDeNovo = atualizarEstadoDaParte(bloqueadaDepois, {
    parte: "parte-b",
    estado: "pendente",
    instante: "2026-01-05T03:09:00Z",
  });
  const rodando2 = atualizarEstadoDaParte(pendenteDeNovo, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:10:00Z",
    log: "logs/parte-b-2.log",
  });

  assert.equal(rodando2.partes[1].tentativas, 2);
  assert.deepEqual(rodando2.partes[1].historico, [
    {
      estado: "bloqueada",
      inicio: "2026-01-05T03:07:00.000Z",
      fim: "2026-01-05T03:08:00.000Z",
      resumo: "Aguardando decisão.",
      log: "logs/parte-b-1.log",
      worktree: null,
      sha: null,
      executor: null,
      motivoDaTroca: null,
    },
  ]);
});

test("registra os demais estados após rodando (falhou, aguardando-revisao, bloqueada) com resumo e log", () => {
  for (const destino of ["falhou", "aguardando-revisao", "bloqueada"]) {
    const inicial = criarRegistroDaExecucao(entradaInicial);
    const rodando = atualizarEstadoDaParte(inicial, {
      parte: "parte-b",
      estado: "rodando",
      instante: "2026-01-05T03:05:00Z",
    });
    const final = atualizarEstadoDaParte(rodando, {
      parte: "parte-b",
      estado: destino,
      instante: "2026-01-05T03:07:00Z",
      resumo: `Terminou em ${destino}`,
      log: `logs/${destino}.log`,
    });
    assert.equal(final.partes[1].estado, destino);
    assert.equal(final.partes[1].tentativas, 1);
    assert.equal(final.partes[1].inicio, "2026-01-05T03:05:00.000Z");
    assert.equal(final.partes[1].fim, "2026-01-05T03:07:00.000Z");
    assert.equal(final.partes[1].resumo, `Terminou em ${destino}`);
    assert.equal(final.partes[1].log, `logs/${destino}.log`);
  }
});

test("recusa transição inválida de uma parte, citando os dois estados", () => {
  const inicial = criarRegistroDaExecucao(entradaInicial);
  assert.throws(
    () => atualizarEstadoDaParte(inicial, { parte: "parte-a", estado: "pronta", instante: "2026-01-05T03:05:00Z" }),
    (erro) => erro instanceof ErroDeExecucao && erro.message.includes("pendente") && erro.message.includes("pronta"),
  );

  const rodando = atualizarEstadoDaParte(inicial, { parte: "parte-a", estado: "rodando", instante: "2026-01-05T03:05:00Z" });
  const pronta = atualizarEstadoDaParte(rodando, { parte: "parte-a", estado: "pronta", instante: "2026-01-05T03:06:00Z" });
  assert.throws(
    () => atualizarEstadoDaParte(pronta, { parte: "parte-a", estado: "rodando", instante: "2026-01-05T03:07:00Z" }),
    (erro) => erro instanceof ErroDeExecucao && erro.message.includes("pronta") && erro.message.includes("rodando"),
  );
});

test("recusa atualizar uma parte inexistente, citando o id dela", () => {
  const inicial = criarRegistroDaExecucao(entradaInicial);
  assert.throws(
    () => atualizarEstadoDaParte(inicial, { parte: "nao-existe", estado: "rodando", instante: "2026-01-05T03:05:00Z" }),
    (erro) => erro instanceof ErroDeExecucao && erro.message.includes("nao-existe"),
  );
});

test("valida o plano com validarPlano e converte os erros em ErroDeExecucao", () => {
  const casos = [
    [planoParaTeste([]), /ao menos uma parte/],
    [planoParaTeste([parteParaTeste("a"), parteParaTeste("a")]), /id repetido/],
    [planoParaTeste([parteParaTeste("a", { papel: "inexistente" })]), /papel: "inexistente" não existe/],
    [
      planoParaTeste([
        parteParaTeste("a", { dependeDe: ["b"] }),
        parteParaTeste("b", { dependeDe: ["a"] }),
      ]),
      /ciclo/,
    ],
    [
      planoParaTeste([
        parteParaTeste("a", { arquivos: ["src/x.mjs"] }),
        parteParaTeste("b", { arquivos: ["src/x.mjs"] }),
      ]),
      /podem rodar juntas/,
    ],
    [planoParaTeste([parteParaTeste("a")], { formato: 99 }), /formato/],
  ];

  for (const [planoInvalido, padrao] of casos) {
    assert.throws(
      () => criarRegistroDaExecucao({ ...entradaInicial, plano: planoInvalido }),
      (erro) => erro instanceof ErroDeExecucao && padrao.test(erro.message),
    );
  }
});

test("recusa entradas inválidas na criação e na atualização", () => {
  assert.throws(() => criarRegistroDaExecucao({ ...entradaInicial, id: "ID Invalido" }), ErroDeExecucao);
  assert.throws(() => criarRegistroDaExecucao({ ...entradaInicial, base: "  " }), ErroDeExecucao);
  assert.throws(() => criarRegistroDaExecucao({ ...entradaInicial, seguirNoLimite: "sim" }), ErroDeExecucao);
  assert.throws(() => criarRegistroDaExecucao({ ...entradaInicial, inicio: "nao-e-data" }), ErroDeExecucao);

  const inicial = criarRegistroDaExecucao(entradaInicial);
  assert.throws(
    () => atualizarEstadoDaParte(inicial, { parte: "parte-a", estado: "rodando", instante: new Date("invalida") }),
    ErroDeExecucao,
  );
  assert.throws(
    () => atualizarEstadoDaParte(inicial, { parte: "parte-a", estado: "rodando", instante: "2026-01-05T03:05:00Z", log: "   " }),
    ErroDeExecucao,
  );
});

test("anotarEsperaDaParte grava o motivo na parte pendente sem mudar estado nem contar tentativa, e rodar limpa o resumo", () => {
  const registro = criarRegistroDaExecucao(entradaInicial);
  const instante = new Date(Date.UTC(2026, 0, 5, 3, 5, 0));
  const esperando = anotarEsperaDaParte(registro, { parte: "parte-b", motivo: "Claude no limite da cota", instante });
  const parte = esperando.partes[1];
  assert.deepEqual([parte.estado, parte.tentativas, parte.resumo, parte.historico], ["pendente", 0, "Claude no limite da cota", []]);
  assert.equal(registro.partes[1].resumo, null, "o registro original não muda");
  const rodando = atualizarEstadoDaParte(esperando, { parte: "parte-b", estado: "rodando", instante });
  assert.deepEqual([rodando.partes[1].resumo, rodando.partes[1].tentativas], [null, 1]);
});

test("anotarEsperaDaParte recusa parte inexistente, parte que não está pendente e motivo vazio", () => {
  const registro = criarRegistroDaExecucao(entradaInicial);
  const instante = new Date(Date.UTC(2026, 0, 5, 3, 5, 0));
  assert.throws(() => anotarEsperaDaParte(registro, { parte: "x", motivo: "m", instante }), /não existe/);
  assert.throws(() => anotarEsperaDaParte(registro, { parte: "parte-a", motivo: " ", instante }), ErroDeExecucao);
  const rodando = atualizarEstadoDaParte(registro, { parte: "parte-a", estado: "rodando", instante });
  assert.throws(() => anotarEsperaDaParte(rodando, { parte: "parte-a", motivo: "m", instante }), /só parte pendente/);
});

const WORKTREE = { pasta: "/r.worktrees/e/parte-b", branch: "alma/e/parte-b", base: "abc", tentativa: 1 };
const mudar = (registro, estado, extras = {}, minuto = 5) =>
  atualizarEstadoDaParte(registro, { parte: "parte-b", estado, instante: `2026-01-05T03:0${minuto}:00Z`, ...extras });

test("o worktree entra com o rodando, o sha entra no desfecho e os dois ficam quando o estado muda sem informá-los", () => {
  const rodando = mudar(criarRegistroDaExecucao(entradaInicial), "rodando", { worktree: WORKTREE });
  assert.deepEqual(rodando.partes[1].worktree, WORKTREE);
  assert.equal(rodando.partes[1].sha, null);
  const aguardando = mudar(rodando, "aguardando-revisao", { sha: "def" }, 6);
  assert.deepEqual([aguardando.partes[1].worktree, aguardando.partes[1].sha], [WORKTREE, "def"]);
  const pronta = mudar(aguardando, "pronta", { resumo: "ok" }, 7);
  assert.deepEqual([pronta.partes[1].worktree, pronta.partes[1].sha], [WORKTREE, "def"]);
});

test("ao reiniciar a tentativa (rodando ou pendente) worktree e sha vão para o histórico e são zerados", () => {
  const falhou = mudar(mudar(criarRegistroDaExecucao(entradaInicial), "rodando", { worktree: WORKTREE }), "falhou", { sha: "def" }, 6);
  const rodando2 = mudar(falhou, "rodando", { worktree: { ...WORKTREE, tentativa: 2 } }, 7);
  assert.deepEqual([rodando2.partes[1].historico[0].worktree, rodando2.partes[1].historico[0].sha], [WORKTREE, "def"]);
  assert.equal(rodando2.partes[1].worktree.tentativa, 2);
  assert.equal(rodando2.partes[1].sha, null);

  const pendente = mudar(falhou, "pendente", {}, 7);
  assert.deepEqual([pendente.partes[1].worktree, pendente.partes[1].sha], [null, null]);
  assert.deepEqual([pendente.partes[1].historico[0].worktree, pendente.partes[1].historico[0].sha], [WORKTREE, "def"]);
  const semWorktree = mudar(pendente, "rodando", {}, 8);
  assert.equal(semWorktree.partes[1].worktree, null);
});

test("falhou → pronta (junção feita e não gravada) mantém worktree e sha; aguardando-revisao → pendente zera", () => {
  const falhou = mudar(mudar(criarRegistroDaExecucao(entradaInicial), "rodando", { worktree: WORKTREE }), "falhou", { sha: "def" }, 6);
  const pronta = mudar(falhou, "pronta", {}, 7);
  assert.deepEqual([pronta.partes[1].estado, pronta.partes[1].sha], ["pronta", "def"]);
  const aguardando = mudar(mudar(criarRegistroDaExecucao(entradaInicial), "rodando", { worktree: WORKTREE }), "aguardando-revisao", { sha: "def" }, 6);
  const pendente = mudar(aguardando, "pendente", {}, 7);
  assert.deepEqual([pendente.partes[1].estado, pendente.partes[1].worktree, pendente.partes[1].sha, pendente.partes[1].historico.length], ["pendente", null, null, 1]);
});

const executorDe = (parte) => [parte.executor, parte.motivoDaTroca];
const TROCA = { executor: "implementador", motivoDaTroca: "gemini no limite da cota" };

test("rodando sem troca guarda o executor com motivo null, e os dois ficam depois do desfecho", () => {
  const rodando = mudar(criarRegistroDaExecucao(entradaInicial), "rodando", { executor: "gemini" });
  assert.deepEqual(executorDe(rodando.partes[1]), ["gemini", null]);
  const pronta = mudar(rodando, "pronta", {}, 6);
  assert.deepEqual(executorDe(pronta.partes[1]), ["gemini", null]);
  assert.deepEqual(executorDe(pronta.partes[0]), [null, null], "a parte que nunca rodou fica sem executor");
});

test("rodando com troca guarda o executor e o motivo, e os dois ficam depois do desfecho", () => {
  const rodando = mudar(criarRegistroDaExecucao(entradaInicial), "rodando", TROCA);
  assert.deepEqual(executorDe(rodando.partes[1]), [TROCA.executor, TROCA.motivoDaTroca]);
  const falhou = mudar(rodando, "falhou", { executor: null, motivoDaTroca: null }, 6);
  assert.deepEqual(executorDe(falhou.partes[1]), [TROCA.executor, TROCA.motivoDaTroca]);
});

test("nova tentativa arquiva o executor e o motivo anteriores no histórico", () => {
  const falhou = mudar(mudar(criarRegistroDaExecucao(entradaInicial), "rodando", TROCA), "falhou", {}, 6);
  const rodando2 = mudar(falhou, "rodando", { executor: "gemini" }, 7);
  assert.deepEqual(executorDe(rodando2.partes[1].historico[0]), [TROCA.executor, TROCA.motivoDaTroca]);
  assert.deepEqual(executorDe(rodando2.partes[1]), ["gemini", null]);

  const pendente = mudar(falhou, "pendente", {}, 7);
  assert.deepEqual(executorDe(pendente.partes[1]), [null, null]);
  assert.deepEqual(executorDe(pendente.partes[1].historico[0]), [TROCA.executor, TROCA.motivoDaTroca]);
});

test("recusa executor e motivoDaTroca vazios, que não são texto ou fora da ida para rodando", () => {
  const inicial = criarRegistroDaExecucao(entradaInicial);
  for (const campo of ["executor", "motivoDaTroca"]) {
    for (const valor of ["  ", 7]) {
      assert.throws(() => mudar(inicial, "rodando", { [campo]: valor }), (erro) => erro instanceof ErroDeExecucao && erro.message.includes(campo));
    }
    const rodando = mudar(inicial, "rodando");
    assert.throws(() => mudar(rodando, "pronta", { [campo]: "gemini" }, 6), /só entra quando a parte vai para "rodando"/);
  }
});

test("registro antigo, sem executor nem motivoDaTroca, continua legível e vira null", () => {
  const antigo = criarRegistroDaExecucao(entradaInicial);
  for (const parte of antigo.partes) { delete parte.executor; delete parte.motivoDaTroca; }
  const bloqueada = mudar(antigo, "bloqueada");
  assert.deepEqual(executorDe(bloqueada.partes[1]), [null, null]);

  const rodando = mudar(antigo, "rodando");
  delete rodando.partes[1].executor;
  delete rodando.partes[1].motivoDaTroca;
  const falhou = mudar(rodando, "falhou", {}, 6);
  assert.deepEqual(executorDe(falhou.partes[1]), [null, null]);
  delete falhou.partes[1].executor;
  delete falhou.partes[1].motivoDaTroca;
  const rodando2 = mudar(falhou, "rodando", {}, 7);
  assert.deepEqual(executorDe(rodando2.partes[1].historico[0]), [null, null]);
});

test("registro antigo, sem worktree nem sha, continua legível e entra no histórico como null", () => {
  const antigo = criarRegistroDaExecucao(entradaInicial);
  for (const parte of antigo.partes) { delete parte.worktree; delete parte.sha; }
  const rodando = mudar(antigo, "rodando");
  assert.deepEqual([rodando.partes[1].worktree, rodando.partes[1].sha], [null, null]);
  const falhou = mudar(rodando, "falhou", {}, 6);
  assert.deepEqual([falhou.partes[1].worktree, falhou.partes[1].sha], [null, null]);
  const rodando2 = mudar(falhou, "rodando", {}, 7);
  assert.deepEqual([rodando2.partes[1].historico[0].worktree, rodando2.partes[1].historico[0].sha], [null, null]);
});
