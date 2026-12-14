import type { AssetConstruction, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { local, sym } from "./identity";
import {
  defaultDeckLayout,
  planObservationDeck,
  type DeckLayout,
  type DeckControls,
  type DeckLod,
} from "./layout";
import { DeckStock, origin, required, type Loop } from "./stock";
import { hullPlating } from "./plating";
import { appendSeatDais, daisFootprint } from "./dais";
import { appendStation, appendTableCourt, stationFootprint, tableFootprint } from "./station";
import { appendTransfer, stairBounds } from "./transfer";
import { appendLightLane, laneBounds } from "./runway";

export type DeckComponent = "dais" | "station" | "transfer" | "runway";
export const deckBudget = { maxBytes: 8 * 1024 * 1024, maxTriangles: 58000, maxRecords: 15000 };
/** A compound floor is not a plane behind a group of props. These
 * disjoint contours subtract the actual penetrations and the stair run
 * before any inserts are added to the shared material-major buffers. */
function draw(k: DeckStock, part: DeckComponent | "deck") {
  const p = k.p;
  if (part === "deck") {
    const outer: Loop = p.outline.map(([x, , z]) => [x, Math.max(z, p.front)]);
    const holes: Loop[] = [daisFootprint(p), tableFootprint()];
    for (const s of [-1, 1] as const) {
      holes.push(stationFootprint(p, s), laneBounds(p, s).loop, stairBounds(p, s).loop);
    }
    hullPlating(k, outer, holes);
    appendTableCourt(k);
    k.support("court", [0, 0, -3.65], 9000);
  }
  if (part === "deck" || part === "dais") appendSeatDais(k);
  if (part === "deck" || part === "transfer") appendTransfer(k);
  if (part === "deck" || part === "station") appendStation(k, 1);
  if (part === "deck" || part === "runway") appendLightLane(k, 1);
  if (part === "deck") {
    appendStation(k, -1);
    appendLightLane(k, -1);
  }
}
/** Read the actual rendered and collision envelopes. Isolated bay cards
 * keep their own local bounds rather than inheriting an entire ship hull. */
function envelope(meshes: readonly GalleryMesh[], contact: Float32Array) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const q of [contact, ...meshes.map((m) => m.positions)]) {
    for (let i = 0; i < q.length; i += 3)
      for (const a of [0, 1, 2] as const) {
        const v = required(q[i + a]);
        if (v < min[a]) min[a] = v;
        if (v > max[a]) max[a] = v;
      }
  }
  for (const a of [0, 1, 2] as const) {
    min[a] -= 0.001;
    max[a] += 0.001;
  }
  return { min: min as Vec3, max: max as Vec3 };
}
/** @returns Stable physical contact, prop frames and mapped stock for
 * precisely one requested LOD. Input dimensions are already in metres. */
async function make(
  part: DeckComponent | "deck",
  lod: DeckLod,
  input: Partial<DeckControls>,
  layout: DeckLayout,
) {
  if (![0, 1, 2].includes(lod)) throw RangeError("Unknown deck LOD");
  const plan = planObservationDeck(input, layout),
    k = new DeckStock(plan, lod);
  const meshes = k.render(() => {
    draw(k, part);
  });
  const contact = new Float32Array(k.solids);
  const hash = await crypto.subtle.digest("SHA-256", contact);
  const digest = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
  const { mounts, threshold } = plan;
  const sockets =
    part === "deck"
      ? Object.values(mounts)
      : part === "dais"
        ? [mounts.chair, mounts.leftLight, mounts.rightLight]
        : part === "station"
          ? [mounts.rightConsole, mounts.rightPost]
          : [];
  const ports = [...sockets.map((m) => m.port), ...k.ends];
  if (part === "deck" || part === "transfer") ports.push(threshold);
  const ids = [...ports, ...k.supports].map((p) => p.id);
  const triangles = meshes.reduce((n, m) => n + m.indices.length / 3, 0),
    bytes = meshes.reduce(
      (n, m) => n + m.indices.byteLength + m.positions.byteLength + (m.normals?.byteLength ?? 0),
      0,
    );
  if (
    triangles > deckBudget.maxTriangles ||
    bytes > deckBudget.maxBytes ||
    ids.length + k.parts.length + k.slots.length > deckBudget.maxRecords
  )
    throw RangeError("Observation deck budget");
  const exact = [...new Set(k.slots.map((s) => s.part))];
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: k.parts,
    slots: k.slots,
    attachments: ports,
    supports: k.supports,
    bounds: envelope(meshes, contact),
    body: { kind: "static" },
    fracture: { kind: "none", reason: sym("rigid") },
    colliders: [
      {
        id: local("deck.structural"),
        part: local("deck"),
        response: "solid",
        shape: { kind: "mesh", digest },
        pose: origin,
      },
    ],
    lods: [0, 0.025, 0.14].map((deviation, level) => ({
      level,
      deviation,
      ports: ids,
      maxBytes: deckBudget.maxBytes,
      maxTriangles: deckBudget.maxTriangles,
      exactParts: level === lod ? exact : [],
    })),
  };
  const facts = {
    LOD: lod,
    Triangles: triangles,
    "GPU bytes": bytes,
    "Contact triangles": contact.length / 9,
    Attachments: ports.length,
    "Walking supports": k.supports.length,
    "Semantic parts": k.parts.length,
  };
  return { meshes, contact, construction, ports, plan, facts, sockets };
}
export async function buildObservationDeck(
  lod: DeckLod = 0,
  input: Partial<DeckControls> = {},
  layout = defaultDeckLayout,
) {
  const deck = await make("deck", lod, input, layout);
  const { mounts, threshold } = deck.plan;
  return { ...deck, mounts, threshold };
}
/** No other modules are generated for an isolated component. Slots only
 * include physical connections present in this particular piece. */
export function buildDeckComponent(
  kind: DeckComponent,
  lod: DeckLod = 0,
  input: Partial<DeckControls> = {},
  layout = defaultDeckLayout,
) {
  return make(kind, lod, input, layout);
}
