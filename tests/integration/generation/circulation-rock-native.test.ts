import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import {
  circulationCapability,
  circulationDraft,
  installedCirculation,
  installCirculation,
  prepareCirculationSupplier,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import {
  rockWalkProvider,
  upperWalkProvider,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { traverseNativeHall } from "../hall/hall-native-route";
import { nativeHallWalker } from "../hall/hall-native-world";
import { withNativeContacts } from "../physics/native-contact-chamber";
import type { ChamberBody } from "../physics/native-contact-chamber";

/** Hold the gate offset and clear run length outside the generation code.
 * No shell datum, stair, approach placement or connecting points are inputs.
 * Durable ownership comes back through the ordinary public relation API. */
async function coldSector(seed: number, offset: number) {
  const signal = new AbortController().signal;
  const stock = await installedCirculation();
  const architects = await prepareCirculationSupplier("civic", "1.2.0", stock.pin, [
    upperWalkProvider("civic", offset),
  ]);
  const miners = await prepareCirculationSupplier("mine", "2.1.0", stock.pin, [
    rockWalkProvider("mine", 3000),
  ]);
  const edition = await installCirculation(undefined, [architects, miners]);
  const head = {
    world: parseDurableId("probe:upland", ""),
    timeline: parseDurableId("probe:now", ""),
    seed: parseWorldSeed(seed),
    catalog: edition.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const writer = new WorldJournal(head);
  const registry = await installedWorldGeneration({}, [circulationCapability(edition)]);
  const draft = circulationDraft(head);
  const house = author.ref("station"),
    end = author.ref("shelter");
  const written = await registry.handle(
    writer,
    canonicalJson({
      ...draft,
      scope: { ...draft.scope, min: [26, -8, 10], max: [60, 32, 54] },
      entities: [
        { id: "station", type: "circulation:Shelter" },
        { id: "shelter", type: "mine:CoveredRun" },
      ],
      constraints: [
        author.require("landing", "circulation:upperAccess", house),
        author.require("street", "circulation:approachable", house),
        author.require("next", "circulation:continues", house, end),
        author.require("length", "circulation:length", end, { value: 5.5, unit: "m" }),
      ],
    }),
    signal,
  );
  if (written.kind !== "Committed")
    throw Error("No accepted uphill passage " + JSON.stringify(written));
  const cold = WorldJournal.recover(head, structuredClone(writer.captureRootCheckpoint()));
  const view = cold.read(),
    hall = written.outcome.bindings.station,
    target = written.outcome.bindings.shelter;
  if (!hall || !target) throw Error("No confirmed portal owners");
  const stair = view.relations(hall, "circulation:ascentIn", "in", undefined, 2)[0]?.from,
    apron = view.relations(hall, "circulation:continues", "in", undefined, 2)[0]?.from;
  if (!stair || !apron) throw Error("No derived ascent or approach");
  expect(
    view.relations(hall, "circulation:continues", "out", undefined, 2).map((e) => e.to),
  ).toEqual([target]);
  const built = await restoreCirculation(cold, signal, edition);
  if (!built) throw Error("No cold assembly");
  expect(built.parts).toHaveLength(4);
  const anchor = cold.read().asset(hall)?.pose.position;
  if (!anchor) throw Error("No measured entrance pose");
  return { ids: { hall, stair, apron, target }, built, anchor, offset: offset / 1000 };
}
type Sector = Awaited<ReturnType<typeof coldSector>>;

/** All four occupants and the real substrate are simultaneously installed
 * at their original frame poses. Only queries use a hall-local offset; a
 * change in the output pose cannot be corrected by transforming one mesh. */
async function traverse(sector: Sector, stream: "geometry" | "collision", sealed = false) {
  const { ids, built, anchor, offset } = sector;
  const bodies: ChamberBody[] = [
    { owner: parseDurableId("probe:ground", ""), contact: built.terrain.geometry },
  ];
  for (const { offer, physical } of built.parts) {
    if (!offer.owner || !physical.mesh || physical.frame !== built.terrain.frame)
      throw Error("Foreign owner");
    let contact = physical.mesh[stream];
    if (sealed && offer.owner === ids.target) {
      // Keep the approach, datum, jamb location and full rock silhouette.
      // Only a true attributed solid strike is an accepted negative.
      const field = physical.run?.cut?.field;
      if (!field) throw Error("No recoverable cut");
      const replacement = new SubtractiveVolumeBuilder().build({ ...field, voids: [] });
      if (replacement.kind !== "Built") throw Error("No sealed comparison body");
      contact = replacement.mesh[stream];
    }
    bodies.push({ owner: offer.owner, contact });
  }
  const { radiusM: radius, heightM: height } = nativeHallWalker;
  const place = ([x, y, z]: Vec3): Vec3 => [anchor[0] + x, anchor[1] + y, anchor[2] + z];
  return withNativeContacts(
    {
      frame: built.terrain.frame,
      bodies,
      covered: { min: [0, -8, 0], max: [64, 32, 64] },
      profile: { radius, height, maxDistance: 64, endpointError: 1e-5 },
    },
    (q) => {
      const middle = height / 2 + 0.01;
      if (sealed) {
        const result = q.sweep(
          place([16.5, 3 + middle, offset]),
          place([21.5, 3 + middle, offset]),
        );
        expect(result).toMatchObject({ kind: "Blocked", initial: false, owner: ids.target });
        return;
      }
      let rays = 0,
        casts = 0;
      // Production advertises no ramp across the stairs. Start with the
      // measured entrance, then plant every step using the independent oracle.
      const start: Vec3 = [-4 + radius, middle, 0],
        entry: Vec3 = [-1, middle, 0];
      let current = start;
      const move = (a: Vec3, b: Vec3) => {
        // Enforce continuity even across the callback boundary and on return.
        if (a.some((v, k) => v !== current[k])) throw Error("Discontinuous capsule path");
        const result = q.sweep(place(a), place(b));
        if (result.kind !== "Clear") throw Error(JSON.stringify({ stream, a, b, result }));
        current = b;
        casts++;
        return result;
      };
      const support = (x: number, y: number, z: number, owner: DurableId) => {
        const hit = q.ray(place([x, y + 0.06, z]), place([x, y - 0.06, z]));
        if (
          hit.kind !== "Hit" ||
          hit.owner !== owner ||
          Math.abs(hit.position[1] - anchor[1] - y) > 0.0001 ||
          hit.normal[1] < 0.99
        )
          throw Error("Support gap " + JSON.stringify({ stream, x, y, z, owner, hit }));
        rays++;
      };
      for (let x = start[0]; x < -1; x += 0.125)
        for (const dz of [-radius, 0, radius]) support(x, 0, dz, ids.apron);
      move(start, entry);
      let visits = 0;
      const inside = traverseNativeHall(
        {
          floorM: anchor[1],
          ray: (a, b) => q.ray(place(a), place(b)),
          sweep: move,
        },
        ids,
        (landing) => {
          visits++;
          const turn: Vec3 = [landing[0], landing[1], offset],
            end: Vec3 = [21.5, landing[1], offset];
          const intervals = Math.ceil(Math.abs(offset - landing[2]) / 0.125);
          for (let i = 0; i <= intervals; i++)
            for (const dx of [-radius, 0, radius])
              support(
                landing[0] + dx,
                3,
                landing[2] + ((offset - landing[2]) * i) / intervals,
                ids.hall,
              );
          // Straddle every owner change by 20 mm. Do not guess owner of an
          // exactly shared, coplanar edge where both supporting faces are valid.
          for (let x = 10.5; x <= 21.5; x += 0.125)
            if (x !== 16)
              for (const dz of [-radius, 0, radius])
                support(x, 3, offset + dz, x < 16 ? ids.hall : ids.target);
          for (const x of [15.98, 16.02, 17.98, 18.02])
            for (const dz of [-radius, 0, radius])
              support(x, 3, offset + dz, x < 16 ? ids.hall : ids.target);
          move(landing, turn);
          // A single full capsule sweep traverses the remaining hall floor,
          // physical door, exposed ledge, rock lip and the underground section.
          move(turn, end);
          const ceiling = q.ray(place([21.25, 4, offset]), place([21.25, 7, offset]));
          expect(ceiling).toMatchObject({ kind: "Hit", owner: ids.target });
          if (ceiling.kind !== "Hit") throw Error("No measured cover");
          expect(ceiling.position[1] - anchor[1]).toBeCloseTo(5.5, 4);
          move(end, turn);
          move(turn, landing);
        },
      );
      expect(visits).toBe(1);
      move(entry, start);
      expect(current).toEqual(start);
      expect(inside.rises).toHaveLength(16);
      expect(inside.ascentCasts).toBe(inside.returnCasts);
      return { casts, rays: rays + inside.supportRays };
    },
  );
}

it.each([
  { seed: 6293, offset: 1750, rays: 677 },
  { seed: 18219, offset: -4500, rays: 575 },
])(
  "walks the cold road, all steps, displaced portal and covered run without resetting at seed $seed",
  async ({ seed, offset, rays }) => {
    const sector = await coldSector(seed, offset);
    const collision = await traverse(sector, "collision");
    const visual = await traverse(sector, "geometry");
    expect(visual).toEqual(collision);
    // Prevent dropping the flank probes, a return segment or either seam.
    expect(collision).toEqual({ casts: 80, rays });
    await traverse(sector, "collision", true);
    await traverse(sector, "geometry", true);
  },
  30000,
);
