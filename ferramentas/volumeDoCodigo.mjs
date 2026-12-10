// O volume do Docker que recebe a cópia do código de uma rodada. Gravar dentro do volume é rápido (fica no sistema de
// arquivos do Docker); montar uma pasta do Windows deixaria o `npm ci` e o build lentos demais.
import { executarDocker } from "./executarDocker.mjs";

const MINUTO = 60 * 1000;

async function docker(argumentos, nome, executar) {
  const { codigo, saida } = await executar(argumentos, { nome, limiteMs: 5 * MINUTO });
  if (codigo !== 0) throw new Error(`docker ${argumentos.slice(0, 2).join(" ")} falhou (${codigo}): ${saida.trim()}`);
}

/** Cria o volume e copia a pasta `copia` para ele, por um container que nunca roda. */
export async function criarVolumeComACopia({ volume, imagem, copia, executar = executarDocker }) {
  const transportador = `${volume}-copia`;
  await docker(["volume", "create", volume], transportador, executar);
  await docker(["create", "--name", transportador, "--network", "none", "--mount", `type=volume,src=${volume},dst=/src`, imagem, "true"], transportador, executar);
  try {
    await docker(["cp", `${copia}/.`, `${transportador}:/src`], transportador, executar);
  } finally {
    await docker(["rm", "--force", transportador], transportador, executar);
  }
}

export async function apagarVolume({ volume, executar = executarDocker }) {
  await docker(["volume", "rm", "--force", volume], volume, executar);
}
