import { createServer } from "node:http";
import { canonicalJson } from "@scenurgy/contracts";
import { TranslationSession } from "@scenurgy/world-host/director-translation";
import {
  configuredTranslationTransport,
  chatTranslationTransport,
} from "@scenurgy/world-host/director-translation/host";
import { describe, expect, it, vi } from "vitest";
import { terrain, prompt, proposal, constraint } from "./fixtures";

describe("opt-in host-only text transport", () => {
  it("passes one request over real loopback HTTP and validates it with the real catalog gateway", async () => {
    const { metadata, auth, full } = await terrain();
    const response = proposal(full.constraints.map(constraint));
    const bodies: string[] = [],
      headers: (string | undefined)[] = [];
    // This is an actual HTTP exchange with a scripted local service, NOT a configured live model smoke.
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (buf: Buffer) => chunks.push(buf));
      req.on("end", () => {
        bodies.push(Buffer.concat(chunks).toString("utf8"));
        headers.push(req.headers.authorization);
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(
          JSON.stringify({
            choices: [{ finish_reason: "stop", message: { role: "assistant", content: response } }],
          }),
        );
      });
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw Error("No test port");
      const transport = configuredTranslationTransport({
        SCENURGY_TRANSLATOR_URL: "http://127.0.0.1:" + String(address.port) + "/chat/completions",
        SCENURGY_TRANSLATOR_MODEL: "test-model",
        SCENURGY_TRANSLATOR_BEARER: "unit-only-nonsecret",
      });
      const session = new TranslationSession(metadata, auth, transport);
      expect(
        await session.review(prompt, canonicalJson({ ...full, constraints: [] })),
      ).toMatchObject({ kind: "review" });
      expect(headers).toEqual(["Bearer unit-only-nonsecret"]);
      expect(bodies).toHaveLength(1);
      const sent = bodies[0] ?? "";
      expect(sent).toContain(prompt);
      expect(sent).toContain("nature:reliefAtLeast");
      expect(sent).toContain(metadata.lock);
      for (const secret of [
        auth.world,
        auth.timeline,
        auth.context.continuity,
        full.commandId,
        "unit-only-nonsecret",
      ])
        expect(sent).not.toContain(secret);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) =>
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        }),
      );
    }
  });

  it("keeps endpoint configuration, redirects, streaming byte limits and untrusted response shape fail-closed", async () => {
    expect(() =>
      configuredTranslationTransport({ SCENURGY_TRANSLATOR_MODEL: "stranded" }),
    ).toThrow();
    for (const endpoint of [
      "http://nonlocal.invalid/chat",
      "https://alice:pass@example.test/chat",
      "https://example.test/chat?key=leak",
    ])
      expect(() => chatTranslationTransport({ endpoint, model: "model" })).toThrow();
    const response = (content: string, headers: Record<string, string> = {}) =>
      new Response(content, { headers: { "content-type": "application/json", ...headers } });
    const replies: readonly [() => Response, string | undefined][] = [
      [() => response("x".repeat(65537)), "BudgetExceeded"],
      [
        () =>
          new Response(Uint8Array.of(0xff), { headers: { "content-type": "application/json" } }),
        "InvalidRequirement",
      ],
      [() => response("{}", { "content-length": "65537" }), "BudgetExceeded"],
      [() => response('{"choices":[{"finish_reason":"length"}]}'), "BudgetExceeded"],
      [() => response('{"choices":[]}'), "InvalidRequirement"],
      [
        () =>
          response(
            '{"choices":[{"finish_reason":"stop","message":{"role":"assistant","content":"{}","tool_calls":[]}}]}',
          ),
        "InvalidRequirement",
      ],
      [() => new Response("sensitive vendor message", { status: 503 }), undefined],
      [() => response("body", { "content-type": "text/html" }), undefined],
    ];
    // A bounded-sized input string may still create an oversized escaped HTTP envelope.
    const neverSend = vi.fn(() => Promise.resolve(response("{}")));
    const bounded = chatTranslationTransport(
      { endpoint: "https://example.test/chat", model: "configured" },
      neverSend,
    );
    await expect(
      bounded.translate('"'.repeat(34_000), new AbortController().signal),
    ).rejects.toMatchObject({ code: "BudgetExceeded" });
    expect(neverSend).not.toHaveBeenCalled();
    for (const [make, code] of replies) {
      const fetcher: typeof fetch = (_url, init) => {
        expect(init).toMatchObject({ redirect: "error", credentials: "omit", method: "POST" });
        return Promise.resolve(make());
      };
      const transport = chatTranslationTransport(
        { endpoint: "https://example.test/chat", model: "configured" },
        fetcher,
      );
      const result = transport.translate("{}", new AbortController().signal);
      if (code) await expect(result).rejects.toMatchObject({ code });
      else await expect(result).rejects.toThrow(/successful JSON/);
    }
  });
});
