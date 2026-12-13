import type { GalleryValues, SurfaceSlot } from "@scenurgy/asset-sdk";
import {
  siteAssetPack,
  sitePalette,
  type SiteAssetOffer,
  type SiteFabrication,
  type SiteGeometry,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import { homewareSlot } from "./home/construct";
import type { Article } from "./home/design";
import { at } from "./home/forge";
import { materialId, response } from "./home/materials";
import hamper from "./housekeeping/laundry-basket";
import pail from "./housekeeping/bucket";
import coffer from "./decor/tabletop-chest";

/** @param mesh - Actual transformed stock, not nominal envelope metadata.
 * @returns Whether the local datum has observable bearing area under the
 * centre of mass. A hanging ornament or a low vertex cannot prove support. */
function bears(mesh: SiteGeometry) {
  if (mesh.bounds.min[1] < -0.002 || mesh.bounds.min[1] > 0.00001) return false;
  let area = 0;
  let left = Infinity,
    right = -Infinity,
    front = -Infinity,
    back = Infinity;
  for (const { indices, positions } of mesh.batches) {
    for (let i = 0; i < indices.length; i += 3) {
      const point = (n: number) => {
        const k = indices[n];
        if (k === undefined) throw RangeError("Unmeasured homeware triangle");
        const x = positions[k * 3],
          y = positions[k * 3 + 1],
          z = positions[k * 3 + 2];
        if (x === undefined || y === undefined || z === undefined)
          throw RangeError("Missing homeware corner");
        return { x, y, z };
      };
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2);
      if (Math.max(Math.abs(a.y), Math.abs(b.y), Math.abs(c.y)) > 0.00001) continue;
      area += Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
      left = Math.min(left, a.x, b.x, c.x);
      right = Math.max(right, a.x, b.x, c.x);
      front = Math.max(front, a.z, b.z, c.z);
      back = Math.min(back, a.z, b.z, c.z);
    }
  }
  return area > 0.0005 && left < 0 && right > 0 && back < 0 && front > 0;
}

/** Native stock adapters do not invent a mounting or force an abstract service.
 * Both the parcel and any surface family are owned by the installed offer. */
interface StockUse extends Pick<SiteAssetOffer, "services" | "parcel" | "useApproach"> {
  readonly substrateFamilies?: NonNullable<SiteFabrication["substrateFamilies"]>;
  /** Nonrigid native substrates do not become collision triangles in this offer. */
  readonly passiveSubstances?: ReadonlySet<string>;
}
const storage: StockUse = {
  services: ["site:Storage"],
  parcel: { widthM: 0.92, depthM: 0.86 },
  useApproach: true,
};

/** @param article - One directly linked native recipe. @param name - Stable role.
 * @param controls - Sparse craft controls, not a preauthored scene.
 * @param use - Explicit permitted measurement and optional substrate projection.
 * @returns Dry Homeware stock with exact per-finish semantics. These articles
 * have a static enclosing body but no SDK floor ports; the bearing test is
 * deliberately based on the indexed feet or bottom, not invented ports. */
export function siteStaticArticle(
  article: Article,
  name: string,
  controls: (style: SiteStyle, p: ReturnType<typeof sitePalette>) => GalleryValues,
  use: StockUse = storage,
): SiteAssetOffer {
  const { passiveSubstances, substrateFamilies, ...offer } = use;
  return {
    name,
    label: article.name,
    ...offer,
    slotNamespace: "homeware",
    survey(style, _floors, seed, level) {
      const p = sitePalette(style, seed);
      const defaults = at(article.presets, 0).values;
      const { geometry, model } = article.render(
        {
          ...defaults,
          polish: Math.round(22 + 70 * style.richness),
          wear: Math.round(34 * (1 - style.richness)),
          ...controls(style, p),
        },
        level,
      );
      const substances: Record<string, string> = {},
        appearances: Record<string, string> = {};
      const palette: Record<string, { rgb: number }> = {};
      const slots: SurfaceSlot[] = [];
      for (const [i, batch] of geometry.entries()) {
        const visible = at(model.meshes, i);
        const material = materialId(visible);
        const [r, g, b] = visible.color;
        const key = "homeware:" + material;
        appearances[batch.id] = key;
        substances[batch.id] = response(material)[0];
        palette[key] = {
          rgb: (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255),
        };
        for (const part of batch.surfaces) slots.push(homewareSlot(part.slot, material));
      }
      return {
        geometry,
        substances,
        appearances,
        palette,
        finishPrefix: "homeware:",
        substancePrefix: "homeware:",
        slots: () => slots,
        solidParts: new Set(
          slots.filter((slot) => !passiveSubstances?.has(slot.substance)).map((slot) => slot.part),
        ),
        ...(substrateFamilies && { substrateFamilies }),
      };
    },
    inspect: (_item, mesh) => bears(mesh),
  };
}
const pack = siteAssetPack("props", "1.0.0", {}, [
  siteStaticArticle(hamper, "Hamper", (s, p) => ({
    body: p.cut,
    accent: p.wood,
    courses: 6 + Math.round(8 * s.richness),
    base: 90,
    gauge: 5,
    coverage: Math.round(52 + s.period * 25),
  })),
  siteStaticArticle(pail, "Pail", (s, p) => ({
    body: p.metal,
    accent: p.wood,
    trim: p.accent,
    beads: 1 + Math.round(s.richness * 2),
    angle: Math.round(60 * s.period),
  })),
  siteStaticArticle(coffer, "TravelChest", (s, p) => ({
    body: p.wood,
    accent: p.cut,
    trim: p.accent,
    scale: 175,
    length: 345,
    height: 157,
    span: 206,
    straps: 1 + Math.round(3 * s.richness),
    pins: Math.round(4 * s.richness),
    crown: Math.round(52 - 30 * s.period),
  })),
]);
export default pack;
