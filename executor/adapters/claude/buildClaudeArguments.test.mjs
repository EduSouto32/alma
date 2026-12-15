import assert from "node:assert/strict";
import { test } from "node:test";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { AdapterPromptTooLargeError } from "../shared/adapterErrors.mjs";
import { agentForTest, withTerminal, readOnly } from "./claudeAgentForTest.mjs";
import { ClaudeInvalidCheckError } from "./claudeErrors.mjs";
import { buildClaudeArguments } from "./buildClaudeArguments.mjs";

const base = { schema: RESPONSE_SCHEMA, standardPath: "C:/soul-agents/CLAUDE.md", check: "npm test" };
const valueAfter = (args, flag) => args[args.indexOf(flag) + 1];

test("builds the proven command: restricted, without inheriting configuration, default mode and JSON output", () => {
  const args = buildClaudeArguments({ ...base, agent: withTerminal() });
  assert.equal(args[0], "-p");
  assert.ok(args.includes("--restricted") && args.includes("--strict-mcp-config") && args.includes("--no-session-persistence"));
  assert.equal(valueAfter(args, "--setting-sources"), "");
  assert.equal(valueAfter(args, "--permission-mode"), "default");
  assert.equal(valueAfter(args, "--agent"), "implementer");
  assert.equal(valueAfter(args, "--output-format"), "json");
  assert.equal(valueAfter(args, "--append-system-prompt-file"), "C:/soul-agents/CLAUDE.md");
  assert.deepEqual(JSON.parse(valueAfter(args, "--json-schema")), RESPONSE_SCHEMA);
});

test("never uses acceptEdits, bypass or skipping permissions, and the prompt is not in the arguments", () => {
  const args = buildClaudeArguments({ ...base, agent: withTerminal() });
  assert.ok(!args.some((a) => /acceptEdits|bypass|dangerously/i.test(a)));
});

test("--tools takes the agent's tools and StructuredOutput, and so does --agents", () => {
  const args = buildClaudeArguments({ ...base, agent: readOnly() });
  assert.equal(valueAfter(args, "--tools"), "Read,Grep,Glob,StructuredOutput");
  assert.deepEqual(JSON.parse(valueAfter(args, "--agents")).implementer.tools, ["Read", "Grep", "Glob", "StructuredOutput"]);
});

test("--allowedTools takes each rule as one argument, without bare Bash, up to the next option", () => {
  const args = buildClaudeArguments({ ...base, agent: withTerminal() });
  const from = args.indexOf("--allowedTools") + 1;
  const until = args.indexOf("--append-system-prompt-file");
  assert.deepEqual(args.slice(from, until), ["Read", "Grep", "Glob", "Edit", "Write", "Bash(npm test)", "Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);
});

test("an invalid check on an agent with a terminal is an explicit error; on an agent without a terminal, it is not", () => {
  assert.throws(() => buildClaudeArguments({ ...base, agent: withTerminal(), check: "a (b)" }), ClaudeInvalidCheckError);
  assert.doesNotThrow(() => buildClaudeArguments({ ...base, agent: readOnly(), check: "a (b)" }));
});

test("a command line that is too large (huge agent body) is claude's AdapterPromptTooLargeError", () => {
  const agent = { ...agentForTest(), body: "x".repeat(30_000) };
  assert.throws(() => buildClaudeArguments({ ...base, agent }), (e) => e instanceof AdapterPromptTooLargeError && e.cli === "claude");
});
