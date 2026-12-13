// Decide se o uso mais recente fez a sessão passar do limite. Cada limite avisa uma vez e só volta a contar depois de
// uma delegação: aviso repetido vira ruído. Função pura.

export const LIMITE_DE_LEITURA = 8;
export const LIMITE_DE_CODIGO = 5;

const avisoDeLeitura = (n) =>
  `Aviso da alma: você já abriu ${n} arquivos direto nesta sessão, sem delegar. Pelo padrão, explorar o código vai para o ` +
  "Gemini ou o OpenCode (node ~/alma/executor/chamar.mjs, modo leitura). Delegue o que ainda falta explorar; se ler direto " +
  "for mesmo o certo aqui, siga e diga ao dono em uma linha por quê.";
const avisoDeCodigo = (n) =>
  `Aviso da alma: você já mudou ${n} arquivos de código direto nesta sessão, sem delegar. Pelo padrão, regra de negócio vai ` +
  "para o agente implementador, e front, CRUD e o repetitivo, para o Gemini (modo implementacao, num worktree). Delegue o que " +
  "ainda falta; se escrever direto for mesmo o certo aqui, siga e diga ao dono em uma linha por quê.";

/**
 * @param {{ id: string, lidos: string[], mudados: string[], delegou: boolean }[]} usos na ordem do registro
 * @param {string} idAtual o uso que acabou de acontecer. Só quem cruza o limite avisa: com ferramentas em paralelo, os
 *   ganchos leem o mesmo registro e nenhum aviso sai duas vezes.
 * @returns {string | null}
 */
export function decidirAviso(usos, idAtual) {
  let lidos = new Set();
  let mudados = new Set();
  for (const uso of usos) {
    if (uso.delegou) {
      lidos = new Set();
      mudados = new Set();
    }
    const antes = { lidos: lidos.size, mudados: mudados.size };
    for (const arquivo of uso.lidos) lidos.add(arquivo);
    for (const arquivo of uso.mudados) mudados.add(arquivo);
    if (uso.id !== idAtual) continue;

    const cruzou = (de, ate, limite) => de < limite && ate >= limite;
    const avisos = [
      cruzou(antes.lidos, lidos.size, LIMITE_DE_LEITURA) ? avisoDeLeitura(lidos.size) : null,
      cruzou(antes.mudados, mudados.size, LIMITE_DE_CODIGO) ? avisoDeCodigo(mudados.size) : null,
    ].filter(Boolean);
    return avisos.length > 0 ? avisos.join("\n") : null;
  }
  return null;
}
