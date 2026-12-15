import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { locationsOf, appsDataFolder } from "./targets.mjs";

const CASA = join("/casa", "ana");

test("no Windows, os dados dos apps ficam em APPDATA, ou em AppData/Roaming sem ele", () => {
  assert.equal(appsDataFolder("win32", { APPDATA: "D:\dados" }, CASA), "D:\dados");
  assert.equal(appsDataFolder("win32", {}, CASA), join(CASA, "AppData", "Roaming"));
});

test("no Mac, em Library/Application Support", () => {
  assert.equal(appsDataFolder("darwin", { XDG_CONFIG_HOME: "/x" }, CASA), join(CASA, "Library", "Application Support"));
});

test("no Linux, em XDG_CONFIG_HOME, ou em ~/.config sem ele", () => {
  assert.equal(appsDataFolder("linux", { XDG_CONFIG_HOME: "/xdg" }, CASA), "/xdg");
  assert.equal(appsDataFolder("linux", {}, CASA), join(CASA, ".config"));
});

test("os perfis do Orca ficam na pasta de dados dos apps; o resto, na soulAgents e na casa", () => {
  const locais = locationsOf({ soulAgents: "/soul-agents", casa: CASA, dadosDosApps: "/dados" });
  assert.equal(locais.perfisDoOrca, join("/dados", "orca", "claude-profiles"));
  assert.equal(locais.fonte, join("/soul-agents", "CLAUDE.md"));
  assert.equal(locais.eu, join("/soul-agents", "EU.md"));
  assert.equal(locais.claudeForaDoOrca, join(CASA, ".claude"));
  assert.ok(locais.destinos.every((d) => d.pasta.startsWith(CASA)));
});
