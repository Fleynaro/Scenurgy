import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  frontierSide as side,
  planSiteFrontier,
  roadSurface,
} from "@scenurgy/settlement-pack/frontier";
import { siteDraft, siteGeneration, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { native } from "../physics/static-contact-scene";
import { transport } from "../assets/site-transport";

const residencyBytes = 3 * 1024 * 1024;
const worldId = (name: string) => parseDurableId("ordinary-cut:" + name, "");
const home = (v: Cell): Cell => [Math.floor(v[0] / side), Math.floor(v[1] / side)];
const owner = (cell: Cell) => ["frontier", ...cell].join(":");
const station = (i: number, block: number, pitch: number) =>
  (i + 0.5 - (block + 0.5) * side) * pitch;

/** @param geometry - Actual Worker packet of the lower side of a cut.
 * @param axis - Road axis in its position stream. @param lineM - Its block-local
 * lateral station centre. @param pitch - Unchanged signed station pitch in m.
 * @returns An incomplete halfway extension. The four authentic triangles stay
 * optically present but cease to be solid; no other position or index changes. */
function withdrawHalfArm(geometry: SiteGeometry, axis: 0 | 2, lineM: number, pitch: number) {
  const other = axis === 0 ? 2 : 0;
  let faces = 0;
  const batches = geometry.batches.map((batch) => ({
    ...batch,
    parts: batch.parts.flatMap((part) => {
      if (part.owner !== null || part.part !== "path") return [part];
      return Array.from({ length: part.faceCount }, (_, i) => {
        const firstFace = part.firstFace + i;
        let along = 0,
          across = 0;
        for (let k = 0; k < 3; k++) {
          const vertex = 3 * Number(batch.indices[firstFace * 3 + k]);
          along += Number(batch.positions[vertex + axis]) / 3;
          across += Number(batch.positions[vertex + other]) / 3;
        }
        // Only the outgoing two-lane half of this last station, not its
        // flat hub, another arm, or any face on the neighbouring page.
        const removed = along > (side / 2 - 0.2) * pitch && Math.abs(across - lineM) < pitch / 4;
        if (removed) faces++;
        return { ...part, part: removed ? "wheel-track" : "path", firstFace, faceCount: 1 };
      });
    }),
  }));
  expect(faces).toBe(4);
  return { ...geometry, batches };
}

const variants: readonly {
  pitch: number;
  seed: number;
  axis: 0 | 2;
  sign: -1 | 1;
  incomplete: boolean;
}[] = [
  { pitch: 3.8, seed: 23578431, axis: 0, sign: -1, incomplete: true },
  { pitch: 1.35, seed: 3195667, axis: 2, sign: 1, incomplete: false },
];
it.each(variants)(
  "keeps one signed street between independent owners on both rebases (pitch $pitch, axis $axis)",
  async ({ pitch, seed, axis, sign, incomplete }) => {
    const kit = await bundledSite(),
      life = new AbortController(),
      stop = life.signal;
    const genesis = {
      world: worldId("survey"),
      timeline: worldId("original"),
      seed: parseWorldSeed(seed),
      catalog: kit.metadata.lock,
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const at = (u: number, v: number): Cell => (axis === 0 ? [u, v] : [v, u]);
    const sketch: SiteSketch = {
      size: 19,
      cellSize: pitch,
      style: { hue: 56, richness: 0.5, period: 0.38 },
      relief: 0,
      rivers: 0,
      lakes: 0,
      vegetation: 0,
      items: [],
      links: [],
      samples: [],
      // Only the old survey approach; neither adjoining streamed page was painted.
      courses: [
        {
          id: "avenue",
          layer: "road",
          vertices: [at(sign < 0 ? 0 : 18, 6), at(sign < 0 ? 5 : 13, 6)],
        },
      ],
    };
    const journal = new WorldJournal(genesis);
    const host = await siteGeneration(journal, undefined, { installation: kit });
    const result = await host.handle(canonicalJson(siteDraft(genesis, sketch)), stop);
    expect(result.kind).toBe("Committed");
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const { plan, request } = await restoreSite(cold, undefined, kit);
    expect(plan.feeders).toBeUndefined();
    expect(plan.avenue).toBeUndefined();
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error(field.detail);
    const outlet = field.ports.find((p) => p.kind === "road");
    if (!outlet) throw Error("Ordinary survey lost its signed road");
    // Read a cross-page edge of the real port at distance, not measured keep-alive
    // geometry from the retained mouth or a synthesized rectangle of pavement.
    const cut = sign * 1_100_000;
    const line = Array.from({ length: plan.size }, (_, i) => i).find((i) =>
      [at(cut - 1, i), at(cut, i)].every((p) => {
        const t = field.sample(...p);
        return t.port === outlet.id && t.road && !t.water;
      }),
    );
    if (line === undefined) throw Error("No through-edge on this signed frontage");
    const a = at(cut - 1, line),
      b = at(cut, line);
    const lower = home(a),
      upper = home(b);
    const names = [owner(lower), owner(upper)];
    const y = roadSurface(outlet.y, false);
    expect(names[0]).not.toBe(names[1]);
    expect(roadSurface(field.sample(...a).y, false)).toBe(y);
    expect(roadSurface(field.sample(...b).y, false)).toBe(y);

    const telemetry = new Telemetry("test.ordinary-road-cut", false),
      span = telemetry.start("native");
    const worker = transport(telemetry);
    try {
      const read = await openFrontierReader(
        worker.pool,
        request,
        field,
        telemetry,
        telemetry.inject(span),
        kit.metadata.lock,
      );
      await native(async (scene, physics) => {
        const original = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
        const base = await prepareFrontierSolids(scene, field, original, stop);
        const contacts = frontierContacts(scene, field, base, () => !stop.aborted);
        const pages = new Map<string, FrontierSolids>();
        let missing: FrontierSolids | undefined;
        try {
          for (const centre of [upper, lower]) {
            const window: FrontierSolids[] = [];
            for (let j = -2; j <= 2; j++)
              for (let i = -2; i <= 2; i++) {
                const cell: Cell = [centre[0] + i, centre[1] + j];
                let value = pages.get(owner(cell));
                if (!value) {
                  const { geometry } = await read(cell, stop);
                  if (!geometry) throw Error("Missing far signed geometry");
                  const checked = owner(cell) === names[0] || owner(cell) === names[1];
                  const signature = checked ? await fingerprint(geometry) : undefined;
                  const allowance = residencyBytes - frontierPacketBytes(geometry);
                  value = await prepareFrontierSolids(
                    scene,
                    field,
                    geometry,
                    stop,
                    cell,
                    undefined,
                    allowance,
                  );
                  if (checked) expect(await fingerprint(geometry)).toBe(signature);
                  if (incomplete && owner(cell) === names[0]) {
                    const other = axis === 0 ? 1 : 0;
                    const damaged = withdrawHalfArm(
                      geometry,
                      axis,
                      station(a[other], cell[other], pitch),
                      pitch,
                    );
                    missing = await prepareFrontierSolids(
                      scene,
                      field,
                      damaged,
                      stop,
                      cell,
                      undefined,
                      allowance,
                    );
                  }
                  pages.set(owner(cell), value);
                }
                window.push(value);
              }
            const prior = contacts.ready;
            expect(contacts.admit(centre, window), contacts.rejection).toBe(true);
            expect(prior?.ground.current().covered).toBeUndefined();
            const ready = contacts.ready;
            if (!ready) throw Error("Missing verified native window");
            const current = () => ready.ground.current();
            const ray = createSolidRayQuery(scene, current, 1, siteWalker.endpointError);
            const [dx, dz] = at(1, 0);
            const x = station(a[0], centre[0], pitch) + (dx * pitch) / 2 + ready.shift[0],
              z = station(a[1], centre[1], pitch) + (dz * pitch) / 2 + ready.shift[1];
            for (const offset of [-0.005, -0.0005, 0, 0.0005, 0.005])
              for (const shoulder of [-0.15, 0, 0.15]) {
                const u = x + dx * offset + dz * shoulder;
                const v = z + dz * offset + dx * shoulder;
                // Shorter than the 45 mm lift, thus soil cannot rescue a missing cut.
                const hit = ray({ ...current(), from: [u, y + 0.029, v], to: [u, y - 0.029, v] });
                expect(hit.kind, canonicalJson({ cell: centre, offset, shoulder })).toBe("Hit");
                if (hit.kind !== "Hit") throw Error("Missing native pavement");
                expect(names).toContain(hit.owner);
                if (Math.abs(offset) > 0.004) expect(hit.owner).toBe(names[offset < 0 ? 0 : 1]);
              }
            // The same independently cooked shapes must survive both origin elections.
            for (const name of names) {
              const shape = pages.get(name)?.solids[0]?.shape;
              const body = physics.getBodies().find((candidate) => candidate.shape === shape);
              if (!body) throw Error("Lost stock while rebasing");
              expect(current().owners.get(body)).toBe(name);
            }
            if (missing && prior) {
              const damaged = missing;
              const changed = window.map((lease) =>
                lease.cell && owner(lease.cell) === names[0] ? damaged : lease,
              );
              expect(contacts.admit(centre, changed)).toBe(false);
              expect(contacts.rejection).toBe("Missing native path support");
              expect(contacts.ready?.centre).toEqual(centre);
              expect(current().covered).toBeUndefined();
            }
          }
          expect(worker.detached()).toBe(true);
          expect(pages.size).toBe(30);
        } finally {
          contacts.dispose();
          base.dispose();
          for (const lease of pages.values()) lease.dispose();
          missing?.dispose();
        }
        expect(physics.getBodies()).toHaveLength(0);
      });
    } finally {
      worker.pool.dispose();
      life.abort();
      span.end();
    }
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  },
);
