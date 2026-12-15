import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { stateExists, PART_STATES, STATE_TRANSITIONS, transitionState } from "./partState.mjs";

const EXPECTED_TRANSITIONS = {
  pendente: ["rodando", "bloqueada"],
  rodando: ["pronta", "falhou", "aguardando-revisao", "bloqueada"],
  pronta: [],
  falhou: ["rodando", "pendente", "pronta"],
  "aguardando-revisao": ["pronta", "rodando", "falhou", "pendente"],
  bloqueada: ["pendente", "rodando"],
};

test("allows exactly the expected transitions in the state table", () => {
  assert.deepEqual(STATE_TRANSITIONS, EXPECTED_TRANSITIONS);
  for (const [current, allowed] of Object.entries(EXPECTED_TRANSITIONS)) {
    for (const next of allowed) {
      assert.equal(transitionState(current, next), next, `expected ${current} → ${next} to be allowed`);
    }
  }
});

test("walks the whole table: allows the valid ones and refuses the invalid ones, citing both states", () => {
  for (const current of PART_STATES) {
    const allowed = EXPECTED_TRANSITIONS[current];
    for (const next of PART_STATES) {
      if (allowed.includes(next)) {
        assert.equal(transitionState(current, next), next);
        continue;
      }
      assert.throws(
        () => transitionState(current, next),
        (error) => error instanceof ExecutionError && error.message.includes(current) && error.message.includes(next),
        `expected an error on ${current} → ${next}`,
      );
    }
  }
});

test("refuses unknown states or Object.prototype names, citing both states", () => {
  const pairs = [
    ["desconhecido", "rodando"],
    ["pendente", "desconhecido"],
    ["toString", "rodando"],
    ["__proto__", "rodando"],
    ["", "rodando"],
    [null, "rodando"],
    ["pendente", undefined],
  ];
  for (const [current, next] of pairs) {
    assert.throws(
      () => transitionState(current, next),
      (error) => error instanceof ExecutionError && error.message.includes(String(current)) && error.message.includes(String(next)),
    );
  }
});

test("stateExists recognizes only the known states", () => {
  for (const state of PART_STATES) {
    assert.equal(stateExists(state), true);
  }
  for (const invalid of ["desconhecido", "toString", "__proto__", "", null, undefined, 123]) {
    assert.equal(stateExists(invalid), false);
  }
});
