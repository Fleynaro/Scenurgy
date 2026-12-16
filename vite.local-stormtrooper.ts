import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const bind = "127.0.0.1";
const route = "/__scenurgy/local/stormtrooper-survey";
const maxSurveyBytes = 2 * 1024 * 1024;

/** A developer opt-in bridge. The source root is deliberately not in Vite's
 * file-serving allow list, and preview/build never install this route. */
export function localStormtrooperPreview(repositoryRoot: string): Plugin {
  const localRoot = join(repositoryRoot, ".scenurgy-local");
  const assetDir = join(localRoot, "stormtrooper");
  const survey = join(assetDir, "source.local.json");
  let enabled = false;

  /** Only this fixed file beneath ordinary, non-redirected directories. */
  function hasSurvey(): boolean {
    try {
      const first = lstatSync(localRoot);
      const second = lstatSync(assetDir);
      const file = lstatSync(survey);
      return !first.isSymbolicLink() && first.isDirectory() &&
        !second.isSymbolicLink() && second.isDirectory() &&
        !file.isSymbolicLink() && file.isFile() && file.size > 0 && file.size <= maxSurveyBytes;
    } catch {
      return false;
    }
  }

  return {
    name: "scenurgy-local-stormtrooper-preview",
    apply: (_options, env) => env.command === "serve" && !env.isPreview,
    config(options) {
      enabled = options.server?.host === bind && !options.server?.https &&
        process.env.VITE_SCENURGY_ENABLE_LOCAL_STORMTROOPER === "1" && hasSurvey();
      return { define: { __SCENURGY_HAS_LOCAL_STORMTROOPER__: JSON.stringify(enabled) } };
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if ((request.url ?? "").split("?", 1)[0] !== route) return next();
        function unavailable() {
          response.writeHead(404, { "cache-control": "no-store" }).end();
        }

        // Check the actual listening socket as well as operator config. Never
        // trust a forwarded address, arbitrary Host, or a cross-origin caller.
        const address = server.httpServer?.address();
        if (!enabled || !address || typeof address === "string" ||
            server.config.server.host !== bind || address.address !== bind ||
            request.socket.localAddress !== bind || request.socket.remoteAddress !== bind ||
            request.url !== route || request.method !== "GET") return unavailable();
        const host = bind + ":" + address.port;
        const fetchSite = request.headers["sec-fetch-site"];
        if (request.headers.host !== host ||
            (request.headers.origin && request.headers.origin !== "http://" + host) ||
            (fetchSite && fetchSite !== "same-origin") ||
            request.headers.forwarded || request.headers["x-forwarded-host"] ||
            request.headers["x-forwarded-for"] || !hasSurvey()) return unavailable();

        try {
          const data = readFileSync(survey);
          if (!data.length || data.length > maxSurveyBytes) return unavailable();
          response.writeHead(200, {
            "content-type": "application/json; charset=utf-8",
            "content-length": data.length,
            "cache-control": "private, no-store",
            "cross-origin-resource-policy": "same-origin",
            "x-content-type-options": "nosniff",
          }).end(data);
        } catch {
          unavailable();
        }
      });
    },
  };
}
