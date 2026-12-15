import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { generateExecutionId } from "./generateExecutionId.mjs";

const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function sequence(values) {
  let i = 0;
  return () => values[i++];
}

test("formats single-digit date and time parts with a leading zero and a 4-character suffix in [a-z0-9]", () => {
  const date = new Date(Date.UTC(2026, 0, 5, 3, 4, 9));
  const id = generateExecutionId(date, sequence([10, 1, 35, 0]));
  assert.equal(id, "20260105-030409-a1z0");
  assert.match(id, ID_FORMAT);
});

test("pads with zeros at the turn of the year and accepts the alphabet extremes (0 and z)", () => {
  const startOfYear = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));
  assert.equal(generateExecutionId(startOfYear, () => 0), "20260101-000000-0000");

  const endOfYear = new Date(Date.UTC(2026, 11, 31, 23, 59, 59));
  assert.equal(generateExecutionId(endOfYear, () => 35), "20261231-235959-zzzz");
});

test("calls the random source 4 times with limit 36", () => {
  const calls = [];
  const random = (limit) => {
    calls.push(limit);
    return 0;
  };
  generateExecutionId(new Date(Date.UTC(2026, 5, 10, 12, 30, 45)), random);
  assert.deepEqual(calls, [36, 36, 36, 36]);
});

test("uses the default random source when omitted and matches the id shape", () => {
  const id = generateExecutionId(new Date(Date.UTC(2026, 4, 9, 8, 7, 6)));
  assert.match(id, /^20260509-080706-[a-z0-9]{4}$/);
  assert.match(id, ID_FORMAT);
});

test("refuses a missing, invalid date or one outside the 4-digit year range", () => {
  const invalid = [undefined, null, "2026-01-05T03:04:09Z", 0, new Date("invalida"), new Date(Date.UTC(-1, 0, 1))];
  for (const date of invalid) {
    assert.throws(() => generateExecutionId(date, () => 0), ExecutionError);
  }
});

test("refuses a random source that is not a function or returns an index outside 0..35", () => {
  const date = new Date(Date.UTC(2026, 0, 5, 3, 4, 9));
  assert.throws(() => generateExecutionId(date, null), ExecutionError);
  assert.throws(() => generateExecutionId(date, 123), ExecutionError);

  for (const value of [-1, 36, 1.5, Number.NaN, "0", undefined]) {
    assert.throws(() => generateExecutionId(date, () => value), ExecutionError);
  }
});
