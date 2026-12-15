import assert from "node:assert/strict";
import { test } from "node:test";
import { recordRejectionReason } from "./recordRejectionReason.mjs";

const record = (changes = {}) => ({ id: "e1", situacao: "concluida", integracao: { branch: "soul-agents/e1/_integracao", sha: "abc" }, ...changes });

test("accepts a finished execution with the integration where the record said", () => {
  assert.equal(recordRejectionReason(record(), "abc"), null);
});

test("refuses when the status is not finished, including with no status", () => {
  assert.match(recordRejectionReason(record({ situacao: "parou-pela-cota" }), "abc"), /parou-pela-cota/);
  assert.match(recordRejectionReason(record({ situacao: undefined }), "abc"), /no status/);
});

test("refuses when the integration's tip is not the record's", () => {
  assert.match(recordRejectionReason(record(), "def"), /the record says abc, the branch is at def/);
});

test("refuses an execution already promoted, even if finished", () => {
  assert.match(recordRejectionReason(record({ promocao: { branch: "main", sha: "123" } }), "abc"), /was already promoted to main \(commit 123\)/);
});

test("refuses a record without an integration or without a sha", () => {
  assert.match(recordRejectionReason(record({ integracao: undefined }), "abc"), /has no integration/);
  assert.match(recordRejectionReason(record({ integracao: { branch: "x", sha: null } }), "abc"), /has no integration/);
});
