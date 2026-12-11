import {
  duracao,
  proporcaoDasIas,
  rotuloDoEstado,
} from "./desenhoDaArvore.js";

const ESTADOS_DE_AGENTE_VALIDOS = new Set([
  "rodando",
  "pronto",
  "bloqueado",
  "falta-contexto",
  "interrompido",
]);

const IAS_VALIDAS = new Set(["gemini", "claude"]);

const elementos = {
  resumoGeral: document.getElementById("resumo-geral"),
  estadoCarregando: document.getElementById("estado-carregando"),
  estadoVazio: document.getElementById("estado-vazio"),
  estadoErro: document.getElementById("estado-erro"),
  erroMensagem: document.getElementById("erro-mensagem"),
  botaoTentarNovamente: document.getElementById("botao-tentar-novamente"),
  estadoSucesso: document.getElementById("estado-sucesso"),
  listaSessoes: document.getElementById("lista-sessoes"),
};

/** Estado local do painel */
const estado = {
  sessoes: [],
  geradoEm: null,
  agenteSelecionadoChave: null,
  primeiraCargaConcluida: false,
  agentesConhecidos: new Set(),
  sessoesExpandidasManualmente: new Map(),
  ultimoEstadoDasSessoes: new Map(),
  temporizadorId: null,
  cancelarAssinatura: null,
};

/**
 * Converte data ISO ou timestamp numérico em milissegundos.
 *
 * @param {number|string|null|undefined} valor
 * @returns {number|null}
 */
function paraMilissegundos(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return valor;
  }

  if (typeof valor === "string" && valor.trim().length > 0) {
    const convertido = Date.parse(valor);
    return Number.isFinite(convertido) ? convertido : null;
  }

  return null;
}

/**
 * Normaliza texto arbitrário vindo dos dados para uso exclusivo em textContent.
 *
 * @param {unknown} valor
 * @returns {string}
 */
function textoSeguro(valor) {
  if (typeof valor === "string") {
    return valor;
  }

  if (valor === null || valor === undefined) {
    return "";
  }

  if (typeof valor === "object") {
    try {
      return JSON.stringify(valor, null, 2);
    } catch {
      return "";
    }
  }

  return String(valor);
}

/**
 * Calcula o tempo decorrido em milissegundos de um agente.
 *
 * @param {object} agente
 * @param {number} agoraMs
 * @returns {number}
 */
function tempoDoAgenteMs(agente, agoraMs) {
  const inicioMs = paraMilissegundos(agente?.inicio);
  if (inicioMs === null) {
    return 0;
  }

  const fimMs = paraMilissegundos(agente?.fim);
  if (fimMs !== null) {
    return Math.max(0, fimMs - inicioMs);
  }

  if (agente?.estado === "rodando") {
    return Math.max(0, agoraMs - inicioMs);
  }

  const referenciaMs = paraMilissegundos(estado.geradoEm);
  if (referenciaMs !== null) {
    return Math.max(0, referenciaMs - inicioMs);
  }

  return 0;
}

/**
 * Alterna qual seção de estado de tela fica visível.
 *
 * @param {"carregando"|"vazio"|"erro"|"sucesso"} tela
 */
function mostrarTela(tela) {
  elementos.estadoCarregando.hidden = tela !== "carregando";
  elementos.estadoVazio.hidden = tela !== "vazio";
  elementos.estadoErro.hidden = tela !== "erro";
  elementos.estadoSucesso.hidden = tela !== "sucesso";
}

/**
 * Gera a chave única de um agente dentro da sua sessão.
 *
 * @param {string} sessaoId
 * @param {string} agenteId
 * @returns {string}
 */
function chaveDoAgente(sessaoId, agenteId) {
  return `${sessaoId}::${agenteId}`;
}

/**
 * Determina se uma sessão deve estar recolhida.
 * Sessões "parada" começam recolhidas; sessões "trabalhando" começam abertas.
 *
 * @param {object} sessao
 * @returns {boolean}
 */
function sessaoEstaRecolhida(sessao) {
  const id = textoSeguro(sessao?.id);
  const estadoAtual = sessao?.estado === "trabalhando" ? "trabalhando" : "parada";
  const estadoAnterior = estado.ultimoEstadoDasSessoes.get(id);

  if (estadoAnterior !== undefined && estadoAnterior !== estadoAtual) {
    estado.sessoesExpandidasManualmente.delete(id);
  }

  estado.ultimoEstadoDasSessoes.set(id, estadoAtual);

  if (estado.sessoesExpandidasManualmente.has(id)) {
    return !estado.sessoesExpandidasManualmente.get(id);
  }

  return estadoAtual === "parada";
}

/**
 * Formata a contagem de agentes no cabeçalho da sessão.
 *
 * @param {object} sessao
 * @param {Array<object>} agentes
 * @param {boolean} recolhida
 * @returns {string}
 */
function textoDeContagemDaSessao(sessao, agentes, recolhida) {
  const total = agentes.length;
  const rodando = agentes.filter((agente) => agente?.estado === "rodando").length;

  if (!recolhida && sessao?.estado === "trabalhando" && rodando > 0) {
    return `${rodando} rodando · ${total}`;
  }

  const contagem = total === 1 ? "1 agente" : `${total} agentes`;
  if (sessao?.estado !== "parada" || typeof sessao?.ultimaAtividade !== "number") return contagem;
  return `${contagem} · há ${duracao(Math.max(0, Date.now() - sessao.ultimaAtividade))}`;
}

/**
 * Atualiza o resumo no cabeçalho do painel.
 *
 * @param {Array<object>} sessoes
 */
function atualizarResumoGeral(sessoes) {
  if (!Array.isArray(sessoes) || sessoes.length === 0) {
    elementos.resumoGeral.textContent = "";
    return;
  }

  let rodando = 0;
  let ativas = 0;

  for (const sessao of sessoes) {
    if (sessao?.estado === "trabalhando") {
      ativas += 1;
    }

    const agentes = Array.isArray(sessao?.agentes) ? sessao.agentes : [];
    for (const agente of agentes) {
      if (agente?.estado === "rodando") {
        rodando += 1;
      }
    }
  }

  if (rodando > 0) {
    elementos.resumoGeral.textContent = `${rodando} rodando`;
    return;
  }

  if (ativas > 0) {
    elementos.resumoGeral.textContent =
      ativas === 1 ? "1 ativa" : `${ativas} ativas`;
    return;
  }

  elementos.resumoGeral.textContent =
    sessoes.length === 1 ? "1 sessão" : `${sessoes.length} sessões`;
}

/**
 * Formata a linha de metadados técnicos (modelo e ferramentas) do detalhe.
 *
 * @param {object} agente
 * @returns {string}
 */
function textoDeMetadadosDoAgente(agente) {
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
 * Cria um bloco de texto monoespaçado com rolagem própria para tarefa ou retorno.
 *
 * @param {string} rotulo
 * @param {unknown} conteudo
 * @param {string} textoVazio
 * @param {string} tipoBloco
 * @returns {HTMLElement}
 */
function criarSecaoDeDetalhe(rotulo, conteudo, textoVazio, tipoBloco) {
  const secao = document.createElement("div");
  secao.className = "agente-secao";

  const titulo = document.createElement("p");
  titulo.className = "agente-secao-rotulo";
  titulo.textContent = rotulo;

  const texto = textoSeguro(conteudo).trim();
  const pre = document.createElement("pre");
  pre.className =
    texto.length > 0
      ? "agente-bloco-mono"
      : "agente-bloco-mono agente-bloco-mono--vazio";
  pre.dataset.rolagemBloco = tipoBloco;
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", rotulo);
  pre.textContent = texto.length > 0 ? texto : textoVazio;

  secao.append(titulo, pre);
  return secao;
}

/**
 * Cria o elemento de lista de um agente na árvore.
 *
 * @param {string} sessaoId
 * @param {object} agente
 * @param {number} agoraMs
 * @param {boolean} animarEntrada
 * @returns {HTMLLIElement}
 */
function criarNoDeAgente(sessaoId, agente, agoraMs, animarEntrada) {
  const agenteId = textoSeguro(agente?.id);
  const chave = chaveDoAgente(sessaoId, agenteId);
  const selecionado = estado.agenteSelecionadoChave === chave;
  const iaNormalizada = IAS_VALIDAS.has(agente?.ia) ? agente.ia : "desconhecida";
  const estadoNormalizado = ESTADOS_DE_AGENTE_VALIDOS.has(agente?.estado)
    ? agente.estado
    : "desconhecido";
  const detalheId = `detalhe-${encodeURIComponent(chave)}`;

  const item = document.createElement("li");
  item.className = "agente-no";
  item.dataset.ia = iaNormalizada;
  item.dataset.estado = estadoNormalizado;

  if (selecionado) {
    item.classList.add("agente-no--selecionado");
  }

  if (animarEntrada) {
    item.classList.add("agente-no--nova");
  }

  const bloco = document.createElement("div");
  bloco.className = "agente-bloco";

  const tipoTexto = textoSeguro(agente?.tipo).trim() || "agente";
  const descricaoTexto = textoSeguro(agente?.descricao).trim();
  const rotuloEstado = rotuloDoEstado(estadoNormalizado);
  const tempoFormatado = duracao(tempoDoAgenteMs(agente, agoraMs));

  const botaoLinha = document.createElement("button");
  botaoLinha.type = "button";
  botaoLinha.className = "agente-linha";
  botaoLinha.dataset.focoId = `agente:${chave}`;
  botaoLinha.setAttribute("aria-expanded", selecionado ? "true" : "false");
  if (selecionado) {
    botaoLinha.setAttribute("aria-controls", detalheId);
  }
  botaoLinha.setAttribute(
    "aria-label",
    [
      tipoTexto,
      iaNormalizada !== "desconhecida" ? iaNormalizada : "",
      descricaoTexto,
      rotuloEstado,
      tempoFormatado,
    ]
      .filter(Boolean)
      .join(", ")
  );

  const ponto = document.createElement("span");
  ponto.className = "agente-ponto";
  ponto.setAttribute("aria-hidden", "true");

  const tipo = document.createElement("span");
  tipo.className = "agente-tipo";
  tipo.textContent = tipoTexto;

  const descricao = document.createElement("span");
  descricao.className = "agente-descricao";
  descricao.textContent = descricaoTexto;
  if (descricaoTexto.length > 0) {
    descricao.title = descricaoTexto;
  }

  const meta = document.createElement("span");
  meta.className = "agente-meta";

  const spanEstado = document.createElement("span");
  spanEstado.className = "agente-estado";
  spanEstado.textContent = rotuloEstado;

  const spanTempo = document.createElement("span");
  spanTempo.className = "agente-tempo";
  spanTempo.textContent = tempoFormatado;

  const inicioMs = paraMilissegundos(agente?.inicio);
  if (estadoNormalizado === "rodando" && inicioMs !== null && agente?.fim == null) {
    spanTempo.dataset.tempoRodando = String(inicioMs);
  }

  meta.append(spanEstado, spanTempo);
  botaoLinha.append(ponto, tipo, descricao, meta);

  botaoLinha.addEventListener("click", () => {
    alternarSelecaoDoAgente(chave);
  });

  bloco.append(botaoLinha);

  if (selecionado) {
    const detalhe = document.createElement("div");
    detalhe.id = detalheId;
    detalhe.className = "agente-detalhe";

    const metadados = textoDeMetadadosDoAgente(agente);
    if (metadados.length > 0) {
      const info = document.createElement("p");
      info.className = "agente-detalhe-info";
      info.textContent = metadados;
      detalhe.append(info);
    }

    detalhe.append(
      criarSecaoDeDetalhe(
        "Tarefa",
        agente?.tarefa,
        "Sem tarefa registrada.",
        `tarefa:${chave}`
      ),
      criarSecaoDeDetalhe(
        "Retorno",
        agente?.retorno,
        estadoNormalizado === "rodando"
          ? "Aguardando retorno..."
          : "Sem retorno registrado.",
        `retorno:${chave}`
      )
    );

    bloco.append(detalhe);
  }

  item.append(bloco);
  return item;
}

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
 * @param {object} sessao
 * @param {number} agoraMs
 * @param {Set<string>} novosAgentes
 * @returns {HTMLElement}
 */
function criarElementoDeSessao(sessao, agoraMs, novosAgentes) {
  const sessaoId = textoSeguro(sessao?.id);
  const nome = textoSeguro(sessao?.nome).trim() || "Sessão sem nome";
  const agentes = Array.isArray(sessao?.agentes) ? sessao.agentes : [];
  const recolhida = sessaoEstaRecolhida(sessao);
  const listaId = `sessao-agentes-${encodeURIComponent(sessaoId)}`;

  const artigo = document.createElement("article");
  artigo.className =
    sessao?.estado === "parada" ? "sessao sessao--parada" : "sessao";

  const cabecalho = document.createElement("button");
  cabecalho.type = "button";
  cabecalho.className = "sessao-cabecalho";
  cabecalho.dataset.focoId = `sessao:${sessaoId}`;
  cabecalho.setAttribute("aria-expanded", recolhida ? "false" : "true");
  if (!recolhida && agentes.length > 0) {
    cabecalho.setAttribute("aria-controls", listaId);
  }

  const contagemTexto = textoDeContagemDaSessao(sessao, agentes, recolhida);
  cabecalho.setAttribute(
    "aria-label",
    `${nome}, ${rotuloDoEstado(sessao?.estado)}, ${contagemTexto}`
  );

  const spanNome = document.createElement("span");
  spanNome.className = "sessao-nome";
  spanNome.textContent = nome;
  spanNome.title = nome;

  const spanContagem = document.createElement("span");
  spanContagem.className = "sessao-contagem";
  spanContagem.textContent = contagemTexto;

  cabecalho.append(spanNome, spanContagem);
  cabecalho.addEventListener("click", () => {
    estado.sessoesExpandidasManualmente.set(sessaoId, recolhida);
    renderizarArvore(new Set());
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
      criarNoDeAgente(sessaoId, agente, agoraMs, novosAgentes.has(chave))
    );
  }

  artigo.append(lista);
  return artigo;
}

/**
 * Alterna a seleção de uma linha de agente, preservando o foco na linha.
 *
 * @param {string} chave
 */
function alternarSelecaoDoAgente(chave) {
  estado.agenteSelecionadoChave =
    estado.agenteSelecionadoChave === chave ? null : chave;
  renderizarArvore(new Set());
}

/**
 * Captura posição de rolagem dos blocos de detalhe antes de re-renderizar.
 *
 * @returns {Map<string, number>}
 */
function capturarRolagensDeDetalhe() {
  const rolagens = new Map();
  const blocos = elementos.listaSessoes.querySelectorAll("[data-rolagem-bloco]");

  for (const bloco of blocos) {
    rolagens.set(bloco.dataset.rolagemBloco, bloco.scrollTop);
  }

  return rolagens;
}

/**
 * Restaura posição de rolagem dos blocos de detalhe após re-renderizar.
 *
 * @param {Map<string, number>} rolagens
 */
function restaurarRolagensDeDetalhe(rolagens) {
  if (rolagens.size === 0) {
    return;
  }

  const blocos = elementos.listaSessoes.querySelectorAll("[data-rolagem-bloco]");
  for (const bloco of blocos) {
    const topo = rolagens.get(bloco.dataset.rolagemBloco);
    if (typeof topo === "number" && topo > 0) {
      bloco.scrollTop = topo;
    }
  }
}

/**
 * Atualiza a cada 1 s apenas o texto de duração dos agentes em execução.
 */
function atualizarTemposEmExecucao() {
  const marcadores = elementos.listaSessoes.querySelectorAll(
    "[data-tempo-rodando]"
  );

  if (marcadores.length === 0) {
    pararRelogio();
    return;
  }

  const agoraMs = Date.now();
  for (const marcador of marcadores) {
    const inicioMs = Number(marcador.dataset.tempoRodando);
    if (Number.isFinite(inicioMs)) {
      marcador.textContent = duracao(Math.max(0, agoraMs - inicioMs));
    }
  }
}

function sincronizarRelogio() {
  const temRodando =
    elementos.listaSessoes.querySelector("[data-tempo-rodando]") !== null;

  if (temRodando && estado.temporizadorId === null) {
    estado.temporizadorId = window.setInterval(atualizarTemposEmExecucao, 1000);
  } else if (!temRodando) {
    pararRelogio();
  }
}

function pararRelogio() {
  if (estado.temporizadorId !== null) {
    window.clearInterval(estado.temporizadorId);
    estado.temporizadorId = null;
  }
}

/**
 * Renderiza o conjunto atual de sessões preservando foco e rolagem dos detalhes.
 *
 * @param {Set<string>} novosAgentes
 */
function renderizarArvore(novosAgentes) {
  atualizarResumoGeral(estado.sessoes);

  if (estado.sessoes.length === 0) {
    pararRelogio();
    elementos.listaSessoes.replaceChildren();
    mostrarTela("vazio");
    return;
  }

  const focoAnterior = document.activeElement?.dataset?.focoId ?? null;
  const rolagensAnteriores = capturarRolagensDeDetalhe();
  const agoraMs = Date.now();

  const fragmento = document.createDocumentFragment();
  for (const sessao of estado.sessoes) {
    fragmento.append(criarElementoDeSessao(sessao, agoraMs, novosAgentes));
  }

  elementos.listaSessoes.replaceChildren(fragmento);
  mostrarTela("sucesso");
  restaurarRolagensDeDetalhe(rolagensAnteriores);

  if (focoAnterior !== null) {
    const alvo = elementos.listaSessoes.querySelector(
      `[data-foco-id="${CSS.escape(focoAnterior)}"]`
    );
    if (alvo instanceof HTMLElement) {
      alvo.focus({ preventScroll: true });
    }
  }

  sincronizarRelogio();
}

/**
 * Processa um pacote { sessoes, geradoEm } recebido do plugin.
 *
 * @param {object} dados
 */
function aplicarDados(dados) {
  const sessoesRecebidas = Array.isArray(dados?.sessoes) ? dados.sessoes : [];
  const novosAgentes = new Set();
  const chavesAtuais = new Set();

  for (const sessao of sessoesRecebidas) {
    const sessaoId = textoSeguro(sessao?.id);
    const agentes = Array.isArray(sessao?.agentes) ? sessao.agentes : [];

    for (const agente of agentes) {
      const chave = chaveDoAgente(sessaoId, textoSeguro(agente?.id));
      chavesAtuais.add(chave);

      if (estado.primeiraCargaConcluida && !estado.agentesConhecidos.has(chave)) {
        novosAgentes.add(chave);
      }
    }
  }

  estado.agentesConhecidos = chavesAtuais;

  if (
    estado.agenteSelecionadoChave !== null &&
    !chavesAtuais.has(estado.agenteSelecionadoChave)
  ) {
    estado.agenteSelecionadoChave = null;
  }

  estado.sessoes = sessoesRecebidas;
  estado.geradoEm = dados?.geradoEm ?? null;
  estado.primeiraCargaConcluida = true;

  renderizarArvore(novosAgentes);
}

/**
 * Exibe o estado de erro com mensagem segura e botão de nova tentativa.
 *
 * @param {unknown} erro
 */
function exibirErro(erro) {
  pararRelogio();
  elementos.resumoGeral.textContent = "";

  let mensagem = "O serviço do plugin não respondeu.";
  if (erro instanceof Error && erro.message.trim().length > 0) {
    mensagem = erro.message.trim();
  } else if (typeof erro === "string" && erro.trim().length > 0) {
    mensagem = erro.trim();
  }

  elementos.erroMensagem.textContent = mensagem;
  mostrarTela("erro");
}

/**
 * Obtém o canal do plugin no ambiente do Orca.
 *
 * @returns {{ request: Function, on: Function } | null}
 */
function obterPluginOrca() {
  const plugin = globalThis.orca?.plugin;
  if (
    plugin &&
    typeof plugin.request === "function" &&
    typeof plugin.on === "function"
  ) {
    return plugin;
  }

  return null;
}

/**
 * Garante a assinatura única do evento de atualização do plugin.
 *
 * @param {{ on: Function }} plugin
 */
function garantirAssinatura(plugin) {
  if (estado.cancelarAssinatura !== null) {
    return;
  }

  const retorno = plugin.on("arvore.mudou", (dados) => {
    aplicarDados(dados);
  });

  estado.cancelarAssinatura =
    typeof retorno === "function" ? retorno : () => {};
}

/**
 * Solicita o estado inicial da árvore ao worker do plugin.
 */
async function carregarArvore() {
  mostrarTela("carregando");

  const plugin = obterPluginOrca();
  if (!plugin) {
    exibirErro("API do plugin Orca indisponível neste contexto.");
    return;
  }

  garantirAssinatura(plugin);

  try {
    const dados = await plugin.request("arvore.get");
    aplicarDados(dados);
  } catch (erro) {
    exibirErro(erro);
  }
}

function inicializar() {
  elementos.botaoTentarNovamente.addEventListener("click", () => {
    void carregarArvore();
  });

  window.addEventListener("beforeunload", () => {
    pararRelogio();
    if (typeof estado.cancelarAssinatura === "function") {
      estado.cancelarAssinatura();
    }
  });

  void carregarArvore();
}

inicializar();
