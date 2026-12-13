// O registro de usos de cada sessão: um arquivo na pasta temporária, uma linha por uso. Só acrescenta, para que ganchos
// de ferramentas em paralelo não apaguem o uso um do outro.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const VALIDADE = 7 * 24 * 60 * 60 * 1000;

function apagarVencidos(pasta, agora) {
  for (const nome of readdirSync(pasta)) {
    const caminho = join(pasta, nome);
    // Outra sessão pode apagar o mesmo arquivo neste instante.
    const dados = statSync(caminho, { throwIfNoEntry: false });
    if (dados && agora - dados.mtimeMs > VALIDADE) rmSync(caminho, { force: true });
  }
}

function lerLinha(linha) {
  try {
    return [JSON.parse(linha)];
  } catch {
    return []; // linha que outro gancho ainda está escrevendo: no pior caso, um aviso a mais ou a menos
  }
}

/** Acrescenta o uso e devolve todos os da sessão, na ordem. */
export function registrarUso({ pasta, sessao, uso, agora }) {
  const caminho = join(pasta, `${String(sessao).replace(/[^\w-]/g, "_")}.jsonl`);
  if (!existsSync(caminho)) {
    mkdirSync(pasta, { recursive: true, mode: 0o700 }); // no Linux a pasta temporária é de todos
    apagarVencidos(pasta, agora);
  }
  appendFileSync(caminho, `${JSON.stringify(uso)}\n`);
  return readFileSync(caminho, "utf8").split("\n").filter(Boolean).flatMap(lerLinha);
}
