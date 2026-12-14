import { expect, it } from "vitest";
import type { GenerationDraft } from "@scenurgy/contracts";
import { site } from "../../../apps/client/player/capabilities/site.player";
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

it("reviews and reopens multiple hard activities on existing roles without activating idle forms", async () => {
  const root = "01234567-0000-4000-8000-000000000004";
  const sketch: SiteSketch = {
    ...initialSketch(),
    samples: [],
    links: [],
    items: [
      { id: "sheltered", form: "shelter", uses: ["gather", "shelter"] },
      { id: "fixed", form: "rock", uses: ["work"] },
      { id: "idle", form: "table" },
    ],
  };
  const authored = await site.author("39", root, new Map([["sketch", JSON.stringify(sketch)]]));
  const wire = JSON.parse(authored.command) as GenerationDraft;
  expect(
    wire.constraints.filter((c) => c.op.startsWith("site:use.")).map((c) => [c.id, c.op, c.args]),
  ).toEqual([
    ["use.0.gather", "site:use.gather", [{ ref: "sheltered" }]],
    ["use.0.shelter", "site:use.shelter", [{ ref: "sheltered" }]],
    ["use.1.work", "site:use.work", [{ ref: "fixed" }]],
  ]);
  const fields = await site.editFields?.recover(authored);
  if (!fields) throw Error("Functional uses lost during recovery");
  expect(JSON.parse(fields.get("sketch") ?? "{}")).toEqual(sketch);
  expect((await site.author("39", root, fields)).hash).toBe(authored.hash);
  const extra = await site.review(
    authored,
    authored.command.replace('"id":"use.1.work"', '"id":"custom-obligation"'),
  );
  expect(await site.editFields?.recover(extra)).toBeUndefined();
});

it("links independent catalog goals and exact structured operands beside a painted map, then cold restores the real result", async () => {
  const [{ WorldJournal }, { installedWorldGeneration }, { siteForLock }, { restoreSite }] =
    await Promise.all([
      import("@scenurgy/world"),
      import("../../../apps/client/composition/installed"),
      import("../../../apps/client/composition/site-installation"),
      import("@scenurgy/settlement-pack/specialists"),
    ]);
  const root = "01234567-0000-4000-8000-000000000081";
  const sketch: SiteSketch = {
    ...initialSketch(),
    size: 18,
    cellSize: 3,
    samples: [],
    links: [],
    items: [{ id: "home", form: "shelter" }],
    zones: [
      {
        id: "park",
        vertices: [
          [2, 3],
          [10, 3],
          [10, 12],
          [2, 12],
        ],
      },
    ],
  };
  const asFields = (value: SiteSketch) => new Map([["sketch", JSON.stringify(value)]]);
  const basic = await site.author("704", root, asFields(sketch));
  const rows = [
    '{"id":"activity","op":"site:provide.work","args":[]}',
    '{"id":"inside-park","op":"site:inside","args":[{"ref":"home"},{"shape":"zone.park"}]}',
    '{"id":"roof","op":"site:floors","args":[{"ref":"home"},2.000000000000000000]}',
  ];
  const extended = await site.review(
    basic,
    basic.command.replace('"constraints":[', '"constraints":[' + rows.join(",") + ","),
  );
  expect(await site.editFields?.recover(extended)).toBeUndefined();
  const linked = await site.editFields?.link?.(extended);
  if (!linked) throw Error("No linked form");
  expect(linked.descriptors.map((d) => d.text)).toEqual(rows);
  expect((await linked.author("704", root, linked.fields)).hash).toBe(extended.hash);
  const edited: SiteSketch = {
    ...sketch,
    samples: [{ at: [16, 4], layer: "water", value: 1 }],
    items: [...sketch.items, { id: "extra", form: "light", pin: [14, 15] }],
  };
  const adjusted = await linked.author(
    "705",
    "01234567-0000-4000-8000-000000000082",
    asFields(edited),
  );
  expect(adjusted.identity).not.toEqual(extended.identity);
  expect(adjusted.seed).not.toEqual(extended.seed);
  for (const row of rows) expect(adjusted.command).toContain(row);
  const genesis = await site.genesis(adjusted);
  const journal = new WorldJournal(genesis);
  const host = await installedWorldGeneration();
  expect(await host.handle(journal, adjusted.command, new AbortController().signal)).toMatchObject({
    kind: "Committed",
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const { plan } = await restoreSite(cold, undefined, await siteForLock(cold.head().catalog));
  expect(plan.tiles[4 * 18 + 16]?.water).toBe(true);
  expect(plan.placed.find((p) => p.id === "extra")?.at).toEqual([14, 15]);
  const hotel = plan.placed.find((p) => p.id === "home");
  if (!hotel) throw Error("No requested role");
  expect(hotel.floors).toBe(2);
  expect(hotel.at[0] >= 2 && hotel.at[0] < 10 && hotel.at[1] >= 3 && hotel.at[1] < 12).toBe(true);
  expect(plan.placed.some((p) => p.form === "table")).toBe(true);
  expect(plan.placed.some((p) => p.joint)).toBe(true);
  // The ordinary selector cannot silently remove an advanced row's shape or role.
  await expect(linked.author("705", root, asFields({ ...sketch, zones: [] }))).rejects.toThrow();
  await expect(linked.author("705", root, asFields({ ...sketch, items: [] }))).rejects.toThrow();
  expect(await site.editFields?.link?.({ ...extended, hash: basic.hash })).toBeUndefined();
  const asserted = await site.review(
    extended,
    extended.command.replace('"schemaVersion":1', '"schemaVersion":1,"expectedRevision":0'),
  );
  expect(await site.editFields?.link?.(asserted)).toBeUndefined();
});

it("preserves graphs and preference weights without promoting them to hard constraints or overwriting a future authored ID", async () => {
  const id = "01234567-0000-4000-8000-000000000083";
  const sketch: SiteSketch = {
    ...initialSketch(),
    samples: [],
    links: [],
    items: [
      { id: "a", form: "rest" },
      { id: "b", form: "shade" },
    ],
  };
  const basic = await site.author("847", id, new Map([["sketch", JSON.stringify(sketch)]]));
  const soft =
    '{"id":"floors0","op":"site:near","args":[{"ref":"a"},{"ref":"b"},2],"strength":"soft","tier":0,"weight":0.200000000000000001}';
  const extra = '{"id":"walkable","op":"site:network","args":[{"shape":"pedestrians"}]}';
  const graph =
    '{"kind":"graph","directed":false,"nodes":["a","b"],"edges":[{"id":"walk","from":"a","to":"b"}]}';
  const command = basic.command
    .replace('"shapes":{}', '"shapes":{"pedestrians":' + graph + "}")
    .replace('"constraints":[', '"constraints":[' + soft + "," + extra + ",");
  const reviewed = await site.review(basic, command);
  const linked = await site.editFields?.link?.(reviewed);
  if (!linked) throw Error("Missing graph companion");
  const fresh = await linked.author("847", id, linked.fields);
  expect(fresh.hash).toEqual(reviewed.hash);
  expect(fresh.command).toContain(soft);
  expect(fresh.command).toContain(graph);
  const collision = {
    ...sketch,
    items: [
      { id: "a", form: "rest", floors: 1 },
      { id: "b", form: "shade" },
    ],
  };
  await expect(
    linked.author("847", id, new Map([["sketch", JSON.stringify(collision)]])),
  ).rejects.toThrow(/conflicts/);
});

it("refuses to redirect a linked geometric operand when the edited list reuses a position", async () => {
  const id = "01234567-0000-4000-8000-000000000084";
  const sketch: SiteSketch = {
    ...initialSketch(),
    samples: [],
    links: [],
    items: [
      { id: "owner", form: "light", pin: [4, 7] },
      { id: "second", form: "shade" },
    ],
  };
  const encode = (value: SiteSketch) => new Map([["sketch", JSON.stringify(value)]]);
  const basic = await site.author("73", id, encode(sketch));
  const direct = '{"id":"requested","op":"site:at","args":[{"ref":"second"},{"shape":"pin0"}]}';
  const added = await site.review(
    basic,
    basic.command.replace('"constraints":[', '"constraints":[' + direct + ","),
  );
  const linked = await site.editFields?.link?.(added);
  if (!linked) throw Error("No independent predicate");
  const moved: SiteSketch = {
    ...sketch,
    items: [
      { id: "owner", form: "light", pin: [5, 8] },
      { id: "second", form: "shade" },
    ],
  };
  expect((await linked.author("73", id, encode(moved))).command).toContain(direct);
  const reused: SiteSketch = {
    ...sketch,
    items: [
      { id: "other", form: "light", pin: [5, 8] },
      { id: "second", form: "shade" },
    ],
  };
  await expect(linked.author("73", id, encode(reused))).rejects.toThrow(/different owner/);
});
