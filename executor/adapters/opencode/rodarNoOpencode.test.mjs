import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  ErroDePrazoDoAdaptador,
  ErroDeRegistroDentroDaPastaDoAdaptador,
  ErroDeRespostaDoAdaptador,
  ErroDeSaidaDoAdaptador,
  ErroDoAdaptador,
} from "../shared/errosDoAdaptador.mjs";
import { ESQUEMA_DA_RESPOSTA } from "../shared/esquemaDaResposta.mjs";
import { AVISO_FIXO } from "./avisoFixo.mjs";
import { CONFIGURACAO_PRIVADA, MODELO_PRIVADO } from "./configuracaoPrivada.mjs";
import { ErroDeLimiteGratisDoOpencode, ErroDeOpencodeNaoEncontrado, ErroDePapelDeEscritaDoOpencode } from "./errosDoOpencode.mjs";
import { rodarNoOpencode } from "./rodarNoOpencode.mjs";

const leitura = { papel: "explorar", tarefa: "Onde fica X?", pronto: "A lista com caminho e linha.", partida: ["src/"] };
const resposta = { status: "PRONTO", resumo: "em src/x.mjs:4", pendente: "" };
const saidaComTexto = (texto, mudancas = {}) => ({
  codigo: 0,
  prazoEsgotado: false,
  stdout: [
    JSON.stringify({ type: "step_start", part: {} }),
    JSON.stringify({ type: "text", part: { text: "lendo arquivos..." } }),
    JSON.stringify({ type: "text", part: { text: texto } }),
    JSON.stringify({ type: "step_finish", part: { reason: "stop" } }),
  ].join("\n"),
  ...mudancas,
});
const sucesso = saidaComTexto(JSON.stringify(resposta));

// pasta da parte e pasta dos registros são irmãs: o registro fica fora da pasta da parte
async function comRegistro(corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "alma-opencode-"));
  try {
    await corpo(path.join(raiz, "parte"), path.join(raiz, "registro.log"));
  } finally {
    await rm(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function executorFalso(saida) {
  const chamadas = [];
  const executar = async (pedido) => {
    chamadas.push(pedido);
    return typeof saida === "function" ? saida(pedido) : saida;
  };
  return { executar, chamadas };
}

test("roda com argumentos e ambiente exatos do modo privado, entrada fechada e apaga a pasta temporária no fim", () =>
  comRegistro(async (pasta, registro) => {
    let pastaDeConfigDurante = null;
    let arquivosNaConfigDurante = null;
    const { executar, chamadas } = executorFalso(async (pedido) => {
      pastaDeConfigDurante = pedido.ambiente.XDG_CONFIG_HOME;
      arquivosNaConfigDurante = await readdir(pastaDeConfigDurante);
      await writeFile(path.join(pastaDeConfigDurante, "criado.json"), "{}");
      return sucesso;
    });
    const ambienteBase = {
      PATH: "/usr/bin",
      XDG_CONFIG_HOME: "/home/dev/.config",
      OPENCODE_CONFIG: "/etc/opencode.json",
      OPENCODE_API_KEY: "segredo",
      OPENCODE_CONFIG_CONTENT: '{"permission":{"bash":"allow"}}',
      opencode_custom: "nao-pode-herdar",
    };

    const resultado = await rodarNoOpencode(leitura, {
      pasta,
      registro,
      prazoEmMs: 1234,
      localizar: () => "/bin/opencode",
      ambienteBase,
      executarProcesso: executar,
      lerStatus: async () => "",
    });

    assert.deepEqual(resultado, { modo: "leitura", ...resposta, registro, arquivosSemPedido: [] });
    const [pedido] = chamadas;
    assert.equal(pedido.comando, "/bin/opencode");
    assert.equal(pedido.cwd, pasta);
    assert.equal(pedido.prazoEmMs, 1234);
    assert.equal(pedido.registro, registro);
    assert.equal(pedido.entrada, undefined);

    assert.deepEqual(pedido.argumentos.slice(0, -1), ["run", "--pure", "--format", "json", "--print-logs", "--log-level", "ERROR", "-m", MODELO_PRIVADO]);
    const prompt = pedido.argumentos.at(-1);
    assert.ok(prompt.startsWith(AVISO_FIXO));
    assert.ok(prompt.includes(JSON.stringify(ESQUEMA_DA_RESPOSTA)));

    assert.deepEqual(arquivosNaConfigDurante, []);
    const relativo = path.relative(path.resolve(pasta), path.resolve(pastaDeConfigDurante));
    assert.ok(relativo === ".." || relativo.startsWith(`..${path.sep}`) || path.isAbsolute(relativo), "XDG_CONFIG_HOME precisa ficar fora da pasta da parte");

    const configuracao = JSON.parse(pedido.ambiente.OPENCODE_CONFIG_CONTENT);
    assert.deepEqual(configuracao, CONFIGURACAO_PRIVADA);
    assert.equal(configuracao.permission.edit, "deny");
    assert.equal(configuracao.permission.bash, "deny");
    assert.equal(configuracao.permission.grep, "deny");
    assert.equal(configuracao.permission.webfetch, "deny");
    assert.equal(pedido.ambiente.PATH, "/usr/bin");
    const chavesOpencode = Object.keys(pedido.ambiente).filter((chave) => /^opencode_/i.test(chave));
    assert.deepEqual(chavesOpencode.sort(), ["OPENCODE_CONFIG_CONTENT", "OPENCODE_DISABLE_CLAUDE_CODE", "OPENCODE_DISABLE_EXTERNAL_SKILLS", "OPENCODE_DISABLE_PROJECT_CONFIG"]);
    assert.equal(pedido.ambiente.PWD, pasta);

    await assert.rejects(stat(pastaDeConfigDurante), { code: "ENOENT" });
  }));

test("aceita resposta válida dentro de cerca de código", () =>
  comRegistro(async (pasta, registro) => {
    const cercada = saidaComTexto(`\`\`\`json\n${JSON.stringify(resposta)}\n\`\`\``);
    const resultado = await rodarNoOpencode(leitura, {
      pasta, registro, comando: "/bin/opencode",
      executarProcesso: executorFalso(cercada).executar, lerStatus: async () => "",
    });
    assert.deepEqual(resultado, { modo: "leitura", ...resposta, registro, arquivosSemPedido: [] });
  }));

test("devolve os arquivos que mudaram sem pedido", () =>
  comRegistro(async (pasta, registro) => {
    const estados = ["?? velho.txt\0", "?? velho.txt\0 M src/a.js\0"];
    const resultado = await rodarNoOpencode(leitura, {
      pasta, registro, comando: "/bin/opencode",
      executarProcesso: executorFalso(sucesso).executar, lerStatus: async () => estados.shift(),
    });
    assert.deepEqual(resultado.arquivosSemPedido, ["src/a.js"]);
  }));

test("prazo esgotado sobe como ErroDePrazoDoAdaptador, anexa o que mudou e apaga a pasta temporária", () =>
  comRegistro(async (pasta, registro) => {
    let pastaDeConfig = null;
    const estados = ["", " M x.js\0"];
    const { executar } = executorFalso(async (pedido) => {
      pastaDeConfig = pedido.ambiente.XDG_CONFIG_HOME;
      return { codigo: null, stdout: "", prazoEsgotado: true };
    });
    await assert.rejects(
      rodarNoOpencode(leitura, { pasta, registro, prazoEmMs: 50, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => estados.shift() }),
      (erro) => erro instanceof ErroDePrazoDoAdaptador && erro.cli === "opencode" && erro.prazoEmMs === 50 && erro.registro === registro && erro.arquivosSemPedido.join() === "x.js",
    );
    await assert.rejects(stat(pastaDeConfig), { code: "ENOENT" });
  }));

test("código diferente de zero, resposta inválida e saída sem texto sobem tipadas e apagam a pasta temporária", () =>
  comRegistro(async (pasta, registro) => {
    const casos = [
      [{ codigo: 1, stdout: "", prazoEsgotado: false }, ErroDeSaidaDoAdaptador],
      [saidaComTexto("não é json"), ErroDeRespostaDoAdaptador],
      [saidaComTexto(JSON.stringify({ status: "OK", resumo: "r", pendente: "" })), ErroDeRespostaDoAdaptador],
      [{ codigo: 0, stdout: JSON.stringify({ type: "step_finish" }), prazoEsgotado: false }, ErroDeRespostaDoAdaptador],
    ];
    for (const [saida, TipoDoErro] of casos) {
      let pastaDeConfig = null;
      const { executar } = executorFalso(async (pedido) => {
        pastaDeConfig = pedido.ambiente.XDG_CONFIG_HOME;
        return saida;
      });
      await assert.rejects(
        rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => "" }),
        TipoDoErro,
      );
      await assert.rejects(stat(pastaDeConfig), { code: "ENOENT" });
    }
  }));

test("falha ao iniciar o processo também apaga a pasta temporária", () =>
  comRegistro(async (pasta, registro) => {
    let pastaDeConfig = null;
    const { executar } = executorFalso(async (pedido) => {
      pastaDeConfig = pedido.ambiente.XDG_CONFIG_HOME;
      throw new Error("spawn falhou");
    });
    await assert.rejects(
      rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => "" }),
      /spawn falhou/,
    );
    await assert.rejects(stat(pastaDeConfig), { code: "ENOENT" });
  }));

test("papel que escreve é recusado com ErroDePapelDeEscritaDoOpencode antes de rodar qualquer coisa", () =>
  comRegistro(async (pasta, registro) => {
    for (const papel of ["front", "mecanico", "regra", "testes-de-dados"]) {
      const { executar, chamadas } = executorFalso(sucesso);
      await assert.rejects(
        rodarNoOpencode({ ...leitura, papel }, {
          pasta, registro, comando: "/bin/opencode",
          executarProcesso: executar,
          lerStatus: async () => assert.fail("não deveria ler status"),
        }),
        (erro) => erro instanceof ErroDePapelDeEscritaDoOpencode && erro instanceof ErroDoAdaptador && erro.papel === papel,
      );
      assert.equal(chamadas.length, 0);
    }
  }));

test("papel desconhecido é erro antes de rodar qualquer coisa", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    await assert.rejects(
      rodarNoOpencode({ ...leitura, papel: "x" }, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar }),
      /papel desconhecido/,
    );
    assert.equal(chamadas.length, 0);
  }));

test("registro dentro da pasta da parte é recusado antes de rodar", () =>
  comRegistro(async (pasta) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const registro = path.join(pasta, "registro.log");
    await assert.rejects(
      rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => "" }),
      ErroDeRegistroDentroDaPastaDoAdaptador,
    );
    assert.equal(chamadas.length, 0);
  }));

test("sem comando dado e sem opencode no PATH, sobe ErroDeOpencodeNaoEncontrado antes de rodar", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    await assert.rejects(
      rodarNoOpencode(leitura, { pasta, registro, localizar: () => null, executarProcesso: executar, lerStatus: async () => "" }),
      ErroDeOpencodeNaoEncontrado,
    );
    assert.equal(chamadas.length, 0);
  }));

test("falha ao ler o status depois do erro não esconde o erro original: a mensagem é anexada", () =>
  comRegistro(async (pasta, registro) => {
    let leituras = 0;
    const lerStatus = async () => { if (++leituras === 2) throw new Error("git quebrou"); return ""; };
    await assert.rejects(
      rodarNoOpencode(leitura, {
        pasta, registro, comando: "/bin/opencode",
        executarProcesso: executorFalso({ codigo: 7, stdout: "", prazoEsgotado: false }).executar,
        lerStatus,
      }),
      (erro) => erro instanceof ErroDeSaidaDoAdaptador && erro.codigo === 7 && /código 7/.test(erro.message) && /git quebrou/.test(erro.message),
    );
  }));

test("repassa o sinal e usa o prazo padrão de 300_000 ms", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const controle = new AbortController();
    await rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", sinal: controle.signal, executarProcesso: executar, lerStatus: async () => "" });
    assert.equal(chamadas[0].sinal.aborted, false);
    controle.abort();
    assert.equal(chamadas[0].sinal.aborted, true);
    assert.equal(chamadas[0].prazoEmMs, 300_000);
  }));

test("cota grátis esgotada aborta na hora, mesmo com a mensagem partida em dois pedaços", () =>
  comRegistro(async (pasta, registro) => {
    const { executar } = executorFalso(async ({ aoLerStderr, sinal }) => {
      aoLerStderr('level=ERROR error="AI_APICallError: Free usage li');
      assert.equal(sinal.aborted, false);
      aoLerStderr("mit reached. Free models...");
      assert.equal(sinal.aborted, true);
      return { codigo: null, stdout: "", prazoEsgotado: false };
    });
    await assert.rejects(
      rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => "" }),
      (erro) => erro instanceof ErroDeLimiteGratisDoOpencode && erro.registro === registro,
    );
  }));

test("se a resposta já tinha saído quando a cota acabou, ela vale", () =>
  comRegistro(async (pasta, registro) => {
    const { executar } = executorFalso(async ({ aoLerStderr }) => {
      aoLerStderr("Free usage limit reached");
      return sucesso;
    });
    const resultado = await rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => "" });
    assert.equal(resultado.status, "PRONTO");
  }));

test("outro erro no stderr não aborta: a resposta vale", () =>
  comRegistro(async (pasta, registro) => {
    const { executar } = executorFalso(async ({ aoLerStderr }) => {
      aoLerStderr("level=ERROR Service Unavailable");
      return sucesso;
    });
    const resultado = await rodarNoOpencode(leitura, { pasta, registro, comando: "/bin/opencode", executarProcesso: executar, lerStatus: async () => "" });
    assert.equal(resultado.status, "PRONTO");
  }));
