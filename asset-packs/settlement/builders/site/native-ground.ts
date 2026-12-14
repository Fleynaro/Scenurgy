import type {
  AssetConstruction,
  GalleryValues,
  GeometryBatch,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type { SiteStyle } from "../../site/model";
import { projectSiteAsset, type SiteAssetOffer, type SiteFabrication } from "./fabrication";
import { SiteMesh, Stock } from "./stream";

/** The native SDK assembly and one materialized representation, before placement. */
export interface NativeGroundBuild {
  readonly construction: AssetConstruction;
  readonly geometry: readonly GeometryBatch[];
  readonly palette: SiteFabrication["palette"];
}

/** A trusted provider's synchronous realization in its own metre-local frame.
 * This is a binding to the same native construction kernel, not a Models card. */
export interface NativeGroundSource {
  readonly namespace: string;
  /** Alternate installed datum symbol; defaults to the native ground interface. */
  readonly supportContract?: string;
  /** Alternate native substance namespace, e.g. a stock. inventory. */
  readonly substancePrefix?: string;
  readonly buildNative: (edits: GalleryValues, level: 1 | 2) => NativeGroundBuild;
}

/** A flat, dry, static Site offer. No opening, water, power, traffic or motion
 * can be inferred from a mesh; those require independently installed contracts. */
export type NativeGroundSpec = Pick<
  SiteAssetOffer,
  | "name"
  | "label"
  | "services"
  | "parents"
  | "parcel"
  | "useApproach"
  | "walkApproach"
  | "horizontalDatum"
> & {
  /** Independent content axes, never a scene- or style-name dispatch. */
  readonly settings?: (style: SiteStyle, seed: number) => GalleryValues;
};

// Stock stream already applies the same per-piece face ceiling. Keep foreign
// sources below it before account/decode, even when only the far tier is shown.
const maxTriangles = 65536;
const maxGroundPorts = 128;
// Static public fittings can have up to 3 cm of designed buried anchors. The
// foot proof itself uses the exact much smaller native port tolerance.
const embedding = 0.03;
const yWiggle = 1e-6;

/** @param vertices - Packed XY/Z metre coordinates. @param a - First vertex.
 * @param b - Second vertex. @param x - Query X. @param z - Query Z.
 * @returns Twice the signed area of the XZ-space edge/query triangle. */
function side(vertices: Float32Array, a: number, b: number, x: number, z: number) {
  const ax = vertices[a * 3],
    az = vertices[a * 3 + 2],
    bx = vertices[b * 3],
    bz = vertices[b * 3 + 2];
  if (ax === undefined || az === undefined || bx === undefined || bz === undefined)
    throw RangeError("Site base references a missing vertex");
  return (bx - ax) * (z - az) - (bz - az) * (x - ax);
}

/** @param n - Full native records owned by this attempt.
 * @param namespace - Native material symbol family.
 * @param level - Requested actual, not advertised, LOD.
 * @param supportContract - Exact ground datum contract, not a backend string from a Director request.
 * @param substancePrefix - Geometric batch material symbol prefix, declared by its provider.
 * @returns Site transfer data with native slot IDs, never proxy-rendered. Each
 * required ground port must have a measured solid triangle at its datum.
 * The adapter rejects non-Site support mechanics rather than projecting them away. */
export function projectNativeGround(
  n: NativeGroundBuild,
  namespace: string,
  level: 1 | 2,
  supportContract = namespace + ":ground",
  substancePrefix = namespace + ":substance.",
): SiteFabrication {
  if (!supportContract.startsWith(namespace + ":") || !substancePrefix.startsWith(namespace + ":"))
    throw Error("Wrong native ground vocabulary");
  const { construction, geometry, palette } = n,
    { supports, colliders, lods, body, parts } = construction,
    allowance = lods.find((l) => l.level === level);
  if (
    body.kind !== "static" ||
    supports.length > maxGroundPorts ||
    !allowance ||
    allowance.maxTriangles > maxTriangles
  )
    throw RangeError("Unsupported dry ground construction");
  const solidParts = new Set<string>(
    colliders.filter((c) => c.response === "solid").map((c) => c.part),
  );
  const records = new Map(parts.map((p) => [p.id, p]));
  const feet = supports.filter((p) => p.required);
  for (const foot of feet) {
    const root = records.get(foot.part);
    if (
      foot.mode !== "requiresSupport" ||
      foot.contract !== supportContract ||
      !root ||
      root.parent !== undefined ||
      root.pose.position.some((v) => v !== 0) ||
      root.pose.rotation.some((v, i) => v !== (i === 3 ? 1 : 0)) ||
      foot.tolerance <= 0 ||
      foot.tolerance > embedding ||
      Math.abs(foot.pose.position[1]) > yWiggle
    )
      throw RangeError("Unresolved non-planar native support port");
  }
  if (!feet.length) throw RangeError("No required native ground support");

  const finishPrefix = namespace + ":finish.",
    slots = new Map(construction.slots.map((slot) => [slot.id, slot])),
    expected = new Set(allowance.exactParts),
    substances: Record<string, string> = Object.create(null) as Record<string, string>,
    appearances: Record<string, string> = Object.create(null) as Record<string, string>;
  let triangles = 0;
  for (const batch of geometry) {
    triangles += batch.indices.length / 3;
    if (!Number.isSafeInteger(triangles) || triangles > allowance.maxTriangles)
      throw RangeError("Native Site triangle allowance");
    for (const run of batch.surfaces) {
      const slot = slots.get(run.slot);
      if (
        !slot ||
        !slot.appearance.startsWith(finishPrefix) ||
        !slot.substance.startsWith(substancePrefix)
      )
        throw Error("Native Site binding changed");
      // Native batch IDs are renderer-local (and often include draw. or
      // batch.). Authenticate the actual common appearance through SDK slots.
      if (
        !palette[slot.appearance] ||
        (appearances[batch.id] && appearances[batch.id] !== slot.appearance)
      )
        throw Error("Native Site batch has inconsistent appearances");
      appearances[batch.id] = slot.appearance;
      const substance = slot.substance.slice(substancePrefix.length);
      if (!substance || (substances[batch.id] && substances[batch.id] !== substance))
        throw Error("Native Site batch has inconsistent substances");
      substances[batch.id] = substance;
      expected.delete(slot.part);
      if (!feet.length || !solidParts.has(slot.part)) continue;
      const { indices, positions } = batch;
      for (
        let i = run.firstIndex;
        feet.length !== 0 && i + 2 < run.firstIndex + run.indexCount;
        i += 3
      ) {
        const a = indices[i],
          b = indices[i + 1],
          c = indices[i + 2];
        if (a === undefined || b === undefined || c === undefined)
          throw Error("Missing ground triangle");
        const y0 = positions[3 * a + 1],
          y1 = positions[3 * b + 1],
          y2 = positions[3 * c + 1],
          cx = positions[3 * c],
          cz = positions[3 * c + 2];
        if (
          y0 === undefined ||
          y1 === undefined ||
          y2 === undefined ||
          cx === undefined ||
          cz === undefined
        )
          throw Error("Missing ground position");
        if (Math.min(y0, y1, y2) > embedding || Math.max(y0, y1, y2) < -embedding) continue;
        const area = side(positions, a, b, cx, cz);
        // A projected vertical side or degenerate face cannot bear on the plane.
        // A curved sill may instead touch it along an edge. Use the exact Y
        // interpolated at the claimed foot (not all three vertices' heights).
        if (Math.abs(area) < 1e-11) continue;
        for (let j = feet.length - 1; j >= 0; j--) {
          const foot = feet[j];
          if (!foot) continue;
          const [x, , z] = foot.pose.position;
          const w0 = side(positions, b, c, x, z) / area,
            w1 = side(positions, c, a, x, z) / area,
            w2 = 1 - w0 - w1;
          // Float32 construction endpoints at a rotated ground footprint can
          // land within roundoff of the exact driven datum. This tolerance is
          // dimensionless along one edge, not permission to enlarge the pad.
          if (
            Math.min(w0, w1, w2) >= -1e-5 &&
            Math.abs(w0 * y0 + w1 * y1 + w2 * y2) <= foot.tolerance + yWiggle
          )
            feet.splice(j, 1);
        }
      }
    }
  }
  if (feet.length || expected.size || !triangles)
    throw Error("Missing solid ground or exact LOD evidence: " + feet.map((p) => p.id).join(", "));
  return {
    geometry,
    substances,
    palette,
    appearances,
    finishPrefix,
    substancePrefix,
    solidParts,
    slots: () => construction.slots,
  };
}

/** World-local access to a validated native blueprint at its measured ground datum.
 * This callback is never copied into catalog records, packets or director JSON. */
type GroundSurvey = (style: SiteStyle, seed: number, level: 1 | 2) => NativeGroundBuild;
const groundSurvey = new WeakMap<SiteAssetOffer["survey"], GroundSurvey>();
const stockProjection = new WeakMap<
  NativeGroundBuild,
  { readonly level: 1 | 2; readonly projection: SiteFabrication; readonly namespace: string }
>();

/** @param native - The exact measured, locally enrolled dry SDK construction.
 * @param owner - Already committed identity. @param pose - Right-handed page-local placement.
 * @param budget - Existing resident page byte allowance.
 * @returns Existing Site material/part batches for the same provider buffers.
 * This helper neither looks up builders nor awards residency or native authority. */
export function nativeGroundDraw(
  native: NativeGroundBuild,
  owner: string,
  pose: LocalPose,
  budget: number,
) {
  const known = stockProjection.get(native);
  const [x, s, z, c] = pose.rotation;
  if (
    !known ||
    Math.abs(x) > 1e-10 ||
    Math.abs(z) > 1e-10 ||
    !Number.isFinite(budget) ||
    budget < 0
  )
    return;
  const mesh = new SiteMesh(known.level === 1 ? "near" : "far", {
    firstSurface: 0,
    maxBytes: budget,
    finitePositions: true,
  });
  projectSiteAsset(
    new Stock(mesh, owner, pose.position, 2 * Math.atan2(s, c)),
    known.projection,
    known.namespace,
  );
  const result = mesh.finish({ size: 1, cellSize: 1, firstRow: 0, endRow: 1 });
  return result.nextSurface === undefined &&
    result.owners.length === 1 &&
    result.owners[0]?.id === owner
    ? result
    : undefined;
}

/** @param survey - Function identity from the locally linked offer, not a descriptor.
 * @returns The same native ground constructor with its support proof, when enrolled. */
export const enrolledGroundSurvey = (survey: SiteAssetOffer["survey"]) => groundSurvey.get(survey);

/** @param source - Installed native fabricator, e.g. a street or a public-space supplier.
 * @param spec - Independently published semantic offers, metric parcel and style projection.
 * @returns Bounded verified dry stock. This does not reserve access by default;
 * a director must request it (or the provider certify a functional approach). */
export function siteNativeGround(
  source: NativeGroundSource,
  spec: NativeGroundSpec,
): SiteAssetOffer {
  const measure = (style: SiteStyle, seed: number, level: 1 | 2) => {
    const native = source.buildNative(spec.settings?.(style, seed) ?? {}, level);
    const projection = projectNativeGround(
      native,
      source.namespace,
      level,
      source.supportContract,
      source.substancePrefix,
    );
    return { native, projection };
  };
  const offer: SiteAssetOffer = {
    ...spec,
    slotNamespace: source.namespace,
    survey(style, _floors, seed, level) {
      return measure(style, seed, level).projection;
    },
    inspect(_, { bounds: { min, max } }) {
      // Independent Site stream readback: the transformed triangles, not only
      // the native construction declaration, must actually reach the parcel.
      return min[1] >= -embedding && min[1] <= yWiggle && max[1] > yWiggle;
    },
  };
  groundSurvey.set(offer.survey, (style, seed, level) => {
    const { native, projection } = measure(style, seed, level);
    stockProjection.set(native, { level, projection, namespace: source.namespace });
    return native;
  });
  return offer;
}
