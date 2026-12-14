import { interiorStage } from "../../shared/interior-stage";
import {
  checkedGalleryValues,
  type GalleryMesh,
  type GalleryBuilder,
  type GalleryPreset,
} from "@scenurgy/asset-sdk";
import {
  mainHangarFields,
  recipe,
  type MainKind,
  type MainEdits,
  type HangarLod,
} from "./controls";
import { buildMainHangar, buildMainHangarPart } from "./assembly";
import { speck } from "./material";

/** @param lod - Requested preview resolution. @param seed - Stellar sample.
 * @returns A camera-relative backdrop in the flight direction, deliberately
 * excluded from the room SDK model. It is not a second collision plane or an
 * opaque impostor over the atmospheric screen. Attach an external cosmos
 * instead by omitting this optional Models-only drawing. */
export function mainHangarBackdrop(lod: HangarLod = 0, seed = 37): GalleryMesh {
  const n = ([1024, 512, 256] as const)[lod],
    h = n / 2,
    rgba = new Uint8Array(n * h * 4);
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const noise = (a: number, b: number) => {
    const i = Math.floor(a),
      j = Math.floor(b),
      u = smooth(a - i),
      v = smooth(b - j);
    const at = (k: number) => speck(seed, k) + u * (speck(seed, k + 1) - speck(seed, k));
    const k = 419 * j + i;
    return at(k) * (1 - v) + at(k + 419) * v;
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / h,
        k = 4 * (x + n * y);
      const cloud =
        noise(14 * u, 7 * v) * 0.55 + noise(37 * u, 18 * v) * 0.27 + noise(107 * u, 54 * v) * 0.18;
      const d = v - 0.45 - 0.212 * Math.sin(u * 6.28 + 0.45) - 0.08 * (cloud - 0.5);
      const mist = (cloud * cloud) / (1 + 37 * d * d);
      const rim = 1 / (1 + 388 * (v - 0.66 + 0.6 * u - 0.21) ** 2 + 53 * (u - 0.39) ** 2);
      const sparkle = speck(seed + 1, k) * 4;
      rgba[k] = Math.min(247, 3 + mist * 50 + rim * 110 + sparkle);
      rgba[k + 1] = Math.min(234, 5 + mist * 43 + rim * 76 + sparkle);
      rgba[k + 2] = Math.min(246, 11 + mist * 107 + rim * 82 + sparkle);
      rgba[k + 3] = 255;
    }
  // Splats include the occasional bright outlier. One mesh and one pixel
  // field cover the vista, not one object or draw call per luminous point.
  for (let i = 0; i < n * 3; i++) {
    const x = Math.floor(speck(seed, i * 3) * n),
      y = Math.floor(speck(seed, i * 3 + 1) * h),
      v = speck(seed, i * 3 + 2);
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const u = x + j,
          t = y + k;
        if (u < 0 || u >= n || t < 0 || t >= h) continue;
        const lum = (68 + v * v * 186) / (1 + (j * j + k * k) * (6 + 31 * (1 - v)));
        for (let a = 0; a < 3; a++) {
          const q = 4 * (u + n * t) + a;
          rgba[q] = Math.min(255, (rgba[q] ?? 0) + lum * (0.87 + a * 0.064));
        }
      }
  }
  return {
    part: "optical.sky",
    material: "main.preview",
    color: [1, 1, 1],
    unlit: true,
    background: true,
    positions: new Float32Array([
      -1.63, -0.815, -1, 1.63, -0.815, -1, 1.63, 0.815, -1, -1.63, 0.815, -1,
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    surfaceMap: { width: n, height: h, rgba, uv: new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]) },
  };
}
type Variant = readonly [string, string, MainEdits];
const examples: Record<MainKind, readonly Variant[]> = {
  room: [
    [
      "Open flight deck",
      "Six marked landing pads, open crew transfers and a blue atmosphere curtain.",
      {},
    ],
    [
      "Sealed maintenance shift",
      "Four square exits, shutter engaged, exposed crossbeams and low work lighting.",
      {
        flightClosed: true,
        doorCount: 2,
        profile: "square",
        width: 73,
        depth: 95,
        bays: 9,
        gain: 0.74,
        paint: 0x797c83,
        beamPairs: 3,
      },
    ],
    [
      "Inspection gallery",
      "Peel away one wall and the ceiling; adjust the same joints and markings.",
      { cutaway: true, spaceView: false },
    ],
    [
      "Narrow tender bay",
      "Warm, asymmetric side access and blank mechanical covers, one set of rail seats.",
      {
        port: false,
        width: 51,
        depth: 56,
        height: 18.4,
        bays: 5,
        beamPairs: 1,
        profile: "round",
        doorShift: 0.09,
        aperture: 0.76,
        head: 0.55,
        paint: 0x9d9280,
        soffit: 0x46443b,
        signal: 0xadd2f4,
        roofPanels: 9,
        covers: 0,
      },
    ],
  ],
  gate: [
    ["Blue flight mouth", "Broad open chamfer and translucent atmospheric screen.", {}],
    [
      "Closed pressure wall",
      "Solid eight-section shutter with narrower aperture.",
      { flightClosed: true, width: 49, head: 0.54, aperture: 0.8, leaves: 8, bevel: 0.2 },
    ],
    [
      "Clear flight gate",
      "Only the illuminated guide rim remains.",
      { atmosphere: false, spaceView: false, bevel: 0.056, line: 0xf9bb8a },
    ],
  ],
  wall: [
    ["Crew connection", "One actual chamfered crew doorway with upper service plate.", {}],
    [
      "Closed service hatch",
      "A sealed secondary leaf with sloping shoes, amber lamps and louvres.",
      { bayAt: 0.29, covers: 2 },
    ],
    [
      "Tall vault",
      "A high vaulted transfer with a contrasting pair of merlons.",
      {
        doorHeight: 5.65,
        doorWidth: 4.9,
        profile: "vault",
        paint: 0x80776e,
        frame: 0x514738,
        depth: 90,
        bays: 5,
        covers: 4,
      },
    ],
  ],
  truss: [
    ["Carrier ceiling", "Twin crane rails and four bright transverse carrier plates.", {}],
    [
      "Deep rail hall",
      "Three crossbeam pairs, separated tracks, narrow rail profile.",
      {
        depth: 96,
        width: 79,
        beamPairs: 3,
        track: 0.32,
        spots: 5,
        roofPanels: 17,
        soffit: 0x5c554a,
        girder: 2.1,
      },
    ],
  ],
};
// Same-order contact sheets are presentation only. In particular, no
// thumbnail is sampled when constructing a wall, an aperture or its sky.
const previews = {
  room: new URL("./presets.jpg", import.meta.url).href,
  wall: new URL("./wall-bay/presets.jpg", import.meta.url).href,
  gate: new URL("./flight-gate/presets.jpg", import.meta.url).href,
  truss: new URL("./roof-truss/presets.jpg", import.meta.url).href,
};
function card(kind: MainKind, suffix: string, name: string, description: string): GalleryBuilder {
  const fields = mainHangarFields(kind),
    presets = examples[kind].map<GalleryPreset>((args) => recipe(kind, ...args));
  return {
    id: "invisible-hand-main-hangar" + suffix,
    name: "Invisible Hand · " + name,
    description,
    category: "Levels",
    tags: ["Star Wars", "Invisible Hand", "Hangar", "Assembly", "Architecture"],
    heavy: kind === "room",
    presetSheet: {
      url: previews[kind],
      columns: kind === "room" ? 2 : presets.length,
      aspect: 16 / 9,
    },
    fields,
    presets,
    async build(values) {
      const c = checkedGalleryValues({ fields }, values) as MainEdits,
        lod = c.lod as HangarLod;
      const r =
        kind === "room" ? await buildMainHangar(lod, c) : await buildMainHangarPart(kind, lod, c);
      // The flight-direction backdrop exactly covers the view from *inside*
      // the main hall. A freestanding gate has no such occluder; its
      // stock must be reviewable from either side without a finite sky card.
      const stage =
        "plan" in r
          ? interiorStage({
              width: r.plan.c.width,
              height: r.plan.c.height,
              depth: r.plan.c.depth,
              cutaway: r.plan.c.cutaway,
              heading: Math.PI,
              tint: r.plan.c.lamp,
              glow: r.plan.c.gain,
            })
          : kind === "gate" && c.spaceView && !c.flightClosed
            ? { profile: "interior" as const, sky: "stars" as const }
            : kind === "truss"
              ? { profile: "deck" as const, floor: "none" as const, elevation: -0.5 }
              : { profile: "deck" as const };
      if (kind === "room" && c.spaceView && !c.flightClosed)
        return {
          stage,
          presentation: "space",
          meshes: [...r.meshes, mainHangarBackdrop(lod, c.seed)],
          facts: r.facts,
        };
      return { meshes: r.meshes, facts: r.facts, stage };
    },
  };
}
export const mainHangarCards = [
  card(
    "room",
    "",
    "Main Hangar Shell",
    "Empty fitted hangar. Configure the crew routes, apron, rails and flight shield independently.",
  ),
  card(
    "wall",
    "-wall",
    "Hangar bulkhead bay",
    "Mountable service panel with a genuine Levels crew transfer.",
  ),
  card("gate", "-gate", "Hangar flight gate", "Open, screened or sealed air-side bulkhead."),
  card(
    "truss",
    "-truss",
    "Hangar deckhead",
    "Modular transverse carrier beams and longitudinal rails.",
  ),
] satisfies readonly GalleryBuilder[];
