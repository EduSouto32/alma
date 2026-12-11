// Servidor local da janela da árvore de agentes: só 127.0.0.1, porta do sistema, token em toda rota.
// O token é o primeiro segmento do caminho (/<token>/arquivo): assim os endereços relativos da página o levam junto.
import { createServer } from "node:http";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const CABECALHOS_FIXOS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

let instancia = null;

function hashDe(texto) {
  return createHash("sha256").update(texto).digest();
}

function tokenConfere(recebido, esperado) {
  return timingSafeEqual(hashDe(recebido ?? ""), hashDe(esperado));
}

function listarArquivosEstaticos(pastaDaJanela) {
  try {
    return new Set(
      readdirSync(pastaDaJanela, { withFileTypes: true })
        .filter((e) => e.isFile() && TIPOS[extname(e.name)])
        .map((e) => e.name),
    );
  } catch (erro) {
    if (erro.code === "ENOENT") return new Set();
    throw erro;
  }
}

function responder(res, status, tipo, corpo) {
  res.writeHead(status, { ...CABECALHOS_FIXOS, "Content-Type": tipo });
  res.end(corpo);
}

function criarManipulador({ pastaDaJanela, obterDados, token, obterPorta }) {
  const permitidos = listarArquivosEstaticos(pastaDaJanela);

  return async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const [, tokenRecebido = "", ...resto] = url.pathname.split("/");
      if (req.headers.host !== `127.0.0.1:${obterPorta()}` || !tokenConfere(tokenRecebido, token)) {
        return responder(res, 403, "text/plain; charset=utf-8", "Acesso negado");
      }
      if (req.method !== "GET") {
        return responder(res, 405, "text/plain; charset=utf-8", "Método não permitido");
      }

      const caminho = resto.join("/");
      if (caminho === "dados") {
        return responder(res, 200, "application/json; charset=utf-8", JSON.stringify(await obterDados()));
      }

      const arquivo = caminho === "" ? "index.html" : caminho;
      if (!permitidos.has(arquivo)) {
        return responder(res, 404, "text/plain; charset=utf-8", "Não encontrado");
      }
      const conteudo = await readFile(join(pastaDaJanela, arquivo));
      return responder(res, 200, TIPOS[extname(arquivo)], conteudo);
    } catch (erro) {
      console.error("[arvore-de-agentes] erro no servidor da janela:", erro);
      responder(res, 500, "text/plain; charset=utf-8", "Erro interno");
    }
  };
}

function escutar(opcoes) {
  const token = randomBytes(32).toString("hex");
  let porta = 0;
  const servidor = createServer(criarManipulador({ ...opcoes, token, obterPorta: () => porta }));

  return new Promise((resolver, rejeitar) => {
    servidor.once("error", rejeitar);
    servidor.listen(0, "127.0.0.1", () => {
      porta = servidor.address().port;
      resolver({
        url: `http://127.0.0.1:${porta}/${token}/`,
        fechar: () =>
          new Promise((ok) => {
            instancia = null;
            servidor.close(() => ok());
            servidor.closeAllConnections();
          }),
      });
    });
  });
}

export function iniciarServidorDaJanela(opcoes) {
  if (!instancia) {
    instancia = escutar(opcoes).catch((erro) => {
      instancia = null;
      throw erro;
    });
  }
  return instancia;
}
