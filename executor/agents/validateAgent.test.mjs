import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { validateAgent } from "./validateAgent.mjs";

test("a correct agent returns the agent with the tools as a list", () => {
  const { valid, agent } = validateAgent(agentText(), "example");
  assert.equal(valid, true);
  assert.deepEqual(agent.tools, ["read", "search"]);
  assert.equal(agent.size, "light");
});

test("a missing field is refused, including an empty one", () => {
  const { errors } = validateAgent(agentText({ description: undefined, size: "" }), "example");
  assert.ok(errors.includes("missing field: `description`"));
  assert.ok(errors.includes("missing field: `size`"));
});

test("an unknown field is refused", () => {
  const { errors } = validateAgent(agentText({ model: "haiku" }), "example");
  assert.deepEqual(errors, ["unknown field: `model`"]);
});

test("an invalid or repeated capability is refused", () => {
  assert.match(validateAgent(agentText({ tools: "read, fly" }), "example").errors[0], /invalid capability: `fly`/);
  assert.match(validateAgent(agentText({ tools: "read, read" }), "example").errors[0], /repeated/);
});

test("an invalid size is refused", () => {
  assert.match(validateAgent(agentText({ size: "large" }), "example").errors[0], /invalid size: `large`/);
});

test("a name different from the file is refused", () => {
  assert.match(validateAgent(agentText(), "other").errors[0], /differs from the file `other`/);
});

test("an empty body is refused", () => {
  assert.match(validateAgent(agentText({}, "\n  \n"), "example").errors[0], /body/);
});

test("returns all errors at once and no agent", () => {
  const { valid, errors, agent } = validateAgent(agentText({ tools: "fly", size: "x", extra: "1", name: "z" }), "example");
  assert.equal(valid, false);
  assert.equal(agent, null);
  assert.equal(errors.length, 4);
});
