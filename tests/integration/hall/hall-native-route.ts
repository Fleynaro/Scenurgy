import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { CapsuleSweepResult } from "../../../apps/client/physics/capsule-sweep";
import { nativeHallWalker } from "./hall-native-world";
import type { HallQueries, NativeHallScene } from "./hall-native-world";

/** Only a positively attributed Havok obstruction qualifies for the deliberately sealed fixture.
 * An out-of-coverage cast, malformed mesh or test exception is not the expected negative outcome. */
export class NativeHallObstruction extends Error {
  public constructor(
    readonly stage: string,
    readonly contact: Extract<CapsuleSweepResult, { readonly kind: "Blocked" }>,
  ) {
    super(
      `Hall capsule obstructed at ${stage} by ${contact.owner}; initial=${String(contact.initial)}`,
    );
  }
}

/** A native miss after a valid, covered segment. Unknown coverage or a wrong body cannot satisfy
 * a negative missing-support test: only a real physical gap at its expected height does. */
export class NativeHallGap extends Error {
  public constructor(
    readonly at: Vec3,
    readonly expectedOwner: DurableId,
  ) {
    super(`No native support from ${expectedOwner} at ${at.join(", ")}`);
  }
}

/** @param q - Native ray and full-volume cast against all three cold contact soups in one scene.
 * @param ids - The three public-command bindings, not names inferred from returned mesh order.
 * @param visitLanding - Optional continuation must return to the exact current capsule centre
 * before the existing reverse journey. All original stair and upper-space checks remain active.
 * @returns Measured rise sequence and independent native probe counts for the complete route.
 *
 * The reference stair's 16 rises and 15 goings are known independently of the route specialist.
 * Measured horizontal supports gate each movement. Testing only a centre ray, standing above a
 * synthetic ramp, or starting a new cast on the far side of every nosing could all hide a defect. */
export function traverseNativeHall(
  q: HallQueries,
  ids: NativeHallScene["ids"],
  visitLanding?: (centre: Vec3) => void,
) {
  const first = 3,
    going = 0.3125,
    authoredRise = 0.1875,
    z = -3.5;
  const landingSeam = 8.9375,
    upperX = 10.5,
    radius = nativeHallWalker.radiusM,
    halfHeight = nativeHallWalker.heightM / 2;
  // The probe is displaced vertically by 10mm to discriminate *obstruction* from legitimate
  // sole contact; separate native rays must still hit the named support at its finished height.
  const skin = 0.01;
  // A wide round-ended capsule resting halfway along these short treads would penetrate the next
  // riser. Plant the feet just inside each leading edge, where the capsule's round front clears
  // the next nosing; then lift by exactly the *measured* step before swinging forward. Every
  // vertical AND horizontal piece has a real shape cast, including the very first and last.
  const inset = 0.003;
  const rises: number[] = [];
  const route: Vec3[] = [];
  let supportRays = 0;
  let current: Vec3 = [-1, halfHeight + skin, 0];
  let casts = 0;

  const support = (x: number, y: number, z: number, owner: DurableId): number => {
    ++supportRays;
    // Start locally above the required tread rather than on the roof or upper storey. A ray
    // that only hits the lower floor through a missing step cannot match distance or ownership.
    const hit = q.ray([x, y + 0.075, z], [x, y - 0.08, z]);
    if (hit.kind === "Miss") throw new NativeHallGap([x, y, z], owner);
    if (hit.kind !== "Hit" || hit.owner !== owner)
      throw Error(
        `Missing native support at ${String(x)},${String(y)},${String(z)}; expected ${owner}, got ${JSON.stringify(hit)}`,
      );
    const level = hit.position[1] - q.floorM;
    if (Math.abs(level - y) > 1e-4 || hit.normal[1] < 0.99)
      throw Error(`Unsupported native step level/normal at x=${String(x)}: ${String(level)}`);
    return level;
  };
  const clear = (from: Vec3, to: Vec3, name: string) => {
    const result = q.sweep(from, to);
    if (result.kind === "Blocked") throw new NativeHallObstruction(name, result);
    if (result.kind !== "Clear")
      throw Error(`Uncertified native hall cast ${name}: ${result.reason}`);
    casts++;
  };
  const walk = (end: Vec3, name: string) => {
    // Retain the previous exact endpoint. The path is a continuous piecewise translation,
    // not a packet of isolated standing poses checked in unrelated local chambers.
    clear(current, end, name);
    route.push(current);
    current = end;
  };

  // The exterior apron and hall meet at the same elevation. The deliberately paired samples
  // straddle their seam; a foundation under the house cannot mask a missing exterior strip.
  for (const x of [-1, -0.02, 0.02, 1, 2])
    for (const lateral of [-radius, 0, radius])
      support(x, 0, lateral, x < 0 ? ids.apron : ids.hall);
  walk([2, halfHeight + skin, 0], "exterior through west doorway");
  for (const atZ of [-1, -2, z])
    for (const dx of [-radius, 0, radius]) support(2 + dx, 0, atZ, ids.hall);
  walk([2, halfHeight + skin, z], "turn towards lower landing");
  const baseX = first - going + inset;
  const previous = support(baseX, 0, z, ids.hall);
  walk([baseX, previous + halfHeight + skin, z], "plant on lower landing");

  let lastY = previous;
  for (let i = 0; i < 16; i++) {
    const x = first + i * going,
      expectedY = (i + 1) * authoredRise;
    // Three independent width probes at multiple X coordinates on EACH real tread (including
    // the long upper landing). A single point or hit on the adjacent lower slab cannot pass.
    for (const dx of [inset, going / 2, going - inset])
      for (const dz of [-radius, 0, radius]) support(x + dx, expectedY, z + dz, ids.stair);
    const measured = support(x + inset, expectedY, z, ids.stair);
    const rise = measured - lastY;
    if (rise < 0.15 || rise > nativeHallWalker.maxStepM)
      throw Error(`Native rise outside the approved step envelope: ${String(rise)}`);
    rises.push(rise);
    walk([current[0], measured + halfHeight + skin, z], `rise ${String(i + 1)}`);
    walk([x + inset, measured + halfHeight + skin, z], `tread ${String(i + 1)}`);
    lastY = measured;
  }
  for (const x of [8, landingSeam - 0.02, landingSeam + 0.02, upperX])
    for (const dz of [-radius, 0, radius])
      support(x, 3, z + dz, x < landingSeam ? ids.stair : ids.hall);
  walk([upperX, lastY + halfHeight + skin, z], "step-free upper seam");
  visitLanding?.(current);
  // An upper landing with no traversable room beyond it does not satisfy this route. Exercise
  // useful upper-floor space, then reverse every exact segment (horizontal return, then descent).
  for (const dz of [z + 1, z + 2, 0])
    for (const dx of [-radius, 0, radius]) support(upperX + dx, 3, dz, ids.hall);
  walk([upperX, lastY + halfHeight + skin, 0], "reach upstairs");
  const ascentCasts = casts;
  for (let i = route.length - 1; i >= 0; --i) {
    const next = route[i];
    if (!next) throw Error("Broken native traversal prefix");
    clear(current, next, `return ${String(i)}`);
    current = next;
  }
  return { rises, ascentCasts, returnCasts: casts - ascentCasts, supportRays };
}
