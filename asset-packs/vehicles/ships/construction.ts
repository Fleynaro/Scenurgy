import type {
  AssetConstruction,
  AttachmentPort,
  SupportPort,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { slot } from "../fabrication/panels";
import { key } from "./parameters";
import { type } from "./catalog";
import { finishID, stock } from "./materials";
import { steps, type Ship, type V } from "./mesh";

/** @param level - Level from the three-representation contract.
 * @returns Hard CPU-buffer and triangle limits, independently verified by the host.
 * The shared panel writer charges 24 bytes per vertex and 2 or 4 per index.
 * Even an isolated triangle with no shared corners fits 84 bytes. */
export function limits(level: number) {
  const triangles = steps(level, 112000, 42000, 15000);
  return { triangles, bytes: triangles * 84 };
}
/** @param path - Local fabrication address. @returns Full checked part key. */
const local = (path: string) =>
  parseLocalId(path ? "vessel." + path : "vessel", "/ships/components");
/** @param a - Reference point. @param b - Parent origin in the same axes.
 * @param axis - Optional port direction along Z; zero indicates +Y.
 * @returns Rigid relative pose. A minus quarter-turn around X aims +Z up. */
function pose(a: V, b: V, axis = 1): LocalPose {
  return {
    position: [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    rotation:
      axis === 0 ? [-Math.SQRT1_2, 0, 0, Math.SQRT1_2] : axis < 0 ? [0, 1, 0, 0] : [0, 0, 0, 1],
  };
}
/** @param ship - Fabricator with absolute datums, never a render mesh.
 * @returns Authoritative construction. Only declared levels may emit surface
 * callbacks. Far jobs can retain an entry frame without building a cabin liner. */
export function construction(ship: Ship): AssetConstruction {
  const { p, parts } = ship,
    zero: V = [0, 0, 0],
    origins = new Map(parts.map(({ id, at }) => [id, at]));
  origins.set("", zero);
  const origin = (id: string) => {
    const point = origins.get(id);
    if (!point) throw Error("Missing ship assembly " + id);
    return point;
  };
  const supports: SupportPort[] = [],
    attachments: AttachmentPort[] = [];
  for (const { id, at, kind, axis } of ship.ports) {
    const port = {
      id: local(id + "." + kind),
      part: local(id),
      contract: key(kind),
      version: 1,
      pose: pose(at, origin(id), axis),
      required: true,
      tolerance: 0.001,
    };
    if (kind === "deckSupport")
      supports.push({ ...port, mode: "supports", loadNewtons: p.beam * p.length * 800 });
    else attachments.push(port);
  }
  // Fit data-only envelopes without sampling render vertices. Include the angular
  // spread of sails and crane arms, side boats, yards and the full masthead rise.
  // The reserve is deliberately conservative on hybrid, non-seaworthy combinations.
  const radius = Math.max(
    2,
    p.beam * 0.7,
    p.oars ? p.oarLength : 0,
    p.paddle ? 2 * p.paddleRadius : 0,
    p.rig === "none" ? 0 : p.mastHeight * 1.2,
    p.cranes ? p.craneHeight : 0,
    p.funnels ? p.stackWidth : 0,
    p.terrace ? p.terraceDepth : 0,
  );
  const extent: V = [
    p.beam / 2 + radius + 6,
    p.freeboard * 2.45 +
      p.decks * p.floorHeight +
      Math.max(p.towerHeight, p.stackHeight, radius, p.layers * p.loadHeight) +
      12,
    p.length * (0.5 + Math.max(p.bowsprit / 100, 0.13)) + radius + 6,
  ];
  const portIDs = [...supports, ...attachments].map((port) => port.id);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-extent[0], -p.draft - radius - 4, -extent[2]], max: extent },
    parts: [
      { id: local(""), type, pose: pose(zero, zero) },
      ...parts.map(({ id, type, at }) => {
        const parent = id.includes(".") ? id.slice(0, id.lastIndexOf(".")) : "";
        return {
          id: local(id),
          type: key(type),
          parent: local(parent),
          pose: pose(at, origin(parent)),
        };
      }),
    ],
    slots: parts.flatMap(({ id, paints }) =>
      Array.from(new Set(paints), (role) => ({
        id: slot(local(id), role),
        part: local(id),
        substance: key(stock(p, role)),
        appearance: finishID(role),
        optical:
          role === "glass"
            ? { kind: "transmissive" as const, transmittance: 1 - p.shade / 100 }
            : { kind: "opaque" as const },
      })),
    ),
    supports,
    attachments,
    colliders: ship.solids.map(({ id, at, size }, i) => ({
      id: local(id + ".box" + String(i)),
      part: local(id),
      response: "solid",
      shape: { kind: "box", size },
      pose: pose(at, origin(id)),
    })),
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("rigidVessel") },
    lods: [0, 1, 2].map((level) => ({
      level,
      ports: portIDs,
      exactParts: parts.filter((part) => level <= part.last).map((part) => local(part.id)),
      deviation: level === 0 ? 0 : level === 1 ? radius : Math.max(...extent),
      maxTriangles: limits(level).triangles,
      maxBytes: limits(level).bytes,
    })),
  };
}
