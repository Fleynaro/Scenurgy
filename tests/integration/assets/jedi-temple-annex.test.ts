import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { baseFinish, buildModule, matchPassageEndpoint, type Run } from "@scenurgy/levels-pack";
import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/star-wars-pack/gallery";
import pack from "@scenurgy/star-wars-pack/manifest";
import { verifyJediHall, type TempleHall } from "@scenurgy/star-wars-pack/levels/jedi-temple/halls";
import {
  jediAnnexBuilders,
  buildTerminalColonnade,
  buildBlueColonnade,
  buildBriefingRoom,
  buildAnalysisRoom,
  buildStackHall,
  buildBeaconRoom,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/annex";

/** Independent, two-sided ray in a principal direction. Check real
 * triangles and their slot owners, not the builder's plan or bounds. */
function hit(r: TempleHall, at: Vec3, axis: 0 | 1 | 2, sign: number, solid: boolean) {
  let distance = Infinity,
    part = "";
  const u = (axis + 1) % 3,
    v = (axis + 2) % 3;
  for (const m of solid
    ? [{ positions: r.contact, indices: undefined, surfaces: undefined }]
    : r.complete) {
    const p = m.positions;
    for (let i = 0; i < (m.indices?.length ?? p.length / 3); i += 3) {
      const a = 3 * (m.indices?.[i] ?? i),
        b = 3 * (m.indices?.[i + 1] ?? i + 1),
        c = 3 * (m.indices?.[i + 2] ?? i + 2);
      const dx = (at[u] ?? NaN) - (p[a + u] ?? NaN),
        dy = (at[v] ?? NaN) - (p[a + v] ?? NaN);
      const bx = (p[b + u] ?? NaN) - (p[a + u] ?? NaN),
        by = (p[b + v] ?? NaN) - (p[a + v] ?? NaN);
      const cx = (p[c + u] ?? NaN) - (p[a + u] ?? NaN),
        cy = (p[c + v] ?? NaN) - (p[a + v] ?? NaN);
      const det = bx * cy - by * cx;
      if (Math.abs(det) < 1e-10) continue;
      const f = (dx * cy - dy * cx) / det,
        g = (dy * bx - dx * by) / det;
      if (f < -1e-6 || g < -1e-6 || f + g > 1.000001) continue;
      const d =
        ((1 - f - g) * (p[a + axis] ?? NaN) +
          f * (p[b + axis] ?? NaN) +
          g * (p[c + axis] ?? NaN) -
          at[axis]) *
        sign;
      if (d <= 0.00001 || d >= distance) continue;
      distance = d;
      part =
        m.surfaces?.find((s) => i >= s.firstIndex && i < s.firstIndex + s.indexCount)?.part ?? "";
    }
  }
  return { distance, part };
}

for (const b of jediAnnexBuilders) {
  it(
    b.id + " validates every preset on each real LOD and resolves the installed symbols",
    async () => {
      const manifest = (await pack.assets()).current.manifest;
      const ids = new Set<string>(manifest.symbols.map((s) => s.id));
      expect(b.card.presets).toHaveLength(3);
      for (const preset of b.card.presets) {
        const digests = new Set<string>();
        let prev = Infinity;
        for (const lod of [0, 1, 2] as const) {
          const output = await b.build(lod, preset.values);
          const stats = await verifyJediHall(output);
          expect(stats.triangles).toBeLessThan(prev);
          prev = stats.triangles;
          expect(output.construction.parts.every((p) => ids.has(p.type))).toBe(true);
          expect(
            output.construction.slots.every((s) => ids.has(s.substance) && ids.has(s.appearance)),
          ).toBe(true);
          const digest = createHash("sha256")
            .update(output.contact)
            .update(
              JSON.stringify([
                output.sockets,
                output.construction.supports,
                output.construction.attachments,
              ]),
            )
            .digest("hex");
          digests.add(digest);
          if (lod === 1) {
            const model = await b.card.build({ ...preset.values, lod });
            expect(model.meshes.length).toBe(output.meshes.length);
          }
        }
        expect(digests.size).toBe(1);
      }
    },
    30000,
  );
}

for (const build of [buildTerminalColonnade, buildBlueColonnade])
  for (const turn of [-1, 1]) {
    it(
      build.name +
        " turns " +
        String(turn) +
        " quarter and physically reaches a separate Levels run and a spur",
      async () => {
        const width = 8.4,
          depth = 22.3,
          len = 11.2,
          r = width / 2,
          z = depth / 2 - width;
        for (const lod of [0, 1, 2] as const) {
          const room = await build(lod, {
            turn,
            width,
            depth,
            returnLength: len,
            sidePort: -turn,
            piers: 7,
          });
          const exit = room.sockets.find((s) => s.via === "back");
          const spur = room.sockets.find((s) => s.via.startsWith("spur"));
          if (!exit || !spur) throw Error("Missing physical side exit");
          expect(room.sockets).toHaveLength(3);
          expect(exit.at).toEqual([turn * (r + len), 0, z + r]);
          expect(Math.cos(exit.yaw)).toBeCloseTo(turn, 9);
          expect(Math.cos(spur.yaw)).toBeCloseTo(-turn, 9);
          const samples: Vec3[] = [];
          for (const lateral of [-0.48, 0, 0.48]) {
            const rho = r + lateral;
            for (let i = 0; i <= 16; i++) {
              const angle = (i * Math.PI) / 32;
              samples.push([turn * (r - rho * Math.cos(angle)), 1.79, z + rho * Math.sin(angle)]);
            }
            samples.push(
              [-turn * lateral, 1.79, z - 0.11],
              [turn * (r + 0.11), 1.79, z + rho],
              [turn * (r + len - 0.12), 1.79, z + rho],
            );
          }
          for (const solid of [false, true]) {
            for (const point of samples)
              expect(hit(room, point, 1, -1, solid).distance).toBeCloseTo(1.79, 5);
            // Axial rays see the far side of the bend; not an invisible wall
            // between the separately constructed turn and its adjoining legs.
            expect(hit(room, [0.13, 1.55, -depth / 2 + 0.1], 2, 1, solid).distance).toBeGreaterThan(
              depth - 0.8,
            );
            expect(hit(room, [0, 1.5, z + r], 0, turn, solid).distance).toBe(Infinity);
            expect(hit(room, [0, 1.5, spur.at[2]], 0, -turn, solid).distance).toBe(Infinity);
          }
          for (const socket of [exit, spur]) {
            const dx = Math.cos(socket.yaw),
              a = socket.at;
            const run: Run = {
              id: "annex-connection",
              from: "annex",
              to: "other",
              a: socket,
              b: { ...socket, at: [a[0] + dx * 4, 0, a[2]], yaw: socket.yaw + Math.PI },
              turn: 0,
              length: 4,
              steps: 0,
              finish: baseFinish,
              door: "none",
              open: true,
            };
            expect(matchPassageEndpoint(socket, run)).toBe(0);
            const next = await buildModule(run, 17, lod === 0 ? 2 : 0);
            const mate = next.construction.attachments[0];
            const host = room.construction.attachments.find(
              (t) => t.pose.position[0] === a[0] && t.pose.position[2] === a[2],
            );
            if (!host || !mate) throw Error("Bad joint");
            expect(host.pose.position).toEqual(mate.pose.position);
            expect(
              host.pose.rotation.reduce((dot, u, i) => dot + u * (mate.pose.rotation[i] ?? 0), 0),
            ).toBeCloseTo(0, 7);
            const portSide = { ...room, contact: next.contact };
            expect(hit(room, [a[0] - dx * 0.09, 1, a[2]], 1, -1, true).distance).toBeCloseTo(1, 5);
            expect(hit(portSide, [a[0] + dx * 0.09, 1, a[2]], 1, -1, true).distance).toBeCloseTo(
              1,
              5,
            );
          }
        }
      },
      30000,
    );
  }
it("allows a change in reach, rejects bogus branches and preserves a physically closed end", async () => {
  expect(() => buildTerminalColonnade(1, { turn: 0.5 })).toThrow();
  expect(() => buildBlueColonnade(1, { sidePort: 2 })).toThrow();
  const r = await buildTerminalColonnade(2, {
    depth: 21,
    turn: -1,
    returnLength: 8,
    width: 7.2,
    rearExit: false,
  });
  expect(r.sockets).toHaveLength(1);
  for (const solid of [false, true])
    expect(hit(r, [0, 1, 6.9], 0, -1, solid).distance).toBeLessThan(11.6);
});
it("distinguishes record rows and the continuous floor on the two sides of the longitudinal aisle", async () => {
  const r = await buildStackHall(0, { rows: 23, occupancy: 1, seed: 992 });
  const one = hit(r, [0, 0.65, -3.65], 0, 1, false);
  const two = hit(r, [0, 1.05, -3.65], 0, 1, false);
  expect(one.part).toContain("bank1-0.row");
  expect(two.part).not.toBe(one.part);
  for (const solid of [true, false])
    expect(hit(r, [0.17, 0.9, -1], 1, -1, solid).distance).toBeCloseTo(0.9, 5);
});
it("separates the physical bridge, stair and console recess", async () => {
  const r = await buildBeaconRoom(1, { steps: 4, drop: 0.72, spine: 4.2 });
  expect(hit(r, [0, 1, 0], 1, -1, true).distance).toBeCloseTo(1);
  for (let i = 0; i < 4; i++)
    expect(hit(r, [2.1 + (i + 0.5) * 0.31, 1, 0], 1, -1, true).distance).toBeCloseTo(1 + 0.18 * i);
  expect(hit(r, [4, 1, 0], 1, -1, true).distance).toBeCloseTo(1.72);
});
it("exposes an unobstructed lower exit, while the hologram remains optical only", async () => {
  const r = await buildBriefingRoom(0, { width: 14.4, globe: 2.1, drop: 2, rearExit: true });
  expect(r.sockets[1]?.at[1]).toBe(-2);
  expect(hit(r, [0, -0.63, 4.15], 2, 1, true).distance).toBe(Infinity);
  expect(hit(r, [0, 1.5, -1.6], 2, 1, false).part).toContain("projection");
  expect(hit(r, [0, 1.5, -1.6], 2, 1, true).distance).toBeGreaterThan(5);
});
it("uses a lowered physical laboratory deck, not a painted ring", async () => {
  const r = await buildAnalysisRoom(2, { width: 15, depth: 15, drop: 1.11, well: 4.3 });
  const edge = hit(r, [2.79, 1, 0.41], 1, -1, true);
  expect(edge.distance).toBeCloseTo(2.11);
  expect(hit(r, [0.3, 1, 4.9], 1, -1, true).distance).toBeCloseTo(1);
});
it("keeps the largest rack population within the optical lease", async () => {
  const out = await buildStackHall(0, {
    depth: 18,
    banks: 3,
    rows: 36,
    cells: 27,
    occupancy: 1,
    thickness: 2.4,
    panels: 12,
  });
  expect(out.facts.Triangles).toBeLessThan(245000);
  expect(out.facts["Resident bytes"]).toBeLessThan(24 * 1024 * 1024);
});

it("discovers every annex exactly once via the installed Models entry and can render a variation", async () => {
  for (const b of jediAnnexBuilders) {
    const cards: GalleryBuilder[] = gallery.filter((c) => c.id === b.id);
    expect(cards).toHaveLength(1);
    const card = cards[0],
      preset = card?.presets[2];
    if (!card || !preset) throw Error("Annex missing from Models");
    expect(card.name).toBe(b.card.name);
    expect(card.presetSheet?.columns).toBe(3);
    expect((await card.build({ ...preset.values, lod: 2 })).meshes.length).toBeGreaterThan(1);
  }
});
