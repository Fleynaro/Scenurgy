import { createServer } from "node:http";
import { describe, expect, it, vi } from "vitest";
import { localTranslationEndpoint } from "../../../../apps/world-host/director-translation/local-endpoint";
import type { TranslationTransport } from "@scenurgy/world-host/director-translation";

/** @param transport - Scripted backend. @param verify - Assertions through real local HTTP.
 * @param limit - Optional host-side millisecond deadline.
 * @returns Completion after the ephemeral listener and any remaining sockets are closed. */
async function withEndpoint(
  transport: TranslationTransport,
  verify: (url: string, origin: string) => Promise<void>,
  limit?: string,
) {
  const handle = localTranslationEndpoint(transport, limit);
  const server = createServer((req, res) => {
    void handle(req, res, () => {
      res.writeHead(404);
      res.end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("Missing local listener");
    const origin = "http://127.0.0.1:" + String(addr.port);
    await verify(origin + "/api/director/translate", origin);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) =>
      server.close(() => {
        resolve();
      }),
    );
  }
}
const input = JSON.stringify({
  prompt: "Example",
  setting: "test:context",
  lock: "local",
  draft: "{}",
  symbols: [],
  schema: {},
});

describe("local translation relay", () => {
  it("advertises without a body and forwards only bounded same-origin POSTs", async () => {
    const backend = { translate: vi.fn(() => Promise.resolve('{"kind":"unsupported"}')) };
    await withEndpoint(backend, async (url, origin) => {
      const head = await fetch(url, { method: "HEAD" });
      expect(head.status).toBe(204);
      expect(head.headers.get("x-scenurgy-translation-timeout-ms")).toBe("15000");
      expect(head.headers.get("x-scenurgy-translation")).toBe("1");
      expect((await fetch(url)).status).toBe(405);
      for (const headers of [
        { origin: "http://localhost:1234", "content-type": "application/json" },
        { origin, "content-type": "text/plain" },
        {
          origin: "http://other.invalid",
          "content-type": "application/json",
          host: "other.invalid",
        },
      ])
        expect((await fetch(url, { method: "POST", headers, body: input })).status).toBe(403);
      const post = (body: string) =>
        fetch(url, {
          method: "POST",
          headers: { origin, "content-type": "application/json" },
          body,
        });
      expect((await post("x".repeat(65537))).status).toBe(413);
      // A local page still cannot use this relay to select a provider, include authority,
      // or change the JSON shape. No failed request reaches the configured transport.
      expect((await post('{"endpoint":"https://other.invalid"}')).status).toBe(422);
      expect(backend.translate).not.toHaveBeenCalled();
      const ok = await post(input);
      expect(ok.status).toBe(200);
      expect(ok.headers.get("cache-control")).toBe("no-store");
      expect(await ok.text()).toBe('{"kind":"unsupported"}');
      expect(backend.translate).toHaveBeenCalledExactlyOnceWith(input, expect.any(AbortSignal));
    });
  });
  it("cancels upstream on disconnect and releases the sole translation slot", async () => {
    let started: (() => void) | undefined, ended: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      started = resolve;
    });
    const aborted = new Promise<void>((resolve) => {
      ended = resolve;
    });
    const transport: TranslationTransport = {
      translate: (_body, signal) => {
        started?.();
        return new Promise<string>((_resolve, reject) => {
          signal.addEventListener(
            "abort",
            () => {
              ended?.();
              reject(Error("Cancelled test transport"));
            },
            { once: true },
          );
        });
      },
    };
    await withEndpoint(transport, async (url, origin) => {
      const req = {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: input,
      };
      const controller = new AbortController();
      const first = fetch(url, { ...req, signal: controller.signal }).catch(() => undefined);
      await pending;
      expect((await fetch(url, req)).status).toBe(429);
      controller.abort();
      await Promise.all([first, aborted]);
      // Invalid JSON would have received 429 if the aborted interpreter still owned the slot.
      expect((await fetch(url, { ...req, body: "invalid" })).status).toBe(422);
    });
  });
});

it("advertises a bounded operator-selected deadline without invoking a backend", async () => {
  const translate = vi.fn(() => Promise.resolve("{}"));
  await withEndpoint(
    { translate },
    async (url) => {
      const head = await fetch(url, { method: "HEAD" });
      expect(head.headers.get("x-scenurgy-translation-timeout-ms")).toBe("45000");
      expect(translate).not.toHaveBeenCalled();
    },
    "45000",
  );
  for (const limit of ["", "0", "-1", "1.5", "60001", "NaN", "1e4"])
    expect(() => localTranslationEndpoint({ translate }, limit)).toThrow(RangeError);
});
