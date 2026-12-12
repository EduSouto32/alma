// Monta o prompt de uma parte: o aviso de cada CLI, tarefa, pronto, caminhos de partida e, em implementação, os arquivos que ela pode tocar. Função pura.
import { blocoDeCorrecao, lista } from "./blocosDoPrompt.mjs";

/**
 * @param {{ tarefa: string, pronto?: string, partida?: string[], arquivos?: string[], correcao?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} parte
 * `correcao`, quando vem, são os achados da revisão: o trabalho já está na pasta e só eles são corrigidos.
 * @param {"leitura" | "implementacao"} modo
 * @param {string} aviso as regras da execução, próprias do CLI
 */
export function montarPrompt(parte, modo, aviso) {
  const blocos = [
    aviso,
    `Tarefa:\n${parte.tarefa}`,
    parte.pronto ? `Pronto quando:\n${parte.pronto}` : null,
    blocoDeCorrecao("Correção: o trabalho desta parte já está na pasta e a revisão achou os defeitos que estão listados. Corrija só eles; não refaça nem mude o resto. Os defeitos estão", parte.correcao),
    lista("Caminhos de partida:", parte.partida),
    modo === "implementacao" ? lista("Arquivos que esta parte pode tocar (não toque em outros):", parte.arquivos) : null,
  ];
  return blocos.filter(Boolean).join("\n\n");
}
