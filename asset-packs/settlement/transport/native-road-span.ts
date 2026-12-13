import { canonicalHash } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { buildBridge } from "@scenurgy/routes-pack/bridges";
import { buildRoadway, roadSection, roadSettings } from "@scenurgy/routes-pack/roadway";
import type { RoadEdits } from "@scenurgy/routes-pack/roadway";
import type { Point } from "@scenurgy/routes-pack/core";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { RampLayer } from "@scenurgy/generation/routes/ramp";
import { verifyDistrictTerminals } from "./terminal-joins";
import type { RetainedRoadTerminal, TerminalEvidence } from "./terminal-joins";

/** Two terminal leases already read by a trusted host from one signed survey.
 * No rendering, geometry claims or provider paths come from director JSON. */
export interface NativeRoadSpan {
  /** Distinct root-owned ID for this candidate lane. */
  readonly owner: DurableId;
  readonly frame: DurableId;
  readonly snapshot: string;
  readonly from: RetainedRoadTerminal;
  readonly to: RetainedRoadTerminal;
  /** Required clear vehicle strip, including its shoulders, in millimetres. */
  readonly widthMm: number;
  readonly headroomMm: number;
  readonly traffic: "forward" | "both";
  readonly section?: RoadEdits;
  readonly lod: 0 | 1 | 2;
}

type Native = Awaited<ReturnType<typeof buildRoadway>>;
export type NativeRoadProposal =
  | {
      readonly kind: "Verified";
      /** The actual Routes buffers in provider-local metres (the source for rendering). */
      readonly native: Native;
      /** Rebased real visible and contact streams, both measured independently. */
      readonly layer: RampLayer;
      /** Local-to-survey pose; cardinal order follows right-handed +Z travel. */
      readonly placement: { readonly at: Point; readonly yawDegrees: number };
      /** Look-up fingerprint; not a publish grant, save recipe or load rating. */
      readonly digest: string;
      readonly evidence: Extract<TerminalEvidence, { kind: "Verified" }>;
    }
  | { readonly kind: "Rejected"; readonly reason: "Scope" | "Profile" | "Budget" }
  | {
      readonly kind: "Rejected";
      readonly reason: "Physical";
      readonly evidence: Extract<TerminalEvidence, { kind: "Rejected" }>;
    };

const digestPattern = /^[0-9a-f]{64}$/u;
// The signed verifier closes exact bounded lanes. Prevent a far-route request
// spending a full gallery build before discovering it crosses that boundary.
const maxRunMm = 64000;
const maxWidthMm = 16000;
const maxFaces = 4096;

/** @param views - One plane's actual visible batches from the Routes builder.
 * @param transform - Required exact cardinal transplant in metres. @returns
 * The same indexed shape in the survey frame with no triangle filtering.
 * Road furniture and decorative mesh protrusions may therefore prevent proof. */
function toVisible(
  views: readonly Native["meshes"][number][],
  transform: (p: Point) => Point,
): RouteMesh | undefined {
  const vertices = views.reduce((n, batch) => n + batch.positions.length / 3, 0),
    entries = views.reduce((n, batch) => n + batch.indices.length, 0);
  if (vertices > 8192 || entries > 3 * maxFaces) return;
  const positions = new Float32Array(3 * vertices),
    indices = new Uint16Array(entries);
  let vertex = 0,
    face = 0;
  for (const view of views) {
    for (let i = 0; i < view.positions.length; i += 3) {
      const p: Point = [
        view.positions[i] ?? NaN,
        view.positions[i + 1] ?? NaN,
        view.positions[i + 2] ?? NaN,
      ];
      positions.set(transform(p), vertex * 3 + i);
    }
    for (const index of view.indices) indices[face++] = vertex + index;
    vertex += view.positions.length / 3;
  }
  return { positions, indices };
}

/** @param soup - The builder's separately authored, ordered static contact triangles.
 * @param transform - Exact cardinal rebase shared with visible indexed data.
 * @returns An independently packed mesh. Never derive collision from the display draw. */
function toCollision(soup: Float32Array, transform: (p: Point) => Point): RouteMesh | undefined {
  if (soup.length % 9 || soup.length > 3 * 8192 || soup.length / 9 > maxFaces) return;
  const positions = new Float32Array(soup.length),
    indices = new Uint16Array(soup.length / 3);
  for (let i = 0; i < soup.length; i += 3) {
    positions.set(transform([soup[i] ?? NaN, soup[i + 1] ?? NaN, soup[i + 2] ?? NaN]), i);
    indices[i / 3] = i / 3;
  }
  return { positions, indices };
}

/** @param t - One authenticated, already scoped terminal before yielding.
 * @returns An owned bounded snapshot or an invalid/excessive source. A caller's
 * render transfer or a pending retry cannot alter which old faces were measured. */
function retainTerminal(t: RetainedRoadTerminal): RetainedRoadTerminal | undefined {
  const copy = (mesh: RouteMesh): RouteMesh | undefined => {
    if (
      !(mesh.positions instanceof Float32Array) ||
      !(mesh.indices instanceof Uint16Array || mesh.indices instanceof Uint32Array) ||
      !(mesh.positions.buffer instanceof ArrayBuffer) ||
      !(mesh.indices.buffer instanceof ArrayBuffer) ||
      mesh.positions.length > 8192 * 3 ||
      mesh.indices.length > maxFaces * 3
    )
      return;
    return { positions: mesh.positions.slice(), indices: mesh.indices.slice() };
  };
  const geometry = copy(t.mesh.geometry),
    collision = copy(t.mesh.collision);
  if (!geometry || !collision) return;
  return {
    ...t,
    stop: { id: t.stop.id, atMm: [...t.stop.atMm] },
    anchor: { id: t.anchor.id, atMm: [...t.anchor.atMm] },
    mesh: { frame: t.mesh.frame, geometry, collision },
  };
}

interface NativeStrip {
  /** Exact frame coordinates of the roadway's finished surface, in millimetres. */
  readonly fromMm: Vec3;
  readonly toMm: Vec3;
  readonly frame: DurableId;
  readonly widthMm: number;
  readonly lod: 0 | 1 | 2;
  readonly section?: RoadEdits;
}

/** @param input - Requested level strip. @param signal - Preparation fence.
 * @returns The independent Routes streams, without any land approval. */
export function materializeNativeRoadStrip(input: NativeStrip, signal?: AbortSignal) {
  return materializeRoadway(input, "level", signal);
}

/** @param input - Straight constant-grade strip with an explicitly vertical depth.
 * @param signal - Preparation fence. @returns The independent Routes streams.
 * The typed slope and exact cut do not certify any adjoining span, bearing, or grant. */
export function materializeNativeRoadRamp(input: NativeStrip, signal?: AbortSignal) {
  return materializeRoadway(input, "vertical-planar", signal);
}

/** @param input - Builder-local section. @param profile - Exact physical sweep convention.
 * @param signal - Preparation fence. @returns A real independent render/contact pair,
 * or the local metric or budget refusal. No external owner is read or mutated. */
async function materializeRoadway(
  input: NativeStrip,
  profile: "level" | "vertical-planar",
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const { fromMm: a, toMm: b, frame, widthMm, lod } = input;
  const alongX = a[0] !== b[0] && a[2] === b[2],
    alongZ = a[2] !== b[2] && a[0] === b[0],
    axis = alongX ? 0 : 2,
    run = b[axis] - a[axis],
    rise = b[1] - a[1];
  if (
    (!alongX && !alongZ) ||
    (profile === "level" ? rise !== 0 : rise === 0) ||
    ![...a, ...b].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= maxRunMm) ||
    !Number.isSafeInteger(widthMm) ||
    widthMm < 1800 ||
    widthMm > maxWidthMm ||
    Math.abs(run) < 2000 ||
    Math.abs(run) > maxRunMm ||
    ![0, 1, 2].includes(lod)
  )
    return { kind: "Rejected", reason: "Profile" } as const;
  const at: Point = [a[0] / 1000, a[1] / 1000, a[2] / 1000],
    sign = run < 0 ? -1 : 1;
  const transform = ([x, y, z]: Point): Point =>
    alongX
      ? [at[0] + sign * z, at[1] + y, at[2] - sign * x]
      : [at[0] + sign * x, at[1] + y, at[2] + sign * z];
  const placement = { at, yawDegrees: alongX ? sign * 90 : sign < 0 ? 180 : 0 };

  let settings: ReturnType<typeof roadSettings>;
  try {
    // This host's current physical proof is a single undecorated full-width
    // travel strip. Explicit edits are retained; independent geometry will
    // refuse if physical/visible claims or the fixed-lattice profile fail.
    const usable = widthMm / 1000 - 2 * (input.section?.shoulder ?? 0);
    const lanes = input.section?.lanes ?? Math.ceil(usable / 6);
    settings = roadSettings({
      lanes,
      laneWidth: usable / lanes,
      shoulder: 0,
      thickness: 0.25,
      walkLeft: 0,
      walkRight: 0,
      stripe: 0,
      edgeLine: 0,
      doubleLine: 0,
      reflectorPitch: 0,
      crackDensity: 0,
      ...input.section,
    });
  } catch (error) {
    if (error instanceof RangeError) return { kind: "Rejected", reason: "Profile" } as const;
    throw error;
  }
  const section = roadSection(settings);
  if (section.width * 1000 !== widthMm || settings.walkLeft || settings.walkRight)
    return { kind: "Rejected", reason: "Profile" } as const;
  let native: Native;
  try {
    // Compute at origin in +Z before exact sign/swizzle. Passing 90° through
    // trigonometry would perturb an unchanged retained edge in Float32.
    native = await buildRoadway(
      { length: Math.abs(run) / 1000, ...(rise && { rise: rise / 1000 }) },
      settings,
      lod,
      signal,
      profile === "vertical-planar" ? profile : undefined,
    );
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof RangeError) return { kind: "Rejected", reason: "Profile" } as const;
    throw error;
  }
  const geometry = toVisible(native.meshes, transform),
    collision = toCollision(native.contact, transform);
  if (!geometry || !collision) return { kind: "Rejected", reason: "Budget" } as const;
  const layer: RampLayer = { frame, geometry, collision };
  return { kind: "Built" as const, native, layer, placement, gradeLimit: settings.gradeLimit };
}

/** Materialize native Routes slab construction at two exact deck-top ports.
 * No wet support or occupancy comes from this mesh/recipe. This provider has
 * no permission to manufacture piers over an unobserved submerged bed. */
export async function materializeNativeBridgeDeck(
  input: {
    readonly fromMm: Vec3;
    readonly toMm: Vec3;
    readonly frame: DurableId;
    readonly widthMm: number;
    readonly depthMm: number;
  },
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const { fromMm: a, toMm: b, frame, widthMm, depthMm } = input;
  const alongX = a[0] !== b[0] && a[2] === b[2],
    alongZ = a[2] !== b[2] && a[0] === b[0],
    axis = alongX ? 0 : 2,
    run = b[axis] - a[axis];
  if (
    (!alongX && !alongZ) ||
    a[1] !== b[1] ||
    ![...a, ...b].every(
      (n) => Number.isSafeInteger(n) && n % 125 === 0 && Math.abs(n) <= maxRunMm,
    ) ||
    !Number.isSafeInteger(widthMm) ||
    widthMm % 250 ||
    widthMm < 2000 ||
    widthMm > 4000 ||
    !Number.isSafeInteger(depthMm) ||
    depthMm % 125 ||
    depthMm < 250 ||
    depthMm > 1000 ||
    Math.abs(run) < 2000 ||
    Math.abs(run) > maxRunMm
  )
    return { kind: "Rejected", reason: "Profile" } as const;
  const at: Point = [a[0] / 1000, a[1] / 1000, a[2] / 1000],
    sign = Math.sign(run);
  // Cardinal sign/swizzle leaves both old Float32 cut coordinates unchanged.
  const world = ([x, y, z]: Point): Point =>
    alongX
      ? [at[0] + sign * z, at[1] + y, at[2] - sign * x]
      : [at[0] + sign * x, at[1] + y, at[2] + sign * z];
  let native: Awaited<ReturnType<typeof buildBridge>>;
  try {
    native = await buildBridge(
      { length: Math.abs(run) / 1000 },
      widthMm / 1000,
      {
        depth: depthMm / 1000,
        piers: 0,
        railHeight: 0,
        railRows: 0,
        girderDepth: 0,
        girderCount: 0,
      },
      0,
      signal,
    );
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof RangeError) return { kind: "Rejected", reason: "Profile" } as const;
    throw error;
  }
  if (
    native.supports.length ||
    native.ports.length !== 2 ||
    !native.ports.every(
      ({ center, width }, i) =>
        width * 1000 === widthMm &&
        world(center).every((v, k) => v * 1000 === (i === 0 ? a : b)[k]),
    )
  )
    return { kind: "Rejected", reason: "Profile" } as const;
  const geometry = toVisible(native.meshes, world),
    collision = toCollision(native.contact, world);
  if (!geometry || !collision) return { kind: "Rejected", reason: "Budget" } as const;
  return { kind: "Built" as const, native, layer: { frame, geometry, collision } };
}

/** Materialize an independently installed Routes course between retained same-level
 * cardinal terminals. Check both streams and required directions with the original
 * signed transport verifier. No registration of new World authority, support under
 * the connector away from its landing edges, or widening of an old road is implied.
 * Explicit low-level edits are never silently clamped: an unsupported strip refuses.
 * @param input - Requested fit and two host-authenticated terminal leases.
 * @param signal - Cancellation fence for the owning preparation request. */
export async function proposeNativeRoadSpan(
  input: NativeRoadSpan,
  signal?: AbortSignal,
): Promise<NativeRoadProposal> {
  signal?.throwIfAborted();
  const { frame, owner, snapshot, widthMm, headroomMm, traffic, lod } = input;
  const { from: first, to: last } = input;
  if (
    !frame ||
    !owner ||
    !digestPattern.test(snapshot) ||
    ![first, last].every(
      (p) => p.snapshot === snapshot && p.mesh.frame === frame && digestPattern.test(p.source),
    ) ||
    first.owner === last.owner ||
    first.stop.id === last.stop.id
  )
    return { kind: "Rejected", reason: "Scope" };
  if (
    !Number.isSafeInteger(headroomMm) ||
    headroomMm < 1000 ||
    headroomMm > maxWidthMm ||
    !["forward", "both"].includes(traffic)
  )
    return { kind: "Rejected", reason: "Profile" };
  // Retain both old source buffers before the new fabricator can yield.
  const from = retainTerminal(first),
    to = retainTerminal(last);
  if (!from || !to) return { kind: "Rejected", reason: "Budget" };
  const built = await materializeNativeRoadStrip(
    {
      fromMm: from.stop.atMm,
      toMm: to.stop.atMm,
      frame,
      widthMm,
      lod,
      ...(input.section && { section: input.section }),
    },
    signal,
  );
  if (built.kind === "Rejected") return built;
  const { native, layer, placement, gradeLimit } = built;
  const evidence = verifyDistrictTerminals(
    {
      frame,
      widthMm,
      headroomMm,
      gradePermille: Math.floor(gradeLimit * 1000),
      stops: [from.stop, to.stop],
      links: [
        { id: owner, from: from.stop.id, to: to.stop.id, mode: "level", traffic, mesh: layer },
      ],
      required: [],
    },
    snapshot,
    [from, to],
    traffic === "both"
      ? [
          { from: from.id, to: to.id },
          { from: to.id, to: from.id },
        ]
      : [{ from: from.id, to: to.id }],
    signal,
  );
  if (evidence.kind !== "Verified") return { kind: "Rejected", reason: "Physical", evidence };
  const digest = await canonicalHash({
    version: "routes:measured-native-span/v1",
    scope: { snapshot, owner, frame, lod, widthMm, headroomMm, traffic, placement },
    terminals: [from, to].map((p) => ({ owner: p.owner, source: p.source, stop: p.stop })),
    native: native.recipe.digest,
  });
  signal?.throwIfAborted();
  return { kind: "Verified", native, layer, placement, digest, evidence };
}
