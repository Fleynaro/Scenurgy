import { describe, expect, it } from "vitest";
import { ContractFault } from "@scenurgy/contracts";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { parseWorldAnswer } from "@scenurgy/world-host/director-translation";
import {
  worldMessages,
  validateWorldRequest,
} from "../../../../apps/world-host/director-translation/world-prompt";
import { playerCapabilities } from "../../../../apps/client/player/capabilities/registry";
import { promptWorld } from "../../../../apps/client/player/prompt-world";

function type(id: string) {
  const capability = playerCapabilities.find((c) => c.id === id);
  if (!capability) throw Error("Missing installation");
  return capability;
}
const description = "Теплая комната 🌲";
// A production installation can choose a linked subtype instead of the stock house.
function servesAsHouse(form: string, kit: SiteInstallation) {
  const offer = kit.stock.form(form);
  return !!offer && kit.metadata.isSubtype(offer.type, "site:House");
}
function run(
  id: string,
  scope: "auto" | "selected" | "director",
  responses: readonly unknown[],
  inputs: string[] = [],
  prompt = description,
) {
  return promptWorld(
    prompt,
    "9810015",
    scope,
    playerCapabilities,
    type(id),
    {
      translate(input) {
        validateWorldRequest(JSON.parse(input));
        const reply = responses[inputs.length];
        inputs.push(input);
        return Promise.resolve(typeof reply === "string" ? reply : JSON.stringify(reply));
      },
    },
    new AbortController().signal,
  );
}
function form(type: string, values: Record<string, unknown>) {
  return { kind: "form", type, values, assumptions: ["Defaults for unspecified dimensions."] };
}
const intent = {
  entities: [
    { id: "desk", type: "interior:Table", reuse: "new" },
    { id: "guest", type: "interior:Chair", reuse: "new" },
  ],
  constraints: [{ id: "team", op: "layout:assigned", args: [{ ref: "desk" }, { ref: "guest" }] }],
  rules: [
    {
      id: "local:finish",
      match: {
        type: "interior:Chair",
        as: "person",
        within: { ref: "desk" },
        via: "layout:assigned",
      },
      derive: [{ id: "material", op: "layout:wood", args: [{ var: "person" }, "walnut"] }],
    },
  ],
  overrides: [
    {
      id: "exception",
      rule: "layout:service",
      effect: "orientation",
      selector: { ref: "guest" },
      replacement: {
        id: "away",
        op: "layout:facesAway",
        args: [{ ref: "desk" }, { ref: "guest" }],
      },
    },
  ],
};
const director = { kind: "intent", intent, assumptions: [] };
describe("description to editable World requirements", () => {
  it.each([
    { id: "terrain", values: { "world-relief": "1.45", "world-relief-unit": "m" } },
    { id: "terrain-portal", values: { "portal-width": 3, "portal-headroom": 3 } },
    { id: "furnishing", values: { "seat-count": 2, wood: "walnut", orientation: "Face away" } },
    {
      id: "site",
      values: {
        sketch: {
          items: [{ id: "oaks", form: "tree", count: 2 }],
          samples: [{ layer: "road", at: [2, 3], lineTo: [2, 6] }],
        },
      },
    },
  ])(
    "selects $id from every installed form, preserving the ordinary gateway hash",
    async ({ id, values }) => {
      const inputs: string[] = [];
      const result = await run("terrain", "auto", [form(id, values)], inputs);
      expect(inputs).toHaveLength(1);
      const input = inputs[0] ?? "";
      const messages = worldMessages(input);
      expect(messages.map((m) => m.role)).toEqual(["system", "user"]);
      const packed = JSON.stringify(messages);
      for (const c of playerCapabilities) expect(packed).toContain(c.title);
      expect(packed).not.toMatch(/9810015|player:|\$defs|commandId|wayhouse|authorization/i);
      expect(packed.length).toBeLessThan(10000);
      if (result.kind !== "offer" || !result.values) throw Error("No editable offer");
      expect(result.capability.id).toBe(id);
      expect(result.intent).not.toContain("9810015");
      const baseline = await result.capability.author(
        "9810015",
        result.request.identity.world.slice("player:world-".length),
        result.values,
      );
      expect(result.request.hash).toBe(baseline.hash);
      expect(result.request.command).not.toContain("wayhouse");
    },
  );
  it("sends only one selected form and can hand off to the full grammar exactly once", async () => {
    const inputs: string[] = [];
    const result = await run(
      "furnishing",
      "selected",
      [{ kind: "catalog", type: "furnishing" }, director],
      inputs,
    );
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).not.toContain("World composer");
    const full = worldMessages(inputs[1] ?? "")
      .map((m) => m.content)
      .join("\n");
    expect(full).toContain("layout:service");
    expect(full).toContain("replaceable");
    expect(full).toContain("layout:seatedWork");
    expect(full).toContain("Provide a surface for seated work");
    expect(full).toContain('"policy":[["layout:seatedWork"]');
    expect(full).toContain('["orientation","default",true]');
    expect(full).not.toMatch(
      /asset-packs|inspection\.ts|site:supply|joineryChair|access:spanObservedWater/,
    );
    expect(full).toContain("match");
    expect(full).toContain("replacement");
    expect(full).not.toMatch(/player:|9810015|\$defs|commandId|continuity/);
    if (result.kind !== "offer") throw Error("Expected admitted intent");
    expect(result.values).toBeUndefined();
    expect(JSON.parse(result.intent)).toMatchObject(intent);
    expect(result.request.command).not.toContain("seat1");
    expect(result.request.seed).toBe("9810015");
  });
  it("publishes the complete spatial vocabulary and compact structural grammar for explicit Director mode", async () => {
    const inputs: string[] = [];
    const result = await run(
      "site",
      "director",
      [{ kind: "clarification", message: "Где нужен мост?" }],
      inputs,
    );
    expect(result).toMatchObject({ kind: "diagnosis", reason: "clarification" });
    expect(inputs).toHaveLength(1);
    const messages = worldMessages(inputs[0] ?? "");
    const content = messages.map((m) => m.content).join("\n");
    for (const word of [
      "site:at",
      "site:course",
      "site:paint",
      "site:network",
      "site:servedBy",
      "site:provide.explore",
      "district:cross",
      "hollow:Subterranean",
      "built:Housing",
      "move:Rail",
      "move:Road",
      "site:use.rest",
      "graph",
      "field",
      "region",
      "volume",
      "path",
      "point",
      "tier",
      "weight",
      "commitmentGroup",
      "membersOf",
    ])
      expect(content).toContain(word);
    expect(content).not.toMatch(/wayhouse|player:|\$defs|frame":|9810015/);
    expect(content).toContain("Gathering requires a place to rest");
    expect(content).toContain('["site:use.gather"],["site:Gather","site:Rest"],["site:servedBy"]');
    expect(content).not.toMatch(/asset-packs|layout:provideSurface|site:build\./);
    expect(content.length).toBeLessThan(21000);
  });
  it("does not drop operation IDs, informative labels or notes when packing a large vocabulary", () => {
    const shared = "Apply all district exclusions before selecting a route.";
    const symbols = [
      { id: "newPack:walkTo", kind: "operation", label: "Walk to", usage: shared },
      { id: "newPack:keepDry", kind: "operation", label: "В обход воды", usage: shared },
      { id: "newPack:Common", kind: "type", label: "Common" },
      { id: "newPack:Except", kind: "type", label: "Except in winter" },
    ];
    const messages = worldMessages(
      JSON.stringify({
        kind: "director",
        prompt: "A path outside the wet zone.",
        setting: "Site",
        lock: "test",
        draft: "{}",
        symbols,
      }),
    );
    expect(JSON.parse(messages[1]?.content ?? "")).toMatchObject({
      notes: [shared],
      rows: {
        operation: [
          ["newPack:walkTo", { n: 0 }],
          ["newPack:keepDry", "В обход воды", { n: 0 }],
        ],
        type: [["newPack:Common"], ["newPack:Except", "Except in winter"]],
      },
    });
  });
  it("keeps host authority out of both response types and rejects invalid and unoffered controls", async () => {
    const lookup = { kind: "catalog", type: "terrain" };
    for (const reply of [
      form("terrain", { unknown: true }),
      form("site", { sketch: {} }),
      form("terrain", { "world-relief-unit": "km" }),
      form("terrain", { "world-relief": true }),
      { ...form("terrain", { "world-relief": 3 }), seed: "44" },
      { kind: "catalog", type: "site" },
      { kind: "unsupported", message: "No", values: {} },
      director,
    ])
      await expect(run("terrain", "selected", [reply])).rejects.toBeInstanceOf(ContractFault);
    for (const extra of [
      { seed: 14 },
      { catalog: "x" },
      { world: "x" },
      { commit: { allowPartial: true } },
      { entities: [{ worldRef: "other" }] },
    ])
      await expect(
        run("furnishing", "director", [{ ...director, intent: { ...intent, ...extra } }]),
      ).rejects.toBeInstanceOf(ContractFault);
    await expect(run("terrain", "selected", [lookup, lookup])).rejects.toBeInstanceOf(
      ContractFault,
    );
    expect(() => parseWorldAnswer('{"kind":"form","kind":"catalog","type":"site"}')).toThrow();
    expect(() => {
      validateWorldRequest({ kind: "world", forms: {}, prompt: "abc", endpoint: "local" });
    }).toThrow();
  });
  it("re-admits exact Director decimals, preserving strength and rejecting foreign operations", async () => {
    const description = {
      entities: [
        { id: "region", type: "nature:Terrain", design: "nature:upland-v1", reuse: "new" },
      ],
      constraints: [
        {
          id: "r",
          op: "nature:reliefAtLeast",
          args: [{ ref: "region" }, { value: 1.5, unit: "m" }],
          strength: "soft",
          tier: 1,
          weight: 3,
        },
      ],
    };
    const raw = JSON.stringify({ ...director, intent: description }).replace(
      "1.5",
      "1.50000000000000001",
    );
    const result = await run("terrain", "director", [raw]);
    if (result.kind !== "offer") throw Error("No Director result");
    expect(result.request.command).toContain("1.50000000000000001");
    expect(result.intent).toContain('"strength":"soft"');
    await expect(
      run("terrain", "director", [raw.replace("nature:reliefAtLeast", "ghost:unknown")]),
    ).rejects.toBeInstanceOf(ContractFault);
  });
});

it("keeps the wire-array limit on model output while displaying a larger admitted local paint expansion", async () => {
  const result = await run("site", "selected", [
    form("site", {
      sketch: {
        size: 21,
        items: [
          { form: "well", id: "center", pin: [10, 10] },
          { form: "house", count: 3 },
        ],
        links: [{ kind: "connect", from: "center", to: "house-1" }],
        samples: [
          { layer: "water", at: [0, 3], lineTo: [20, 3] },
          { layer: "water", at: [0, 5], fillTo: [20, 20], value: 0 },
          { layer: "forest", at: [0, 16], fillTo: [20, 20], value: 0.85 },
        ],
      },
    }),
  ]);
  if (result.kind !== "offer") throw Error("Missing large form");
  expect(result.summary).toMatchObject({ "Requested objects and uses": "Well × 1 · House × 3" });
  expect(result.intent).toContain("[20,20,0]");
  expect(() =>
    parseWorldAnswer(
      JSON.stringify(form("site", { sketch: { items: Array<string>(257).fill("well") } })),
    ),
  ).toThrow("Array item budget exceeded");
  const { WorldJournal } = await import("@scenurgy/world");
  const { restoreSite } = await import("@scenurgy/settlement-pack/specialists");
  const { installedWorldGeneration } = await import(
    "../../../../apps/client/composition/installed"
  );
  const { siteForLock } = await import("../../../../apps/client/composition/site-installation");
  const journal = new WorldJournal(await result.capability.genesis(result.request));
  const gateway = await installedWorldGeneration();
  expect(journal.head().revision).toBe(0);
  const built = await gateway.handle(journal, result.request.command, new AbortController().signal);
  expect(built.kind).toBe("Committed");
  const kit = await siteForLock(journal.head().catalog);
  const { plan } = await restoreSite(journal, undefined, kit);
  expect(plan.tiles.filter((t) => t.water)).toHaveLength(21);
  expect(plan.placed).toHaveLength(4);
  expect(plan.placed.filter((p) => p.form === "well")).toHaveLength(1);
  expect(plan.placed.filter((p) => servesAsHouse(p.form, kit))).toHaveLength(3);
});

it("leaves sparse housing free and preserves density through typed translation and measured placement", async () => {
  const sparse = await run(
    "site",
    "selected",
    [form("site", { sketch: { items: [{ form: "house", amount: [2, 2] }] } })],
    [],
    "Только два дома в поле.",
  );
  if (sparse.kind !== "offer") throw Error("Missing site");
  expect(sparse.intent).not.toContain("site:at");
  const { WorldJournal } = await import("@scenurgy/world");
  const { restoreSite } = await import("@scenurgy/settlement-pack/specialists");
  const { installedWorldGeneration } = await import(
    "../../../../apps/client/composition/installed"
  );
  const { siteForLock } = await import("../../../../apps/client/composition/site-installation");
  const journal = new WorldJournal(await sparse.capability.genesis(sparse.request));
  const gateway = await installedWorldGeneration();
  expect(
    (await gateway.handle(journal, sparse.request.command, new AbortController().signal)).kind,
  ).toBe("Committed");
  const kit = await siteForLock(journal.head().catalog);
  const sparsePlan = (await restoreSite(journal, undefined, kit)).plan;
  expect(sparsePlan.placed).toHaveLength(2);
  expect(sparsePlan.placed.every((item) => servesAsHouse(item.form, kit))).toBe(true);

  const inputs: string[] = [];
  const district = await run(
    "site",
    "selected",
    [
      form("site", {
        sketch: { size: 20, cellSize: 5, items: [{ form: "house", density: [12, 18] }] },
      }),
    ],
    inputs,
    "Район с плотностью от 12 до 18 домов на гектар.",
  );
  if (district.kind !== "offer") throw Error("Missing density proposal");
  expect(district.intent).toContain("site:density");
  expect(district.intent).not.toContain("site:count");
  for (const word of [
    "features[]",
    "river",
    "coverage",
    "density",
    "limits",
    "include",
    "terrain[]",
  ])
    expect(inputs[0]).toContain(word);
  const area = new WorldJournal(await district.capability.genesis(district.request));
  const site = await installedWorldGeneration();
  expect(
    (await site.handle(area, district.request.command, new AbortController().signal)).kind,
  ).toBe("Committed");
  const areaKit = await siteForLock(area.head().catalog);
  const houses = (await restoreSite(area, undefined, areaKit)).plan.placed;
  expect(houses.length).toBeGreaterThanOrEqual(12);
  expect(houses.length).toBeLessThanOrEqual(18);
  expect(houses.every((h) => servesAsHouse(h.form, areaKit))).toBe(true);
});

it("exposes aggregate and terrain operations even on a genuine unsupported follow-up", async () => {
  const inputs: string[] = [];
  const result = await run(
    "site",
    "selected",
    [
      { kind: "catalog", type: "site" },
      { kind: "unsupported", message: "Нет расчёта автомобильного трафика по часам." },
    ],
    inputs,
    "Район с расчётом автомобильного трафика по часам.",
  );
  expect(result).toMatchObject({ kind: "diagnosis", reason: "unsupported" });
  expect(inputs).toHaveLength(2);
  for (const input of inputs) {
    expect(worldMessages(input)[0]?.content).toContain("Preserve ranges, densities");
    expect(input).toContain("по часам");
  }
  for (const op of [
    "site:feature",
    "site:by",
    "site:within",
    "site:coverage",
    "site:limit",
    "site:density",
    "site:count",
  ])
    expect(inputs[1]).toContain(op);
});

it("rejects unadvertised, empty or duplicate extensions before the second provider call", async () => {
  for (const packs of [["unknown"], [], ["policy", "policy"], [false], "policy"]) {
    const inputs: string[] = [];
    await expect(
      run("site", "selected", [{ kind: "catalog", type: "site", packs }], inputs),
    ).rejects.toBeInstanceOf(ContractFault);
    expect(inputs).toHaveLength(1);
  }
});
