import type { AssetConstruction, AttachmentPort, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { local, mountContract, type Identity, type Paint } from "./identity";
import { Skin, zero } from "./skin";
import type { Level, Stock } from "./controls";

/** Local nominal frame. Size is the maximum parked envelope, including
 * optional standoffs. Scaling is applied about the ground plane only. */
export interface Envelope {
  readonly size: Vec3;
  readonly nominal: Vec3;
  /** Optional anisotropic drawing-to-design ratios, applied before yaw. */
  readonly stretch?: Vec3;
}
/** Small stock palette: surface state changes do not change bindings.
 * @param t - Role of a visible coating. @param p - Admission record.
 * @returns sRGB base colour and independent physical responses. */
function coat(t: Paint, p: Stock) {
  const v = p.variation;
  const pigments: Record<Paint, readonly [number, number]> = {
    shell: [p.shellTint, 1],
    faded: [p.shellTint, 1 + 0.34 * v],
    trim: [p.trimTint, 1],
    detail: [p.shellTint, 1 - 0.43 * v],
    inset: [p.trimTint, 0.82],
    joint: [p.jointTint, 0.48],
    strut: [p.strutTint, 1],
    gloss: [p.strutTint, 1 + 0.52 * v],
    dark: [p.jointTint, 0.88],
    window: [p.jointTint, 1.48],
    light: [p.lightTint, 1],
    emblem: [p.lightTint, 0.45],
  };
  const [base, k] = pigments[t],
    channel = (s: number) => Math.min(1, (((base >>> s) & 255) * k) / 255);
  const color: Vec3 = [channel(16), channel(8), channel(0)];
  const glass = t === "window" || t === "light",
    satin = t === "dark" || t === "joint";
  return {
    color,
    roughness: glass ? 0.18 : satin ? 0.64 : 0.79 - 0.54 * p.gloss,
    metallic: glass || satin || t === "emblem" ? 0.06 : 0.39,
    weathering: glass ? 0 : p.wear,
    weatheringScale: 1.6 / p.scale,
    clearFinish: glass ? 0.7 : satin ? 0.04 : 0.41 * p.gloss,
    emission: t === "light" ? p.glow : t === "emblem" ? 0.11 * p.glow : 0,
  };
}

export const deckVehicleBudget = { maxTriangles: 36000, maxBytes: 2600000, maxRecords: 4096 };
/** @param id - Unique occurrence-local prefix. @param at - Support plane
 * centre in metres. @param yaw - About +Y in radians (+Z rotates toward +X).
 * @param p - Validated controls. @param catalog - Data-only vocabulary.
 * @param envelope - Unrotated full extents. @param draw - Pure exterior
 * recipe. @returns New material batches with optical ranges, assembled
 * construction and a deterministic, independent static contact stream. */
export async function fabricate<P extends Stock>(
  id: string,
  at: Vec3,
  yaw: number,
  p: P,
  catalog: Identity,
  envelope: Envelope,
  draw: (m: Skin<P>) => void,
) {
  if (
    !id ||
    Array.from(at).length !== 3 ||
    !at.every((x) => Number.isFinite(x) && Math.abs(x) < 4096) ||
    !Number.isFinite(yaw)
  )
    throw RangeError("Invalid deck vehicle pose");
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    S = p.scale,
    level = p.lod as Level;
  const kit = new Skin(id, catalog, p, level),
    batches = kit.fabricate(() => {
      draw(kit);
    });
  const [sx, sy, sz] = envelope.stretch ?? [1, 1, 1];
  const anisotropic = sx !== 1 || sy !== 1 || sz !== 1;
  const transform = (a: Float32Array, vector = false) => {
    const scale = vector ? 1 : S,
      ox = vector ? 0 : at[0],
      oy = vector ? 0 : at[1],
      oz = vector ? 0 : at[2];
    for (let j = 0; j < a.length; j += 3) {
      let x = a[j] ?? NaN,
        y = a[j + 1] ?? NaN,
        z = a[j + 2] ?? NaN;
      // Surface normals are covectors: apply the inverse transpose
      // before the rigid rotation, never the positional stretch itself.
      if (anisotropic) {
        if (vector) {
          x /= sx;
          y /= sy;
          z /= sz;
          const inv = 1 / Math.hypot(x, y, z);
          x *= inv;
          y *= inv;
          z *= inv;
        } else {
          x *= sx;
          y *= sy;
          z *= sz;
        }
      }
      a[j] = ox + scale * (c * x + s * z);
      a[j + 1] = oy + scale * y;
      a[j + 2] = oz + scale * (c * z - s * x);
    }
  };
  let bytes = 0,
    triangles = 0;
  const visible = new Set<string>();
  const meshes = batches.map<GalleryMesh>((b) => {
    const t = b.id.slice("batch.".length) as Paint;
    bytes += b.positions.byteLength + b.normals.byteLength + b.indices.byteLength;
    triangles += b.indices.length / 3;
    transform(b.positions);
    transform(b.normals, true);
    const surfaces = b.surfaces.map((r) => {
      const part = kit.owners.get(r.slot);
      if (!part) throw Error("Unbound vehicle coat");
      visible.add(part);
      return { ...r, part };
    });
    return {
      part: id,
      positions: b.positions,
      normals: b.normals,
      indices: b.indices,
      surfaces,
      material: catalog.key("finish." + t),
      ...coat(t, p),
    };
  });
  if (
    bytes > deckVehicleBudget.maxBytes ||
    triangles > deckVehicleBudget.maxTriangles ||
    kit.slots.length + kit.parts.length + 1 > deckVehicleBudget.maxRecords
  )
    throw RangeError("Deck vehicle budget exhausted");
  const contact = new Float32Array(kit.contact);
  transform(contact);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const port: AttachmentPort = {
    part: local(id),
    id: local(id + ".mount"),
    contract: mountContract,
    version: 1,
    required: true,
    tolerance: 0.001,
    pose: { position: [...at], rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
  };
  // Rotate all corners analytically. Include submillimetre Float32 slack,
  // not an observer-dependent envelope fitted after a particular LOD.
  const [w, h, l] = envelope.size,
    [x, y, z] = at;
  const bx = (S * (Math.abs(c) * w + Math.abs(s) * l)) / 2 + 0.0005,
    bz = (S * (Math.abs(c) * l + Math.abs(s) * w)) / 2 + 0.0005;
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [x - bx, y - 0.0005, z - bz], max: [x + bx, y + S * h + 0.0005, z + bz] },
    parts: kit.parts,
    slots: kit.slots,
    attachments: [port],
    supports: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: catalog.key("static") },
    colliders: [
      {
        id: local(id + ".contact"),
        part: local(id),
        response: "solid",
        shape: { kind: "mesh", digest },
        pose: zero,
      },
    ],
    lods: [0, 0.09, 0.22].map((v, i) => ({
      maxTriangles: deckVehicleBudget.maxTriangles,
      maxBytes: deckVehicleBudget.maxBytes,
      level: i,
      deviation: S * v,
      ports: [port.id],
      exactParts: level === i ? Array.from(visible, (k) => local(k)) : [],
    })),
  };
  return {
    meshes,
    contact,
    port,
    construction,
    extent: [w * S, h * S, l * S] as Vec3,
    facts: {
      LOD: level,
      "Displayed length (m)": l * S,
      "Displayed width (m)": w * S,
      "Displayed height (m)": h * S,
      "Nominal length (m)": envelope.nominal[2],
      Triangles: triangles,
      Bytes: bytes,
      "Static proxy triangles": contact.length / 9,
      Draws: meshes.length,
      Parts: kit.parts.length,
    },
  };
}
