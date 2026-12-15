// O registro e o esquema ao lado dele (mesma pasta) não podem ficar dentro da pasta da parte. Função pura, sem seguir links simbólicos.
import path from "node:path";
import { ErroDeRegistroDentroDaPastaDoAdaptador } from "./errosDoAdaptador.mjs";

/** @param {string} cli nome do CLI, para o texto do erro
 * @throws {ErroDeRegistroDentroDaPastaDoAdaptador} */
export function validarRegistroForaDaPasta(registro, pasta, cli) {
  const relativo = path.relative(path.resolve(pasta), path.resolve(registro));
  const fora = relativo === ".." || relativo.startsWith(`..${path.sep}`) || path.isAbsolute(relativo);
  if (!fora) throw new ErroDeRegistroDentroDaPastaDoAdaptador(cli, registro, pasta);
}
