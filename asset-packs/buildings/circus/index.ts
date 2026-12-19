import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { arena } from "./interior";
import { Draft,type V } from "../houses/draft";
import { industrialModel } from "../industrial/compound";
import { decodeIndustrial } from "../industrial/parameters";
import { circusEnvelope, radialPanels, ringPoint, roofAt, type CircusLayout, type VenueLevel } from "./layout";

/** Gallery controls for a permanent circus. Palette choices do not alter the
 * entrance set-back, projection or centre of the completed building. */
export interface Circus extends CircusLayout {
  /** Open the ring, banks and backstage at every distance. */ readonly interior?:boolean;
  /** Independent finish for exterior cladding. */ readonly wallColour: number;
  /** Independent finish for the roof panels. */ readonly roofColour: number;
  /** Marker colour for the public façade and pavilion. */ readonly accentColour: number;
  /** Urban material wear, 0 new to 1 heavily weathered. */ readonly weathering: number;
  /** Random nonce for paint accents and minor non-structural detail. */ readonly seed: number;
}

/** @param v - Crown or roof station. @returns The soffit below the zinc
 * skin. Opposite winding alone would flicker on double-sided materials. */
function soffit([x,y,z]:V):V {return [x,y-0.085,z];}

const tau = 2 * Math.PI;
const floor = 0.24;
const doorwayHeight = 2.7;
const shell = 0.32;

/** @param p - Bounded permanent circus dimensions.
 * @param lod - Near 0, Mid 1, Far 2. @param damage - Enable stock-specific
 * fracture on the same survey. @param quality - Independent tessellation tier.
 * @returns Native shell, crown, entrance and service geometry. The covered
 * ring and its service rooms share the surveyed entrance chord. Doorways
 * are fixed open only in the occupied configuration. */
export function buildCircus(
  p: Circus,
  lod: VenueLevel,
  damage = false,
  quality: GalleryGeometryQuality = "standard",
) {
  const d = new Draft(lod, p.seed), high = quality === "high" || quality === "ultra";
  const n = p.interior?36:radialPanels(lod, high);
  if (p.width < 17 || p.depth < 15 || p.eaves < 4 || p.rise < 0.4 ||
      p.dome < 0 || p.dome > 1 || p.lantern < 0.08 || p.lantern > 0.42 ||
      p.doors < 2 || p.doors > Math.min(8, p.width * 0.36))
    throw new RangeError("Invalid circus envelope");

  // Use a dedicated entry gap, not a hole sized by the visual tessellation.
  // Chords either side are subdivided by angle with explicit portal endpoints.
  const gap = Math.asin(p.doors / p.width);
  d.group("drum", "CircusDrum", [0, 0, 0]);
  d.group("entry", "PublicEntry", [0, floor, p.depth / 2]);
  d.group("roof-frame", "RoofFrame", [0, p.eaves, 0]);
  d.group("concourse", "PublicConcourse", [0, 0, 0]);
  let previous = gap;
  for (let k = 1; k <= n; k++) {
    const next = gap + (tau - 2 * gap) * k / n;
    const sid = String(k);
    const from = (y: number, r = 1) => ringPoint(p, previous, r, y);
    const to = (y: number, r = 1) => ringPoint(p, next, r, y);
    // Continuous bands carry the drum; the upper public lobby has actual
    // glazed bays between them rather than pictorial holes behind opaque walls.
    const plinth = from(floor / 2, 0.998), plinthEnd = to(floor / 2, 0.998);
    d.beam("drum.plinth." + sid, "Foundation", "stone", plinth, plinthEnd,
      floor, 0.48, { parent: "drum", solid: true });
    const lobby = Math.cos((previous + next) / 2) > -0.27;
    const low = p.eaves * 0.44, highWindow = p.eaves * 0.77;
    if (lobby && (p.interior||lod < 2)) {
      const parent = { parent: "drum", solid: true };
      d.beam("drum.base." + sid, "StructuralWall", "wall", from(low / 2), to(low / 2),
        low, shell, parent);
      const upper = (p.eaves - highWindow) / 2 + highWindow;
      d.beam("drum.header." + sid, "Lintel", "wall", from(upper), to(upper),
        p.eaves - highWindow, shell, parent);
      const y = (low + highWindow) / 2, h = highWindow - low;
      d.beam("drum.glass." + sid, "Glazing", "glass", from(y, 0.99), to(y, 0.99),
        h, 0.09, { parent: "drum" });
      d.box("drum.column." + sid, "FacadeColumn", "stone", from(y, 1.004),
        [0.23, h, 0.34], parent);
      d.beam("drum.sill." + sid, "WindowSill", "trim", from(low, 1.006), to(low, 1.006),
        0.12, 0.22, { parent: "drum" });
    } else {
      d.beam("drum.wall." + sid, "StructuralWall", "wall", from(p.eaves / 2), to(p.eaves / 2),
        p.eaves, shell, { parent: "drum", solid: true });
    }
    const crown = p.eaves - 0.16;
    d.beam("drum.cornice." + sid, "Cornice", "trim", from(crown, 1.004), to(crown, 1.004),
      0.27, 0.22, { parent: "drum" });
    if (!p.interior && lod < 2) d.face("concourse.floor." + sid, "LobbyFloor", "floor", [0, 1, 0],
      [[0, floor, 0], from(floor, 0.985), to(floor, 0.985)], { parent: "concourse" });
    previous = next;
  }
  const revealZ = Math.cos(gap) * p.depth / 2;
  d.box("entry.threshold", "Threshold", "floor", [0, floor / 2, revealZ + 1.23],
    [p.doors + 0.8, floor, 3], { parent: "entry", solid: true });
  d.box("entry.lintel", "Lintel", "wall", [0, (p.eaves + doorwayHeight) / 2, revealZ],
    [p.doors, p.eaves - doorwayHeight, shell], { parent: "entry", solid: true });
  // Exterior-only builds have fixed glazing. Occupied builds retain jambs.
  // We do not advertise a live control until the same leaf has validated motion.
  for (const side of [-1, 1] as const) {
    const label = side < 0 ? "left" : "right";
    if(!p.interior)d.box("entry." + label + ".glazing", "EntryDoor", "glass",
      [side * p.doors / 4, floor + (doorwayHeight - floor) / 2, revealZ - 0.29],
      [p.doors / 2 - 0.13, doorwayHeight - floor, 0.10], { parent: "entry" });
    d.box("entry." + label + ".mullion", "DoorJamb", "metal",
      [side * p.doors / 2, floor + (doorwayHeight - floor) / 2, revealZ - 0.29],
      [0.14, doorwayHeight - floor, 0.22], { parent: "entry", solid: true });
  }
  d.box("entry.marquee", "Marquee", "accent", [0, doorwayHeight + 0.38, revealZ + 1.15],
    [p.doors + 0.75, 0.33, 2.8], { parent: "entry", solid: true });
  for (const side of [-1, 1] as const) {
    const label = side < 0 ? "left" : "right";
    d.box("entry." + label + ".post", "CanopyColumn", "metal",
      [side * (p.doors / 2 + 0.17), (doorwayHeight + floor) / 2, revealZ + 2.4],
      [0.22, doorwayHeight - floor, 0.22], { parent: "entry", solid: true });
  }

  const bands = lod === 2 ? 2 : lod === 1 ? 3 : 6;
  for (let k = 0; k < n; k++) {
    const start = tau * k / n, end = tau * (k + 1) / n;
    const sid = String(k);
    const id = "roof.panel." + sid;
    for (let j = 0; j < bands; j++) {
      const a = p.lantern + (1 - p.lantern) * j / bands;
      const b = p.lantern + (1 - p.lantern) * (j + 1) / bands;
      const v0 = ringPoint(p, start, a, roofAt(p, a)), v1 = ringPoint(p, end, a, roofAt(p, a));
      const v2 = ringPoint(p, end, b, roofAt(p, b)), v3 = ringPoint(p, start, b, roofAt(p, b));
      // An elliptical conic quad is generally not planar; splitting here
      // keeps true surface normals and a common shared edge for every band.
      d.face(id, "RoofSkin", "roof", [0, 1, 0], [v0, v1, v2], { parent: "roof-frame" });
      d.face(id, "RoofSkin", "roof", [0, 1, 0], [v0, v2, v3], { parent: "roof-frame" });
      if (p.interior) {
        // The metal roof is outward-wound. Give the room a distinct
        // underside so back-face culling cannot reveal sky from the ring.
        d.face(id+".inside","RoofSkin",k%4<2?"beam":"plaster",[0,-1,0],[v0,v1,v2].map(soffit),{parent:"roof-frame"});
        d.face(id+".inside","RoofSkin",k%4<2?"beam":"plaster",[0,-1,0],[v0,v2,v3].map(soffit),{parent:"roof-frame"});
      }
      if (lod < 2 && k % 3 === 0) {
        const beam = "roof.rib." + sid + "." + String(j);
        d.beam(beam, "RoofRib", "metal", [v0[0], v0[1] - 0.14, v0[2]],
          [v3[0], v3[1] - 0.14, v3[2]], 0.22, 0.15, { parent: "roof-frame", solid: true });
      }
    }
  }
  const rimHeight = roofAt(p, p.lantern);
  for (let i = 0; i < n; i++) {
    const a = ringPoint(p, tau * i / n, p.lantern, rimHeight + 0.14);
    const b = ringPoint(p, tau * (i + 1) / n, p.lantern, rimHeight + 0.14);
    const id = "roof.crown." + String(i);
    d.beam(id, "CrownBand", "metal", a, b, 0.28, 0.17, { parent: "roof-frame", solid: true });
    if(p.interior)d.face(id+".inside","CrownCap","plaster",[0,-1,0],
      [[0,rimHeight+0.415,0],soffit(a),soffit(b)],{parent:"roof-frame"});
    d.face(id + ".cap", "CrownCap", "roof", [0, 1, 0],
      [[0, rimHeight + 0.5, 0], a, b], { parent: "roof-frame" });
  }
  const cameraLocations=p.interior?arena(d,p,floor,gap,n):undefined;
  const finish = decodeIndustrial({ customColours: true, wallColour: p.wallColour,
    roofColour: p.roofColour, accentColour: p.accentColour, abandonment: p.weathering,
    cladding: "concrete", roofStock: "metal", glassOpacity: p.interior?0.34:0.66,
    glassColour: 0x617b88 });
  const fit = circusEnvelope(p);
  const model= industrialModel(d, finish, damage, quality,
    { Provider: "buildings:circus", Width: fit.width, Depth: fit.depth, "Roof panels": n },p.interior?{
      worn:{substance:"stone",appearance:{rgb:0xc38d56,stock:"concrete",roughness:0.93,stockStrength:0.68}},
      plaster:{substance:"plaster",appearance:{rgb:0xe9d5b6,stock:"plaster",roughness:0.81}},
      floor:{substance:"concrete",appearance:{rgb:0xb8a797,stock:"ashlar",roughness:0.54}},
    }:{},p.interior);
  return cameraLocations?{...model,cameraLocations}:model;
}
