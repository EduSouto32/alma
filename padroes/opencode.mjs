// O OpenCode instalado na máquina segue a alma: configuração e ferramentas geradas dos modelos, agentes ligados à pasta
// da alma.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { editadoAMao } from "./assinatura.mjs";
import { ehDaAlma, montarConfiguracaoDoOpencode, montarDoModelo } from "./configuracaoDoOpencode.mjs";
import { gravarArquivo } from "./gravarArquivo.mjs";
import { ligarPasta } from "./ligarPasta.mjs";
import { nomeDoBackup } from "./nomeDoBackup.mjs";

/**
 * A configuração, as ferramentas e os agentes são passos independentes: a falha de um vira aviso e não impede os outros.
 * @returns {string[]} o que mudou ou precisa de atenção, uma frase por item
 */
export function sincronizarOpencode({ pasta, configuracao, modelo, agentes, agentesDaAlma, ferramentas, ferramentasDaAlma }, alma, casa, agora = new Date()) {
  if (!existsSync(pasta)) return [];
  const avisos = [];
  for (const passo of [
    () => garantirGerado(configuracao, montarConfiguracaoDoOpencode(readFileSync(modelo, "utf8"), alma, casa), "opencode/opencode.jsonc", agora),
    () => garantirFerramentas(ferramentas, ferramentasDaAlma, alma, casa, agora),
    () => garantirAgentes(agentes, agentesDaAlma),
  ]) {
    try {
      const feito = passo();
      if (feito) avisos.push(`OpenCode: ${feito}`);
    } catch (erro) {
      avisos.push(`OpenCode: falhou: ${erro.message}`);
    }
  }
  return avisos;
}

/**
 * Grava um arquivo gerado pela alma. Um arquivo da pessoa (sem a marca) nunca é sobrescrito; um gerado que alguém editou
 * depois é trocado, e a edição vai para um backup.
 */
function garantirGerado(destino, desejado, origem, agora) {
  const atual = existsSync(destino) ? readFileSync(destino, "utf8") : null;
  if (atual === desejado) return null;
  if (atual !== null && !ehDaAlma(atual)) {
    return `${destino} foi escrito à mão; não sobrescrevi. Guarde-o em outro lugar (o instalar.mjs da alma faz isso com a configuração) e rode a sincronização.`;
  }
  const backup = atual !== null && editadoAMao(atual) ? nomeDoBackup(destino, agora, existsSync) : null;
  if (backup) copyFileSync(destino, backup);
  gravarArquivo(destino, desejado);
  if (atual === null) return `criado ${destino}`;
  return backup ? `atualizado ${destino}; tinha sido editado à mão (edite ${origem} da alma) e foi para ${backup}` : `atualizado ${destino}`;
}

/**
 * As ferramentas são cópias, não uma pasta ligada: o OpenCode resolve os pacotes que elas importam a partir do caminho
 * real do arquivo, e na pasta da alma não há o `@opencode-ai/plugin`.
 */
function garantirFerramentas(ferramentas, ferramentasDaAlma, alma, casa, agora) {
  if (!existsSync(ferramentasDaAlma)) return null;
  const modelos = readdirSync(ferramentasDaAlma).filter((nome) => nome.endsWith(".ts"));
  if (!modelos.length) return null;
  mkdirSync(ferramentas, { recursive: true });
  const feitos = modelos
    .map((nome) => {
      const desejado = montarDoModelo(readFileSync(join(ferramentasDaAlma, nome), "utf8"), alma, casa, `opencode/tools/${nome}`);
      return garantirGerado(join(ferramentas, nome), desejado, `opencode/tools/${nome}`, agora);
    })
    .filter(Boolean);
  return feitos.length ? feitos.join("; ") : null;
}

function garantirAgentes(agentes, agentesDaAlma) {
  const ligada = ligarPasta(agentes, agentesDaAlma);
  return ligada && `agentes: ${ligada}`;
}
