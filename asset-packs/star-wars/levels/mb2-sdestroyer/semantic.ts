import {
  type AssetConstruction,
  type AssetPart,
  type GeometryBatch,
  type GalleryMesh,
  type AttachmentPort,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol, type SymbolDefinition, type Vec3 } from "@scenurgy/contracts";
import { observationPaneOpacity, type Detail, type Paint } from "./modules";
import type { Layout } from "./layout";

const key = (s: string) => parseSymbol("star-wars:mb2-level." + s, "");
const local = (s: string) => parseLocalId(s, "");
const materialPrefix = "star-wars:mb2-structure-";
const rotation = [0, 0, 0, 1] as const;
const kinds = {
  "refit-panel": "coated-steel",
  "refit-panel-muted": "coated-steel",
  "refit-shoulder": "alloy",
  "refit-gasket": "alloy",
  "refit-deck-joint": "alloy",
  "refit-deck-edge": "alloy",
  "refit-polished-deck": "alloy",
  "refit-deck-plate": "alloy",
  "refit-diffuser": "diffuser",
  "refit-blue": "diffuser",
  apron: "alloy",
  plate: "alloy",
  grate: "alloy",
  sill: "coated-steel",
  bulkhead: "coated-steel",
  frame: "alloy",
  "soffit-plate": "coated-steel",
  "soffit-return": "coated-steel",
  "soffit-mount": "coated-steel",
  "ledge-cap": "alloy",
  "gate-leaf": "coated-steel",
  "panel-glass": "display-cover",
  "observation-glass": "safety-glass",
  "panel-pixel": "diffuser",
  "hangar-strip": "diffuser",
  "cargo-olive": "coated-steel",
  "cargo-charcoal": "coated-steel",
  conduit: "alloy",
  diffuser: "diffuser",
  light: "diffuser",
} as const satisfies Record<Paint, string>;
const roles = [
  "assembly",
  "deck-stock",
  "wall-panel",
  "mount-rib",
  "ceiling-stock",
  "ramp-stock",
  "ramp-channel",
  "gate",
  "gate-frame",
  "gate-leaf",
  "marker",
  "mechanical-indicator",
  "gate-sill",
  "ledge-body",
  "ledge-cap",
  "ladder-rail",
  "ladder-rung",
  "ladder-foot",
  "catwalk-guard-rail",
  "catwalk-guard-upright",
  "west-sill-bevel",
  "west-sill-cheek",
  "west-sill-shelf",
  "west-sill-toe-wall",
  "observation-floor",
  "observation-shell",
  "observation-pane",
  "upper-perimeter-stock",
  "upper-perimeter-underside",
  "recess-base",
  "recess-lining",
  "recess-backing",
  "recess-rim",
  "recess-collar",
  "recess-upper-liner",
  "high-soffit-return",
  "high-soffit-mount",
  "service-corner-face",
  "service-corner-return",
  "service-grate-rim",
  "service-grate-return",
  "hangar-shoulder-lip",
  "hangar-shoulder-bevel",
  "hangar-shoulder-mount",
  "hangar-strip-splay",
  "hangar-strip-lens",
  "hangar-aft-bearing",
  "hangar-aft-emissive-return",
  "hangar-aft-lens",
  "hangar-aft-splay",
  "wall-sconce-shade",
  "wall-sconce-bracket",
  "wall-sconce-lens",
  "dock-fascia",
  "dock-splay",
  "light-standard",
  "light-standard-brace",
  "light-standard-housing",
  "light-standard-lens",
  "coffer-rim",
  "coffer-lens",
  "support-foot",
  "support-upright",
  "support-tie",
  "support-bearing",
  "pipe-run",
  "pipe-coupling",
  "pipe-hanger",
  "console-chassis",
  "console-panel-case",
  "console-coating",
  "console-display-cover",
  "console-light-element",
  "console-switch",
  "cargo-body",
  "cargo-lid",
  "cargo-skid",
  "cargo-fitting",
] as const;
type Role = (typeof roles)[number];

/** Vocabulary for the private module contract. This does not modify the
 * existing public or pinned Star Wars catalog. The eventual registration
 * must add this roster in the current-version pack only. */
export const levelSymbols: readonly SymbolDefinition[] = [
  ...roles.map((label): SymbolDefinition => ({ id: key("part." + label), kind: "type", label })),
  ...Array.from(
    new Set(Object.values(kinds)),
    (label): SymbolDefinition => ({ id: key("substance." + label), kind: "value", label }),
  ),
  ...Object.keys(kinds).map(
    (p): SymbolDefinition => ({ id: parseSymbol(materialPrefix + p, ""), kind: "value", label: p }),
  ),
  { id: key("protected-shell"), kind: "value", label: "Protected fixed level shell" },
];

/** Stable deterministic key for a surveyed occurrence. Coordinate samples
 * are frozen import station data, not worker emit order. The collision check
 * in the layout compiler rejects accidental duplicate occurrence addresses. */
export function surveyPartKey(values: readonly number[]): string {
  const serialized = values.join(",");
  let h = 14695981039346656037n;
  for (let i = 0; i < serialized.length; i++) {
    h = BigInt.asUintN(64, (h ^ BigInt(serialized.charCodeAt(i))) * 1099511628211n);
  }
  return h.toString(36);
}
function roleOf(id: string): Role {
  const p = id.split(".");
  if (p[0] !== "structure") throw Error("No structured asset scope for " + id);
  switch (p[1]) {
    case undefined:
      return "assembly";
    case "deck":
      return "deck-stock";
    case "wall":
      return p.includes("rib") ? "mount-rib" : p.includes("marker") ? "marker" : "wall-panel";
    case "ceiling":
    case "soffit":
    case "cowl":
      return "ceiling-stock";
    case "ramp":
      return p.includes("register")
        ? "marker"
        : p.includes("channel")
          ? "ramp-channel"
          : "ramp-stock";
    case "hangar-shoulder":
      return p.includes("bevel") ? "hangar-shoulder-bevel" : p.includes("mount") ? "hangar-shoulder-mount" : "hangar-shoulder-lip";
    case "hangar-strip":
      return p.includes("lens") ? "hangar-strip-lens" : "hangar-strip-splay";
    case "hangar-aft-fixture":
      return p.includes("lens") ? "hangar-aft-lens" : p.includes("bearing")
        ? "hangar-aft-bearing" : p.includes("return") ? "hangar-aft-emissive-return" : "hangar-aft-splay";
    case "wall-sconce":
      return p.includes("lens") ? "wall-sconce-lens" : p.includes("shade")
        ? "wall-sconce-shade" : "wall-sconce-bracket";
    case "dock-reveal":
      return p.includes("splay") ? "dock-splay" : "dock-fascia";
    case "service-grate":
      return p.includes("return") ? "service-grate-return" : "service-grate-rim";
    case "service-corner":
      return p.includes("bevel") ? "service-corner-face" : "service-corner-return";
    case "high-soffit":
      return p.includes("bevel") ? "high-soffit-return" : p.includes("mount") ? "high-soffit-mount" : "ceiling-stock";
    case "recess":
      return p.includes("floor") ? "recess-base" : p.includes("rim") ? "recess-rim"
        : p.includes("collar") ? "recess-collar" : p.includes("upper-liner") ? "recess-upper-liner"
        : p.includes("back") ? "recess-backing" : "recess-lining";
    case "observation":
      return p.includes("pane") ? "observation-pane" : p.includes("floor") ? "observation-floor" : "observation-shell";
    case "upper-perimeter":
      return p.includes("under") ? "upper-perimeter-underside" : "upper-perimeter-stock";
    case "west-sill":
      return p.includes("cheek") ? "west-sill-cheek" : p.includes("shelf") ? "west-sill-shelf"
        : p.includes("ramp") ? "ramp-stock" : p.includes("toe-panel") ? "west-sill-toe-wall" : "west-sill-bevel";
    case "factory-light":
      return p.includes("lens") ? "light-standard-lens" : p.includes("brace") ? "light-standard-brace"
        : p.includes("housing") ? "light-standard-housing" : "light-standard";
    case "guard":
      return p.includes("rail") ? "catwalk-guard-rail" : "catwalk-guard-upright";
    case "ladder":
      return p.includes("rung") ? "ladder-rung" : p.includes("rail") ? "ladder-rail" : "ladder-foot";
    case "plinth":
      return p.includes("cap") ? "ledge-cap" : "ledge-body";
    case "gate":
      if (p.length === 3) return "gate";
      if (p.includes("leaf")) return "gate-leaf";
      if (p.includes("indicator")) return "mechanical-indicator";
      if (p.includes("threshold")) return "gate-sill";
      return "gate-frame";
    case "junction":
      return p.includes("roof")
        ? "ceiling-stock"
        : p.includes("lens")
          ? "coffer-lens"
          : "coffer-rim";
    case "luminaire":
      return p.includes("lens") ? "coffer-lens" : "coffer-rim";
    case "pipe":
      if (p.includes("collar")) return "pipe-coupling";
      return p.includes("hanger") ? "pipe-hanger" : "pipe-run";
    case "support":
      return p.includes("foot")
        ? "support-foot"
        : p.includes("upright")
          ? "support-upright"
          : p.includes("tie")
            ? "support-tie"
            : "support-bearing";
    case "console":
      if(p.includes("glass"))return "console-display-cover";
      if(p.includes("plate"))return "console-coating";
      if(p.includes("switch"))return "console-switch";
      if(p.includes("column"))return "console-light-element";
      return p.includes("instrument")?"console-panel-case":"console-chassis";
    case "cargo":
      if (p.includes("skid")) return "cargo-skid";
      if (p.includes("lid")) return "cargo-lid";
      return p.includes("body") ? "cargo-body" : "cargo-fitting";
    default:
      throw Error("Missing level module role for " + id);
  }
}
type Extent = { min: [number, number, number]; max: [number, number, number] };
const empty = (): Extent => ({
  min: [Infinity, Infinity, Infinity],
  max: [-Infinity, -Infinity, -Infinity],
});
/** Add only finite authored vertices. Never publish an empty gate or part
 * as a spurious visible surface; logical apertures have an explicit origin. */
function enclose(b: Extent, v: Float32Array, i: number) {
  for (const a of [0, 1, 2] as const) {
    const x = v[i + a] ?? NaN;
    if (!Number.isFinite(x)) throw Error("Invalid component bound");
    b.min[a] = Math.min(b.min[a], x);
    b.max[a] = Math.max(b.max[a], x);
  }
}
const middle = (b: Extent): Vec3 => [
  (b.min[0] + b.max[0]) / 2,
  (b.min[1] + b.max[1]) / 2,
  (b.min[2] + b.max[2]) / 2,
];

/** Construction and geometry for the private recipe receipt. No build work,
 * asset publication, texture generation or main-thread environment changes
 * happen here. The collider digest describes only stationary construction. */
export async function structuralContract(
  plan: Layout,
  meshes: readonly GalleryMesh[],
  contact: Float32Array<ArrayBuffer>,
  attachments: readonly AttachmentPort[],
  lod: Detail,
): Promise<{ construction: AssetConstruction; geometry: readonly GeometryBatch[] }> {
  const bounds = empty(),
    measured = new Map<string, Extent>(),
    slots = new Map<string, SurfaceSlot>();
  const geometry = meshes.map((m, i): GeometryBatch => {
    const paint = m.material.startsWith(materialPrefix)
      ? (m.material.slice(materialPrefix.length) as Paint)
      : undefined;
    if (!paint || !Object.hasOwn(kinds, paint) || !m.normals || !m.surfaces?.length)
      throw Error("Unclassified structural draw");
    let previous = 0;
    for (const r of m.surfaces) {
      if (
        r.firstIndex !== previous ||
        r.indexCount % 3 !== 0 ||
        r.firstIndex + r.indexCount > m.indices.length
      )
        throw Error("Incomplete surface proof");
      const b = measured.get(r.part) ?? empty();
      for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k++) {
        const vertex = m.indices[k];
        if (vertex === undefined) throw Error("Missing bound vertex");
        enclose(b, m.positions, 3 * vertex);
        enclose(bounds, m.positions, 3 * vertex);
      }
      const old = slots.get(r.slot);
      const appearance = parseSymbol(m.material, "");
      if (old && (old.part !== r.part || old.appearance !== appearance))
        throw Error("Mixed material slot " + r.slot);
      measured.set(r.part, b);
      slots.set(r.slot, {
        id: r.slot,
        part: local(r.part),
        appearance,
        substance: key("substance." + kinds[paint]),
        optical: paint === "observation-glass"
          ? { kind: "transmissive", transmittance: 1 - observationPaneOpacity }
          : { kind: "opaque" },
      });
      previous = r.firstIndex + r.indexCount;
    }
    if (previous !== m.indices.length) throw Error("Unowned geometry");
    return {
      id: local("structure.draw.d" + i),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const root = local("structure"),
    centres = new Map<string, Vec3>([[root, [0, 0, 0]]]);
  for (const g of plan.gates) centres.set(g.id, g.at);
  for (const [part, extent] of measured) centres.set(part, middle(extent));
  const parts: AssetPart[] = Array.from(centres, ([part, centre]) => {
    const chain = part.split(".");
    chain.pop();
    while (chain.length && !centres.has(chain.join("."))) chain.pop();
    const parent = chain.join("."),
      at = centres.get(parent) ?? [0, 0, 0];
    const position: Vec3 = [centre[0] - at[0], centre[1] - at[1], centre[2] - at[2]];
    return {
      id: local(part),
      type: key("part." + roleOf(part)),
      ...(parent ? { parent: local(parent) } : {}),
      pose: { position, rotation },
    };
  });
  for (const a of attachments) if (!centres.has(a.part)) throw Error("Unowned native passage");
  const areas = await crypto.subtle.digest("SHA-256", contact);
  const digest = Array.from(new Uint8Array(areas), (x) => x.toString(16).padStart(2, "0")).join("");
  const ids = attachments.map((a) => a.id);
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds,
    body: { kind: "static" },
    parts,
    slots: [...slots.values()],
    attachments,
    supports: [],
    colliders: [
      {
        id: local("structure.contact"),
        part: root,
        response: "solid",
        pose: { position: [0, 0, 0], rotation },
        shape: { kind: "mesh", digest },
      },
    ],
    fracture: { kind: "none", reason: key("protected-shell") },
    lods: [0, 0.044, 0.09].map((deviation, level) => ({
      level,
      deviation,
      ports: ids,
      maxBytes: 8 * 1024 * 1024,
      maxTriangles: 45000,
      exactParts: level === lod ? [...measured.keys()].map(local) : [],
    })),
  };
  return { construction, geometry };
}
