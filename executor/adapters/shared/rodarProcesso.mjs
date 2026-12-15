// Roda um processo sem shell, de entrada fechada (ou com o texto de `entrada`, que vai e fecha), com a saída inteira gravada no registro e prazo com morte da árvore.
// É o executor de processo padrão; os testes injetam outro no lugar dele.
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { matarArvore } from "./matarArvore.mjs";

const EH_WINDOWS = process.platform === "win32";
export const PRAZO_DE_ENCERRAMENTO_EM_MS = 5_000;
export const TETO_DO_STDOUT_EM_CARACTERES = 16 * 1024 * 1024;

// A abertura do registro é assíncrona: rejeitar antes do "close" deixa o chamador apagar a pasta com ela em andamento,
// e o erro do stream, sem ouvinte, vira uncaughtException. O erro que sobe é sempre o que causou a falha.
function rejeitarComORegistroFechado(arquivo, erro, rejeitar) {
  arquivo.on("error", () => {});
  if (arquivo.closed) {
    rejeitar(erro);
    return;
  }
  arquivo.once("close", () => rejeitar(erro));
  arquivo.destroy();
}

/**
 * @typedef {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} SaidaDoProcesso
 * O stdout em memória para no teto (o registro em disco guarda tudo); cortado, ele deixa de ser JSON e vira erro de resposta.
 * Depois do kill, a promise só resolve com a resposta do `matar` (a árvore inteira, não só o filho), para ninguém mexer na pasta com um neto
 * ainda escrevendo. Se ela ou o fim dos streams não vierem em PRAZO_DE_ENCERRAMENTO_EM_MS, os streams são destruídos e a promise resolve mesmo assim.
 * O sinal, ao abortar, mata a árvore como no prazo (sem prazoEsgotado); um sinal já abortado nem inicia o processo (codigo null).
 * `entrada`, se dada, vai ao stdin e o fecha; se o processo sair sem ler tudo (EPIPE, ou EOF no Windows), isso não é falha: o código e a saída dizem o que houve.
 * `ambiente`, se dado, substitui o ambiente do processo filho; sem ele, herda o ambiente atual.
 * `aoLerStderr`, se dado, recebe cada pedaço do stderr assim que chega: serve para quem precisa desistir (pelo `sinal`) antes do prazo.
 * @param {{ comando: string, argumentos: string[], cwd: string, prazoEmMs: number, registro: string, entrada?: string, ambiente?: NodeJS.ProcessEnv, aoLerStderr?: (pedaco: string) => void, sinal?: AbortSignal, tetoDoStdout?: number, prazoDeEncerramentoEmMs?: number, iniciar?: typeof spawn, matar?: typeof matarArvore }} pedido
 * `iniciar` e `matar` são injetáveis para teste.
 * @returns {Promise<SaidaDoProcesso>} nunca rejeita por código ou prazo; rejeita se o processo não pôde nascer ou o registro não pôde ser escrito
 */
export function rodarProcesso({
  comando, argumentos, cwd, prazoEmMs, registro, entrada, ambiente, aoLerStderr, sinal,
  tetoDoStdout = TETO_DO_STDOUT_EM_CARACTERES, prazoDeEncerramentoEmMs = PRAZO_DE_ENCERRAMENTO_EM_MS,
  iniciar = spawn, matar = matarArvore,
}) {
  return new Promise((resolver, rejeitar) => {
    if (sinal?.aborted) {
      resolver({ codigo: null, stdout: "", prazoEsgotado: false });
      return;
    }
    const arquivo = createWriteStream(registro);
    let filho;
    try {
      const opcoes = {
        cwd,
        shell: false,
        detached: !EH_WINDOWS, // grupo próprio, para matar a árvore
        stdio: [entrada === undefined ? "ignore" : "pipe", "pipe", "pipe"],
        windowsHide: true,
      };
      if (ambiente !== undefined) opcoes.env = ambiente;
      filho = iniciar(comando, argumentos, opcoes);
    } catch (erro) {
      rejeitarComORegistroFechado(arquivo, erro, rejeitar);
      return;
    }

    let stdout = "";
    let saiu = false;
    let codigoDaSaida = null;
    let prazoEsgotado = false;
    let encerrado = false;
    let falha = null;
    let temporizadorDoEncerramento = null;
    let morte = null;

    const matarAArvore = () => {
      morte ??= Promise.resolve(matar(filho));
    };
    const concluir = (codigo) => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(temporizadorDoPrazo);
      clearTimeout(temporizadorDoEncerramento);
      sinal?.removeEventListener("abort", aoAbortar);
      if (falha) {
        rejeitarComORegistroFechado(arquivo, falha, rejeitar);
      } else {
        arquivo.end(() => (falha ? rejeitar(falha) : resolver({ codigo, stdout, prazoEsgotado })));
      }
    };

    // Depois do kill, ou do "exit" (um neto pode segurar o stdout para sempre), os streams têm um prazo curto para
    // fechar; passado ele, são destruídos e a promise resolve com o código guardado no "exit" (null se foi morto).
    const armarEncerramento = () => {
      if (temporizadorDoEncerramento) return;
      temporizadorDoEncerramento = setTimeout(() => {
        filho.stdout.destroy();
        filho.stderr.destroy();
        concluir(saiu ? codigoDaSaida : null);
      }, prazoDeEncerramentoEmMs);
    };
    const aoAbortar = () => {
      if (saiu) return;
      matarAArvore();
      armarEncerramento();
    };
    const temporizadorDoPrazo = setTimeout(() => {
      if (saiu) return;
      prazoEsgotado = true;
      matarAArvore();
      armarEncerramento();
    }, prazoEmMs);

    if (entrada !== undefined) {
      filho.stdin.on("error", (erro) => {
        if (erro.code !== "EPIPE" && erro.code !== "EOF") {
          falha ??= erro;
          if (!saiu) matarAArvore(); // se já saiu, não há o que matar
        }
      });
      filho.stdin.end(entrada);
    }

    filho.stdout.setEncoding("utf8");
    filho.stdout.on("data", (pedaco) => {
      if (stdout.length < tetoDoStdout) stdout += pedaco.slice(0, tetoDoStdout - stdout.length);
    });
    if (aoLerStderr) {
      filho.stderr.setEncoding("utf8");
      filho.stderr.on("data", aoLerStderr);
    }
    filho.stdout.pipe(arquivo, { end: false });
    filho.stderr.pipe(arquivo, { end: false });
    arquivo.on("error", (erro) => {
      falha ??= erro;
      filho.stdout.unpipe(arquivo);
      filho.stderr.unpipe(arquivo);
      filho.stderr.resume();
      matarAArvore();
    });
    filho.on("error", (erro) => {
      falha ??= erro;
      concluir(null); // o processo não nasceu: não há "close" a esperar
    });
    filho.on("exit", (codigo) => {
      saiu = true;
      codigoDaSaida = codigo;
      clearTimeout(temporizadorDoPrazo);
      armarEncerramento();
    });
    // "close" só vem depois do fim de stdout e stderr, então o registro já tem tudo.
    filho.on("close", async (codigo) => {
      if (morte) await morte;
      concluir(codigo);
    });
    sinal?.addEventListener("abort", aoAbortar, { once: true });
  });
}
