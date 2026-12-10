// Roda um `docker` e junta a saída. Passou do limite de tempo: o container é derrubado pelo nome (matar só o cliente
// deixaria o container rodando).
import { execFile, spawn } from "node:child_process";

const LIMITE_DA_SAIDA = 32 * 1024 * 1024;

/**
 * @param {string[]} argumentos os argumentos do docker
 * @param {{ nome: string, limiteMs: number }} opcoes `nome`: o nome do container, para derrubar no limite de tempo
 * @returns {Promise<{ codigo: number, saida: string }>}
 */
export function executarDocker(argumentos, { nome, limiteMs }) {
  return new Promise((resolver, rejeitar) => {
    const processo = spawn("docker", argumentos, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const pedacos = [];
    let tamanho = 0;
    let estourou = false;
    const juntar = (pedaco) => {
      if (tamanho >= LIMITE_DA_SAIDA) return;
      pedacos.push(pedaco);
      tamanho += pedaco.length;
    };
    processo.stdout.on("data", juntar);
    processo.stderr.on("data", juntar);
    const relogio = setTimeout(() => {
      estourou = true;
      execFile("docker", ["rm", "--force", nome], () => {});
    }, limiteMs);
    processo.on("error", (erro) => {
      clearTimeout(relogio);
      rejeitar(new Error(`não consegui rodar o docker: ${erro.message}`));
    });
    processo.on("close", (codigo) => {
      clearTimeout(relogio);
      let saida = Buffer.concat(pedacos).toString("utf8");
      if (tamanho >= LIMITE_DA_SAIDA) saida += "\n[saída cortada: passou de 32 MB]";
      if (estourou) saida += `\n[derrubado: passou de ${Math.round(limiteMs / 60000)} minutos]`;
      resolver({ codigo: estourou ? 124 : (codigo ?? 1), saida });
    });
  });
}
