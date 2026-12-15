// Cada conta do Claude (a de fora do Orca e cada perfil do Orca) importa o padrão da soulAgents, tem os agentes da soulAgents
// e roda esta sincronização ao começar uma sessão.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { withStartHook } from "./startHook.mjs";
import { withGlobalHooks, globalHooksOf } from "./globalHooks.mjs";
import { withImportLine } from "./importLine.mjs";
import { writeFile } from "./writeFile.mjs";
import { linkFolder } from "./linkFolder.mjs";

/** As pastas de configuração do Claude que existem (o Claude instalado): a de fora do Orca e a `home` de cada perfil do Orca. */
export function claudeFolders(foraDoOrca, perfisDoOrca) {
  const perfis = existsSync(perfisDoOrca)
    ? readdirSync(perfisDoOrca, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => join(perfisDoOrca, d.name, "home"))
        .filter(existsSync)
    : [];
  return [foraDoOrca, ...perfis].filter((pasta) => existsSync(pasta));
}

const lerJson = (caminho) => (existsSync(caminho) ? JSON.parse(readFileSync(caminho, "utf8")) : {});
const gravarJson = (caminho, valor) => writeFile(caminho, `${JSON.stringify(valor, null, 2)}\n`);

function garantirImportacao(pasta, importacao) {
  const caminho = join(pasta, "CLAUDE.md");
  const { texto, mudou } = withImportLine(existsSync(caminho) ? readFileSync(caminho, "utf8") : null, importacao);
  if (!mudou) return null;
  writeFile(caminho, texto);
  return `importação do padrão em ${caminho}`;
}

/** Uma pasta `agents` de verdade (não link) é da pessoa: fica. Quem a guarda e liga é o instalador. */
function garantirAgentes(pasta, agentesGlobais) {
  const feito = linkFolder(join(pasta, "agents"), agentesGlobais);
  return feito && `agentes: ${feito}`;
}

function garantirGancho(pasta, script) {
  const caminho = join(pasta, "settings.json");
  const { settings, mudou } = withStartHook(lerJson(caminho), script);
  if (!mudou) return null;
  gravarJson(caminho, settings);
  return `sincronização ao iniciar a sessão em ${caminho}`;
}

function garantirGanchosGlobais(pasta, globais, pastaDeGanchos) {
  const caminho = join(pasta, "settings.json");
  const { settings, mudou } = withGlobalHooks(lerJson(caminho), globais, pastaDeGanchos);
  if (!mudou) return null;
  gravarJson(caminho, settings);
  return `ganchos globais atualizados em ${caminho}`;
}

/** @returns {string[]} o que mudou, uma frase por item */
export function syncProfiles({ foraDoOrca, perfisDoOrca, agentesGlobais, script, pastaDeGanchos, importacao }) {
  const mudancas = [];
  // Os ganchos de ~/.claude/hooks ficam registrados no settings de fora do Orca; daqui vão para cada perfil.
  const globais = pastaDeGanchos ? globalHooksOf(lerJson(join(foraDoOrca, "settings.json")), pastaDeGanchos) : [];
  for (const pasta of claudeFolders(foraDoOrca, perfisDoOrca)) {
    const ehForaDoOrca = pasta === foraDoOrca;
    for (const passo of [
      () => garantirImportacao(pasta, importacao),
      () => garantirAgentes(pasta, agentesGlobais),
      () => garantirGancho(pasta, script),
      () => (ehForaDoOrca || !pastaDeGanchos ? null : garantirGanchosGlobais(pasta, globais, pastaDeGanchos)),
    ]) {
      try {
        const feito = passo();
        if (feito) mudancas.push(`Claude: ${feito}`);
      } catch (erro) {
        mudancas.push(`Claude: falhou em ${pasta}: ${erro.message}`);
      }
    }
  }
  return mudancas;
}
