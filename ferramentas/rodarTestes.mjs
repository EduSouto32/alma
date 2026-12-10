#!/usr/bin/env node
// Roda os testes de uma pasta do projeto num container sem segredo e sem rede. É a ferramenta `rodar_testes` dos agentes
// da NVIDIA, e quem quiser também chama direto:
//
//   node ~/alma/ferramentas/rodarTestes.mjs [--projeto <pasta>] [--alvo <pasta-relativa>] [-- <filtro>...]
//
// Imprime o resultado, o caminho do registro com a saída inteira e o resumo dela. Sai com o código dos testes.
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AlvoForaDoProjeto } from "./alvoDoTeste.mjs";
import { ErroDeReceita } from "./receitaDeTeste.mjs";
import { resumoDaSaida } from "./resumoDaSaida.mjs";
import { testarNoContainer } from "./testarNoContainer.mjs";

const ALMA = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function lerArgumentos(argv) {
  const separador = argv.indexOf("--");
  const opcoes = separador === -1 ? argv : argv.slice(0, separador);
  const valor = (nome) => {
    const i = opcoes.indexOf(nome);
    return i === -1 ? undefined : opcoes[i + 1];
  };
  return { projeto: resolve(valor("--projeto") ?? process.cwd()), alvo: valor("--alvo"), filtro: separador === -1 ? [] : argv.slice(separador + 1) };
}

const { projeto, alvo, filtro } = lerArgumentos(process.argv.slice(2));
try {
  const { codigo, saida, registro, dados } = await testarNoContainer({
    projeto,
    alvo,
    filtro,
    configuracaoGlobal: join(ALMA, "opencode", "opencode.jsonc"),
  });
  const resultado = codigo === 0 ? "passou" : `falhou (código ${codigo})`;
  console.log(`Testes de ${dados.alvo} (${dados.pilha}, ${dados.imagem}) no container sem rede: ${resultado}`);
  console.log(`Código testado: ${dados.impressao}. Registro com a saída inteira: ${registro}`);
  if (dados.bloqueados) console.log(`${dados.bloqueados} arquivo(s) bloqueado(s) para a NVIDIA ficaram fora do container.`);
  console.log(`\n${resumoDaSaida(saida)}`);
  process.exitCode = codigo === 0 ? 0 : 1;
} catch (erro) {
  if (!(erro instanceof ErroDeReceita) && !(erro instanceof AlvoForaDoProjeto)) throw erro;
  console.log(`Não rodei os testes: ${erro.message}`);
  process.exitCode = 2;
}
