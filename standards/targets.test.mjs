import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { locationsOf, appsDataFolder } from "./targets.mjs";

const HOME = join("/home", "ana");

test("on Windows, app data lives in APPDATA, or in AppData/Roaming without it", () => {
  assert.equal(appsDataFolder("win32", { APPDATA: "D:\data" }, HOME), "D:\data");
  assert.equal(appsDataFolder("win32", {}, HOME), join(HOME, "AppData", "Roaming"));
});

test("on Mac, in Library/Application Support", () => {
  assert.equal(appsDataFolder("darwin", { XDG_CONFIG_HOME: "/x" }, HOME), join(HOME, "Library", "Application Support"));
});

test("on Linux, in XDG_CONFIG_HOME, or in ~/.config without it", () => {
  assert.equal(appsDataFolder("linux", { XDG_CONFIG_HOME: "/xdg" }, HOME), "/xdg");
  assert.equal(appsDataFolder("linux", {}, HOME), join(HOME, ".config"));
});

test("the Orca profiles live in the apps data folder; the rest, in soul-agents and the home", () => {
  const locations = locationsOf({ soulAgents: "/soul-agents", home: HOME, appData: "/data" });
  assert.equal(locations.orcaProfiles, join("/data", "orca", "claude-profiles"));
  assert.equal(locations.source, join("/soul-agents", "CLAUDE.md"));
  assert.equal(locations.ownerFile, join("/soul-agents", "OWNER.md"));
  assert.equal(locations.claudeOutsideOrca, join(HOME, ".claude"));
  assert.ok(locations.destinations.every((d) => d.folder.startsWith(HOME)));
});
