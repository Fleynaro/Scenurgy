import {
  author,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
  type LocalId,
  type Vec3,
} from "@scenurgy/contracts";
import {
  siteContext,
  siteFrame,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import type { SidewalkAddress } from "../sidewalk-receiver";

const namespace = "sidewalkfixtures";
export const placeSidewalkFixture = parseSymbol(namespace + ":occupy", "");
const scalar = { kind: "number" } as const;
const text = { kind: "text" } as const;

export const sidewalkFixturePack: SiteProviderPack = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: placeSidewalkFixture,
      kind: "operation",
      label: "Place a dry static fixture on spare signed walkway stock",
      signature: {
        args: [{ kind: "entity" }, text, scalar, scalar, text, scalar, scalar, scalar, scalar],
        result: { kind: "boolean" },
      },
    },
  ],
  usage: {
    [placeSidewalkFixture]:
      "Reviewed follow-up to one signed promenade survey. For each new fixture role: zone, integer station X and Z, side negative or positive in the signed chart, clear width mm, headroom mm, outer-edge inset mm, and geometry seed. Scope must contain the measured fixture and protected passage. At most two roles on distinct unused pages; an explicitly commissioned clear sidewalk never gets narrower.",
  },
});

export interface FixturePlacement {
  readonly role: LocalId;
  readonly capability: string;
  readonly address: SidewalkAddress;
  readonly clearWidthMm: number;
  readonly headroomMm: number;
  readonly edgeInsetMm: number;
  readonly seed: number;
}
export interface FixtureCommand {
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
  readonly placements: readonly FixturePlacement[];
}

/** @param input - Unknown retained scalar. @param lo - Minimum. @param hi - Maximum.
 * @returns One admissible exact integer without implicit units or rounding. */
function integer(input: unknown, lo: number, hi: number): input is number {
  return typeof input === "number" && Number.isSafeInteger(input) && input >= lo && input <= hi;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function point(value: unknown): Vec3 | undefined {
  if (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (n: unknown) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 2 ** 24,
    )
  )
    return [Number(value[0]), Number(value[1]), Number(value[2])];
  return undefined;
}

/** @param value - Portable or retained demand. @returns Only finite, strictly
 * bounded data. The normal gateway independently rejects unsupported structure. */
export function decodeFixtureCommand(value: unknown): FixtureCommand | undefined {
  if (
    !record(value) ||
    !record(value.bounds) ||
    !Array.isArray(value.placements) ||
    value.placements.length < 1 ||
    value.placements.length > 2
  )
    return;
  const min = point(value.bounds.min),
    max = point(value.bounds.max);
  if (
    !min ||
    !max ||
    !([0, 1, 2] as const).every(
      (axis) => min[axis] < max[axis] && max[axis] - min[axis] <= (axis === 1 ? 40 : 256),
    )
  )
    return;
  const placements: FixturePlacement[] = [];
  for (const p of value.placements as readonly unknown[]) {
    if (!record(p) || !record(p.address)) return;
    const {
      address: { zone, at, side },
      clearWidthMm,
      headroomMm,
      edgeInsetMm,
      seed,
    } = p;
    if (
      typeof zone !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/u.test(zone) ||
      !Array.isArray(at) ||
      at.length !== 2 ||
      !(side === "negative" || side === "positive") ||
      !integer(at[0], -(2 ** 20), 2 ** 20) ||
      !integer(at[1], -(2 ** 20), 2 ** 20) ||
      !integer(clearWidthMm, 750, 3500) ||
      !integer(headroomMm, 1800, 3000) ||
      !integer(edgeInsetMm, 5, 600) ||
      !integer(seed, 0, 2 ** 31 - 1)
    )
      return;
    try {
      const role = parseLocalId(p.role, ""),
        capability = parseSymbol(p.capability, "");
      if (role.length > 48 || placements.some((r) => r.role === role)) return;
      placements.push({
        role,
        capability,
        address: { zone, at: [Number(at[0]), Number(at[1])], side },
        clearWidthMm,
        headroomMm,
        edgeInsetMm,
        seed,
      });
    } catch {
      return;
    }
  }
  return { bounds: { min, max }, placements };
}

/** @param head - Exact root to amend. @param commandId - Stable command ID.
 * @param input - Director's semantic roles and explicitly placed station scope.
 * @returns A normal reviewed World.Generate draft, not a grant. */
export function placeSidewalkFixtureDraft(
  head: WorldHead,
  commandId: DurableId,
  input: FixtureCommand,
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId,
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    seed: head.seed,
    expectedRevision: 1,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", ...input.bounds },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: input.placements.map(({ role, capability }) => ({
      id: role,
      type: capability,
      reuse: "new",
    })),
    constraints: input.placements.map(
      ({ role, address: { zone, at, side }, clearWidthMm, headroomMm, edgeInsetMm, seed }) =>
        author.require(
          role,
          placeSidewalkFixture,
          author.ref(role),
          zone,
          ...at,
          side,
          clearWidthMm,
          headroomMm,
          edgeInsetMm,
          seed,
        ),
    ),
  };
}

export const wantsSidewalkFixtures = (ir: GenerationIR) =>
  ir.constraints.some(
    ({ expression }) => expression.kind === "call" && expression.op === placeSidewalkFixture,
  );

/** @param ir - Canonical request IR. @returns The bounded new-role selection;
 * fresh admission of its reconstruction is required before publication. */
export function readFixtureCommand(ir: GenerationIR) {
  if (
    ir.expectedRevision !== 1 ||
    ir.scope.frame !== siteFrame ||
    ir.entities.length !== ir.constraints.length
  )
    return;
  const placements: unknown[] = [];
  for (const { id, expression } of ir.constraints) {
    if (expression.kind !== "call" || expression.op !== placeSidewalkFixture) return;
    const [target, ...fields] = expression.args;
    const role = ir.entities.find((r) => r.id === id && r.reuse === "new");
    if (
      !role ||
      target?.kind !== "role" ||
      target.ref !== id ||
      target.path.length ||
      fields.length !== 8
    )
      return;
    const [zone, x, z, side, clearWidthMm, headroomMm, edgeInsetMm, seed] = fields.map((a) =>
      a.kind === "literal" ? a.value : undefined,
    );
    placements.push({
      role: id,
      capability: role.type,
      address: { zone, at: [x, z], side },
      clearWidthMm,
      headroomMm,
      edgeInsetMm,
      seed,
    });
  }
  return decodeFixtureCommand({ bounds: ir.scope, placements });
}

/** @param hash - Canonical admitted intent. @param role - Independently requested body.
 * @returns A deterministic new owner, separate from the supporting Site. */
export const sidewalkFixtureOwner = (hash: string, role: LocalId) =>
  parseDurableId(namespace + ":" + hash + "." + role, "");
