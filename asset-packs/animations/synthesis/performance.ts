import type { MotionTrack, MotionVec, MotionSide } from "@scenurgy/asset-sdk";
import { author, draw, ease, integral } from "./signals";

/** A performance contributes independent local deltas and facial targets.
 * The kinematic pass retains ownership of all endpoint constraints. */
export type Angles = Record<string, MotionVec>;
export type Face = Record<string, number>;
type Speech = Extract<MotionTrack, { kind: "speech" }>;
type Gesture = Exclude<MotionTrack, { kind: "root" | "pose" | "reach" | "gait" | "gaze" }>;
type Sample = (u: number, lod: number) => { rotations?: Angles; face?: Face; additive?: boolean };

/** Relative visual peaks. Labials close, rounded vowels funnel, the tongue
 * appears only on dental consonants. The same channels drive the rig's sparse
 * correctives, so the mouth is never posed by two independent jaw systems. */
const vowels: Record<Speech["cues"][number]["viseme"], Face> = {
  AA: { jawOpen: 0.72, mouthLowerDownLeft: 0.26, mouthLowerDownRight: 0.26 },
  EE: { jawOpen: 0.24, mouthStretchLeft: 0.64, mouthStretchRight: 0.64 },
  OH: { jawOpen: 0.51, mouthFunnel: 0.72, mouthPucker: 0.21 },
  OO: { jawOpen: 0.19, mouthPucker: 0.78, mouthFunnel: 0.3 },
  MBP: { mouthClose: 1, mouthPressLeft: 0.56, mouthPressRight: 0.56 },
  FV: { jawOpen: 0.12, mouthRollLower: 0.68, mouthUpperUpLeft: 0.19, mouthUpperUpRight: 0.19 },
  TH: { jawOpen: 0.28, tongueOut: 0.38, mouthLowerDownLeft: 0.18, mouthLowerDownRight: 0.18 },
  L: { jawOpen: 0.36, tongueOut: 0.1, mouthUpperUpLeft: 0.12, mouthUpperUpRight: 0.12 },
  S: { jawOpen: 0.09, mouthStretchLeft: 0.36, mouthStretchRight: 0.36 },
  rest: {},
};
/** @param cues - Checked local cue times, seconds. @param seconds - Cursor.
 * @returns First upcoming cue. This bounds work on long utterances. */
function nextCue(cues: Speech["cues"], seconds: number) {
  let a = 0,
    b = cues.length;
  while (a < b) {
    const m = (a + b) >>> 1;
    if ((cues[m]?.time ?? 0) < seconds) a = m + 1;
    else b = m;
  }
  return a;
}
/** @param track - Timed mouth shapes with optional gesture intensity.
 * @param period - Seconds per repetition. @param seed - Take-specific variation.
 * @returns A continuous two-neighbour articulation and a slower accent
 * envelope. A silent interval longer than both transitions returns to rest. */
function speech(track: Speech, period: number, seed: number): Sample {
  const { cues } = track;
  const intensity = author(seed, track.id).scalar("gesture", track.gesture, 0.48);
  const side = track.side ?? (draw(seed, track.id) > 0.5 ? "right" : "left"),
    s = side === "left" ? 1 : -1;
  // Select stressed peaks in advance. Do not beat the hands at phoneme rate.
  const beats: { time: number; gain: number; sign: number }[] = [];
  for (const c of cues) {
    if (c.viseme === "rest" || c.time - (beats.at(-1)?.time ?? -1) < 0.42) continue;
    const j = draw(seed, track.id + "/accent/" + String(c.time));
    beats.push({
      time: c.time,
      gain: (c.strength ?? 1) * (0.65 + 0.35 * j),
      sign: j > 0.5 ? 1 : -1,
    });
  }
  return (u) => {
    const t = u * period,
      i = nextCue(cues, t);
    const face: Face = {};
    for (let j = i - 1; j <= i; j++) {
      const c = cues[j];
      if (!c || c.viseme === "rest") continue;
      const delta = t - c.time;
      const neighbor = cues[delta < 0 ? j - 1 : j + 1];
      // A 115 ms anticipation and 185 ms release avoid holding a vowel
      // through a long gap. Contiguous peaks crossfade with zero end slope.
      const radius = Math.min(
        Math.abs((neighbor?.time ?? Infinity) - c.time),
        delta < 0 ? 0.115 : 0.185,
      );
      const weight = (c.strength ?? 1) * ease(1 - Math.abs(delta) / radius);
      if (weight > 0)
        for (const [key, v] of Object.entries(vowels[c.viseme]))
          face[key] = (face[key] ?? 0) + v * weight;
    }
    let gesture = 0,
      lead = 0,
      tilt = 0;
    for (const beat of beats) {
      const d = t - beat.time;
      if (d < -0.52) break;
      if (d > 0.65) continue;
      const arc = beat.gain * ease(1 - Math.abs(d - 0.06) / 0.49);
      gesture += arc;
      tilt += beat.sign * arc;
      lead += beat.gain * ease(1 - Math.abs(d + 0.08) / 0.27);
    }
    const amount = intensity(u);
    const g = gesture * amount,
      h = lead * amount;
    if (h > 0) face.browInnerUp = 0.24 * h;
    if (h > 0) face[side === "left" ? "browOuterUpLeft" : "browOuterUpRight"] = 0.31 * h;
    return {
      face,
      additive: true,
      rotations: {
        head: [0.08 * h - 0.05 * g, 0.08 * tilt * amount, -s * 0.04 * g],
        chest: [0.027 * g, -s * 0.105 * g, -s * 0.033 * g],
        [side + "Shoulder"]: [0, -s * 0.13 * g, s * 0.085 * g],
        [side + "UpperArm"]: [-0.48 * g, -s * 0.12 * g, s * 0.35 * g],
        [side + "Forearm"]: [-1.14 * g, s * 0.21 * g, 0],
        [side + "Hand"]: [0.12 * g, 0.26 * tilt * amount, -s * 0.21 * tilt * amount],
      },
    };
  };
}
/** @param side - Anatomical side. @param digit - Finger index from thumb.
 * @param curl - Flexion. @param spread - Splay. @param result - Local rotations.
 * Thumb opposition uses a separate oblique axis. The other fingers flex
 * more at the middle phalanx and progressively more toward the small finger. */
function finger(side: MotionSide, digit: number, curl: number, spread: number, result: Angles) {
  const s = side === "left" ? 1 : -1;
  const key = side + (["Thumb", "Index", "Middle", "Ring", "Little"][digit] ?? "");
  if (!digit) {
    result[key + "1"] = [
      0.34 * curl + 0.07 * spread,
      s * 0.45 * curl,
      -s * (0.39 * curl + 0.18 * spread),
    ];
    result[key + "2"] = [0.2 * curl, 0, -s * 0.53 * curl];
    result[key + "3"] = [0, 0, -s * 0.51 * curl];
    return;
  }
  const c = curl * (0.9 + 0.05 * digit);
  result[key + "1"] = [(2.4 - digit) * spread * 0.17 * (1 - 0.78 * curl), 0, -s * 1.15 * c];
  result[key + "2"] = [0, 0, -s * 1.47 * c];
  result[key + "3"] = [0, 0, -s * 0.88 * c];
}
/** @param track - Nonspatial authoring primitive. @param seed - Stable user seed.
 * @param period - Seconds per pass. @returns A sampler without any cursor state. */
export function performanceLayer(track: Gesture, seed: number, period: number): Sample {
  const { scalar, vector } = author(seed, track.id);
  const variation = draw(seed, track.id);
  switch (track.kind) {
    case "style": {
      const energy = scalar("energy", track.energy, 0.5),
        fatigue = scalar("fatigue", track.fatigue),
        confidence = scalar("confidence", track.confidence, 0.5),
        tension = scalar("tension", track.tension),
        bias = scalar("asymmetry", track.asymmetry),
        express = scalar("expressiveness", track.expressiveness, 0.5),
        jitter = scalar("variation", track.variation, 0.3);
      // The stance can overlap any action. Apply energy to free joints,
      // never to speed or the time of a foot plant. The solver gets the
      // displaced shoulder centres before trying to reach a hard target.
      const beat = integral((u) => 0.24 + 0.52 * energy(u), period);
      return (u) => {
        const e = energy(u) - 0.5,
          f = fatigue(u),
          c = confidence(u) - 0.5,
          k = tension(u),
          b = bias(u);
        const phase = (beat(u) + variation) * Math.PI * 2;
        const sway = jitter(u) * Math.sin(phase) * Math.cos(phase * 0.43 + variation);
        const rotations: Angles = {
          spine: [0.21 * f - 0.12 * c, 0.056 * sway, 0.042 * b],
          chest: [0.12 * f - 0.14 * c - 0.056 * e, -0.04 * sway, 0.026 * b],
          neck: [0.14 * f - 0.18 * c, 0.05 * b, 0.018 * sway],
          head: [0.055 * express(u) * Math.sin(phase + 0.7), 0.082 * sway, 0.04 * b],
        };
        for (const side of ["left", "right"]) {
          const s = side === "left" ? 1 : -1;
          rotations[side + "Shoulder"] = [
            0,
            s * (0.16 * c - 0.14 * f),
            s * (0.15 * k + 0.066 * e) + 0.05 * b,
          ];
          rotations[side + "UpperArm"] = [s * 0.11 * sway, 0, s * (0.13 * e + 0.05 * k)];
          rotations[side + "Forearm"] = [-0.28 * k - 0.2 * e - 0.06 * s * b, 0, 0];
        }
        return { rotations, additive: true };
      };
    }
    case "face": {
      const entries = Object.entries(track.channels).map(
        ([k, v]) => [k, scalar(k, v, 0.5)] as const,
      );
      return (u) => ({ face: Object.fromEntries(entries.map(([k, f]) => [k, f(u)])) });
    }
    case "speech":
      return speech(track, period, seed);
    case "grip": {
      const curl = scalar("curl", track.curl, 0.54),
        spread = scalar("spread", track.spread);
      const fingers = (["Thumb", "Index", "Middle", "Ring", "Little"] as const).map((k) =>
        track.fingers?.[k] !== undefined ? scalar(k, track.fingers[k], 0.54) : curl,
      );
      return (u) => {
        const rotations: Angles = {};
        fingers.forEach((f, i) => {
          finger(track.side, i, f(u), spread(u), rotations);
        });
        return { rotations };
      };
    }
    case "impulse":
    case "cycle": {
      const amp = vector("amplitude", track.amplitude);
      const phase = integral(
        scalar("frequency", track.frequency, track.kind === "cycle" ? 1 : 3),
        period,
      );
      return (u) => {
        const [x, y, z] = amp(u),
          t = u * period;
        // Damp angular velocity after the initial pulse. Fade the tail to zero
        // even if the authored duration cuts through a nonzero sinusoid.
        const pulse = track.kind === "impulse";
        const v =
          Math.sin(2 * Math.PI * (phase(u) + (track.phase ?? 0))) *
          Math.exp(-(track.damping ?? (pulse ? 5 : 0)) * t) *
          (pulse ? ease((1 - u) * 6) : 1);
        return { rotations: { [track.joint]: [v * x, v * y, v * z] }, additive: true };
      };
    }
    case "breath": {
      const rate = scalar("rate", track.rate, 12 + variation * 5),
        depth = scalar("depth", track.depth, 0.6),
        blink = scalar("blink", track.blink, 1);
      const cycle = integral((u) => rate(u) / 60, period);
      // Seeded gaps rather than one conspicuously periodic blink. A faster
      // downward lid and slower recovery keep the eyes closed only briefly.
      const times: number[] = [];
      for (
        let t = 0.65 + variation * 1.65;
        t < period;
        t += 1.85 + 3.1 * draw(seed, track.id + String(times.length))
      )
        times.push(t);
      return (u, lod) => {
        const t = u * period;
        const wave = 2 * Math.PI * (cycle(u) + variation),
          a = depth(u) * Math.sin(wave);
        // Any joint can anchor a prop. Even the small head motion must
        // remain identical across tiers when someone follows that prop.
        const micro = 0.008 * Math.sin(9 * t + variation) * Math.sin(1.3 * t);
        const rotations: Angles = {
          chest: [-0.029 * a, 0.008 * a, 0],
          head: [0.018 * a, micro, 0.55 * micro],
          leftShoulder: [0, 0, 0.016 * a],
          rightShoulder: [0, 0, -0.014 * a],
        };
        const face: Face = {};
        if (lod !== 2)
          for (const at of times) {
            const d = t - at;
            if (d < -0.1) break;
            if (d > 0.14) continue;
            const w = blink(u) * ease(1 - Math.abs(d) / (d < 0 ? 0.073 : 0.129));
            if (w === 0) continue;
            face.eyeBlinkLeft = w;
            face.eyeBlinkRight = 0.98 * w;
          }
        return { rotations, face, additive: true };
      };
    }
  }
}
