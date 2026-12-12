import type { GalleryMesh, GalleryModel, LocalPose } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { gear, legs, royalBoardingPoint } from "./gear";
import { hull } from "./hull";
import { nacelles } from "./nacelles";
import type { Finish } from "./identity";
import { paint } from "./identity";
import { decodeRoyalParameters } from "./parameters";
import type { RoyalControls } from "./parameters";
import { fabricate, slot } from "./skin";
import type { Add } from "./skin";

/** @param p - Checked assignment. @param add - Construction or fabrication sink.
 * @returns Nothing. This is the only manifest of visible subassemblies. */
export function assemble(p: RoyalControls, add: Add) {
  hull(p, add);
  nacelles(p, add);
  gear(p, add);
}

/** Placement dimensions belong to the asset, so a level need not reproduce
 * a single hull equation. Width is local X; depth is local Z of the socket. */
export interface RoyalAnchor extends LocalPose {
  /** Local, not scene-global, semantic identifier. */
  readonly id: string;
  /** Footprint across X of the oriented socket, metres. */
  readonly width: number;
  /** Footprint along Z of the oriented socket, metres. */
  readonly depth: number;
}
/** @param overrides - Same sparse assignment as the composite geometry call.
 * @returns Actual gear and sill frames in ship metres. The sill points out
 * toward +X, pads have +Y normals and their long axis lies along ship Z. */
export function royalAnchors(overrides: Partial<RoyalControls> = {}): {
  readonly boarding?: RoyalAnchor;
  readonly pads: readonly RoyalAnchor[];
} {
  const p = decodeRoyalParameters(overrides),
    s = p.length / 76;
  const lip = royalBoardingPoint(p);
  const pads: RoyalAnchor[] = p.landingGear
    ? legs(p).map(({ name, foot }) => ({
        id: name + ".skid",
        position: [foot[0] * s, 0, foot[2] * s],
        rotation: [0, 0, 0, 1],
        width: 2 * 0.87 * 0.46 * s,
        depth: 2 * 0.87 * s,
      }))
    : [];
  if (!p.boarding) return { pads };
  return {
    pads,
    boarding: {
      id: "sill",
      position: lip,
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      width: 1.65 * s,
      depth: lip[0] - (lip[0] - 0.25 * s) * 0.66 * 0.45,
    },
  };
}
/** @param controls - PBR controls. @returns Bounded palette by semantic role.
 * The workbench has no cube map. A moderate dielectric contribution keeps
 * silver readable when the reflected studio light falls outside the frame. */
export function palette(controls: RoyalControls): Record<Finish, GalleryFinish> {
  const gloss = controls.polish / 100,
    age = controls.wear / 100;
  const silver = {
    metallic: 0.34 + gloss * 0.22,
    roughness: 0.53 - 0.36 * gloss,
    clearFinish: gloss,
    weathering: age,
  };
  return {
    silver: { ...silver, rgb: controls.hullColor },
    trim: { ...silver, rgb: controls.trimColor, roughness: 0.59 - 0.3 * gloss },
    titanium: { rgb: 0x414854, roughness: 0.43, metallic: 0.44, weathering: age },
    seal: { rgb: 0x13171c, roughness: 0.5, metallic: 0.12 },
    glazing: { rgb: controls.windowColor, roughness: 0.19, metallic: 0.23, clearFinish: 0.53 },
    joint: { rgb: 0x84909f, roughness: 0.4, metallic: 0.39 },
    light: { rgb: controls.lightColor, roughness: 0.22, emission: 1.8 },
  };
}
/** @param p - Admitted recipe. @returns Inspection palette keyed by namespaced appearance. */
export function royalFinishes(p: RoyalControls) {
  return Object.fromEntries(Object.entries(palette(p)).map(([k, v]) => [paint(k as Finish), v]));
}
/** @param lod - Requested geometry, 0 near to 2 far. @param overrides - Independent local controls.
 * @returns Owned mesh buffers for composition into a larger hangar. Identical
 * tessellation and occurrence bindings to the worker, without async catalog work.
 * A parent must namespace occurrence IDs before combining multiple instances. */
export function buildNabooRoyalStarship(
  lod: 0 | 1 | 2 = 0,
  overrides: Partial<RoyalControls> = {},
): GalleryModel {
  if (![0, 1, 2].includes(lod)) throw new RangeError("Unknown Nubian LOD");
  const p = decodeRoyalParameters(overrides),
    stock = palette(p);
  const owners = new Map<string, string>();
  const geometry = fabricate(p, lod, (q, add) => {
    assemble(q, (f) => {
      owners.set(slot(f.name), f.name);
      add(f);
    });
  });
  const meshes = geometry.map(
    ({ id, positions, normals, indices, surfaces, colors }): GalleryMesh => {
      const coat = id as Finish;
      const { rgb, ...finish } = stock[coat];
      return {
        part: "shell",
        material: paint(coat),
        color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
        metallic: 0,
        ...finish,
        positions,
        normals,
        indices,
        ...(colors ? { colors } : {}),
        surfaces: surfaces.map((range) => {
          const part = owners.get(range.slot);
          if (!part) throw new Error("Missing Nubian surface owner");
          return { ...range, part };
        }),
      };
    },
  );
  return { meshes, facts: { Design: "J-type 327 Nubian", Length: p.length, LOD: lod } };
}
