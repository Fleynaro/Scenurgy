import {
  type AssetConstruction,
  type AttachmentPort,
  type GalleryMesh,
  type SupportPort,
} from "@scenurgy/asset-sdk";
import { local, sym } from "./identity";
import {
  defaultHangarLayout,
  planHangarDeck,
  mount,
  type HangarDeckControls,
  type HangarDeckLod,
  type HangarDeckPlan,
  type HangarFloorMount,
} from "./layout";
import { ApronStock, origin, type Rect } from "./stock";
import { appendCrossing, appendLane, appendLanePair } from "./lane";
import { appendRoundel } from "./pad";

/** Per job limits include all indexed surfaces and the shared RGBA atlas.
 * These cap render allocations, not the size of a compound hangar. */
export const flightBudget = { maxTriangles: 74000, maxBytes: 8 * 1024 * 1024, maxRecords: 15500 };
export type HangarPiece = "lane" | "pad";
/** Split each rank into gutters and tile stock before marking. A crossing
 * is the single interval shared by two subsequent cells, never two
 * overlapping border decals. The long side lanes run to every threshold. */
function drawApron(k: ApronStock, p: HangarDeckPlan) {
  const { w, d, trunk, rank, padWidth, padDepth, c } = p,
    m = trunk / 2;
  appendLanePair(k, "taxi", { x0: -m, x1: m, z0: -d, z1: d });
  for (const side of [-1, 1]) {
    const label = side < 0 ? "west" : "east",
      x = side * p.laneCentre,
      a = x - rank / 2,
      b = x + rank / 2,
      x0 = x - padWidth / 2,
      x1 = x + padWidth / 2;
    appendLane(k, label + ".walk", { x0: side < 0 ? -w : b, x1: side < 0 ? a : w, z0: -d, z1: d });
    appendLane(k, label + ".port", { x0: a, x1: x0, z0: -d, z1: d }, false);
    appendLane(k, label + ".starboard", { x0: x1, x1: b, z0: -d, z1: d }, false);
    let from = -d;
    for (let i = 0; i < c.rows; i++) {
      const pad = p.pads[i * 2 + (side < 0 ? 0 : 1)];
      if (!pad) throw RangeError("Missing landing face");
      const z = pad.at[2],
        z0 = z - padDepth / 2,
        z1 = z + padDepth / 2;
      appendCrossing(k, label + ".cross." + String(i), { x0, x1, z0: from, z1: z0 });
      appendRoundel(k, pad.id, { x0, x1, z0, z1 }, p.radius);
      from = z1;
    }
    appendCrossing(k, label + ".end", { x0, x1, z0: from, z1: d });
  }
}
/** Two directed end faces for a tile row. Both have local +Z extending
 * out of the sheet and +Y aligned with the floor's bearing normal. */
function joints(box: Rect): AttachmentPort[] {
  return [-1, 1].map(
    (side): AttachmentPort => ({
      id: local(side > 0 ? "apron.fore" : "apron.aft"),
      part: local("apron"),
      contract: sym("tileEnd"),
      required: false,
      version: 1,
      tolerance: 0.0001,
      pose: {
        position: [0, 0, side < 0 ? box.z0 : box.z1],
        rotation: side < 0 ? [0, 1, 0, 0] : [0, 0, 0, 1],
      },
    }),
  );
}
/** Any decorative top can change tessellation without changing the
 * structural rectangle. Two upward triangles cover every printed panel,
 * connection and berth. No lower slab, invisible lip, static prop or
 * material change is permitted to interrupt that contact plane. */
async function publish(
  k: ApronStock,
  box: Rect,
  meshes: GalleryMesh[],
  mounts: HangarFloorMount[],
  ports: AttachmentPort[],
) {
  const { x0: a, x1: b, z0: c, z1: d } = box;
  const contact = new Float32Array([a, 0, c, a, 0, d, b, 0, d, a, 0, c, b, 0, d, b, 0, c]);
  const hash = await crypto.subtle.digest("SHA-256", contact);
  const digest = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
  // Gameplay support budgets in newtons. A painted berth, arm socket
  // and rack recess support different classes of installable props.
  // These are separate from the visual coating and are not load ratings.
  const supports: SupportPort[] = mounts.map((m) => ({
    ...m.port,
    id: local("bearing." + m.id),
    contract: sym("bearing"),
    mode: "supports",
    loadNewtons: m.kind === "pad" ? 360000 : m.kind === "arm" ? 40000 : 10000,
  }));
  supports.push({
    id: local("bearing.floor"),
    part: local("apron"),
    contract: sym("bearing"),
    version: 1,
    tolerance: 0.0001,
    required: false,
    pose: origin,
    mode: "supports",
    loadNewtons: 10000,
  });
  const attachments = [...ports, ...mounts.map((m) => m.port)],
    ids = [...attachments, ...supports].map((p) => p.id);
  // A worker transfers each shared RGBA buffer once, even when every
  // finish references it. Count the underlying allocation, not its views.
  const used = new Set<ArrayBufferLike>();
  let triangles = 0;
  for (const m of meshes) {
    triangles += m.indices.length / 3;
    for (const v of [m.positions, m.indices, m.normals, m.surfaceMap?.rgba, m.surfaceMap?.uv])
      if (v) used.add(v.buffer);
  }
  const bytes = [...used].reduce((n, b) => n + b.byteLength, 0);
  if (
    triangles > flightBudget.maxTriangles ||
    bytes > flightBudget.maxBytes ||
    ids.length + k.parts.length + k.slots.length > flightBudget.maxRecords
  )
    throw RangeError("Flight apron budget exceeded");
  const exact = [...new Set(k.slots.map((s) => s.part))];
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: k.parts,
    slots: k.slots,
    attachments,
    supports,
    bounds: { min: [a, -0.001, c], max: [b, 0.001, d] },
    body: { kind: "static" },
    fracture: { kind: "none", reason: sym("fixed") },
    colliders: [
      {
        id: local("apron.surface"),
        part: local("apron"),
        pose: origin,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.07, 0.39].map((deviation, level) => ({
      level,
      deviation,
      ports: ids,
      exactParts: level === k.lod ? exact : [],
      maxBytes: flightBudget.maxBytes,
      maxTriangles: flightBudget.maxTriangles,
    })),
  };
  const facts = {
    LOD: k.lod,
    Triangles: triangles,
    Bytes: bytes,
    Surfaces: k.slots.length,
    Batches: meshes.length,
    Mounts: mounts.length,
    "Contact triangles": 2,
  };
  return { meshes, contact, construction, facts, mounts, ports: attachments };
}
/** @returns The full structural assembly or a plan-only path via
 * planHangarDeck. The shell is responsible for installing optional props. */
export async function buildHangarDeck(
  lod: HangarDeckLod = 0,
  input: Partial<HangarDeckControls> = {},
  layout = defaultHangarLayout,
) {
  if (![0, 1, 2].includes(lod)) throw RangeError("Invalid apron LOD");
  const plan = planHangarDeck(input, layout),
    k = new ApronStock(plan.c, lod);
  const { w, d, seat } = plan,
    box = { x0: -w, x1: w, z0: -d, z1: d };
  const meshes = k.bake(box, () => {
    drawApron(k, plan);
  });
  const artifact = await publish(k, box, meshes, plan.mounts, [seat]);
  return { ...artifact, plan, seat };
}
/** @param width - Tile width in metres. @param length - Exact longitudinal
 * fit; no rounding to a multiple of the marking pitch. The individual pad
 * shares the inlay and contact path without instantiating the entire hull. */
export async function buildHangarPiece(
  kind: HangarPiece,
  lod: HangarDeckLod = 0,
  input: Partial<HangarDeckControls> = {},
  width = kind === "pad" ? 17 : 12,
  length = kind === "pad" ? 17 : 26,
) {
  if (
    ![0, 1, 2].includes(lod) ||
    !["lane", "pad"].includes(kind) ||
    !(width >= 4 && width <= 36 && length >= 4 && length <= 54)
  )
    throw RangeError("Invalid flight deck stock");
  const { c } = planHangarDeck(input),
    k = new ApronStock(c, lod),
    radius = (Math.min(width, length) * c.padFill) / 2;
  const box = { x0: -width / 2, x1: width / 2, z0: -length / 2, z1: length / 2 };
  const meshes = k.bake(box, () => {
    if (kind === "pad") appendRoundel(k, "pad.sample", box, radius);
    else appendLanePair(k, "taxi", box);
  });
  return publish(
    k,
    box,
    meshes,
    kind === "pad" ? [mount("pad.sample", "pad", 0, 0, Math.PI, radius)] : [],
    joints(box),
  );
}
