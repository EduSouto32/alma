// Quem roda uma parte, pelo papel dela, pela cota e por quem tem adaptador. Função pura.
import { PAPEIS } from "../plano/papeis.mjs";

/** O opencode roda num modelo grátis: não gasta a cota de nenhuma das duas IAs. */
const IA_DO_EXECUTOR = Object.freeze({ gemini: "Gemini", opencode: null, implementador: "Claude", testador: "Claude" });
const IAS_NO_LIMITE = Object.freeze({
  "gemini-no-limite": ["Gemini"],
  "claude-no-limite": ["Claude"],
  "os-dois-no-limite": ["Gemini", "Claude"],
});

/**
 * @typedef {{ executor: string, motivoDaTroca: string | null }} Escolha
 * @param {object} entrada
 * @param {{ id: string, papel: string, revisar?: boolean }} entrada.parte
 * @param {{ id: string, papel: string }[]} entrada.partes todas as partes do plano, na ordem dele
 * @param {string | null} entrada.decisao a decisão da cota; null para quem segue no limite
 * @param {string[]} entrada.disponiveis os executores com adaptador
 * @param {Escolha | null} entrada.gravado a escolha gravada na tentativa anterior
 * @returns {Escolha | { espera: string }}
 */
export function escolherExecutor({ parte, partes, decisao, disponiveis, gravado }) {
  const noLimite = IAS_NO_LIMITE[decisao] ?? [];
  // Com as duas no limite não há quem conduza nem confira: espera até o que seria de graça.
  if (noLimite.length === 2) return { espera: "Claude e Gemini no limite da cota" };
  if (parte.revisar === true && noLimite.includes("Claude")) {
    return { espera: "Claude no limite da cota, e a parte pede revisão" };
  }

  const papel = PAPEIS[parte.papel];
  const temFolga = (executor) => !noLimite.includes(IA_DO_EXECUTOR[executor]);
  const podeRodar = (executor) => temFolga(executor) && disponiveis.includes(executor);

  // O gravado só vale se o papel ainda o admite: a parte pode ter mudado de papel entre as tentativas.
  if (gravado && [papel.executor, papel.reserva].includes(gravado.executor) && podeRodar(gravado.executor)) {
    return { executor: gravado.executor, motivoDaTroca: gravado.motivoDaTroca };
  }

  let daVez = executorDaVez(parte, partes, papel);
  let motivoDaTroca = null;
  if (daVez !== papel.executor && !disponiveis.includes(daVez)) {
    motivoDaTroca = `${daVez} indisponível: a parte fica com ${papel.executor}`;
    daVez = papel.executor;
  }

  if (temFolga(daVez)) {
    if (disponiveis.includes(daVez)) return { executor: daVez, motivoDaTroca };
    return { espera: `${daVez} indisponível` };
  }

  const cota = `${IA_DO_EXECUTOR[daVez]} no limite da cota`;
  if (papel.reserva === null) return { espera: `${cota}, e o papel "${parte.papel}" não troca de executor` };
  if (!podeRodar(papel.reserva)) return { espera: `${cota}, e a reserva ${papel.reserva} está indisponível` };
  return { executor: papel.reserva, motivoDaTroca: cota };
}

/** Na divisão, as partes do papel se alternam pela posição no plano: executor, reserva, executor... */
function executorDaVez(parte, partes, papel) {
  if (!papel.divideComReserva) return papel.executor;
  const posicao = partes.filter((outra) => outra.papel === parte.papel).findIndex((outra) => outra.id === parte.id);
  if (posicao === -1) throw new Error(`a parte "${parte.id}" não está no plano`);
  return posicao % 2 === 0 ? papel.executor : papel.reserva;
}
