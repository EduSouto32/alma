// O OpenCode instalado na máquina segue a alma: configuração gerada do modelo e agentes ligados à pasta da alma.
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { editadoAMao } from "./assinatura.mjs";
import { ehDaAlma, montarConfiguracaoDoOpencode } from "./configuracaoDoOpencode.mjs";
import { gravarArquivo } from "./gravarArquivo.mjs";
import { ligarPasta } from "./ligarPasta.mjs";
import { nomeDoBackup } from "./nomeDoBackup.mjs";

/**
 * A configuração e os agentes são passos independentes: a falha de um vira aviso e não impede o outro.
 * @returns {string[]} o que mudou ou precisa de atenção, uma frase por item
 */
export function sincronizarOpencode({ pasta, configuracao, modelo, agentes, agentesDaAlma }, alma, casa, agora = new Date()) {
  if (!existsSync(pasta)) return [];
  const avisos = [];
  for (const passo of [
    () => garantirConfiguracao(configuracao, modelo, alma, casa, agora),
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

function garantirConfiguracao(configuracao, modelo, alma, casa, agora) {
  const desejada = montarConfiguracaoDoOpencode(readFileSync(modelo, "utf8"), alma, casa);
  const atual = existsSync(configuracao) ? readFileSync(configuracao, "utf8") : null;
  if (atual === desejada) return null;
  if (atual !== null && !ehDaAlma(atual)) {
    return `${configuracao} foi escrito à mão; não sobrescrevi. Rode o instalar.mjs da alma para guardá-lo e trocar.`;
  }
  // Gerada pela alma mas editada à mão depois: a edição se perderia na troca. Fica um backup.
  const backup = atual !== null && editadoAMao(atual) ? nomeDoBackup(configuracao, agora, existsSync) : null;
  if (backup) copyFileSync(configuracao, backup);
  gravarArquivo(configuracao, desejada);
  if (atual === null) return `criado ${configuracao}`;
  return backup
    ? `atualizado ${configuracao}; tinha sido editado à mão (edite opencode/opencode.jsonc da alma) e foi para ${backup}`
    : `atualizado ${configuracao}`;
}

function garantirAgentes(agentes, agentesDaAlma) {
  const ligada = ligarPasta(agentes, agentesDaAlma);
  return ligada && `agentes: ${ligada}`;
}
