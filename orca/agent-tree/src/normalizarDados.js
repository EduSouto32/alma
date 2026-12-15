/**
 * Funções puras de validação e normalização dos dados recebidos do worker.
 * Sem acesso a DOM nem relógio interno.
 */

const ESTADOS_DE_AGENTE_VALIDOS = new Set([
  "rodando",
  "pronto",
  "bloqueado",
  "falta-contexto",
  "interrompido",
]);

const IAS_VALIDAS = new Set(["gemini", "claude"]);

/**
 * Converte data ISO ou timestamp numérico em milissegundos.
 *
 * @param {number|string|null|undefined} valor
 * @returns {number|null}
 */
export function paraMilissegundos(valor) {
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
export function textoSeguro(valor) {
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
 * Gera a chave única de um agente dentro da sua sessão.
 *
 * @param {string} sessaoId
 * @param {string} agenteId
 * @returns {string}
 */
export function chaveDoAgente(sessaoId, agenteId) {
  return `${sessaoId}::${agenteId}`;
}

/**
 * Normaliza o identificador de IA de um agente para um valor conhecido.
 *
 * @param {unknown} ia
 * @returns {string}
 */
export function normalizarIa(ia) {
  return IAS_VALIDAS.has(ia) ? ia : "desconhecida";
}

/**
 * Normaliza o estado de um agente para um valor conhecido.
 *
 * @param {unknown} estado
 * @returns {string}
 */
export function normalizarEstadoDoAgente(estado) {
  return ESTADOS_DE_AGENTE_VALIDOS.has(estado) ? estado : "desconhecido";
}

/**
 * Retorna a lista de agentes de uma sessão de forma segura.
 *
 * @param {object} sessao
 * @returns {Array<object>}
 */
export function obterAgentesDaSessao(sessao) {
  return Array.isArray(sessao?.agentes) ? sessao.agentes : [];
}

/**
 * Normaliza o pacote `{ sessoes, geradoEm }` vindo do plugin.
 *
 * @param {unknown} dados
 * @returns {{ sessoes: Array<object>, geradoEm: number|string|null }}
 */
export function normalizarPacoteDeDados(dados) {
  return {
    sessoes: Array.isArray(dados?.sessoes) ? dados.sessoes : [],
    geradoEm: dados?.geradoEm ?? null,
  };
}

/**
 * Calcula o tempo decorrido em milissegundos de um agente.
 *
 * @param {object} agente
 * @param {number} agoraMs
 * @param {number|string|null|undefined} geradoEm
 * @returns {number}
 */
export function tempoDoAgenteMs(agente, agoraMs, geradoEm) {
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

  const referenciaMs = paraMilissegundos(geradoEm);
  if (referenciaMs !== null) {
    return Math.max(0, referenciaMs - inicioMs);
  }

  return 0;
}
