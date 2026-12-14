import { parseSymbol } from "@scenurgy/contracts";
import { buildGalleryProvider, type GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import {
  carMechanisms,
  carRunningGear,
  palette,
  finishID,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { linkVaz2105, localSymbol, vazSymbols } from "./index";
import { platform } from "./assembly";
import type { VazParameters } from "./parameters";

/** @param p - Sealed colour and condition choices.
 * @returns Shared PBR stock with intrinsic pigment change only (no baked shading). */
export function vazPalette(p: VazParameters): Record<string, GalleryFinish> {
  const base = palette(platform(p, 0).p);
  const paint = (role: Parameters<typeof finishID>[0], data: Partial<GalleryFinish>) => {
    const key = finishID(role),
      slot = base[key];
    if (!slot) throw Error("Missing coachbuilder paint");
    base[key] = { ...slot, ...data };
  };
  for (const role of ["body", "accent", "roof"] as const)
    paint(role, { weathering: p.weathering, weatheringScale: 0.73 });
  paint("seat", {
    rgb: p.upholstery,
    ...(p.cloth ? { detail: { kind: "weave" as const, strength: 0.75 } } : {}),
  });
  paint("mirror", { rgb: 0xa7b2bd });
  if (p.rimStyle === "steel" && p.rimFinish === "alloy")
    paint("rim", { rgb: 0xd7d7c9, metallic: 0.19, roughness: 0.46 });
  if (!p.powered) paint("head", { rgb: 0xd2d7d4, roughness: 0.22, metallic: 0.32 });
  const thread = (bits: number) => Math.min(255, ((p.upholstery >> bits) & 255) + 24) << bits;
  const seat = base[finishID("seat")];
  if (!seat) throw Error("Missing seat finish");
  base["cargoFelt"] = {
    ...seat,
    rgb: 0x3c3938,
    metallic: 0,
    roughness: 0.94,
    detail: { kind: "weave", strength: 0.88 },
  };
  base["seatThread"] = { ...seat, rgb: thread(16) | thread(8) | thread(0) };
  base["walnut"] = {
    rgb: 0x87502f,
    roughness: 0.43,
    metallic: 0,
    clearFinish: 0.33,
    stock: "polymer",
  };
  base["batteryCase"] = { rgb: p.batteryColour, roughness: 0.52, metallic: 0.05, stock: "polymer" };
  return Object.fromEntries(
    Object.entries(base).map(([role, value]) => [localSymbol(role), value]),
  );
}

/** @param p - Complete parameters. @param seed - Registration.
 * @param level - Distance schedule. @param quality - Independent curve budget.
 * @returns A verified SDK projection and data-only live drive parameters. */
export async function previewVaz(
  p: VazParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const frame = platform(p, seed);
  const model = await buildGalleryProvider(
    { namespace: "russia", version: "1.0.0", ...{ symbols: vazSymbols } },
    linkVaz2105,
    p,
    level,
    seed,
    vazPalette(p),
    undefined,
    "assembly",
    undefined,
    quality,
  );
  // The optical and fracture plugins address shared automobile symbols; the
  // regional provider exports its own sealed inventory, never a new lamp bank.
  const common = (v: string) =>
    parseSymbol(v.replace(/^russia:vehicle\./u, "automobiles:"), "/vaz2105/appearance");
  const meshes = model.meshes.map((m) => ({
    ...m,
    material:
      m.material === localSymbol("batteryCase")
        ? finishID("plastic")
        : m.material === localSymbol("cargoFelt") || m.material === localSymbol("seatThread")
          ? finishID("seat")
          : m.material === localSymbol("walnut")
            ? finishID("dash")
            : common(m.material),
    ...(m.partType && { partType: common(m.partType) }),
    ...(m.surfaces && {
      surfaces: m.surfaces.map((s) => ({
        ...s,
        ...(s.partType && { partType: common(s.partType) }),
      })),
    }),
  }));
  const live = carRunningGear(
    { ...model, meshes, mechanisms: carMechanisms(frame, meshes) },
    frame,
  );
  const { massKg, acceleration, braking, maxSpeed, reverseSpeed, grip } = p;
  return {
    ...live,
    chassis: {
      ...live.chassis,
      halfLength: 2.0725,
      handling: { massKg, acceleration, braking, maxSpeed, reverseSpeed, grip },
    },
  };
}
