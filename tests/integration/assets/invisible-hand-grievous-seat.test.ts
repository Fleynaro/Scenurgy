import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import { buildGrievousBridgeExterior } from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/exterior";
import { grievousAftPortal } from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/reference-frame";
import { buildGrievousStructure } from "../../../asset-packs/star-wars/levels/invisible-hand/grievous-bridge/structure";
import { metres } from "../../../asset-packs/star-wars/spacecraft/ships/cruiser/mesh";
import { construction } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/construction";
import { hull } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/fittings";
import { decodeHandParameters } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/parameters";
import { grievousSpineEnd, grievousSpinePortal, handRoomPoint } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/room-mounts";
import { wing } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/shell";
import { Skin } from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/skin";
import { axisHit } from "./starship-probes";

const owner = "bridge.grievous-seat";
const lods = [0, 1, 2] as const;
const locallyAdmitted = (positions: Float32Array, vi: number): Vec3 =>
  [positions[vi * 3]!, positions[vi * 3 + 1]!, positions[vi * 3 + 2]!];
const error = (a: Vec3, b: Vec3) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** A matching plane still needs the actual aperture perimeter, not only
 * one point whose depth is accidentally right. */
const admits = (witnesses: readonly Vec3[], expected: readonly Vec3[]) =>
  expected.every((p) => witnesses.some((q) => error(p, q) < 0.00015));
const surfaces = (m: GalleryMesh) =>
  (m.surfaces ?? []).map((s) => ({ mesh: m, range: s, part: s.part, appearance: m.material }));

describe("Grievous rear entrance mechanically couples to the original forecastle", () => {
  it.each(lods)("mates the actual rear rim without a step or stock cap at LOD %s", (lod) => {
    for (const [length, beam] of [[800, 90], [1088, 100], [1500, 110]] as const) {
      const p = decodeHandParameters({ length, beam, embeddedLevels: false });
      const full = decodeHandParameters({ length, beam, embeddedLevels: true });
      const stock = new Skin("hull", p, lod).build(hull);
      const installed = new Skin("hull", full, lod).build(hull);
      const wingStock = new Skin("portWing", p, lod, -1).build((m) => wing(m, 1729));
      const roof = [...stock, ...wingStock].flatMap((mesh) =>
        mesh.surfaces.map((range) => ({ mesh, range, part: range.slot, appearance: range.slot })),
      );
      const join = roof.filter((s) => s.part.startsWith(owner + "."));
      expect(join.length).toBeGreaterThan(0);
      expect(stock.map((m) => m.id)).toEqual(installed.map((m) => m.id));
      for (const [i, m] of stock.entries()) {
        expect(m.positions.every((x, j) => x === installed[i]?.positions[j])).toBe(true);
        expect(m.indices.every((x, j) => x === installed[i]?.indices[j])).toBe(true);
        for (let j = 0; j < m.normals.length; j += 3)
          expect(Math.hypot(m.normals[j]!, m.normals[j + 1]!, m.normals[j + 2]!)).toBeCloseTo(1, 5);
      }

      const rim = grievousAftPortal.station;
      const frame = ([x, y, z]: Vec3) => handRoomPoint("grievous", [x, y, z], p);
      const front = metres(p, [0, grievousSpinePortal.floor, grievousSpineEnd.z]);
      const tail = metres(p, [0, grievousSpinePortal.floor, grievousSpinePortal.back]);
      const local = grievousAftPortal.half.flatMap(([x,y]): Vec3[] => [[x,y,rim],[-x,y,rim]]);
      const expected = local.map(frame);
      const host = join.flatMap(({ mesh, range }) =>
        [...mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)]
          .map((vi) => locallyAdmitted(mesh.positions, vi)),
      );
      const exterior = buildGrievousBridgeExterior(lod).flatMap(surfaces);
      const rear = exterior.filter((s) => s.part.startsWith("grievous.exterior.portal."));
      const actual = rear.flatMap(({ mesh, range }) =>
        [...mesh.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)]
          .map((vi) => frame(locallyAdmitted(mesh.positions, vi))),
      );
      expect(admits(host, expected)).toBe(true);
      expect(admits(actual, expected)).toBe(true);
      for (const dz of [-0.12, 0.12]) {
        const mistaken = actual.map(([x, y, z]): Vec3 => [x, y, z + dz]);
        expect(admits(mistaken, expected)).toBe(false);
      }
      // A room yawed around the centre of the seam still agrees on that
      // centre, but the two jambs no longer lie on the stock's flat plane.
      const yaw = 0.034906585; // two degrees, enough to split the visible seam
      const crooked = actual.map(([x, y, z]): Vec3 => [
        x * Math.cos(yaw) + (z - front[2]) * Math.sin(yaw),
        y,
        front[2] + (z - front[2]) * Math.cos(yaw) - x * Math.sin(yaw),
      ]);
      expect(admits(crooked, expected)).toBe(false);
      const stockFloor = axisHit(join, 0.143, (tail[2] + front[2]) / 2, 1, 1, front[1] + 0.12);
      expect(stockFloor?.height).toBeCloseTo(front[1], 4);
      const threshold = buildGrievousStructure(lod).flatMap(surfaces)
        .filter((s) => s.part === "grievous.structure.deck.aft.threshold");
      const roomFloor = axisHit(threshold, 0.147, -10.0, 1, 1);
      expect(roomFloor?.height).toBeCloseTo(0, 4);
      expect(frame([0, roomFloor?.height ?? NaN, -10.0])[1]).toBeCloseTo(front[1], 4);

      for (const off of [p, full]) {
        // Explicit non-solid declarations have no shape or position. Every shaped
        // stock box, including triggers, still participates in the admission probe.
        const boxes = construction(off).colliders
          .filter((c) => c.response !== "none")
          .filter((c) => c.shape.kind === "box");
        const collar = boxes.filter((c) => c.part === owner);
        expect(collar.map((c) => c.id).sort()).toEqual(
          ["floor", "head", "port", "starboard"].map((id) => owner + "." + id),
        );
        const openUntil = front[2] + 0.20 * (length / 1000);
        const start = tail[2] + 0.06 * (length / 1000);
        // Probe the new connection as a volume, not just an axial centre
        // line. Do not ignore stock colliders. The real door leaf belongs
        // to the furnished cabin and is not part of this stock probe.
        for (const x of [-1.75, 0.11, 1.75]) for (const y of [0.23, 1.23, 2.22]) {
          const [a,b] = frame([x,y,rim]);
          const hit = axisHit(roof, a, b, 2, -1, start);
          expect(hit === undefined || hit.height > openUntil).toBe(true);
          const obstruction = boxes.some((c) => {
            if (c.shape.kind !== "box") return false;
            const [mx,my,mz] = c.pose.position;
            const [w,h,d] = c.shape.size;
            return Math.abs(a-mx) < w/2 && Math.abs(b-my) < h/2 &&
              Math.max(start,mz-d/2) < Math.min(openUntil,mz+d/2);
          });
          expect(obstruction).toBe(false);
        }
      }
      for (const s of [-1, 1]) {
        const [x,y] = frame([s*3.1, 1.2, rim]);
        const cap = axisHit(roof, x, y, 2, 1, front[2] + 0.14);
        expect(cap?.part).toBe(owner + ".steel");
        expect(cap?.height).toBeCloseTo(front[2], 4);
      }
    }
  });
});
