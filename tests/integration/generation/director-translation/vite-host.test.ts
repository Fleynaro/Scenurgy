import { createServer } from "node:http";
import type { Server } from "node:http";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, createServer as createViteServer, preview, resolveConfig } from "vite";
import type { InlineConfig } from "vite";
import { expect, it, vi } from "vitest";
import { configuredLocalEndpoint } from "../../../../apps/world-host/director-translation/local-endpoint";
import { modelInstructions } from "../../../../apps/world-host/director-translation/model";

/** @param server - Bound ephemeral listener. @returns Its exact loopback origin for a caller. */
function address(server: Pick<Server, "address"> | null): string {
  const addr = server?.address();
  if (!addr || typeof addr === "string") throw Error("No local test listener");
  return "http://127.0.0.1:" + String(addr.port);
}

it("uses the repository .env in dev and built preview while keeping keys out of client bytes and HTTP files", async () => {
  const root = await mkdtemp(join(tmpdir(), "scenurgy-translator-"));
  const repository = fileURLToPath(new URL("../../../../", import.meta.url));
  const key = "fixture-auth-$-#-literal";
  const model = {
    kind: "model",
    prompt: "Make it taller",
    builder: "fixture/seat",
    description: "Wood seat",
    parameters: { height: { value: 0.4, range: [0.1, 1, 0.1] } },
  };
  const reply = '{"kind":"patch","values":{"height":0.5}}';
  const requests: { url: string | undefined; header: string | undefined; body: string }[] = [];
  const provider = createServer((req, res) => {
    let body = "";
    req.setEncoding("utf8").on("data", (part: string) => {
      body += part;
    });
    req.on("end", () => {
      requests.push({ url: req.url, header: req.headers.authorization, body });
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: reply } }],
        }),
      );
    });
  });
  try {
    // A developer may already have a paid provider exported. This fixture owns every input.
    for (const name of Object.keys(process.env))
      if (name.startsWith("SCENURGY_TRANSLATOR_")) vi.stubEnv(name, undefined);
    vi.stubEnv("SCENURGY_TRANSLATOR_TIMEOUT_MS", "27001");
    await new Promise<void>((resolve, reject) => {
      provider.once("error", reject);
      provider.listen(0, "127.0.0.1", resolve);
    });
    const client = join(root, "apps/client");
    await mkdir(client, { recursive: true });
    await symlink(join(repository, "apps/world-host"), join(root, "apps/world-host"), "junction");
    await symlink(join(repository, "node_modules"), join(root, "node_modules"), "junction");
    // Keep the isolated checkout faithful to both Vite entry points. The
    // production module boundary applies to preview builds in this fixture too.
    await mkdir(join(root, "tools/stage1"), { recursive: true });
    await Promise.all([
      copyFile(join(repository, "vite.config.ts"), join(root, "vite.config.ts")),
      copyFile(
        join(repository, "tools/stage1/production-boundary.ts"),
        join(root, "tools/stage1/production-boundary.ts"),
      ),
    ]);
    await writeFile(join(root, "package.json"), '{"type":"module"}');
    // Include import.meta.env wholesale, so a regression in Vite's exposure policy is observable.
    await writeFile(
      join(client, "entry.js"),
      "document.body.textContent = JSON.stringify(import.meta.env)",
    );
    for (const name of ["index", "models", "studio", "world", "probe"])
      await writeFile(
        join(client, name + ".html"),
        '<html><body><script type="module" src="/entry.js"></script></body></html>',
      );
    await writeFile(
      join(root, ".env"),
      [
        "SCENURGY_TRANSLATOR_BASE_URL=" + address(provider) + "/profile/v1/",
        "SCENURGY_TRANSLATOR_MODEL=file-model",
        "SCENURGY_TRANSLATOR_API_KEY='" + key + "'",
        "SCENURGY_TRANSLATOR_REASONING_EFFORT=medium",
        "SCENURGY_TRANSLATOR_MAX_TOKENS=777",
        "SCENURGY_TRANSLATOR_MAX_TOKENS_PARAM=max_completion_tokens",
        "SCENURGY_TRANSLATOR_JSON_MODE=true",
        "SCENURGY_TRANSLATOR_TEMPERATURE=0",
        "SCENURGY_TRANSLATOR_TOP_P=0.75",
        "VITE_PRIVATE_SENTINEL=" + key,
      ].join("\n"),
    );
    await writeFile(
      join(root, ".env.local"),
      "SCENURGY_TRANSLATOR_MODEL=local-model\nSCENURGY_TRANSLATOR_TIMEOUT_MS=20000\n",
    );
    const config: InlineConfig = {
      configFile: join(root, "vite.config.ts"),
      cacheDir: join(root, "cache"),
      logLevel: "silent",
      server: { host: "127.0.0.1", port: 0, watch: null, ws: false },
      preview: { host: "127.0.0.1", port: 0 },
      // This fixture has one dependency-free client module. Keep the real relay and file-serving configuration.
      plugins: [
        {
          name: "fixture-client",
          config(c) {
            c.optimizeDeps = { noDiscovery: true, include: [] };
          },
        },
      ],
    };
    const verify = async (origin: string) => {
      const url = origin + "/api/director/translate";
      const head = await fetch(url, { method: "HEAD" });
      expect(head.status).toBe(204);
      expect(head.headers.get("x-scenurgy-translation-timeout-ms")).toBe("27001");
      for (const path of ["/.env", "/@fs/" + join(root, ".env.local") + "?raw"]) {
        const privateFile = await fetch(origin + path);
        expect(privateFile.status).toBe(403);
        expect(await privateFile.text()).not.toContain(key);
      }
      const post = (input: unknown) =>
        fetch(url, {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify(input),
        });
      expect((await post({ ...model, endpoint: "other" })).status).toBe(422);
      const result = await post(model);
      expect(result.status).toBe(200);
      expect(await result.text()).toBe(reply);
    };
    const dev = await createViteServer(config);
    try {
      await dev.listen();
      const origin = address(dev.httpServer);
      await verify(origin);
      const source = await fetch(origin + "/entry.js");
      expect(source.status).toBe(200);
      expect(await source.text()).not.toMatch(
        /SCENURGY_TRANSLATOR_|fixture-auth-|PRIVATE_SENTINEL/u,
      );
      expect((await fetch(origin + "/@fs/" + join(root, "package.json"))).status).toBe(403);
      expect(
        (
          await fetch(
            origin +
              "/@fs/" +
              join(root, "apps/world-host/director-translation/operator-config.ts") +
              "?raw",
          )
        ).status,
      ).toBe(403);
    } finally {
      await dev.close();
    }
    const beforeBuild = await resolveConfig(config, "serve", "production", "production", true);
    expect(beforeBuild.plugins.some((plugin) => plugin.configurePreviewServer)).toBe(false);
    await build(config);
    const assets = join(root, "dist/client/assets");
    for (const name of await readdir(assets))
      expect(await readFile(join(assets, name), "utf8")).not.toMatch(
        /SCENURGY_TRANSLATOR_|fixture-auth-|PRIVATE_SENTINEL/u,
      );
    const built = await preview(config);
    try {
      await verify(address(built.httpServer));
    } finally {
      await built.close();
    }
    expect(requests).toHaveLength(2);
    for (const request of requests) {
      expect(request.url).toBe("/profile/v1/chat/completions");
      expect(request.header).toBe("Bearer " + key);
      expect(request.body).not.toContain(key);
      expect(JSON.parse(request.body)).toEqual({
        model: "local-model",
        stream: false,
        max_completion_tokens: 777,
        reasoning_effort: "medium",
        response_format: { type: "json_object" },
        temperature: 0,
        top_p: 0.75,
        messages: [
          { role: "system", content: modelInstructions },
          { role: "user", content: JSON.stringify(model) },
        ],
      });
    }
    // Copying the real template alone cannot enable the paid example provider. HEAD never calls upstream.
    await copyFile(join(repository, ".env.example"), join(root, ".env"));
    await rm(join(root, ".env.local"));
    const disabled = await preview(config);
    try {
      const origin = address(disabled.httpServer);
      expect((await fetch(origin + "/api/director/translate", { method: "HEAD" })).status).toBe(
        404,
      );
      expect((await fetch(origin + "/index.html")).status).toBe(200);
    } finally {
      await disabled.close();
    }
    const warn = vi.fn();
    await writeFile(
      join(root, ".env"),
      "SCENURGY_TRANSLATOR_MODEL=present\nSCENURGY_TRANSLATOR_BASE_URL=https://bad:" +
        key +
        "@private.invalid/v1\n",
    );
    configuredLocalEndpoint(warn, root);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls.flat().join("")).toContain("URL");
    expect(warn.mock.calls.flat().join("")).not.toContain(key);
  } finally {
    vi.unstubAllEnvs();
    provider.closeAllConnections();
    await new Promise<void>((resolve) =>
      provider.close(() => {
        resolve();
      }),
    );
    await rm(root, { recursive: true, force: true });
  }
}, 20_000);
