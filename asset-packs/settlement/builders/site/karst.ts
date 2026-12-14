import { channelBed } from "./incision/bed";
import { bedrock, mineralSkin } from "./karst-mineral";
import type { SiteItem } from "../../site/model";
import { buildCavern } from "./cavern";
import { planKarst } from "./karst-plan";
import { extendKarst } from "./karst-sweep";
import { SiteMesh, stockSeed, Stock, type SiteGeometry } from "./stream";

/** @param s - World or isolated stock frame, +Z facing out of the hill.
 * @param item - Admitted dry replacement parcel. @param width - Reserved X metres.
 * @param depth - Reserved Z metres. @param seed - Independent stock subseed.
 * @param detail - Build only the requested rock representation.
 * @param profile - Installed edition, not a geometry-only display setting.
 * The same fan continues through the real threshold at all three levels; the sky never
 * touches a detached interior, and no new cover is built onto a closed pad. */
export function buildKarst(
  s: Stock,
  item: SiteItem,
  width: number,
  depth: number,
  seed: number,
  detail: 8 | 16 | 32 = s.fine ? 16 : 8,
  profile?: "eroded/v1" | "incised/v1",
): void {
  const step = width / item.width;
  if (
    ![undefined, "eroded/v1", "incised/v1"].includes(profile) ||
    item.form !== "karst:Karst" ||
    item.floors !== 1 ||
    !Number.isFinite(step) ||
    step < 1 ||
    step > 10 ||
    !Number.isSafeInteger(seed) ||
    ![8, 16, 32].includes(detail) ||
    width < 25 ||
    depth < 35 ||
    item.width < 5 ||
    item.depth < 7 ||
    ![item.width, item.depth].every((v) => Number.isInteger(v) && v < 48 && v % 2 === 1)
  )
    throw Error("Invalid karst parcel");
  const plan = planKarst((width - step) / 2, (depth - step) / 2, seed);
  const field = profile
    ? bedrock(plan, seed, profile === "incised/v1" ? channelBed(plan, seed) : undefined)
    : undefined;
  const skin = field ? mineralSkin(s, field, (depth - step) / 2) : undefined;
  const writer = skin?.stock ?? s;
  buildCavern(writer, item, width, depth, seed, detail, {
    neck: plan.neck,
    // The larger dry envelope allows a deeper floor and higher vault,
    // without increasing the grade or moving either surface approach.
    vertical: 0.87,
    join(edge) {
      extendKarst(plan, writer, edge, detail, seed, field);
    },
  });
  skin?.finish();
}

/** @param item - Actual selected network owner, no alternative constructor.
 * @param step - Survey metres per station. @param seed - Whole survey seed.
 * @param detail - Requested inspection schedule, not a gameplay switch.
 * @param profile - Exact isolated source edition.
 * @returns Local, opaque and attributed indexed geometry of this one owner.
 * The caller must still prove ownership of the graded footprint. */
export function materializeSiteKarst(
  item: SiteItem,
  step: number,
  seed: number,
  detail: 8 | 16 | 32,
  profile?: "eroded/v1" | "incised/v1",
): SiteGeometry {
  if (!Number.isSafeInteger(seed) || !Number.isFinite(step)) throw Error("Invalid karst survey");
  const mesh = new SiteMesh(detail === 8 ? "far" : "near");
  buildKarst(
    new Stock(mesh, item.id, [0, 0, 0]),
    item,
    item.width * step,
    item.depth * step,
    stockSeed(item.id, seed),
    detail,
    profile,
  );
  return mesh.finish({ size: 1, cellSize: step, firstRow: 0, endRow: 1 });
}
