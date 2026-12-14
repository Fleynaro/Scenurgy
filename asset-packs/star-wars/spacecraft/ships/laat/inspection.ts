import type {
  AssetConstruction,
  BuildRequest,
  BuiltAsset,
  InstalledProvider,
  PreparedAsset,
  Provider,
  ProviderInput,
  ProviderControl,
  SurfaceSlot,
  LocalPose,
} from "@scenurgy/asset-sdk";
import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { parseLocalId, type PackPin, type SymbolDefinition, type Vec3 } from "@scenurgy/contracts";
import {
  buildAssemblies,
  decodeExterior,
  prepareExterior,
  type ExteriorRecipe,
} from "../../shared/exterior";
import { starKey } from "../cruiser/identity";
import { construction, limits } from "./construction";
import { finishes, type Part } from "./materials";
import { laatDesign, laatProvider } from "./parameters";
import { decodeInspection, metric, stations, type InspectionControls } from "./stations";
import { CabinSkin, fitStation, fittings, type Fitting } from "./cabin-fittings";

import { baySides, chinId, chinFace, emitterId, leaves, panelId } from "./layout";
import { inspectionCanopy, hull } from "./fuselage";
import { cabin, doors } from "./bay";
import { nacelles } from "./nacelles";
import { blisters, wingBubble } from "./blisters";
import { wing } from "./wings";

const key = (name: string) => starKey("laatCabin." + name);
const id = (name: string) => parseLocalId(name, "");
const roles = Object.keys(fittings) as Fitting[];
const anchors = ["seatMount", "eyeFrame"] as const;
const finishesByRole = {
  glass: "Canopy glazing",
  olive: "Padded trim",
  window: "Panel phosphor",
  signal: "Panel indicator",
  drive: "Aft emitter glass",
};
const symbols: SymbolDefinition[] = [
  { id: key("chin"), kind: "type", label: "Chin trim" },
  { id: key("aftLens"), kind: "type", label: "Aft lens" },
  ...roles.map(
    (role): SymbolDefinition => ({ id: key(role), kind: "type", label: fittings[role].label }),
  ),
  ...anchors.map(
    (role): SymbolDefinition => ({ id: key(role), kind: "value", label: "LAAT/i " + role }),
  ),
  ...Object.entries(finishesByRole).map(
    ([role, label]): SymbolDefinition => ({ id: key(role), kind: "value", label }),
  ),
];
/** @returns Distinct local installation. A historical World or temple hangar
 * keeps its original pin; this drawing never changes the registered v1 codec. */
export async function inspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: starWarsManifest.version + "-laat.4",
    symbols: [...starWarsManifest.symbols, ...symbols],
  };
}

/** @param p - Admitted lens and display choices. @returns Intrinsic stocks.
 * The original, smoked wing lenses stay on the v1 material. Instrument power
 * is independent of exterior navigation lights. No painted spill on trim. */
export function inspectionFinishes(p: InspectionControls): Readonly<Record<string, GalleryFinish>> {
  const level = p.displayPower / 100;
  const glazing = { metallic: 0.01, roughness: 0.139, clearFinish: 0.42 };
  return {
    ...finishes(p.weathering),
    [key("drive")]: { rgb: 0x233337, roughness: 0.32, metallic: 0.02, emission: 0 },
    [key("glass")]: { ...glazing, rgb: 0x496677, opacity: p.canopyOpacity / 100 },
    [starKey("laat-clear")]: { ...glazing, rgb: 0x84abbc, opacity: p.podOpacity / 100 },
    [key("olive")]: {
      rgb: 0x78604e,
      roughness: 0.81,
      metallic: 0,
      weathering: 0.134,
      weatheringScale: 36,
    },
    [key("window")]: { rgb: level ? 0x5ee2f7 : 0x233337, roughness: 0.26, emission: level * 1.78 },
    [key("signal")]: { rgb: level ? 0xffae43 : 0x3c3731, roughness: 0.34, emission: level * 1.87 },
  };
}

/** @param p - Station configuration. @returns Physical surfaces and local
 * ports. Chair poses are in asset space under zero-offset canopy/pod parents.
 * Attachments use the seat's LOCAL frame; offsets are scaled exactly once. */
export function inspectionConstruction(p: InspectionControls): AssetConstruction {
  const base = construction(p),
    scale = p.length / 17.69;
  const pose = (v: Vec3): LocalPose => ({ position: metric(v, scale), rotation: [0, 0, 0, 1] });
  const parts = [...base.parts],
    slots = [...base.slots],
    attachments = [...base.attachments];
  const omitted = new Set(["canopy.front", "canopy.rear", "pods.left", "pods.right"]);
  const colliders = base.colliders.filter((row) => !omitted.has(row.id));
  const details = base.lods.map((lev) => [...lev.exactParts]);
  const palette = new Map(base.slots.map((row) => [row.id, row]));
  // Keep the exact carrier frame for the three track leaves. Their
  // colliders are already in that same frame, so no second scale or
  // origin correction is applied to the six strips of each panel.
  const panelOwners = new Map<string, ReturnType<typeof id>>();
  for (const side of baySides) {
    for (const i of leaves(p.doorOpening).keys()) {
      const part = id(panelId(side, i));
      parts.push({
        id: part,
        parent: id("doors"),
        type: starKey("SlidingHatch"),
        pose: pose([0, 0, 0]),
      });
      for (const list of details) list.push(part);
      for (const slot of base.slots)
        if (slot.part === "doors")
          slots.push({ ...slot, id: id(part + slot.id.slice(slot.part.length)), part });
      const tag = side < 0 ? "left" : "right";
      for (let strip = 0; strip < 6; strip++)
        panelOwners.set("doors." + tag + String(i) + "." + String(strip), part);
    }
    // These existing painted end rings share the hull material and mesh,
    // but not an occurrence: each projects a separate point in flight.
    const chin = id(chinId(side));
    parts.push({
      id: chin,
      parent: id("hull"),
      type: key("chin"),
      pose: pose(chinFace(side, 8.8025)),
    });
    for (const list of details) list.push(chin);
    for (const paint of ["ash", "shell"]) {
      const original = palette.get(id("hull." + paint));
      if (!original) throw new Error("Missing LAAT/i trim stock " + paint);
      slots.push({ ...original, id: id(chin + "." + paint), part: chin });
    }
    const part = id(emitterId(side));
    parts.push({
      id: part,
      parent: id("nacelles"),
      type: key("aftLens"),
      pose: pose([side * 1.69, 6.36, -7.86]),
    });
    for (const list of details) list.push(part);
    for (const finish of ["carbon", "trench"])
      slots.push({
        id: id(part + "." + finish),
        part,
        appearance: key("drive"),
        substance: starKey("lens"),
        optical: { kind: "opaque" },
      });
  }
  for (const f of stations(p)) {
    const assembly = f.pod ? "pods" : "canopy";
    const seatId = id(f.name + ".seat");
    for (const role of roles) {
      const part = id(f.name + "." + role),
        fit = fittings[role];
      const centre = role === "pane" || role === "console" || role === "readout" ? f.mount : f.seat;
      parts.push({ id: part, type: key(role), parent: id(assembly), pose: pose(centre) });
      for (const [level, names] of details.entries()) if (level <= fit.through) names.push(part);
      for (const paint of fit.coats) {
        const glass = paint === "glass" || paint === "clear";
        if (glass && f.pod !== (paint === "clear")) continue;
        const old = palette.get(id(assembly + "." + paint));
        if (!old) throw new Error("Unregistered LAAT/i finish " + paint);
        const surface: SurfaceSlot = {
          ...old,
          id: id(part + "." + paint),
          part,
          appearance: Object.hasOwn(finishesByRole, paint) ? key(paint) : old.appearance,
          substance: paint === "olive" ? starKey("hand.vinyl") : old.substance,
          optical: glass
            ? {
                kind: "transmissive",
                transmittance: 1 - (f.pod ? p.podOpacity : p.canopyOpacity) / 100,
              }
            : old.optical,
        };
        slots.push(surface);
      }
    }
    const offset = (v: Vec3): Vec3 => [v[0] - f.seat[0], v[1] - f.seat[1], v[2] - f.seat[2]];
    for (const role of anchors) {
      attachments.push({
        id: id(f.name + (role === "seatMount" ? ".seat" : ".eye")),
        part: seatId,
        contract: key(role),
        pose: pose(offset(role === "seatMount" ? f.seat : f.eye)),
        version: 1,
        tolerance: 0.001,
        required: true,
      });
    }
    // Leave the interior hollow. A small set of contact patches samples the
    // curved shell rather than filling the observer's volume with one sphere.
    const box = (role: Fitting, label: string, centre: Vec3, size: Vec3) => {
      colliders.push({
        id: id(f.name + "." + label),
        part: id(f.name + "." + role),
        response: "solid",
        pose: pose(centre),
        shape: { kind: "box", size: metric(size, scale) },
      });
    };
    box("seat", "pan", [0, -0.07, -0.02], [p.bolsterWidth / 100, 0.14, 0.467]);
    box("back", "spine", [0, 0.28, -0.23], [p.bolsterWidth / 100, 0.644, 0.11]);
    box("console", "panel", [0, 0.26, f.pod ? 0.55 : 0.64], [f.pod ? 0.56 : 0.65, 0.224, 0.078]);
    if (f.pod) {
      const globe: Vec3 = [0, 0.266, 0.081];
      for (const axis of [0, 1, 2] as const)
        for (const s of [-1, 1]) {
          const centre: [number, number, number] = [...globe];
          const extents: [number, number, number] = [0.48, 0.48, 0.48];
          centre[axis] += s * 0.868;
          extents[axis] = 0.044;
          box("pane", "cap" + String(axis) + (s < 0 ? "L" : "R"), centre, extents);
        }
    } else {
      box("pane", "arch", [0, f.name === "forward" ? 1.018 : 1.083, 0], [0.56, 0.046, 0.558]);
      for (const side of [-1, 1])
        box(
          "pane",
          side < 0 ? "left" : "right",
          [side * 0.505, 0.552, 0.041],
          [0.046, 0.595, 0.966],
        );
    }
  }
  return {
    ...base,
    parts,
    slots,
    attachments,
    colliders: colliders.map((c) => {
      const part = panelOwners.get(c.id);
      return part ? { ...c, part } : c;
    }),
    lods: base.lods.map((lev, i) => ({
      ...lev,
      exactParts: details[i] ?? lev.exactParts,
      ports: attachments.map((a) => a.id),
    })),
  };
}

const edition = {
  provider: laatProvider,
  design: laatDesign,
  path: "/laatCabin",
  decode: decodeInspection,
  construction: inspectionConstruction,
  assemblyCount: 8,
  limits,
};
type Recipe = ExteriorRecipe<InspectionControls>;

/** The identical outer frame schedules eight bounded jobs, not one task
 * per fitting. Semantic ranges stay distinct inside each physical batch. */
class Inspection implements Provider<InspectionControls, Recipe, BuiltAsset> {
  /** @param digest - Models-specific installation digest. */
  constructor(private readonly digest: string) {}
  /** @param input - Pinned editor state. @param control - Cancellation fence.
   * @returns Geometry-free construction, shape controls and variation seed. */
  prepare(input: ProviderInput<InspectionControls>, control: ProviderControl) {
    return prepareExterior(edition, this.digest, input, control);
  }
  /** @param request - A single LOD. @param control - Cancellation fence.
   * @returns Only the batches of the requested detail and installed stations. */
  build(request: BuildRequest<Recipe>, control: ProviderControl) {
    const rooms = stations(request.prepared.parameters);
    // Device quality is a near-only fabrication choice. Neither the v1
    // hangar recipe nor a distant transport knows about console trim.
    const detail = request.level === 0 ? request.geometryQuality : undefined;
    const flight = (m: CabinSkin) => {
      inspectionCanopy(m, detail);
      for (const f of rooms) if (!f.pod) fitStation(m, f, detail);
    };
    const sides = (m: CabinSkin) => {
      blisters(m);
      for (const f of rooms) if (f.pod) fitStation(m, f, detail);
    };
    const airfoil = (m: CabinSkin, seed: number) => {
      wing(m, seed);
      wingBubble(m);
    };
    return buildAssemblies<InspectionControls, CabinSkin, Part>(
      edition,
      CabinSkin,
      [
        ["hull", hull],
        ["canopy", flight],
        ["cabin", cabin],
        ["doors", doors],
        ["nacelles", nacelles],
        ...(request.prepared.parameters.sidePods ? [["pods", sides] as const] : []),
        ["portWing", airfoil, -1],
        ["starboardWing", airfoil],
      ],
      request,
      control,
    );
  }
}
/** @param pin - Isolated Models installation.
 * @returns A strict disjoint recipe decoder and a stateless worker operation. */
export function linkInspection(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: laatProvider,
    params: decodeInspection,
    prepared: (record: PreparedAsset) => decodeExterior(edition, record),
    create: () => new Inspection(pin.digest),
  });
}

export { decodeInspection } from "./stations";
