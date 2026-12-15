// Os dois perfis do OpenCode: modelo, permissões e aviso andam juntos, para um modelo que registra nunca rodar com o material do outro.
// Decisões do dono (2026-12-12): as permissões são só configuração, sem sandbox do sistema, por isso nenhum perfil tem terminal,
// escrita nem busca por conteúdo (a busca passaria por cima da lista de segredos).
import { AVISO_FIXO, AVISO_PUBLICO } from "./avisoFixo.mjs";
import { CONFIGURACAO_PRIVADA, MODELO_PRIVADO } from "./configuracaoPrivada.mjs";

/** @typedef {{ modelo: string, configuracao: object, aviso: string }} PerfilDoOpencode */

/** O provedor não guarda nem treina com os dados: serve para qualquer código. Sem web. */
export const PERFIL_PRIVADO = Object.freeze({ modelo: MODELO_PRIVADO, configuracao: CONFIGURACAO_PRIVADA, aviso: AVISO_FIXO });

/** A NVIDIA registra tudo o que recebe: só material que já é público. Lê páginas da web. */
export const PERFIL_PUBLICO = Object.freeze({
  modelo: "opencode/nemotron-3.5-super-vl-free",
  aviso: AVISO_PUBLICO,
  configuracao: Object.freeze({
    ...CONFIGURACAO_PRIVADA,
    permission: Object.freeze({ ...CONFIGURACAO_PRIVADA.permission, webfetch: "allow" }),
  }),
});
