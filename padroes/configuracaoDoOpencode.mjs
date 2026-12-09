// A configuração global do OpenCode, montada a partir do modelo da alma com os caminhos desta máquina. Funções puras.

export const MARCA_DO_OPENCODE = "// alma:gerado";

const barraNormal = (caminho) => caminho.replaceAll("\\", "/");

/** O modelo com `{{ALMA}}` e `{{CASA}}` trocados pelos caminhos da máquina, e a marca no topo. */
export function montarConfiguracaoDoOpencode(modelo, alma, casa) {
  const aviso = `${MARCA_DO_OPENCODE}: feito por padroes/sincronizar.mjs a partir de opencode/opencode.jsonc da alma. Edite lá.`;
  const corpo = modelo.replace(/^﻿/, "").replaceAll("{{ALMA}}", barraNormal(alma)).replaceAll("{{CASA}}", barraNormal(casa));
  return `${aviso}\n${corpo}`;
}

/** Só a configuração que a alma gerou é trocada sozinha; outra é da pessoa, e o instalador é quem a guarda. */
export const ehDaAlma = (texto) => texto.startsWith(MARCA_DO_OPENCODE);
