import { boundsTree } from "../../packages/asset-runtime/damage/joins";
import { describe, expect, it } from "vitest";
import type { FractureComponent, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import {
  createGalleryDamageSession as session,
  type GalleryDamageSession,
} from "@scenurgy/asset-runtime";

function requireValue<T>(v: T | undefined): T {
  if (v === undefined) throw new Error("Missing measured value");
  return v;
}
function plate(part: string, x: number, X: number, y = -0.2, Y = 0.2, z = 0): GalleryMesh {
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
  return {
    part,
    material: "plate-" + part,
    color: [0.31, 0.52, 0.64],
    positions: new Float32Array([x, y, z, X, y, z, X, Y, z, x, Y, z]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    surfaceMap: { width: 1, height: 1, uv, rgba: new Uint8Array([137, 142, 163, 255]) },
  };
}
function stock(
  part: string,
  structure: FractureComponent["structure"] = "carrier",
  supports?: readonly string[],
): FractureComponent {
  return {
    part,
    toughness: 0,
    roughness: 0.4,
    thickness: 0.03,
    dent: 0.7,
    structure,
    ...(supports && { supports }),
  };
}
function assembly(meshes: GalleryMesh[], components: FractureComponent[]): GalleryModel {
  return { meshes, fracture: { scale: 10, components } };
}
function hit(s: GalleryDamageSession, x = 0) {
  return requireValue(s.pick([x, 0, 5], [0, 0, -1]));
}
function beam() {
  return assembly(
    [
      plate("base", -3, -1),
      plate("neck", -1, 1),
      // Independent material draws and duplicate vertices; only sub-edges
      // coincide with the neck. The right piece is larger than the root.
      plate("rim", 1, 4, -0.2, 0),
      plate("paint", 1, 4, 0, 0.2),
      plate("light", 2.3, 2.8, -0.1, 0.1, 0.08),
      // A remote patch shares its semantic owner but no physical connection.
      plate("rim", 5, 6),
    ],
    [
      stock("base", "root"),
      stock("neck"),
      stock("rim"),
      stock("paint"),
      stock("light", "trim", ["rim"]),
    ],
  );
}
describe("Gallery fracture • connected sections", () => {
  it("separates a real T seam across draws, preserving transforms, maps and fresh material", () => {
    const model = beam(),
      s = session(model);
    const d = s.impact(hit(s), 1);
    expect(d.detached).toHaveLength(1);
    const g = requireValue(d.detached?.[0]);
    expect(g.sources).toEqual(expect.arrayContaining([1, 2, 3, 4, 6]));
    expect(g.position[0]).toBeGreaterThan(1);
    expect(g.velocity[0]).toBeGreaterThan(0);
    expect(Math.hypot(...g.spin)).toBeGreaterThan(0);
    expect(s.meshes[0]).toBe(model.meshes[0]);
    expect(s.meshes[5]).toBe(model.meshes[5]);
    expect(s.pick([2.5, 0, 5], [0, 0, -1])).toBeUndefined();
    expect(hit(s, -2).part).toBe("base");
    expect(hit(s, 5.5).part).toBe("rim");
    const i = g.sources.indexOf(2),
      piece = requireValue(g.meshes[i]),
      original = requireValue(model.meshes[2]);
    expect(piece.material).toBe(original.material);
    expect(piece.surfaceMap?.rgba).toBe(original.surfaceMap?.rgba);
    expect(piece.surfaceMap?.uv).toEqual(original.surfaceMap?.uv);
    expect(piece.normals).toEqual(original.normals);
    for (let k = 0; k < piece.positions.length; k++)
      expect(requireValue(piece.positions[k]) + requireValue(g.position[k % 3])).toBeCloseTo(
        requireValue(original.positions[k]),
        5,
      );
    expect(original.positions[0]).toBe(1);
    const replay = session(model);
    expect(replay.impact(hit(replay), 1).detached).toEqual(d.detached);
  });
  it("carries a distant dependency chain only on one whole, unambiguous moving support", () => {
    const model = beam();
    const s = session(
      assembly(
        [
          ...model.meshes,
          // The positive owner is split across draws but wholly moving. In
          // contrast, rim has one unrelated surviving patch at x = 5..6.
          plate("paint", 1.2, 1.8, 0.2, 0.4),
          plate("fan", 2, 3, 1, 1.4),
          plate("tag", 2, 3, 1.4, 1.6),
          plate("split", 2, 3, 2, 2.4),
          plate("braced", 2, 3, 3, 3.4),
          plate("ownEvidence", 2, 3, 4, 4.4),
          plate("joint", 2, 3, 5, 5.4),
        ],
        [
          ...requireValue(model.fracture).components,
          stock("fan", "trim", ["paint"]),
          stock("tag", "trim", ["fan"]),
          stock("split", "trim", ["rim"]),
          stock("braced", "trim", ["paint", "base"]),
          stock("ownEvidence", "carrier", ["paint"]),
          { ...stock("joint", "trim", ["paint"]), contactMount: true },
        ],
      ),
    );
    const result = s.impact(hit(s), 1);
    expect(result.detached?.[0]?.sources).toEqual(expect.arrayContaining([6, 7, 8]));
    const remaining = (y: number) => s.pick([2.5, y, 4], [0, 0, -1])?.part;
    expect(remaining(1.2)).toBeUndefined();
    expect(remaining(1.5)).toBeUndefined();
    expect(remaining(2.2)).toBe("split");
    expect(remaining(3.2)).toBe("braced");
    expect(remaining(4.2)).toBe("ownEvidence");
    expect(remaining(5.2)).toBe("joint");
  });
  it("does not pick an arbitrary moving group when two arms detach in different directions", () => {
    const s = session(
      assembly(
        [
          plate("base", -1, 1, -2, -0.8),
          plate("joint", -0.2, 0.2, -0.8, 0.2),
          plate("left", -3, -0.2),
          plate("right", 0.2, 3),
          plate("pair", -1, 1, 2, 2.4),
        ],
        [
          stock("base", "root"),
          stock("joint"),
          stock("left"),
          stock("right"),
          stock("pair", "trim", ["left", "right"]),
        ],
      ),
    );
    const result = s.impact(hit(s), 1);
    expect(result.detached?.length).toBeGreaterThanOrEqual(2);
    expect(s.pick([0, 2.2, 4], [0, 0, -1])?.part).toBe("pair");
  });
  it("sees a crossing interrupted by damage only after its last true alternate route is gone", () => {
    const road = (structural: boolean) =>
      session(
        assembly(
          [
            plate("left", -4, -1, -0.2, 1.4),
            plate("link", -1, 1),
            plate("right", 1, 4, -0.2, 1.4),
            plate("service", -1, 1, 1, 1.4),
          ],
          [
            stock("left", "root"),
            stock("link"),
            stock("right"),
            stock("service", structural ? "carrier" : "trim", ["left"]),
          ],
        ),
      );
    const intact = road(true),
      cosmetic = road(false);
    expect(intact.impact(hit(intact), 1).detached).toBeUndefined();
    expect(hit(intact, 3).part).toBe("right");
    const second = requireValue(intact.pick([0, 1.2, 3], [0, 0, -1]));
    expect(intact.impact(second, 1).detached).toHaveLength(1);
    expect(intact.pick([3, 0, 3], [0, 0, -1])).toBeUndefined();
    expect(cosmetic.impact(hit(cosmetic), 1).detached).toHaveLength(1);
  });
  it("uses actual perpendicular contacts but never a shared corner or a gap", () => {
    const panel = plate("upright", 0, 1);
    for (let k = 0; k < panel.positions.length; k += 3) {
      panel.positions[k + 2] = requireValue(panel.positions[k]);
      panel.positions[k] = 4;
    }
    const v = beam();
    const s = session(
      assembly(
        [...v.meshes, panel, plate("corner", 4, 4.6, 0.2, 0.9), plate("nearby", 4.001, 4.5)],
        [
          ...requireValue(v.fracture).components,
          stock("upright"),
          stock("corner"),
          stock("nearby"),
        ],
      ),
    );
    const side = () => s.pick([5, 0, 0.5], [-1, 0, 0]);
    expect(side()?.part).toBe("upright");
    const d = s.impact(hit(s), 1);
    expect(d.detached?.[0]?.sources).toContain(6);
    expect(side()).toBeUndefined();
    expect(s.pick([4.3, 0.35, 3], [0, 0, -1])?.part).toBe("corner");
    expect(hit(s, 4.3).part).toBe("nearby");
  });
  it("uses current surviving stock after a dent and does not let the lining rejoin it", () => {
    const s = session(assembly([plate("panel", -4, 4)], [stock("panel", "root")]));
    expect(s.deform(hit(s, 0.25), 0.45).detached).toBeUndefined();
    const old = hit(s, -2);
    const d = s.impact(hit(s, 0.25), 1);
    expect(d.detached).toHaveLength(1);
    expect(() => s.impact(old, 1)).toThrow(/outdated/);
    expect(s.pick([2, 0, 3], [0, 0, -1])).toBeUndefined();
    expect(s.deform(hit(s, -2), 0.5).changed.length).toBeGreaterThan(0);
    expect(hit(s, -3).part).toBe("panel");
    expect(s.pick([2, 0, 3], [0, 0, -1])).toBeUndefined();
  });
  it("keeps ordinary perforations local, including a preexisting disconnected strip", () => {
    const s = session(
      assembly(
        [plate("panel", -4, 4, -1, 1), plate("fin", -4, 4, -0.2, 0.2, 0.6)],
        [stock("panel", "root"), stock("fin")],
      ),
    );
    expect(s.impact(hit(s), 1).detached).toBeUndefined();
    expect(hit(s, 3).part).toBe("fin");
    expect(hit(s, -3).part).toBe("fin");
    expect(s.pick([3, 0.8, 3], [0, 0, -1])?.part).toBe("panel");
  });
  it("does not turn little breakaway fittings into persistent assemblies", () => {
    function release(size: number) {
      const s = session(
        assembly(
          [plate("clip", -0.1, 0.1), plate("sign", -size, size, -size, size, 1.5)],
          [stock("clip", "root"), stock("sign", "trim", ["clip"])],
        ),
      );
      const q = requireValue(s.pick([0, 0, -4], [0, 0, 1]));
      const delta = s.impact(q, 1);
      expect(s.pick([0, 0, -4], [0, 0, 1])).toBeUndefined();
      return delta;
    }
    expect(release(0.02).detached).toBeUndefined();
    expect(release(0.4).detached?.[0]?.sources).toEqual([1]);
  });
  it("retains the old local-only contract when no builder root is declared", () => {
    const s = session(assembly([plate("panel", -3, 4)], [stock("panel")]));
    expect(s.impact(hit(s), 1).detached).toBeUndefined();
    expect(hit(s, 2).part).toBe("panel");
    expect(hit(s, -2).part).toBe("panel");
  });
});

it("skips future IDs without changing exact bounds-query results or candidate order", () => {
  const faces = Array.from({ length: 96 }, (_, i) => {
    const x = (i * 23) % 17,
      z = (i * 44) % 29;
    return {
      lo: [x, -0.2, z] as const,
      hi: [x + 1, 0.2, z + 1.6] as const,
      center: [x + 0.5, 0, z + 0.8] as const,
    };
  });
  const index = boundsTree(
    faces,
    Int32Array.from(faces.keys(), (v) => faces.length - 1 - v),
  );
  for (const face of faces) {
    const all: number[] = [];
    index.visit(face, 0.07, (id) => all.push(id));
    for (const before of [0, 7, 41, 80, faces.length]) {
      const prefix: number[] = [];
      index.visit(face, 0.07, (id) => prefix.push(id), before);
      expect(prefix).toEqual(all.filter((id) => id < before));
    }
  }
});
