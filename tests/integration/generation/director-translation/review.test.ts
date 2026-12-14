import { canonicalJson, Catalog, GenerationGateway } from "@scenurgy/contracts";
import { TranslationSession } from "@scenurgy/world-host/director-translation";
import { configuredTranslationTransport } from "@scenurgy/world-host/director-translation/host";
import { describe, expect, it, vi } from "vitest";
import {
  terrain,
  passage,
  scripted,
  prompt,
  source,
  proposal,
  constraint,
  deferred,
} from "./fixtures";

describe("bounded director text review", () => {
  it.each([terrain, passage])(
    "matches the ordinary form hash across unrelated installations without writing from review",
    async (fixture) => {
      const { full, journal, auth, metadata, coordinator } = await fixture(),
        gate = new GenerationGateway(metadata, auth);
      const expected = await gate.admitDraft(full);
      if (expected.kind !== "Admitted") throw Error("Fixture not admitted");
      const request = full.shapes ? "Пророй двухметровый проход между отметками на карте." : prompt;
      const span = { start: 0, end: request.length };
      const edits = [
        ...full.entities.map((value) => ({ target: "entities", value, source: span })),
        ...Object.entries(full.shapes ?? {}).map(([name, value]) => ({
          target: "shapes",
          name,
          value,
          source: span,
        })),
        ...full.constraints.map((value) => ({ ...constraint(value), source: span })),
      ];
      // Generation identity, temporal assertion and seed are supplied by this isolated host.
      // The model has only additive record slots and cannot broaden the authority or temporal contract.
      const base = canonicalJson({ ...full, shapes: {}, entities: [], constraints: [] });
      const session = new TranslationSession(
        metadata,
        auth,
        scripted(proposal(edits, ["Review the chosen local dimensions."])),
      );
      const result = await session.review(request, base);
      expect(result).toMatchObject({ kind: "review", lock: metadata.lock, hash: expected.hash });
      if (result.kind !== "review") throw Error("No review");
      expect(result.sources.map((s) => s.path)).toContain("/constraints/0");
      expect(session.isCurrent(result)).toBe(true);
      expect(journal.head().commandCursor).toBe(0);
      // A separate explicit call *after* inspection is the only step that can publish geometry.
      expect(await coordinator.handle(result.command, new AbortController().signal)).toMatchObject({
        kind: "Committed",
      });
      expect(journal.commandReceipts(undefined, 2)[0]).toMatchObject({
        outcome: { hash: expected.hash },
      });
      session.invalidate();
      expect(session.isCurrent(result)).toBe(false);
    },
  );

  it("keeps original hard requirements and lexical input while appending an explicitly soft preference", async () => {
    const { metadata, auth, full } = await terrain();
    const existing = full.constraints[0];
    if (!existing) throw Error("Missing hard constraint");
    // JSON.parse would round this token before the gateway's decimal normalization. Preserve it
    // byte-for-byte, as well as the explicit zero revision, instead of rebuilding form fields.
    const wire = canonicalJson(full).replace('"value":1.5', '"value":1.50000000000000001');
    const extra = { ...existing, id: "prefer", strength: "soft", tier: 1, weight: 2 };
    const result = await new TranslationSession(
      metadata,
      auth,
      scripted(proposal([constraint(extra)])),
    ).review(prompt, wire);
    expect(result).toMatchObject({
      kind: "review",
      sources: [{ path: "/constraints/1", ...source }],
    });
    if (result.kind !== "review") throw Error("No review");
    expect(result.command).toContain('"value":1.50000000000000001');
    const canonical = await new GenerationGateway(metadata, auth).admit(result.command);
    expect(canonical).toMatchObject({
      kind: "Admitted",
      ir: {
        expectedRevision: 0,
        seed: "41017",
        constraints: [
          { id: "prefer", strength: "soft" },
          { id: "relief", strength: "hard" },
        ],
      },
    });
  });

  it("rejects partial coverage, wrong vocabulary, duplicate keys, overwrites and malformed source spans", async () => {
    const { metadata, auth, full } = await terrain(),
      base = canonicalJson(full),
      initial = full.constraints[0];
    if (!initial) throw Error("Missing constraint");
    const added = { ...initial, id: "more" };
    const cases: readonly [string, string][] = [
      [
        proposal([{ ...constraint(added), source: { start: 2, end: prompt.length } }]),
        "InvalidRequirement",
      ], // dropped first symbol
      [
        proposal([{ ...constraint(added), source: { start: 1, end: prompt.length } }]),
        "InvalidRequirement",
      ], // splits emoji
      [proposal([{ ...constraint(added), source: { start: 0, end: 98 } }]), "InvalidRequirement"],
      [proposal([constraint({ ...added, op: "uninstalled:something" })]), "UnknownVocabulary"],
      [proposal([constraint(initial)]), "InvalidRequirement"], // reusing its ID cannot soften a retained hard requirement
      [proposal([{ target: "world", value: "other:world", source }]), "InvalidRequirement"],
      [
        proposal([{ target: "constraints", name: "steal", source, value: added }]),
        "InvalidRequirement",
      ],
      [proposal([]), "InvalidRequirement"],
      [proposal([constraint(added)], [" "]), "InvalidRequirement"],
      ['{"kind":"proposal","kind":"proposal"}', "InvalidRequirement"],
      ["not JSON", "InvalidRequirement"],
      ["[".repeat(72) + "0" + "]".repeat(72), "BudgetExceeded"],
    ];
    for (const [text, code] of cases) {
      const session = new TranslationSession(metadata, auth, scripted(text));
      expect(await session.review(prompt, base)).toMatchObject({ kind: "rejected", code });
    }
    const portal = await passage();
    expect(
      await new TranslationSession(
        portal.metadata,
        portal.auth,
        scripted(
          proposal([
            {
              target: "shapes",
              name: "route",
              value: { kind: "point", position: [0, 0, 0] },
              source,
            },
          ]),
        ),
      ).review(prompt, canonicalJson(portal.full)),
    ).toMatchObject({ kind: "rejected", path: "/edits/0/name" });
  });

  it("shows classified diagnoses without creating executable partial commands", async () => {
    const { metadata, auth, full } = await terrain();
    for (const kind of ["clarification", "unsupported", "contradiction"]) {
      const explanation = { kind, message: "Please check the incompatible portions.", source };
      const session = new TranslationSession(metadata, auth, scripted(canonicalJson(explanation)));
      expect(await session.review(prompt, canonicalJson(full))).toEqual(explanation);
    }
    // Disabled is local and cheap, unrelated to an invalid gateway request or an exhausted network call.
    expect(
      await new TranslationSession(metadata, auth, configuredTranslationTransport({})).review(
        prompt,
        "not even a draft",
      ),
    ).toEqual({ kind: "disabled" });
    const send = vi.fn(() => Promise.resolve("unreached"));
    const session = new TranslationSession(metadata, auth, { translate: send });
    expect(await session.review(" ", canonicalJson(full))).toMatchObject({
      kind: "rejected",
      path: "/prompt",
    });
    expect(await session.review("ю".repeat(2500), canonicalJson(full))).toMatchObject({
      kind: "rejected",
      code: "BudgetExceeded",
    });
    expect(
      await session.review(prompt, canonicalJson({ ...full, world: "untrusted:outside" })),
    ).toMatchObject({ kind: "rejected", path: "/world" });
    expect(send).not.toHaveBeenCalled();
  });

  it("accounts for repeated numeric-source paths separately from the incoming payload", async () => {
    const { metadata, auth, full } = await terrain();
    // A compact input can have a long shared name followed by many numeric leaves. Holding
    // every lexical location must stop at its own budget before gateway or transport work.
    const send = vi.fn(() => Promise.resolve("unreached"));
    const session = new TranslationSession(metadata, auth, { translate: send });
    const input = canonicalJson({
      ...full,
      ["x".repeat(1_024)]: Array.from({ length: 160 }, (_, i) => i),
    });
    expect(input.length).toBeLessThan(4096);
    expect(await session.review(prompt, input)).toEqual({
      kind: "rejected",
      code: "BudgetExceeded",
      path: "",
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("reviews an additive native role under the actual expanded site edition", async () => {
    const { site } = await import("../../../../apps/client/player/capabilities/site.player");
    const { worldMessages, validateWorldRequest } = await import(
      "../../../../apps/world-host/director-translation/world-prompt"
    );
    const field = await site.parameters.find((p) => p.id === "sketch")?.prompt?.();
    if (!field) throw Error("Missing installed site sketch codec");
    const base = await site.author(
      "1409003512",
      "00000000-0000-4000-8000-00000002a900",
      new Map([["sketch", field.encode({ items: [{ id: "gate", form: "well", pin: [5, 6] }] })]]),
    );
    const grant = await site.admission(base);
    const message = "Добавь один жилой дом, остальное оставь.";
    const add = proposal(
      [
        {
          target: "entities",
          value: { id: "new-home", type: "built:Dwelling", reuse: "new" },
          source: { start: 0, end: message.length },
        },
      ],
      [],
    );
    const send = vi.fn((input: string) => {
      validateWorldRequest(JSON.parse(input));
      const packed = JSON.stringify(worldMessages(input));
      for (const id of ["built:Dwelling", "hollow:Subterranean", "district:cross", "move:Rail"])
        expect(packed).toContain(id);
      return Promise.resolve(add);
    });
    const result = await new TranslationSession(grant.metadata, grant.authority, {
      translate: send,
    }).review(message, base.command);
    expect(send).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ kind: "review", lock: grant.metadata.lock });
    if (result.kind !== "review") throw Error(JSON.stringify(result));
    expect(result.command).toContain("new-home");
    expect(result.command).toContain("gate");
  });

  it("will not send a partial vocabulary as if discovery were complete", async () => {
    const { auth, full } = await terrain();
    // Refuse the whole oversized installation before a provider sees an incomplete view.
    const setting = "v:setting",
      digest = "a".repeat(64);
    const catalog = await Catalog.open(
      [{ namespace: "v", version: "1.0.0", digest }],
      [
        {
          namespace: "v",
          version: "1.0.0",
          digest,
          symbols: [
            { kind: "setting", id: setting, label: "Active" },
            ...Array.from({ length: 200 }, (_, i) => ({
              kind: "type" as const,
              id: "v:T" + String(i),
              label: "Visible",
            })),
          ],
        },
      ],
    );
    const local = { ...auth, context: { ...auth.context, setting }, catalogId: catalog.lock };
    const empty = canonicalJson({
      ...full,
      catalog: catalog.lock,
      context: local.context,
      entities: [],
      constraints: [],
    });
    const send = vi.fn(() => Promise.resolve("unreached"));
    expect(
      await new TranslationSession(catalog, local, { translate: send }).review(prompt, empty),
    ).toEqual({ kind: "rejected", code: "BudgetExceeded", path: "/catalog" });
    expect(send).not.toHaveBeenCalled();
  });

  it("supersedes a pending reply, ignores late work and releases the HTTP signal even for noncooperative backends", async () => {
    const { metadata, auth, full } = await terrain(),
      wire = canonicalJson({ ...full, constraints: [] });
    const finish = deferred<string>(),
      started = deferred<AbortSignal>();
    const text = proposal(full.constraints.map(constraint));
    let calls = 0;
    const session = new TranslationSession(metadata, auth, {
      translate: (_payload, signal) => {
        if (calls++ === 0) {
          started.resolve(signal);
          return finish.promise;
        }
        return Promise.resolve(text);
      },
    });
    const old = session.review(prompt, wire),
      remote = await started.promise;
    const fresh = session.review(prompt, wire);
    expect(await old).toEqual({ kind: "stale" });
    expect(remote.aborted).toBe(true);
    const result = await fresh;
    if (result.kind !== "review") throw Error("Missing second review");
    finish.resolve(text);
    await Promise.resolve();
    expect(session.isCurrent(result)).toBe(true);
    session.invalidate();
    expect(session.isCurrent(result)).toBe(false);
  });

  it("cleans up timeout/cancel paths and finishes diagnostics with bounded reason codes only", async () => {
    const { metadata, auth, full } = await terrain(),
      wire = canonicalJson(full),
      entered = deferred<AbortSignal>();
    const noReply = new Promise<string>(() => {}),
      finish = vi.fn(),
      aborter = new AbortController();
    const session = new TranslationSession(
      metadata,
      auth,
      {
        translate: (_data, signal) => {
          entered.resolve(signal);
          return noReply;
        },
      },
      {
        observe: () => ({
          finish,
          child: () => {
            throw Error("Not used");
          },
        }),
      },
    );
    const result = session.review(prompt, wire, aborter.signal);
    const remote = await entered.promise;
    aborter.abort();
    expect(await result).toEqual({ kind: "cancelled" });
    expect(remote.aborted).toBe(true);
    expect(await session.review(prompt, wire, aborter.signal)).toEqual({ kind: "cancelled" });
    expect(finish).toHaveBeenCalledWith("cancelled", "cancelled");
    expect(JSON.stringify(finish.mock.calls)).not.toContain(prompt);
    const hung = new TranslationSession(
      metadata,
      auth,
      { translate: () => noReply },
      { timeoutMs: 20 },
    );
    expect(await hung.review(prompt, wire)).toEqual({ kind: "timeout" });
    expect(
      () => new TranslationSession(metadata, auth, undefined, { timeoutMs: Infinity }),
    ).toThrow(/deadline/);
  });
});
