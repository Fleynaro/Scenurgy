import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  checkedGalleryValues,
  composePoses,
  type GalleryBuilder,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  Jig,
  PalaceKit,
  appendPalaceBay,
  buildPalaceComponent,
  buildPalaceInterior,
  checkPalaceJoin,
  interiorPresets,
  palaceDefaults,
  planPalaceInterior,
  resolveInterior,
  verifyPalaceInterior,
} from "@scenurgy/star-wars-pack/levels/theed-palace-interiors";

/** Extract actual indexed points, including furniture that could accidentally
 * seal a doorway, rather than trusting a successful socket match. */
function soup(meshes: readonly GalleryMesh[]) {
  const result = new Float32Array(meshes.reduce((n, m) => n + 3 * m.indices.length, 0));
  let i = 0;
  for (const m of meshes)
    for (const j of m.indices)
      for (let k = 0; k < 3; k++) result[i++] = m.positions[j * 3 + k] ?? NaN;
  return result;
}
/** An axis-aligned ray, computed in projection with barycentric weights.
 * @param normal - Axis along which to cast. @param a - First transverse
 * coordinate. @param b - Second coordinate. @returns Intersected planes.
 * Cyclic projections: normal Z -> X,Y; normal Y -> Z,X; normal X -> Y,Z. */
function hits(data: Float32Array, normal: number, a: number, b: number) {
  const xs: number[] = [],
    u = (normal + 1) % 3,
    v = (normal + 2) % 3;
  for (let j = 0; j < data.length; j += 9) {
    const x = data[j + u] ?? NaN,
      y = data[j + v] ?? NaN;
    const dx = (data[j + 3 + u] ?? NaN) - x,
      dy = (data[j + 3 + v] ?? NaN) - y;
    const rx = (data[j + 6 + u] ?? NaN) - x,
      ry = (data[j + 6 + v] ?? NaN) - y;
    const d = dx * ry - dy * rx;
    if (Math.abs(d) < 1e-11) continue;
    const p = ((a - x) * ry - (b - y) * rx) / d,
      q = ((b - y) * dx - (a - x) * dy) / d;
    if (p >= 0 && q >= 0 && p + q <= 1)
      xs.push(
        (1 - p - q) * (data[j + normal] ?? NaN) +
          p * (data[j + 3 + normal] ?? NaN) +
          q * (data[j + 6 + normal] ?? NaN),
      );
  }
  return xs;
}
describe("Theed interior construction kit", () => {
  for (const [name, controls] of Object.entries(palaceDefaults))
    it(
      "builds and verifies " + name + " at every LOD with stable contacts and sockets",
      async () => {
        let first: string | undefined,
          firstContacts: string | undefined,
          previous = Infinity;
        for (const lod of [0, 1, 2] as const) {
          const room = await buildPalaceInterior(lod, { ...controls, cutaway: false });
          const result = await verifyPalaceInterior(room);
          expect(result.triangles).toBeLessThan(previous);
          previous = result.triangles;
          const contacts = createHash("sha256").update(room.contact).digest("hex");
          const stable = JSON.stringify([
            room.construction.attachments,
            room.construction.supports,
          ]);
          expect(stable).toEqual(first ?? stable);
          first = stable;
          expect(contacts).toBe(firstContacts ?? contacts);
          firstContacts = contacts;
          expect(room.construction.colliders[0]).toMatchObject({
            shape: { digest: contacts, kind: "mesh" },
          });
          expect(
            room.meshes.every(
              (m) => m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite),
            ),
          ).toBe(true);
          const physical = room.construction;
          expect(
            physical.lods.every(
              (l) => l.ports.length === physical.attachments.length + physical.supports.length,
            ),
          ).toBe(true);
          const glass = physical.slots.filter((s) => s.optical.kind === "transmissive");
          expect(glass.length > 0).toBe(controls.sideWindows > 0 || controls.rearWindow);
          // Keep the ray inside a 70 cm slab around each real wall, not the
          // distant corridor, opposite wall or another floor of the same room.
          if (lod === 0)
            for (const data of [room.contact, soup(room.complete)])
              for (const { socket } of room.plan.mouths) {
                for (const t of [-0.496, 0.055, 0.497])
                  for (const dy of [0.037, socket.height * 0.58, socket.height - 0.023]) {
                    const intercept = hits(data, 2, t * socket.width, socket.at[1] + dy);
                    expect(intercept.some((z) => Math.abs(z - socket.at[2]) < 0.67)).toBe(false);
                  }
                expect(
                  hits(data, 2, socket.width * 0.5 + 0.14, socket.at[1] + 0.67).some(
                    (z) => Math.abs(z - socket.at[2]) < 0.67,
                  ),
                ).toBe(true);
              }
        }
      },
      15000,
    );
  it("binds real corridor runs; rejects mismatches despite a coincident datum", async () => {
    const overrides = {
      ...palaceDefaults.northern,
      corridor: true,
      returnTurn: 23.5,
      portalWidth: 3.83,
      portalHeight: 3.41,
      cutaway: false,
    };
    const room = await buildPalaceInterior(2, overrides);
    await verifyPalaceInterior(room);
    const entry = room.plan.mouths.find((m) => m.socket.via === "entry");
    if (!entry) throw Error("No entry sweep");
    const { socket, run } = entry;
    expect(matchPassageEndpoint(socket, run)).toBe(0);
    expect(() => matchPassageEndpoint({ ...socket, width: socket.width + 0.01 }, run)).toThrow();
    expect(() => matchPassageEndpoint({ ...socket, profile: "round" }, run)).toThrow();
    expect(() => matchPassageEndpoint({ ...socket, yaw: socket.yaw + Math.PI }, run)).toThrow();
    expect(
      room.construction.attachments.filter((p) => p.contract === "levels:Passage").length,
    ).toBeGreaterThan(2);
  });
  it("retains two independently supported flights above a usable lower passage", async () => {
    const room = await buildPalaceInterior(1, {
      ...palaceDefaults.foyer,
      width: 18.73,
      steps: 29,
      stairRise: 5.51,
      stairRun: 8.1,
      portalWidth: 4.6,
      portalHeight: 4.1,
      landingDepth: 3.55,
    });
    expect(room.flights).toHaveLength(2);
    expect(room.plan.mouths.map((p) => p.socket.at[1]).sort()).toEqual([0, 0, 5.51]);
    for (const flight of room.flights)
      for (let i = 0; i < 29; i++) {
        const planes = hits(room.contact, 1, flight.z0 + flight.dz * (i + 0.31), flight.x + 0.042);
        expect(planes.some((y) => Math.abs(y - (i + 1) * flight.dh) < 1e-5)).toBe(true);
      }
    expect(room.construction.supports.filter((p) => p.id.includes(".tread."))).toHaveLength(58);
    expect(
      hits(room.contact, 1, room.plan.c.depth / 2 - 1.8, 0.181).some((y) => y > 0 && y < 4.13),
    ).toBe(false);
  });
  it("splices an independent rotated bay and checks its actual width, position and facing", () => {
    const k = new PalaceKit(palaceDefaults.northern, 1),
      f = new Jig([-1.7, 0.8, 2.6], 0.71);
    const [, a] = appendPalaceBay(k, f, "west.0", 4.7, "window");
    const [b] = appendPalaceBay(k, f.move(4.25, 0, 0), "west.1", 3.8, "panel");
    checkPalaceJoin(a, b);
    expect(() => {
      checkPalaceJoin(a, a);
    }).toThrow();
    expect(() => {
      checkPalaceJoin(a, { ...b, height: b.height + 0.02 });
    }).toThrow();
    expect(() => {
      checkPalaceJoin(a, { ...b, pose: { ...b.pose, position: [1, 2, 3] } });
    }).toThrow();
  });
  it("tests a true empty window, a translucent pane and a solid bolted door at the same point", async () => {
    const c = palaceDefaults.northern;
    for (const fill of ["window", "door", "panel"] as const) {
      for (const glassOpacity of [0, 0.66]) {
        const module = await buildPalaceComponent("bay", 1, { ...c, glassOpacity }, fill);
        await verifyPalaceInterior(module);
        const expected = fill !== "window" || glassOpacity > 0;
        for (const triangles of [module.contact, soup(module.complete)]) {
          expect(hits(triangles, 2, 0.381, 5.61).length > 0).toBe(expected);
        }
      }
    }
  });
  it("binds nested palace furniture in host-local coordinates without baking it into the shell", async () => {
    const enabled = await buildPalaceInterior(2, palaceDefaults.throne);
    const removed = await buildPalaceInterior(2, {
      ...palaceDefaults.throne,
      lamps: false,
      throne: false,
      chairs: 0,
    });
    expect(removed.facts.Fittings).toBe(0);
    expect(enabled.plan.mouths).toEqual(removed.plan.mouths);
    expect(removed.construction.parts.some((p) => p.id.startsWith("seat.royal."))).toBe(false);
    const hosts = new Map(enabled.construction.parts.map((p) => [p.id, p]));
    for (const m of enabled.mounts) {
      const part = hosts.get(m.target.part);
      if (!part) throw Error("Missing mount host");
      const pose = composePoses(part.pose, m.target.pose);
      pose.position.forEach((v, i) => {
        expect(v).toBeCloseTo(m.at[i] ?? NaN, 6);
      });
    }
  });
  it("edits three free-standing component cards plus the four room presets without per-name geometry dispatch", async () => {
    const sub = cards.filter((c: GalleryBuilder) =>
      [
        "theed-palace-bay",
        "theed-palace-column",
        "theed-palace-stairs",
        "theed-palace-interiors",
      ].includes(c.id),
    );
    expect(sub).toHaveLength(4);
    expect(interiorPresets).toHaveLength(4);
    for (const card of sub)
      for (const example of card.presets) {
        const model = await card.build({ ...checkedGalleryValues(card, example.values), lod: 2 });
        expect(model.meshes.length).toBeGreaterThan(0);
      }
  });
  it("rejects incompatible geometry instead of placing a hidden obstruction", () => {
    for (const input of [
      { stairs: true, lanes: 1 },
      { bays: 3, sideWindows: 3, sideDoors: 1 },
      { rearWindow: true, rearExit: true },
      { columns: 2.3 },
      { width: Infinity },
      { steps: 0 },
    ]) {
      expect(() => resolveInterior(input)).toThrow();
    }
    expect(() =>
      planPalaceInterior({ ...palaceDefaults.foyer, stairRise: 6.1, height: 8 }),
    ).toThrow();
  });
});
