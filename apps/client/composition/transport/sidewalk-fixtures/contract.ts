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
import type { SiteStyle } from "@scenurgy/settlement-pack";
import {
  siteContext,
  siteFrame,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead } from "@scenurgy/world";
import type { SidewalkAddress } from "../sidewalk-receiver";
import type { ExtraDryVerge } from "../sidewalk-receiver/verge";

const namespace = "sidewalkfixtures";
export const placeSidewalkFixture = parseSymbol(namespace + ":occupy", "");
export const placeVergeFixture = parseSymbol(namespace + ":occupyVerge", "");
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

/** Distinct semantics: extra dry width beyond both unchanged commissioned
 * public walks. This version does not grant the historical on-pavement operation. */
export const sidewalkVergePack: SiteProviderPack = freezeData({
  namespace,
  version: "2.0.0",
  recipes: [],
  symbols: [
    {
      id: placeVergeFixture,
      kind: "operation",
      label: "Place static stock on a separate dry verge",
      signature: {
        args: [
          { kind: "entity" },
          text,
          scalar,
          scalar,
          text,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
          scalar,
        ],
        result: { kind: "boolean" },
      },
    },
  ],
  usage: {
    [placeVergeFixture]:
      "Reviewed after exact 1.2 measured walks. New role, signed zone + integer X,Z, paved side, clear width and headroom (mm), inset within the extra pad (mm), seed, extra verge width and gap outside the measured paving (mm). The ordinary signed road and both complete walkways remain unchanged. Explicitly scope the new band and both readback prisms.",
  },
});

/** Same semantic operands and survey, with capacity for independently
 * measured off-path footprints. No additional pavement or writer. */
export const sidewalkVergeGroupPack: SiteProviderPack = freezeData({
  ...sidewalkVergePack,
  version: "3.0.0",
  usage: {
    [placeVergeFixture]:
      "Reviewed measured verge roles. Up to six roles, at most three in a previously empty page with disjoint measured footprints. Both public walks and every access apron stay open; the whole group must fit the same page and survey budgets.",
  },
});

/** Exact opt-in for the already registered Site palette triple. The full
 * scoped command and independent reader bind a single existing promenade. */
export const sidewalkStyledVergeGroupPack: SiteProviderPack = freezeData({
  ...sidewalkVergeGroupPack,
  version: "4.0.0",
  usage: {
    [placeVergeFixture]:
      "One existing unambiguous signed promenade in scope and one hard site:palette(period, richness, hue). Every new role keeps its independent measured dry footprint. Up to six roles, at most three per previously empty page, with both entire public walks retained.",
  },
});

export type FixtureEdition = 1 | 2 | 3 | 4;
export const groupVergeEdition = (edition: FixtureEdition | undefined): edition is 3 | 4 =>
  edition === 3 || edition === 4;
export const fixtureRoleLimit = (edition: FixtureEdition) => (groupVergeEdition(edition) ? 6 : 2);
export const fixturePageLimit = (edition: FixtureEdition) => (groupVergeEdition(edition) ? 3 : 1);
export const vergeStyleOperation = "site:palette";

export interface FixturePlacement {
  readonly role: LocalId;
  readonly capability: string;
  readonly address: SidewalkAddress;
  readonly clearWidthMm: number;
  readonly headroomMm: number;
  readonly edgeInsetMm: number;
  readonly seed: number;
  readonly verge?: ExtraDryVerge;
}
export interface FixtureCommand {
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
  readonly placements: readonly FixturePlacement[];
  /** Hard explicit palette of one selected signed promenade; V4 only. */
  readonly style?: SiteStyle;
}

/** @param input - Unknown retained scalar. @param lo - Minimum. @param hi - Maximum.
 * @returns One admissible exact integer without implicit units or rounding. */
function integer(input: unknown, lo: number, hi: number): input is number {
  return typeof input === "number" && Number.isSafeInteger(input) && input >= lo && input <= hi;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function siteStyle(value: unknown): SiteStyle | undefined {
  if (!record(value) || Object.keys(value).length !== 3) return;
  const { period, richness, hue } = value;
  const scalar = (n: unknown, max: number): n is number =>
    typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;
  if (!scalar(period, 1) || !scalar(richness, 1) || !scalar(hue, 360)) return;
  return { period, richness, hue };
}

/** Read one literal Site palette already admitted by the common gateway.
 * An inherited, preferred or partial alternative is not this exact proof. */
export function readVergeStyle({
  expression,
  strength,
  inherited,
}: GenerationIR["constraints"][number]) {
  if (
    strength !== "hard" ||
    inherited ||
    expression.kind !== "call" ||
    expression.op !== vergeStyleOperation ||
    expression.args.length !== 3
  )
    return;
  const [period, richness, hue] = expression.args.map((term) =>
    term.kind === "literal" ? term.value : undefined,
  );
  return siteStyle({ period, richness, hue });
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

/** @param value - Declared metric window. @returns Bounded complete read
 * envelope, never implicitly extended to fit a failed placement. */
export function fixtureBounds(value: unknown): FixtureCommand["bounds"] | undefined {
  if (!record(value)) return;
  const min = point(value.min),
    max = point(value.max);
  if (
    !min ||
    !max ||
    !([0, 1, 2] as const).every(
      (axis) => min[axis] < max[axis] && max[axis] - min[axis] <= (axis === 1 ? 40 : 256),
    )
  )
    return;
  return { min, max };
}

export const signedFixtureZone = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/u.test(value);

type Clearance = Pick<FixturePlacement, "clearWidthMm" | "headroomMm" | "edgeInsetMm" | "verge">;
/** @param value - Hard unchanged clearances in integer millimetres.
 * @returns Exact shared receiver input, without an implied address or seed. */
export function fixtureClearance(value: unknown): Clearance | undefined {
  if (!record(value)) return;
  const { clearWidthMm, headroomMm, edgeInsetMm, verge } = value;
  if (
    !integer(clearWidthMm, 750, 3500) ||
    !integer(headroomMm, 1800, 3000) ||
    !integer(edgeInsetMm, 5, 600)
  )
    return;
  if (verge === undefined) return { clearWidthMm, headroomMm, edgeInsetMm };
  if (!record(verge) || !integer(verge.widthMm, 100, 2000) || !integer(verge.gapMm, 20, 600))
    return;
  return {
    clearWidthMm,
    headroomMm,
    edgeInsetMm,
    verge: { widthMm: verge.widthMm, gapMm: verge.gapMm },
  };
}

/** @param value - Portable or retained demand. @returns Only finite, strictly
 * bounded data. The normal gateway independently rejects unsupported structure. */
export function decodeFixtureCommand(
  value: unknown,
  edition: FixtureEdition = 1,
): FixtureCommand | undefined {
  if (
    !record(value) ||
    !Array.isArray(value.placements) ||
    value.placements.length < 1 ||
    value.placements.length > fixtureRoleLimit(edition)
  )
    return;
  const bounds = fixtureBounds(value.bounds);
  const style = edition === 4 ? siteStyle(value.style) : undefined;
  if (!bounds || (edition === 4 ? !style : value.style !== undefined)) return;
  const placements: FixturePlacement[] = [];
  for (const p of value.placements as readonly unknown[]) {
    if (!record(p) || !record(p.address)) return;
    const {
      address: { zone, at, side },
      seed,
    } = p;
    const clearance = fixtureClearance(p);
    if (
      !signedFixtureZone(zone) ||
      !Array.isArray(at) ||
      at.length !== 2 ||
      !(side === "negative" || side === "positive") ||
      !integer(at[0], -(2 ** 20), 2 ** 20) ||
      !integer(at[1], -(2 ** 20), 2 ** 20) ||
      !clearance ||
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
        ...clearance,
        seed,
      });
    } catch {
      return;
    }
  }
  if (
    placements.some((p) => p.verge !== undefined) &&
    placements.some((p) => p.verge === undefined)
  )
    return;
  if (
    edition === 4 &&
    placements.some((p) => !p.verge || p.address.zone !== placements[0]?.address.zone)
  )
    return;
  return { bounds, placements, ...(style && { style }) };
}

function styleClauseId(placements: readonly FixturePlacement[]) {
  let id = "verge.palette";
  for (let i = 1; placements.some(({ role }) => role === id); i++)
    id = "verge.palette." + String(i);
  return id;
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
    constraints: [
      ...input.placements.map(
        ({
          role,
          address: { zone, at, side },
          clearWidthMm,
          headroomMm,
          edgeInsetMm,
          seed,
          verge,
        }) =>
          author.require(
            role,
            verge ? placeVergeFixture : placeSidewalkFixture,
            author.ref(role),
            zone,
            ...at,
            side,
            clearWidthMm,
            headroomMm,
            edgeInsetMm,
            seed,
            ...(verge ? [verge.widthMm, verge.gapMm] : []),
          ),
      ),
      ...(input.style
        ? [
            author.require(
              styleClauseId(input.placements),
              vergeStyleOperation,
              input.style.period,
              input.style.richness,
              input.style.hue,
            ),
          ]
        : []),
    ],
  };
}

export const wantsSidewalkFixtures = (ir: GenerationIR) =>
  ir.constraints.some(
    ({ expression }) =>
      expression.kind === "call" &&
      [placeSidewalkFixture, placeVergeFixture].some((op) => op === expression.op),
  );

/** @param ir - Canonical request IR. @returns The bounded new-role selection;
 * fresh admission of its reconstruction is required before publication. */
export function readFixtureCommand(ir: GenerationIR, edition: FixtureEdition = 1) {
  if (
    ir.expectedRevision !== 1 ||
    ir.scope.frame !== siteFrame ||
    ir.entities.length + Number(edition === 4) !== ir.constraints.length
  )
    return;
  const placements: unknown[] = [];
  let style: SiteStyle | undefined;
  for (const condition of ir.constraints) {
    const { id, expression } = condition;
    if (expression.kind === "call" && expression.op === vergeStyleOperation) {
      if (edition !== 4 || style) return;
      style = readVergeStyle(condition);
      if (!style) return;
      continue;
    }
    if (
      expression.kind !== "call" ||
      (expression.op !== placeSidewalkFixture && expression.op !== placeVergeFixture)
    )
      return;
    const extra = expression.op === placeVergeFixture;
    const [target, ...fields] = expression.args;
    const role = ir.entities.find((r) => r.id === id && r.reuse === "new");
    if (
      !role ||
      target?.kind !== "role" ||
      target.ref !== id ||
      target.path.length ||
      fields.length !== (extra ? 10 : 8)
    )
      return;
    const [zone, x, z, side, clearWidthMm, headroomMm, edgeInsetMm, seed, widthMm, gapMm] =
      fields.map((a) => (a.kind === "literal" ? a.value : undefined));
    placements.push({
      role: id,
      capability: role.type,
      address: { zone, at: [x, z], side },
      clearWidthMm,
      headroomMm,
      edgeInsetMm,
      seed,
      ...(extra && { verge: { widthMm, gapMm } }),
    });
  }
  return decodeFixtureCommand({ bounds: ir.scope, placements, ...(style && { style }) }, edition);
}

/** @param hash - Canonical admitted intent. @param role - Independently requested body.
 * @returns A deterministic new owner, separate from the supporting Site. */
export const sidewalkFixtureOwner = (hash: string, role: LocalId) =>
  parseDurableId(namespace + ":" + hash + "." + role, "");
