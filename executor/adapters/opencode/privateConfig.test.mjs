import assert from "node:assert/strict";
import { test } from "node:test";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";

test("the private model is the one from the provider that does not store the data", () => {
  assert.equal(PRIVATE_MODEL, "opencode/deepseek-v4.1-flash-free");
});

test("reading denies each type of secret file, and only them", () => {
  const denied = Object.entries(PRIVATE_CONFIG.permission.read).filter(([, rule]) => rule === "deny").map(([pattern]) => pattern);
  assert.deepEqual(denied, [
    "*.env", "*.env.*", "**/.env", "**/.env.*", "*.local", "*.pem", "*.key", "*.pfx", "*.p12", "**/appsettings.*.json", "**/secrets*",
  ]);
});

test("denies write, terminal, search, web and reading secrets", () => {
  assert.equal(PRIVATE_CONFIG.share, "disabled");
  assert.equal(PRIVATE_CONFIG.permission.edit, "deny");
  assert.equal(PRIVATE_CONFIG.permission.bash, "deny");
  assert.equal(PRIVATE_CONFIG.permission.grep, "deny");
  assert.equal(PRIVATE_CONFIG.permission.webfetch, "deny");
  assert.equal(PRIVATE_CONFIG.permission.websearch, "deny");
  assert.equal(PRIVATE_CONFIG.permission.external_directory, "deny");
  assert.equal(PRIVATE_CONFIG.permission.read["*"], "allow");
  assert.equal(PRIVATE_CONFIG.permission.read["*.env"], "deny");
  assert.equal(PRIVATE_CONFIG.permission.read["*.key"], "deny");
});
