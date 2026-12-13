import { expect, it } from "vitest";
import {
  applyPose,
  composePoses,
  type AssetConstruction,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { promenadeFrame, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  frontierSide,
  buildFrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  openSidewalkRead,
  sidewalkReceiverCurrent,
  type SidewalkAddress,
} from "../../../apps/client/composition/transport/sidewalk-receiver";
import {
  bandFrame,
  covered,
  matchingWalkContact,
  walkBand,
  type WalkChart,
} from "../../../apps/client/composition/transport/sidewalk-receiver/indexed";
import { literalScale } from "@scenurgy/settlement-pack/transport/literal-exact";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (v: string) => parseDurableId("signed-sidewalk-test:" + v, "");
const inputs = [
  {
    seed: 11902,
    rotate: false,
    type: "street-fixtures:Fence",
    capability: "street-fixtures:Barrier",
    feet: 3,
    clear: 850,
  },
  {
    seed: 238,
    rotate: true,
    type: "civic-fixtures:Clock",
    capability: "civic-fixtures:PublicClock",
    feet: 1,
    clear: 900,
  },
] as const;
type Profile = (typeof inputs)[number];

async function survey(profile: Profile, signal: AbortSignal) {
  const [kit, host] = await Promise.all([bundledSite(), installedWorldGeneration()]);
  const genesis = {
    world: id("world-" + String(profile.seed)),
    timeline: id("original"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(genesis);
  const xy = ([x, z]: Cell): Cell => (profile.rotate ? [z, x] : [x, z]);
  const box = {
    min: profile.rotate ? ([-34, -74] as const) : ([-74, -34] as const),
    end: profile.rotate ? ([47, -3] as const) : ([-3, 47] as const),
  };
  const promenade: readonly [Cell, Cell] = profile.rotate
    ? [
        [32, -65],
        [24, -13],
      ]
    : [
        [-65, -18],
        [-13, -12],
      ];
  const sketch: SiteSketch = {
    size: 23,
    cellSize: 7.5,
    relief: 1.2,
    vegetation: 0.4,
    lakes: 0,
    rivers: 0,
    style: { hue: 192, period: 0.8, richness: 0.4 },
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    links: [],
    samples: [],
    courses: [{ id: "retained-public", layer: "road", vertices: [xy([0, 11]), xy([22, 11])] }],
    frontages: [
      { ...box, id: "homes", type: "built:Dwelling", floors: [1, 2], count: [2, 6], promenade },
      { ...box, id: "residents", type: "built:MultiFamily", floors: [3, 7], count: [1, 4] },
    ],
  };
  const result = await host.handle(journal, canonicalJson(siteDraft(genesis, sketch)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const archived = journal.captureRootCheckpoint();
  return { kit, genesis, journal, archived };
}

/** Cook the actual SDK solid boxes, not the visible fixture buffer. */
function nativeBoxes(construction: AssetConstruction, placement: LocalPose) {
  const poses = new Map(construction.parts.map((p) => [p.id, p]));
  const frame = (id: (typeof construction.parts)[number]["id"]): LocalPose => {
    const p = poses.get(id);
    if (!p) throw Error("Missing native fixture part");
    return composePoses(p.parent ? frame(p.parent) : placement, p.pose);
  };
  return construction.colliders.flatMap((c) => {
    if (c.response !== "solid") return [];
    if (c.shape.kind !== "box") throw Error("Expected actual registered box");
    const [x, y, z] = c.shape.size.map((v) => v / 2);
    if (x === undefined || y === undefined || z === undefined) throw Error("Missing native extent");
    const pose = composePoses(frame(c.part), c.pose);
    const coords: Vec3[] = [
      [-x, -y, -z],
      [x, -y, -z],
      [x, -y, z],
      [-x, -y, z],
      [-x, y, -z],
      [x, y, -z],
      [x, y, z],
      [-x, y, z],
    ];
    return [
      {
        owner: id("expected-fixture"),
        contact: {
          positions: Float32Array.from(coords.flatMap((p) => applyPose(p, pose))),
          indices: Uint16Array.from([
            0, 1, 2, 0, 2, 3, 4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7,
            4, 1, 5, 6, 1, 6, 2,
          ]),
        },
      },
    ];
  });
}

it.each(inputs)(
  "admits a native $type on actual signed sidewalk and protects the remaining passage",
  async (profile) => {
    const signal = new AbortController();
    const { kit, genesis, journal, archived } = await survey(profile, signal.signal);
    const cold = WorldJournal.recover(genesis, structuredClone(archived)).fork(id("inspection"));
    const { request, plan } = await restoreSite(cold, undefined, kit);
    const street = plan.blockStreets?.[0],
      basis = promenadeFrame(street?.promenade);
    if (!street || !basis) throw Error("No actual signed promenade");
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error("No signed parcels");
    const read = await openSidewalkRead(cold, signal.signal);
    if (!read) throw Error("No read lease");
    const middle = Math.floor((basis.first + basis.last) / 2);
    const nominal = Math.floor((basis.start + basis.end) / 2);
    const candidateStations: SidewalkAddress[] = [];
    for (const i of [middle, middle - 3, middle + 3, middle - 5, middle + 5]) {
      for (const c of [nominal, nominal - 1, nominal + 1]) {
        const at = (basis.axis === 0 ? [i, c] : [c, i]) as Cell;
        if (!field.sample(...at).road || field.sample(...at).port !== street.port) continue;
        for (const side of ["negative", "positive"] as const)
          candidateStations.push({ at, zone: street.zone, side });
      }
    }
    const demand = {
      capability: profile.capability,
      exactType: profile.type,
      seed: 9971,
      clearWidthMm: profile.clear,
      edgeInsetMm: 18,
      headroomMm: 2150,
    };
    let found;
    for (const at of candidateStations) {
      const receiver = await read(at);
      const fixture = receiver?.measure(demand);
      if (receiver && fixture) {
        found = { at, receiver, fixture };
        break;
      }
    }
    if (!found) throw Error("No complete native sidewalk fit for " + profile.type);
    const { fixture, receiver, at } = found;
    expect(sidewalkReceiverCurrent(receiver)).toBe(true);
    expect(sidewalkReceiverCurrent({ ...receiver })).toBe(false);
    expect(fixture.output).toBe(profile.type);
    expect(fixture.feet).toHaveLength(profile.feet);
    expect(fixture.pose.rotation[1]).not.toBe(0);
    expect(receiver.measure({ ...demand, clearWidthMm: 3500 })).toBeUndefined();
    expect(receiver.measure({ ...demand, exactType: "missing:other" })).toBeUndefined();
    expect(await read({ ...at, zone: "unobserved-authority" })).toBeUndefined();
    expect(journal.captureRootCheckpoint()).toStrictEqual(archived);

    // Native and far surface bounds must really meet each independent finger
    // of the fixture. No empty object or one synthesized post is accepted.
    const page = fixture.source.page;
    const [x, z] = at.at;
    const part = ["street", "promenade", x, z, "walk", at.side === "negative" ? 0 : 5].join(".");
    const shape = buildFrontierBlock(field, page).geometry;
    if (!shape) throw Error("No retained measured sidewalk");
    const walk = walkBand(shape, part);
    if (!walk) throw Error("No actual nominated pavement triangles");
    const ground = (
      await readSiteSurfaces(
        shape,
        {
          placed: field.growth?.plots(page).map(({ item }) => item) ?? [],
          cellSize: plan.cellSize,
          size: frontierSide,
        },
        signal.signal,
      )
    )?.contacts.find(({ owner }) => owner === null);
    if (!ground) throw Error("No actual signed native pavement body");
    const receiverMesh = {
      positions: Float32Array.from(walk.rows.flat(2)),
      indices: Uint16Array.from({ length: 3 * walk.rows.length }, (_, i) => i),
    };
    expect(matchingWalkContact(ground, walk.keys)).toHaveLength(walk.keys.size);
    const shifted = receiverMesh.positions.slice();
    shifted[1] = Number(shifted[1]) + 0.03125;
    expect(matchingWalkContact({ ...receiverMesh, positions: shifted }, walk.keys)).toBeUndefined();
    for (const [lod, tier] of [fixture.native.near, fixture.native.far].entries()) {
      const geometry = tier.geometry.flatMap((b) => {
        const world = new Float32Array(b.positions.length);
        for (let i = 0; i < b.positions.length; i += 3)
          world.set(
            applyPose(
              [Number(b.positions[i]), Number(b.positions[i + 1]), Number(b.positions[i + 2])],
              fixture.pose,
            ),
            i,
          );
        return [
          { owner: id("expected-fixture"), contact: { positions: world, indices: b.indices } },
        ];
      });
      await withNativeContacts(
        {
          frame: fixture.frame,
          covered: { min: [-35, -256, -35], max: [35, 256, 35] },
          bodies: [
            ...(lod === 0 ? geometry : nativeBoxes(tier.construction, fixture.pose)),
            { owner: fixture.source.terrain, contact: lod === 0 ? receiverMesh : ground },
          ],
          profile: { radius: 0.2, height: 2, maxDistance: 6, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          const [a, b] = fixture.passage;
          const up = ([x, y, z]: Vec3): Vec3 => [x, y + 1.25, z];
          expect(sweep(up(a), up(b))).toMatchObject({ kind: "Clear" });
          expect(sweep(up(b), up(a))).toMatchObject({ kind: "Clear" });
          for (const {
            point: [x, y, z],
          } of fixture.feet) {
            expect(ray([x, y + 0.1, z], [x, y - 0.06, z]).kind).toBe("Hit");
            // The supporting datum is not below or above the indexed walkway.
            expect(receiverMesh.positions.some((p, i) => i % 3 === 1 && p === y)).toBe(true);
          }
        },
      );
    }
    signal.abort();
    expect(sidewalkReceiverCurrent(receiver)).toBe(false);
    expect(receiver.measure(demand)).toBeUndefined();
  },
  55_000,
);

it("does not cover an interior slot gap between supported footprint probes", () => {
  const c: WalkChart = { tangent: [8, 1], scale: Math.hypot(8, 1) * literalScale };
  const from = (x: number, z: number): Vec3 => [8 * x - z, 1, x + 8 * z];
  const quad = (x0: number, x1: number) =>
    [
      [from(x0, -1), from(x0, 1), from(x1, 1)],
      [from(x0, -1), from(x1, 1), from(x1, -1)],
    ] as const;
  const whole = bandFrame(quad(-1, 1), c);
  const split = bandFrame([...quad(-1, -0.001953125), ...quad(0.001953125, 1)], c);
  if (!whole || !split) throw Error("Missing exact test patch");
  const scope = {
    x0: -32 * literalScale,
    x1: 32 * literalScale,
    z0: -32 * literalScale,
    z1: 32 * literalScale,
  };
  expect(covered(whole, scope)).toBe(true);
  expect(covered(split, scope)).toBe(false);
});
