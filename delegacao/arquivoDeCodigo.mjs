// Quais arquivos contam para o aviso. Memória, registros, temporários e configuração do Claude são trabalho do
// orquestrador, não exploração do projeto. Funções puras.

const FORA_DA_CONTA = /(^|\/)(memoria|memory|\.claude|claude-profiles|temp|tmp|scratchpad|tool-results)(\/|$)/i;
const SEM_EXPLORACAO = /\.(log|txt|jsonl|output|png|jpe?g|gif|webp|pdf)$/i;
const NAO_E_CODIGO = /\.(md|mdx|json|ya?ml|toml|csv|html?|svg)$/i;

const normal = (caminho) => String(caminho).replaceAll("\\", "/").toLowerCase();

/** O mesmo arquivo aparece com caminho absoluto numa ferramenta e relativo noutra: as duas últimas partes o identificam. */
export const chaveDoArquivo = (caminho) => normal(caminho).split("/").filter(Boolean).slice(-2).join("/");

export const contaComoLeitura = (caminho) => !FORA_DA_CONTA.test(normal(caminho)) && !SEM_EXPLORACAO.test(caminho);

export const contaComoCodigo = (caminho) => contaComoLeitura(caminho) && !NAO_E_CODIGO.test(caminho);
