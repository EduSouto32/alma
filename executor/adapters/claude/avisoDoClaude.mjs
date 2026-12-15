// O aviso fixo que abre todo prompt do Claude. Função pura. Diferente do do agy: aqui o terminal existe e o git funciona,
// mas só o check, como está, e quatro formas de ler o git estão permitidos.

/** @param {{ temTerminal: boolean, check?: string }} entrada */
export function montarAvisoDoClaude({ temTerminal, check }) {
  const regras = ["Regras desta execução:"];
  if (temTerminal) {
    regras.push(
      check === undefined
        ? "só git status, git status --short, git diff e git diff HEAD; nenhum outro comando."
        : `rode o check exatamente como está, \`${check.trim()}\`, sem argumento a mais e sem redirecionar a saída; e só git status, git status --short, git diff e git diff HEAD; nenhum outro comando.`,
    );
    regras.push("Não faça commit.");
  }
  regras.push("Não saia desta pasta.", "Não leia .env, chaves nem certificados.");
  return regras.join(" ");
}
