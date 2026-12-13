// Cada conta do Claude (a de fora do Orca e cada perfil do Orca) importa o padrão da alma, tem os agentes da alma
// e os ganchos dela: a sincronização ao começar uma sessão e o aviso de delegação.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { comGanchoDeDelegacao } from "./ganchoDeDelegacao.mjs";
import { comGanchoDeInicio } from "./ganchoDeInicio.mjs";
import { comGanchosGlobais, ganchosGlobaisDe } from "./ganchosGlobais.mjs";
import { comImportacao } from "./importacao.mjs";
import { gravarArquivo } from "./gravarArquivo.mjs";
import { ligarPasta } from "./ligarPasta.mjs";

/** As pastas de configuração do Claude que existem (o Claude instalado): a de fora do Orca e a `home` de cada perfil do Orca. */
export function pastasDoClaude(foraDoOrca, perfisDoOrca) {
  const perfis = existsSync(perfisDoOrca)
    ? readdirSync(perfisDoOrca, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => join(perfisDoOrca, d.name, "home"))
        .filter(existsSync)
    : [];
  return [foraDoOrca, ...perfis].filter((pasta) => existsSync(pasta));
}

const lerJson = (caminho) => (existsSync(caminho) ? JSON.parse(readFileSync(caminho, "utf8")) : {});
const gravarJson = (caminho, valor) => gravarArquivo(caminho, `${JSON.stringify(valor, null, 2)}\n`);

function garantirImportacao(pasta, importacao) {
  const caminho = join(pasta, "CLAUDE.md");
  const { texto, mudou } = comImportacao(existsSync(caminho) ? readFileSync(caminho, "utf8") : null, importacao);
  if (!mudou) return null;
  gravarArquivo(caminho, texto);
  return `importação do padrão em ${caminho}`;
}

/** Uma pasta `agents` de verdade (não link) é da pessoa: fica. Quem a guarda e liga é o instalador. */
function garantirAgentes(pasta, agentesGlobais) {
  const feito = ligarPasta(join(pasta, "agents"), agentesGlobais);
  return feito && `agentes: ${feito}`;
}

function garantirGancho(pasta, script) {
  const caminho = join(pasta, "settings.json");
  const { settings, mudou } = comGanchoDeInicio(lerJson(caminho), script);
  if (!mudou) return null;
  gravarJson(caminho, settings);
  return `sincronização ao iniciar a sessão em ${caminho}`;
}

function garantirAvisoDeDelegacao(pasta, script) {
  const caminho = join(pasta, "settings.json");
  const { settings, mudou } = comGanchoDeDelegacao(lerJson(caminho), script);
  if (!mudou) return null;
  gravarJson(caminho, settings);
  return `aviso de delegação em ${caminho}`;
}

function garantirGanchosGlobais(pasta, globais, pastaDeGanchos) {
  const caminho = join(pasta, "settings.json");
  const { settings, mudou } = comGanchosGlobais(lerJson(caminho), globais, pastaDeGanchos);
  if (!mudou) return null;
  gravarJson(caminho, settings);
  return `ganchos globais atualizados em ${caminho}`;
}

/** @returns {string[]} o que mudou, uma frase por item */
export function sincronizarPerfis({ foraDoOrca, perfisDoOrca, agentesGlobais, script, scriptDoAviso, pastaDeGanchos, importacao }) {
  const mudancas = [];
  // Os ganchos de ~/.claude/hooks ficam registrados no settings de fora do Orca; daqui vão para cada perfil.
  const globais = pastaDeGanchos ? ganchosGlobaisDe(lerJson(join(foraDoOrca, "settings.json")), pastaDeGanchos) : [];
  for (const pasta of pastasDoClaude(foraDoOrca, perfisDoOrca)) {
    const ehForaDoOrca = pasta === foraDoOrca;
    for (const passo of [
      () => garantirImportacao(pasta, importacao),
      () => garantirAgentes(pasta, agentesGlobais),
      () => garantirGancho(pasta, script),
      () => garantirAvisoDeDelegacao(pasta, scriptDoAviso),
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
