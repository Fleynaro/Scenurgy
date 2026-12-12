import { describe, expect, it } from "vitest";
import {
  GenerationGateway,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { solveSite, type SiteRequest, type SiteSketch } from "@scenurgy/settlement-pack";
import { checkDistricts, type FrontageZone } from "@scenurgy/settlement-pack/frontier";
import {
  siteDraft,
  siteAuthority,
  siteGeneration,
  installSiteProviders,
  installedSite,
  regionalSitePack,
  habitatSitePack,
  restoreSite,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { packetHash, siteReply } from "../../../apps/client/compute/site/packet";

const street: FrontageZone = {
  id: "west",
  type: "site:Shelter",
  min: [-64, -8],
  end: [-2, 15],
  count: [2, 4],
  floors: [2, 3],
};
const far: FrontageZone = {
  ...street,
  id: "far",
  type: "site:House",
  min: [1_000_002, -8],
  end: [1_000_064, 15],
  style: { period: 0.96, richness: 0.75, hue: 271 },
};
const sketch: SiteSketch = {
  size: 15,
  cellSize: 3.8,
  style: { hue: 70, period: 0.33, richness: 0.73 },
  rivers: 0,
  lakes: 0,
  relief: 1.4,
  vegetation: 0.46,
  links: [],
  samples: [],
  courses: [
    {
      id: "toHarbour",
      layer: "road",
      vertices: [
        [0, 2],
        [14, 2],
      ],
    },
  ],
  items: [{ id: "marker", form: "lamp", pin: [7, 12] }],
  frontages: [street, far],
};
function setup(kit: SiteInstallation, s: SiteSketch = sketch) {
  const root = {
    world: parseDurableId("world:regional", ""),
    timeline: parseDurableId("branch:local", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(127),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const draft = siteDraft(root, s);
  return { root, journal: new WorldJournal(root), draft };
}
async function operate(kit: SiteInstallation, request: SiteRequest, signal: AbortSignal) {
  const telemetry = new Telemetry("test.regional", false),
    span = telemetry.start("plan");
  const packet = new TextEncoder().encode(
    canonicalJson({ op: "plan", request, catalog: kit.metadata.lock }),
  ).buffer;
  const result = await executeSiteWork(
    {
      kind: "site.work",
      version: 1,
      packet,
      hash: await packetHash(packet),
      trace: telemetry.inject(span),
    },
    telemetry,
    signal,
    kit,
  );
  return siteReply(structuredClone(result.output.value));
}

describe("regional frontage obligations inside a real World action", () => {
  it("commits separate signed recipes via production work and verifies them after cold replay", async () => {
    const kit = await installSiteProviders([regionalSitePack]);
    const { root, journal, draft } = setup(kit);
    expect(draft.scope.min).toEqual([-64 * 3.8, -64, -8 * 3.8]);
    expect(draft.scope.max).toEqual([far.end[0] * 3.8, 256, 15 * 3.8]);
    const host = await siteGeneration(journal, (r, s) => operate(kit, r, s), { installation: kit });
    const result = await host.handle(canonicalJson(draft), new AbortController().signal);
    expect(result.kind, canonicalJson(result).slice(0, 440)).toBe("Committed");
    const record = await restoreSite(journal, undefined, kit);
    const { request, plan } = record;
    expect(request.frontages).toEqual(sketch.frontages);
    expect(plan.tiles).toHaveLength(225);
    expect(plan.placed.map((p) => p.id)).toEqual(["marker"]);
    expect(plan.placed[0]?.at).toEqual([7, 12]);
    expect(record.decisions).toHaveLength(1);
    const plots = plan.districts;
    if (!plots) throw Error("no frontage");
    for (const zone of [street, far]) {
      const entries = plots.filter((p) => p.zone === zone.id);
      expect(entries.length).toBeGreaterThanOrEqual(2);
      expect(entries.length).toBeLessThanOrEqual(4);
      for (const { item, front } of entries) {
        expect(item.floors).toBeGreaterThanOrEqual(2);
        expect(item.floors).toBeLessThanOrEqual(3);
        expect(item.style).toEqual(zone.style ?? sketch.style);
        expect(front[0]).toBeGreaterThanOrEqual(zone.min[0]);
        expect(front[0]).toBeLessThan(zone.end[0]);
        expect(item.id.startsWith("frontage:" + zone.id + ":")).toBe(true);
        if (zone === far) expect(item.form).toBe("house");
      }
    }
    const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
    expect(await restoreSite(cold, undefined, kit)).toEqual(record);
    expect(journal.head().revision).toBe(1);
    expect(checkDistricts(request, plan, await installedSite())).toBe(false);
    expect(checkDistricts(request, { ...plan, districts: [] }, kit)).toBe(false);
  });
  it("does not turn unrequested details or an incomplete local worker witness into a commitment", async () => {
    const kit = await installSiteProviders([regionalSitePack]);
    for (const withZones of [true, false]) {
      const { journal, draft } = setup(kit, withZones ? sketch : { ...sketch, frontages: [] });
      let served = 0;
      const host = await siteGeneration(
        journal,
        (r) => {
          const base = solveSite(r, { stock: kit.stock });
          expect(base.kind).toBe("Witness");
          served++;
          return Promise.resolve(
            withZones || base.kind !== "Witness"
              ? base
              : { ...base, plan: { ...base.plan, districts: [] } },
          );
        },
        { installation: kit },
      );
      expect((await host.handle(canonicalJson(draft), new AbortController().signal)).kind).toBe(
        "Unresolved",
      );
      expect(served).toBeGreaterThan(0);
      expect(journal.head().revision).toBe(0);
    }
  });
  it("refuses contradictory boxes, blocked boundaries, unsupported types and impossible levels atomically", async () => {
    const kit = await installSiteProviders([regionalSitePack]);
    const variants: SiteSketch[] = [
      { ...sketch, frontages: [street, { ...street, id: "overlap" }] },
      { ...sketch, frontages: [{ ...street, end: [3, 10] }] },
      { ...sketch, frontages: [{ ...street, type: "site:UnknownThing" }] },
      { ...sketch, frontages: [{ ...street, floors: [11, 12], type: "site:House" }] },
      { ...sketch, frontages: [{ ...street, min: [-64, 50], end: [-2, 61] }] },
      { ...sketch, frontages: [{ ...street, min: [-64.02, -1] }] },
      { ...sketch, courses: [] },
      { ...sketch, limits: [{ form: "shelter", max: 1 }] },
    ];
    for (const variant of variants) {
      const { journal, draft } = setup(kit, variant);
      const host = await siteGeneration(journal, undefined, { installation: kit });
      const outcome = await host.handle(canonicalJson(draft), new AbortController().signal);
      expect(outcome.kind).toBe("Unresolved");
      expect(journal.head().revision).toBe(0);
    }
  });
});

it("keeps ordinary density, placements and byte-exact local terrain independent of signed sparse order and calls", async () => {
  const kit = await installSiteProviders([regionalSitePack]);
  async function create(frontages: readonly FrontageZone[], reverse = false) {
    const { journal, draft } = setup(kit, {
      ...sketch,
      items: [{ id: "light", form: "lamp", amount: [2, 2], density: [5, 8] }],
      frontages,
    });
    const command = reverse ? { ...draft, constraints: [...draft.constraints].reverse() } : draft;
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const result = await host.handle(canonicalJson(command), new AbortController().signal);
    expect(result.kind).toBe("Committed");
    return restoreSite(journal, undefined, kit);
  }
  const ordinary = await create([]);
  const signed = await create([street, far]);
  const reordered = await create([far, street], true);
  const { districts, ...local } = signed.plan;
  expect(districts?.length).toBeGreaterThanOrEqual(4);
  expect(local.placed).toHaveLength(2);
  expect(canonicalJson(local)).toBe(canonicalJson(ordinary.plan));
  expect(canonicalJson(signed.plan)).toBe(canonicalJson(reordered.plan));
  expect(signed.decisions).toEqual(ordinary.decisions);
  expect(ordinary.plan).not.toHaveProperty("districts");
});

it("requires the separately installed grant, exact scope and closed references even with a valid charter lock", async () => {
  const kit = await installSiteProviders([regionalSitePack]);
  const { root, journal, draft } = setup(kit);
  const denial = new GenerationGateway(kit.metadata, siteAuthority(root));
  await expect(denial.admit(canonicalJson(draft))).rejects.toThrow();
  const historical = await installedSite();
  expect(siteAuthority(root, historical).scope).toEqual(siteAuthority(root).scope);
  const nominal = await installSiteProviders([{ ...regionalSitePack }]);
  expect(nominal.metadata.lock).toBe(root.catalog);
  expect(siteAuthority(root, nominal).scope).toEqual(siteAuthority(root).scope);
  const host = await siteGeneration(journal, undefined, { installation: kit });
  let serial = 0;
  for (const command of [
    { ...draft, scope: { ...draft.scope, max: [draft.scope.max[0] + 1, 256, draft.scope.max[2]] } },
    { ...draft, constraints: draft.constraints.filter((c) => c.id !== "frontage0") },
    { ...draft, constraints: draft.constraints.filter((c) => c.id !== "surveySide") },
  ]) {
    expect(
      (
        await host.handle(
          canonicalJson({ ...command, commandId: "site:invalid" + String(++serial) }),
          new AbortController().signal,
        )
      ).kind,
    ).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
});

it("keeps measured habitat independent from the placement charter under both installation orders", async () => {
  const kit = await installSiteProviders([habitatSitePack, regionalSitePack]);
  const reverse = await installSiteProviders([regionalSitePack, habitatSitePack]);
  const habitat = await installSiteProviders([habitatSitePack]);
  expect(kit.metadata.lock).toBe(reverse.metadata.lock);
  expect(kit.metadata.lock).not.toBe(habitat.metadata.lock);
  expect(kit.stock.landscape?.provider).toBe("habitat:basin");
  expect(habitat.regional).toBeUndefined();
  const { root, journal, draft } = setup(kit);
  const host = await siteGeneration(journal, (r, s) => operate(reverse, r, s), {
    installation: kit,
  });
  expect((await host.handle(canonicalJson(draft), new AbortController().signal)).kind).toBe(
    "Committed",
  );
  const record = await restoreSite(
    WorldJournal.recover(root, journal.captureRootCheckpoint()),
    undefined,
    reverse,
  );
  const local = solveSite(record.request, { stock: habitat.stock });
  if (local.kind !== "Witness") throw Error(local.detail);
  const { districts, ...original } = record.plan;
  expect(districts?.length).toBeGreaterThanOrEqual(4);
  expect(canonicalJson(original)).toBe(canonicalJson(local.plan));
  expect(checkDistricts(record.request, record.plan, reverse)).toBe(true);
  expect(checkDistricts(record.request, record.plan, habitat)).toBe(false);
});
