import { rotateVector, type MotionQuat as Q, type MotionVec as V } from "@scenurgy/asset-sdk";
import {
  add,
  arc,
  axis,
  clamp,
  cross,
  dot,
  ease,
  inverse,
  length,
  multiply,
  rest,
  scale,
  slerp,
  sub,
  tangent,
  unit,
  zero,
} from "./geometry";
import { solveLinks, type Chain } from "./links";
import { twist } from "./twist";

/** Artist-set envelopes in radians, not clinical limits. Rotations refer to
 * the particular skeleton's measured shafts, not a world XYZ Euler chart. */
const limits = {
  clavicle: 0.25, // About 14° of shoulder girdle recruitment.
  elevation: 2.18, // About 125° from hanging; keep overhead targets out of reach.
  pronation: 1.4, // Same axial reserve as the generic motion solver.
  flexion: 0.65, // Palm bend about the knuckle row (37°).
  deviation: 0.32, // Sideways wrist bend (18°).
  extensionStop: 0.085, // Keep about 5° elbow flexion even near full extension.
  elbow: 2.57, // Do not fold the elbow past about 147°.
};

/** @param centre - Unit cone axis. @param desired - Unit request.
 * @param low - Minimum swing. @param high - Maximum swing. @returns The
 * nearest direction at an admissible bend. A parallel request has no unique
 * plane; choose a predictable perpendicular only at that singularity. */
function cone(centre: V, desired: V, low: number, high: number): V {
  const cos = clamp(dot(centre, desired), -1, 1);
  const angle = Math.acos(cos);
  if (angle >= low && angle <= high) return desired;
  const side = unit(sub(desired, scale(centre, cos)), tangent(centre));
  const a = clamp(angle, low, high);
  return add(scale(centre, Math.cos(a)), scale(side, Math.sin(a)));
}

const down: V = [0, -1, 0];

/** @param chain - Links of the *current* reach (the distal link can end at
 * the knuckle). @param goal - Shoulder-relative goal. @param pole - Preferred
 * elbow side. @param outward - Side preference if opposite directions tie.
 * @returns The nearest feasible elbow azimuth. The lower elbow is not a new
 * target: it is on the same exact sphere-intersection circle as the original.
 * Both lengths and the terminal point therefore remain unchanged. */
function supportedPole(chain: Chain, goal: V, pole: V, outward: V): V {
  const upper = length(chain.upper),
    lower = length(chain.lower);
  const direction = unit(goal, [0, 0, 1]);
  const closest = Math.hypot(
    upper - lower,
    2 * Math.sqrt(upper * lower) * Math.cos(chain.flex / 2),
  );
  const reach = clamp(length(goal), closest, upper + lower);
  const along = (reach + ((upper - lower) * (upper + lower)) / reach) / 2;
  const radius = Math.sqrt(Math.max(0, (upper - along) * (upper + along)));
  const projection = (v: V) => sub(v, scale(direction, dot(v, direction)));
  const lowerSide = projection(down);
  const projectionLength = length(lowerSide);
  if (radius * projectionLength < 1e-10) return pole;
  const mostLowered = scale(lowerSide, 1 / projectionLength);
  const preferred = unit(projection(pole), mostLowered);
  // Elbow = along * direction + radius * azimuth. Its vertical
  // projection must fit the shoulder's cone. Restrict the azimuth
  // rather than rotating an already solved chain off the requested rim.
  const boundary =
    (upper * Math.cos(limits.elevation) - along * dot(down, direction)) /
    (radius * projectionLength);
  if (dot(preferred, mostLowered) >= boundary) return pole;
  if (boundary >= 1) return mostLowered;
  const around = cross(direction, mostLowered);
  const sign = Math.sign(dot(preferred, around)) || Math.sign(dot(outward, around)) || 1;
  return add(
    scale(mostLowered, boundary),
    scale(around, sign * Math.sqrt(Math.max(0, 1 - boundary * boundary))),
  );
}

/** @param chain - Actual shoulder→elbow→wrist offsets in the shared bind frame.
 * @param collar - Clavicle→upper-arm offset. @param palm - Wrist→middle knuckle.
 * @param row - Little→index knuckle. @returns A two-pass reach with a
 * three-axis wrist model. Supports overhand and underhand reaches without
 * translating a bone, a hidden target snap, or a stateful previous sample. */
export function compileGrip(chain: Chain, collar: V, palm: V, row: V) {
  const shaft = unit(chain.lower, zero);
  const across = unit(collar, zero);
  const span = length(chain.upper) + length(chain.lower) + length(palm);
  // The captured sculpt's fingers are not in line with its forearm in bind.
  // Define a *straight* wrist before measuring the tilt of any new grip.
  const along = unit(palm, zero);
  const align = arc(along, shaft);
  const knuckles = rotateVector(row, align);
  const width = unit(sub(knuckles, scale(shaft, dot(knuckles, shaft))), tangent(shaft));
  const normal = cross(shaft, width);
  const straight = add(chain.lower, scale(shaft, length(palm)));
  const distal = unit(chain.upper, zero);
  const soften = (x: number, bound: number) => bound * Math.tanh(x / bound);
  /** @param request - Knuckle target relative to the rest shoulder, in torso metres.
   * @param preferred - Requested palm orientation in the same inertial basis.
   * @param pole - Elbow bend preference. @returns Parent-local joint deltas
   * and final knuckle miss (actor metres). The caller owns contact state. */
  return (request: V, preferred: Q, pole: V) => {
    // Near the chest, rotate the clavicle away from the request to
    // make room for the forearm; near full extension, protract instead.
    // Do not displace the shoulder down an arbitrary local axis.
    // Share the outer 27% of reach with the collarbone. Rotate its *real*
    // offset around the clavicle, never stretch a short actor to the wheel.
    const reachRatio = length(request) / span;
    const tight = 1 - ease((reachRatio - 0.3) / 0.16);
    const reach = Math.max(tight, ease((reachRatio - 0.71) / 0.27));
    const aim = tight ? unit(scale(request, -1), across) : unit(add(request, collar), across);
    const collarTurn = slerp(rest, arc(across, cone(across, aim, 0, limits.clavicle)), reach);
    const advance = sub(rotateVector(collar, collarTurn), collar);
    const goal = sub(request, advance);
    // Estimate the forearm basis with a straight hand, then resolve the
    // requested orientation relative to this basis, not to the vehicle.
    const initialChain = { ...chain, lower: straight };
    const first = solveLinks(initialChain, goal, supportedPole(initialChain, goal, pole, across));
    const initial = multiply(first.rotation, first.hinge);
    const desired = multiply(inverse(initial), preferred);
    const roll = soften(twist(multiply(desired, inverse(align)), shaft), limits.pronation);
    const spin = axis(shaft, roll);
    const direction = rotateVector(along, multiply(inverse(spin), desired));
    // Near a reversed palm, the exact request is anatomically impossible.
    // Keep both angle denominators positive to pass smoothly through the
    // back hemisphere rather than switching ±π at the crossover.
    const forward = Math.max(0.15, dot(direction, shaft));
    // At short reach the wheel tangent can actually push the wrist
    // *away* from the elbow bend, forcing the elbow to over-fold. Share
    // the last part of the bend with the palm. Its direction continues
    // the elbow arc, expressed in the local frame after pronation.
    const back = rotateVector(distal, inverse(multiply(first.hinge, spin)));
    const curl = unit(sub(scale(shaft, dot(back, shaft)), back), width);
    const help = 1 - ease((length(goal) / span - 0.305) / 0.16);
    const bend =
      (1 - help) * soften(-Math.atan2(dot(direction, normal), forward), limits.flexion) -
      help * limits.flexion * dot(curl, normal);
    const deviation =
      (1 - help) * soften(Math.atan2(dot(direction, width), forward), limits.deviation) +
      help * limits.deviation * dot(curl, width);
    const wrist = multiply(multiply(axis(normal, deviation), axis(width, bend)), align);
    // The distal virtual link is the exact sum of forearm and bounded
    // wrist→knuckle offsets. Solving to it once preserves both real lengths
    // and the same rim point despite changing the requested orientation.
    const virtual = add(chain.lower, rotateVector(palm, multiply(spin, wrist)));
    // Only the actual forearm, not the effective knuckle link, obeys
    // the elbow bound. A bent wrist may carry that virtual link beyond
    // it. The real bend is clamped in bind space directly below.
    const virtualBend = Math.acos(clamp(dot(shaft, unit(virtual, shaft)), -1, 1));
    const effective = {
      ...chain,
      flex: Math.min(Math.PI - 0.001, chain.flex + virtualBend),
      lower: virtual,
    };
    const solved = solveLinks(effective, goal, supportedPole(effective, goal, pole, across));
    const arm = rotateVector(distal, solved.rotation);
    const shoulder = multiply(arc(arm, cone(down, arm, 0, limits.elevation)), solved.rotation);
    // The virtual link is not the real elbow-to-wrist axis. Its shortest
    // arc can therefore contain a *hidden* forearm twist. Right-compose a
    // rotation around the virtual link, which fixes the knuckle exactly.
    // For q=(v,w) and h half this extra angle, requiring zero vector part
    // along the real shaft gives A cos(h) + B sin(h) = 0. The reprojected
    // elbow then has no axial component beyond the prescribed roll.
    const u = unit(virtual, shaft);
    const [x, y, z, w] = solved.hinge;
    const v: V = [x, y, z];
    const a = dot(v, shaft);
    const b = w * dot(u, shaft) + dot(cross(v, u), shaft);
    const correction = axis(u, 2 * Math.atan2(-a, b));
    const directionAtElbow = rotateVector(shaft, multiply(solved.hinge, correction));
    const admissible = cone(
      distal,
      directionAtElbow,
      limits.extensionStop,
      Math.min(chain.flex, limits.elbow),
    );
    const hinge = arc(shaft, admissible);
    const elbow = multiply(hinge, spin);
    const actual = add(
      rotateVector(chain.upper, shoulder),
      rotateVector(virtual, multiply(shoulder, hinge)),
    );
    const upper = multiply(inverse(collarTurn), shoulder);
    return {
      collar: collarTurn,
      upper,
      upperRoll: axis(distal, -0.5 * twist(upper, distal)),
      elbow,
      wrist,
      // The roll leaf only interpolates skin. It is not in the contact chain.
      roll: axis(shaft, -roll / 2),
      actual: add(advance, actual),
      residual: length(sub(actual, goal)),
    };
  };
}
