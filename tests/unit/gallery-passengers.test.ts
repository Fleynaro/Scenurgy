import { describe, it, expect } from "vitest";
import {
  createGalleryDamageSession as session,
  type GalleryDamageSession,
} from "@scenurgy/asset-runtime";
import type { FractureComponent, GalleryMesh } from "@scenurgy/asset-sdk";

function sheet(
  part: string,
  left: number,
  right: number,
  y = -0.2,
  top = 0.2,
  depth = 0,
): GalleryMesh {
  return {
    part,
    material: "alloy",
    color: [0.4, 0.4, 0.4],
    positions: new Float32Array([
      left,
      y,
      depth,
      right,
      y,
      depth,
      right,
      top,
      depth,
      left,
      top,
      depth,
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
}
function stock(part: string, traits: Partial<FractureComponent> = {}): FractureComponent {
  return { part, thickness: 0.025, toughness: 0, roughness: 0, ...traits };
}
const body = stock("base", { structure: "root" });
function create(meshes: GalleryMesh[], components: FractureComponent[], k = 1) {
  return session({
    fracture: {
      scale: 10 * k,
      components: components.map((c) => ({ ...c, thickness: c.thickness * k })),
    },
    meshes: meshes.map((m) => ({ ...m, positions: m.positions.map((n) => n * k) })),
  });
}
function pick(s: GalleryDamageSession, x: number, y = 0) {
  const k = s.scale / 10;
  return s.pick([x * k, y * k, 5 * k], [0, 0, -1]);
}
function cut(s: GalleryDamageSession, x = 0, y = 0) {
  const hit = pick(s, x, y);
  if (!hit) throw Error("Missing joint");
  return s.impact(hit, 1);
}
describe("Unmarked stock • prior load path, never an invented weld", () => {
  it("splits an unsupported owner across draws, not the opposite mount or an old gap with the same ID", () => {
    const base = [
      sheet("base", -4, -1),
      sheet("rail", -1, 3),
      sheet("rail", 3, 5),
      sheet("rail", 6, 7),
    ];
    const s = create(base, [body, stock("rail")]);
    const d = cut(s);
    const piece = d.detached?.[0];
    expect(piece?.sources).toEqual(expect.arrayContaining([1, 2, 4]));
    expect(Math.hypot(...(piece?.velocity ?? [0, 0, 0]))).toBeGreaterThan(0);
    expect(pick(s, -0.93)?.part).toBe("rail");
    expect(pick(s, 4)).toBeUndefined();
    expect(pick(s, 6.5)?.part).toBe("rail");
    expect(base[2]?.positions[0]).toBe(3);
  });
  it("follows a split carrier across a multi-owner chain; a decorative bridge cannot hold either side", () => {
    const s = create(
      [
        sheet("base", -4, -1, -0.2, 2),
        sheet("beam", -1, 1),
        sheet("panel", 1, 2, -0.2, 2),
        sheet("bracket", 2, 3),
        sheet("cover", -1, 1, 1, 2),
        sheet("independent", 3, 4, 0.2, 0.8),
        sheet("suspended", 3.001, 4),
      ],
      [
        body,
        stock("beam", { structure: "carrier" }),
        stock("panel"),
        stock("bracket"),
        stock("cover", { structure: "trim" }),
        stock("independent"),
        stock("suspended"),
      ],
    );
    const d = cut(s);
    expect(d.detached).toHaveLength(1);
    expect(d.detached?.[0]?.sources).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(pick(s, 0.9)).toBeUndefined();
    expect(pick(s, 2.5)).toBeUndefined();
    expect(pick(s, 0, 1.5)?.part).toBe("cover");
    expect(pick(s, 3.5, 0.4)?.part).toBe("independent");
    expect(pick(s, 3.5)?.part).toBe("suspended");
  });
  it("keeps a real second connection until its own failure, including a support wholly removed", () => {
    const s = create(
      [
        sheet("base", -4, -0.16, -0.2, 2.2),
        sheet("pin", -0.16, 0.16),
        sheet("pin", -0.16, 0.16, 1.8, 2.2),
        sheet("shelf", 0.16, 4, -0.2, 2.2),
      ],
      [body, stock("pin"), stock("shelf")],
    );
    expect(cut(s).detached).toBeUndefined();
    expect(pick(s, 3)?.part).toBe("shelf");
    expect(cut(s, 0, 2).detached?.[0]?.sources).toContain(3);
    expect(pick(s, 3)).toBeUndefined();
  });
  it.each([0.01, 1, 113.7])("accepts only a shallow face overlap at scale factor %s", (k) => {
    const s = create(
      [
        sheet("base", -4, -1),
        sheet("beam", -1, 4),
        // One real facing patch, one displaced along the normal, and one in
        // the same shallow slab but touching the projection at one edge only.
        sheet("shim", 1, 2, -0.12, 0.12, 0.00004),
        sheet("hover", 2, 3, -0.12, 0.12, 0.001),
        sheet("off", 1, 2, 0.2, 0.9, 0.00004),
        sheet("paint", 2, 3, -0.12, 0.12, 0.00004),
      ],
      [
        body,
        stock("beam", { structure: "carrier" }),
        stock("shim"),
        stock("hover"),
        stock("off"),
        stock("paint", { structure: "trim" }),
      ],
      k,
    );
    const d = cut(s);
    expect(d.detached?.[0]?.sources).toEqual(expect.arrayContaining([1, 2, 5]));
    expect(pick(s, 1.5)).toBeUndefined();
    expect(pick(s, 2.5)?.part).toBe("hover");
    expect(pick(s, 1.5, 0.5)?.part).toBe("off");
  });
  it("leaves an explicit independent support and a rootless local-only recipe authoritative", () => {
    const s = create(
      [sheet("base", -4, -1), sheet("beam", -1, 4), sheet("trim", 1, 2, -0.2, 0.2, 0.00002)],
      [body, stock("beam", { structure: "carrier" }), stock("trim", { supports: ["base"] })],
    );
    cut(s);
    expect(pick(s, 1.5)?.part).toBe("trim");
    const local = create(
      [sheet("base", -4, -1), sheet("beam", -1, 4)],
      [stock("base"), stock("beam")],
    );
    expect(cut(local).detached).toBeUndefined();
    expect(pick(local, 2)?.part).toBe("beam");
  });

  it("releases a folded bracket from a consumed local foot, not every bracket with the same owner", () => {
    const tab = sheet("clip", 0, 1.6);
    // Bend the second sheet into the Z direction. Its short edge
    // meets the first sheet only at x=2; a name alone cannot connect it.
    for (let i = 0; i < tab.positions.length; i += 3) {
      tab.positions[i + 2] = tab.positions[i] ?? 0;
      tab.positions[i] = 2;
    }
    const s = create(
      [
        sheet("base", -4, -0.14, -0.2, 2.2),
        sheet("pad", -0.14, 0.14),
        sheet("pad", -0.14, 0.14, 1.8, 2.2),
        sheet("clip", 0.14, 2),
        tab,
        sheet("clip", 0.14, 2, 1.8, 2.2),
        sheet("dial", 1, 1.8, 1.9, 2.1, 0.13),
      ],
      [
        body,
        stock("pad", { structure: "carrier" }),
        stock("clip"),
        stock("dial", { supports: ["clip"] }),
      ],
    );
    const side = () => s.pick([4, 0, 0.8], [-1, 0, 0]);
    expect(side()?.part).toBe("clip");
    const d = cut(s);
    expect(d.detached?.[0]?.sources).toEqual(expect.arrayContaining([3, 4]));
    expect(side()).toBeUndefined();
    expect(pick(s, 0, 2)?.part).toBe("pad");
    expect(pick(s, 0.9, 2)?.part).toBe("clip");
    expect(pick(s, 1.5, 2)?.part).toBe("dial");
  });
  it("preserves an explicit subtree on a moving passenger, unless a second fixed mount wins", () => {
    const s = create(
      [
        sheet("base", -4, -1),
        sheet("beam", -1, 1),
        sheet("box", 1, 2),
        sheet("lamp", 1.1, 1.5, -0.08, 0.08, 0.09),
        sheet("glass", 1.1, 1.5, -0.08, 0.08, 0.1),
        sheet("bridge", 1.6, 2, -0.1, 0.1, 0.1),
      ],
      [
        body,
        stock("beam", { structure: "carrier" }),
        stock("box"),
        stock("lamp", { supports: ["box"] }),
        stock("glass", { supports: ["lamp"] }),
        stock("bridge", { supports: ["box", "base"] }),
      ],
    );
    const d = cut(s);
    expect(d.detached?.[0]?.sources).toEqual(expect.arrayContaining([1, 2, 3, 4]));
    expect(pick(s, 1.2)).toBeUndefined();
    expect(pick(s, 1.8)?.part).toBe("bridge");
  });
  it("keeps a massive coincident but remote fitting outside the local witness budget", () => {
    // Even one such stack would exhaust the candidate-pair limit if the
    // broad phase blindly rebuilt all missing-support triangles.
    const stack = sheet("unrelated", 6, 7);
    const remote = { ...stack, indices: Uint16Array.from({ length: 30000 }, (_, i) => i % 3) };
    const s = create(
      [sheet("base", -4, -1), sheet("beam", -1, 4), remote],
      [body, stock("beam"), stock("unrelated")],
    );
    const prior = s.meshes[2];
    expect(cut(s).detached?.[0]?.sources).toContain(1);
    expect(s.meshes[2]).toBe(prior);
  });
});

it("keeps every real foundation when a common beam is cut between supported islands", () => {
  const state = session({
    fracture: {
      scale: 10,
      body: "anchored",
      components: [
        stock("west", { structure: "root", fixed: true }),
        stock("link", { structure: "carrier" }),
        stock("east", { structure: "root", fixed: true }),
      ],
    },
    meshes: [sheet("west", -4, -1), sheet("link", -1, 1), sheet("east", 1, 3)],
  });
  expect(cut(state).detached ?? []).toHaveLength(0);
  expect(pick(state, 0)).toBeUndefined();
  expect(pick(state, -2)?.part).toBe("west");
  expect(pick(state, 2)?.part).toBe("east");
});
