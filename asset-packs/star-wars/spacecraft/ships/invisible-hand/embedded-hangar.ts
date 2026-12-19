import type { GalleryMesh, GalleryStage } from "@scenurgy/asset-sdk";
import { buildMainHangar } from "../../../levels/invisible-hand/main-hangar/assembly";
import { metres } from "../cruiser/mesh";
import { handDeck, type HandHangarDimensions } from "./hangar-frame";

/** Fit the Levels flight deck between the existing two side shutters. The
 * carrier's original sill, shutters and structural deck remain intact; the
 * walkable deck is above them and the room lining is below the outer roof.
 * @param lod - Distance tier. Far retains the shell, field and deck only.
 * @param p - Exterior dimensions of this occurrence.
 * @param dressed - Reuse the Episode III Levels parking and fixture layout.
 * @returns One fitted room; never stack dressed and empty shells. */
export async function buildEmbeddedHandHangar(
  lod: 0 | 1 | 2,
  p: HandHangarDimensions,
  dressed = false,
) {
  const d = handDeck;
  const hangar = {
    width: d.sourceWidth,
    depth: d.sourceDepth,
    height: d.sourceHeight,
    head: d.head,
    aperture: d.aperture,
    bevel: d.bevel,
    throughFlight: true,
    flightClosed: false,
    atmosphere: true,
    spaceView: false,
    cutaway: false,
    opacity: 0.175,
    ...(lod === 2 ? { bays: 5, beamPairs: 1, roofPanels: 5, covers: 0, spots: 1 } : {}),
  };
  const room =
    dressed && lod !== 2
      ? await (
          await import("../../../levels/invisible-hand/main-hangar-scene")
        ).buildMainHangarScene(lod, {
          hangar,
          openCanopies: true,
          equipment: true,
          droids: true,
          approach: false,
        })
      : await buildMainHangar(lod, hangar);
  const k = p.length / 1000;
  const a = (k * 2 * d.halfWidth) / d.sourceWidth;
  const b = (k * (d.top - d.floor)) / d.sourceHeight;
  const c = (k * (p.beam / 100) * 2 * d.halfDepth) / d.sourceDepth;
  // Preserve winding under the quarter turn; transform normals with the
  // inverse transpose so that the reused room lights correctly in space.
  const transform = (v: Float32Array, normal: boolean) => {
    const out = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      const u = v[i],
        y = v[i + 1],
        w = v[i + 2];
      if (u === undefined || y === undefined || w === undefined)
        throw RangeError("Malformed Levels vector stream");
      if (normal) {
        const x1 = -w / c,
          y1 = y / b,
          z1 = u / a;
        const n = Math.hypot(x1, y1, z1) || 1;
        out[i] = x1 / n;
        out[i + 1] = y1 / n;
        out[i + 2] = z1 / n;
      } else {
        out[i] = -w * c;
        out[i + 1] = y * b + k * d.floor;
        out[i + 2] = u * a + k * d.z;
      }
    }
    return out;
  };
  return room.complete.map<GalleryMesh>((draw) => ({
    ...draw,
    part: /^(parked|fixture|droid)\./u.test(draw.part) ? "hangar." + draw.part : "hangar",
    // The carrier hull and shutters still take cuts. Do not expose a second
    // destructible hull from the independent Levels lining behind them.
    fractureStatic: true,
    // These are optical layers, not a glass wall or damage target.
    ...((draw.material === "star-wars:main.finish.field" ||
      draw.material === "star-wars:main.finish.haze") && { nonSolid: true }),
    positions: transform(draw.positions, false),
    ...(draw.normals ? { normals: transform(draw.normals, true) } : {}),
    ...(draw.surfaces
      ? {
          surfaces: draw.surfaces.map((s) => ({
            ...s,
            part: "hangar." + s.part,
            sourcePart: /^(parked|fixture|droid)\./u.test(draw.part)
              ? "hangar." + draw.part
              : "hangar",
          })),
        }
      : {}),
  }));
}

/** @param p - Current exterior dimensions.
 * @returns A wide view back across the original parking ranks and service deck. */
export function handHangarStage(p: HandHangarDimensions): GalleryStage {
  const eye = metres(p, [65, 1, -175]);
  const aim = metres(p, [-57, -3, -172]);
  return {
    profile: "interior",
    sky: "stars",
    floor: "none",
    camera: [...eye, ...aim, 1.08],
    lights: [{ at: eye, color: 0xd3e5ff, range: 60, intensity: 1.15 }],
  };
}
