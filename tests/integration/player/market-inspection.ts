import { expect } from "vitest";
import {
  sitePalette,
  type SiteGeometry,
  type SitePlan,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import type { restoreSite } from "@scenurgy/settlement-pack/specialists";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { localFinish, uniform } from "./market-input";

type MarketRecord = Awaited<ReturnType<typeof restoreSite>>;

/** @param record - Verified cold survey.
 * @param kit - Deployment that owns each actual provider.
 * @param local - Expected local setting from the original requirement.
 * @returns Lamp identities read from directed obligations, not the nearest props.
 *
 * Independent integer cell test: neither worker rasterisation nor the
 * solver's membership list determines the denominator or the actual area. */
export function inspectMarket(
  { request, plan, edges }: MarketRecord,
  kit: SiteInstallation,
  local: SiteStyle,
) {
  expect(plan.size).toBe(uniform.size);
  expect(plan.cellSize).toBe(uniform.cellSize);
  expect(plan.style).toEqual(uniform.style);
  expect(request.items.every((i) => !i.pin)).toBe(true);
  expect(plan.tiles[18 * plan.size + 16]?.rock).toBe(0.72);
  expect(plan.tiles[19 * plan.size + 18]?.vegetation).toBe(0.84);

  const cells = 20 * 14 + 12 * 5;
  const hectares = (cells * uniform.cellSize ** 2) / 10000;
  const limits = [Math.ceil(3 * hectares), Math.floor(4 * hectares)];
  expect(limits).toEqual([3, 3]);
  const min = Math.ceil(cells * 0.1),
    max = Math.floor(cells * 0.12);
  const group = request.populations?.find((p) => p.role === "merchants");
  if (!group) throw Error("Missing merchants");
  expect([group.min, group.max]).toEqual(limits);
  expect(group.members).toEqual(["unit"]);
  expect(group.ids).toHaveLength(3);
  expect(new Set(group.ids).size).toBe(3);
  expect(group.ids).toContain("unit");
  expect(group.occupied).toEqual([min, max]);

  const placements = new Map(plan.placed.map((p) => [p.id, p]));
  for (const p of plan.placed) expect(p.style).toEqual(p.id === "unit" ? local : uniform.style);
  const occupied = new Set<number>();
  const lights = new Set<string>();
  for (const id of group.ids) {
    const seller = placements.get(id);
    if (!seller) throw Error("Unrealised merchant");
    const { form, at, turn, width, depth } = seller;
    const recipe = kit.stock.form(form);
    if (!recipe) throw Error("Missing seller recipe");
    expect(kit.metadata.isSubtype(recipe.type, "site:Trade")).toBe(true);
    if (id === "unit") expect(seller).toMatchObject({ form: "built:Shop", floors: 3 });
    const dx = Math.floor((turn % 2 ? depth : width) / 2),
      dz = Math.floor((turn % 2 ? width : depth) / 2);
    for (let x = at[0] - dx; x <= at[0] + dx; x++)
      for (let z = at[1] - dz; z <= at[1] + dz; z++) {
        // Gross square has a notch missing at the south-east. The unit
        // may not take a corner of it even though its own box extends there.
        expect(x >= 2 && x < 22 && z >= 2 && z < (x < 14 ? 21 : 16)).toBe(true);
        if (id === "unit") expect(x >= 9 && x < 21 && z >= 10 && z < 20).toBe(true);
        const address = z * plan.size + x;
        expect(occupied.has(address)).toBe(false);
        occupied.add(address);
      }
    const obligations = edges.filter(
      (e) => e.from === "site:" + id && e.relation === "site:servedBy",
    );
    expect(obligations).toHaveLength(1);
    const target = obligations[0]?.to;
    if (!target?.startsWith("site:")) throw Error("No lighting assignment");
    const light = placements.get(target.slice(5));
    if (!light) throw Error("Missing assigned light");
    const source = kit.stock.form(light.form);
    if (!source) throw Error("Missing light recipe");
    expect(kit.metadata.isSubtype(source.type, "site:Light")).toBe(true);
    expect(Math.abs(at[0] - light.at[0]) + Math.abs(at[1] - light.at[1])).toBeLessThanOrEqual(5);
    lights.add(light.id);
  }
  expect(occupied.size).toBeGreaterThanOrEqual(min);
  expect(occupied.size).toBeLessThanOrEqual(max);
  return lights;
}

/** @param v - Returned linear GPU channel. @returns Nearest source sRGB byte. */
function srgb(v: number | undefined) {
  if (v === undefined || !(v >= 0 && v <= 1)) throw Error("Missing or invalid paint channel");
  return Math.round(255 * (v < 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
}

/** @param mesh - Current distance profile after worker packet transfer.
 * @param plan - Recovered survey: only seed and ownership, not its style values.
 * @param local - Expected unit style at the authoring boundary.
 * @param lights - Actual directed neighbours.
 * @returns The two observed unit colours from rendered indices. No assumptions
 * about turns, assignments, face order or positions matching the sibling. */
export function readMarketFinish(
  mesh: SiteGeometry,
  plan: SitePlan,
  local: SiteStyle,
  lights: ReadonlySet<string>,
) {
  // This site edition derives a stable per-role stream by an FNV step over
  // the ID. Compare the palette *before* fabrication with the real swatches
  // *after* material coalescing, reindexing and transfer to a cold reader.
  let salt = plan.seed;
  for (const c of "unit") salt = Math.imul(salt ^ c.charCodeAt(0), 16777619);
  const expected = sitePalette(local, salt >>> 0);
  const wall = new Set<number>(),
    trim = new Set<number>(),
    lens = new Set<number>();
  const owners = new Set<string>(),
    lamps = new Set<string>();
  let doors = 0;
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const { part, owner, firstFace, faceCount } = run;
      if (!owner || !faceCount) continue;
      owners.add(owner);
      let samples: Set<number>;
      if (owner === "unit") {
        if (part.includes(".f0.") && (part.includes(".door.") || part.includes(".entry.")))
          doors += faceCount;
        if (part.endsWith(".wall")) samples = wall;
        else if (part.endsWith(".trim")) samples = trim;
        else continue;
      } else if (lights.has(owner) && part === "lens" && batch.material === "light") {
        samples = lens;
        lamps.add(owner);
      } else continue;
      for (let i = 3 * firstFace; i < 3 * (firstFace + faceCount); i++) {
        const vertex = batch.indices[i];
        if (vertex === undefined) throw Error("Missing member vertex");
        const k = vertex * 4;
        samples.add(
          (srgb(batch.colors[k]) << 16) |
            (srgb(batch.colors[k + 1]) << 8) |
            srgb(batch.colors[k + 2]),
        );
      }
    }
  expect(doors).toBeGreaterThan(0);
  expect(owners).toEqual(new Set(plan.placed.map((p) => p.id)));
  expect(lamps).toEqual(lights);
  expect(lens).toEqual(new Set([0xffdf99]));
  expect(wall).toEqual(new Set([expected.render]));
  expect(trim).toEqual(new Set([expected.roofEdge]));
  const alternative = sitePalette(local === localFinish ? uniform.style : localFinish, salt >>> 0);
  expect(wall.has(alternative.render)).toBe(false);
  expect(trim.has(alternative.roofEdge)).toBe(false);
  return { wall: [...wall], trim: [...trim] };
}
