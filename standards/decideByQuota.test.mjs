import assert from "node:assert/strict";
import { test } from "node:test";
import { decideByQuota } from "./decideByQuota.mjs";

test("exact limit: 79 stays normal and 80 hits the limit on any window", () => {
  assert.equal(
    decideByQuota({ claude: { sessao: 79, semana: 79 }, gemini: { sessao: 79, semana: 79 } }),
    "normal",
  );
  assert.equal(
    decideByQuota({ claude: { sessao: 80, semana: 10 }, gemini: { sessao: 79, semana: 79 } }),
    "claude-no-limite",
  );
  assert.equal(
    decideByQuota({ claude: { sessao: 10, semana: 80 }, gemini: { sessao: 79, semana: 79 } }),
    "claude-no-limite",
  );
  assert.equal(
    decideByQuota({ claude: { sessao: 79, semana: 79 }, gemini: { sessao: 80, semana: 10 } }),
    "gemini-no-limite",
  );
  assert.equal(
    decideByQuota({ claude: { sessao: 79, semana: 79 }, gemini: { sessao: 10, semana: 80 } }),
    "gemini-no-limite",
  );
  assert.equal(
    decideByQuota({ claude: { sessao: 80, semana: 10 }, gemini: { sessao: 10, semana: 80 } }),
    "os-dois-no-limite",
  );
});

test("unknown quota (null) does not count as at the limit", () => {
  assert.equal(decideByQuota({ claude: null, gemini: null }), "normal");
  assert.equal(decideByQuota({ claude: null, gemini: { sessao: 80, semana: 0 } }), "gemini-no-limite");
  assert.equal(decideByQuota({ claude: { sessao: 0, semana: 80 }, gemini: null }), "claude-no-limite");
  assert.equal(
    decideByQuota({ claude: { sessao: null, semana: null }, gemini: { sessao: null, semana: 90 } }),
    "gemini-no-limite",
  );
});

test("respects a custom limit", () => {
  assert.equal(
    decideByQuota({ claude: { sessao: 69, semana: 50 }, gemini: { sessao: 70, semana: 20 }, limite: 70 }),
    "gemini-no-limite",
  );
  assert.equal(
    decideByQuota({ claude: { sessao: 85, semana: 85 }, gemini: { sessao: 85, semana: 85 }, limite: 90 }),
    "normal",
  );
});
