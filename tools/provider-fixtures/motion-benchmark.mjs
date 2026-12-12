import { runnerImport } from "vite";
import { resolve } from "node:path";
import { cpus } from "node:os";
import { performance } from "node:perf_hooks";

/** Use the real TS providers and a shared palette. No mock poses or renderer.
 * Keep Vite startup, linking and neutral mesh construction outside the timer. */
const load = async (name) => (await runnerImport(resolve(name))).module;
const [{ humanMotion }, { MotionBatch }, { buildGalleryProvider }, character] = await Promise.all([
  load("asset-packs/animations/index.ts"),
  load("packages/asset-runtime/motion.ts"),
  load("packages/asset-sdk/gallery-provider.ts"),
  load("asset-packs/characters/index.ts"),
]);
const { charactersManifest, linkHuman, defaults, palette } = character;
const { rig } = await buildGalleryProvider(
  charactersManifest,
  linkHuman,
  defaults,
  2,
  771,
  palette(defaults, 2),
);
const scores = humanMotion.presets.map(({ request }) => request);
const build = (request) => humanMotion.compile(rig, request);
const programs = scores.map(build);
const cost = new Map();
function measure(label, job) {
  const start = performance.now();
  const value = job();
  const elapsed = performance.now() - start;
  if (!cost.has(label)) cost.set(label, []);
  cost.get(label).push(elapsed);
  return value;
}
// Visit each score on every pass. Report distributions, including slow
// garbage collection samples, rather than extrapolating a single idle pose.
let checksum = 0;
for (let i = 0; i < 24; i++) for (const p of programs) checksum += p.sample(i / 16).center[1];
for (let i = 0; i < 5; i++) for (const request of scores) measure("compile", () => build(request));
for (let i = 0; i < 120; i++)
  for (const [j, p] of programs.entries()) {
    const time = (i * scores[j].duration) / 119;
    checksum += measure("sample", () => p.sample(time)).center[1];
  }
// Simulate 16 background actors without a contact agenda next to 16
// full catalog performances. Use the same free breathing and speaking
// primitives as the editor so rate adaptation has noncritical work to skip.
const ambient = Array.from({ length: 16 }, (_, seed) =>
  build({
    version: 1,
    seed,
    duration: 5,
    tracks: [
      { kind: "breath", id: "air" },
      { kind: "style", id: "posture", confidence: { range: [0.3, 0.9] } },
      {
        kind: "speech",
        id: "voice",
        cues: [
          { time: 0.5, viseme: "MBP" },
          { time: 0.65, viseme: "AA" },
          { time: 0.83, viseme: "S" },
          { time: 1.2, viseme: "OH" },
        ],
      },
    ],
  }),
);
// Include independent cursors and wrapping. Measure the cost of the scheduler
// and the samples it actually issues, excluding scene construction and GPU.
const actors = Array.from({ length: 32 }, (_, i) => {
  const j = Math.floor((i * scores.length) / 32);
  if (i % 2)
    return { id: String(i), program: ambient[(i - 1) / 2], lod: i % 3, time: 0, period: 5 };
  return { id: String(i), program: programs[j], lod: i % 3, time: 0, period: scores[j].duration };
});
for (const pressure of [0, 1]) {
  const batch = new MotionBatch();
  let evaluations = 0;
  for (let i = 0; i < 240; i++) {
    actors.forEach((actor, k) => {
      actor.time = ((i + k * 7) / 60) % actor.period;
    });
    const tick = measure("32 actors pressure " + pressure, () => batch.sample(actors, pressure));
    evaluations += tick.evaluated;
    checksum += tick.frames.get("0").center[1];
  }
  console.log({ pressure, evaluations, possible: actors.length * 240 });
  batch.dispose();
}
if (!Number.isFinite(checksum)) throw Error("Non-finite sample");
console.log(
  process.version,
  process.platform,
  cpus()[0].model,
  rig.joints.length,
  "joints",
  scores.length,
  "scores",
);
for (const [label, values] of cost) {
  values.sort((a, b) => a - b);
  const quantile = (q) => values[Math.ceil(values.length * q) - 1].toFixed(4);
  console.log(
    label,
    values.length,
    "p50",
    quantile(0.5),
    "p95",
    quantile(0.95),
    "p99",
    quantile(0.99),
    "ms",
  );
}
