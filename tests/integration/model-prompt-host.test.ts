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
import {
  browserModelPromptTransport,
  modelPromptPath,
  worldPromptPath,
} from "../../apps/world-host/model-prompt/browser";
import { chatModelPromptTransport } from "../../apps/world-host/model-prompt/host";
import { localModelPromptEndpoint } from "../../apps/world-host/model-prompt/local-endpoint";
import type { ModelPromptTransport } from "../../apps/world-host/model-prompt/wire";
import { configuredModelPromptEndpoint } from "../../apps/world-host/model-prompt/local-endpoint";
import { modelInstructions } from "../../apps/world-host/model-prompt/model";

/** @param server - Bound ephemeral listener. @returns Its exact loopback origin for a caller. */
function address(server: Pick<Server, "address"> | null): string {
  const addr = server?.address();
  if (!addr || typeof addr === "string") throw Error("No local test listener");
  return "http://127.0.0.1:" + String(addr.port);
}

it("uses the repository .env in dev and built preview while keeping keys out of client bytes and HTTP files", async () => {
  const root = await mkdtemp(join(tmpdir(), "scenurgy-model-prompt-"));
  const repository = fileURLToPath(new URL("../../", import.meta.url));
  const key = "fixture-auth-$-#-literal";
  const model = {
    kind: "model",
    prompt: "Make it taller",
    builder: "fixture/seat",
    description: "Wood seat",
    parameters: { height: { value: 0.4, range: [0.1, 1, 0.1] } },
  };
  const reply = '{"kind":"patch","values":{"height":0.5}}';
  const world = { prompt: "Небольшой город у озера", seed: 82 };
  const worldMap = { version: 1, mode: "exterior", seed: 82, features: [] };
  const worldReply = JSON.stringify({ kind: "map", map: worldMap });
  const requests: { url: string | undefined; header: string | undefined; body: string }[] = [];
  const provider = createServer((req, res) => {
    let body = "";
    req.setEncoding("utf8").on("data", (part: string) => {
      body += part;
    });
    req.on("end", () => {
      requests.push({ url: req.url, header: req.headers.authorization, body });
      const output = body.includes("Broken provider JSON")
        ? '{"kind":"map","map":{"version":2}}'
        : body.includes("VectorMap v1")
          ? worldReply
          : reply;
      res.writeHead(200, { "content-type": "application/json" }).end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: output } }],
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
    await symlink(join(repository, "tools"), join(root, "tools"), "junction");
    await copyFile(join(repository, "vite.config.ts"), join(root, "vite.config.ts"));
    await writeFile(join(root, "package.json"), '{"type":"module"}');
    // Include import.meta.env wholesale, so a regression in Vite's exposure policy is observable.
    await writeFile(
      join(client, "entry.js"),
      "document.body.textContent = JSON.stringify(import.meta.env)",
    );
    for (const name of ["index", "models", "studio", "generation", "probe"])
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
      const url = origin + "/api/models/prompt";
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
      expect((await post({ kind: "scene", prompt: "add a room" })).status).toBe(422);
      const result = await post(model);
      expect(result.status).toBe(200);
      expect(await result.text()).toBe(reply);
      const worldURL = origin + worldPromptPath;
      const worldHead = await fetch(worldURL, { method: "HEAD" });
      expect(worldHead.status).toBe(204);
      expect(worldHead.headers.get("x-scenurgy-translation-timeout-ms")).toBe("27001");
      const draft = await fetch(worldURL, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify(world),
      });
      expect(draft.status).toBe(200);
      expect(await draft.json()).toEqual({ kind: "map", map: worldMap });
      const refused = await fetch(worldURL, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ prompt: "Broken provider JSON", seed: 82 }),
      });
      expect(refused.status).toBe(422);
      expect(await refused.text()).toBe("");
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
              join(root, "apps/world-host/model-prompt/operator-config.ts") +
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
    expect(requests).toHaveLength(6);
    const modelRequests = requests.filter(({ body }) => !body.includes("VectorMap v1"));
    const worldRequests = requests.filter(({ body }) => body.includes("VectorMap v1"));
    expect(modelRequests).toHaveLength(2);
    expect(worldRequests).toHaveLength(4);
    let validWorldRequests = 0;
    for (const request of worldRequests) {
      if (request.body.includes("Broken provider JSON")) continue;
      validWorldRequests++;
      expect(request.body).toContain("Installed exterior object classes:");
      expect(request.url).toBe("/profile/v1/chat/completions");
      expect(request.header).toBe("Bearer " + key);
      expect(request.body).not.toContain(key);
      expect(JSON.parse(request.body)).toMatchObject({
        model: "local-model",
        messages: [
          {
            role: "system",
          },
          { role: "user", content: JSON.stringify(world) },
        ],
      });
    }
    expect(validWorldRequests).toBe(2);
    for (const request of modelRequests) {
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
      expect((await fetch(origin + "/api/models/prompt", { method: "HEAD" })).status).toBe(404);
      expect((await fetch(origin + worldPromptPath, { method: "HEAD" })).status).toBe(404);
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
    configuredModelPromptEndpoint(warn, root);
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
}, 45_000);

/** @param transport - Inert provider fixture. @param verify - Assertions against the real HTTP listener. */
async function withPromptRelay(
  transport: ModelPromptTransport,
  verify: (origin: string) => Promise<void>,
) {
  const handle = localModelPromptEndpoint(transport);
  const server = createServer((request, response) => {
    void handle(request, response, () => response.writeHead(404).end());
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    await verify(address(server));
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) =>
      server.close(() => {
        resolve();
      }),
    );
  }
}

const sample = JSON.stringify({
  kind: "model",
  builder: "furniture/bench",
  description: "An outdoor bench",
  prompt: "Make the seat higher",
  parameters: { height: { value: 0.4, range: [0.1, 1, 0.1] } },
});

it("accepts only a bounded same-origin model request and never forwards a capability probe", async () => {
  const reply = '{"kind":"patch","values":{"height":0.5}}';
  const translate = vi.fn(() => Promise.resolve(reply));
  await withPromptRelay({ translate }, async (origin) => {
    const url = origin + modelPromptPath;
    const adapter = await browserModelPromptTransport(AbortSignal.timeout(1000), (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set("origin", origin);
      return fetch(typeof input === "string" ? new URL(input, origin) : input, {
        ...init,
        headers,
      });
    });
    expect(adapter?.timeoutMs).toBe(15_000);
    expect(translate).not.toHaveBeenCalled();
    expect((await fetch(url)).status).toBe(405);
    const post = (body: BodyInit, caller: string) =>
      fetch(url, {
        method: "POST",
        headers: { origin: caller, "content-type": "application/json" },
        body,
      });
    expect((await post(sample, "http://other.invalid")).status).toBe(403);
    expect((await post("x".repeat(65_537), origin)).status).toBe(413);
    expect((await post('{"kind":"model","kind":"scene"}', origin)).status).toBe(422);
    expect((await post(new Uint8Array([0xc0, 0xaf]), origin)).status).toBe(422);
    expect(translate).not.toHaveBeenCalled();
    expect(await adapter?.translate(sample, AbortSignal.timeout(1000))).toBe(reply);
    expect(translate).toHaveBeenCalledExactlyOnceWith(sample, expect.any(AbortSignal));
  });
});

it("cancels an upstream request when its caller disconnects and frees its single slot", async () => {
  let begin = () => {};
  let end = () => {};
  const running = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const ended = new Promise<void>((resolve) => {
    end = resolve;
  });
  let count = 0;
  await withPromptRelay(
    {
      translate(_, signal) {
        if (++count !== 1) return Promise.resolve("{}");
        begin();
        return new Promise<string>((_, reject) => {
          signal.addEventListener(
            "abort",
            () => {
              end();
              reject(Error("Fixture aborted"));
            },
            { once: true },
          );
        });
      },
    },
    async (origin) => {
      const request = (signal?: AbortSignal) =>
        fetch(origin + modelPromptPath, {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body: sample,
          ...(signal && { signal }),
        });
      const controller = new AbortController();
      const first = request(controller.signal).catch(() => undefined);
      await running;
      expect((await request()).status).toBe(429);
      controller.abort();
      await Promise.all([first, ended]);
      expect((await request()).status).toBe(200);
      expect(count).toBe(2);
    },
  );
});

it("rejects non-model input and refuses provider tool calls without exposing the token", async () => {
  const send = vi.fn(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: { role: "assistant", content: "{}", tool_calls: [{ id: "ignored" }] },
            },
          ],
        }),
        { headers: { "content-type": "application/json" } },
      ),
    ),
  );
  const relay = chatModelPromptTransport(
    {
      endpoint: "https://provider.invalid/v1/chat/completions",
      model: "fixture",
      bearer: "fixture-key",
    },
    send,
  );
  const signal = AbortSignal.timeout(1000);
  await expect(
    relay.translate('{"kind":"scene","prompt":"add a room"}', signal),
  ).rejects.toMatchObject({
    code: "InvalidRequirement",
  });
  expect(send).not.toHaveBeenCalled();
  await expect(relay.translate(sample, signal)).rejects.toMatchObject({
    code: "InvalidRequirement",
    path: "/choices/0/message",
  });
  expect(send).toHaveBeenCalledOnce();
});
