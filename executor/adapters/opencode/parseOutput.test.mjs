import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";

const context = { logFile: "r.log", timeoutMs: 1000 };
const textLine = (text) => JSON.stringify({ type: "text", part: { text } });
const outputOfEvents = (events, changes = {}) => ({
  code: 0,
  timedOut: false,
  stdout: events.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n"),
  ...changes,
});

test("reads the part.text of the last type text event, ignoring earlier and later events of other types", () => {
  const response = { status: "DONE", summary: "found in src/a.mjs:10", pending: "" };
  const output = outputOfEvents([
    { type: "step_start", part: {} },
    { type: "text", part: { text: "I will check the files first" } },
    { type: "tool_use", part: { tool: "read" } },
    { type: "text", part: { text: JSON.stringify(response) } },
    { type: "step_finish", part: { reason: "stop" } },
  ]);
  assert.deepEqual(parseOutput(output, context), response);
});

test("accepts the three statuses of the schema", () => {
  for (const status of ["DONE", "BLOCKED", "NEEDS_CONTEXT"]) {
    const output = outputOfEvents([textLine(JSON.stringify({ status, summary: "r", pending: "p" }))]);
    assert.equal(parseOutput(output, context).status, status);
  }
});

test("accepts JSON inside a code fence (with json, no language, CRLF and backticks inside the summary)", () => {
  const response = { status: "DONE", summary: "see ```snippet``` in a.mjs:1", pending: "" };
  const jsonText = JSON.stringify(response, null, 2);
  const fenced = [
    `\`\`\`json\n${jsonText}\n\`\`\``,
    `\`\`\`\n${jsonText}\n\`\`\``,
    `  \`\`\`JSON  \r\n${jsonText}\r\n\`\`\`  `,
  ];
  for (const text of fenced) {
    assert.deepEqual(parseOutput(outputOfEvents([textLine(text)]), context), response);
  }
});

test("an exhausted deadline becomes an AdapterTimeoutError, even with a code and stdout", () => {
  const output = outputOfEvents([textLine('{"status":"DONE","summary":"a","pending":""}')], { timedOut: true, code: null });
  assert.throws(
    () => parseOutput(output, context),
    (error) => error instanceof AdapterTimeoutError && error.cli === "opencode" && error.timeoutMs === 1000 && error.logFile === "r.log",
  );
});

test("a non-zero exit code becomes an AdapterOutputError with the code", () => {
  assert.throws(
    () => parseOutput({ code: 3, stdout: "", timedOut: false }, context),
    (error) => error instanceof AdapterOutputError && error.cli === "opencode" && error.code === 3 && error.logFile === "r.log",
  );
  assert.throws(() => parseOutput({ code: null, stdout: "", timedOut: false }, context), AdapterOutputError);
});

test("empty output, or output without a type text event (or with empty text), becomes an AdapterResponseError", () => {
  const cases = [
    "",
    "\n  \n",
    JSON.stringify({ type: "step_start" }),
    JSON.stringify({ type: "text", part: { text: "   " } }),
    JSON.stringify({ type: "text", part: {} }),
    [textLine('{"status":"DONE","summary":"r","pending":""}'), JSON.stringify({ type: "text", part: { text: "" } })].join("\n"),
  ];
  for (const stdout of cases) {
    assert.throws(() => parseOutput({ code: 0, stdout, timedOut: false }, context), AdapterResponseError);
  }
});

test("a non-JSON or truncated line in stdout becomes an AdapterResponseError", () => {
  for (const stdout of ["junk", '{"type":"text","part":{"text":"{', `${textLine('{"status":"DONE","summary":"r","pending":""}')}\n{"type":"text","part":`]) {
    assert.throws(() => parseOutput({ code: 0, stdout, timedOut: false }, context), AdapterResponseError);
  }
});

test("text that is not JSON, or JSON outside the schema, becomes an AdapterResponseError", () => {
  const invalidTexts = [
    "response in plain text",
    'Here it is:\n```json\n{"status":"DONE","summary":"r","pending":""}\n```',
    "null",
    "[]",
    "{}",
    JSON.stringify({ status: "OK", summary: "r", pending: "" }),
    JSON.stringify({ status: "DONE", summary: 1, pending: "" }),
    JSON.stringify({ status: "DONE", summary: "r" }),
  ];
  for (const text of invalidTexts) {
    assert.throws(
      () => parseOutput(outputOfEvents([textLine(text)]), context),
      (error) => error instanceof AdapterResponseError && error.cli === "opencode" && error.logFile === "r.log",
    );
  }
});
