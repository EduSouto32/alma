// A configuração global do OpenCode, montada a partir do modelo da alma com os caminhos desta máquina. Funções puras.
import { assinaturaDe } from "./assinatura.mjs";

export const MARCA_DO_OPENCODE = "// alma:gerado";

const barraNormal = (caminho) => caminho.replaceAll("\\", "/");

/**
 * Um arquivo do OpenCode gerado de um modelo da alma: `{{ALMA}}` e `{{CASA}}` trocados pelos caminhos da máquina, e a
 * marca com a assinatura no topo. `origem` é o caminho do modelo dentro da alma.
 */
export function montarDoModelo(modelo, alma, casa, origem) {
  const corpo = modelo.replace(/^﻿/, "").replaceAll("{{ALMA}}", barraNormal(alma)).replaceAll("{{CASA}}", barraNormal(casa));
  return `${MARCA_DO_OPENCODE} ${assinaturaDe(corpo)}: feito por padroes/sincronizar.mjs a partir de ${origem} da alma. Edite lá.\n${corpo}`;
}

/** A configuração global do OpenCode. */
export const montarConfiguracaoDoOpencode = (modelo, alma, casa) => montarDoModelo(modelo, alma, casa, "opencode/opencode.jsonc");

/** Só a configuração que a alma gerou é trocada sozinha; outra é da pessoa, e o instalador é quem a guarda. */
export const ehDaAlma = (texto) => texto.startsWith(MARCA_DO_OPENCODE);
