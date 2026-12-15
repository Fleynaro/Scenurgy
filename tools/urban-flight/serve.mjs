// Test-only, loopback, read-only. No unrelated files from a checkout
// or from a reused directory can be served to the controlled browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import http from "node:http";
const files = new Map(
  [
    ["generation.html", "text/html"],
    ["app.js", "application/javascript"],
    ["generation.worker.js", "application/javascript"],
    ["app.css", "text/css"],
  ].map(([name, type]) => ["/" + name, { type, bytes: readFileSync(join(process.argv[2], name)) }]),
);
const srv = http.createServer((req, res) => {
  const file = files.get(req.url.split("?")[0]);
  if (!file) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader("Content-Type", file.type);
  res.end(file.bytes);
});
srv.listen(5464, "127.0.0.1");
