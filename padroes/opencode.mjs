// O OpenCode instalado na máquina segue a alma: configuração gerada do modelo e agentes ligados à pasta da alma.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ehDaAlma, montarConfiguracaoDoOpencode } from "./configuracaoDoOpencode.mjs";
import { ligarPasta } from "./ligarPasta.mjs";

/** @returns {string[]} o que mudou ou precisa de atenção, uma frase por item */
export function sincronizarOpencode({ pasta, configuracao, modelo, agentes, agentesDaAlma }, alma, casa) {
  if (!existsSync(pasta)) return [];
  const avisos = [];

  const desejada = montarConfiguracaoDoOpencode(readFileSync(modelo, "utf8"), alma, casa);
  const atual = existsSync(configuracao) ? readFileSync(configuracao, "utf8") : null;
  if (atual !== desejada) {
    if (atual !== null && !ehDaAlma(atual)) {
      avisos.push(`OpenCode: ${configuracao} foi escrito à mão; não sobrescrevi. Rode o instalar.mjs da alma para guardá-lo e trocar.`);
    } else {
      writeFileSync(configuracao, desejada, "utf8");
      avisos.push(`OpenCode: ${atual === null ? "criado" : "atualizado"} ${configuracao}`);
    }
  }

  const ligada = ligarPasta(agentes, agentesDaAlma);
  if (ligada) avisos.push(`OpenCode: agentes: ${ligada}`);
  return avisos;
}
