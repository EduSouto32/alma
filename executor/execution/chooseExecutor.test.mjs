import assert from "node:assert/strict";
import { test } from "node:test";
import { ROLES } from "../plan/roles.mjs";
import { chooseExecutor } from "./chooseExecutor.mjs";

const ALL = ["gemini", "opencode", "implementer", "tester"];
const without = (...excluded) => ALL.filter((executor) => !excluded.includes(executor));

/** Alone in the plan, unless the test passes the parts. */
function choose({ papel = "mecanico", revisar, parte = { id: "a", papel, revisar }, partes = [parte], decisao = "normal", disponiveis = ALL, gravado = null } = {}) {
  return chooseExecutor({ parte, partes, decisao, disponiveis, gravado });
}

const explorations = [
  { id: "a", papel: "explorar" },
  { id: "x", papel: "front" },
  { id: "b", papel: "explorar" },
  { id: "c", papel: "explorar" },
  { id: "d", papel: "explorar" },
];
const explore = (id, entrada = {}) => choose({ parte: explorations.find((p) => p.id === id), partes: explorations, ...entrada });

// By decision and role: who runs without review and with review. null = waits.
const TABLE = {
  normal: {
    explorar: ["gemini", "gemini"],
    front: ["gemini", "gemini"],
    mecanico: ["gemini", "gemini"],
    regra: ["implementer", "implementer"],
    "testes-de-dados": ["tester", "tester"],
  },
  "gemini-no-limite": {
    explorar: ["opencode", "opencode"],
    front: ["implementer", "implementer"],
    mecanico: ["implementer", "implementer"],
    regra: ["implementer", "implementer"],
    "testes-de-dados": ["tester", "tester"],
  },
  "claude-no-limite": {
    explorar: ["gemini", null],
    front: ["gemini", null],
    mecanico: ["gemini", null],
    regra: [null, null],
    "testes-de-dados": [null, null],
  },
  "os-dois-no-limite": {
    explorar: [null, null],
    front: [null, null],
    mecanico: [null, null],
    regra: [null, null],
    "testes-de-dados": [null, null],
  },
};

for (const [decisao, roles] of Object.entries(TABLE)) {
  test(`${decisao}: each role, with and without review, runs on whoever the rule says or waits`, () => {
    assert.deepEqual(Object.keys(roles), Object.keys(ROLES));
    for (const [papel, expected] of Object.entries(roles)) {
      for (const [index, revisar] of [false, true].entries()) {
        const choice = choose({ papel, revisar, decisao });
        assert.equal(choice.executor ?? null, expected[index], `${papel}, revisar: ${revisar}`);
        if (expected[index] === null) assert.match(choice.espera, /at the quota limit/);
      }
    }
  });
}

test("only explorar splits the parts with the reserve, which is opencode", () => {
  assert.equal(ROLES.explorar.reserva, "opencode");
  assert.deepEqual(Object.keys(ROLES).filter((papel) => ROLES[papel].divideComReserva), ["explorar"]);
});

test("explorar alternates by position among the explorar parts, and that is not a switch", () => {
  assert.deepEqual(
    ["a", "b", "c", "d"].map((id) => explore(id)),
    ["gemini", "opencode", "gemini", "opencode"].map((executor) => ({ executor, motivoDaTroca: null })),
  );
});

test("exploring a part that is not in the plan is an error", () => {
  assert.throws(() => choose({ papel: "explorar", partes: [] }), /is not in the plan/);
});

test("gemini at the limit: the switch carries the reason, and whoever was already with opencode did not switch", () => {
  const switched = { executor: "opencode", motivoDaTroca: "Gemini at the quota limit" };
  assert.deepEqual(explore("a", { decisao: "gemini-no-limite" }), switched);
  assert.deepEqual(explore("b", { decisao: "gemini-no-limite" }), { executor: "opencode", motivoDaTroca: null });
  assert.deepEqual(choose({ papel: "front", decisao: "gemini-no-limite" }), {
    executor: "implementer",
    motivoDaTroca: "Gemini at the quota limit",
  });
});

test("claude at the limit: the division with opencode continues", () => {
  assert.equal(explore("b", { decisao: "claude-no-limite" }).executor, "opencode");
});

test("both at the limit: even the part that would be opencode's waits", () => {
  assert.match(explore("b", { decisao: "os-dois-no-limite" }).espera, /Claude and Gemini/);
});

test("null decision neither switches nor waits for quota", () => {
  for (const papel of Object.keys(ROLES)) {
    assert.deepEqual(choose({ papel, revisar: true, decisao: null }), {
      executor: ROLES[papel].executor,
      motivoDaTroca: null,
    });
  }
});

test("reserve unavailable: the part waits and the reason says so", () => {
  const decisao = "gemini-no-limite";
  assert.match(choose({ decisao, disponiveis: without("implementer") }).espera, /reserve implementer is unavailable/);
  assert.match(explore("a", { decisao, disponiveis: without("opencode") }).espera, /reserve opencode is unavailable/);
  assert.match(explore("b", { decisao, disponiveis: without("opencode") }).espera, /reserve opencode is unavailable/);
});

test("opencode unavailable in the division: stays with gemini, and the reason says so", () => {
  assert.deepEqual(explore("b", { disponiveis: without("opencode") }), {
    executor: "gemini",
    motivoDaTroca: "opencode unavailable: the part stays with gemini",
  });
});

test("role's executor unavailable, without quota limit: waits instead of switching", () => {
  assert.deepEqual(choose({ disponiveis: without("gemini") }), { espera: "gemini unavailable" });
  assert.deepEqual(choose({ papel: "regra", disponiveis: [] }), { espera: "implementer unavailable" });
  assert.deepEqual(explore("b", { disponiveis: without("gemini", "opencode") }), { espera: "gemini unavailable" });
});

const onReserve = { executor: "implementer", motivoDaTroca: "Gemini at the quota limit" };

test("recorded executor with room is kept, with its switch reason", () => {
  for (const decisao of ["normal", "gemini-no-limite", null]) {
    assert.deepEqual(choose({ decisao, gravado: onReserve }), onReserve);
  }
  const onOpencode = { executor: "opencode", motivoDaTroca: "Gemini at the quota limit" };
  assert.deepEqual(explore("a", { decisao: "claude-no-limite", gravado: onOpencode }), onOpencode);
});

test("recorded executor without room: the normal choice applies", () => {
  assert.deepEqual(choose({ decisao: "claude-no-limite", gravado: onReserve }), { executor: "gemini", motivoDaTroca: null });
  const onGemini = { executor: "gemini", motivoDaTroca: null };
  assert.deepEqual(choose({ decisao: "gemini-no-limite", gravado: onGemini }), onReserve);
});

test("recorded executor unavailable: the normal choice applies", () => {
  assert.deepEqual(choose({ disponiveis: without("implementer"), gravado: onReserve }), {
    executor: "gemini",
    motivoDaTroca: null,
  });
});

test("recorded executor does not override the quota wait", () => {
  const gravado = { executor: "gemini", motivoDaTroca: null };
  assert.ok(choose({ revisar: true, decisao: "claude-no-limite", gravado }).espera);
  assert.ok(explore("b", { decisao: "os-dois-no-limite", gravado: { executor: "opencode", motivoDaTroca: null } }).espera);
});

test("recorded executor the role does not admit is ignored: regra never switches", () => {
  const gravado = { executor: "gemini", motivoDaTroca: null };
  assert.deepEqual(choose({ papel: "regra", gravado }), { executor: "implementer", motivoDaTroca: null });
  assert.ok(choose({ papel: "regra", decisao: "claude-no-limite", gravado }).espera);
});
