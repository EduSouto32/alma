// Uma rodada de testes num container sem segredo: copia o que a NVIDIA pode ler para um volume, prepara as dependências
// com rede, testa sem rede, apaga a cópia e o volume e grava o registro.
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { alvoDoTeste } from "./alvoDoTeste.mjs";
import { argumentosDoDocker } from "./comandoDoDocker.mjs";
import { arquivosDoProjeto, copiarArquivos, impressaoDosArquivos, regrasDoProjeto } from "./copiaSemSegredo.mjs";
import { executarDocker } from "./executarDocker.mjs";
import { receitaDeTeste } from "./receitaDeTeste.mjs";
import { gravarRegistro } from "./registroDeTestes.mjs";
import { apagarVolume, criarVolumeComACopia } from "./volumeDoCodigo.mjs";

const MINUTO = 60 * 1000;

/**
 * @param {{ projeto: string, alvo?: string, filtro?: string[], configuracaoGlobal: string,
 *   pastaDosRegistros?: string, executar?: typeof executarDocker }} pedido
 * @returns {Promise<{ codigo: number, saida: string, registro: string, dados: object }>}
 */
export async function testarNoContainer({ projeto, alvo, filtro = [], configuracaoGlobal, pastaDosRegistros, executar = executarDocker }) {
  const pasta = alvoDoTeste(alvo);
  const { visiveis, bloqueados } = arquivosDoProjeto(projeto, regrasDoProjeto(projeto, configuracaoGlobal));
  const receita = receitaDeTeste({ arquivos: nomesNaPasta(visiveis, pasta), ler: leitorDosVisiveis(projeto, visiveis, pasta), filtro });

  const inicio = Date.now();
  const id = `alma-testes-${randomBytes(4).toString("hex")}`;
  const volume = `${id}-codigo`;
  const fase = async (nome, comando, rede, limiteMs) => {
    const argumentos = argumentosDoDocker({ nome: `${id}-${nome}`, imagem: receita.imagem, volume, pastaDeTrabalho: pasta, comando, rede, ambiente: receita.ambiente, caches: receita.caches });
    const { codigo, saida } = await executar(argumentos, { nome: `${id}-${nome}`, limiteMs });
    return { codigo, saida: `== ${nome} (${rede ? "com" : "sem"} rede): ${comando.join(" ")}\n${saida}` };
  };

  const copia = mkdtempSync(join(tmpdir(), "alma-testes-"));
  let codigo;
  let saida;
  let impressao;
  try {
    copiarArquivos(projeto, visiveis, copia);
    impressao = impressaoDosArquivos(projeto, visiveis);
    await criarVolumeComACopia({ volume, imagem: receita.imagem, copia, executar });
    ({ codigo, saida } = await fase("preparo", receita.preparo, true, 15 * MINUTO));
    if (codigo === 0) {
      const teste = await fase("teste", receita.teste, false, 20 * MINUTO);
      codigo = teste.codigo;
      saida += `\n${teste.saida}`;
    } else {
      saida += "\n== o preparo falhou; os testes não rodaram";
    }
  } finally {
    rmSync(copia, { recursive: true, force: true, maxRetries: 3 });
    await apagarVolume({ volume, executar });
  }

  const dados = {
    projeto,
    alvo: pasta,
    filtro,
    pilha: receita.pilha,
    imagem: receita.imagem,
    impressao,
    codigo,
    bloqueados: bloqueados.length,
    quando: new Date().toISOString(),
    duracaoMs: Date.now() - inicio,
  };
  return { codigo, saida, registro: gravarRegistro(dados, saida, pastaDosRegistros), dados };
}

/** Os nomes de arquivo que estão direto na pasta-alvo. */
function nomesNaPasta(visiveis, pasta) {
  const prefixo = pasta === "." ? "" : `${pasta}/`;
  return visiveis.filter((r) => r.startsWith(prefixo) && !r.slice(prefixo.length).includes("/")).map((r) => r.slice(prefixo.length));
}

/** A receita só lê arquivos visíveis: primeiro na pasta-alvo, depois na raiz (o global.json mora lá às vezes). */
function leitorDosVisiveis(projeto, visiveis, pasta) {
  const visivel = new Set(visiveis);
  return (nome) => {
    for (const relativo of [posix.join(pasta, nome), nome]) {
      if (visivel.has(relativo)) return readFileSync(join(projeto, relativo), "utf8");
    }
    return null;
  };
}
