import type {
  Asset,
  Context,
  Instance,
  Need,
  PageInput,
  ResolveRequest,
  XZ,
  XYZ,
} from "../contracts";
import { dice } from "../core";
import { fail, InteriorFault } from "./geometry";

// Requirement semantics: these small objects normally need a clean worktop.
// The *existence* of actual support still comes from triangles, never this set.
const tabletop = new Set(
  (
    "kettle saucepan frying-pan stockpot colander cutting-board rolling-pin whisk ladle grater " +
    "dinner-plate bowl teacup saucer tankard wineglass pitcher teapot fork spoon butter-spreader salt-shaker " +
    "hourglass incense-holder candlestick vase notebook inkwell lantern oil-lamp desk-lamp pencil pen ruler " +
    "laptop keyboard mouse computer monitor coffee-maker toaster microwave blender telephone rotary-phone " +
    "table-fan radio smartphone sewing-machine typewriter abacus calculator camera headphones scissors " +
    "stapler integrated-circuit tool-case tabletop-chest placemat soap-dish soap-dispenser"
  ).split(" "),
);

export interface Stock {
  request: ResolveRequest;
  asset: Asset;
  pivot: XYZ;
  width: number;
  depth: number;
  height: number;
}
export interface Unit {
  main: Stock;
  support?: Stock;
}
export interface Installed {
  id: string;
  source: string;
  point: XZ;
  elevation: number;
  bearing: number;
  stock: Stock;
}

/** @param job - Worker job. @param id - Stable occurrence. @param need -
 * Physical constraints. @param context - Parent projection plus child edits.
 * @param source - Director source for any failure.
 * @returns Fixed coarse survey independent of displayed tier. Reserve a
 * conservative trim margin now and independently check the rendered tier. */
async function survey(
  job: PageInput,
  id: string,
  need: Need,
  context: Context,
  source: string,
): Promise<Stock> {
  const seed = Math.floor(dice(job.map.seed, "stock/" + id) * 4294967296);
  const request: ResolveRequest = {
    ...need,
    id,
    seed,
    context,
    lod: 2,
    ...(job.signal ? { signal: job.signal } : {}),
  };
  const material = await job.resolve(request);
  if (material.issue) throw new InteriorFault({ ...material.issue, source });
  const asset = material.asset;
  const { min, max } = asset;
  const pivot = asset.anchor ?? { x: (max.x + min.x) / 2, y: min.y, z: (max.z + min.z) / 2 };
  const span = (axis: "x" | "z") => 2 * Math.max(pivot[axis] - min[axis], max[axis] - pivot[axis]);
  return {
    request,
    asset,
    pivot,
    width: span("x") + 0.14,
    depth: span("z") + 0.14,
    height: max.y - pivot.y,
  };
}

/** @param surface - Resolved host. @param item - Payload, parallel to
 * host axes. @returns True if all nine support rays meet a real horizontal
 * triangle of the measured top. A bounding box over a hollow ring fails. */
function seats(surface: Stock, item: Stock) {
  if (surface.width < item.width || surface.depth < item.depth) return false;
  const y = surface.pivot.y + surface.height;
  const samples = [-0.5, 0, 0.5].flatMap((i) =>
    [-0.5, 0, 0.5].map((j) => ({
      x: surface.pivot.x + i * item.width,
      z: surface.pivot.z + j * item.depth,
    })),
  );
  for (const { positions: v, indices } of surface.asset.meshes) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = 3 * (indices[i] ?? 0),
        b = 3 * (indices[i + 1] ?? 0),
        c = 3 * (indices[i + 2] ?? 0);
      if ([a, b, c].some((p) => Math.abs((v[p + 1] ?? Infinity) - y) > 0.003)) continue;
      const x = v[a] ?? 0,
        z = v[a + 2] ?? 0;
      const ux = (v[b] ?? 0) - x,
        uz = (v[b + 2] ?? 0) - z,
        vx = (v[c] ?? 0) - x,
        vz = (v[c + 2] ?? 0) - z;
      const det = ux * vz - vx * uz;
      if (Math.abs(det) < 1e-10) continue;
      for (let k = samples.length - 1; k >= 0; k--) {
        const p = samples[k];
        if (!p) continue;
        const u = ((p.x - x) * vz - (p.z - z) * vx) / det,
          w = (ux * (p.z - z) - uz * (p.x - x)) / det;
        if (u >= -1e-6 && w >= -1e-6 && u + w <= 1.000001) samples.splice(k, 1);
      }
      if (!samples.length) return true;
    }
  }
  return false;
}

export async function surveyUnit(
  job: PageInput,
  id: string,
  need: Need,
  context: Context,
  source: string,
): Promise<Unit> {
  const main = await survey(job, id, need, context, source);
  if (!tabletop.has(need.classId)) return { main };
  for (const classId of ["table", "coffee-table", "workbench"]) {
    const support = await survey(job, id + "/base/" + classId, { classId }, context, source);
    if (seats(support, main)) return { main, support };
  }
  fail(source, "No sufficiently broad, flat native support for " + need.classId);
}

/** @param job - Worker build. @param stock - Canonical survey.
 * @param source - Id for a diagnostic. @returns Requested representation,
 * keeping identity, exact controls and invariant native placement. */
async function render(job: PageInput, stock: Stock, source: string) {
  if (job.lod === 2) return stock;
  const result = await job.resolve({
    ...stock.request,
    lod: job.lod,
    providerId: stock.asset.providerId,
  });
  if (result.issue) throw new InteriorFault({ ...result.issue, source });
  const { min, max } = result.asset,
    { pivot, width, depth, height } = stock;
  if (
    min.x < pivot.x - width / 2 ||
    max.x > pivot.x + width / 2 ||
    min.z < pivot.z - depth / 2 ||
    max.z > pivot.z + depth / 2 ||
    Math.abs(min.y - stock.asset.min.y) > 0.012 ||
    max.y > pivot.y + height + 0.08 ||
    Object.entries(stock.asset.params).some(([k, v]) => result.asset.params[k] !== v)
  )
    fail(
      source,
      "Native tier changed placement or physical controls for " + stock.asset.providerId,
    );
  return { ...stock, asset: result.asset };
}

/** @param job - Worker build. @param u - Surveyed group.
 * @param pose - Precise horizontal position, floor and bearing.
 * @returns Native meshes and parent-selected offsets retained per occurrence. */
export async function materialize(
  job: PageInput,
  u: Unit,
  pose: Omit<Installed, "stock">,
): Promise<Instance[]> {
  const main = await render(job, u.main, pose.source);
  const support = u.support && (await render(job, u.support, pose.source));
  if (support && !seats(support, main)) fail(pose.source, "Rendered support lost its top contact");
  const instance = (s: Stock, id: string, y: number, source: string): Instance => {
    const a = s.asset,
      p = s.pivot,
      yaw = pose.bearing - (a.frontYaw ?? 0);
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    return {
      id,
      source,
      classId: a.classId,
      providerId: a.providerId,
      meshes: a.meshes,
      ...(a.contact ? { contact: a.contact } : {}),
      params: a.params,
      context: s.request.context ?? {},
      yaw,
      at: {
        x: pose.point.x - p.x * cos - p.z * sin,
        z: pose.point.z + p.x * sin - p.z * cos,
        y: y - p.y,
      },
    };
  };
  const { id, source, elevation } = pose;
  return [
    ...(support ? [instance(support, id + "/base", elevation, id + "/base")] : []),
    instance(main, id, elevation + (support?.height ?? 0), source),
  ];
}
