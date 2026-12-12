import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { siteStock, verifySite } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import {
  installedSite,
  restoreSite,
  siteAuthority,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { resolvePlayerCatalog } from "../../apps/client/player/capabilities/registry";
import { editSketchObject } from "../../apps/client/player/site-editor/objects";
import { sitePromptField } from "../../apps/client/player/site-editor/prompt";
import { readSiteSketch } from "../../apps/client/player/site-editor/read";
import { initialSketch, layers, relations } from "../../apps/client/player/site-editor/sketch";

const encode = sitePromptField.encode;
const read = (input: unknown) => readSiteSketch(encode(input));

/** @param field - Provider's JSON object. @param seed - Independent deterministic world seed.
 * @returns The journal and outcome after real admission and generation under a host-owned root. */
async function submit(field: unknown, seed: string) {
  const { metadata } = await installedSite();
  const root = {
    world: parseDurableId("test:composer", ""),
    timeline: parseDurableId("test:root", ""),
    seed: parseWorldSeed(seed),
    catalog: metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const command = canonicalJson(siteDraft(root, read(field)));
  const admission = await new GenerationGateway(metadata, siteAuthority(root)).admit(command);
  if (admission.kind !== "Admitted") throw Error("Expected an admitted generation draft");
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal);
  const result = await host.handle(command, new AbortController().signal);
  return { journal, result, hash: admission.hash, command, root };
}

describe("world composer prompt field", () => {
  it("opens an empty survey, preserves a complete manual sketch and documents the installed vocabulary", () => {
    expect(read({})).toEqual({
      size: 25,
      cellSize: 4,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      style: { period: 0.2, richness: 0.58, hue: 28 },
      items: [],
      links: [],
      samples: [],
    });
    expect(read(initialSketch())).toEqual(initialSketch());
    for (const word of [
      ...siteStock.flatMap((row) => [row.form, ...row.services]),
      ...Object.keys(layers),
      ...Object.keys(relations),
    ])
      expect(sitePromptField.guide).toMatch(new RegExp("\\b" + word + "\\b", "u"));
    const example = sitePromptField.guide.match(/Example (\{.*\})\./u)?.[1];
    if (!example) throw Error("Missing JSON example in the field guide");
    expect(read(JSON.parse(example)).items).toEqual([
      { id: "desk", form: "table", uses: ["work"] },
    ]);
  });

  it("expands named and automatic batches using shared editor names and per-role settings", () => {
    const sketch = read({
      size: 17,
      cellSize: 1.75,
      relief: 4.5,
      vegetation: 0.3,
      rivers: 2,
      lakes: 1,
      style: { period: 0.8, hue: 312 },
      items: [
        "lamp",
        { form: "lamp", count: 2 },
        {
          id: "inn",
          form: "shelter",
          count: 2,
          floors: 2,
          uses: ["gather"],
          region: [1, 2, 10, 13],
          style: { richness: 0 },
        },
      ],
      links: [
        { kind: "west", from: "inn-2", to: "inn-1" },
        { kind: "connect", from: "inn-1", to: "lamp-1" },
        { kind: "near", from: "inn-2", to: "lamp-3", distance: 8 },
      ],
    });
    expect(sketch.items.map((item) => item.id)).toEqual([
      "lamp-1",
      "lamp-2",
      "lamp-3",
      "inn-1",
      "inn-2",
    ]);
    expect(sketch.items.slice(3)).toEqual(
      ["inn-1", "inn-2"].map((id) => ({
        id,
        form: "shelter",
        floors: 2,
        uses: ["gather"],
        region: [1, 2, 10, 13],
        style: { period: 0.8, richness: 0, hue: 312 },
      })),
    );
    expect(sketch).toMatchObject({
      size: 17,
      cellSize: 1.75,
      relief: 4.5,
      vegetation: 0.3,
      rivers: 2,
      lakes: 1,
      style: { period: 0.8, richness: 0.58, hue: 312 },
    });
    expect(sketch.links.map((link) => link.distance)).toEqual([1, 1, 8]);
  });

  it("paints inclusive strokes, merging shared endpoints and retaining independent layers and hard zeroes", () => {
    const { samples } = read({
      size: 9,
      samples: [
        { layer: "water", at: [1, 0], lineTo: [3, 2] },
        { layer: "water", at: [3, 2], lineTo: [3, 3] },
        { layer: "clear", at: [3, 2] },
        { layer: "rock", at: [8, 8], fillTo: [7, 7], value: 0 },
      ],
    });
    expect(samples.filter((s) => s.layer === "water").map((s) => s.at)).toEqual([
      [1, 0],
      [2, 0],
      [2, 1],
      [3, 1],
      [3, 2],
      [3, 3],
    ]);
    expect(samples).toContainEqual({ layer: "clear", at: [3, 2], value: 1 });
    expect(samples.filter((s) => s.layer === "rock")).toEqual(
      [
        [7, 7],
        [8, 7],
        [7, 8],
        [8, 8],
      ].map((at) => ({ at, layer: "rock", value: 0 })),
    );
  });

  it("refuses unknown, conflicting or malformed requirements before returning form bytes", () => {
    for (const field of [
      null,
      [],
      { world: "mine" },
      { style: { hue: 361 } },
      { size: 4 },
      { rivers: 1.1 },
      { items: false },
      { items: ["constructor"] },
      { items: [{ form: "boat", height: 2 }] },
      { items: [{ form: "house", count: "2" }] },
      { items: [{ form: "rock", count: 1.1 }] },
      { items: [{ form: "lamp", id: "1bad" }] },
      { items: ["lamp", { form: "rock", id: "lamp-1" }] },
      { items: [{ form: "pad", uses: ["landing", "landing"] }] },
      { items: [{ form: "lamp", style: null }] },
      { items: [{ form: "lamp", region: [4, 2, 3, 5] }] },
      { items: ["work"], links: [{ from: "work-1", to: "missing", kind: "near" }] },
      { items: ["work"], links: [{ from: "work-1", to: "work-1", kind: "near" }] },
      {
        items: ["work", "rest"],
        links: [{ from: "work-1", to: "rest-1", kind: "servedBy", distance: 1 }],
      },
      { samples: null },
      { samples: [{ at: [2, 2], layer: "water", value: 0.3 }] },
      { samples: [{ at: [2, 2], layer: "lava" }] },
      { samples: [{ at: [2, 2], layer: "rock", opacity: 0.7 }] },
      { samples: [{ layer: "road", at: [2, 2], lineTo: [3, 3], fillTo: [4, 4] }] },
      {
        samples: [
          { layer: "water", at: [0, 0], lineTo: [2, 0] },
          { layer: "water", at: [1, 0], value: 0 },
        ],
      },
    ])
      expect(() => encode(field)).toThrow();
  });

  it("bounds arrays, repeated roles and total paint work before running expansion loops", () => {
    expect(read({ items: [{ form: "rock", count: 80 }] }).items).toHaveLength(80);
    expect(
      read({ samples: [{ layer: "forest", at: [0, 0], fillTo: [24, 24] }] }).samples,
    ).toHaveLength(625);
    for (const field of [
      { items: [{ form: "rock", count: Number.MAX_SAFE_INTEGER }] },
      { items: ["lamp", { form: "rock", count: 80 }] },
      { samples: [{ layer: "road", at: [0, 0], lineTo: [1e12, 2] }] },
      { size: 1e12, samples: [{ layer: "rock", at: [0, 0], fillTo: [1e12 - 1, 3] }] },
      {
        size: 48,
        samples: Array.from({ length: 2 }, () => ({
          layer: "forest",
          at: [0, 0],
          fillTo: [47, 47],
        })),
      },
      { links: Array.from({ length: 4097 }, () => ({})) },
      { items: [{ form: "rock", uses: ["x".repeat(1024 * 1024 + 1)] }] },
    ])
      expect(() => encode(field)).toThrow();
  });

  it("renames group members and link endpoints together, then releases the last named member", () => {
    const sketch = read({
      items: [
        { id: "lights", form: "light", amount: [1, 2], include: ["signed"] },
        { id: "signed", form: "lamp", region: [2, 3, 9, 9], style: { hue: 211 } },
        { id: "marker", form: "rock" },
      ],
      links: [
        { kind: "near", from: "marker", to: "signed", distance: 9 },
        { kind: "west", from: "signed", to: "marker" },
      ],
    });
    const member = sketch.items.find((i) => i.id === "signed");
    if (!member) throw Error("Missing named member");
    const renamed = editSketchObject(sketch, "signed", { ...member, id: "lantern" });
    expect(readSiteSketch(JSON.stringify(renamed))).toEqual(renamed);
    expect(renamed.items[0]?.include).toEqual(["lantern"]);
    expect(renamed.items[1]).toEqual({ ...member, id: "lantern" });
    expect(renamed.links.map((l) => [l.from, l.to])).toEqual([
      ["marker", "lantern"],
      ["lantern", "marker"],
    ]);
    const dropped = editSketchObject(renamed, "lantern");
    expect(dropped.links).toEqual([]);
    expect(dropped.items[0]).toEqual({ id: "lights", form: "light", amount: [1, 2] });
    const group = dropped.items[0];
    if (!group) throw Error("Missing group");
    const { amount, ...ordinary } = group;
    expect(amount).toEqual([1, 2]);
    expect(readSiteSketch(JSON.stringify({ ...dropped, items: [ordinary] })).items).toEqual([
      ordinary,
    ]);
  });

  it("round-trips group constraints, then restores a named member with its own footprint and finish", async () => {
    const field = {
      size: 17,
      cellSize: 2.75,
      limits: [{ form: "lamp", max: 2 }],
      features: [{ id: "glade", kind: "clearing", area: 3 }],
      items: [
        {
          id: "lights",
          form: "light",
          amount: [2, 2],
          include: ["signed"],
          region: [2, 2, 12, 12],
        },
        { id: "signed", form: "lamp", pin: [7, 7], region: [5, 5, 9, 9], style: { hue: 211 } },
      ],
    };
    const { result, journal, root, command, hash } = await submit(field, "623");
    // submit() intentionally exercises the original stock catalog. Recover
    // through that pin, not the newer installation shown on an empty form.
    const context = { seed: root.seed, identity: { world: root.world, timeline: root.timeline } };
    const { capability } = await resolvePlayerCatalog(root.catalog, context);
    const fields = await capability.editFields?.recover({ command, hash, ...context });
    const value = fields?.get("sketch");
    if (!value) throw Error("Missing editable sketch");
    const candidate = readSiteSketch(value);
    expect(candidate).toEqual(read(field));
    expect(canonicalJson(siteDraft(root, candidate))).toBe(command);
    expect(result).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, {
      head: journal.head(),
      batches: journal.batches(undefined, 100),
      receipts: journal.commandReceipts(undefined, 100),
    });
    const { plan, request } = await restoreSite(cold);
    expect(verifySite(request, plan)).toBe(true);
    expect(plan.placed).toHaveLength(2);
    expect(plan.placed.find((p) => p.id === "signed")).toMatchObject({
      form: "lamp",
      at: [7, 7],
      region: [5, 5, 9, 9],
      style: { hue: 211 },
    });
    expect(plan.placed.find((p) => p.id !== "signed")).toMatchObject({
      region: [2, 2, 12, 12],
      style: read({}).style,
    });
    expect(request.features).toEqual(field.features);
    expect(request.populations).toMatchObject([{ role: "lights", min: 2, max: 2 }]);
  });

  it("admits the empty Director baseline and commits only a flat surface", async () => {
    const { result, journal, hash } = await submit({}, "91");
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1, hash } });
    const { plan } = await restoreSite(journal);
    expect(plan.placed).toHaveLength(0);
    expect(plan.tiles).toHaveLength(25 * 25);
    expect(
      plan.tiles.every(
        (tile) => tile.y === 0 && !tile.water && !tile.road && !tile.vegetation && !tile.rock,
      ),
    ).toBe(true);
  });

  it("commits a named working table and verifies the physical contact with its assigned seat", async () => {
    const { result, journal, hash } = await submit(
      {
        size: 18,
        cellSize: 2.5,
        items: [
          { id: "idle", form: "table", count: 2 },
          { id: "archivist", form: "table", uses: ["work"], pin: [6, 6] },
          { id: "stool", form: "seat" },
        ],
        links: [{ from: "archivist", to: "stool", kind: "servedBy" }],
      },
      "827",
    );
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1, hash } });
    const { plan, request, edges } = await restoreSite(journal);
    expect(verifySite(request, plan)).toBe(true);
    expect(plan.placed).toHaveLength(4);
    expect(edges).toMatchObject([{ from: "site:archivist", to: "site:stool" }]);
    const desk = plan.placed.find((p) => p.id === "archivist");
    const seat = plan.placed.find((p) => p.id === "stool");
    if (!desk || !seat) throw Error("Missing authored work pair");
    expect(desk).toMatchObject({ at: [6, 6], joint: { peer: "stool" } });
    expect(seat.joint?.peer).toBe("archivist");
    const a = journal.read().asset(parseDurableId("site:archivist", ""))?.pose.position;
    const b = journal.read().asset(parseDurableId("site:stool", ""))?.pose.position;
    if (!a || !b) throw Error("Missing committed construction poses");
    expect(a[1]).toEqual(b[1]);
    expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeCloseTo(0.94);
    expect(plan.placed.filter((p) => p.id.startsWith("idle-")).every((p) => !p.joint)).toBe(true);
  });

  it("resolves abstract shelter, a storey requirement and both kinds of painted extent on another seed", async () => {
    const { result, journal } = await submit(
      {
        size: 15,
        cellSize: 3,
        style: { period: 0.8 },
        items: [
          { id: "refuge", form: "shelter", floors: 6, region: [4, 5, 6, 7], style: { hue: 211 } },
        ],
        samples: [
          { layer: "exclude", at: [2, 2], fillTo: [0, 0] },
          { layer: "water", at: [12, 3], lineTo: [12, 6] },
        ],
      },
      "1339",
    );
    expect(result.kind).toBe("Committed");
    const { plan, request } = await restoreSite(journal);
    expect(verifySite(request, plan)).toBe(true);
    expect(plan.placed).toMatchObject([
      {
        id: "refuge",
        form: "tower",
        floors: 6,
        at: [5, 6],
        width: 3,
        depth: 3,
        style: { period: 0.8, hue: 211 },
      },
    ]);
    for (let z = 0; z <= 2; z++)
      for (let x = 0; x <= 2; x++) expect(plan.tiles[z * plan.size + x]?.excluded).toBe(true);
    for (let z = 3; z <= 6; z++) expect(plan.tiles[z * plan.size + 12]?.water).toBe(true);
  });

  it("retains reversed service intent for the planner to reject without publishing a world", async () => {
    const { result, journal } = await submit(
      {
        items: ["work", "seat"],
        links: [{ from: "seat-1", to: "work-1", kind: "servedBy" }],
      },
      "827",
    );
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.head().revision).toBe(0);
  });
});

describe("vector scopes in the ordinary site request", () => {
  const zones = [
    {
      id: "bank",
      vertices: [
        [1, 1],
        [12, 1],
        [12, 5],
        [6, 5],
        [6, 12],
        [1, 12],
      ],
    },
    {
      id: "inner",
      vertices: [
        [3, 3],
        [8, 3],
        [8, 8],
        [3, 8],
      ],
    },
  ];
  const courses = [
    {
      id: "bend",
      layer: "water",
      vertices: [
        [14, 0],
        [14, 11],
        [16, 11],
        [16, 17],
      ],
    },
  ];

  it("intersects nested regions, a population and sparse exceptions, round trips signed geometry and cold recovers", async () => {
    const field = {
      size: 18,
      cellSize: 2.7,
      zones,
      courses,
      style: { hue: 43 },
      samples: [{ layer: "forest", value: 0.6, at: [1, 14] }],
      items: [
        {
          id: "lights",
          form: "light",
          amount: [2, 2],
          zones: ["inner", "bank"],
          include: ["focal"],
        },
        { id: "focal", form: "lamp", pin: [3, 4], style: { hue: 143 } },
      ],
    };
    const { result, journal, root, command, hash } = await submit(field, "4062");
    expect(result).toMatchObject({ kind: "Committed" });
    const context = { seed: root.seed, identity: { world: root.world, timeline: root.timeline } };
    const { capability } = await resolvePlayerCatalog(root.catalog, context);
    const editable = await capability.editFields?.recover({ command, hash, ...context });
    const sketch = readSiteSketch(editable?.get("sketch") ?? "{}");
    expect(sketch).toEqual(read(field));
    expect(canonicalJson(siteDraft(root, sketch))).toBe(command);
    const summary = sitePromptField.summary(encode(field));
    expect(summary).toMatchObject({
      Regions: "bank · lights; inner · lights",
      Courses: "bend · Water · 4 vertices",
    });
    const cold = WorldJournal.recover(root, {
      head: journal.head(),
      batches: journal.batches(undefined, 100),
      receipts: journal.commandReceipts(undefined, 100),
    });
    const { plan, request } = await restoreSite(cold);
    expect(verifySite(request, plan)).toBe(true);
    expect(plan.placed).toHaveLength(2);
    // This oracle is a union of rectangles, independent of the polygon parity algorithm.
    for (const {
      at: [x, z],
      style,
      id,
    } of plan.placed) {
      expect(x >= 3 && x < 8 && z >= 3 && z < 8 && (z < 5 || x < 6)).toBe(true);
      expect(style.hue).toBe(id === "focal" ? 143 : 43);
    }
    for (let z = 0; z < 18; z++) expect(plan.tiles[18 * z + (z <= 11 ? 14 : 16)]?.water).toBe(true);
    expect(plan.tiles[11 * 18 + 15]?.water).toBe(true);
    expect(plan.tiles[14 * 18 + 1]?.vegetation).toBeCloseTo(0.6);
  });

  it("keeps a free multi-cell shelter inside a concave footprint, not inside its envelope", async () => {
    const { result, journal } = await submit(
      {
        size: 18,
        cellSize: 3,
        zones,
        items: [{ id: "hostel", form: "shelter", zones: ["bank"], floors: 6 }],
      },
      "4063",
    );
    expect(result).toMatchObject({ kind: "Committed" });
    const { plan } = await restoreSite(journal);
    const house = plan.placed[0];
    if (!house) throw Error("No shelter");
    expect(house).toMatchObject({ width: 3, depth: 3 });
    for (let z = house.at[1] - 1; z <= house.at[1] + 1; z++)
      for (let x = house.at[0] - 1; x <= house.at[0] + 1; x++)
        expect(x >= 1 && x < 12 && z >= 1 && z < 12 && (z < 5 || x < 6)).toBe(true);
  });

  it("never publishes a conflicting hard pin, course or footprint corner", async () => {
    for (const field of [
      { zones, items: [{ form: "light", zones: ["inner", "bank"], pin: [7, 6] }] },
      { courses, samples: [{ layer: "water", value: 0, at: [14, 5] }] },
      { zones, items: [{ form: "tower", zones: ["bank"], pin: [5, 4] }] },
    ]) {
      const { result, journal } = await submit({ size: 18, ...field }, "4064");
      expect(result.kind).toBe("Unresolved");
      expect(journal.head().revision).toBe(0);
    }
  });

  it("rejects duplicate, unbounded, self-crossing and unbound vector intent before authoring", () => {
    for (const field of [
      { zones: [...zones, ...zones] },
      { courses: [...courses, ...courses] },
      {
        zones: [
          {
            id: "crossing",
            vertices: [
              [1, 1],
              [6, 6],
              [6, 1],
              [1, 6],
            ],
          },
        ],
      },
      {
        zones: [
          {
            id: "bad",
            vertices: [
              [1, 1],
              [6, 6],
            ],
          },
        ],
      },
      {
        zones: [
          {
            id: "x".repeat(121),
            vertices: [
              [1, 1],
              [6, 6],
              [1, 6],
            ],
          },
        ],
      },
      {
        courses: [
          {
            id: "edge",
            layer: "water",
            vertices: [
              [1, 1],
              [25, 1],
            ],
          },
        ],
      },
      {
        courses: [
          {
            id: "loop",
            layer: "road",
            vertices: [
              [1, 1],
              [1, 1],
            ],
          },
        ],
      },
      {
        courses: [
          {
            id: "bad",
            layer: "forest",
            vertices: [
              [1, 1],
              [2, 2],
            ],
          },
        ],
      },
      { zones, items: [{ form: "trade", zones: ["missing"] }] },
      { zones, items: [{ form: "trade", zones: ["bank", "bank"] }] },
    ])
      expect(() => encode(field)).toThrow();
  });
});
