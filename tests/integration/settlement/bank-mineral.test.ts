import { surveyPigment } from "./survey-pigment";
import { assert, expect, it } from "vitest";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  solveSite,
  buildSiteGeometry,
  type SiteRequest,
  type SiteSketch,
  type Cell,
  type SiteSample,
} from "@scenurgy/settlement-pack";
import {
  shoreSitePack,
  rootedSitePack,
  restoreSite,
  installSiteProviders,
  cavernSitePack,
  karstSitePack,
  cleftSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { compare, minerals } from "./mineral-read";
import { bankProbes, nativeBanks, neighbourhood } from "./bank-read";
import { signedWindow } from "./runnel-window";
import {
  planSiteFrontier,
  buildFrontierBlock,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import { fingerprint } from "./wet-rim";
type Trial = Awaited<ReturnType<typeof survey>>;

/** @param turned - Reorient the terminals and change world scale.
 * @returns One unconstrained interior channel with a neighbouring scree
 * demand. No authored stone counts, shell geometry or chosen sites. */
function pressure(turned: boolean): SiteSketch {
  const n = 28,
    at = (u: number, v: number): Cell => (turned ? [v, u] : [u, v]);
  const samples: SiteSample[] = [];
  for (let i = 0; i < n; i++) {
    for (const j of [0, n - 1]) {
      samples.push({ at: at(i, j), layer: "water", value: 0 });
      if (i !== 0 && i !== n - 1 && i !== 13)
        samples.push({ at: at(j, i), layer: "water", value: 0 });
    }
  }
  samples.push(
    { at: at(6, 23), layer: "height", value: 0.82 },
    { at: at(18, 7), layer: "height", value: 0.87 },
  );
  return {
    size: n,
    cellSize: turned ? 3.375 : 4.75,
    relief: 35.5,
    style: { period: turned ? 0.12 : 0.85, hue: 18, richness: 0.6 },
    vegetation: 0.16,
    rivers: 0,
    lakes: 0,
    features: [
      { id: "head", kind: "river" },
      { id: "slate", kind: "rock", area: 52, near: { feature: "head", distance: 2 } },
    ],
    items: [],
    links: [],
    samples,
  };
}

/** @param next - Restored field. @param old - Same survey with previous stock.
 * @returns Independent seam and LOD receipts over a remote outlet. */
async function field(next: Trial, old: Trial) {
  const source = (t: Trial) => planSiteFrontier(t.request, t.plan, t.kit.stock, t.kit);
  const prior = source(old),
    live = source(next);
  assert(live.kind === "Planned" && prior.kind === "Planned");
  const port = live.ports.find((p) => p.kind === "river");
  assert(port);
  const centre = (i: 0 | 1) => Math.floor((port.at[i] + port.out[i] * 137729) / frontierSide);
  const pitch = next.plan.cellSize;
  let fitted = 0,
    acrossX = 0,
    acrossZ = 0;
  const data = await signedWindow(next, old, (near, far, archive, contacts, ring) => {
    const inspect = bankProbes([...near, ...ring], pitch);
    for (let i = 24; i >= 0; --i) {
      const at: Cell = [centre(0) + (i % 5) - 2, centre(1) + Math.floor(i / 5) - 2];
      const upper = near[i],
        lower = far[i],
        before = archive[i],
        contactsAt = contacts[i];
      const low = buildFrontierBlock(prior, at, "far").geometry;
      const reread = buildFrontierBlock(live, at, "near").geometry;
      assert(upper && lower && contactsAt && before && low && reread);
      expect(fingerprint(reread)).toBe(fingerprint(upper.mesh));
      for (const { x, z } of inspect(upper, lower.mesh, before, low, contactsAt)) {
        if (x < -3.5 * pitch) acrossX++;
        if (z < -3.5 * pitch) acrossZ++;
        fitted++;
      }
    }
  });
  expect(data.added).toBe(0);
  expect(fitted).toBeGreaterThan(4);
  expect(acrossX + acrossZ).toBeGreaterThan(0);
  return { fitted, acrossX, acrossZ, ...data };
}

it.each([
  {
    seed: 231647,
    turned: false,
    near: "6857aa0a1a5ec111a9ec4dafd94602d84b8b669411d929e297e8cccf04c3aa1b:c7aec087a7615a242da7735986aabe0afa23b85e19daaf7c4e5831a307c005a1",
    far: "e723fb08b93a5f7952f906186746b1acfb0ffac37c625689522e708387568f48:91f68707cf1f777db973f0f4b1f660832345d93db4092cd13d9491a54f11755a",
    contact: "68ab703c6588011e4541ad7920a72b36d01216df99841989732d3beaa28733ff",
  },
  {
    seed: 176639,
    turned: true,
    near: "eb5d86b09a5ae84540627f7858cc6c43f04e7bb6b26b88e64cd525bdd498dcd2:01ae0e92c9a7f9aeb2f0bf43ec0ed31ee9f55f306632e69b02d21ece472d1c9e",
    far: "a1221b460b15cc410fc19d337bccd7af0f6b53ffd31a5c67601fd95b391f09f1:3fc0682f767a2c5a2d20a30978908491301792c5d718535938cdd94185bd57f8",
    contact: "0cdbe1aa6b230087e4edf70a16f9af7dc67c91e1cd1fabd2d7a2b490bfbabd1f",
  },
])(
  "seats dry mineral shells by a clipped river on both axes, $seed",
  async (legacy) => {
    const { seed, turned } = legacy,
      input = pressure(turned);
    const old = await survey(seed, input, rootedSitePack),
      next = await survey(seed, input, shoreSitePack);
    expect(next.plan).toEqual(old.plan);
    expect(old.kit.metadata.lock).toBe(
      "d2942a8314d1e3aa7d8880ce864fbd56d6afa206de34b555450b9c6890014e8e",
    );
    expect(next.kit.metadata.lock).toBe(
      "78e1d046d99b5eb6be391da79fb219743b960f5bf17f2eb97322cba1c506aec8",
    );
    expect(next.plan.rivers[0]?.[0]).toEqual(turned ? [13, 0] : [0, 13]);
    expect(next.plan.patches?.find((p) => p.id === "slate")?.cells).toHaveLength(52);
    expect(old.contact).toBe(legacy.contact);
    expect(next.contact).not.toBe(old.contact);
    expect(next.charge).toBe(old.charge);
    await expect(restoreSite(next.cold, undefined, old.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    for (const detail of ["near", "far"] as const) {
      expect(surveyPigment(old[detail].mesh)).toBe(legacy[detail]);
      for (const k of ["draws", "triangles", "wire", "bytes", "packets"] as const)
        expect(next[detail][k]).toEqual(old[detail][k]);
    }
    const page = { mesh: next.near.mesh, offset: [0, 0] as const },
      contact = next.surfaces.contacts.find((c) => c.owner === null);
    assert(contact);
    const rows = bankProbes([page], next.plan.cellSize)(
      page,
      next.far.mesh,
      old.near.mesh,
      old.far.mesh,
      contact,
    );
    for (const { id } of rows)
      expect(neighbourhood(next.plan, id)).toEqual({ wet: true, road: false, absent: false });
    const air = Math.max(...rows.map((r) => r.foot - r.base));
    const drift = Math.max(...rows.map((r) => r.drift));
    expect(air).toBeGreaterThan(0.5);
    expect(drift).toBeGreaterThan(0.02);
    const hits = await nativeBanks(old, next, rows);
    const edges = await field(next, old);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.info("Bank", JSON.stringify({ seed, count: rows.length, air, drift, hits, edges }));
  },
  35000,
);

it("leaves protected terrain and cave cuts physically identical while allowing a neighbouring bank", async () => {
  const input: SiteSketch = {
    size: 24,
    cellSize: 4,
    relief: 21,
    vegetation: 0.32,
    rivers: 1,
    lakes: 0,
    style: { period: 0.37, hue: 77, richness: 0.65 },
    items: [{ id: "deep", form: "rift:NarrowDescent" }],
    samples: [],
    links: [],
  };
  const packs = [cavernSitePack, karstSitePack, cleftSitePack];
  const old = await survey(88031, input, rootedSitePack, packs),
    next = await survey(88031, input, shoreSitePack, packs);
  expect(next.plan).toEqual(old.plan);
  expect(next.plan.placed[0]?.form).toBe("rift:Sink");
  for (const k of ["near", "far"] as const) {
    const changed = compare(old[k].mesh, next[k].mesh);
    const protectedParts = [...minerals(old[k].mesh).keys()].filter((id) => {
      const n = neighbourhood(next.plan, id);
      return n.absent || n.road;
    });
    expect(protectedParts.length).toBeGreaterThan(0);
    expect(protectedParts.every((id) => !changed.has(id))).toBe(true);
  }
}, 20000);

it("seals measured bank bearings together with their existing depth contract", async () => {
  const landscape = shoreSitePack.landscape;
  assert(landscape);
  const { bankSeat, ...prior } = landscape;
  const { rockBurial, ...unlicensed } = landscape;
  expect(bankSeat).toBe("clipped/v1");
  expect(rockBurial).toBeGreaterThan(0);
  const active = await installSiteProviders([shoreSitePack]);
  const blank = await installSiteProviders([{ ...shoreSitePack, landscape: prior }]);
  expect(active.metadata.lock).not.toBe(blank.metadata.lock);
  await expect(installSiteProviders([{ ...shoreSitePack, landscape: unlicensed }])).rejects.toThrow(
    "Invalid site terrain contract",
  );
});

it("keeps opposing wet controls, roads and reserved shores on their own support frames", async () => {
  const old = await installSiteProviders([rootedSitePack]),
    next = await installSiteProviders([shoreSitePack]);
  let unmeasured = 0,
    protectedWet = 0,
    besideRoad = 0,
    verified = 0;
  for (let k = 0; k < 10; k++) {
    const n = 17,
      at = (i: number, j: number): Cell => (k % 2 ? [j, i] : [i, j]),
      samples: SiteSample[] = [];
    // A continuous wet ribbon, two mineral pressures and three grounds
    // neighbouring the first strip only. The opposite strip turns jagged.
    for (let i = 0; i < n; i++) {
      samples.push({ at: at(i, 8), layer: "water", value: 1 });
      for (const j of [7, 9])
        samples.push({
          at: at(i, j),
          layer: k >= 5 && j === 9 && i % 2 === 1 ? "water" : "rock",
          value: 1,
        });
    }
    samples.push(
      { at: at(3, 6), layer: "road", value: 1 },
      { at: at(8, 6), layer: "exclude", value: 1 },
      { at: at(13, 6), layer: "clear", value: 1 },
    );
    const r: SiteRequest = {
      seed: 830153 + 7919 * k,
      size: n,
      cellSize: [1.125, 2.25, 4.75, 6.125, 9.365][k % 5] ?? 1,
      relief: 13 + 2 * k,
      vegetation: 0.01,
      style: { period: 0.63, hue: 121, richness: 0.4 },
      rivers: 0,
      lakes: 0,
      samples,
      items: [],
      links: [],
    };
    const proposal = solveSite(r, { stock: next.stock });
    assert(proposal.kind === "Witness");
    const p = proposal.plan,
      build = (kit: typeof old, tier: "near" | "far") =>
        buildSiteGeometry(p, tier, 0, p.size, undefined, kit.stock);
    const mesh = build(next, "near"),
      near = build(old, "near"),
      page = { mesh, offset: [0, 0] as const };
    const contact = (await readSiteSurfaces(mesh, p, new AbortController().signal))?.contacts.find(
      (o) => o.owner === null,
    );
    assert(contact);
    const rows = bankProbes([page], r.cellSize)(
      page,
      build(next, "far"),
      near,
      build(old, "far"),
      contact,
    );
    const changes = new Set(rows.map((row) => row.id));
    for (const id of minerals(near).keys()) {
      const q = neighbourhood(p, id);
      if (q.wet && q.road) besideRoad++;
      if (q.wet && q.absent) protectedWet++;
      if (q.wet && !q.road && !q.absent && !changes.has(id)) unmeasured++;
      if (changes.has(id) && (!q.wet || q.road || q.absent))
        throw Error("Rebased a protected shell");
    }
    verified += changes.size;
  }
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info(
      "Sparse shore",
      JSON.stringify({ verified, besideRoad, protectedWet, unmeasured }),
    );
  expect(verified).toBeGreaterThan(100);
  expect(Math.min(besideRoad, protectedWet, unmeasured)).toBeGreaterThan(0);
}, 20000);
