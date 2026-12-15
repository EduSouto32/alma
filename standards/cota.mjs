// Mostra quanto da cota o Claude e o Gemini já usaram e diz se o trabalho deve trocar de IA.
// Uso: node standards/cota.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { lerCotaDoAgy } from "./cotaDoAgy.mjs";
import { lerCotaDoOrca } from "./cotaDoOrca.mjs";
import { decidirPelaCota } from "./decidirPelaCota.mjs";
import { pastaDeDadosDosApps } from "./destinos.mjs";

const TIMEOUT_AGY_MS = 15_000;

const MENSAGENS_DE_DECISAO = {
  normal: "normal — siga a divisão habitual.",
  "gemini-no-limite": "gemini-no-limite — poupe o Gemini; passe o trabalho para o Claude.",
  "claude-no-limite": "claude-no-limite — poupe o Claude; passe o que puder para o Gemini ou troque de conta.",
  "os-dois-no-limite": "os-dois-no-limite — Claude e Gemini no limite; pause ou troque de conta.",
};

function contaAtualDe(configDir) {
  if (!configDir) return "default";
  const pai = dirname(resolve(configDir));
  if (basename(dirname(pai)) === "claude-profiles") return basename(pai);
  return "default";
}

function lerArquivoOuNada(caminho) {
  try {
    return readFileSync(caminho, "utf8");
  } catch {
    return null;
  }
}

function lerGeminiDoAgy() {
  try {
    const saida = execFileSync("agy", ["usage", "--json"], {
      encoding: "utf8",
      timeout: TIMEOUT_AGY_MS,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    return lerCotaDoAgy(saida);
  } catch {
    return null;
  }
}

const porcento = (valor) => (valor === null ? "?" : `${Math.round(valor)}%`);

function linhaDaIa(rotulo, cota) {
  if (!cota) return `${rotulo}: indisponível`;
  return `${rotulo}: 5h ${porcento(cota.sessao)}, semana ${porcento(cota.semana)}`;
}

const conta = contaAtualDe(process.env.CLAUDE_CONFIG_DIR);
const dadosDosApps = pastaDeDadosDosApps(process.platform, process.env, homedir());
const arquivoDoOrca = join(dadosDosApps, "orca", "orca-usage-readings.json");
const agora = Math.floor(Date.now() / 1000);

const orca = lerCotaDoOrca({ conteudo: lerArquivoOuNada(arquivoDoOrca), conta, agora });
const geminiDoAgy = lerGeminiDoAgy();
const gemini = geminiDoAgy ?? orca.gemini;
const origemGemini = geminiDoAgy || !orca.gemini ? "Gemini" : "Gemini (Orca)";

const decisao = decidirPelaCota({ claude: orca.claude, gemini });

console.log(linhaDaIa(`Claude (${conta})`, orca.claude));
console.log(linhaDaIa(origemGemini, gemini));
console.log(`Decisão: ${MENSAGENS_DE_DECISAO[decisao]}`);

if (decisao === "claude-no-limite") {
  const outras = orca.contasDoClaude.filter((item) => item.conta !== conta);
  if (outras.length > 0) {
    const lista = outras.map((item) => `${item.conta} (${Math.round(item.pior)}%)`).join(", ");
    console.log(`Outras contas do Claude: ${lista}`);
  } else {
    console.log("Outras contas do Claude: nenhuma outra encontrada.");
  }
}
