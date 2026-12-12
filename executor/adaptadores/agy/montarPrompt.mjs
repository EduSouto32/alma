// Monta o prompt de uma parte: aviso fixo, tarefa, pronto, caminhos de partida e, em implementação, os arquivos que ela pode tocar. Função pura.
import { AVISO_FIXO } from "./avisoFixo.mjs";

function lista(titulo, itens) {
  return itens?.length ? `${titulo}\n${itens.map((item) => `- ${item}`).join("\n")}` : null;
}

/**
 * @param {{ tarefa: string, pronto: string, partida?: string[], arquivos?: string[] }} parte
 * @param {"leitura" | "implementacao"} modo
 */
export function montarPrompt(parte, modo) {
  const blocos = [
    AVISO_FIXO,
    `Tarefa:\n${parte.tarefa}`,
    `Pronto quando:\n${parte.pronto}`,
    lista("Caminhos de partida:", parte.partida),
    modo === "implementacao" ? lista("Arquivos que esta parte pode tocar (não toque em outros):", parte.arquivos) : null,
  ];
  return blocos.filter(Boolean).join("\n\n");
}
