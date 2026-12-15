/**
 * Desenho do bloco de uma sessão (cabeçalho, barra de proporção e lista de agentes).
 */

import { proporcaoDasIas, rotuloDoEstado } from "./desenhoDaArvore.js";
import {
  chaveDoAgente,
  obterAgentesDaSessao,
  textoSeguro,
} from "./normalizarDados.js";
import { rotulosDaSessao, textoDeContagemDaSessao } from "./textosDoPainel.js";
import { criarNoDeAgente } from "./desenharAgente.js";

/**
 * Cria a barra de 2 px com a proporção Gemini/Claude de uma sessão.
 *
 * @param {Array<object>} agentes
 * @returns {HTMLElement}
 */
function criarBarraDeProporcao(agentes) {
  const { gemini, claude } = proporcaoDasIas(agentes);
  const porcentagemGemini = Math.max(0, Math.min(100, gemini * 100));
  const porcentagemClaude = Math.max(0, Math.min(100, claude * 100));

  const barra = document.createElement("div");
  barra.className = "sessao-proporcao";
  barra.setAttribute("role", "img");
  barra.setAttribute(
    "aria-label",
    `Proporção de IAs: ${Math.round(porcentagemGemini)}% Gemini, ${Math.round(porcentagemClaude)}% Claude`
  );

  if (porcentagemGemini > 0) {
    const segmentoGemini = document.createElement("span");
    segmentoGemini.className = "sessao-proporcao-gemini";
    segmentoGemini.style.width = `${porcentagemGemini.toFixed(2)}%`;
    barra.append(segmentoGemini);
  }

  if (porcentagemClaude > 0) {
    const segmentoClaude = document.createElement("span");
    segmentoClaude.className = "sessao-proporcao-claude";
    segmentoClaude.style.width = `${porcentagemClaude.toFixed(2)}%`;
    barra.append(segmentoClaude);
  }

  return barra;
}

/**
 * Cria o bloco completo de uma sessão na árvore.
 *
 * @param {{
 *   sessao: object,
 *   agoraMs: number,
 *   geradoEm: number|string|null,
 *   recolhida: boolean,
 *   novosAgentes: Set<string>,
 *   agenteEstaSelecionado: (chave: string) => boolean,
 *   aoAlternarExpansao: (sessaoId: string, estavaRecolhida: boolean) => void,
 *   aoAlternarSelecaoDoAgente: (chave: string) => void,
 * }} opcoes
 * @returns {HTMLElement}
 */
export function criarElementoDeSessao({
  sessao,
  agoraMs,
  geradoEm,
  recolhida,
  novosAgentes,
  agenteEstaSelecionado,
  aoAlternarExpansao,
  aoAlternarSelecaoDoAgente,
}) {
  const sessaoId = textoSeguro(sessao?.id);
  const { principal, secundario, dica } = rotulosDaSessao(sessao);
  const agentes = obterAgentesDaSessao(sessao);
  const listaId = `sessao-agentes-${encodeURIComponent(sessaoId)}`;

  const artigo = document.createElement("article");
  artigo.className =
    sessao?.estado === "parada" ? "sessao sessao--parada" : "sessao";

  const cabecalho = document.createElement("button");
  cabecalho.type = "button";
  cabecalho.className = "sessao-cabecalho";
  cabecalho.dataset.focoId = `sessao:${sessaoId}`;
  cabecalho.title = dica;
  cabecalho.setAttribute("aria-expanded", recolhida ? "false" : "true");
  if (!recolhida && agentes.length > 0) {
    cabecalho.setAttribute("aria-controls", listaId);
  }

  const contagemTexto = textoDeContagemDaSessao(
    sessao,
    agentes,
    recolhida,
    agoraMs
  );
  const partesRotulo = [principal];
  if (secundario) {
    partesRotulo.push(secundario);
  }
  partesRotulo.push(rotuloDoEstado(sessao?.estado), contagemTexto);
  cabecalho.setAttribute("aria-label", partesRotulo.join(", "));

  const identificacao = document.createElement("span");
  identificacao.className = "sessao-identificacao";

  const spanNome = document.createElement("span");
  spanNome.className = "sessao-nome";
  spanNome.textContent = principal;
  identificacao.append(spanNome);

  if (secundario) {
    const spanProjeto = document.createElement("span");
    spanProjeto.className = "sessao-projeto";
    spanProjeto.textContent = secundario;
    identificacao.append(spanProjeto);
  }

  const spanContagem = document.createElement("span");
  spanContagem.className = "sessao-contagem";
  spanContagem.textContent = contagemTexto;

  cabecalho.append(identificacao, spanContagem);
  cabecalho.addEventListener("click", () => {
    aoAlternarExpansao(sessaoId, recolhida);
  });

  artigo.append(cabecalho);

  if (recolhida) {
    return artigo;
  }

  artigo.append(criarBarraDeProporcao(agentes));

  if (agentes.length === 0) {
    return artigo;
  }

  const lista = document.createElement("ul");
  lista.id = listaId;
  lista.className = "arvore-agentes";

  for (const agente of agentes) {
    const chave = chaveDoAgente(sessaoId, textoSeguro(agente?.id));
    lista.append(
      criarNoDeAgente({
        sessaoId,
        agente,
        agoraMs,
        geradoEm,
        selecionado: agenteEstaSelecionado(chave),
        animarEntrada: novosAgentes.has(chave),
        aoAlternarSelecao: aoAlternarSelecaoDoAgente,
      })
    );
  }

  artigo.append(lista);
  return artigo;
}
