// Model and permissions of the private profile, the default for runOnOpencode (see opencodeProfiles.mjs).

export const PRIVATE_MODEL = "opencode/deepseek-v4.1-flash-free";

export const PRIVATE_CONFIG = Object.freeze({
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
