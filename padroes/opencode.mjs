// O OpenCode instalado na máquina segue a alma: configuração gerada do modelo e agentes ligados à pasta da alma.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ehDaAlma, montarConfiguracaoDoOpencode } from "./configuracaoDoOpencode.mjs";
import { ligarPasta } from "./ligarPasta.mjs";

/**
 * A configuração e os agentes são passos independentes: a falha de um vira aviso e não impede o outro.
 * @returns {string[]} o que mudou ou precisa de atenção, uma frase por item
 */
export function sincronizarOpencode({ pasta, configuracao, modelo, agentes, agentesDaAlma }, alma, casa) {
  if (!existsSync(pasta)) return [];
  const avisos = [];
  for (const passo of [
    () => garantirConfiguracao(configuracao, modelo, alma, casa),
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

function garantirConfiguracao(configuracao, modelo, alma, casa) {
  const desejada = montarConfiguracaoDoOpencode(readFileSync(modelo, "utf8"), alma, casa);
  const atual = existsSync(configuracao) ? readFileSync(configuracao, "utf8") : null;
  if (atual === desejada) return null;
  if (atual !== null && !ehDaAlma(atual)) {
    return `${configuracao} foi escrito à mão; não sobrescrevi. Rode o instalar.mjs da alma para guardá-lo e trocar.`;
  }
  writeFileSync(configuracao, desejada, "utf8");
  return `${atual === null ? "criado" : "atualizado"} ${configuracao}`;
}

function garantirAgentes(agentes, agentesDaAlma) {
  const ligada = ligarPasta(agentes, agentesDaAlma);
  return ligada && `agentes: ${ligada}`;
}
