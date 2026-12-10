import assert from "node:assert/strict";
import { test } from "node:test";
import { falhaPassageira, respostaDoOpencode } from "./respostaDoOpencode.mjs";

const evento = (dados) => JSON.stringify({ sessionID: "ses_1", ...dados });
const texto = (mensagem, conteudo) => evento({ type: "text", part: { messageID: mensagem, text: conteudo } });

test("fica só o texto da última mensagem, com a sessão e a contagem de ferramentas", () => {
  const jsonl = [
    evento({ type: "step_start" }),
    texto("m1", "Vou ler o README."),
    evento({ type: "tool_use", part: { tool: "read" } }),
    evento({ type: "tool_use", part: { tool: "read" } }),
    texto("m2", "Fica em padroes/destinos.mjs."),
    texto("m2", "Linha 21."),
    evento({ type: "step_finish" }),
  ].join("\n");
  assert.deepEqual(respostaDoOpencode(jsonl), { sessao: "ses_1", texto: "Fica em padroes/destinos.mjs.\nLinha 21.", erros: [], ferramentas: 2 });
});

test("erros do servidor aparecem", () => {
  const jsonl = evento({ type: "error", error: { name: "UnknownError", data: { message: "Unexpected server error" } } });
  assert.deepEqual(respostaDoOpencode(jsonl).erros, ["Unexpected server error"]);
});

test("linhas que não são eventos ficam de fora", () => {
  const jsonl = ["Error: aviso solto", "{ quebrado", texto("m1", "ok"), ""].join("\n");
  assert.equal(respostaDoOpencode(jsonl).texto, "ok");
});

test("sem nada, resposta vazia e sem sessão", () => {
  assert.deepEqual(respostaDoOpencode(""), { sessao: null, texto: "", erros: [], ferramentas: 0 });
});

const resposta = (erros, ferramentas = 0) => ({ sessao: "s", texto: "", erros, ferramentas });

test("fila cheia da NVIDIA antes de qualquer ferramenta é passageira", () => {
  assert.equal(falhaPassageira(resposta(['Service Unavailable: router policy class "default" queue max_wait_ms limit reached'])), true);
  assert.equal(falhaPassageira(resposta(["429 Too Many Requests"])), true);
});

test("depois de usar ferramenta, não é passageira: o agente pode ter escrito arquivos", () => {
  assert.equal(falhaPassageira(resposta(["Service Unavailable"], 1)), false);
});

test("erro de outro tipo, ou nenhum erro, não é passageira", () => {
  assert.equal(falhaPassageira(resposta(["Agent not found"])), false);
  assert.equal(falhaPassageira(resposta([])), false);
});
