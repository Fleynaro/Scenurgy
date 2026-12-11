import { canonicalJson } from "@scenurgy/contracts";
import {
  browserTranslationTransport,
  reviewItems,
} from "@scenurgy/world-host/director-translation/browser";
import { TranslationSession } from "@scenurgy/world-host/director-translation";
import { describe, expect, it } from "vitest";
import { passage, proposal, scripted, terrain } from "./fixtures";

describe("ordinary player translation boundary", () => {
  it.each([terrain, passage])(
    "labels scoped additions with their actual arguments and lexical numbers",
    async (fixture) => {
      const { full, metadata, auth } = await fixture();
      const source = { start: 0, end: 4 };
      const edits = [
        ...full.entities.map((value) => ({ target: "entities", value, source })),
        ...Object.entries(full.shapes ?? {}).map(([name, value]) => ({
          target: "shapes",
          name,
          value,
          source,
        })),
        ...full.constraints.map((value) => ({ target: "constraints", value, source })),
      ];
      const model = proposal(edits).replace('"value":1.5', '"value":1.50000000000000001');
      const session = new TranslationSession(metadata, auth, scripted(model));
      const reviewed = await session.review(
        "Test",
        canonicalJson({ ...full, entities: [], shapes: {}, constraints: [] }),
      );
      if (reviewed.kind !== "review") throw Error("Missing admitted fixture");
      const items = reviewItems(reviewed, metadata, auth.context);
      expect(items).toHaveLength(edits.length);
      expect(items.map((i) => i.label)).toContain("Entity");
      expect(items.map((i) => i.label)).toContain("Hard requirement");
      if (full.shapes) expect(items.map((i) => i.label)).toContain("Shape");
      else {
        // The UI may display the catalog label, but must not silently round an actual
        // proposed decimal or abbreviate it differently than the exact JSON inspector.
        expect(items.some((i) => i.title.includes("1.50000000000000001 m"))).toBe(true);
        expect(items.some((i) => i.value.includes("1.50000000000000001"))).toBe(true);
      }
    },
  );
  it("uses an explicit same-origin probe and classifies failed provider responses", async () => {
    const signal = new AbortController().signal;
    expect(
      await browserTranslationTransport(signal, () => Promise.resolve(new Response("Static page"))),
    ).toBeUndefined();
    const results: readonly [Response, string][] = [
      [
        new Response("{}", {
          status: 200,
          headers: { "content-type": "application/json; charset=UTF-8" },
        }),
        "ok",
      ],
      [new Response("", { status: 413 }), "BudgetExceeded"],
      [new Response("{}", { headers: { "content-type": "text/html" } }), "unavailable"],
    ];
    for (const [response, result] of results) {
      const methods: string[] = [];
      const send: typeof fetch = (url, init) => {
        expect(url).toBe("/api/director/translate");
        expect(init).toMatchObject({
          mode: "same-origin",
          credentials: "omit",
          redirect: "error",
          signal,
        });
        if (!init?.method) throw Error("No method");
        methods.push(init.method);
        return Promise.resolve(
          init.method === "HEAD"
            ? new Response(null, { status: 204, headers: { "x-scenurgy-translation": "1" } })
            : response,
        );
      };
      const backend = await browserTranslationTransport(signal, send);
      if (!backend) throw Error("Missing explicit host transport");
      const call = backend.translate("{}", signal);
      if (result === "ok") expect(await call).toBe("{}");
      else if (result === "BudgetExceeded")
        await expect(call).rejects.toMatchObject({ code: result });
      else await expect(call).rejects.toThrow("unavailable");
      expect(methods).toEqual(["HEAD", "POST"]);
    }
  });
});

it("uses only explicit bounded server timeouts and keeps the old default without one", async () => {
  const probe = async (limit?: string) => {
    const headers = new Headers({ "x-scenurgy-translation": "1" });
    if (limit !== undefined) headers.set("x-scenurgy-translation-timeout-ms", limit);
    return browserTranslationTransport(new AbortController().signal, (_url, init) => {
      expect(init?.method).toBe("HEAD");
      return Promise.resolve(new Response(null, { status: 204, headers }));
    });
  };
  expect((await probe())?.timeoutMs).toBe(15000);
  expect((await probe("60000"))?.timeoutMs).toBe(60000);
  await expect(probe("60001")).rejects.toThrow(RangeError);
});
