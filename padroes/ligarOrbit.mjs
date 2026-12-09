// O Orbit só liga o kernel em pasta que ele reconhece como projeto; um `.orbit` liga em tudo abaixo de uma pasta.
import { existsSync } from "node:fs";
import { gravarArquivo } from "./gravarArquivo.mjs";
import { join } from "node:path";

/** @returns {string | null} o que foi feito, ou null quando o marcador já existia */
export function ligarOrbitEm(pasta) {
  const marcador = join(pasta, ".orbit");
  if (existsSync(marcador)) return null;
  gravarArquivo(marcador, "Liga o kernel do HM Orbit em todos os projetos abaixo desta pasta (o Orbit não reconhece .NET nem monorepo sem marcador na raiz).\n");
  return `kernel do Orbit ligado em tudo abaixo de ${pasta}`;
}
