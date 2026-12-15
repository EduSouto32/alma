import assert from "node:assert/strict";
import { test } from "node:test";
import { partForTest, planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { noteWaitingPart, updatePartState, createExecutionRecord } from "./executionRecord.mjs";

const plano = planForTest([
  partForTest("parte-a", { papel: "explorar", arquivos: undefined, revisar: undefined }),
  partForTest("parte-b", { papel: "regra" }),
]);

const initialInput = {
  id: "20260105-030409-a1b2",
  plano,
  base: "main",
  inicio: new Date(Date.UTC(2026, 0, 5, 3, 4, 9)),
};

test("creates the initial record from the plan with all parts pending", () => {
  const record = createExecutionRecord(initialInput);
  assert.deepEqual(record, {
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

test("accepts seguirNoLimite true and normalizes instants with toISOString", () => {
  const record = createExecutionRecord({
    ...initialInput,
    seguirNoLimite: true,
    inicio: "2026-01-05T00:04:09-03:00",
  });
  assert.equal(record.seguirNoLimite, true);
  assert.equal(record.inicio, "2026-01-05T03:04:09.000Z");

  const running = updatePartState(record, {
    parte: "parte-a",
    estado: "rodando",
    instante: "2026-01-05T00:05:00-03:00",
  });
  assert.equal(running.partes[0].inicio, "2026-01-05T03:05:00.000Z");
  assert.equal(running.partes[0].atualizadoEm, "2026-01-05T03:05:00.000Z");
});

test("applies state transitions returning a new record without altering the previous one", () => {
  const initial = createExecutionRecord(initialInput);
  const copyOfInitial = structuredClone(initial);

  const running = updatePartState(initial, {
    parte: "parte-a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/parte-a.log",
  });

  assert.deepEqual(initial, copyOfInitial);
  assert.notEqual(running, initial);
  assert.notEqual(running.partes, initial.partes);
  assert.deepEqual(running.partes[0], {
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
  assert.equal(running.partes[1].estado, "pendente");

  const copyOfRunning = structuredClone(running);
  const ready = updatePartState(running, {
    parte: "parte-a",
    estado: "pronta",
    instante: new Date(Date.UTC(2026, 0, 5, 3, 6, 30)),
    resumo: "File list returned.",
  });

  assert.deepEqual(running, copyOfRunning);
  assert.deepEqual(ready.partes[0], {
    id: "parte-a",
    papel: "explorar",
    estado: "pronta",
    tentativas: 1,
    inicio: "2026-01-05T03:05:00.000Z",
    fim: "2026-01-05T03:06:30.000Z",
    atualizadoEm: "2026-01-05T03:06:30.000Z",
    resumo: "File list returned.",
    log: "logs/parte-a.log",
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [],
  });
});

test("a new attempt after failure or review raises the attempts and keeps the previous attempts in the history", () => {
  const initial = createExecutionRecord(initialInput);
  const running1 = updatePartState(initial, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/parte-b-1.log",
  });
  const failed1 = updatePartState(running1, {
    parte: "parte-b",
    estado: "falhou",
    instante: "2026-01-05T03:06:00Z",
    resumo: "Validation test broke.",
  });
  const copyOfFailed1 = structuredClone(failed1);

  const running2 = updatePartState(failed1, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:07:00Z",
    log: "logs/parte-b-2.log",
  });
  assert.deepEqual(failed1, copyOfFailed1);
  assert.deepEqual(running2.partes[1], {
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
        resumo: "Validation test broke.",
        log: "logs/parte-b-1.log",
        worktree: null,
        sha: null,
        executor: null,
        motivoDaTroca: null,
      },
    ],
  });

  const review = updatePartState(running2, {
    parte: "parte-b",
    estado: "aguardando-revisao",
    instante: "2026-01-05T03:08:00Z",
    resumo: "Implementation ready for review.",
  });
  const running3 = updatePartState(review, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:09:00Z",
    log: "logs/parte-b-3.log",
  });
  const review2 = updatePartState(running3, {
    parte: "parte-b",
    estado: "aguardando-revisao",
    instante: "2026-01-05T03:10:00Z",
    resumo: "Review fixes applied.",
  });
  const ready = updatePartState(review2, {
    parte: "parte-b",
    estado: "pronta",
    instante: "2026-01-05T03:11:00Z",
    resumo: "Approved in review.",
  });

  assert.deepEqual(ready.partes[1], {
    id: "parte-b",
    papel: "regra",
    estado: "pronta",
    tentativas: 3,
    inicio: "2026-01-05T03:09:00.000Z",
    fim: "2026-01-05T03:11:00.000Z",
    atualizadoEm: "2026-01-05T03:11:00.000Z",
    resumo: "Approved in review.",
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
        resumo: "Validation test broke.",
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
        resumo: "Implementation ready for review.",
        log: "logs/parte-b-2.log",
        worktree: null,
        sha: null,
        executor: null,
        motivoDaTroca: null,
      },
    ],
  });
});

test("a block before running creates no attempt or history; a block after running archives the attempt when resumed", () => {
  const initial = createExecutionRecord(initialInput);
  const blockedBefore = updatePartState(initial, {
    parte: "parte-b",
    estado: "bloqueada",
    instante: "2026-01-05T03:05:00Z",
    resumo: "Dependency failed.",
  });
  assert.equal(blockedBefore.partes[1].tentativas, 0);
  assert.equal(blockedBefore.partes[1].inicio, null);
  assert.equal(blockedBefore.partes[1].fim, null);
  assert.deepEqual(blockedBefore.partes[1].historico, []);

  const returnedToPending = updatePartState(blockedBefore, {
    parte: "parte-b",
    estado: "pendente",
    instante: "2026-01-05T03:06:00Z",
  });
  assert.equal(returnedToPending.partes[1].tentativas, 0);
  assert.deepEqual(returnedToPending.partes[1].historico, []);

  const running1 = updatePartState(returnedToPending, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:07:00Z",
    log: "logs/parte-b-1.log",
  });
  const blockedAfter = updatePartState(running1, {
    parte: "parte-b",
    estado: "bloqueada",
    instante: "2026-01-05T03:08:00Z",
    resumo: "Waiting for a decision.",
  });
  const pendingAgain = updatePartState(blockedAfter, {
    parte: "parte-b",
    estado: "pendente",
    instante: "2026-01-05T03:09:00Z",
  });
  const running2 = updatePartState(pendingAgain, {
    parte: "parte-b",
    estado: "rodando",
    instante: "2026-01-05T03:10:00Z",
    log: "logs/parte-b-2.log",
  });

  assert.equal(running2.partes[1].tentativas, 2);
  assert.deepEqual(running2.partes[1].historico, [
    {
      estado: "bloqueada",
      inicio: "2026-01-05T03:07:00.000Z",
      fim: "2026-01-05T03:08:00.000Z",
      resumo: "Waiting for a decision.",
      log: "logs/parte-b-1.log",
      worktree: null,
      sha: null,
      executor: null,
      motivoDaTroca: null,
    },
  ]);
});

test("records the other states after running (failed, aguardando-revisao, blocked) with summary and log", () => {
  for (const target of ["falhou", "aguardando-revisao", "bloqueada"]) {
    const initial = createExecutionRecord(initialInput);
    const running = updatePartState(initial, {
      parte: "parte-b",
      estado: "rodando",
      instante: "2026-01-05T03:05:00Z",
    });
    const final = updatePartState(running, {
      parte: "parte-b",
      estado: target,
      instante: "2026-01-05T03:07:00Z",
      resumo: `Finished in ${target}`,
      log: `logs/${target}.log`,
    });
    assert.equal(final.partes[1].estado, target);
    assert.equal(final.partes[1].tentativas, 1);
    assert.equal(final.partes[1].inicio, "2026-01-05T03:05:00.000Z");
    assert.equal(final.partes[1].fim, "2026-01-05T03:07:00.000Z");
    assert.equal(final.partes[1].resumo, `Finished in ${target}`);
    assert.equal(final.partes[1].log, `logs/${target}.log`);
  }
});

test("refuses an invalid transition of a part, citing both states", () => {
  const initial = createExecutionRecord(initialInput);
  assert.throws(
    () => updatePartState(initial, { parte: "parte-a", estado: "pronta", instante: "2026-01-05T03:05:00Z" }),
    (error) => error instanceof ExecutionError && error.message.includes("pendente") && error.message.includes("pronta"),
  );

  const running = updatePartState(initial, { parte: "parte-a", estado: "rodando", instante: "2026-01-05T03:05:00Z" });
  const ready = updatePartState(running, { parte: "parte-a", estado: "pronta", instante: "2026-01-05T03:06:00Z" });
  assert.throws(
    () => updatePartState(ready, { parte: "parte-a", estado: "rodando", instante: "2026-01-05T03:07:00Z" }),
    (error) => error instanceof ExecutionError && error.message.includes("pronta") && error.message.includes("rodando"),
  );
});

test("refuses to update a nonexistent part, citing its id", () => {
  const initial = createExecutionRecord(initialInput);
  assert.throws(
    () => updatePartState(initial, { parte: "nao-existe", estado: "rodando", instante: "2026-01-05T03:05:00Z" }),
    (error) => error instanceof ExecutionError && error.message.includes("nao-existe"),
  );
});

test("validates the plan with validatePlan and converts the errors into ExecutionError", () => {
  const cases = [
    [planForTest([]), /at least one part/],
    [planForTest([partForTest("a"), partForTest("a")]), /repeated id/],
    [planForTest([partForTest("a", { papel: "inexistente" })]), /papel: "inexistente" does not exist/],
    [
      planForTest([
        partForTest("a", { dependeDe: ["b"] }),
        partForTest("b", { dependeDe: ["a"] }),
      ]),
      /cycle/,
    ],
    [
      planForTest([
        partForTest("a", { arquivos: ["src/x.mjs"] }),
        partForTest("b", { arquivos: ["src/x.mjs"] }),
      ]),
      /can run together/,
    ],
    [planForTest([partForTest("a")], { formato: 99 }), /formato/],
  ];

  for (const [invalidPlan, pattern] of cases) {
    assert.throws(
      () => createExecutionRecord({ ...initialInput, plano: invalidPlan }),
      (error) => error instanceof ExecutionError && pattern.test(error.message),
    );
  }
});

test("refuses invalid inputs on creation and on update", () => {
  assert.throws(() => createExecutionRecord({ ...initialInput, id: "ID Invalido" }), ExecutionError);
  assert.throws(() => createExecutionRecord({ ...initialInput, base: "  " }), ExecutionError);
  assert.throws(() => createExecutionRecord({ ...initialInput, seguirNoLimite: "sim" }), ExecutionError);
  assert.throws(() => createExecutionRecord({ ...initialInput, inicio: "nao-e-data" }), ExecutionError);

  const initial = createExecutionRecord(initialInput);
  assert.throws(
    () => updatePartState(initial, { parte: "parte-a", estado: "rodando", instante: new Date("invalida") }),
    ExecutionError,
  );
  assert.throws(
    () => updatePartState(initial, { parte: "parte-a", estado: "rodando", instante: "2026-01-05T03:05:00Z", log: "   " }),
    ExecutionError,
  );
});

test("noteWaitingPart records the reason on the pending part without changing the state or counting an attempt, and running clears the summary", () => {
  const record = createExecutionRecord(initialInput);
  const instante = new Date(Date.UTC(2026, 0, 5, 3, 5, 0));
  const waiting = noteWaitingPart(record, { parte: "parte-b", motivo: "Claude at the quota limit", instante });
  const part = waiting.partes[1];
  assert.deepEqual([part.estado, part.tentativas, part.resumo, part.historico], ["pendente", 0, "Claude at the quota limit", []]);
  assert.equal(record.partes[1].resumo, null, "the original record does not change");
  const running = updatePartState(waiting, { parte: "parte-b", estado: "rodando", instante });
  assert.deepEqual([running.partes[1].resumo, running.partes[1].tentativas], [null, 1]);
});

test("noteWaitingPart refuses a nonexistent part, a part that is not pending, and an empty reason", () => {
  const record = createExecutionRecord(initialInput);
  const instante = new Date(Date.UTC(2026, 0, 5, 3, 5, 0));
  assert.throws(() => noteWaitingPart(record, { parte: "x", motivo: "m", instante }), /does not exist/);
  assert.throws(() => noteWaitingPart(record, { parte: "parte-a", motivo: " ", instante }), ExecutionError);
  const running = updatePartState(record, { parte: "parte-a", estado: "rodando", instante });
  assert.throws(() => noteWaitingPart(running, { parte: "parte-a", motivo: "m", instante }), /only a pending part/);
});

const WORKTREE = { pasta: "/r.worktrees/e/parte-b", branch: "soul-agents/e/parte-b", base: "abc", tentativa: 1 };
const change = (record, estado, extra = {}, minute = 5) =>
  updatePartState(record, { parte: "parte-b", estado, instante: `2026-01-05T03:0${minute}:00Z`, ...extra });

test("the worktree enters with running, the sha enters with the outcome, and both stay when the state changes without informing them", () => {
  const running = change(createExecutionRecord(initialInput), "rodando", { worktree: WORKTREE });
  assert.deepEqual(running.partes[1].worktree, WORKTREE);
  assert.equal(running.partes[1].sha, null);
  const awaiting = change(running, "aguardando-revisao", { sha: "def" }, 6);
  assert.deepEqual([awaiting.partes[1].worktree, awaiting.partes[1].sha], [WORKTREE, "def"]);
  const ready = change(awaiting, "pronta", { resumo: "ok" }, 7);
  assert.deepEqual([ready.partes[1].worktree, ready.partes[1].sha], [WORKTREE, "def"]);
});

test("when the attempt restarts (running or pending) worktree and sha go to the history and are zeroed", () => {
  const failed = change(change(createExecutionRecord(initialInput), "rodando", { worktree: WORKTREE }), "falhou", { sha: "def" }, 6);
  const running2 = change(failed, "rodando", { worktree: { ...WORKTREE, tentativa: 2 } }, 7);
  assert.deepEqual([running2.partes[1].historico[0].worktree, running2.partes[1].historico[0].sha], [WORKTREE, "def"]);
  assert.equal(running2.partes[1].worktree.tentativa, 2);
  assert.equal(running2.partes[1].sha, null);

  const pending = change(failed, "pendente", {}, 7);
  assert.deepEqual([pending.partes[1].worktree, pending.partes[1].sha], [null, null]);
  assert.deepEqual([pending.partes[1].historico[0].worktree, pending.partes[1].historico[0].sha], [WORKTREE, "def"]);
  const withoutWorktree = change(pending, "rodando", {}, 8);
  assert.equal(withoutWorktree.partes[1].worktree, null);
});

test("failed -> ready (merge done and not recorded) keeps worktree and sha; aguardando-revisao -> pendente clears them", () => {
  const failed = change(change(createExecutionRecord(initialInput), "rodando", { worktree: WORKTREE }), "falhou", { sha: "def" }, 6);
  const ready = change(failed, "pronta", {}, 7);
  assert.deepEqual([ready.partes[1].estado, ready.partes[1].sha], ["pronta", "def"]);
  const awaiting = change(change(createExecutionRecord(initialInput), "rodando", { worktree: WORKTREE }), "aguardando-revisao", { sha: "def" }, 6);
  const pending = change(awaiting, "pendente", {}, 7);
  assert.deepEqual([pending.partes[1].estado, pending.partes[1].worktree, pending.partes[1].sha, pending.partes[1].historico.length], ["pendente", null, null, 1]);
});

const executorOf = (parte) => [parte.executor, parte.motivoDaTroca];
const SWITCH = { executor: "implementer", motivoDaTroca: "gemini at the quota limit" };

test("running without a switch keeps the executor with a null reason, and both stay after the outcome", () => {
  const running = change(createExecutionRecord(initialInput), "rodando", { executor: "gemini" });
  assert.deepEqual(executorOf(running.partes[1]), ["gemini", null]);
  const ready = change(running, "pronta", {}, 6);
  assert.deepEqual(executorOf(ready.partes[1]), ["gemini", null]);
  assert.deepEqual(executorOf(ready.partes[0]), [null, null], "the part that never ran has no executor");
});

test("running with a switch keeps the executor and the reason, and both stay after the outcome", () => {
  const running = change(createExecutionRecord(initialInput), "rodando", SWITCH);
  assert.deepEqual(executorOf(running.partes[1]), [SWITCH.executor, SWITCH.motivoDaTroca]);
  const failed = change(running, "falhou", { executor: null, motivoDaTroca: null }, 6);
  assert.deepEqual(executorOf(failed.partes[1]), [SWITCH.executor, SWITCH.motivoDaTroca]);
});

test("a new attempt archives the previous executor and reason in the history", () => {
  const failed = change(change(createExecutionRecord(initialInput), "rodando", SWITCH), "falhou", {}, 6);
  const running2 = change(failed, "rodando", { executor: "gemini" }, 7);
  assert.deepEqual(executorOf(running2.partes[1].historico[0]), [SWITCH.executor, SWITCH.motivoDaTroca]);
  assert.deepEqual(executorOf(running2.partes[1]), ["gemini", null]);

  const pending = change(failed, "pendente", {}, 7);
  assert.deepEqual(executorOf(pending.partes[1]), [null, null]);
  assert.deepEqual(executorOf(pending.partes[1].historico[0]), [SWITCH.executor, SWITCH.motivoDaTroca]);
});

test("refuses an empty executor or switch reason, a non-text one, or one outside the move to running", () => {
  const initial = createExecutionRecord(initialInput);
  for (const field of ["executor", "motivoDaTroca"]) {
    for (const value of ["  ", 7]) {
      assert.throws(() => change(initial, "rodando", { [field]: value }), (error) => error instanceof ExecutionError && error.message.includes(field));
    }
    const running = change(initial, "rodando");
    assert.throws(() => change(running, "pronta", { [field]: "gemini" }, 6), /only applies when the part goes to "rodando"/);
  }
});

test("an old record, without executor or motivoDaTroca, stays readable and becomes null", () => {
  const old = createExecutionRecord(initialInput);
  for (const parte of old.partes) { delete parte.executor; delete parte.motivoDaTroca; }
  const blocked = change(old, "bloqueada");
  assert.deepEqual(executorOf(blocked.partes[1]), [null, null]);

  const running = change(old, "rodando");
  delete running.partes[1].executor;
  delete running.partes[1].motivoDaTroca;
  const failed = change(running, "falhou", {}, 6);
  assert.deepEqual(executorOf(failed.partes[1]), [null, null]);
  delete failed.partes[1].executor;
  delete failed.partes[1].motivoDaTroca;
  const running2 = change(failed, "rodando", {}, 7);
  assert.deepEqual(executorOf(running2.partes[1].historico[0]), [null, null]);
});

test("an old record, without worktree or sha, stays readable and enters the history as null", () => {
  const old = createExecutionRecord(initialInput);
  for (const parte of old.partes) { delete parte.worktree; delete parte.sha; }
  const running = change(old, "rodando");
  assert.deepEqual([running.partes[1].worktree, running.partes[1].sha], [null, null]);
  const failed = change(running, "falhou", {}, 6);
  assert.deepEqual([failed.partes[1].worktree, failed.partes[1].sha], [null, null]);
  const running2 = change(failed, "rodando", {}, 7);
  assert.deepEqual([running2.partes[1].historico[0].worktree, running2.partes[1].historico[0].sha], [null, null]);
});
