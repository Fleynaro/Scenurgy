import { rotateVector, type AssetRig, type MotionVec as V } from "@scenurgy/asset-sdk";
import {
  add,
  clamp,
  euler,
  inverse,
  length,
  multiply,
  rest,
  scale,
  sub,
} from "../kinematics/geometry";
import { solveLinks } from "../kinematics/links";
import { integral } from "../synthesis/signals";
import type { Stride } from "./score";

const turn = 2 * Math.PI;

/** @param rig - Parent-first, parallel bind frames (+X left, +Y up, +Z forward).
 * @param paired - Fore/hind pairs have a separate flat pastern; a single
 * pair bends at the backward hock and ends directly at its foot.
 * @returns Immutable rest lengths and joint names. Bind measurements, not
 * species or preset names, determine stride length and body response. */
function measure(rig: AssetRig, paired: boolean) {
  const joints = new Map(rig.joints.map((joint) => [joint.id, joint]));
  /** @param id - Required role. @returns Rest point in metres. */
  function at(id: string) {
    const joint = joints.get(id);
    if (!joint) throw Error("Missing gait joint " + id);
    return joint.at;
  }
  const trunk = at("root");
  const legs = (
    paired ? ["leftFore", "rightFore", "leftHind", "rightHind"] : ["left", "right"]
  ).map((id) => {
    const base = paired ? id : id + "Leg",
      hinge = id + (paired ? "Bend" : "Hock"),
      foot = id + "Foot",
      end = paired ? id + "Hock" : foot,
      a = at(base),
      b = at(hinge),
      c = at(end);
    const upper = sub(b, a),
      lower = sub(c, b);
    // Geometric poles recover even a sprawling elbow plane at zero gain.
    // Avoid inferring a forward human knee on backward avian hocks.
    const pole = sub(b, scale(add(a, c), 0.5));
    return {
      base,
      hinge,
      foot,
      end,
      a,
      c,
      pole,
      fore: id.endsWith("Fore"),
      opposite: id.startsWith("right") ? 0.5 : 0,
      local: sub(a, trunk),
      support: [0, -at(foot)[1], 0] as const,
      chain: { upper, lower, flex: paired ? 2.74 : 2.62 },
      reach: length(upper) + length(lower),
    };
  });
  const [front] = legs;
  if (!front) throw Error("No gait limbs");
  // Use ONE belt speed, not one speed per limb: on a sloping back the
  // shoulders and pelvis can differ in height by more than ten percent.
  const height = legs.reduce((sum, leg) => sum + leg.a[1], 0) / legs.length;
  if (!(height > 0)) throw Error("Expected positive leg height");
  const lateral = Math.abs(front.c[0] - front.a[0]) / height;
  // Broad, sprawling elbows trade vertical spring for lateral trunk yaw.
  // A neck carried above the shoulder has room for greater counter-nod.
  const sprawl = clamp(lateral / 0.5),
    reach = clamp((at("head")[1] - at("neck")[1]) / height),
    width = Math.min(0.32 * height, Math.abs(front.a[0]));
  return { legs, height, sprawl, reach, width, joints, atRoot: trunk };
}

/** @param paired - Two homologous leg pairs or one pair under the trunk.
 * @returns A seekable contact solver. Layer weight is applied to targets
 * before IK: interpolating solved angles instead would unplant the toes
 * halfway through a fade. Everything below happens in the actor's treadmill
 * frame. Authored travel/turn layers transport the entire result afterwards. */
export function grounded(paired: boolean): Stride {
  return (rig, t, author, period) => {
    if (!paired && t.swing !== undefined) throw Error("Avian gait uses alternating steps");
    const { legs, height, sprawl, reach, width, joints, atRoot } = measure(rig, paired);
    const cadence = author.scalar("cadence", t.cadence, 1 / period),
      phase = integral(cadence, period),
      speed = author.scalar("speed", t.speed, paired ? 0.59 : 0.48),
      duty = author.scalar("stance", t.stance, paired ? 0.61 : 0.6),
      swing = author.scalar("swing", t.swing, 0.25),
      lift = author.scalar("lift", t.lift, paired ? 0.12 : 0.17);

    return (pose, u, weight) => {
      const stride = phase(u),
        stance = duty(u),
        offset = paired ? swing(u) : 0;
      const advance = speed(u) / cadence(u),
        clearance = lift(u);
      // A stationary score with no lift is a true standstill. In-place
      // high stepping still loads the body even at zero forward speed.
      const gain = weight * clamp(Math.abs(advance) + 3 * clearance);
      // Cosine peaks over the supporting left limb. The second harmonic
      // peaks over either supporting limb; stance < 1/2 changes a walking
      // inverted pendulum into a compressing spring with aerial recovery.
      const rear = turn * (stride - stance / 2),
        front = rear + turn * offset;
      const foreLoad = Math.cos(front),
        hindLoad = Math.cos(rear),
        foreRise = Math.cos(2 * front),
        hindRise = Math.cos(2 * rear),
        spring = clamp((0.63 - stance) / 0.15);
      // Give the chest more load than the hips. Opposite diagonal support
      // largely cancels the lateral sway in a trot, not the rise/fall.
      const load = 0.61 * foreLoad + 0.39 * hindLoad,
        beats = 0.67 * foreRise + 0.33 * hindRise;
      // Coefficients are small artistic excursions in fractions of joint
      // height or radians. The offset in time separates propulsion, roll
      // and the delayed nod, instead of driving every channel in lockstep.
      const activity = gain * (1 - 0.73 * sprawl),
        x = gain * width * load * (paired ? 0.3 : 0.55),
        z = height * activity * Math.sin(2 * front) * 0.009;
      const pitch =
          activity * ((paired ? 0.023 : 0) * (hindRise - foreRise) + 0.014 * Math.sin(2 * rear)),
        yaw = gain * ((0.026 + 0.051 * sprawl) * (foreLoad - hindLoad) + 0.022 * Math.sin(front)),
        roll = -gain * (paired ? 0.056 : 0.074) * load;
      const rotation = euler([pitch, yaw, roll]);
      // Rise over the support limb in a walk; settle into the stance and
      // rebound between diagonal pairs in a run. Avoid lowering a sprawling
      // belly deep into the support plane.
      let y =
        height *
        activity *
        ((0.037 - spring * 0.076) * beats - 0.012 * Math.sin(2 * front) - 0.013 * spring);

      // Resolve the whole body's vertical reach before solving ANY leg.
      // For fixed horizontal offsets each two-link reach sphere supplies
      // one upper bound on the height of the moving shoulder/hip. A soft
      // minimum over the top 0.8% of leg height keeps lockout C1 and leaves
      // the knee a little bent. Never crush a body to hide impossible input.
      const margin = height * gain * 0.008;
      const targets = legs.map((leg) => {
        const f = (stride + (leg.fore ? offset : 0) + leg.opposite + 4) % 1,
          air = clamp((f - stance) / (1 - stance)),
          arc = Math.sin(Math.PI * air) ** 2;
        // Integral of a raised cosine matches belt velocity at both ends.
        const slide = stance / 2 - f + air - Math.sin(turn * air) / turn;
        const path: V = [0, leg.a[1] * weight * clearance * arc, height * weight * advance * slide];
        const pivot = add(atRoot, rotateVector(leg.local, rotation));
        const delta = sub(add(leg.c, path), pivot);
        const dx = delta[0] - x,
          dz = delta[2] - z;
        const r = leg.reach - margin / 4;
        const cap = delta[1] + Math.sqrt(Math.max(0, r * r - dx * dx - dz * dz));
        const d = Math.max(0, margin - Math.abs(cap - y));
        y = Math.min(y, cap) - (margin ? (d * d) / (4 * margin) : 0);
        return { leg, dx, dy: delta[1], dz, air, arc, planted: f <= stance };
      });
      y = Math.max(-0.09 * gain * height, y);
      pose.balance = { position: [x, y, z], rotation };
      // Optional extra rings let the croup and rib cage twist oppositely;
      // older rigid-barrel skins still inherit the full measured root pose.
      if (joints.has("pelvis"))
        pose.turn(
          "pelvis",
          euler([0.014 * hindRise, -0.035 * Math.sin(rear), -0.037 * hindLoad]),
          gain,
        );
      if (joints.has("chest"))
        pose.turn(
          "chest",
          euler([-0.014 * foreRise, -0.028 * Math.sin(front), -0.032 * foreLoad]),
          gain,
        );
      const nod =
        activity *
        (paired ? 0.04 + reach * 0.097 : 0.021) *
        Math.sin(2 * front - 0.58) *
        (1 - spring * 0.42);
      pose.turn("neck", euler([nod - pitch * 0.48, -yaw * 0.71, -roll * 0.55]), 1);
      pose.turn("head", euler([-nod * 0.57 - pitch * 0.32, -yaw * 0.25, -roll * 0.37]), 1);

      for (const { leg, dx, dy, dz, air, arc, planted } of targets) {
        const solved = solveLinks(leg.chain, [dx, dy - y, dz], rotateVector(leg.pole, rotation));
        // solveLinks returns a WORLD upper-link rotation. Convert back to
        // the tilted trunk; cancel the world chain at the wrist/ankle so the
        // ground normal, not the torso, remains the stance sole's up axis.
        if (weight < 1) {
          // Remove only this gait's share of preceding limb layers. The IK
          // correction already follows the weighted target, not the full one.
          for (const id of [leg.base, leg.hinge, leg.end]) pose.turn(id, rest, weight, false);
          if (paired) pose.turn(leg.foot, rest, weight, false);
        }
        pose.turn(leg.base, multiply(inverse(rotation), solved.rotation), 1, weight < 1);
        pose.turn(leg.hinge, solved.hinge, 1, weight < 1);
        pose.turn(leg.end, inverse(multiply(solved.rotation, solved.hinge)), 1, weight < 1);
        // Taper toe roll with clearance, including zero-lift custom scores.
        if (paired)
          pose.turn(
            leg.foot,
            euler([weight * Math.min(0.32, clearance * 2) * Math.sin(turn * air) * arc, 0, 0]),
            1,
            weight < 1,
          );
        if (planted && solved.residual < 0.001) pose.support.set(leg.foot, leg.support);
        else pose.support.delete(leg.foot);
        if (solved.residual > 0.001)
          pose.diagnostics.push({
            code: "strideLimit",
            message: leg.base + " exceeded reach",
            error: solved.residual,
            track: t.id,
          });
      }
    };
  };
}
