// Modelo e permissões do perfil privado, o padrão de rodarNoOpencode (ver perfisDoOpencode.mjs).

export const MODELO_PRIVADO = "opencode/deepseek-v4.1-flash-free";

export const CONFIGURACAO_PRIVADA = Object.freeze({
  share: "disabled",
  permission: Object.freeze({
    edit: "deny",
    bash: "deny",
    grep: "deny",
    webfetch: "deny",
    websearch: "deny",
    external_directory: "deny",
    read: Object.freeze({
      "*": "allow",
      "*.env": "deny",
      "*.env.*": "deny",
      "**/.env": "deny",
      "**/.env.*": "deny",
      "*.local": "deny",
      "*.pem": "deny",
      "*.key": "deny",
      "*.pfx": "deny",
      "*.p12": "deny",
      "**/appsettings.*.json": "deny",
      "**/secrets*": "deny",
    }),
  }),
});
