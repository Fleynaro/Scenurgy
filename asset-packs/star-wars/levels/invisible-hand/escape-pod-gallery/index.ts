import { passageStudy } from "../transfer-corridors/study";
import {
  GallerySurfaceMapBudget,
  checkedGalleryValues,
  type AssetConstruction,
  type GalleryBuilder,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { fixed } from "../../shared/assembly";
import { planEscapeGallery } from "./plan";
import { structure } from "./structure";
import { Stock } from "./stock";
import { key, local } from "./identity";
import {
  escapeControls,
  escapeGalleryBudget,
  escapeGalleryFields,
  type EscapeEdits,
  type EscapeDetail,
} from "./controls";
export { verifyEscapeGallery } from "./verify";
export { escapeGallerySymbols } from "./identity";
export { planEscapeGallery, type EscapeStation, type EscapePlan } from "./plan";
export {
  escapeGalleryFields,
  escapeGalleryDefaults,
  escapeGalleryBudget,
  type EscapeEdits,
  type EscapeDetail,
  type EscapeControls,
} from "./controls";

/** @param m - Intact finish stream. @returns A survey layer, never the
 * persisted construction. Rebase only surviving optical index ranges. */
function survey(m: GalleryMesh): GalleryMesh[] {
  if (!m.surfaces) return [m];
  const visible = m.surfaces.filter((s) => !/^escape\.(?:roof\.|starboard-)/u.test(s.part));
  if (!visible.length) return [];
  if (visible.length === m.surfaces.length) return [m];
  const indices = new Uint16Array(visible.reduce((sum, s) => sum + s.indexCount, 0));
  let n = 0;
  const surfaces = visible.map((s) => {
    indices.set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), n);
    const portion = { ...s, firstIndex: n };
    n += s.indexCount;
    return portion;
  });
  return [{ ...m, indices, surfaces }];
}

/** @param complete - Actual unpeeled room. @param contact - Installed
 * metre-space collision triangles. @returns Conservative bounds and
 * measured costs, charging a shared RGBA raster only once. */
function measure(complete: GalleryMesh[], contact: Float32Array) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const maps = new GallerySurfaceMapBudget();
  let bytes = 0,
    triangles = 0;
  for (const positions of [contact, ...complete.map((m) => m.positions)]) {
    for (let i = 0; i < positions.length; i += 3)
      for (const axis of [0, 1, 2] as const) {
        const v = positions[i + axis] ?? NaN;
        if (!Number.isFinite(v)) throw RangeError("Invalid escape gallery surface");
        min[axis] = Math.min(min[axis], v);
        max[axis] = Math.max(max[axis], v);
      }
  }
  for (const m of complete) {
    triangles += m.indices.length / 3;
    bytes +=
      m.indices.byteLength +
      m.positions.byteLength +
      (m.normals?.byteLength ?? 0) +
      (m.colors?.byteLength ?? 0) +
      maps.bytes(m.surfaceMap, m.positions.length / 3);
  }
  return { bounds: { min, max }, bytes, triangles };
}

/** @param lod - Requested representation only.
 * @param edits - Designer overrides in metres, counts or RGB.
 * @param from - Actual supplied room opening. All geometry and mounting
 * frames are placed in that same frame; append this result with fixed pose.
 * @returns The structure without duplicate pod leaves; attach a keyed
 * door to each of the returned station ports to complete the gallery. */
export async function buildEscapeGallery(
  lod: EscapeDetail = 0,
  edits: EscapeEdits = {},
  from?: Socket,
) {
  const p = planEscapeGallery({ ...edits, lod }, from);
  const w = new Stock(p, lod);
  const complete = w.pour(() => {
      structure(w);
    }),
    contact = new Float32Array(w.contact);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const ports = [
    p.entry.port,
    ...(p.exit ? [p.exit.port] : []),
    ...p.stations.flatMap((s) => [s.port, s.crown]),
  ];
  const { bounds, bytes, triangles } = measure(complete, contact),
    exact = [...new Set(w.slots.map((slot) => slot.part))];
  const limits = escapeGalleryBudget;
  if (
    !contact.length ||
    triangles > limits.maxTriangles ||
    bytes > limits.maxBytes ||
    complete.length > limits.maxDraws ||
    w.parts.length + w.slots.length + ports.length > limits.maxRecords
  )
    throw RangeError("Escape gallery exceeds construction budget");
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: w.parts,
    slots: w.slots,
    attachments: ports,
    supports: [],
    bounds,
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixed") },
    colliders: [
      {
        id: local("escape.shell"),
        part: local("escape"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.12, 0.28].map((deviation, level) => ({
      level,
      deviation,
      maxBytes: limits.maxBytes,
      maxTriangles: limits.maxTriangles,
      exactParts: level === lod ? exact : [],
      ports: ports.map((port) => port.id),
    })),
  };
  const meshes = p.c.cutaway ? complete.flatMap(survey) : complete;
  const facts = {
    LOD: lod,
    Triangles: triangles,
    "Resident bytes": bytes,
    "Contact faces": contact.length / 9,
    "Semantic parts": w.parts.length,
    "Mounting stations": p.stations.length,
    "Levels ports": p.exit ? 2 : 1,
  };
  return { ...p, plan: p, construction, ports, complete, meshes, contact, bounds, facts };
}

/** Presets are fully expanded so a caller may change a neighbouring
 * aperture, lighting or number of stations without losing any other edits. */
const presets: readonly [string, string, EscapeEdits][] = [
  [
    "Bridge escape gallery",
    "Four banks, arched overhead beams and a sealed aft pressure gate.",
    {},
  ],
  [
    "Open transfer",
    "A two-bank room with a second native round connection.",
    {
      sealed: false,
      profile: "round",
      bays: 2,
      pitch: 3.75,
      arms: 3,
      mouthWidth: 3.8,
      lamp: 0xfedc9b,
      lampPeriod: 1,
      wash: 0.44,
      wall: 0x999189,
    },
  ],
  [
    "Deck survey",
    "Inspect the sleeves and clear stair treads without the overhead structure.",
    { bays: 3, cutaway: true, marks: 3, diameter: 1.42, guide: 0xff9a40 },
  ],
  [
    "Reserve pod bay",
    "Single compact section, broad landing, low red standby lighting.",
    {
      bays: 1,
      margin: 1.5,
      arms: 1,
      lamp: 0xf9795d,
      frame: 0x344354,
      wall: 0x5c6671,
      vents: 4,
      gain: 0.6,
      lampPeriod: 1,
      diameter: 1.6,
    },
  ],
];
export const escapeGalleryCards: readonly GalleryBuilder[] = [
  {
    id: "invisible-hand-escape-gallery",
    name: "Invisible Hand · Escape pod gallery shell",
    category: "Levels",
    description:
      "Empty pressure gallery with open round seats, service arms and boarding steps. Install independent hatches on the wall mounts.",
    tags: ["Star Wars", "Invisible Hand", "Pressure gallery", "Escape pods"],
    heavy: true,
    fields: escapeGalleryFields,
    presetSheet: {
      url: new URL("./presets.jpg", import.meta.url).href,
      columns: 2,
      aspect: 16 / 9,
    },
    presets: presets.map(([name, description, edits]) => ({
      name,
      description,
      values: checkedGalleryValues({ fields: escapeGalleryFields }, escapeControls(edits)),
    })),
    async build(values) {
      const c = checkedGalleryValues({ fields: escapeGalleryFields }, values) as EscapeEdits;
      const r = await buildEscapeGallery(c.lod as EscapeDetail, c);
      return {
        meshes: r.meshes,
        facts: r.facts,
        stage: passageStudy(r.run, {
          width: r.c.width,
          height: r.c.height,
          tint: r.c.lamp,
          glow: r.c.gain,
          cutaway: r.c.cutaway,
        }),
      };
    },
  },
];
