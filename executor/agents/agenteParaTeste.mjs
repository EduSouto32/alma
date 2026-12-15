// Monta o texto de um agente da fonte neutra para os testes; `trocas` sobrescreve campos do frontmatter.

export function textoDeAgente(trocas = {}, corpo = "\nVocê faz o trabalho.\n") {
  const campos = { nome: "exemplo", descricao: "Faz o exemplo.", ferramentas: "ler, buscar", porte: "leve", ...trocas };
  const linhas = Object.entries(campos).filter(([, valor]) => valor !== undefined).map(([chave, valor]) => `${chave}: ${valor}`);
  return `---\n${linhas.join("\n")}\n---\n${corpo}`;
}
