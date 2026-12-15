// Os dois perfis do OpenCode: modelo, permissões e aviso andam juntos, para um modelo que registra nunca rodar com o material do outro.
// Decisões do dono (2026-12-12): as permissões são só configuração, sem sandbox do sistema, por isso nenhum perfil tem terminal,
// escrita nem busca por conteúdo (a busca passaria por cima da lista de segredos).
import { PINNED_NOTICE, PUBLIC_NOTICE } from "./pinnedNotice.mjs";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";

/** @typedef {{ modelo: string, configuracao: object, aviso: string }} PerfilDoOpencode */

/** O provedor não guarda nem treina com os dados: serve para qualquer código. Sem web. */
export const PRIVATE_PROFILE = Object.freeze({ modelo: PRIVATE_MODEL, configuracao: PRIVATE_CONFIG, aviso: PINNED_NOTICE });

/** A NVIDIA registra tudo o que recebe: só material que já é público. Lê páginas da web. */
export const PUBLIC_PROFILE = Object.freeze({
  modelo: "opencode/nemotron-3.5-super-vl-free",
  aviso: PUBLIC_NOTICE,
  configuracao: Object.freeze({
    ...PRIVATE_CONFIG,
    permission: Object.freeze({ ...PRIVATE_CONFIG.permission, webfetch: "allow" }),
  }),
});
