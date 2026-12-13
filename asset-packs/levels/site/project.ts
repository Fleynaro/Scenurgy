import type { Vec3 } from "@scenurgy/contracts";
import {
  roadSection,
  sitePathLiftM,
  type SiteMaterial,
  type SiteStockFrame,
  type SiteStockRecipe,
} from "@scenurgy/settlement-pack";
import { address, type AssemblyModule } from "../shell/assembly";
import { chamber } from "../shell/room";
import { corridor } from "../shell/corridor";
import { finish, Skin, substance } from "../shell/surface";
import { divisions } from "../plan/spatial";
import { ring } from "../shell/section";
import type { CircuitFit, TierPitches } from "./circulation";
import { datum, nativeStorey, planWing, serviceFloor, type Junction } from "./plan";

const noFlight = [] as const;
const materials = {
  alloy: "metal",
  stone: "stone",
  plaster: "stone",
  glass: "glass",
  plant: "leaf",
  polymer: "light",
} as const satisfies Record<ReturnType<typeof substance>, SiteMaterial>;

interface ContactFinish {
  readonly name: string;
  readonly flightRole?: string;
  /** Low end of this local axis meets a perpendicular face, leaving
   * a shaded inside corner. The opposite edge is exposed to the room. */
  readonly recessed?: 0 | 1 | 2;
}

/** @param tint - Actual native sRGB finish. @param axis - Coordinate increasing
 * away from the corner. @param vertices - Triangular face of a planar panel.
 * @returns Ambient contact shading at the recessed edge. No overlay,
 * duplicate triangle, texture or extra draw call is needed. */
function shade(tint: number, axis: 0 | 1 | 2, vertices: readonly Vec3[]) {
  const low = Math.min(...vertices.map((p) => p[axis]));
  const component = (i: number) => Math.round(((tint >>> i) & 255) * 0.69) << i;
  const occluded = component(16) | component(8) | component(0);
  return vertices.map((p) => (p[axis] - low < 0.000001 ? occluded : tint));
}

/** @param frame - Owner and local-to-site pose. @param skin - One actual
 * Levels assembly, including its structural contact and optical partition.
 * @param addressSlot - Optional explicit matching address for an owned
 * contact. Neither positions nor contact/optical membership may change.
 * @param pairedPanels - Emit outward triangles in bounded local batches.
 * Keep native slot addresses even when multiple paints share a Site draw.
 * Native Levels lining faces the visitor. A surveyed parcel can also be
 * inspected from outdoors, where a single-sided wall would disappear. */
export function project(
  frame: SiteStockFrame,
  skin: Skin,
  addressSlot?: (slot: string) => ContactFinish | undefined,
  pairedPanels = false,
) {
  for (const [paint, group] of skin.groups) {
    const material = materials[substance(paint, skin.style)];
    const {
      color: [r, g, b],
      opacity,
    } = finish(paint, skin.style);
    const tint = (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
    const optical =
      paint === "glass"
        ? { kind: "transmissive" as const, transmittance: 1 - opacity }
        : { kind: "opaque" as const };
    const vertex = (index: number): Vec3 => {
      const i = group.i[index];
      if (i === undefined) throw RangeError("Missing Levels index");
      const x = group.p[i * 3],
        y = group.p[i * 3 + 1],
        z = group.p[i * 3 + 2];
      if (x === undefined || y === undefined || z === undefined)
        throw RangeError("Missing Levels vertex");
      return [x, y, z];
    };
    const corners: Vec3[] = [];
    for (const { slot, firstIndex, indexCount, contactOffset } of group.surfaces) {
      const surface = addressSlot?.(slot);
      const role = surface?.flightRole ? ([surface.flightRole] as const) : noFlight;
      const exterior =
        contactOffset !== undefined && paint !== "deck" && !slot.endsWith(".riser.rib");
      // The material writer joins *adjacent* owner/part runs. Alternating
      // glass, outer.glass, glass, ... spent an optical receipt per triangle.
      // Buffer at most 16 previously computed reverse faces of this same
      // slot. Their winding, material, tint, collision flag and individual
      // names remain exact, including on the independent cold projection.
      const back: Vec3[][] | undefined = exterior && pairedPanels ? [] : undefined;
      function reverse(points: Vec3[]) {
        frame.mesh.face(
          frame.owner,
          "outer." + slot,
          material,
          tint,
          points,
          undefined,
          undefined,
          undefined,
          optical,
          false,
        );
      }
      for (let j = firstIndex; j < firstIndex + indexCount; j += 3) {
        const a = vertex(j),
          b = vertex(j + 1),
          c = vertex(j + 2);
        if (slot === serviceFloor) {
          // The contact solver measures a single convex support face. A fan
          // of four upward triangles is equivalent *only* when its radial
          // spokes close, meet the exact centre, and have one common height.
          const last = corners.at(-1);
          if (
            contactOffset === undefined ||
            a[0] ||
            a[2] ||
            b[1] !== a[1] ||
            c[1] !== a[1] ||
            (last && (c[0] !== last[0] || c[1] !== last[1] || c[2] !== last[2]))
          )
            throw RangeError("Broken Levels floor fan");
          if (!last) corners.push(c);
          corners.push(b);
          continue;
        }
        const A = frame.point(a),
          B = frame.point(b),
          C = frame.point(c);
        frame.mesh.face(
          frame.owner,
          surface?.name ?? slot,
          material,
          tint,
          [A, B, C],
          undefined,
          surface?.recessed === undefined ? undefined : shade(tint, surface.recessed, [a, b, c]),
          undefined,
          optical,
          contactOffset !== undefined,
          ...role,
        );
        // Site culls stone, metal and glass. Only the structural envelope
        // needs an outward face. Give it a separate range so one glass
        // pane still has exactly one collision surface, and never replicate
        // the walking plane, hollow detail, lamps or interior trim.
        if (!exterior) continue;
        if (!back) reverse([A, C, B]);
        else {
          back.push([A, C, B]);
          if (back.length === 16 || j + 3 === firstIndex + indexCount) {
            for (const tri of back) reverse(tri);
            back.length = 0;
          }
        }
      }
    }
    if (corners.length) {
      const [a, b, c, d, end] = corners;
      if (
        corners.length !== 5 ||
        !a ||
        !b ||
        !c ||
        !d ||
        !end ||
        a[0] !== end[0] ||
        a[2] !== end[2] ||
        a[0] !== d[0] ||
        a[2] !== b[2] ||
        b[0] !== c[0] ||
        c[2] !== d[2] ||
        a[0] !== -c[0] ||
        a[2] !== -c[2]
      )
        throw RangeError("Non-rectangular furniture floor");
      frame.mesh.face(
        frame.owner,
        serviceFloor,
        material,
        tint,
        [a, d, c, b].map((v) => frame.point(v)),
        undefined,
        undefined,
        undefined,
        optical,
        true,
      );
    }
  }
}

/** @param frame - Same pose as the finished shell. @param part - Module path.
 * @param tint - Exterior footing. @param a - Actual top edge start.
 * @param b - End. @returns A closed riser down to the survey datum, not
 * a second walkable plane. This also supports irregular circular walls.
 * @param native - Newer readers measure the footing's own slot, not a
 * declaration inferred from its colour. Preserve the old nominal stream. */
function support(
  frame: SiteStockFrame,
  part: string,
  tint: number,
  a: Vec3,
  b: Vec3,
  native: boolean,
) {
  if (!native) {
    frame.face(part, "stone", tint, a, b, [b[0], 0, b[2]], [a[0], 0, a[2]]);
    return;
  }
  const quad: Vec3[] = [a, b, [b[0], 0, b[2]], [a[0], 0, a[2]]];
  frame.mesh.face(
    frame.owner,
    part,
    "stone",
    tint,
    quad.map((v) => frame.point(v)),
    undefined,
    undefined,
    undefined,
    { kind: "opaque" },
    true,
  );
}

/** @param frame - Planner or worker frame. @param module - Fitted cell or sweep.
 * @param fitPanels - Keep the lining edition local to its offered recipe.
 * @param native - Require explicit footing policy.
 * @param roles - Optional mechanical join for an actual inter-storey flight.
 * @param pairedPanels - Compact only the separate envelope receipts.
 * @param seed - Stable variation address. Foundations follow the real polygon
 * or tread, so an upper room and stairs are never floating above the terrain. */
export function mount(
  frame: SiteStockFrame,
  module: AssemblyModule,
  seed: number,
  fitPanels: boolean,
  native: boolean,
  roles?: ReadonlyMap<string, string>,
  pairedPanels = false,
) {
  const prefix = address(module),
    skin = new Skin(prefix, module.finish, frame.fine ? 1 : 2, seed);
  const part = prefix + ".base",
    tint = module.finish.deck;
  if ("outline" in module) {
    chamber(skin, module);
    for (const [i, a] of module.outline.entries()) {
      const b = module.outline[(i + 1) % module.outline.length];
      if (!b) throw RangeError("Open Levels footprint");
      support(frame, part, tint, [a[0], module.at[1], a[1]], [b[0], module.at[1], b[1]], native);
    }
  } else {
    corridor(skin, module, fitPanels);
    const n = divisions(module);
    let a = ring(module, 0);
    for (let i = 1; i <= n; i++) {
      const b = ring(module, i / n);
      for (const index of [0, -1]) {
        const p = a.at(index),
          q = b.at(index);
        if (!p || !q) throw RangeError("Missing Levels edge");
        // The two parallel plinth edges have opposite exterior normals.
        const end: Vec3 = module.steps ? [q[0], p[1], q[2]] : q;
        if (index === 0) support(frame, part, tint, p, end, native);
        else support(frame, part, tint, end, p, native);
      }
      a = b;
    }
  }
  project(
    frame,
    skin,
    roles
      ? (slot) => {
          const flightRole = roles.get(slot);
          return flightRole ? { name: slot, flightRole } : undefined;
        }
      : undefined,
    pairedPanels,
  );
}

/** @param extended - Reserve space for attached modules and vertical circulation.
 * @param fitPanels - Subdivide fitted trim at each bend of the actual tube.
 * @param degree - Required number of sockets at the branch landing.
 * @param graphOperation - Input authority for an explicit topology, if installed.
 * @param close - Optional bounded closure support, never set by authored data.
 * @param native - Explicit slot contract including the plinth and sill.
 * @param steps - Bind actual floor fan and stair surfaces to measured walking.
 * @param relay - Admit two flights with independent lower and upper fans.
 * @param complete - Install a verified outward socket before emitting any faces.
 * @returns A synchronous projection of the same Levels kernels used in standalone
 * worlds. Only the optional last landing depends on road adjacency; topology,
 * appearance and assigned floor do not depend on residency or LOD. */
export function buildWing(
  extended: boolean,
  fitPanels: boolean,
  degree: Junction = 0,
  graphOperation?: string,
  close?: CircuitFit,
  native = false,
  steps = false,
  relay: boolean | TierPitches = false,
  complete?: (wing: ReturnType<typeof planWing>, depth: number) => void,
): SiteStockRecipe["build"] {
  const pitch = typeof relay === "boolean" ? nativeStorey : relay;
  const lower = typeof pitch === "number" ? pitch : pitch[0];
  return (frame, item, _width, depth, seed, access, probe) => {
    if (item.topology?.operation !== graphOperation) throw RangeError("Wrong topology authority");
    const { cells, runs, entry } = planWing(
      seed,
      item.style,
      item.floors,
      depth,
      extended,
      degree,
      item.topology?.graph,
      close,
      probe,
      steps ? pitch : undefined,
      Boolean(relay),
    );
    complete?.({ cells, runs, entry }, depth);
    // A graph can change which ending, orientation and floor carries
    // the vertical link. Resolve only after the bounded station solver;
    // never parse node names or rebuild the plan to recover that choice.
    let roles: Map<string, string> | undefined;
    if (steps && item.floors > 1) {
      const climbs = runs.filter((run) => run.steps > 0).sort((a, b) => a.a.at[1] - b.a.at[1]);
      if (climbs.length !== item.floors - 1 || (!relay && climbs.length !== 1))
        throw RangeError("Missing graph flight");
      roles = new Map();
      for (const [floor, climb] of climbs.entries()) {
        const prefix = "stride." + String(floor) + ".";
        const origin = "cell." + climb.from + ".floor.deck",
          end = "cell." + climb.to + ".floor.deck";
        if (
          roles.has(origin) ||
          roles.has(end) ||
          Math.abs(climb.a.at[1] - datum - floor * lower) > 0.00003
        )
          throw RangeError("Unbound graph landing");
        roles.set(origin, prefix + "origin");
        roles.set(end, prefix + "tread." + String(climb.steps));
        for (let i = 0; i < climb.steps; i++) {
          const bay = "link." + climb.id + ".bay." + String(i);
          roles.set(bay + ".tread.deck", prefix + "tread." + String(i));
          roles.set(bay + ".riser.rib", prefix + "riser." + String(i));
        }
      }
    }
    for (const cell of cells) mount(frame, cell, seed, fitPanels, native, roles, Boolean(relay));
    for (const run of runs) mount(frame, run, seed, fitPanels, native, roles, Boolean(relay));
    const [x, , z] = entry.b.at;
    const inner = entry.b.width / 2;
    support(
      frame,
      "link.entry.sill",
      entry.finish.deck,
      [x + inner, datum, z],
      [x - inner, datum, z],
      native,
    );
    if (!access) return;
    const outer = roadSection(depth / item.depth).pathHalf;
    // Provide the full measured seam, with the exact path width and lift
    // shared by the adjacent road. A bare graded lot must not emit a street.
    const points: Vec3[] = [
      [x - inner, datum, z],
      [-outer, sitePathLiftM, depth / 2],
      [outer, sitePathLiftM, depth / 2],
      [x + inner, datum, z],
    ];
    frame.mesh.face(
      frame.owner,
      "link.entry.approach",
      "stone",
      entry.finish.deck,
      points.map((p) => frame.point(p)),
      undefined,
      undefined,
      true,
      { kind: "opaque" },
      true,
    );
  };
}
