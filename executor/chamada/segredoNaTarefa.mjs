// Reconhece na tarefa um segredo de formato conhecido. Pega o descuido comum, não tudo: a regra de não mandar segredo continua de quem escreve.
// Função pura.
const FORMATOS = Object.freeze([
  ["chave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["token do GitHub", /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ["chave da AWS", /\b(AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["chave do Google", /\bAIza[A-Za-z0-9_-]{35}/],
  ["chave de API (sk-, sk_live_, rk_live_)", /\b(sk-[A-Za-z0-9_-]{20,}|[sr]k_live_[A-Za-z0-9]{16,})/],
  ["token do Slack", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["token JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  // só o valor literal conta: "senha = txtSenha.Text" é código comum numa pergunta
  ["senha numa URL ou texto de conexão", /:\/\/[^\s:/@]+:[^\s:/@]+@|;\s*(password|pwd)=[^\s;"'<>{}$]{4,}/i],
  ["senha escrita no código", /\b(password|pwd|senha)\s*[=:]\s*(["'])[^"'\s{}$]{6,}\2/i],
]);

/** @param {string} texto @returns {string | null} o tipo do segredo, nunca o valor */
export function segredoNaTarefa(texto) {
  return FORMATOS.find(([, formato]) => formato.test(texto))?.[0] ?? null;
}
