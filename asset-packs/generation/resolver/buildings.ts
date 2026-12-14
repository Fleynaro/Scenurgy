import cards from "@scenurgy/buildings-pack/gallery";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { ContractFault } from "@scenurgy/contracts";
import { dice } from "../core/geometry";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { assetResult, rejection } from "./assets";

interface Stock {
  /** Native family public key, used only inside the adapter. */
  key: string;
  /** Class consumers need not know which native operation fulfils the request. */
  classes: readonly string[];
  /** Original pack admission; accepts real dimensions between GUI step marks. */
  decode: (params: unknown) => Values;
  /** Metre range of one section: min and max width then min and max depth. */
  range: readonly [number, number, number, number];
}

/** @param r - Hard pins and local context. @param stock - Native operation.
 * @returns Physical, reproducible dials. Defaults are a coherent single
 * frontage rather than a complete gallery campus squeezed into one lot. */
function controls(r: ResolveRequest, stock: Stock): Values {
  const c = r.context ?? {},
    sample = (key: string) => dice(r.seed, stock.key + ":" + key);
  const cost = c.cost ?? 0.25 + 0.58 * sample("cost"),
    gothic = c.gothic ?? 0,
    royal = c.royal ?? 0;
  const future = c.scifi ?? (c.era === "scifi" ? 0.88 : 0);
  const medieval = c.era === "medieval" ? 0.82 : 0;
  const modern = medieval ? 0 : (1 - future) * (0.53 + 0.39 * sample("modern"));
  const historic = Math.max(medieval, gothic);
  const [w0, w1, d0, d1] = stock.range;
  // Leave a real offset for the facade relief, eaves and entrance canopy.
  // A candidate is still rejected if the built geometry exceeds either axis.
  const span = (lo: number, hi: number, room: number | undefined, key: string) =>
    Math.max(
      lo,
      Math.floor(
        10 * Math.min(hi, (room ?? lo + (hi - lo) * (0.12 + 0.23 * sample(key)) + 3) - 3),
      ) / 10,
    );
  const common = {
    width: span(w0, w1, r.maxWidth, "width"),
    depth: span(
      d0,
      d1,
      r.maxDepth === undefined ? undefined : r.maxDepth - (r.classId === "tavern" ? 1 : 0),
      "depth",
    ),
    interior: false,
    medieval,
    modern,
    gothic,
    scifi: future,
    ornament: Math.min(1, 0.06 + 0.38 * cost + 0.51 * royal + 0.18 * gothic),
    glazing: Math.max(
      0.12,
      Math.min(0.98, 0.37 + modern * 0.32 + 0.33 * future + 0.21 * cost - 0.24 * historic),
    ),
    pitch: 0.18 + 0.38 * historic + 0.27 * sample("roof"),
    overhang: 0.21 + 0.25 * sample("eaves"),
    abandonment: 0.11 * (1 - cost) * sample("condition"),
  };
  const vertical = {
    taper: sample("taper") * 0.24,
    setbacks: Math.floor(4 * sample("steps")),
    rhythm: 0.3 + 0.49 * sample("bays"),
    fins: 0.12 + 0.57 * future,
    curtainWall: Math.max(0, 0.42 * modern + 0.5 * future - 0.25 * historic),
    glassOpacity: 0.62 + 0.23 * sample("glass"),
    wallRoughness: 0.88 - 0.29 * cost,
  };
  let shape: Values;
  switch (stock.key) {
    case "houses": {
      const inn = r.classId === "tavern";
      shape = {
        classical: royal,
        shutters: 0.77 * historic,
        chimney: 0.75 * historic,
        porch: inn ? 0.84 : 0.26,
        doorWidth: inn ? 1.6 : 1.2,
        balcony: inn ? 0.64 : 0.08,
        floors: inn ? 2 : 1 + Math.floor(3 * sample("height")),
        roof: historic > 0.35 ? (sample("ridge") < 0.5 ? "hip" : "gable") : "auto",
      };
      break;
    }
    case "apartments":
      shape = {
        ...vertical,
        classical: royal,
        facets: 2,
        footprint: sample("corner") < 0.32 ? "soft" : "bar",
        floors: 3 + Math.floor(8 * sample("height")),
        balconies: 0.18 + 0.38 * cost,
        balconyDepth: 0.76,
        towerCap: 0.41 * royal,
        loggias: 0.43 * sample("loggia"),
      };
      break;
    case "commercial": {
      const corner = sample("corner");
      shape = {
        ...vertical,
        baroque: royal,
        columns: royal * 0.65,
        luxury: cost,
        facets: 2,
        footprint: corner < 0.27 ? "chamfer" : corner < 0.39 ? "oval" : "rectangle",
        floors: 4 + Math.floor(23 * sample("height")),
        canopy: 0.27,
        technology: 0.2 + 0.56 * future + 0.15 * cost,
        antenna: 0.55 * sample("antenna"),
      };
      break;
    }
    default:
      shape = {
        stacks: 0,
        pipes: 0,
        escape: false,
        canopy: 0.17,
        technology: 0.2 + 0.5 * future + 0.2 * cost,
      };
  }
  return stock.decode({ ...common, ...shape, ...r.params });
}

/** @param stock - One public building builder and its scalar constraints.
 * @returns A local producer, never a cached preset mesh. */
function building(stock: Stock): Provider {
  const id = "buildings." + stock.key;
  return {
    id,
    classes: stock.classes,
    async build(r) {
      const card = cards.find((c) => c.id === stock.key);
      if (!card) return rejection(r, "failed", "Missing registered stock " + id);
      let params: Values;
      try {
        params = controls(r, stock);
      } catch (error) {
        return rejection(
          r,
          "unsupported",
          id + ": " + (error instanceof Error ? error.message : "invalid dimensions"),
        );
      }
      // Urban LOD describes *a neighbourhood*. Do not realize every tower as
      // near inspection furniture, even when the camera approaches one block.
      const floors = Number(params.floors);
      const lod =
        r.lod === 2
          ? "far"
          : r.lod === 1
            ? floors > 3
              ? "far"
              : "mid"
            : floors > 6
              ? "mid"
              : "near";
      const seed = 1 + Math.floor(dice(r.seed, "building-variation") * 99999);
      try {
        const { meshes } = await card.build({ ...params, seed, lod, cutaway: 0 });
        return assetResult(r, id, params, meshes, 0, { x: 0, y: 0, z: 0 });
      } catch (error) {
        if (error instanceof ContractFault && error.code === "BudgetExceeded")
          return rejection(r, "budget", id + ": " + error.message);
        throw error;
      }
    },
  };
}

export const buildingProviders: readonly Provider[] = [
  building({
    key: "houses",
    classes: ["house", "tavern", "building"],
    range: [9, 20, 9, 18],
    decode: decodeHouse,
  }),
  building({
    key: "apartments",
    classes: ["apartment", "building"],
    range: [17, 44, 13, 30],
    decode: decodeApartment,
  }),
  building({
    key: "commercial",
    classes: ["commercial", "building"],
    range: [22, 86, 18, 86],
    decode: decodeCommercial,
  }),
  building({
    key: "industrial",
    classes: ["industrial", "building"],
    range: [16, 96, 18, 144],
    decode: decodeIndustrial,
  }),
];
