import { canonicalHash, type Vec3 } from "@scenurgy/contracts";
import { meshLimits, readFaces, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { AssetBinding, Proposal, WorldHead } from "@scenurgy/world";
import type { IndexedRoadTraffic } from "../grade-replay";
import { bindNativeConnection } from "../native-connect-stock";
import type { NativeOverpassDemand } from "../native-overpass-contract";
import { measureNativeOverpass } from "../native-overpass-geometry";
import { nativePortal, nativePortalOwner } from "./contract";

/** A complete traffic cut from the real native deck; both points are measured,
 * and the plane opens toward `outward`, not into this owner's stock. */
export interface StagedDeckCut {
  readonly center: Vec3;
  readonly edges: readonly [Vec3, Vec3];
  readonly axis: 0 | 2;
  readonly outward: -1 | 1;
  readonly headroomMm: number;
  readonly widthMm: number;
}
export type DeckEnd = "negative" | "positive";
type Rectangle = readonly [x0: number, z0: number, x1: number, z1: number];

/** @param mesh - One actual native/draw indexing of the owning slab.
 * @param cut - Exact half-millimetre frame after intentional boxing of the profile.
 * @param wearing - Only the deck, not separate bearings, must carry the full upward edge.
 * @returns True for one upward complete mating edge and all stock behind it.
 * A nearby but truncated contour or an unobserved protrusion is not a terminal. */
function observesEnd(mesh: RouteMesh, cut: StagedDeckCut, wearing: boolean) {
  const faces = readFaces(mesh, [0, 0, 0]);
  if (typeof faces === "string") return false;
  const edge = cut.edges.map((p) => p.map((n) => n * meshLimits.ticksPerMetre).join(","));
  const plane = cut.center[cut.axis] * meshLimits.ticksPerMetre;
  return (
    !faces.some(({ points }) => points.some((p) => (p[cut.axis] - plane) * cut.outward > 0)) &&
    (!wearing ||
      faces.filter(
        ({ normal, points }) =>
          normal[1] > 0 && edge.every((key) => points.some((p) => p.join(",") === key)),
      ).length === 1)
  );
}

/** @param a - One admitted draft's measured two traffic tiers.
 * @param b - Another owner. @returns True if footprints and protected traffic
 * windows retain at least 125 mm separation on some horizontal axis.
 * Strict disjointness is deliberately conservative in this initial edition;
 * an exact coincident plane is not also a free portal. */
export function disjointDecks(a: { clearance: Rectangle }, b: { clearance: Rectangle }) {
  const [l, n, r, s] = a.clearance,
    [ll, nn, rr, ss] = b.clearance;
  return r + 125 <= ll || rr + 125 <= l || s + 125 <= nn || ss + 125 <= n;
}

/**
 * @param head - The one captured source lock, never a fallback latest catalog.
 * @param pin - Installed stock content digest. @param intent - Canonical birth hash.
 * @param terrain - Unchanged authenticated ordinary Site. @param source - Both original indexed streams.
 * @param demand - Admitted physical parameters. @param signal - Shared read fence.
 * @param owner - Optional independently granted graph-role identity; standalone keeps its own.
 * @returns Actual supported deck, binding/event data and exact original free cuts, or no proposal.
 */
export async function buildStagedDeck(
  head: Pick<WorldHead, "catalog">,
  pin: string,
  intent: string,
  terrain: AssetBinding,
  source: IndexedRoadTraffic,
  demand: NativeOverpassDemand,
  signal: AbortSignal,
  owner = nativePortalOwner(intent),
) {
  const built = await measureNativeOverpass(source, terrain, owner, demand, signal);
  if (!built) return;
  const { along, half, axis, bedMm } = built.portal;
  const high = bedMm + demand.riseMm;
  const across = axis === 0 ? 2 : 0;
  const make = (outward: -1 | 1): StagedDeckCut => {
    const at = along(outward * half, high);
    const edge = (direction: -1 | 1): Vec3 => {
      const p: [number, number, number] = [...at];
      p[across] += direction * (demand.upperWidthMm / 2);
      return [p[0] / 1000, p[1] / 1000, p[2] / 1000];
    };
    return {
      center: [at[0] / 1000, at[1] / 1000, at[2] / 1000],
      edges: [edge(-1), edge(1)],
      outward,
      axis,
      headroomMm: demand.upperHeadroomMm,
      widthMm: demand.upperWidthMm,
    };
  };
  const cuts = { negative: make(-1), positive: make(1) } as const;
  if (
    Object.values(cuts).some((cut) =>
      Object.entries(built.parts).some(
        ([name, part]) =>
          !observesEnd(part.geometry, cut, name === "deck") ||
          !observesEnd(part.collision, cut, name === "deck"),
      ),
    )
  )
    return;
  const center = along(0, high);
  const reach = Math.max(half, demand.lowerWidthMm / 2);
  const width = Math.max(demand.upperWidthMm / 2, demand.lowerReachMm);
  const [x, z] = axis === 0 ? [reach, width] : [width, reach];
  const clearance: Rectangle = [center[0] - x, center[2] - z, center[0] + x, center[2] + z];
  const witness = await canonicalHash({
    policy: "independent-native-deck/1",
    stock: built.fingerprint,
    cuts,
    clearance,
  });
  // This receipt binds both actual seam cuts as well as the previously measured
  // two heights and support. Cold decoding must regenerate them, never trust metadata alone.
  const mesh = await bindNativeConnection(
    head,
    intent,
    pin,
    owner,
    built,
    {
      version: 1,
      source: terrain.owner,
      sourceRecipe: terrain.recipe.digest,
      demand,
      witness,
    },
    nativePortal,
  );
  const proposal: Proposal = {
    bindings: { [nativePortal.role]: owner },
    events: [
      { kind: "Entity.Genesis", entity: { id: owner, types: [nativePortal.type] } },
      { kind: "Asset.Bind", binding: mesh.asset },
    ],
  };
  return { ...mesh, owner, cuts, clearance, witness, proposal };
}
