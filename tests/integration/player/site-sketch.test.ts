import { expect, it } from "vitest";
import { site } from "../../../apps/client/player/capabilities/site";
import { initialSketch } from "../../../apps/client/player/site-editor/sketch";
import type { SiteSketch } from "@scenurgy/settlement-pack";

it("reopens representable site intent under a rebound command identity, preserving complete semantics", async () => {
  const root = "01234567-0000-4000-8000-000000000001";
  const recover = site.editFields?.recover;
  if (!recover) throw Error("Missing site form projection");
  const sketch: SiteSketch = {
    ...initialSketch(),
    items: [
      {
        id: "summit",
        form: "shelter",
        floors: 2,
        style: { period: 0.91, richness: 0.14, hue: 315 },
        region: [1, 1, 12, 12],
        pin: [5, 6],
      },
      { id: "glow", form: "light" },
      { id: "desk", form: "table" },
    ],
    links: [
      { from: "glow", to: "desk", kind: "west", distance: 3 },
      { from: "desk", to: "summit", kind: "connect", distance: 1 },
    ],
  };
  const draft = await site.author("314", root, new Map([["sketch", JSON.stringify(sketch)]]));
  const rebound = await site.review(
    draft,
    draft.command.replace('"commandId":"site:generate"', '"commandId":"external:opaque-id"'),
  );
  const fields = await recover(rebound);
  if (!fields) throw Error("Representable draft could not be reopened");
  const roundtrip = await site.author("314", root, fields);
  expect(roundtrip.hash).toBe(draft.hash);
  for (const extended of [
    draft.command.replace('"schemaVersion":1', '"schemaVersion":1,"expectedRevision":0'),
    draft.command.replace('"id":"link0"', '"id":"director-owned-link"'),
    draft.command.replace('"id":"link0"', '"id":"link0","strength":"soft","tier":0,"weight":1'),
  ]) {
    const exact = await site.review(draft, extended);
    expect(await recover(exact)).toBeUndefined();
    expect(exact.command).toBe(extended);
  }
});

it("reopens exact service bindings, pins and parcels after fractional grid conversion", async () => {
  const root = "01234567-0000-4000-8000-000000000003";
  for (const cellSize of [1.1, 1.3, 2.7, 4.07]) {
    const sketch: SiteSketch = {
      ...initialSketch(),
      size: 23,
      cellSize,
      samples: [],
      items: [
        { id: "supplier", form: "light", pin: [5, 6], region: [4, 4, 8, 8] },
        { id: "receiver", form: "trade" },
      ],
      links: [{ kind: "servedBy", from: "receiver", to: "supplier" }],
    };
    const original = await site.author("22", root, new Map([["sketch", JSON.stringify(sketch)]]));
    const fields = await site.editFields?.recover(original);
    if (!fields) throw Error("Exact grid failed recovery");
    const recovered = await site.author("22", root, fields);
    expect(recovered.hash).toBe(original.hash);
    expect(JSON.parse(fields.get("sketch") ?? "{}")).toEqual(sketch);
  }
});
