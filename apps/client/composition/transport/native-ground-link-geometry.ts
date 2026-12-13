import { canonicalHash, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import { opposedSiteStubs } from "@scenurgy/settlement-pack/transport/literal-world";
import { measurePavementEnd } from "@scenurgy/settlement-pack/transport/pavement-end";
import {
  buildLiteralRoadTransition,
  verifyLiteralRoadTransition,
} from "@scenurgy/settlement-pack/transport/literal-transition";
import type { AssetBinding } from "@scenurgy/world";
import { sheetHashes } from "../../rendering/site/transport/streams";
import type { IndexedRoadTraffic } from "./grade-replay";
import type { NativeGroundLinkDemand } from "./native-ground-link-contract";
import { insideDryRoadWindow, measureNativeOverpass } from "./native-overpass-geometry";
import { nominateSitePavementEnd } from "./pavement-ends";

/** @param a - Exact lower Float32 rim in metres. @param b - Upper rim in metres.
 * @param axis - Shared cardinal travel axis. @param half - Required half width in metres.
 * @returns One surveying window, with no change of frame or rounding of old paving. */
function footprint(a: Vec3, b: Vec3, axis: 0 | 2, half: number) {
  return {
    x0: Math.min(a[0], b[0]) - (axis === 2 ? half : 0),
    x1: Math.max(a[0], b[0]) + (axis === 2 ? half : 0),
    z0: Math.min(a[2], b[2]) - (axis === 0 ? half : 0),
    z1: Math.max(a[2], b[2]) + (axis === 0 ? half : 0),
  };
}

/** @param source - Independently read original signed pavement, terrain and occupancy.
 * @param terrain - Original live binding. @param owner - Host-issued new route owner.
 * @param demand - Lower stub, upper crossing and steepness bound. @param signal - F11 lifetime.
 * @returns True static passage into the upper span, or no proposal. The crossing and approach
 * are one atomic write, while the lower stub and other road remain with the original owner. */
export async function measureNativeGroundLink(
  source: IndexedRoadTraffic,
  terrain: AssetBinding,
  owner: DurableId,
  demand: NativeGroundLinkDemand,
  signal: AbortSignal,
) {
  return joinEnd(source, terrain, owner, demand, signal);
}

type ExistingSpan = NonNullable<Awaited<ReturnType<typeof measureNativeOverpass>>>;

// Both editions must apply the same exact grade, surface, clearance and
// bearing tests. Only the private call below can share a just-measured
// crossing. No wire value, cached plan or sibling writer can supply it.
async function joinEnd(
  source: IndexedRoadTraffic,
  terrain: AssetBinding,
  owner: DurableId,
  demand: NativeGroundLinkDemand,
  signal: AbortSignal,
  target?: { readonly span: ExistingSpan; readonly side: -1 | 1 },
) {
  signal.throwIfAborted();
  const { terminal, gradePermille, ...crossingDemand } = demand;
  const { upperWidthMm, upperHeadroomMm, riseMm } = crossingDemand;
  const { plan, sheets, obstructions } = source;
  const nominated = nominateSitePavementEnd(
    plan,
    terminal,
    upperWidthMm,
    upperHeadroomMm,
    gradePermille,
  );
  if (!nominated) return;
  const { profile } = nominated;
  const end = measurePavementEnd(profile, sheets.path, sheets.ground, signal);
  if (end.kind !== "Measured") return;
  if (
    obstructions.some(({ span }) =>
      ([0, 1, 2] as const).every(
        (k) => span.min[k] < end.scope.max[k] && span.max[k] > end.scope.min[k],
      ),
    )
  )
    return;

  if (target && profile.outward !== -target.side) return;
  const crossing =
    target?.span ?? (await measureNativeOverpass(source, terrain, owner, crossingDemand, signal));
  if (!crossing) return;
  const { portal, parts } = crossing;
  const { rimM, bedM, axis, outward } = profile;
  if (axis !== portal.axis || bedM * 1000 !== portal.bedMm) return;
  const toMm = portal.along(-outward * portal.half, portal.bedMm + riseMm);
  const toM: Vec3 = [toMm[0] / 1000, toMm[1] / 1000, toMm[2] / 1000];
  const other = axis === 0 ? 2 : 0;
  if (rimM[other] !== toM[other] || (toM[axis] - rimM[axis]) * outward <= 0 || toM[1] <= rimM[1])
    return;

  // The dry map confirms this entire nominal scope is exposed, and actual
  // triangles independently prove no old pavement continues through it.
  // The first part can occupy the unpaved half of the retained terminal tile.
  const area = footprint(rimM, toM, axis, upperWidthMm / 2000);
  if (!insideDryRoadWindow(plan, area)) return;
  const top = toM[1] + upperHeadroomMm / 1000;
  if (
    obstructions.some(
      ({ span }) =>
        span.min[0] < area.x1 &&
        span.max[0] > area.x0 &&
        span.min[2] < area.z1 &&
        span.max[2] > area.z0 &&
        span.min[1] < top &&
        span.max[1] > bedM,
    )
  )
    return;

  const frame = terrain.frame;
  const request = {
    frame,
    owner: parseDurableId(
      owner +
        (target ? (target.side < 0 ? ":grounded-first" : ":grounded-last") : ":grounded-approach"),
      "",
    ),
    fromM: rimM,
    toMm,
    bedM,
    widthMm: upperWidthMm,
    gradePermille,
    headroomMm: upperHeadroomMm,
    profile: "flat-retained-grade/1",
  } as const;
  // No foreign indexed bodies were filtered out implicitly. The exhaustive
  // conservative occupancy checks just above leave none in this filled prism.
  // Pass the *whole* old pavement, not the cut excerpt, to catch any crossing
  // half-way up the incline. Both new deck and old road have their own proof.
  const survey = {
    from: { frame, id: terrain.owner, ...sheets.path },
    to: parts.deck,
    foundation: { frame, id: terrain.owner, ...sheets.ground },
    obstacles: [],
  };
  const result = buildLiteralRoadTransition(request, survey, signal);
  if (
    result.kind !== "Verified" ||
    verifyLiteralRoadTransition(request, survey, result.stock, signal).kind !== "Verified"
  )
    return;

  const fingerprint = await canonicalHash({
    policy: request.profile,
    upper: crossing.fingerprint,
    demand,
    endpoints: [rimM, toMm],
    pavement: await sheetHashes(end.pavement),
    soil: await sheetHashes(sheets.ground),
    approach: await sheetHashes(result.stock),
  });
  signal.throwIfAborted();
  return { parts: { ...parts, "grounded.approach": result.stock }, fingerprint };
}

/** @param source - The real retained plan and both indexed surface streams.
 * @param terrain - Live soil and pavement binding. @param owner - The single
 * host-issued through owner. @param demand - Hard physical limits for this crossing.
 * @param signal - Shared solve or verification lifetime.
 * @returns Two disjoint exact ground wedges and ONE witness span; there is
 * no grant for a disconnected partial upper road. Each end has to face
 * inward, and both verifiers have to reach opposite cuts of this same deck.
 * Positive run and full-width endpoint checks confine the wedges to opposite
 * half-spaces outside the span. Check every indexed vertex independently,
 * including the two separately checked feet inside their respective cuts. */
export async function measureNativeThroughLink(
  source: IndexedRoadTraffic,
  terrain: AssetBinding,
  owner: DurableId,
  demand: Omit<NativeGroundLinkDemand, "terminal">,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { gradePermille, ...crossing } = demand;
  const stubs = opposedSiteStubs(source.plan, demand.station, demand.lowerAxis);
  if (!stubs) return;
  const span = await measureNativeOverpass(source, terrain, owner, crossing, signal);
  if (!span) return;
  const approach = async (side: -1 | 1) => {
    const terminal = stubs[side < 0 ? 0 : 1];
    const verified = await joinEnd(
      source,
      terrain,
      owner,
      { ...crossing, gradePermille, terminal },
      signal,
      { span, side },
    );
    if (!verified) return;
    const part = verified.parts["grounded.approach"];
    const { axis, along, half, bedMm } = span.portal;
    const cut = along(side * half, bedMm)[axis] / 1000;
    for (const stream of ["geometry", "collision"] as const) {
      const grade = part[stream];
      for (const i of grade.indices)
        if (!(side * (Number(grade.positions[i * 3 + axis]) - cut) >= 0)) return;
      for (const member of Object.values(span.parts)) {
        const fixed = member[stream];
        for (const i of fixed.indices)
          if (!(side * (Number(fixed.positions[i * 3 + axis]) - cut) <= 0)) return;
      }
    }
    return { part, digest: verified.fingerprint };
  };
  const first = await approach(-1);
  if (!first) return;
  const last = await approach(1);
  if (!last) return;
  const fingerprint = await canonicalHash({
    policy: "two-ended-retained-grade/1",
    stubs,
    deck: span.fingerprint,
    first: first.digest,
    last: last.digest,
  });
  signal.throwIfAborted();
  return {
    parts: { ...span.parts, "grounded.first": first.part, "grounded.last": last.part },
    fingerprint,
  };
}
