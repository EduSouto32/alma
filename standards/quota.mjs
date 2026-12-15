// Shows how much of the quota Claude and Gemini have already used, and says whether the work should switch AI.
// Usage: node standards/quota.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { readAgyQuota } from "./agyQuota.mjs";
import { readOrcaQuota } from "./orcaQuota.mjs";
import { decideByQuota } from "./decideByQuota.mjs";
import { appsDataFolder } from "./targets.mjs";

const AGY_TIMEOUT_MS = 15_000;

const DECISION_MESSAGES = {
  normal: "normal — keep the usual split.",
  "gemini-no-limite": "gemini-no-limite — spare Gemini; hand the work to Claude.",
  "claude-no-limite": "claude-no-limite — spare Claude; hand over what you can to Gemini or switch account.",
  "os-dois-no-limite": "os-dois-no-limite — Claude and Gemini at the limit; pause or switch account.",
};

function currentAccountOf(configDir) {
  if (!configDir) return "default";
  const parent = dirname(resolve(configDir));
  if (basename(dirname(parent)) === "claude-profiles") return basename(parent);
  return "default";
}

function readFileOrNothing(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function readGeminiFromAgy() {
  try {
    const output = execFileSync("agy", ["usage", "--json"], {
      encoding: "utf8",
      timeout: AGY_TIMEOUT_MS,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    return readAgyQuota(output);
  } catch {
    return null;
  }
}

const percent = (value) => (value === null ? "?" : `${Math.round(value)}%`);

function lineOfAi(label, quota) {
  if (!quota) return `${label}: unavailable`;
  return `${label}: 5h ${percent(quota.sessao)}, week ${percent(quota.semana)}`;
}

const account = currentAccountOf(process.env.CLAUDE_CONFIG_DIR);
const appsData = appsDataFolder(process.platform, process.env, homedir());
const orcaFile = join(appsData, "orca", "orca-usage-readings.json");
const now = Math.floor(Date.now() / 1000);

const orca = readOrcaQuota({ conteudo: readFileOrNothing(orcaFile), conta: account, agora: now });
const geminiFromAgy = readGeminiFromAgy();
const gemini = geminiFromAgy ?? orca.gemini;
const geminiSource = geminiFromAgy || !orca.gemini ? "Gemini" : "Gemini (Orca)";

const decision = decideByQuota({ claude: orca.claude, gemini });

console.log(lineOfAi(`Claude (${account})`, orca.claude));
console.log(lineOfAi(geminiSource, gemini));
// The "Decisão:" label is read by executor/execution/quotaExitDecision.mjs: it is a protocol token, keep it as is.
console.log(`Decisão: ${DECISION_MESSAGES[decision]}`);

if (decision === "claude-no-limite") {
  const others = orca.contasDoClaude.filter((item) => item.conta !== account);
  if (others.length > 0) {
    const list = others.map((item) => `${item.conta} (${Math.round(item.pior)}%)`).join(", ");
    console.log(`Other Claude accounts: ${list}`);
  } else {
    console.log("Other Claude accounts: none found.");
  }
}
