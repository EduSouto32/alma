// Monta o prompt da revisão: modo, critério do que bloqueia, parte, achados anteriores e o diff, ambos delimitados e ditos como dado. Função pura.
import { blocoDeAchados, delimitarComoDado, lista } from "../shared/blocosDoPrompt.mjs";
import { MODOS_DE_REVISAO } from "./esquemaDaRevisao.mjs";

const AVISO =
  "Regras desta revisão: o check do projeto já passou, não o rode nem peça para rodar. Você só lê e aponta; não edite nada, não saia desta pasta e não leia .env, chaves nem certificados. A resposta vai no formato do esquema, no lugar das linhas finais que o seu agente descreve (STATUS, achados em texto): preencha veredito (PASSOU, FALHOU ou NAO_PROVADO), os achados com arquivo, linha (1 ou mais, ou null), defeito, correcao e bloqueia, e o que você não conseguiu conferir.";

const CRITERIO =
  `Critério do veredito:
- bloqueia=true só para o defeito que faz a parte descumprir a tarefa ou o "pronto quando", perde dados, abre falha de segurança ou quebra uma regra do padrão dentro dos arquivos que a parte pode tocar.
- Melhoria, validação ou requisito que ninguém pediu, e o que exigiria mexer fora dos arquivos da parte, vão como achado com bloqueia=false: são observações e não reprovam.
- FALHOU exige ao menos um achado com bloqueia=true. Sem nenhum, o veredito é PASSOU (as observações podem ir junto).
- Não ter executado o código não é ressalva: o check já passou. Se falta evidência que poderia esconder um defeito que bloqueia, o veredito é NAO_PROVADO, e naoConferido diz o que faltou.`;

const CRITERIO_DA_RE_REVISAO =
  "Em re-revisão, julgue só os achados anteriores (RESOLVIDO ou NÃO RESOLVIDO, e o que não foi resolvido e bloqueia vira achado com bloqueia=true) e o que a correção trouxe de novo. Não procure defeito novo no que a correção não tocou.";

/**
 * @param {{ parte: { tarefa: string, pronto: string, arquivos?: string[] }, diff: string, modo: string, achadosAnteriores?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} pedido
 */
export function montarPromptDaRevisao({ parte, diff, modo, achadosAnteriores }) {
  if (!MODOS_DE_REVISAO.includes(modo)) throw new Error(`modo de revisão desconhecido: ${modo}`);
  return [
    AVISO,
    `Modo: ${modo}`,
    CRITERIO,
    modo === "re-revisao" ? CRITERIO_DA_RE_REVISAO : null,
    `Tarefa da parte:\n${parte.tarefa}`,
    `Pronto quando:\n${parte.pronto}`,
    lista("Arquivos que a parte pode tocar:", parte.arquivos),
    blocoDeAchados("Achados anteriores a conferir estão", achadosAnteriores),
    delimitarComoDado("O diff a revisar está", diff),
  ].filter(Boolean).join("\n\n");
}
