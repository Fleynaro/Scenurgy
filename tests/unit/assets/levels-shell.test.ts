import { describe, it, expect } from "vitest";
import { buildModule, levelModel, planLevel, profiles, doors } from "@scenurgy/levels-pack";
import type { Run, LevelIntent, Door } from "@scenurgy/levels-pack";
import { discover, measure } from "../../../apps/client/gallery/catalog";
import { levelExamples } from "@scenurgy/levels-pack/examples";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** @param a - First triangle vertex. @param b - Second. @param c - Third.
 * @param y - Height. @param z - Lateral coordinate. @returns Intersection
 * with a +X ray in actual emitted float32 data. This oracle does not read
 * profile samples, button metadata or the provider's contact predicates. */
function plane(a: number[], b: number[], c: number[], y: number, z: number) {
  const [ax = 0, ay = 0, az = 0] = a,
    [bx = 0, by = 0, bz = 0] = b,
    [cx = 0, cy = 0, cz = 0] = c;
  const det = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
  if (Math.abs(det) < 1e-9) return;
  const u = ((y - ay) * (cz - az) - (z - az) * (cy - ay)) / det;
  const v = ((by - ay) * (z - az) - (bz - az) * (y - ay)) / det;
  if (u >= 0 && v >= 0 && u + v <= 1) return ax + (bx - ax) * u + (cx - ax) * v;
  return undefined;
}
/** @param meshes - Fragmented optical draws. @param start - Ray start.
 * @param y - Height. @param z - Offset. @returns First visible occurrence. */
function hit(meshes: readonly GalleryMesh[], start: number, y: number, z: number) {
  let best = Infinity,
    part = "";
  for (const m of meshes) {
    const p = (i: number) => {
      const j = 3 * (m.indices[i] ?? 0);
      return Array.from(m.positions.subarray(j, j + 3));
    };
    for (const range of m.surfaces ?? [])
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const x = plane(p(i), p(i + 1), p(i + 2), y, z);
        if (x !== undefined && x > start && x < best) {
          best = x;
          part = range.part;
        }
      }
  }
  return { best, part };
}
/** @param door - Boundary topology. @param open - Retract its leaves.
 * @returns A perpendicular transmission probe fixture, not a preset. */
function gate(door: Door, open: boolean) {
  const intent: LevelIntent = {
    rooms: [
      { id: "near", shape: "box", at: [0, 0, 0], width: 10 },
      { id: "far", shape: "round" },
    ],
    links: [
      {
        id: "passage",
        from: "near",
        to: "far",
        bearing: 0,
        door,
        open,
        run: 6.71,
        width: 3.62,
        profile: "chamfer",
        endProfile: "arch",
      },
    ],
  };
  const plan = planLevel(intent, 813);
  const run = plan.links[0];
  if (!run) throw new Error("Missing gate");
  return { plan, run };
}
describe("level materialization", () => {
  it("fits four door kinds, keeping the control pickable but the open aperture completely clear", async () => {
    for (const style of doors.slice(1)) {
      for (const open of [false, true]) {
        const { plan, run } = gate(style, open);
        const m = await levelModel(plan, 1);
        const first = hit(m.meshes, 4, 1.51, 0.37);
        if (open) {
          expect(first.best).toBeGreaterThan(11);
          expect(first.part.startsWith("cell.far")).toBe(true);
        } else expect(first.part).toContain("door." + style);
        expect(hit(m.meshes, 4, 1.24, 1.9).part).toBe("link.passage.control.-1.button");
        const shell = await buildModule(run, 813, 2);
        const x: number[] = [];
        for (let i = 0; i < shell.contact.length; i += 9) {
          const vertex = (offset: number) =>
            Array.from(shell.contact.subarray(i + offset, i + offset + 3));
          const result = plane(vertex(0), vertex(3), vertex(6), 1.51, 0.37);
          if (result !== undefined) x.push(result);
        }
        if (open) expect(x).toEqual([]);
        else expect(x[0]).toBeCloseTo(5.014, 4);
      }
    }
  }, 15000);
  it("contacts and opposing sockets survive representation changes on an unseen compound flight", async () => {
    const request: LevelIntent = {
      rooms: [
        { id: "r1", shape: "round" },
        { id: "r2", shape: "box" },
      ],
      links: [
        {
          id: "helix",
          from: "r1",
          to: "r2",
          bearing: 19.1,
          turn: -74.81,
          run: 16.3,
          rise: -3.77,
          stairs: true,
          width: 4.03,
          endWidth: 3.22,
          profile: "round",
          endProfile: "vault",
          finish: { lamps: 3, pipes: 6, overgrowth: 0.83 },
        },
      ],
    };
    const plan = planLevel(request, 296);
    const flight = plan.links[0],
      hall = plan.rooms[0];
    if (!flight || !hall) throw Error();
    const source = await buildModule(hall, 296, 2);
    const port = source.construction.attachments[0]?.pose;
    if (!port) throw Error();
    let previous = Infinity,
      digest = "";
    for (const lod of [0, 1, 2] as const) {
      const out = await buildModule(flight, 296, lod);
      expect(out.stats.triangles).toBeLessThan(previous);
      previous = out.stats.triangles;
      expect(out.stats.bytes).toBeLessThan(8 * 1024 * 1024);
      const opposite = out.construction.attachments[0]?.pose;
      if (!opposite) throw Error();
      expect(port.position).toEqual(opposite.position);
      expect(
        port.rotation[1] * opposite.rotation[1] + port.rotation[3] * opposite.rotation[3],
      ).toBeCloseTo(0, 8);
      if (digest) expect(out.digest).toBe(digest);
      digest = out.digest;
      const ranges = out.mesh.flatMap((m) => m.surfaces ?? []);
      const treads = ranges.filter((p) => p.part.endsWith(".tread"));
      expect(treads).toHaveLength(21);
      const deck = out.mesh.find((m) => m.material === "levels:deck");
      if (!deck) throw Error();
      for (const [i, s] of treads.entries()) {
        const y = flight.a.at[1] - (3.77 * i) / 21;
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++)
          expect(deck.positions[3 * (deck.indices[j] ?? 0) + 1]).toBeCloseTo(y, 4);
      }
    }
    const cancelled = new AbortController();
    cancelled.abort();
    await expect(levelModel(plan, 0, undefined, cancelled.signal)).rejects.toThrow();
    await expect(levelModel(plan, 0, "link.unknown")).rejects.toThrow("Unknown module");
  });
  it("samples all ordered profile transitions with deterministic seeds", async () => {
    const core = gate("split", true).run;
    for (const [i, profile] of profiles.entries())
      for (const [j, endProfile] of profiles.entries()) {
        const r: Run = {
          ...core,
          a: { ...core.a, profile },
          b: { ...core.b, profile: endProfile },
        };
        const out = await buildModule(r, 501 + i * 7 + j, 2);
        expect(out.contact.every(Number.isFinite)).toBe(true);
        expect(out.stats.triangles).toBeGreaterThan(30);
      }
  });
  it("carries each local finish into the assembled shell without linking it to fixture power or LOD", async () => {
    const plan = planLevel({
      seed: 19017,
      rooms: [
        { id: "m", shape: "box", width: 10, finish: { courses: 6, deckJoints: 1 } },
        { id: "v", shape: "round", finish: { panels: 0, metal: 0, tilePitch: 0.67, dado: 0.28 } },
      ],
      links: [
        {
          id: "s",
          from: "m",
          to: "v",
          run: 13,
          bearing: 0,
          finish: { pipes: 3, lamps: 2, damage: 0 },
        },
      ],
      finish: { windows: 1, glass: 0.24, metal: 0.5, roughness: 0.56 },
    });
    const run = plan.links[0];
    if (!run) throw Error("Missing link");
    for (const lod of [0, 1, 2] as const) {
      const model = await levelModel(plan, lod);
      const draw = (id: string, paint: string) => {
        const mesh = model.meshes.find((m) => m.part === id && m.material === "levels:" + paint);
        if (!mesh) throw Error("Missing draw: " + id + "." + paint);
        return mesh;
      };
      expect(draw("cell.m", "wall").stock).toBe("stone");
      expect(draw("cell.m", "deck").stock).toBe("concrete");
      expect(draw("cell.v", "wall").stock).toBe("plaster");
      expect(draw("cell.v", "deck").stock).toBe("ceramic");
      expect(draw("cell.v", "glass")).toMatchObject({ stock: "glass", opacity: 0.24, metallic: 0 });
      expect(draw("link.s", "wall").stock).toBe("enamel");
      expect(draw("link.s", "deck").stock).toBe("metal");
      expect(draw("link.s", "wall").metallic).toBeLessThan(draw("link.s", "deck").metallic ?? 0);
      expect(draw("cell.v", "wall").roughness).toBeGreaterThan(
        draw("cell.v", "deck").roughness ?? 1,
      );
      expect(model.meshes.every((m) => !m.surfaceMap && !m.detail && !m.colors)).toBe(true);
      if (lod === 0) {
        expect(draw("link.s", "pipe").stock).toBe("enamel");
        expect(draw("link.s", "steel").stock).toBe("metal");
        expect(draw("link.s", "diffuser").stock).toBeUndefined();
        const off = await buildModule(
          { ...run, finish: { ...run.finish, glow: 0, light: 0xff0000 } },
          plan.seed,
          lod,
        );
        for (const mesh of off.mesh) {
          if (
            mesh.material === "levels:light" ||
            mesh.material === "levels:diffuser" ||
            mesh.material === "levels:button"
          ) {
            expect(mesh.emission).toBe(0);
            expect(mesh.stock).toBeUndefined();
          } else {
            expect(mesh).toEqual(
              model.meshes.find((m) => m.part === mesh.part && m.material === mesh.material),
            );
          }
        }
      }
    }
  });
  // Discovery is shared, but each published preset owns its entire LOD sweep.
  // The catalog can grow without one heavy layout hiding failures in later layouts.
  describe("discovered Levels workshop", async () => {
    const { builders, catalog } = await discover({
      "asset-packs/levels/gallery.ts": () => import("@scenurgy/levels-pack/gallery"),
    });

    it("exposes all six builders without warnings", () => {
      expect(catalog.warnings).toEqual([]);
      expect(catalog.items.map((item) => item.id).sort()).toEqual([
        "adapter",
        "chamber",
        "corridor",
        "gate",
        "layout",
        "stairs",
      ]);
    });

    for (const card of catalog.items) {
      for (const p of card.presets) {
        it(
          "checks " + card.key + " / " + p.name + " at all LODs",
          async () => {
            const b = builders.get(card.key);
            if (!b) throw Error("Missing Workshop: " + card.key);
            const stock = new Map<string, string>();
            let total = Infinity;
            for (const lod of [0, 1, 2] as const) {
              const m = await b.build({ ...p.values, lod });
              expect(measure(m).triangles).toBeLessThan(total);
              total = measure(m).triangles;
              for (const draw of m.meshes) {
                if (
                  !["levels:light", "levels:diffuser", "levels:button", "levels:leaves"].includes(
                    draw.material,
                  )
                ) {
                  const key = draw.part + "/" + draw.material;
                  if (!draw.stock) throw Error("Missing material finish: " + key);
                  if (stock.has(key) && stock.get(key) !== draw.stock)
                    throw Error("LOD changed finish: " + key);
                  stock.set(key, draw.stock);
                }
                let count = 0;
                for (const s of draw.surfaces ?? []) {
                  if (
                    s.firstIndex !== count ||
                    !s.part.startsWith(draw.part + ".") ||
                    s.indexCount % 3 !== 0
                  )
                    throw Error("Incomplete part mapping");
                  count += s.indexCount;
                }
                if (count !== draw.indices.length) throw Error("Unowned triangles");
              }
            }
          },
          25000,
        );
      }
    }

    it("honors custom layouts and rejects malformed intent", async () => {
      const layout = builders.get("levels/layout");
      if (!layout) throw Error();
      const layoutInput = {
        layout: JSON.stringify({
          decks: 2,
          count: 3,
          seed: 198,
          rooms: [{ id: "drum", shape: "round", width: 14.3 }],
        }),
        lod: 2,
        cut: 1,
      };
      expect((await layout.build(layoutInput)).facts?.Ports).toBe(8);
      await expect(
        layout.build({ ...layoutInput, layout: '{"impossible":true}' }),
      ).rejects.toThrow();
      expect(levelExamples.every((e) => planLevel(e.intent).links.length > 1)).toBe(true);
    }, 25000);
  });
});
