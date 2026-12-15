// Secret files (.env, keys, certificates): CLAUDE.md forbids them from reaching an agent. Pure function.

const VERSIONED_TEMPLATES = /^\.env\.(example|sample|template)$/;
const NAMES = /^(\.env(\..+)?|\.envrc|\.npmrc|\.pypirc|\.netrc|id_(rsa|dsa|ecdsa|ed25519))$/;
const EXTENSIONS = /\.(pem|key|pfx|p12|p8|jks|keystore)$/;

/** @param {string} normalizedPath path with "/" */
export function looksLikeSecretFile(normalizedPath) {
  const name = normalizedPath.replace(/\/$/, "").split("/").pop().toLowerCase();
  if (VERSIONED_TEMPLATES.test(name)) return false;
  return NAMES.test(name) || EXTENSIONS.test(name);
}
