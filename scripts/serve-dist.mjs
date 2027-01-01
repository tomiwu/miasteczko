#!/usr/bin/env node
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";

const PORT = Number(process.env.PORT ?? "4173");
const DIST_DIR = resolve("dist");
const PREFIX = "/miasteczko";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};

const server = createServer((req, res) => {
  const urlPath = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`).pathname;
  if (!urlPath.startsWith(PREFIX)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const rel = urlPath.slice(PREFIX.length).replace(/^\/+/, "") || "index.html";
  const filePath = resolve(join(DIST_DIR, rel));
  if (
    !filePath.startsWith(DIST_DIR) ||
    !existsSync(filePath) ||
    statSync(filePath).isDirectory()
  ) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const mime = MIME[extname(filePath)] ?? "application/octet-stream";
  res.writeHead(200, { "Content-Type": mime });
  createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Serving ${DIST_DIR} at http://127.0.0.1:${PORT}${PREFIX}/`);
});
