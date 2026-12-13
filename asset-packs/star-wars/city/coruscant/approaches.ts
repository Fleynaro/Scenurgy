import { Skyline, type Point } from "../buildings/batches";
import type { Finish } from "../buildings/stock";
import type { Lod } from "../buildings";
import type { TerrainPad } from "../terrain";

/** Small closed beams in the same district metres as the bearing survey.
 * The cross-section remains plumb on sloping links; walls and deck meet
 * exactly at each endpoint. No expensive path/road planner is installed.
 * @param out - Existing skyline stocks and shared draw buckets.
 * @param name - Stable approach and member ID. @param coat - Physical stock.
 * @param a - First deck station. @param b - Last deck station.
 * @param width - Horizontal breadth. @param depth - Build-down from top.
 * @param offset - Distance along the horizontal right normal. */
function beam(
  out: Skyline,
  name: string,
  coat: Finish,
  a: Point,
  b: Point,
  width: number,
  depth: number,
  offset = 0,
) {
  const d = out.draw(name, coat);
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]),
    nx = (b[2] - a[2]) / l,
    nz = (a[0] - b[0]) / l;
  const edge = ([x, y, z]: Point, j: number, h: number): Point => [
    x + nx * (offset + (j * width) / 2),
    y - h,
    z + nz * (offset + (j * width) / 2),
  ];
  const p = [edge(a, -1, 0), edge(b, -1, 0), edge(b, 1, 0), edge(a, 1, 0)] as const;
  const q = [edge(a, -1, depth), edge(b, -1, depth), edge(b, 1, depth), edge(a, 1, depth)] as const;
  d.face(p[0], p[1], p[2], p[3]);
  d.face(q[3], q[2], q[1], q[0]);
  for (const [i, next] of [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
  ] as const) {
    d.face(p[i], q[i], q[next], p[next]);
  }
}

/** The field under the civic site is structural terrain, not paving.
 * Use consistent quiet panels across the whole plinth, then cut actual
 * concentric aprons into separate stocks. Keep the full outer aisle clear.
 * @param out - Shared skyline. @param site - Full bearing, including setback.
 * @param circular - Circular or square site perimeter.
 * @param lod - Requested tessellation. */
function square(out: Skyline, site: TerrainPad, circular: boolean, lod: Lod) {
  const { x, y, z, id, width } = site,
    half = width / 2;
  const root = id + ".precinct.";
  const path = (u: number, v: number, h: number): Point => [x + u, y + h, z + v];
  beam(out, root + "paving", "armour", path(0, -half, 0.56), path(0, half, 0.56), width, 1.2);
  if (circular) {
    const n = ([80, 56, 32] as const)[lod],
      tau = (2 * Math.PI) / n;
    const position = (i: number, r: number): Point =>
      path(half * Math.cos(i * tau) * r, half * Math.sin(i * tau) * r, 0.91);
    const bands: readonly [number, number, Finish][] = [
      [0.34, 0.69, "pale"],
      [0.69, 0.714, "steel"],
      [0.714, 0.781, "strut"],
      [0.781, 0.792, "slate"],
      [0.792, 0.923, "pale"],
      [0.923, 0.955, "steel"],
      [0.955, 0.961, "strut"],
    ];
    for (const [r0, r1, stock] of bands) {
      const d = out.draw(root + "tracks", stock);
      for (let i = 0; i < n; i++) {
        d.face(position(i, r0), position(i + 1, r0), position(i + 1, r1), position(i, r1));
      }
    }
  } else {
    for (const s of [-1, 1]) {
      beam(
        out,
        root + "arcade",
        "pale",
        path(524 * s, -half, 0.91),
        path(524 * s, half, 0.91),
        158,
        0.5,
      );
      beam(
        out,
        root + "arcade",
        "steel",
        path(524 * s, -half, 1.21),
        path(524 * s, half, 1.21),
        18,
        0.48,
      );
    }
  }
  // Layered service halls occupy the corners rather than the central
  // sight line. Their setbacks track the open paving reserve. The light
  // punctuation follows the same office occupancy map as the built city.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const address = root + "edge." + (sx < 0 ? "w" : "e") + (sz < 0 ? "s" : "n");
      const boundary = (u: number, v: number, h: number) => path(half * sx * u, half * sz * v, h);
      for (const [index, a, b, c] of [
        [0, 0.39, 0.956, 0.95],
        [1, 0.64, 0.958, 0.867],
        [2, 0.77, 0.936, 0.783],
      ] as const) {
        if (lod === 2 && index > 0) break;
        // Banks touch the perimeter but never intrude into the clear way,
        // including the off-centre jog from the forum to the Senate parade.
        const inner = a;
        const end = b;
        const installed = sz === 1 && sx === 1 ? Math.min(0.77, end) : end;
        if (installed - inner < 0.06) continue;
        const h = (lod === 2 ? 0.027 : 0.053 - index * 0.012) * half;
        const n = address + "." + String(index);
        const joist = (coat: Finish, y: number, w: number, d: number, cut: number) => {
          beam(out, n, coat, boundary(a + cut, c, y), boundary(installed - cut, c, y), half * w, d);
        };
        joist("steel", h * 0.59, 0.075, h * 0.59, 0);
        if (lod !== 2) {
          joist("visor", h * 0.88, 0.068, h * 0.31, 0);
          joist("pale", h, 0.079, h * 0.14, 0);
          if (lod === 0) joist("slate", h + 1.6, 0.043, 1.6, 0.02);
        }
      }
      // End returns descend towards the bridge; keep the centre of
      // each side open for future east/west links.
      const edge = boundary(0.96, 0.382, 8);
      const back = boundary(0.96, 0.742, 8);
      beam(out, address + ".return", "steel", edge, back, half * 0.056, 8);
      if (lod < 2) {
        beam(
          out,
          address + ".cornice",
          "strut",
          boundary(0.96, 0.382, 9.5),
          boundary(0.96, 0.742, 9.5),
          half * 0.058,
          1.5,
        );
        for (const j of [0, 1, 2, 3, 4]) {
          const port = 0.399 + j * 0.078;
          beam(
            out,
            address + ".intake",
            "slate",
            boundary(0.96, port, 11),
            boundary(0.96, port + 0.02, 11),
            half * 0.045,
            1.5,
          );
        }
      }
      // A diagonal stone joint terminates on the circular pavement and
      // separates each utility court from the ceremonial axis.
      beam(
        out,
        address + ".joint",
        "steel",
        boundary(0.62, 0.62, 1.08),
        boundary(0.92, 0.92, 1.08),
        half * 0.013,
        0.6,
      );
    }
  // A pair of principal approaches, one aligning with each ceremonial
  // entrance. Each precinct has a different aisle scale, in metres.
  const gate = circular ? 0.68 : 0.65;
  const aisle = half * 0.155;
  for (const dir of [-1, 1]) {
    const side = dir < 0 ? "south" : "north";
    const key = root + side,
      end = dir * half;
    const ax = (u: number, t: number, h: number) => path(u, t * end, h);
    beam(out, key + ".way", "strut", ax(0, gate, 1.25), ax(0, 1, 1.25), aisle * 1.12, 0.83);
    for (const sign of [-1, 1]) {
      const offset = 0.61 * aisle * sign;
      beam(
        out,
        key + ".edge",
        "slate",
        ax(offset, gate, 1.32),
        ax(offset, 1, 1.32),
        aisle * 0.092,
        0.92,
      );
      if (lod === 2) continue;
      // Paired inlaid lamp standards carry emissive lenses, not albedo halos.
      const count = lod === 0 ? 6 : 3;
      for (let i = 0; i < count; i++) {
        const t = gate + ((1 - gate) * (i + 0.5)) / count;
        const m =
          key +
          ".obelisk." +
          (sign === 1 ? "east" : "west") +
          "." +
          String(i * (lod === 0 ? 1 : 2));
        const line = (coat: Finish, w: number, h: number, d: number) => {
          beam(
            out,
            m,
            coat,
            ax(offset, t - w / (2 * half), h),
            ax(offset, t + w / (2 * half), h),
            w,
            d,
          );
        };
        line("armour", 10, 6, 5);
        line("steel", 4.6, 27, 21);
        line("lamp", 4.7, 30, 3);
        line("strut", 2.6, 38, 8);
      }
    }
  }
}

/** @param pads - Read-only district survey.
 * @returns Static contacts derived from installed perimeter edges. These
 * spans are architecture, not a claim of navigation or vehicle support. */
export function crossings(pads: readonly TerrainPad[]) {
  const byId = (name: string) => {
    const site = pads.find((s) => s.id === name);
    if (!site) throw new RangeError("Missing civic bearing: " + name);
    return site;
  };
  const senate = byId("senate"),
    forum = byId("forum"),
    temple = byId("temple");
  const north = senate.x,
    west = temple.z - 260;
  return [
    {
      id: "forum",
      a: [
        Math.min(north, forum.x + forum.width / 2 - 50),
        forum.y + 1.25,
        forum.z + forum.depth * 0.5,
      ],
      b: [north, senate.y + 1.25, senate.z - senate.depth * 0.5],
    },
    {
      id: "temple",
      a: [temple.x + temple.width * 0.5, temple.y + 1.25, west],
      b: [senate.x - senate.width * 0.5, senate.y + 1.25, west],
    },
  ] as const;
}

/** @param pads - City-local survey. @param lod - Requested detail tier.
 * @returns Unsealed shared material groups. Nothing here creates bespoke
 * shaders, textures, traffic or a new global generation path. */
export function civicApproaches(pads: readonly TerrainPad[], lod: Lod) {
  const out = new Skyline();
  const links = crossings(pads);
  for (const site of pads)
    if (site.id === "temple" || site.id === "senate" || site.id === "forum")
      square(out, site, site.id !== "temple", lod);
  for (const { id, a, b } of links) {
    const key = "crossing." + id;
    const lift = ([x, y, z]: Point, h: number): Point => [x, y + h, z];
    beam(out, key + ".deck", "pale", a, b, 52, 12);
    beam(out, key + ".keel", "steel", lift(a, -12), lift(b, -12), 38, 13);
    for (const s of [-1, 1]) {
      beam(out, key + ".rail", "slate", lift(a, 3), lift(b, 3), 5.4, 8, 25 * s);
      if (lod < 2)
        beam(out, key + ".marker", "lamp", lift(a, 3.45), lift(b, 3.45), 1.5, 0.45, 25 * s);
    }
  }
  return out;
}
