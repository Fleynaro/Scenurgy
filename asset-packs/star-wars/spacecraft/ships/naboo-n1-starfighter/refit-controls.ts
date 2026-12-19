import { ContractFault, type SymbolDefinition } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { starKey } from "../cruiser/identity";
import { coatKey, typeKey, type Structure, type Finish } from "./identity";
import {
  decodeNabooN1Parameters,
  fields,
  finishes,
  defaults,
  type NabooN1Controls,
} from "./parameters";

export const n1RefitDesign = starKey("naboo-n1-v2");
const cockpit = "Cockpit";
const number = (
  label: string,
  value: number,
  min = 0,
  max = 100,
  unit = "%",
  group = cockpit,
  step = 1,
) => ({ label, value, min, max, unit, step, group, kind: "range" as const });
const tint = (label: string, value: number) => ({
  ...number(label, value, 0, 0xffffff, "", "Finishes"),
  display: "color" as const,
});
const option = (label: string, group: string) => ({
  label,
  value: true,
  kind: "toggle" as const,
  group,
});
const extras = {
  opening: number("Forward-hinged canopy", 0, 0, 84, "°", cockpit, 0.5),
  opacity: number("Glazing opacity", 24, 4, 90),
  interior: option("Fit pilot station", cockpit),
  detailedCockpit: { ...option("Live royal instruments", cockpit), value: false },
  seatSlide: number("Seat travel", 0, -5, 8, "cm"),
  recline: number("Seat recline", 9, 4, 13, "°"),
  readout: number("Display diameter", 100, 82, 105),
  instruments: number("Display emission", 74),
  collar: option("Fit removable collar", "Astromech berth"),
  rise: number("Socket shoulder height", 12, 6, 18, "cm", "Astromech berth"),
  exhaust: number("Drive emission", 76, 0, 100, "%", "Nacelles"),
  seatColor: tint("Cushion leather", 0x65402e),
  displayColor: tint("Display phosphor", 0x0694df),
  driveColor: tint("Exhaust annulus", 0x309eff),
};
type Extras = { readonly [K in keyof typeof extras]: (typeof extras)[K]["value"] };
type Airframe = Omit<NabooN1Controls, "dome" | "domeSize" | "domeColor">;
export type Refit = Airframe & Extras;
export type RefitParams = Refit & { readonly design: typeof n1RefitDesign };
const keys = Object.keys(extras) as (keyof Extras)[];
const retained = fields.filter((f) => !["dome", "domeSize", "domeColor"].includes(f.key));
export const refitFields: readonly GalleryField[] = [
  ...retained,
  ...keys.map((key) => {
    const { value, ...field } = extras[key];
    void value;
    return { key, ...field };
  }),
];
/** @param p - Current airframe. @returns Input to the common lofts, with the
 * historical hemisphere disabled. The new recipe cannot contain a second
 * dummy droid conflicting with the independent deck-mounted resident. */
export const exterior = (p: Airframe): NabooN1Controls => ({ ...defaults, ...p, dome: false });
function fail(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/nabooN1/refit/" + key,
    "Invalid N-1 cockpit edition assignment",
  );
}
/** @param source - Airframe only, never a droid recipe. @returns A complete
 * v2 design; reject stale v1 dome controls rather than silently ignore them. */
export function decodeN1Refit(source: unknown): RefitParams {
  if (!source || typeof source !== "object" || Array.isArray(source)) fail("");
  const raw = source as Record<string, unknown>,
    base: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(raw)) {
    if (key === "design") {
      if (v !== n1RefitDesign) fail(key);
    } else if (!Object.hasOwn(extras, key)) {
      if (!retained.some((f) => f.key === key)) fail(key);
      base[key] = v;
    }
  }
  const old = decodeNabooN1Parameters(base);
  const shell = Object.fromEntries(
    retained.map((f) => [f.key, old[f.key as keyof Airframe]]),
  ) as Airframe;
  const options: Record<string, number | boolean> = {};
  for (const key of keys) {
    const spec = extras[key],
      v = Object.hasOwn(raw, key) ? raw[key] : spec.value;
    if (spec.kind === "toggle") {
      if (typeof v !== "boolean") fail(key);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < spec.min ||
      v > spec.max ||
      ("display" in spec && !Number.isInteger(v))
    )
      fail(key);
    options[key] = v;
  }
  return { ...shell, ...(options as Extras), design: n1RefitDesign };
}
const labels = {
  noseInset: "Nose inlay",
  socket: "R-series service well",
  plate: "Removable annular shroud",
  bath: "Pilot tub",
  seat: "Cushion",
  back: "Seat back",
  head: "Head restraint",
  console: "Instrument binnacle",
  bezel: "Machined bezel",
  screen: "Round display",
  scale: "Instrument graduations",
  stick: "Hand grip",
  switch: "Control button",
  light: "Indicator",
  drive: "Drive outlet",
  seal: "Cabin seal",
  vent: "Cooling slots",
  pedal: "Foot pedal",
};
export type Role = keyof typeof labels | Structure;
const pigments = {
  seat: "Seat leather",
  display: "Display",
  cobalt: "Deep cobalt optical glass",
  drive: "Drive annulus",
  red: "Control cap",
  steel: "Brushed interior",
  ticks: "Instrument lettering",
  visor: "Transparent canopy",
};
export type Coat = keyof typeof pigments | Finish;
export const roleKey = (role: Role) =>
  Object.hasOwn(labels, role) ? starKey("n1-v2." + role) : typeKey(role as Structure);
export const surfaceKey = (coat: Coat) =>
  Object.hasOwn(pigments, coat) ? starKey("n1-v2-coat." + coat) : coatKey(coat as Finish);
const settings = [starKey("galaxy")];
export const n1RefitSymbols: readonly SymbolDefinition[] = [
  {
    id: n1RefitDesign,
    kind: "design",
    label: "Naboo N-1 cockpit edition",
    design: { type: starKey("Starfighter"), edition: "v2" },
    settings,
  },
  { id: starKey("n1.pilot"), kind: "value", label: "N-1 seated pilot", settings },
  { id: starKey("n1.eye"), kind: "value", label: "N-1 pilot viewpoint", settings },
  ...(Object.keys(labels) as (keyof typeof labels)[]).map(
    (role): SymbolDefinition => ({
      id: roleKey(role),
      kind: "type",
      label: "N-1 " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(pigments) as (keyof typeof pigments)[]).map(
    (coat): SymbolDefinition => ({
      id: surfaceKey(coat),
      kind: "value",
      label: "N-1 " + pigments[coat],
      settings,
    }),
  ),
];
/** @param p - Material controls. @returns Intrinsic colours; highlights are
 * reflections. Only the active dials and the two annular drive outlets emit. */
export function refitFinishes(p: Refit) {
  const palette: Record<Coat, GalleryFinish> = {
    ...finishes(exterior(p)),
    visor: {
      rgb: p.glassColor,
      roughness: 0.085,
      metallic: 0.12,
      clearFinish: 0.94,
      opacity: p.opacity / 100,
    },
    seat: { rgb: p.seatColor, roughness: 0.81, weathering: p.wear / 180, weatheringScale: 36 },
    display: {
      rgb: p.instruments ? p.displayColor : 0x111826,
      roughness: 0.16,
      emission: p.instruments * 0.015,
    },
    drive: {
      rgb: p.exhaust ? p.driveColor : 0x202934,
      roughness: 0.21,
      emission: p.exhaust * 0.033,
    },
    red: { rgb: 0xba2213, roughness: 0.32, clearFinish: 0.45 },
    steel: {
      rgb: 0x53606a,
      roughness: 0.38,
      metallic: 0.74,
      weathering: p.wear / 150,
      weatheringScale: 24,
    },
    cobalt: {
      rgb: p.instruments ? 0x123659 : 0x0d1523,
      metallic: 0.06,
      roughness: 0.19,
      clearFinish: 0.65,
      emission: p.instruments * 0.0014,
    },
    ticks: { rgb: 0xe1eef4, roughness: 0.48 },
  };
  return Object.fromEntries(
    Object.entries(palette).map(([key, v]) => [surfaceKey(key as Coat), v]),
  );
}
