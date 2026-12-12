// O registro e o esquema ao lado dele (mesma pasta) não podem ficar dentro da pasta da parte. Função pura, sem seguir links simbólicos.
import path from "node:path";
import { ErroDeRegistroDentroDaPastaDoAgy } from "./errosDoAgy.mjs";

/** @throws {ErroDeRegistroDentroDaPastaDoAgy} */
export function validarRegistroForaDaPasta(registro, pasta) {
  const relativo = path.relative(path.resolve(pasta), path.resolve(registro));
  const fora = relativo === ".." || relativo.startsWith(`..${path.sep}`) || path.isAbsolute(relativo);
  if (!fora) throw new ErroDeRegistroDentroDaPastaDoAgy(registro, pasta);
}
