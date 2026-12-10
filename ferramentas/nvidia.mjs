#!/usr/bin/env node
// Passa uma tarefa para um agente da NVIDIA (OpenCode) e devolve só o que importa: a resposta final, a sessão e os
// testes que ele rodou no container, dizendo se valem para o código como ficou.
//
//   node ~/alma/ferramentas/nvidia.mjs <agente> ["tarefa"] [--dir <projeto>] [--sessao <id>]
//
// Sem a tarefa no argumento, ela vem da entrada padrão (bom para tarefa de várias linhas). Agentes: explorador,
// implementador, testador, documentador. Demora minutos: quem chama roda em segundo plano.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { arquivosDoProjeto, impressaoDosArquivos, regrasDoProjeto } from "./copiaSemSegredo.mjs";
import { executavelDoOpencode } from "./executavelDoOpencode.mjs";
import { registrosDesde } from "./registroDeTestes.mjs";
import { falhaPassageira, respostaDoOpencode } from "./respostaDoOpencode.mjs";

const ALMA = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AGENTES = ["explorador", "implementador", "testador", "documentador"];
const LIMITE_MS = 45 * 60 * 1000;
const ESPERAS_MS = [30_000, 90_000];

function lerArgumentos(argv) {
  const opcoes = {};
  const soltos = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--dir" || argv[i] === "--sessao") opcoes[argv[i].slice(2)] = argv[++i];
    else soltos.push(argv[i]);
  }
  const [agente, ...tarefa] = soltos;
  return { agente, tarefa: tarefa.join(" "), dir: resolve(opcoes.dir ?? process.cwd()), sessao: opcoes.sessao };
}

function rodarOpencode(argumentos, dir) {
  return new Promise((resolver, rejeitar) => {
    const processo = spawn(executavelDoOpencode(process.platform, process.env.PATH, existsSync), argumentos, {
      cwd: dir,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let saida = "";
    let erros = "";
    processo.stdout.on("data", (pedaco) => (saida += pedaco));
    processo.stderr.on("data", (pedaco) => (erros += pedaco));
    const relogio = setTimeout(() => processo.kill(), LIMITE_MS);
    processo.on("error", (erro) => {
      clearTimeout(relogio);
      rejeitar(erro);
    });
    processo.on("close", (codigo) => {
      clearTimeout(relogio);
      resolver({ codigo, saida, erros });
    });
  });
}

/** Os testes que o agente rodou no container durante a tarefa, e se o código ainda é o mesmo que foi testado. */
function testesDaTarefa(dir, desde) {
  const registros = registrosDesde(dir, desde);
  if (!registros.length) return "Testes no container durante a tarefa: nenhum.";
  const { visiveis } = arquivosDoProjeto(dir, regrasDoProjeto(dir, join(ALMA, "opencode", "opencode.jsonc")));
  const atual = impressaoDosArquivos(dir, visiveis);
  const linhas = registros.map(({ caminho, dados }) => {
    const resultado = dados.codigo === 0 ? "passou" : `falhou (${dados.codigo})`;
    const filtro = dados.filtro?.length ? ` [${dados.filtro.join(" ")}]` : "";
    const vale = dados.impressao === atual ? "vale para o código atual" : "o código mudou depois desta rodada";
    return `- ${dados.alvo}${filtro} (${dados.pilha}): ${resultado}; ${vale}. Registro: ${caminho}`;
  });
  return `Testes no container durante a tarefa (o último é o que conta):\n${linhas.join("\n")}`;
}

const { agente, tarefa: doArgumento, dir, sessao } = lerArgumentos(process.argv.slice(2));
if (!AGENTES.includes(agente)) {
  console.error(`uso: nvidia.mjs <${AGENTES.join("|")}> ["tarefa"] [--dir <projeto>] [--sessao <id>]`);
  process.exit(2);
}
const tarefa = doArgumento || readFileSync(0, "utf8").trim();
if (!tarefa) {
  console.error("faltou a tarefa (no argumento ou na entrada padrão)");
  process.exit(2);
}

const inicio = new Date();
const argumentos = ["run", "--agent", agente, "--format", "json", "--dir", dir, ...(sessao ? ["--session", sessao] : []), tarefa];
let rodada = await rodarOpencode(argumentos, dir);
let resposta = respostaDoOpencode(rodada.saida);
for (const espera of ESPERAS_MS) {
  if (!falhaPassageira(resposta)) break;
  console.error(`A NVIDIA recusou (${resposta.erros[0]}); tento de novo em ${espera / 1000} s.`);
  await new Promise((pronto) => setTimeout(pronto, espera));
  rodada = await rodarOpencode(argumentos, dir);
  resposta = respostaDoOpencode(rodada.saida);
}
const { codigo, erros: stderr } = rodada;

console.log(resposta.texto || "(o agente não escreveu resposta)");
console.log("\n---");
if (resposta.erros.length || codigo !== 0) {
  console.log(`Erros do OpenCode (código ${codigo}): ${[...resposta.erros, stderr.trim().split("\n").slice(-5).join(" | ")].filter(Boolean).join("; ")}`);
}
console.log(`Sessão: ${resposta.sessao ?? "desconhecida"} (para continuar: --sessao ${resposta.sessao ?? "<id>"}). Ferramentas usadas: ${resposta.ferramentas}.`);
console.log(testesDaTarefa(dir, inicio));
process.exitCode = codigo === 0 && !resposta.erros.length ? 0 : 1;
