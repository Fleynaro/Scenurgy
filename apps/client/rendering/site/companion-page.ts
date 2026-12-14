import {
  applyPose,
  composePoses,
  validatePreparedAsset,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { canonicalJson, type DurableId, type Vec3 } from "@scenurgy/contracts";
import {
  nativeGroundDraw,
  type Cell,
  type SiteBatch,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  planSiteFrontier,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  companionCurrent,
  type SiteCompanionProjection,
  type SiteCompanionMember,
} from "../../composition/site/companion-read";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import { geometryBytes } from "../../compute/site/packet";
import { fingerprint } from "./display-hash";
import type { SiteContactSource } from "./physical-surfaces";

const fields = new WeakMap<
  SiteFrontier,
  {
    readonly projection: SiteCompanionProjection;
    readonly pages: ReadonlyMap<string, readonly SiteCompanionMember[]>;
  }
>();
const id = (p: Cell) => p.join(":");

/** @param projection - Actual issued cold owner census. @param kit - Exact installed provider set.
 * @returns The normal reconstructed signed field, registered to that same recipe.
 * The regional factory detaches its plan for signing, so only the field built
 * here can acquire the companion page census, never a structurally equal copy. */
export function planCompanionField(projection: SiteCompanionProjection, kit: SiteInstallation) {
  if (!companionCurrent(projection, kit)) throw Error("Foreign signed companion viewport");
  const field = planSiteFrontier(projection.site.request, projection.site.plan, kit.stock, kit);
  if (field.kind === "Planned") {
    const pages = new Map<string, SiteCompanionMember[]>();
    for (const m of projection.members) {
      const k = id(m.cell),
        old = pages.get(k);
      if (old) old.push(m);
      else pages.set(k, [m]);
    }
    fields.set(field, { projection, pages });
  }
  return field;
}

export function expectedCompanions(field: SiteFrontier, cell?: Cell) {
  return (cell && fields.get(field)?.pages.get(id(cell))) ?? [];
}
interface ContactMember {
  readonly owner: DurableId;
  readonly contact: SiteContactSource;
}
export interface PreparedCompanionPage {
  /** First owner retained as a singleton convenience; native activation uses every member. */
  readonly owner: DurableId;
  readonly contact: SiteContactSource;
  readonly contacts: readonly ContactMember[];
  readonly display: readonly SiteBatch[];
  readonly drawBytes: number;
  readonly contactBytes: number;
  verify(): Promise<boolean>;
}
const certain = new WeakMap<
  PreparedCompanionPage,
  { readonly field: SiteFrontier; readonly original: SiteGeometry; readonly live: () => boolean }
>();

/** One native contact from the checked provider's explicit static boxes.
 * Every box becomes its same six closed planar faces, not a visual hull or
 * a guessed bounding slab. [12 triangles, 8 vertices] keeps native charges exact. */
function boxContacts(member: SiteCompanionMember, pose: LocalPose): SiteContactSource | undefined {
  const { construction } = validatePreparedAsset(member.asset.recipe);
  const { parts, colliders } = construction;
  if (construction.body.kind !== "static" || parts.length > 1024 || colliders.length > 1024) return;
  const source = new Map(parts.map((p) => [p.id, p]));
  const poses = new Map<string, LocalPose>();
  const resolve = (id: (typeof parts)[number]["id"], depth = 0): LocalPose | undefined => {
    const existing = poses.get(id),
      part = source.get(id);
    if (existing || !part || depth > 16) return existing;
    const parent = part.parent ? resolve(part.parent, depth + 1) : pose;
    if (!parent) return;
    const actual = composePoses(parent, part.pose);
    poses.set(id, actual);
    return actual;
  };
  const points: number[] = [],
    corners: number[] = [];
  const box = [
    0, 1, 2, 0, 2, 3, 4, 7, 6, 4, 6, 5, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5,
    6, 1, 6, 2,
  ];
  for (const c of colliders) {
    if (c.response === "none") continue;
    if (c.response !== "solid" || c.shape.kind !== "box") return;
    const part = resolve(c.part);
    if (!part) return;
    const body = composePoses(part, c.pose);
    const [a, b, d] = c.shape.size,
      x = a / 2,
      y = b / 2,
      z = d / 2,
      n = points.length / 3;
    const local: Vec3[] = [
      [-x, -y, -z],
      [x, -y, -z],
      [x, -y, z],
      [-x, -y, z],
      [-x, y, -z],
      [x, y, -z],
      [x, y, z],
      [-x, y, z],
    ];
    points.push(...local.flatMap((p) => applyPose(p, body)));
    corners.push(...box.map((i) => i + n));
  }
  if (!corners.length || points.some((n) => !Number.isFinite(Math.fround(n)))) return;
  return {
    owner: member.asset.owner,
    positions: Float32Array.from(points),
    indices: Uint16Array.from(corners),
  };
}

const displayHash = (batches: readonly SiteBatch[], contacts: readonly ContactMember[]) =>
  fingerprint({
    batches: [
      ...batches,
      ...contacts.map(
        ({ owner, contact }): SiteBatch => ({
          material: "stone",
          positions: contact.positions,
          indices: contact.indices,
          normals: new Float32Array(0),
          colors: new Float32Array(0),
          parts: [
            { owner, part: "checked-contact", firstFace: 0, faceCount: contact.indices.length / 3 },
          ],
        }),
      ),
    ],
  });

/** @param field - Same retained signed field as the active resident window.
 * @param cell - Exact requested page. @param geometry - Worker's signed terrain.
 * @param max - Remaining ordinary page allowance. @param signal - Current lease.
 * @returns One small complete attributed companion group, not a second
 * renderer or signed-terrain substitute. */
export async function prepareCompanionPage(
  field: SiteFrontier,
  cell: Cell,
  geometry: SiteGeometry | undefined,
  max: number,
  signal: AbortSignal,
) {
  const projection = fields.get(field)?.projection,
    members = expectedCompanions(field, cell);
  if (!members.length) return;
  const live = () => !signal.aborted && !!projection && companionCurrent(projection);
  if (
    !geometry ||
    !live() ||
    !Number.isSafeInteger(max) ||
    max < 0 ||
    geometry.owners.length ||
    (field.growth?.plots(cell).length ?? 0) > 0
  )
    throw Error("Unverified page for saved companion");
  const original = buildFrontierBlock(field, cell, geometry.detail).geometry;
  if (!original || (await fingerprint(original)) !== (await fingerprint(geometry)) || !live())
    throw Error("Saved companion received a different signed page");
  const [x, z] = frontierOrigin(field.plan, cell),
    radius = (field.plan.cellSize * frontierSide) / 2;
  const display: SiteBatch[] = [],
    contacts: ContactMember[] = [];
  let drawBytes = 0,
    contactBytes = 0;
  for (const member of members) {
    const owner = member.asset.owner;
    let batches: readonly SiteBatch[], contact: SiteContactSource | undefined;
    if (member.native) {
      const world = member.asset.pose;
      const pose: LocalPose = {
        ...world,
        position: [world.position[0] - x, world.position[1], world.position[2] - z],
      };
      const asset = member.native[geometry.detail];
      if (canonicalJson(asset.construction) !== canonicalJson(member.asset.recipe.construction))
        throw Error("Saved companion SDK preparation changed");
      const draw = nativeGroundDraw(asset, owner, pose, max - drawBytes - contactBytes);
      contact = boxContacts(member, pose);
      if (
        !draw ||
        !contact ||
        [draw.bounds.min, draw.bounds.max].some(
          ([x, , z]) => Math.max(Math.abs(x), Math.abs(z)) >= radius,
        )
      )
        throw Error("Saved companion does not fit its certified page");
      batches = draw.batches;
    } else {
      const tier = member.indexed[geometry.detail];
      const min = -radius + field.plan.cellSize / 2,
        max = radius + field.plan.cellSize / 2;
      contact = { owner, ...tier.collision };
      batches = tier.batches;
      if (
        !batches.length ||
        !contact.indices.length ||
        batches.some((b) => b.parts.some((p) => p.owner !== owner)) ||
        [...batches, contact].some((m) =>
          m.positions.some((n, i) => !Number.isFinite(n) || (i % 3 !== 1 && (n < min || n > max))),
        )
      )
        throw Error("Indexed companion leaves its signed page");
    }
    display.push(...batches);
    contacts.push({ owner, contact });
    drawBytes += geometryBytes(batches);
    contactBytes += contact.positions.byteLength + contact.indices.byteLength;
  }
  const first = contacts[0],
    key = await displayHash(display, contacts);
  if (!first || !live() || drawBytes + contactBytes + key.length * 2 > max)
    throw Error("Saved companion page budget");
  const page: PreparedCompanionPage = Object.freeze({
    ...first,
    display: Object.freeze(display),
    contacts: Object.freeze(contacts),
    drawBytes: drawBytes + key.length * 2,
    contactBytes,
    async verify() {
      return live() && (await displayHash(display, contacts)) === key && live();
    },
  });
  certain.set(page, { field, original: geometry, live });
  return page;
}

/** @param page - Detached render preparation. @returns Whether the native
 * scene can trust this page's exact membership and original terrain. */
export function companionPageCurrent(
  page: PreparedCompanionPage,
  field: SiteFrontier,
  geometry: SiteGeometry,
) {
  const lock = certain.get(page);
  return !!lock && lock.field === field && lock.original === geometry && lock.live();
}
