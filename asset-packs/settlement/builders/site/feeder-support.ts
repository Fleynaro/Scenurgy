import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { promenadePanels } from "./promenade";
import { collectorPanels } from "./collector";
import {
  issuedCollector,
  issuedPromenade,
  issuedCrossAxis,
  issuedBlockStreets,
  issuedConnection,
} from "../../site/regions/materialization";
import { ribbonCorner, ribbonPanels } from "./street-ribbon";
import { hasFootways, footways } from "./street-section";
import { avenueLandings, dryConnection } from "./avenue-support";
import { address, cell, directions } from "../../site/lattice";
import type { Cell } from "../../site/model";
import { roadSection, roadSurface } from "../../site/road-profile";
import { siteSurfaceBehavior, type SiteGeometry } from "./index";
import { observeFrontierRoadMouth, type FrontierMouthContact } from "./frontier-support";

/** Four exact indexed corners, ordered around one CCW path panel. Bits
 * 0..3 are the missing corner of each rendered triangle. Bits 4..7 are from
 * a separate native contact stream. At the inside of a swept corner a
 * three-corner fan is complete only with its exact upward triangle (bit 3).
 * A camera hit is not a contact receipt. */
interface Panel {
  readonly corners: Float32Array;
  /** The only matching visual part. Absence denotes an ordinary path. */
  readonly part?: string;
  /** The registered Routes finish on a lane, edge marker or sidewalk. */
  readonly tint?: number;
  mask: number;
}

/** Reconstruct the obligatory station cross-sections only, not a copy of the
 * mesh or an approximate AABB. The six dry-arm corners must be projected
 * in the same arithmetic order as the stock frame. The start and cut may
 * have different heights; a flat panel at their mean must not be admitted. */
function demands(field: SiteFrontier, block?: Cell) {
  const { plan } = field,
    pitch = plan.cellSize,
    half = roadSection(pitch).pathHalf,
    n = block ? side : plan.size;
  const stations = new Map<number, Panel[]>();
  const add = (x: number, z: number, y: number, arms: ReadonlyMap<number, number>) => {
    const a = (x + 0.5 - n / 2) * pitch,
      b = (z + 0.5 - n / 2) * pitch;
    const panels: Panel[] = [];
    stations.set(z * n + x, panels);
    // Every road station is a square horizontal hub, even at a corner.
    panels.push({
      corners: new Float32Array([
        a - half,
        y,
        b - half,
        a - half,
        y,
        b + half,
        a + half,
        y,
        b + half,
        a + half,
        y,
        b - half,
      ]),
      mask: 0,
    });
    for (const [turn, peer] of arms) {
      const dir = directions[turn];
      if (!dir) throw Error("Invalid approach direction");
      const angle = Math.atan2(dir[0], dir[1]),
        cs = Math.cos(angle),
        sn = Math.sin(angle);
      const cut = y + (peer - y) * ((pitch * 0.5 - half) / (pitch - half - half));
      function point(u: number, v: number, h: number) {
        return [a + u * cs + v * sn, h, b - u * sn + v * cs];
      }
      for (const u of [-half, 0]) {
        panels.push({
          corners: new Float32Array([
            ...point(u, half, y),
            ...point(u, pitch * 0.5, cut),
            ...point(u + half, pitch * 0.5, cut),
            ...point(u + half, half, y),
          ]),
          mask: 0,
        });
      }
    }
  };
  const feeders = plan.feeders ?? [];
  if (!block) {
    // Several arms may start at the same real station. Union the required
    // directions there, never the evidence of two geometrically distinct faces.
    const edges = new Map<number, Set<number>>();
    for (const route of feeders) {
      for (const [j, i] of route.cells.entries()) {
        const adjacent = edges.get(i) ?? new Set<number>();
        for (const k of [route.cells[j - 1], route.cells[j + 1]])
          if (k !== undefined) adjacent.add(k);
        edges.set(i, adjacent);
      }
    }
    // An optional exterior branch still depends on the original mouth.
    // The outward half belongs to the first signed page; the retained
    // hub and both halves of each incident dry link belong to this survey.
    const trunks = plan.avenue ? [plan.avenue.port] : (plan.blockStreets ?? []).map((g) => g.port);
    for (const root of new Set(trunks)) {
      const port = field.ports.find((p) => p.kind === "road" && p.id === root);
      if (!port) return;
      const [x, z] = port.at,
        i = address(x, z, n);
      const adjacent = edges.get(i) ?? new Set<number>();
      for (const [dx, dz] of directions) {
        const k = address(x + dx, z + dz, n),
          peer = plan.tiles[k];
        if (!peer?.road || peer.water) continue;
        adjacent.add(k);
        // The penultimate station may already owe a half-arm toward
        // the earlier feeder. The junction adds an obligation, not a
        // replacement. No face is shared between opposing stations.
        const previous = edges.get(k) ?? new Set<number>();
        previous.add(i);
        edges.set(k, previous);
      }
      edges.set(i, adjacent);
    }
    for (const [i, adjacent] of edges) {
      const t = plan.tiles[i];
      if (!t?.road || t.water) return;
      const [x, z] = cell(i, n);
      const arms = new Map<number, number>();
      for (const j of adjacent) {
        const peer = plan.tiles[j],
          [a, b] = cell(j, n);
        const dir = directions.findIndex(([dx, dz]) => x + dx === a && z + dz === b);
        if (!peer?.road || peer.water || dir < 0) return;
        arms.set(dir, roadSurface(peer.y, false));
      }
      add(x, z, roadSurface(t.y, false), arms);
    }
  } else {
    const streets = plan.avenue ?? plan.blockStreets;
    const fronts = streets && avenueLandings(field, block);
    if (streets && !fronts) return;
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const gx = x + n * block[0],
          gz = z + n * block[1],
          t = field.sample(gx, gz);
        if (!dryConnection(plan, t.port, t.port)) continue;
        if (!t.road || t.water) return;
        const cross = issuedCrossAxis(field, gx, gz);
        const arms = new Map<number, number>();
        for (const [turn, [dx, dz]] of directions.entries()) {
          const peer = field.sample(gx + dx, gz + dz);
          // Authorization is for this adjacent half-arm pair only.
          // Sharing a port elsewhere is not evidence for the transfer.
          const joining =
            cross !== undefined &&
            cross === (dx ? 0 : 1) &&
            issuedCrossAxis(field, gx + dx, gz + dz) === cross;
          if ((dryConnection(plan, t.port, peer.port) || joining) && peer.road && !peer.water)
            arms.set(turn, roadSurface(peer.y, false));
        }
        const paved = hasFootways(field, gx, gz);
        let roads = 0;
        for (const turn of arms.keys()) roads |= 1 << turn;
        // Parcel-side paving cannot certify its own street-side landing.
        for (const turn of fronts?.get(z * n + x) ?? []) {
          if (arms.has(turn)) return;
          arms.set(turn, roadSurface(t.y, false));
        }
        const y = roadSurface(t.y, false);
        const promenade = issuedPromenade(field, gx, gz);
        if (promenade) {
          if (!paved) return;
          const panels: Panel[] = [];
          const a = (x + 0.5 - n / 2) * pitch,
            b = (z + 0.5 - n / 2) * pitch;
          let landing = 0;
          for (const d of fronts?.get(z * n + x) ?? []) landing |= 1 << d;
          promenadePanels(promenade, pitch, gx, gz, y, landing, ({ part, points, tint }) => {
            panels.push({
              part,
              tint,
              corners: new Float32Array(points.flatMap(([u, h, v]) => [a + u, h, b + v])),
              mask: 0,
            });
          });
          stations.set(z * n + x, panels);
          continue;
        }
        const profile = issuedCollector(field, gx, gz);
        if (profile) {
          const panels: Panel[] = [];
          const a = (x + 0.5 - n / 2) * pitch,
            b = (z + 0.5 - n / 2) * pitch;
          let bits = 0;
          for (const d of arms.keys()) bits |= 1 << d;
          if (profile.junction) {
            // Only actual, co-planar road neighbours can issue a motor
            // socket. A door follows a separate permission below.
            const legs = profile.junction.arms;
            if ((roads & legs) !== legs) return;
            for (const [turn, grade] of arms) if (legs & (1 << turn) && grade !== y) return;
          }
          collectorPanels(profile, pitch, gx, gz, y, bits, ({ part, points, tint }) => {
            panels.push({
              part,
              tint,
              corners: new Float32Array(points.flatMap(([u, h, v]) => [a + u, h, b + v])),
              mask: 0,
            });
          });
          stations.set(z * n + x, panels);
          continue;
        }
        // Never trust a transmitted curve flag: infer it from dry station
        // evidence, authenticated bounds and independent doorway obligations.
        const corner = paved && !fronts?.has(z * n + x) && ribbonCorner(field, gx, gz, roads);
        if (corner) {
          const panels: Panel[] = [];
          const a = (x + 0.5 - n / 2) * pitch,
            b = (z + 0.5 - n / 2) * pitch;
          ribbonPanels(pitch, gx, gz, y, corner, ({ part, points }) => {
            panels.push({
              part,
              corners: new Float32Array(points.flatMap(([u, height, v]) => [a + u, height, b + v])),
              mask: 0,
            });
          });
          stations.set(z * n + x, panels);
          continue;
        }
        add(x, z, y, arms);
        if (paved) {
          // Derive the grant and masks again from physical peers and the
          // independent landing reader. The renderer cannot assert a width.
          let mask = roads;
          for (const turn of arms.keys()) mask |= 1 << turn;
          const panels = stations.get(z * n + x);
          if (!panels) return;
          const a = (x + 0.5 - n / 2) * pitch,
            b = (z + 0.5 - n / 2) * pitch;
          const level = (u: number, v: number) => {
            if (cross === undefined) return y;
            const d = cross === 0 ? u : v;
            const turn = cross === 0 ? (d > 0 ? 1 : 3) : d > 0 ? 0 : 2;
            const peer = arms.get(turn) ?? y;
            return y + ((peer - y) * Math.max(0, Math.abs(d) - half)) / (pitch - 2 * half);
          };
          footways(pitch, gx, gz, roads, mask, ({ part, x0, x1, z0, z1 }) => {
            panels.push({
              part,
              corners: new Float32Array([
                a + x0,
                level(x0, z0),
                b + z0,
                a + x0,
                level(x0, z1),
                b + z1,
                a + x1,
                level(x1, z1),
                b + z1,
                a + x1,
                level(x1, z0),
                b + z0,
              ]),
              mask: 0,
            });
          });
        }
      }
  }
  return stations;
}

function matchesFinish(colors: Float32Array, vertex: number, tint: number | undefined) {
  if (tint === undefined) return false;
  for (let k = 0; k < 3; k++) {
    const s = ((tint >>> (16 - 8 * k)) & 255) / 255;
    if (
      colors[vertex * 4 + k] !==
      Math.fround(s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
    )
      return false;
  }
  return colors[vertex * 4 + 3] === 1;
}

function corner(p: Float32Array, k: number, q: Float32Array): number {
  for (let i = 0; i < q.length; i += 3)
    if (q[i] === p[k] && q[i + 1] === p[k + 1] && q[i + 2] === p[k + 2]) return i / 3;
  return -1;
}

/** @param field - The exact host-authorized and already verified assignment.
 * @param mesh - Full decoded near geometry. @param contact - Actual ownerless
 * indices submitted to the native cook, not an inferred second set of paths.
 * @param block - Signed page; omit for the original closed survey.
 * @returns Whether every demanded road hub and both lanes of every incident
 * half-arm exist in both streams. Called once per cook, not per shift or frame.
 * This readback supplements the original survey-mouth and parcel checks. */
export function supportsDryApproaches(
  field: SiteFrontier,
  mesh: SiteGeometry,
  contact: FrontierMouthContact | undefined,
  block?: Cell,
): boolean {
  if (!field.plan.feeders && !field.plan.avenue && !field.plan.blockStreets) return true;
  if (field.plan.blockStreets && !issuedBlockStreets(field)) return false;
  if (field.plan.feeders && field.plan.avenue && !issuedConnection(field)) return false;
  const n = block ? side : field.plan.size,
    pitch = field.plan.cellSize;
  if (
    !field.growth ||
    mesh.detail !== "near" ||
    mesh.coverage.size !== n ||
    mesh.coverage.cellSize !== pitch ||
    mesh.coverage.firstRow !== 0 ||
    mesh.coverage.endRow !== n ||
    mesh.batches.length > 512 ||
    !contact ||
    contact.owner !== null ||
    contact.indices.length % 3 ||
    contact.indices.length > 1_800_000 ||
    !(contact.positions instanceof Float32Array) ||
    !(contact.indices instanceof Uint32Array || contact.indices instanceof Uint16Array) ||
    !(contact.positions.buffer instanceof ArrayBuffer) ||
    !(contact.indices.buffer instanceof ArrayBuffer)
  )
    return false;
  if (block)
    for (const port of field.ports) {
      if (port.kind !== "road" || !dryConnection(field.plan, port.id, port.id)) continue;
      const [x, z] = port.at,
        [dx, dz] = port.out;
      if (
        Math.floor((x + dx) / n) === block[0] &&
        Math.floor((z + dz) / n) === block[1] &&
        !observeFrontierRoadMouth(field, block, port.id, mesh, contact)
      )
        return false;
    }
  const index = demands(field, block);
  if (!index) return false;
  if (!index.size) return !!block;
  function scan(
    p: Float32Array,
    indices: Uint16Array | Uint32Array,
    start: number,
    end: number,
    shift: number,
    part?: string,
    colors?: Float32Array,
  ) {
    for (let j = start; j < end; j += 3) {
      const a = 3 * Number(indices[j]),
        b = 3 * Number(indices[j + 1]),
        c = 3 * Number(indices[j + 2]);
      if (Math.max(a, b, c) + 2 >= p.length) return false;
      // A full panel triangle lies strictly inside its own tile at its
      // centroid. Bucket *only* to bound work; the corners below are exact.
      const x = Math.floor((Number(p[a]) + Number(p[b]) + Number(p[c])) / (3 * pitch) + n / 2);
      const z = Math.floor(
        (Number(p[a + 2]) + Number(p[b + 2]) + Number(p[c + 2])) / (3 * pitch) + n / 2,
      );
      if (x < 0 || z < 0 || x >= n || z >= n) continue;
      const panels = index?.get(z * n + x);
      if (!panels) continue;
      // A swept corner owns its entire paved station. An older duplicated
      // path hub cannot be drawn underneath its registered strips.
      if (
        part === "path" &&
        (panels[0]?.part?.startsWith("street.bend.") ||
          panels[0]?.part?.startsWith("street.promenade.") ||
          panels[0]?.part?.startsWith("street.collector."))
      )
        return false;
      for (const panel of panels) {
        if (part !== undefined && (panel.part ?? "path") !== part) continue;
        const i = corner(p, a, panel.corners);
        if (i < 0) continue;
        const k = corner(p, b, panel.corners),
          l = corner(p, c, panel.corners);
        if (k < 0 || l < 0 || i === k || i === l || k === l || (k - i + 4) % 4 > (l - i + 4) % 4)
          continue;
        if (part && panel.tint !== undefined) {
          // A renamed path or a transferred all-grey strip cannot stand in
          // for either the directional marking or the physical verge.
          if (!colors || ![a, b, c].every((i) => matchesFinish(colors, i / 3, panel.tint)))
            return false;
        }
        // The other three ordinals sum to six minus the omitted corner.
        // Only opposite omissions cover a rectangle; duplicates add no area.
        panel.mask |= 1 << (shift + 6 - i - k - l);
      }
    }
    return true;
  }
  let faces = 0;
  // The additional allowance is the exact triangulation of the authorized
  // outlines, never an increase in the historical path allowance.
  let walkFaces = 0;
  for (const panels of index.values())
    for (const panel of panels) if (panel.part) walkFaces += panel.corners.length / 3 - 2;
  for (const b of mesh.batches) {
    const behavior = siteSurfaceBehavior(b.material, "path");
    if ((b.material !== "stone" && b.material !== "earth") || !behavior.opaque || !behavior.solid)
      continue;
    for (const r of b.parts) {
      if (r.owner !== null) continue;
      if (r.part === "path") faces += r.faceCount;
      else if (typeof r.part === "string" && r.part.startsWith("street.")) {
        if (
          b.material !== "stone" ||
          (r.faceCount !== 2 &&
            (r.faceCount !== 1 ||
              (!r.part.startsWith("street.bend.") && !r.part.startsWith("street.promenade.")))) ||
          (walkFaces -= r.faceCount) < 0
        )
          return false;
      } else continue;
      const end = r.firstFace + r.faceCount;
      if (
        !Number.isSafeInteger(r.firstFace) ||
        r.firstFace < 0 ||
        !Number.isSafeInteger(r.faceCount) ||
        r.faceCount < 1 ||
        faces > 18 * n * n + 16 * n ||
        end * 3 > b.indices.length ||
        !scan(b.positions, b.indices, r.firstFace * 3, end * 3, 0, r.part, b.colors)
      )
        return false;
    }
  }
  if (walkFaces !== 0 || !scan(contact.positions, contact.indices, 0, contact.indices.length, 4))
    return false;
  const pair = (mask: number) => (mask & 5) === 5 || (mask & 10) === 10;
  for (const ps of index.values())
    for (const p of ps) {
      if (p.corners.length === 9) {
        if (p.mask !== 0x88) return false;
      } else if (!pair(p.mask) || !pair(p.mask >>> 4)) return false;
    }
  return true;
}
