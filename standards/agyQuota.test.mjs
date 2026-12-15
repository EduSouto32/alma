import assert from "node:assert/strict";
import { test } from "node:test";
import { readAgyQuota } from "./agyQuota.mjs";

function agyJson(groups) {
  return JSON.stringify({ command: { data: { groups } } });
}

test("converts remaining_fraction into rounded used percentage for 5h and week", () => {
  const text = agyJson([
    {
      name: "Claude Models",
      buckets: [{ id: "claude-5h", remaining_fraction: 0.5 }],
    },
    {
      name: "Gemini Models",
      buckets: [
        { id: "gemini-5h", remaining_fraction: 0.2 },
        { id: "gemini-weekly", remaining_fraction: 0.21 },
      ],
    },
  ]);

  assert.deepEqual(readAgyQuota(text), { sessao: 80, semana: 79 });
});

test("handles the extremes 1 (0% used) and 0 (100% used)", () => {
  const text = agyJson([
    {
      name: "Gemini Models",
      buckets: [
        { id: "gemini-5h", remaining_fraction: 1 },
        { id: "gemini-weekly", remaining_fraction: 0 },
      ],
    },
  ]);

  const result = readAgyQuota(text);
  assert.deepEqual(result, { sessao: 0, semana: 100 });
  assert.equal(Object.is(result.sessao, -0), false);
});

test("rounds intermediate fractions with Math.round((1 - fraction) * 100)", () => {
  const text = agyJson([
    {
      name: "Gemini Models",
      buckets: [
        { id: "gemini-5h", remaining_fraction: 0.204 },
        { id: "gemini-weekly", remaining_fraction: 0.206 },
      ],
    },
  ]);

  assert.deepEqual(readAgyQuota(text), { sessao: 80, semana: 79 });
});

test("a missing Gemini Models group or one without the expected buckets returns null", () => {
  assert.equal(
    readAgyQuota(agyJson([{ name: "Outros", buckets: [{ id: "gemini-5h", remaining_fraction: 0.5 }] }])),
    null,
  );
  assert.equal(readAgyQuota(agyJson([{ name: "Gemini Models", buckets: [] }])), null);
  assert.equal(readAgyQuota(agyJson([{ name: "Gemini Models" }])), null);
});

test("if only one of the buckets exists, the missing one becomes null", () => {
  const text = agyJson([
    {
      name: "Gemini Models",
      buckets: [{ id: "gemini-5h", remaining_fraction: 0.35 }],
    },
  ]);

  assert.deepEqual(readAgyQuota(text), { sessao: 65, semana: null });
});

test("invalid, empty or incomplete JSON returns null without throwing an exception", () => {
  for (const text of ["{invalido", "", "   ", null, undefined, "null", "{}", '{"command":{}}']) {
    assert.equal(readAgyQuota(text), null);
  }
});
