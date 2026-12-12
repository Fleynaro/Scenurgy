import { checkPath, offset, routeFrame, routePort, shift } from "../core/index";
import type { Point, RouteFrame, RoutePath, RoutePort } from "../core/index";
import { RouteSkin } from "../core/skin";
import type { RouteFinish } from "../core/skin";
import { beam, prism, stations } from "../core/sweep";

/** Common low-level dimensions shared by the editable bridge workshop and
 * the underside of any elevated road span. Tuples: min, max, step, default,
 * human description. Lateral margins belong to the usable deck width. */
export const bridgeFields = {
  depth: [0.2, 2, 0.05, 0.55, "Slab depth (m)"],
  girderDepth: [0, 2, 0.05, 0.7, "Longitudinal beam depth (m)"],
  girderCount: [0, 12, 1, 4, "Stringers across deck"],
  piers: [0, 12, 1, 3, "Intermediate pier stations"],
  pierWidth: [0.3, 3, 0.05, 1.25, "Support shaft width (m)"],
  shaftSpread: [0, 0.85, 0.05, 0.5, "Paired shaft separation / width"],
  footY: [-40, 30, 0.25, 0, "Footing datum Y (m)"],
  railHeight: [0, 2.5, 0.05, 1.1, "Parapet height (m)"],
  railRows: [0, 6, 1, 2, "Horizontal parapet rails"],
  panelLength: [1, 10, 0.25, 3.5, "Truss / baluster bay (m)"],
  trussHeight: [0, 6, 0.1, 0, "Side chord height (m)"],
  member: [0.05, 0.5, 0.01, 0.16, "Truss member gauge (m)"],
  towerHeight: [0, 24, 0.5, 0, "Mast above deck (m)"],
  stays: [0, 12, 1, 0, "Stay pairs per tower side"],
  deckColor: [0, 0xffffff, 1, 0x767b7e, "Deck"],
  frameColor: [0, 0xffffff, 1, 0x445f67, "Frame"],
  shaftColor: [0, 0xffffff, 1, 0xb2aa99, "Piers"],
  trimColor: [0, 0xffffff, 1, 0xe3c990, "Handrail / stays"],
  metal: [0, 1, 0.05, 0.55, "Frame metalness"],
  wear: [0, 1, 0.05, 0.15, "Weathering"],
  glow: [0, 3, 0.05, 0, "Handrail glow"],
} as const;
/** Public numeric support contract. Any omitted field uses its documented default. */
export type BridgeStructure = Partial<Record<keyof typeof bridgeFields, number>>;
type Settings = Required<BridgeStructure>;
/** @param edits - Structural overrides. @returns Bounded, cross-checked inputs. */
export function bridgeSettings(edits: BridgeStructure = {}): Settings {
  const out = {} as Settings;
  for (const k of Object.keys(edits))
    if (!Object.hasOwn(bridgeFields, k)) throw new RangeError("Unknown bridge parameter " + k);
  for (const key of Object.keys(bridgeFields) as (keyof Settings)[]) {
    const [min, max, step, fallback] = bridgeFields[key];
    const v = edits[key] ?? fallback;
    if (!Number.isFinite(v) || v < min || v > max || (step === 1 && !Number.isInteger(v)))
      throw new RangeError("Invalid bridge parameter " + key);
    out[key] = v;
  }
  if (out.stays && (!out.towerHeight || !out.piers))
    throw new RangeError("Stays require supported masts");
  if (out.towerHeight && !out.piers) throw new RangeError("A mast needs a pier");
  if (out.girderCount && !out.girderDepth) throw new RangeError("Stringers require positive depth");
  return out;
}
/** @param edits - Finish values. @returns Distinct substances for structural layers. */
export function bridgePalette(edits: BridgeStructure = {}): Readonly<Record<string, RouteFinish>> {
  const p = bridgeSettings(edits);
  return {
    slab: { color: p.deckColor, substance: "concrete", weathering: p.wear },
    shaft: { color: p.shaftColor, substance: "concrete", weathering: p.wear },
    chord: {
      color: p.frameColor,
      substance: "alloy",
      metallic: p.metal,
      roughness: 0.47,
      weathering: p.wear,
    },
    parapet: {
      color: p.trimColor,
      substance: "alloy",
      metallic: p.metal,
      emission: p.glow,
      roughness: 0.4,
      weathering: p.wear,
    },
    cable: {
      color: p.trimColor,
      substance: "steel",
      metallic: 0.78,
      roughness: 0.36,
      weathering: p.wear,
    },
  };
}
/** @param path - Deck-top alignment. @param width - Full clear section,
 * excluding outer side members. @returns Mating sockets at the top datum. */
export function bridgeDeckPorts(path: RoutePath, width: number): readonly RoutePort[] {
  return [routePort(path, "start", width, "deck"), routePort(path, "end", width, "deck")];
}
/** @param frame - Parent section. @param dy -
 * Signed shift along its normal. @returns Adjusted section for the slab under
 * a continuous surface. A route remains geometrically separate from its host. */
function underside(frame: RouteFrame, dy: number): RouteFrame {
  return { ...frame, center: offset(frame, 0, dy) };
}
/** A shaft clearance envelope; external crossing planners must reserve it. */
export interface PierWitness {
  /** Centre in plan at the footing datum. */ readonly center: Point;
  /** Radius enclosing the full square footing. */ readonly radius: number;
  /** Lateral bearing ends; not just a zero-width centre-line support. */ readonly beam: readonly [
    Point,
    Point,
  ];
}
/**
 * @param skin - Common skin and finish inventory. @param id - Stable branch id.
 * @param path - Surface datum. @param width - Clear deck width in metres.
 * @param structure - Independent structural low-level choices.
 * @param overlay - Inset below an existing top layer; undefined builds a
 * standalone deck. A covering surface omits the duplicate top and interior caps.
 * @returns Support witnesses for clearance testing by a composing provider.
 */
export function addBridge(
  skin: RouteSkin,
  id: string,
  path: RoutePath,
  width: number,
  structure: BridgeStructure = {},
  overlay?: number,
): PierWitness[] {
  const p = bridgeSettings(structure),
    half = width / 2;
  const check = checkPath(path, half + p.member);
  if (!check.ok) throw new RangeError(check.reason);
  if (
    !(width >= 1 && width <= 100) ||
    !(path.length >= 2 && path.length <= 512) ||
    !(overlay === undefined || (overlay >= 0 && overlay < 3))
  )
    throw new RangeError("Invalid deck envelope");
  const lift = -(overlay ?? 0);
  const frames = stations(path).map((f) => underside(f, lift));
  const base = (t: number) => underside(routeFrame(path, t), lift);
  const n = frames.length - 1;
  const pitch = path.length / (p.piers + 1);
  if (p.piers && pitch < Math.max(2, p.pierWidth * 1.9))
    throw new RangeError("Overlapping support stations");
  if (p.piers && p.shaftSpread > 0 && width * p.shaftSpread < p.pierWidth * 1.6)
    throw new RangeError("Paired shaft feet overlap; choose a central shaft");
  const gDepth = p.girderCount ? p.girderDepth : 0;
  const beamWidth = Math.min(
    (width / Math.max(1, p.girderCount)) * 0.65,
    Math.max(0.15, p.girderDepth * 0.38),
  );
  for (let i = 0; i < n; i++) {
    const a = frames[i],
      b = frames[i + 1];
    if (!a || !b) throw new RangeError("Broken bridge stations");
    // In assembled runs, top and end planes are owned by the wearing course or
    // hub. Never create a z-fighting overlay across a real deck boundary.
    prism(skin, id + ".deck", "slab", a, b, -half, half, -p.depth, 0, {
      solid: true,
      start: overlay === undefined && i === 0,
      end: overlay === undefined && i === n - 1,
      noTop: overlay !== undefined,
    });
  }
  // Stringer layout survives all levels, but web flanges are only inspected
  // near the deck. Advancing a whole member at a time coalesces surface ranges.
  for (let j = 0; j < p.girderCount; j++) {
    const x = ((j + 0.5) / p.girderCount - 0.5) * width;
    const gid = id + ".girder." + String(j);
    for (let i = 0; i < n; i++) {
      const a = frames[i],
        b = frames[i + 1];
      if (!a || !b) throw new RangeError("Missing girder section");
      prism(
        skin,
        gid,
        "chord",
        a,
        b,
        x - beamWidth * 0.5,
        x + beamWidth * 0.5,
        -p.depth - gDepth,
        -p.depth,
        { solid: true, noTop: true, start: i === 0, end: i === n - 1 },
      );
      if (!skin.lod)
        prism(
          skin,
          gid + ".flange",
          "chord",
          a,
          b,
          x - beamWidth * 0.69,
          x + beamWidth * 0.69,
          -p.depth - gDepth - 0.01,
          -p.depth - gDepth * 0.88,
          { start: i === 0, end: i === n - 1 },
        );
    }
  }
  const supports: PierWitness[] = [];
  for (let i = 1; i <= p.piers; i++) {
    // Align the crosshead to the SAME sampled deck frame: a curved or pitched
    // underside cannot be seated against an independently interpolated chord.
    const index = Math.round((n * i) / (p.piers + 1)),
      a = frames[index],
      t = index / n;
    if (!a) throw new RangeError("Missing bearing section");
    const y = -p.depth - gDepth;
    const stem = p.pierWidth,
      cap = Math.min(0.68, stem * 0.5),
      ext = half * 0.95;
    const A = offset(a, -ext, y - cap / 2),
      B = offset(a, ext, y - cap / 2);
    const name = id + ".pier." + String(i);
    // The bearing axis is transverse. Use the actual deck normal, not world Y,
    // so a banked deck does not hover above the outside support.
    beam(skin, name + ".bearing", "shaft", A, B, stem, cap, true, a.up);
    for (const side of p.shaftSpread ? [1, -1] : [0]) {
      const top = offset(a, side * half * p.shaftSpread, y - cap * 0.78);
      const foot: Point = [top[0], p.footY, top[2]];
      if (top[1] - foot[1] < stem * 0.3) throw new RangeError("Footing would pierce the deck");
      const sid = name + "." + String(side + 1);
      beam(skin, sid + ".column", "shaft", foot, top, stem, stem, true);
      const size = stem * 1.55;
      beam(
        skin,
        sid + ".shoe",
        "shaft",
        foot,
        shift(foot, [0, 1, 0], stem * 0.25),
        size,
        size,
        true,
      );
      supports.push({ center: foot, radius: size / Math.SQRT2, beam: [A, B] });
      if (skin.lod < 2)
        beam(
          skin,
          sid + ".collar",
          "chord",
          shift(top, [0, -1, 0], Math.min(stem * 0.31, (top[1] - foot[1]) * 0.5)),
          top,
          stem * 1.2,
          stem * 1.2,
        );
    }
    if (p.towerHeight)
      for (const side of [-1, 1]) {
        const x = side * (half + p.member * 0.5);
        const top = offset(a, x, p.towerHeight);
        const tag = name + (side > 0 ? ".right" : ".left");
        beam(
          skin,
          tag + ".mast",
          "chord",
          offset(a, x, -p.depth),
          top,
          p.member * 1.65,
          p.member * 1.65,
          true,
        );
        for (let k = 1; k <= p.stays; k++) {
          if ((skin.lod === 2 && k % 3 !== 1) || (skin.lod === 1 && k % 2 === 0)) continue;
          for (const sign of [-1, 1]) {
            const station = t + (sign * 0.46 * k) / ((p.piers + 1) * p.stays);
            const anchor = offset(base(station), x, 0);
            beam(
              skin,
              tag + ".stay." + String(k) + "." + String(sign + 1),
              "cable",
              top,
              anchor,
              p.member * 0.24,
              p.member * 0.24,
            );
          }
        }
      }
  }
  // Edge treatments are independent: a plated deck can have a low parapet,
  // a tall truss, both, or neither. Sample every bay by arc length.
  const bays = Math.max(
    Math.ceil(path.length / p.panelLength),
    Math.ceil(Math.abs(path.bend ?? 0) / 3),
  );
  for (const side of [-1, 1]) {
    const x = side * (half + p.member * 0.5);
    const name = id + (side > 0 ? ".right" : ".left");
    for (let i = 0; i <= bays; i++) {
      const a = base(i / bays),
        tag = name + ".bay." + String(i);
      const h = Math.max(p.railHeight, p.trussHeight);
      if (h)
        beam(
          skin,
          tag + ".post",
          "chord",
          offset(a, x, -p.depth * 0.6),
          offset(a, x, h),
          p.member,
          p.member,
          true,
        );
      if (i === bays) continue;
      const b = base((i + 1) / bays);
      if (p.trussHeight) {
        beam(
          skin,
          tag + ".chord",
          "chord",
          offset(a, x, p.trussHeight),
          offset(b, x, p.trussHeight),
          p.member,
          p.member,
          true,
        );
        beam(
          skin,
          tag + ".diagonal",
          "chord",
          offset(a, x, i % 2 ? p.trussHeight : 0),
          offset(b, x, i % 2 ? 0 : p.trussHeight),
          p.member * 0.7,
          p.member * 0.7,
          true,
        );
      }
      if (p.railHeight) {
        // One continuous physical parapet even if decorative rails simplify.
        const A = offset(a, x, 0),
          B = offset(b, x, 0),
          C = offset(b, x, p.railHeight),
          D = offset(a, x, p.railHeight);
        if (p.railRows) skin.contactQuad(A, B, C, D);
        for (let j = p.railRows; j >= 1; j--) {
          if (skin.lod === 2 && j !== p.railRows) continue;
          const y = (p.railHeight * j) / p.railRows;
          beam(
            skin,
            tag + ".rail." + String(j),
            "parapet",
            offset(a, x, y),
            offset(b, x, y),
            p.member * 0.65,
            p.member * 0.55,
          );
        }
        if (!skin.lod && p.railRows)
          for (const at of [0.25, 0.5, 0.75]) {
            const f = base((i + at) / bays);
            beam(
              skin,
              tag + ".baluster." + String(at * 4),
              "chord",
              offset(f, x, -p.depth * 0.3),
              offset(f, x, p.railHeight),
              p.member * 0.25,
              p.member * 0.25,
            );
          }
      }
    }
  }
  return supports;
}
/** @param path - Top surface. @param width - Clear width. @param structure -
 * Low-level dimensions. @param lod - Resident level. @param signal - Fence.
 * @returns A checked deck plus explicit support envelope, never implicit traffic. */
export async function buildBridge(
  path: RoutePath,
  width: number,
  structure: BridgeStructure = {},
  lod: 0 | 1 | 2 = 0,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const skin = new RouteSkin("bridge", lod, bridgePalette(structure));
  const supports = addBridge(skin, "span", path, width, structure);
  const ports = bridgeDeckPorts(path, width);
  return { ...(await skin.build(ports, { path, width, structure }, signal)), ports, supports };
}
