// Recognizes in the task a secret of a known format. Catches the common slip, not everything: the rule against sending secrets stays with whoever writes it.
// Pure function.
const FORMATS = Object.freeze([
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["GitHub token", /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ["AWS key", /\b(AKIA|ASIA)[A-Z0-9]{16}\b/],
  ["Google key", /\bAIza[A-Za-z0-9_-]{35}/],
  ["API key (sk-, sk_live_, rk_live_)", /\b(sk-[A-Za-z0-9_-]{20,}|[sr]k_live_[A-Za-z0-9]{16,})/],
  ["Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["JWT token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  // only a literal value counts: "senha = txtSenha.Text" is ordinary code in a question
  ["password in a URL or connection string", /:\/\/[^\s:/@]+:[^\s:/@]+@|;\s*(password|pwd)=[^\s;"'<>{}$]{4,}/i],
  ["password written in code", /\b(password|pwd|senha)\s*[=:]\s*(["'])[^"'\s{}$]{6,}\2/i],
]);

/** @param {string} text @returns {string | null} the secret's type, never the value */
export function secretInTask(text) {
  return FORMATS.find(([, format]) => format.test(text))?.[0] ?? null;
}
