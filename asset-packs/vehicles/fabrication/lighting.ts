import type {
  GalleryEmissionControl,
  GalleryEmissionRating,
  GalleryMesh,
  GalleryModel,
  GalleryStage,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { palette as road } from "../automobiles/materials";
import { defaults as car } from "../automobiles/parameters";
import { palette as twoWheels } from "../motorcycles/materials";
import { defaults as bike } from "../motorcycles/parameters";
import { palette as goods } from "../trucks/materials";
import { defaults as truck } from "../trucks/parameters";
import { palette as transit } from "../buses/materials";
import { defaults as bus } from "../buses/parameters";
import { palette as rail } from "../trains/materials";
import { defaults as train } from "../trains/parameters";
import { palette as flight } from "../aircraft/materials";
import { defaults as aircraft } from "../aircraft/parameters";
import { circuit, circuits, type Circuit } from "./light-circuits";
import type { Family } from "./fracture-stock";

type Powered = Exclude<Family, "ships">;
type Beam = NonNullable<GalleryStage["lights"]>[number] & { id: string };
type Bank = { parts: Set<string>; ratings: Map<string, GalleryEmissionRating> };

/** @param family - Installed transport family.
 * @param v - Controls already admitted by that family. Do not validate a cab
 * preview's extra controls as v1 World settings. Evaluate only a few palette
 * entries, never fabricate another vehicle. A cold lamp needs its true hot
 * colour, not the tint of an unpowered reflector.
 * @returns Full power for the selected bulb stock and colour temperature. */
function rated(family: Powered, v: GalleryValues): Record<string, GalleryFinish> {
  switch (family) {
    case "automobiles":
      return road({ ...car, ...v, powered: true });
    case "motorcycles":
      return twoWheels({ ...bike, ...v, powered: true });
    case "trucks":
      return goods({ ...truck, ...v, powered: true });
    case "buses":
      return transit({ ...bus, ...v, powered: true });
    case "trains":
      return rail({ ...train, ...v, powered: true });
    case "aircraft":
      return flight({ ...aircraft, ...v, powered: true, lumens: 100 });
  }
}

/** @param type - Exact optical component.
 * @param part - Its installed address. @param role - Surface swatch.
 * @returns The active sub-finish on previously passive car instruments.
 * Never illuminate the backing of an LCD, gauge surround or chrome socket. */
function insert(type: string, part: string, role: string) {
  if (type === "ReverseLamp" && role === "reflector") return { rgb: 0xf3f9ff, emission: 0.94 };
  if (type === "InstrumentDial" && role === "white") return { rgb: 0xe7fbff, emission: 0.53 };
  if (type !== "DashDisplay") return;
  const screen = part.endsWith(".centreStack");
  if (role === (screen ? "lens" : "reflector"))
    return screen ? { rgb: 0x3888b2, emission: 0.43 } : { rgb: 0x9be8ff, emission: 0.77 };
  return;
}

/** @param mesh - Draw containing the exact front lens surface.
 * @param start - First *index*, not vertex. @param count - Lens index count.
 * @returns Optical aperture in model metres. A near matrix has many cells;
 * group them by physical side and place the source just outside the face.
 * The beam originates on the actual optical stock, not an AABB of the car. */
function aperture(mesh: GalleryMesh, start: number, count: number) {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    z = -Infinity;
  for (let i = start; i < start + count; i++) {
    const index = mesh.indices[i];
    if (index === undefined) throw Error("Missing optical index");
    const v = index * 3;
    const x = mesh.positions[v],
      y = mesh.positions[v + 1],
      depth = mesh.positions[v + 2];
    if (x === undefined || y === undefined || depth === undefined)
      throw Error("Missing optical vertex");
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    z = Math.max(z, depth);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z };
}

/** @param family - Source of physical ratings, not a preset selector.
 * @param model - Current Models mesh with the original semantic ranges.
 * @param values - Initial settings, not mutable runtime state.
 * @returns Separate 60 Hz circuits with independent, bounded power. No
 * controls for hidden geometry, no light-rig fan-out per carriage, and no
 * additional vertex buffers. Only the material domain is split downstream. */
export function vehicleLighting(
  family: Powered,
  model: GalleryModel,
  values: GalleryValues,
): GalleryModel {
  const swatches = rated(family, values);
  const banks = new Map<Circuit, Bank>();
  const beams = new Map<string, Beam>();
  const roadVehicle =
    family === "automobiles" ||
    family === "trucks" ||
    family === "buses" ||
    family === "motorcycles";
  const moved = new Set(model.mechanisms?.controls.flatMap((c) => c.outputs.map((o) => o.part)));
  for (const mesh of model.meshes) {
    const material = mesh.material;
    const role = material.slice((family + ":finish-").length);
    const stock = swatches[material];
    if (
      !stock?.emission &&
      !(family === "automobiles" && ["reflector", "lens", "white"].includes(role))
    )
      continue;
    const visit = (part: string, symbol: string | undefined, first: number, count: number) => {
      if (!symbol || count === 0) return;
      const type = symbol.slice(family.length + 1);
      const output = stock?.emission
        ? { rgb: stock.rgb, emission: stock.emission }
        : insert(type, part, role);
      if (!output || output.rgb === 0) return;
      const key = circuit(type, part, role);
      if (!key) return;
      let bank = banks.get(key);
      if (!bank) {
        bank = { parts: new Set(), ratings: new Map() };
        banks.set(key, bank);
      }
      bank.parts.add(part);
      bank.ratings.set(material, { material, ...output });
      if (!roadVehicle || key !== "headlights") return;
      const { x, y, z } = aperture(mesh, first, count);
      const id = x < 0 ? "left" : "right";
      const prior = beams.get(id);
      if (!prior || z + 0.015 > prior.at[2])
        beams.set(id, {
          id,
          at: [x, y, z + 0.015],
          color: output.rgb,
          range: 18,
          intensity: 110 * output.emission,
          beam: { direction: [0, -0.19, 1], angle: 0.84 },
        });
    };
    if (mesh.surfaces) {
      for (const s of mesh.surfaces) visit(s.part, s.partType, s.firstIndex, s.indexCount);
    } else visit(mesh.part, mesh.partType, 0, mesh.indices.length);
  }
  if (!banks.size) return model;
  // A fixed pair for the whole card, never one per lamp. Skip moving
  // assemblies (e.g. fork-mounted headlamps), not their visible emission.
  const head = banks.get("headlights");
  const lights =
    head && !Array.from(head.parts).some((p) => moved.has(p)) ? Array.from(beams.values()) : [];
  const controls: GalleryEmissionControl[] = [];
  const power =
    values.powered === false
      ? 0
      : family === "aircraft" && typeof values.lumens === "number"
        ? values.lumens / 100
        : 1;
  for (const key of Object.keys(circuits) as Circuit[]) {
    const bank = banks.get(key);
    if (!bank) continue;
    const owners = Array.from(bank.parts);
    // Long custom formations can exceed the per-control owner cap. Never
    // drop the trailing cars, or expend one draw/control per LED.
    for (let offset = 0; offset < owners.length; offset += 128) {
      const n = String(1 + offset / 128);
      controls.push({
        kind: "emission",
        path: ["lighting", key],
        id: offset ? "power" + n : "power",
        label: circuits[key] + (offset ? " · " + n : ""),
        initial: key === "reverse" && family === "automobiles" ? 0 : power,
        durationTicks: 8,
        coldReflectance: 0.18,
        parts: owners.slice(offset, offset + 128),
        ratings: Array.from(bank.ratings.values()),
        ...(key === "headlights" && lights.length && { practicals: lights.map((l) => l.id) }),
      });
    }
  }
  return {
    ...model,
    emissionControls: [...(model.emissionControls ?? []), ...controls],
    ...(lights.length && { stage: { profile: "deck" as const, ...model.stage, lights } }),
  };
}
