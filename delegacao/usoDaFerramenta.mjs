// Traduz a chamada de uma ferramenta no que interessa ao aviso: o que leu, o que mudou e se delegou. Função pura.
import { arquivosDoComando } from "./arquivosDoComando.mjs";
import { chaveDoArquivo, contaComoCodigo, contaComoLeitura } from "./arquivoDeCodigo.mjs";

/** O revisor só confere o que já foi feito: chamá-lo não é delegar o trabalho. */
const NAO_DELEGA = new Set(["revisor"]);
const CHAMA_IA = /\bnode(?:\.exe)?\s+["']?[^\s;|&]*executor[\\/](?:chamar|executar|retomar)\.mjs/;

const uso = ({ lidos = [], mudados = [], delegou = false }) => ({
  lidos: [...new Set(lidos.filter(contaComoLeitura).map(chaveDoArquivo))],
  mudados: [...new Set(mudados.filter(contaComoCodigo).map(chaveDoArquivo))],
  delegou,
});

/** @returns {{ lidos: string[], mudados: string[], delegou: boolean } | null} null quando não conta nada */
export function usoDaFerramenta(ferramenta, entrada) {
  const feito = traduzir(ferramenta, entrada ?? {});
  return feito && (feito.delegou || feito.lidos.length > 0 || feito.mudados.length > 0) ? feito : null;
}

function traduzir(ferramenta, entrada) {
  switch (ferramenta) {
    case "Read":
      return entrada.file_path ? uso({ lidos: [entrada.file_path] }) : null;
    case "Edit":
    case "Write":
      return entrada.file_path ? uso({ mudados: [entrada.file_path] }) : null;
    case "Agent":
    case "Task":
      return uso({ delegou: !NAO_DELEGA.has(entrada.subagent_type) });
    case "Bash":
    case "PowerShell": {
      const { lidos, escritos } = arquivosDoComando(entrada.command);
      return uso({ lidos, mudados: escritos, delegou: CHAMA_IA.test(entrada.command ?? "") });
    }
    default:
      return null;
  }
}
