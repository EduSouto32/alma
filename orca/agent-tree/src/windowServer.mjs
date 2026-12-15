// Local server for the agent tree window: only 127.0.0.1, a system port, and a token on every route.
// The token is the first segment of the path (/<token>/file), so the page's relative addresses carry it along.
import { createServer } from "node:http";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

const FIXED_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

let instance = null;

function hashOf(text) {
  return createHash("sha256").update(text).digest();
}

function tokenMatches(received, expected) {
  return timingSafeEqual(hashOf(received ?? ""), hashOf(expected));
}

function listStaticFiles(windowFolder) {
  try {
    return new Set(
      readdirSync(windowFolder, { withFileTypes: true })
        .filter((e) => e.isFile() && TYPES[extname(e.name)])
        .map((e) => e.name),
    );
  } catch (error) {
    if (error.code === "ENOENT") return new Set();
    throw error;
  }
}

function respond(res, status, type, body) {
  res.writeHead(status, { ...FIXED_HEADERS, "Content-Type": type });
  res.end(body);
}

function createHandler({ pastaDaJanela, obterDados, token, obterPorta }) {
  const allowed = listStaticFiles(pastaDaJanela);

  return async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      const [, receivedToken = "", ...rest] = url.pathname.split("/");
      if (req.headers.host !== `127.0.0.1:${obterPorta()}` || !tokenMatches(receivedToken, token)) {
        return respond(res, 403, "text/plain; charset=utf-8", "Access denied");
      }
      if (req.method !== "GET") {
        return respond(res, 405, "text/plain; charset=utf-8", "Method not allowed");
      }

      const subpath = rest.join("/");
      if (subpath === "dados") {
        return respond(res, 200, "application/json; charset=utf-8", JSON.stringify(await obterDados()));
      }

      const file = subpath === "" ? "index.html" : subpath;
      if (!allowed.has(file)) {
        return respond(res, 404, "text/plain; charset=utf-8", "Not found");
      }
      const content = await readFile(join(pastaDaJanela, file));
      return respond(res, 200, TYPES[extname(file)], content);
    } catch (error) {
      console.error("[agent-tree] error in the window server:", error);
      respond(res, 500, "text/plain; charset=utf-8", "Internal error");
    }
  };
}

function listen(options) {
  const token = randomBytes(32).toString("hex");
  let port = 0;
  const server = createServer(createHandler({ ...options, token, obterPorta: () => port }));

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      port = server.address().port;
      resolve({
        url: `http://127.0.0.1:${port}/${token}/`,
        fechar: () =>
          new Promise((done) => {
            instance = null;
            server.close(() => done());
            server.closeAllConnections();
          }),
      });
    });
  });
}

export function startWindowServer(options) {
  if (!instance) {
    instance = listen(options).catch((error) => {
      instance = null;
      throw error;
    });
  }
  return instance;
}
