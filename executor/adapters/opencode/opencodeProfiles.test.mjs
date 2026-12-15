import assert from "node:assert/strict";
import { test } from "node:test";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";
import { buildEnvironment } from "./buildEnvironment.mjs";
import { buildArguments } from "./buildArguments.mjs";
import { buildOpencodePrompt } from "./buildOpencodePrompt.mjs";
import { PRIVATE_PROFILE, PUBLIC_PROFILE } from "./opencodeProfiles.mjs";

const configOf = (profile) => JSON.parse(buildEnvironment({ folder: "/p", configFolder: "/c", baseEnv: {}, profile }).OPENCODE_CONFIG_CONTENT);

test("without a profile given, the model and permissions are the private ones", () => {
  const args = buildArguments({ prompt: "p" });
  assert.equal(args[args.indexOf("-m") + 1], PRIVATE_MODEL);
  assert.deepEqual(configOf(undefined), PRIVATE_CONFIG);
  assert.deepEqual(PRIVATE_PROFILE, { model: PRIVATE_MODEL, configuration: PRIVATE_CONFIG, warning: PINNED_NOTICE });
});

test("the public profile swaps the model and only allows reading web pages", () => {
  const args = buildArguments({ prompt: "p", profile: PUBLIC_PROFILE });
  assert.equal(args[args.indexOf("-m") + 1], "opencode/nemotron-3.5-super-vl-free");
  assert.deepEqual(configOf(PUBLIC_PROFILE), {
    ...PRIVATE_CONFIG,
    permission: { ...PRIVATE_CONFIG.permission, webfetch: "allow" },
  });
});

test("only the public profile's prompt allows web pages", () => {
  assert.doesNotMatch(buildOpencodePrompt({ task: "T" }), /web/);
  assert.match(buildOpencodePrompt({ task: "T" }, PUBLIC_PROFILE), /You may and should read the web pages the task asks for/);
});
