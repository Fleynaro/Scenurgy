import { Catalog, canonicalJson } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { openRequirementEditor } from "@scenurgy/world-host/requirement-editor";
import { describe, expect, it } from "vitest";
import { elevation } from "../../../apps/client/player/capabilities/elevation.player";
import { subtractiveGround } from "../../../apps/client/player/capabilities/subtractive-ground.player";
const root = "00000000-0000-4000-8000-000000000001";

describe("schema-driven predicate editing", () => {
  it.each([elevation, subtractiveGround])(
    "edits $title against its installed signature and preserves the full draft",
    async (capability) => {
      const values = new Map(capability.parameters.map((p) => [p.id, p.initial]));
      const base = await capability.author("402", root, values);
      const { metadata, authority } = await capability.admission(base);
      const editor = await openRequirementEditor(base.command, metadata, authority);
      const found = await editor.discover(""),
        row = editor.rows[0];
      if (!row) throw Error("No initial condition");
      expect(Object.isFrozen(editor.rows) && Object.isFrozen(row.args)).toBe(true);
      expect(found.operations.map((s) => s.id)).toContain(row.op);
      const spec = editor.describe(row.op, row.args);
      expect(spec.schema.properties?.args?.prefixItems).toHaveLength(row.args.length);
      expect(spec.operands[0]?.input).toMatchObject({ kind: "choice", value: row.args[0] });
      // Replacing arguments uses lexical fragments and leaves unrelated roles, shape names
      // and dimensions unchanged. Identical normalized input has the same public command hash.
      const index = capability === elevation ? 1 : 2;
      const edited = row.args.map((arg, i) =>
        i === index ? '{"value":200.000000,"unit":"cm"}' : arg,
      );
      values.set(capability === elevation ? "world-relief" : "portal-width", "2");
      const expected = await capability.author("402", root, values);
      const result = await editor.apply({
        replace: row.id,
        id: row.id,
        op: row.op,
        args: edited,
        priority: { strength: "hard" },
      });
      expect(result.hash).toBe(expected.hash);
      expect(result.command).toContain("200.000000");
      const numeric = spec.operands[index]?.input;
      if (numeric?.kind !== "number") throw Error("Missing quantity control");
      expect(numeric.units).toContain("m");
      expect(numeric.units).toContain("cm");
      const soft = await editor.apply({
        id: "extra",
        op: row.op,
        args: row.args,
        priority: { strength: "soft", tier: "2", weight: "1.5000" },
      });
      expect(soft.command).toContain('"weight":1.5000');
      await expect(
        editor.apply({
          id: "extra",
          op: row.op,
          args: row.args,
          priority: { strength: "soft", tier: "2.00000000000000001", weight: "1" },
        }),
      ).rejects.toMatchObject({ path: "/constraints/1/tier" });
      expect(soft.command).toContain('"id":"' + row.id + '"');
      // A divergent clause cannot escape its field or publish partial changes to the base.
      for (const invalid of [
        '{"value":2,"unit":"s"}',
        '0,{"ref":"extra"}',
        '{"value":0,"value":1,"unit":"m"}',
      ])
        await expect(
          editor.apply({
            replace: row.id,
            id: row.id,
            op: row.op,
            args: row.args.map((arg, i) => (i === index ? invalid : arg)),
            priority: { strength: "hard" },
          }),
        ).rejects.toMatchObject({ code: "InvalidRequirement" });
      expect((await capability.review(base, base.command)).hash).toBe(base.hash);
    },
  );
  it("uses scoped, cursor-fenced discovery and keeps nested operands lossless", async () => {
    const request = await elevation.author(
      "402",
      root,
      new Map(elevation.parameters.map((p) => [p.id, p.initial])),
    );
    const { authority } = await elevation.admission(request);
    const pin = { namespace: "custom", version: "1.0.0", digest: "3".repeat(64) };
    const boolean = { kind: "boolean" } as const,
      text = { kind: "text" } as const;
    const ops: SymbolDefinition[] = Array.from({ length: 40 }, (_, i) => ({
      id: "custom:condition" + String(i).padStart(2, "0"),
      kind: "operation",
      label: "Condition " + String(i),
      signature: { args: [boolean, text], result: boolean },
    }));
    const catalog = await Catalog.open(
      [pin],
      [
        {
          ...pin,
          symbols: [
            { id: "custom:setting", kind: "setting", label: "Test" },
            { id: "custom:other", kind: "setting", label: "Other" },
            ...ops,
            {
              id: "custom:hidden",
              kind: "operation",
              label: "Hidden",
              settings: ["custom:other"],
              signature: { args: [], result: boolean },
            },
            {
              id: "custom:text",
              kind: "operation",
              label: "Text",
              signature: { args: [], result: text },
            },
          ],
        },
      ],
    );
    const grant = {
      ...authority,
      catalogId: catalog.lock,
      context: { ...authority.context, setting: "custom:setting" },
    };
    const original = JSON.parse(request.command) as Record<string, unknown>;
    const data = {
      ...original,
      catalog: catalog.lock,
      context: grant.context,
      entities: [],
      constraints: [
        { id: "c", op: "custom:condition00", args: [true, { op: "custom:text", args: [] }] },
      ],
    };
    const editor = await openRequirementEditor(canonicalJson(data), catalog, grant);
    const first = await editor.discover(""),
      last = await editor.discover("", first.next);
    expect(first.operations).toHaveLength(32);
    expect(last.operations).toHaveLength(8);
    await expect(editor.discover("Condition 3", first.next)).rejects.toThrow(/cursor/i);
    expect(
      editor.describe("custom:condition00", editor.rows[0]?.args).operands.map((v) => v.input.kind),
    ).toEqual(["choice", "json"]);
    // Even the local caller retaining the original grant object cannot make this already
    // open editor discover another setting between a click and an asynchronous response.
    grant.context.setting = "custom:other";
    expect((await editor.discover("Hidden")).operations).toEqual([]);
    expect(() => editor.describe("custom:hidden")).toThrow();
    expect(() => editor.describe("custom:text")).toThrow();
  });
});
