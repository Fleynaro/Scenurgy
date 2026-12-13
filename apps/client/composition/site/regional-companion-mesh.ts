import { validatePreparedAsset, type GeometryBatch } from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { Cell, SiteBatch, SitePartRange } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { AssetBinding } from "@scenurgy/world";
import { geometryBytes } from "../../compute/site/packet";
import { nativeIndexedDraw } from "../transport/native-connect-stock";
import { roadDraws } from "../../rendering/site/transport/draws";
import type { SiteCompanionMember } from "./companion-read";
import type { restoreRegionalRaisedPair } from "./regional-pair";

type HorizontalAxis = 0 | 1;
type SignedPage = { readonly cell: Cell; readonly nativeMm: Cell };
type Indexed = NonNullable<SiteCompanionMember["indexed"]>;
type Vtx = {
  readonly p: Vec3;
  readonly n?: Vec3;
  readonly color?: readonly [number, number, number, number];
};
type Plane = { readonly axis: 0 | 2; readonly point: number; readonly sign: 1 | -1 };
type Turn = 0 | 1 | 2 | 3;
const turns: readonly ((x: number, z: number) => Cell)[] = [
  (x, z) => [x, z],
  (x, z) => [z, -x],
  (x, z) => [-x, -z],
  (x, z) => [-z, x],
];
const horizontal: readonly HorizontalAxis[] = [0, 1];
const maxScopeBytes = 1_800_000;

function triple(a: Float32Array, i: number): Vec3 {
  return [Number(a[i]), Number(a[i + 1]), Number(a[i + 2])];
}

/** Stable section from the original SDK faces. Both fragments evaluate the
 * intersection from the same ascending edge, including its normal and tint. */
function cross(a: Vtx, b: Vtx, plane: Plane): Vtx {
  const axis = plane.axis;
  const [left, right] = a.p[axis] < b.p[axis] ? [a, b] : [b, a];
  const t = (plane.point - left.p[axis]) / (right.p[axis] - left.p[axis]);
  const interp = (a: number, b: number) => a + (b - a) * t;
  const p: Vec3 = [
    axis === 0 ? plane.point : interp(left.p[0], right.p[0]),
    interp(left.p[1], right.p[1]),
    axis === 2 ? plane.point : interp(left.p[2], right.p[2]),
  ];
  const n =
    left.n &&
    right.n &&
    ([
      interp(left.n[0], right.n[0]),
      interp(left.n[1], right.n[1]),
      interp(left.n[2], right.n[2]),
    ] as const);
  const color =
    left.color &&
    right.color &&
    ([
      interp(left.color[0], right.color[0]),
      interp(left.color[1], right.color[1]),
      interp(left.color[2], right.color[2]),
      interp(left.color[3], right.color[3]),
    ] as const);
  return { p, ...(n && { n }), ...(color && { color }) };
}

/** Preserve the original winding; never add a collision wall at the internal cut. */
function slice(face: readonly Vtx[], plane: Plane) {
  const result: Vtx[] = [];
  let a = face[2];
  if (!a) throw Error("Missing native road triangle");
  for (const b of face) {
    const x = (a.p[plane.axis] - plane.point) * plane.sign,
      y = (b.p[plane.axis] - plane.point) * plane.sign;
    if ((x < 0 && y > 0) || (x > 0 && y < 0)) result.push(cross(a, b, plane));
    if (y >= 0) result.push(b);
    a = b;
  }
  return result;
}

const contactBytes = (mesh: RouteMesh) => mesh.positions.byteLength + mesh.indices.byteLength;
function ordered(n: number) {
  return n > 65535
    ? Uint32Array.from({ length: n }, (_, i) => i)
    : Uint16Array.from({ length: n }, (_, i) => i);
}

/** Split one original two-page road at its exact authorized terrain seam.
 * The output contains the original surface sections, disjoint in area, with
 * no floor or duplicated solid cap built at the internal cut. */
function sliceRoad(mesh: SiteBatch, plane: Plane, origin: Cell, target: Cell): SiteBatch;
function sliceRoad(mesh: RouteMesh, plane: Plane, origin: Cell, target: Cell): RouteMesh;
function sliceRoad(
  mesh: RouteMesh,
  plane: Plane,
  origin: Cell,
  target: Cell,
): SiteBatch | RouteMesh {
  const coords: number[] = [],
    normals: number[] = [],
    colors: number[] = [];
  const hasDraw = "parts" in mesh;
  // Inputs are only the previously checked, small native road, not arbitrary
  // enormous land or shell transforms.
  if (mesh.indices.length > 8192 || mesh.indices.length % 3)
    throw Error("Oversized road page fragment");
  const draw = hasDraw ? (mesh as SiteBatch) : undefined;
  const parts: SitePartRange[] = [];
  const runs = draw?.parts ?? [
    { owner: null, part: "contact", firstFace: 0, faceCount: mesh.indices.length / 3 },
  ];
  for (const run of runs) {
    const offset = coords.length / 9;
    for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
      const polygon = slice(
        [0, 1, 2].map((j): Vtx => {
          const id = Number(mesh.indices[i + j]);
          const p = triple(mesh.positions, 3 * id);
          if (!p.every(Number.isFinite)) throw Error("Missing road vertex");
          if (!draw) return { p };
          const c = 4 * id;
          return {
            p,
            n: triple(draw.normals, 3 * id),
            color: [
              Number(draw.colors[c]),
              Number(draw.colors[c + 1]),
              Number(draw.colors[c + 2]),
              Number(draw.colors[c + 3]),
            ],
          };
        }),
        plane,
      );
      const a = polygon[0];
      for (let k = 2; k < polygon.length; k++) {
        const b = polygon[k - 1],
          c = polygon[k];
        if (!a || !b || !c) throw Error("Missing clipped corner");
        for (const {
          p: [x, y, z],
          n,
          color,
        } of [a, b, c]) {
          coords.push(x + (origin[0] - target[0]) / 1000, y, z + (origin[1] - target[1]) / 1000);
          if (n) normals.push(...n);
          if (color) colors.push(...color);
        }
      }
    }
    const size = coords.length / 9 - offset;
    if (size) parts.push({ ...run, firstFace: offset, faceCount: size });
  }
  const positions = Float32Array.from(coords),
    indices = ordered(coords.length / 3);
  return draw
    ? {
        material: draw.material,
        positions,
        indices,
        parts,
        normals: Float32Array.from(normals),
        colors: Float32Array.from(colors),
      }
    : { positions, indices };
}

function seamKeys(meshes: readonly RouteMesh[], axis: 0 | 2, point: number) {
  const keys = new Set<string>();
  const other = axis === 0 ? 2 : 0;
  for (const mesh of meshes)
    for (const i of mesh.indices) {
      const p = triple(mesh.positions, 3 * i);
      if (p[axis] === point) keys.add([p[1], p[other]].join(":"));
    }
  return [...keys].sort().join("|");
}

function boundPose(asset: AssetBinding, origin: Cell, turn: Turn) {
  const {
    position: [x, y, z],
    rotation,
  } = asset.pose;
  const [a, b] = [origin[0] / 1000, origin[1] / 1000];
  const q = Math.SQRT1_2,
    expected = [
      [0, 0, 0, 1],
      [0, q, 0, q],
      [0, 1, 0, 0],
      [0, -q, 0, q],
    ][turn];
  return x === a && z === b && y === 0 && rotation.every((n, i) => n === expected?.[i]);
}

/** @param asset - Reverified durable Routes binding. @param draws - Already
 * validated optical stock and native LODs. @param contacts - Independent actual
 * indexed solids. @param origin - Exact source station origin in signed mm.
 * @param pitchMm - Proven signed station width. @param pages - Original
 * physically checked addresses, never a hull-derived list.
 * @returns One verified containing page, or two page-local fragments of
 * the same durable owner whose optical and solid seam sections coincide. */
export function regionalRoadCompanions(
  asset: AssetBinding,
  draws: readonly (readonly GeometryBatch[])[],
  contacts: readonly RouteMesh[],
  origin: Cell,
  pitchMm: number,
  pages: readonly SignedPage[],
): readonly SiteCompanionMember[] | undefined {
  if (
    !boundPose(asset, origin, 0) ||
    draws.length !== 2 ||
    contacts.length !== 2 ||
    (pages.length !== 1 && pages.length !== 2) ||
    !Number.isSafeInteger(pitchMm) ||
    pitchMm < 1000 ||
    pitchMm > 10000
  )
    return;
  const [a, b] = pages;
  if (!a) return;
  const slots = validatePreparedAsset(asset.recipe).construction.slots;
  // Reuse indexed PBR attribution across all scoped pages of each tier.
  const painted = draws.map(
    (tier) =>
      roadDraws(
        { members: tier.map((geometry) => ({ owner: asset.owner, geometry, slots })) },
        maxScopeBytes,
      ).batches,
  );
  const paint = (detail: number) => {
    const batch = painted[detail];
    if (!batch?.length) throw Error("Missing native road draw");
    return batch;
  };
  const forPage = (page: SignedPage, near: Indexed["near"], far: Indexed["far"]) => ({
    asset,
    cell: page.cell,
    indexed: { near, far },
    bytes:
      geometryBytes(near.batches) +
      geometryBytes(far.batches) +
      contactBytes(near.collision) +
      contactBytes(far.collision),
  });
  if (!b) {
    // A separately terminated owner already has a real measured end.
    // Rebase existing faces, not a clipped strip with an invented cap.
    const [first, second] = contacts;
    if (!first || !second) return;
    const near = posed(first, origin, a.nativeMm, 0);
    const far = first === second ? near : posed(second, origin, a.nativeMm, 0);
    return [
      forPage(
        a,
        { batches: paint(0).map((draw) => posed(draw, origin, a.nativeMm, 0)), collision: near },
        { batches: paint(1).map((draw) => posed(draw, origin, a.nativeMm, 0)), collision: far },
      ),
    ];
  }
  const along = horizontal.find((i) => b.cell[i] - a.cell[i] === 1);
  if (along === undefined || b.cell[1 - along] !== a.cell[1 - along]) return;
  const axis = along === 0 ? 0 : 2,
    step = pitchMm * frontierSide;
  if (b.nativeMm[along] - a.nativeMm[along] !== step) return;
  // Fixture frontiers are signed by the lower station-centre quad, not
  // by the visual block centre. Subtract in integer mm before floats.
  const cut = a.nativeMm[along] + (step + pitchMm) / 2;
  if (!Number.isSafeInteger(cut)) return;
  const point = (cut - origin[along]) / 1000,
    low = (cut - a.nativeMm[along]) / 1000,
    high = (cut - b.nativeMm[along]) / 1000;
  const fragments = [a, b].map((page, index) => {
    const read = (detail: number) => {
      const collision = contacts[detail];
      if (!collision) throw Error("Missing actual road contact");
      const plane: Plane = { axis, point, sign: index === 0 ? -1 : 1 };
      const batches = paint(detail)
        .map((mesh) => sliceRoad(mesh, plane, origin, page.nativeMm))
        .filter((m) => m.indices.length > 0);
      return { batches, collision: sliceRoad(collision, plane, origin, page.nativeMm) };
    };
    return forPage(page, read(0), read(1));
  });
  const [lo, hi] = fragments;
  if (!lo || !hi) return;
  for (const tier of ["near", "far"] as const) {
    const l = lo.indexed[tier],
      r = hi.indexed[tier];
    const draw = seamKeys(l.batches, axis, low),
      solid = seamKeys([l.collision], axis, low);
    if (
      !draw ||
      !solid ||
      draw !== seamKeys(r.batches, axis, high) ||
      solid !== seamKeys([r.collision], axis, high)
    )
      return;
  }
  return fragments;
}

function posed<T extends RouteMesh>(m: T, origin: Cell, target: Cell, turn: Turn) {
  const project = turns[turn];
  if (!project) throw Error("Unknown authored stock yaw");
  const positions = new Float32Array(m.positions.length);
  const normals = "normals" in m ? new Float32Array(m.positions.length) : undefined;
  for (let i = 0; i < m.positions.length; i += 3) {
    const [x, y, z] = triple(m.positions, i);
    const [a, b] = project(x, z);
    positions.set([a + (origin[0] - target[0]) / 1000, y, b + (origin[1] - target[1]) / 1000], i);
    if (normals) {
      const q = triple((m as T & SiteBatch).normals, i),
        [dx, dz] = project(q[0], q[2]);
      normals.set([dx, q[1], dz], i);
    }
  }
  return { ...m, positions, ...(normals && { normals }) };
}

function combined(meshes: readonly RouteMesh[]) {
  const positions = new Float32Array(meshes.reduce((n, m) => n + m.positions.length, 0));
  const indices = new Uint32Array(meshes.reduce((n, m) => n + m.indices.length, 0));
  let p = 0,
    k = 0;
  for (const m of meshes) {
    for (const i of m.indices) indices[k++] = i + p / 3;
    positions.set(m.positions, p);
    p += m.positions.length;
  }
  return { positions, indices };
}

interface HomeTier {
  readonly geometry: { readonly batches: readonly SiteBatch[] };
  readonly contact: RouteMesh;
  readonly join: { readonly geometry: RouteMesh; readonly collision: RouteMesh };
}

/** Retain the actual attributed dwelling draws, its independently cooked
 * contact, thin two-end apron and optional approved retaining plate on the
 * one selected signed page. */
export function regionalHomeCompanion(
  asset: AssetBinding,
  near: HomeTier,
  far: HomeTier,
  origin: Cell,
  turn: Turn,
  page: SignedPage,
  foundation?: HomeTier["join"],
): SiteCompanionMember | undefined {
  if (!boundPose(asset, origin, turn)) return;
  const slots = validatePreparedAsset(asset.recipe).construction.slots;
  const stone = (id: string) =>
    slots.find((s) => s.id === id && s.substance === "site:stone" && s.optical.kind === "opaque");
  const slab = stone("threshold-link"),
    bearing = stone("retaining-foundation");
  if (!slab || (bearing !== undefined) !== (foundation !== undefined)) return;
  const component = (
    part: LocalId,
    geometry: RouteMesh,
    tint: readonly [number, number, number, number],
  ): SiteBatch => {
    const native = nativeIndexedDraw(part, geometry);
    const shade = new Float32Array((native.positions.length / 3) * 4);
    for (let i = 0; i < shade.length; i += 4) shade.set(tint, i);
    return {
      positions: native.positions,
      normals: native.normals,
      colors: shade,
      indices: native.indices,
      material: "stone",
      parts: [{ owner: asset.owner, part, firstFace: 0, faceCount: native.indices.length / 3 }],
    };
  };
  const get = (value: HomeTier): Indexed["near"] => {
    const batches = [
      ...value.geometry.batches.map((m) => ({
        ...m,
        parts: m.parts.map((p) => ({ ...p, owner: asset.owner })),
      })),
      component(slab.part, value.join.geometry, [0.31, 0.295, 0.26, 1]),
      ...(bearing && foundation
        ? [component(bearing.part, foundation.geometry, [0.34, 0.33, 0.31, 1])]
        : []),
    ].map((m) => posed(m, origin, page.nativeMm, turn));
    const collision = posed(
      combined([
        value.contact,
        value.join.collision,
        ...(foundation ? [foundation.collision] : []),
      ]),
      origin,
      page.nativeMm,
      turn,
    );
    return { batches, collision };
  };
  const indexed = { near: get(near), far: get(far) };
  const bytes =
    geometryBytes(indexed.near.batches) +
    geometryBytes(indexed.far.batches) +
    contactBytes(indexed.near.collision) +
    contactBytes(indexed.far.collision);
  return bytes > maxScopeBytes ? undefined : { asset, cell: page.cell, bytes, indexed };
}

type RetainedPair = NonNullable<Awaited<ReturnType<typeof restoreRegionalRaisedPair>>>;

/** Each already accepted native pair is projected using exact signed page
 * addresses and the existing seam compiler. Never derive a page/owner from
 * the camera, construction bounds or fragment count. */
export function regionalRaisedPairCompanions(pair: RetainedPair) {
  const { display, native } = pair;
  if (!native.retaining || !pair.levels) return;
  const containingPage = display.pages.find(({ cell }) =>
    cell.every((n, axis) => n === display.lotPage[axis]),
  );
  if (!containingPage || containingPage.nativeMm.some((n, axis) => n !== display.lotPageMm[axis]))
    return;
  const road = regionalRoadCompanions(
    pair.asset,
    pair.levels,
    display.contacts,
    display.originMm,
    display.pitchMm,
    display.pages,
  );
  const home = regionalHomeCompanion(
    pair.dwelling.asset,
    native.near,
    native.far,
    native.originMm,
    native.turn,
    containingPage,
    native.retaining.plate,
  );
  return road && home ? [...road, home] : undefined;
}
