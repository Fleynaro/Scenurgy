import { cockpitClearance } from "./rebel-cockpit-clearance";
import { checkDisplaySightlines } from "./rebel-cockpit-probes";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import type { Draw } from "./starship-probes";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  applyPose,
  validateBuiltAsset,
  type PreparedAsset,
  type ProviderData,
  type GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsSetting } from "@scenurgy/star-wars-pack";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildFleet } from "../../../apps/client/games/space/fleet";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeTorrentParameters,
  torrentAnchors,
  torrentFields,
  linkTorrent,
  torrentProvider,
  torrentGallery,
  torrentInspectionManifest,
} from "@scenurgy/star-wars-pack/spacecraft/v19-torrent";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** Isolated real provider registry: no registration against the historical World lock. */
async function rig() {
  const manifest = await torrentInspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkTorrent(pin)]).open(
    "star-wars:Starfighter",
    torrentProvider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:v19", ""),
    token = {
      world: frame,
      timeline: frame,
      session: frame,
      writerEpoch: 1,
      revision: 0,
      branch: parseLocalId("root", ""),
      job: parseLocalId("review", ""),
    };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "gallery/v19",
    seed: parseWorldSeed(416),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, -16, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await op.prepare({ ...input, params }, control));
  const build = async (
    prepared: PreparedAsset,
    level: number,
    geometryQuality?: GalleryGeometryQuality,
  ) =>
    witness(await op.build({ prepared, level, token, budget, ...(geometryQuality ? { geometryQuality } : {}) }, control));
  return { prepare, build, token, control, op };
}
/** @param owner - Indexed optical range. @returns Its actual referenced points in emission order. */
function points(owner: Draw) {
  const { mesh, range } = owner,
    out: Vec3[] = [];
  const seen = new Set<number>();
  for (const i of mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)) {
    if (seen.has(i)) continue;
    seen.add(i);
    out.push([
      mesh.positions[i * 3] ?? NaN,
      mesh.positions[i * 3 + 1] ?? NaN,
      mesh.positions[i * 3 + 2] ?? NaN,
    ]);
  }
  return out;
}
it("keeps a six-metre flight silhouette and pilot sightline through a real opening at every LOD", async () => {
  const { prepare, build } = await rig(),
    p = await prepare(),
    anchor = torrentAnchors();
  const costs: number[] = [];
  for (const lod of [0, 1, 2]) {
    const model = await build(p, lod),
      parts = draws(p, model);
    const report = validateBuiltAsset(p, model);
    expect(report.bytes).toBeLessThan(39000 * 78);
    expect(geometryDigest(await build(structuredClone(p), lod))).toBe(geometryDigest(model));
    expect(new Set(parts.map((row) => row.part))).toEqual(
      new Set(p.construction.lods[lod]?.exactParts),
    );
    expect(extents(parts, 2)).toEqual([-3, 3]);
    expect(
      extents(
        parts.filter((o) => o.part === "pilot"),
        1,
      )[1],
    ).toBeGreaterThan(anchor.seat.position[1]);
    const [x, y, z] = anchor.eye.position;
    expect(axisHit(parts, x + 0.002, y, 2, -1, z)?.part).toBe("canopy.glass");
    expect(axisHit(parts, 0.002, 0.216, 2, -1, z)?.part.startsWith("dash")).toBe(true);
    expect(axisHit(parts, 0.021, 0.12, 1, 1)?.part).toBe("canopy.glass");
    for (const sign of [-1, 1])
      expect(axisHit(parts, 2.33 * sign, 0.154, 2, 1)?.part.endsWith(".throat")).toBe(true);
    costs.push(triangleCount(model));
  }
  expect(costs[0]).toBeGreaterThan(costs[1] ?? 0);
  expect(costs[1]).toBeGreaterThan(costs[2] ?? 0);
  const raised = await prepare({ canopy: 82 }),
    open = draws(raised, await build(raised, 0));
  expect(axisHit(open, 0.013, 0.12, 1, 1)?.part).toBe("pilot");
});
it("holds all three contact soles level, never anchoring a deployed stabilizer to a deck", async () => {
  const { prepare, build } = await rig();
  for (const park of [0, 47, 78, 99, 100]) {
    const p = await prepare({ park, reach: 655, tail: 470, parkedAngle: 90, tailAngle: 5 });
    const parts = draws(p, await build(p, 1));
    expect(p.construction.attachments.some((o) => o.id === "deck")).toBe(park === 100);
    if (park >= 78) expect(extents(parts, 1)[0]).toBeGreaterThanOrEqual(-1.21001);
    if (park !== 100) continue;
    for (const id of ["bow", "starboard", "port"])
      expect(
        extents(
          parts.filter((o) => o.part === id + ".leg.shoe"),
          1,
        )[0],
      ).toBeCloseTo(-1.21, 5);
    expect(
      extents(
        parts.filter((o) => o.part === "tail"),
        2,
      )[0],
    ).toBeLessThan(-6);
    expect(
      extents(
        parts.filter((o) => o.part === "port.foil"),
        1,
      )[1],
    ).toBeGreaterThan(6.5);
  }
});
it("tracks the emitted points from a half-pose, including reverse travel and a stationary nacelle", async () => {
  const { prepare, build } = await rig(),
    initial = { park: 39, canopy: 41, astromech: true };
  const source = await prepare(initial),
    stock = draws(source, await build(source, 1));
  const model = await torrentGallery.build({ ...initial, lod: "mid" });
  if (!model.mechanisms) throw Error("Missing joints");
  for (const target of [0, 1]) {
    const state = createMechanismState(model.mechanisms);
    for (const control of model.mechanisms.controls) state.setTarget(control, target, 0);
    const fresh = await prepare({ ...initial, park: target * 100, canopy: target * 82 });
    const bind = new Map(draws(fresh, await build(fresh, 1)).map((o) => [o.part, points(o)]));
    const poses = new Map(state.poses(160).map((p) => [p.part, p]));
    for (const id of ["port.pod", "starboard.pod.lens", "socket", "pilot", "dash"])
      expect(poses.has(id)).toBe(false);
    let residual = 0;
    for (const owner of stock) {
      const dest = bind.get(owner.part),
        pose = poses.get(owner.part);
      if (!dest) throw Error(owner.part);
      for (const [j, v] of points(owner).entries()) {
        const q = pose ? applyPose(v, { rotation: pose.rotation, position: pose.translation }) : v;
        const w = dest[j];
        if (!w) throw Error("Changed mesh topology: " + owner.part);
        residual = Math.max(residual, Math.hypot(q[0] - w[0], q[1] - w[1], q[2] - w[2]));
      }
    }
    expect(residual).toBeLessThan(0.00001);
  }
}, 25000);
it("leaves the measured resident well clear across all 160 sampled ticks on both shoulders", async () => {
  const { prepare, build } = await rig();
  for (const portWell of [false, true]) {
    const values = { portWell, astromech: true, hub: 229, radius: 43, canopy: 0, park: 0 },
      base = torrentAnchors(values).astromech?.position;
    if (!base) throw Error("Missing service floor");
    const p = await prepare(values),
      parts = draws(p, await build(p, 1));
    for (const dx of [-0.421, 0, 0.421])
      for (const dz of [-0.291, 0, 0.291]) {
        const hit = axisHit(parts, base[0] + dx, base[2] + dz, 1, 1);
        expect(hit?.part).toBe("socket");
        expect(hit?.height).toBeCloseTo(base[1], 5);
      }
    const { mechanisms } = await torrentGallery.build({ ...values, lod: "mid" });
    if (!mechanisms) throw Error("Missing joints");
    const state = createMechanismState(mechanisms);
    for (const c of mechanisms.controls) state.setTarget(c, 1, 0);
    const sets = new Map(parts.map((o) => [o.part, points(o)]));
    let overlap = 0;
    for (let t = 0; t <= 159; t++) {
      for (const pose of state.poses(t)) {
        const transform = { position: pose.translation, rotation: pose.rotation };
        for (const v of sets.get(pose.part) ?? []) {
          const [x, y, z] = applyPose(v, transform);
          if (
            Math.abs(x - base[0]) < 0.435 &&
            Math.abs(z - base[2]) < 0.31 &&
            y > base[1] &&
            y < base[1] + 1.35
          )
            overlap++;
        }
      }
    }
    expect(overlap).toBe(0);
  }
  for (const series of ["R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9"]) {
    const m = await torrentGallery.build({
      astromech: true,
      droidSeries: series,
      lod: "far",
      portWell: true,
    });
    expect(String(m.facts?.Resident)).toMatch(new RegExp("^" + series));
  }
}, 30000);
it("keeps quality separate from LOD and rejects unauthorised edits", async () => {
  const { prepare, op, control, token } = await rig();
  for (const extreme of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      torrentFields.flatMap((field) =>
        field.kind === "range" ? [[field.key, field[extreme]]] : [],
      ),
    );
    const prepared = await prepare({ ...patch, astromech: true });
    const counts: number[] = [];
    for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
      const result = witness(
        await op.build({ prepared, level: 0, budget, token, geometryQuality }, control),
      );
      expect(new Set(draws(prepared, result).map((x) => x.part))).toEqual(
        new Set(prepared.construction.lods[0]?.exactParts),
      );
      counts.push(triangleCount(result));
    }
    expect(new Set(counts).size).toBe(4);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
  }
  for (const edit of [
    { park: 101 },
    { bars: 1.5 },
    { seatLift: Infinity },
    { design: "not-this-ship" },
    { seat: NaN },
    { fake: true },
  ])
    expect(() => decodeTorrentParameters(edit)).toThrow();
  await expect(torrentGallery.build({ droidSeries: "R0" })).rejects.toThrow();
}, 30000);
it("projects real controls, a pilot and painted light sources instead of proxy points", async () => {
  const card = cards.find((item) => item.id === "v19-torrent");
  if (!card) throw Error("Not installed");
  for (const preset of card.presets)
    for (const lod of ["near", "mid", "far"] as const) {
      const model = await card.build(
        checkedGalleryValues(card, { ...preset.values, lod, destructible: true }),
      );
      expect(model.stage?.profile).toBe(preset.values.park === 100 ? "deck" : "orbit");
      expect(model.fracture?.components.find((c) => c.part === "keel")?.structure).toBe("root");
      expect(model.fracture?.components.find((c) => c.part === "canopy.glass")?.breakaway).toBe(
        true,
      );
      expect(model.mechanisms?.controls.map((c) => c.id)).toEqual(["park", "canopy"]);
      expect(model.emissionControls?.map((c) => c.path)).toEqual([["engines"], ["cockpit"]]);
    }
  const id = "v19-torrent";
  const a = await buildFlight(id),
    b = await buildFlight(id, { values: { park: 100, seatSlide: 7 } });
  expect(a.pilot?.eye).toEqual(torrentAnchors().eye.position);
  expect(a.pilot?.floor).toBeCloseTo(-0.499, 5);
  expect(b.pilot?.seat[2]).toBeCloseTo(0.058, 5);
  expect(a.exhausts).toHaveLength(2);
  expect(b.exhausts).toEqual(a.exhausts);
  expect(a.groups[0]?.anchors[0]?.[1]).toBeLessThan(-4);
  expect(b.groups[0]?.anchors[0]?.[1]).toBeGreaterThan(5);
  expect((await buildFlight(id, { values: { tips: false } })).groups).toEqual([]);
  const fleet = await buildFleet({
    pilot: { model: "star-wars/v19-torrent" },
    contacts: [],
    quality: "eco",
    materials: "standard",
    seed: 475,
  });
  expect(fleet.pilot?.bodyIndices).toBeGreaterThan(0);
}, 35000);

it("fits three live glass faces to the pilot eye and removes live hardware at fleet distance", async () => {
  const {prepare,build}=await rig();
  const recipe=await prepare({detailedCockpit:true});
  for(const level of [0,1,2]){
    const all=draws(recipe,await build(recipe,level));
    const live=all.filter(d=>d.part.startsWith("live."));
    if(level===2){ expect(live).toHaveLength(0); continue; }
    checkDisplaySightlines(all,torrentAnchors().eye.position);
    const monitors=live.filter(d=>d.part.startsWith("live.screen."));
    expect(monitors.map(d=>d.part).sort()).toEqual(["live.screen.energy","live.screen.radar","live.screen.systems"]);
    for(const monitor of monitors) expect(monitor.range.indexCount).toBe(6);
    for(const k of ["live.lamp.threat","live.lamp.damage","live.lamp.boost","live.stick","live.stick.grip","live.throttle","live.throttle.grip"]) expect(live.some(d=>d.part===k)).toBe(true);
  }
  const ordinary=await prepare();
  expect(draws(ordinary,await build(ordinary,0)).some(d=>d.part.startsWith("live."))).toBe(false);
});

it("checks all flight instrument corners and control travel against native meshes", async () => {
  const { prepare, build } = await rig();
  const live = await prepare({ detailedCockpit: true });
  const stock = await prepare();
  for (const [lod, quality] of [
    [0, "high"],
    [0, "ultra"],
    [1, "standard"],
  ] as const) {
    cockpitClearance(
      draws(live, await build(live, lod, quality)),
      torrentAnchors().eye.position,
      draws(stock, await build(stock, lod)),
      /^(?:dash(?:\.|$)|panel\.(?:starboard|port)(?:\.|$))/,
    );
  }
}, 45000);
