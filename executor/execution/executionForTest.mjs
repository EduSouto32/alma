// Montadores dos testes do runPlan: repositório real com um check, e um agy falso que escreve arquivos.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";

/**
 * O check do repositório de teste, guiado por arquivos na pasta: FALHA.txt o faz falhar, F1.txt com F2.txt também (só juntos),
 * LENTA.txt o faz dormir 30 s e SUJA.txt o faz deixar lixo.tmp (arquivo novo, não ignorado) no worktree.
 */
export const CHECK_COMMAND = "node verificar.mjs";

export async function createRepositoryWithCheck() {
  const repo = await createRepositoryForTest();
  await writeFile(
    path.join(repo.raiz, "verificar.mjs"),
    [
      'import { existsSync, writeFileSync } from "node:fs";',
      'if (existsSync("LENTA.txt")) await new Promise((resolve) => setTimeout(resolve, 30000));',
      'if (existsSync("SUJA.txt")) writeFileSync("lixo.tmp", "x");',
      'process.exit(existsSync("FALHA.txt") || (existsSync("F1.txt") && existsSync("F2.txt")) ? 1 : 0);',
      "",
    ].join("\n"),
  );
  await runGit(["add", "."], { cwd: repo.raiz });
  await runGit(["commit", "-m", "check"], { cwd: repo.raiz });
  return { ...repo, executionsFolder: path.join(path.dirname(repo.raiz), "execucoes") };
}

/**
 * Um adaptador no lugar do agy. `roteiro` diz, por id da parte, o que ela faz: { arquivos, status, lanca, espera, semPedido, aoRodar }. Com sinal, a espera acaba quando ele aborta (lança).
 * Quem não está no roteiro devolve PRONTO sem escrever. Mede quantas partes rodam ao mesmo tempo.
 * @param {Record<string, { arquivos?: Record<string, string>, status?: string, lanca?: string, espera?: number }>} roteiro
 */
export function createFakeAdapter(roteiro = {}) {
  const estado = { chamadas: [], correcoes: [], simultaneas: 0, maximoSimultaneo: 0 };
  const adaptador = async (parte, { pasta, sinal }) => {
    // com `correcao` (os achados da revisão) o passo é o `correcao` do roteiro da parte
    const passo = (parte.correcao ? roteiro[parte.id]?.correcao : roteiro[parte.id]) ?? {};
    estado.chamadas.push(parte.id);
    if (parte.correcao) estado.correcoes.push(parte.correcao);
    estado.simultaneas++;
    estado.maximoSimultaneo = Math.max(estado.maximoSimultaneo, estado.simultaneas);
    try {
      await esperar(passo.espera ?? 0, sinal);
      await passo.aoRodar?.(pasta);
      if (passo.lanca) throw new Error(passo.lanca);
      for (const [arquivo, conteudo] of Object.entries(passo.arquivos ?? {})) {
        await mkdir(path.dirname(path.join(pasta, arquivo)), { recursive: true });
        await writeFile(path.join(pasta, arquivo), conteudo);
      }
      return { status: passo.status ?? "PRONTO", resumo: `feito ${parte.id}`, pendente: "", unrequestedFiles: passo.semPedido ?? [] };
    } finally {
      estado.simultaneas--;
    }
  };
  return { adaptador, estado };
}

/**
 * Um reviewer no lugar do agy do Claude. `respostas` é a sequência de respostas, uma por chamada: objeto, Error (lança)
 * ou função (pedido, opcoes) => resposta. Depois da última, repete a última. Guarda os pedidos recebidos.
 */
export function createFakeReviewer(respostas = []) {
  const chamadas = [];
  const reviewer = async (pedido, opcoes) => {
    chamadas.push({ pedido, opcoes });
    const resposta = respostas[Math.min(chamadas.length - 1, respostas.length - 1)] ?? veredito("NAO_PROVADO");
    if (resposta instanceof Error) throw resposta;
    return typeof resposta === "function" ? resposta(pedido, opcoes) : resposta;
  };
  return { reviewer, chamadas };
}

export const veredito = (nome, achados = [], naoConferido = "") => ({ veredito: nome, achados, naoConferido });

/** Parte do gemini que escreve (papel "mecanico"), com a pasta dela. */
export function writerPart(id, mudancas = {}) {
  return { id, papel: "mecanico", tarefa: `Faça ${id}.`, pronto: "Feito.", arquivos: [`${id}/`], ...mudancas };
}

export function readerPart(id, mudancas = {}) {
  return { id, papel: "explorar", tarefa: `Onde fica ${id}?`, pronto: "A lista.", ...mudancas };
}

export const testPlan = (partes) => ({ formato: 1, objetivo: "Teste.", check: CHECK_COMMAND, partes });

function esperar(ms, sinal) {
  return new Promise((resolve, rejeitar) => {
    const aoAbortar = () => { clearTimeout(temporizador); rejeitar(new Error("abortado")); };
    const temporizador = setTimeout(() => { sinal?.removeEventListener("abort", aoAbortar); resolve(); }, ms);
    if (sinal?.aborted) aoAbortar();
    else sinal?.addEventListener("abort", aoAbortar, { once: true });
  });
}
