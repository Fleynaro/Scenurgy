// A real Node Worker uses the production message handler and module-local
// source memo. Vite supplies the same source package/edition resolution.
import { parentPort, workerData } from "node:worker_threads";
import { createServer } from "vite";

if (!parentPort) throw Error("No dedicated worker link");
const port = parentPort;
globalThis.self = {
  addEventListener(type, receive) {
    if (type !== "message") throw Error("Unexpected Worker event");
    port.on("message", (data) => receive({ data }));
  },
  postMessage(message, transfer) {
    port.postMessage(message, transfer);
  },
};

const vite = await createServer({
  configFile: false,
  root: workerData.root,
  appType: "custom",
  logLevel: "silent",
  server: { middlewareMode: true, watch: null, ws: false },
  ssr: { noExternal: [/^@scenurgy\//u] },
});
await vite.ssrLoadModule("/apps/client/compute/compute.worker.ts");
