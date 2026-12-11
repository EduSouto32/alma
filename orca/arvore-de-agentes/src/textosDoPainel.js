/**
 * Funções puras de formatação dos textos exibidos no painel.
 * Sem acesso a DOM nem relógio interno.
 */

import { duracao } from "./desenhoDaArvore.js";
import { obterAgentesDaSessao, textoSeguro } from "./normalizarDados.js";

/**
 * Resolve os textos principal (título) e secundário (projeto) do cabeçalho da sessão.
 * Sem título, devolve apenas o nome do projeto como texto principal.
 *
 * @param {object} sessao
 * @returns {{ principal: string, secundario: string, dica: string }}
 */
export function rotulosDaSessao(sessao) {
  const titulo = textoSeguro(sessao?.titulo).trim();
  const nome = textoSeguro(sessao?.nome).trim();

  if (titulo.length > 0) {
    const dica = nome.length > 0 ? `${titulo} — ${nome}` : titulo;
    return { principal: titulo, secundario: nome, dica };
  }

  const principal = nome || "Sessão sem nome";
  return { principal, secundario: "", dica: principal };
}

/**
 * Formata a contagem de agentes no cabeçalho da sessão.
 *
 * @param {object} sessao
 * @param {Array<object>} agentes
 * @param {boolean} recolhida
 * @param {number} agoraMs
 * @returns {string}
 */
export function textoDeContagemDaSessao(sessao, agentes, recolhida, agoraMs) {
  const total = agentes.length;
  const rodando = agentes.filter(
    (agente) => agente?.estado === "rodando"
  ).length;

  if (!recolhida && sessao?.estado === "trabalhando" && rodando > 0) {
    return `${rodando} rodando · ${total}`;
  }

  const contagem = total === 1 ? "1 agente" : `${total} agentes`;
  if (
    sessao?.estado !== "parada" ||
    typeof sessao?.ultimaAtividade !== "number"
  ) {
    return contagem;
  }

  return `${contagem} · há ${duracao(Math.max(0, agoraMs - sessao.ultimaAtividade))}`;
}

/**
 * Formata o texto de resumo no cabeçalho geral do painel.
 *
 * @param {Array<object>} sessoes
 * @returns {string}
 */
export function textoDeResumoGeral(sessoes) {
  if (!Array.isArray(sessoes) || sessoes.length === 0) {
    return "";
  }

  let rodando = 0;
  let ativas = 0;

  for (const sessao of sessoes) {
    if (sessao?.estado === "trabalhando") {
      ativas += 1;
    }

    for (const agente of obterAgentesDaSessao(sessao)) {
      if (agente?.estado === "rodando") {
        rodando += 1;
      }
    }
  }

  if (rodando > 0) {
    return `${rodando} rodando`;
  }

  if (ativas > 0) {
    return ativas === 1 ? "1 ativa" : `${ativas} ativas`;
  }

  return sessoes.length === 1 ? "1 sessão" : `${sessoes.length} sessões`;
}

/**
 * Formata a linha de metadados técnicos (modelo e ferramentas) do detalhe.
 *
 * @param {object} agente
 * @returns {string}
 */
export function textoDeMetadadosDoAgente(agente) {
  const partes = [];
  const modelo = textoSeguro(agente?.modelo).trim();

  if (modelo.length > 0) {
    partes.push(modelo);
  }

  if (Array.isArray(agente?.ferramentas) && agente.ferramentas.length > 0) {
    const quantidade = agente.ferramentas.length;
    partes.push(
      quantidade === 1 ? "1 ferramenta" : `${quantidade} ferramentas`
    );
  } else if (
    typeof agente?.ferramentas === "number" &&
    Number.isFinite(agente.ferramentas) &&
    agente.ferramentas > 0
  ) {
    partes.push(
      agente.ferramentas === 1
        ? "1 ferramenta"
        : `${agente.ferramentas} ferramentas`
    );
  }

  return partes.join(" · ");
}

/**
 * Monta o rótulo acessível da linha de um agente.
 *
 * @param {{ tipoTexto: string, iaNormalizada: string, descricaoTexto: string, rotuloEstado: string, tempoFormatado: string }} campos
 * @returns {string}
 */
export function rotuloAcessivelDoAgente({
  tipoTexto,
  iaNormalizada,
  descricaoTexto,
  rotuloEstado,
  tempoFormatado,
}) {
  return [
    tipoTexto,
    iaNormalizada !== "desconhecida" ? iaNormalizada : "",
    descricaoTexto,
    rotuloEstado,
    tempoFormatado,
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Extrai uma mensagem segura para exibir na tela de erro.
 *
 * @param {unknown} erro
 * @returns {string}
 */
export function mensagemDeErro(erro) {
  if (erro instanceof Error && erro.message.trim().length > 0) {
    return erro.message.trim();
  }

  if (typeof erro === "string" && erro.trim().length > 0) {
    return erro.trim();
  }

  return "O serviço do plugin não respondeu.";
}
