import { addBridge, bridgePalette } from "../bridges/index.js";
import { routeFrame } from "../core/index.js";
import type { RouteFrame } from "../core/index.js";
import { RouteSkin } from "../core/skin.js";
import { advance, prism, stations } from "../core/sweep.js";
import { Formation, reservations } from "./fabrication";
import type { RailParameters } from "./parameters";
import { planRail } from "./plan";
import type { RailPlacement, RailPlan, RailRun } from "./plan";
import { ballastDetails, fittings, fraction, railPalette } from "./surfaces";
import { verifyRailEdges } from "./witness";

/** @param layer - Cut-aware emitter. @param run - Addressed track.
 * @param frames - Shared stations (also the host bridge stations).
 * @param sign - Running face selected by the train's local X.
 * The inner and outer head edges survive in every representation. The
 * lower physical proxy is independent of whether the web was tessellated. */
function runningRail(layer: Formation, run: RailRun, frames: RouteFrame[], sign: number) {
  const { d, p } = layer.plan;
  const key = run.id + "." + (sign > 0 ? "right" : "left");
  const head = p.headWidth / 2,
    foot = head * p.footRatio,
    web = head * p.webRatio;
  const x = sign * d.railCenter,
    h = p.railHeight;
  const lod = layer.skin.lod;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i];
    if (!a || !b) throw new RangeError("Missing rail section");
    const ends = {
      start: i === 1 && run.exposed.includes("start"),
      end: i === frames.length - 1 && run.exposed.includes("end"),
    };
    // A flat running ribbon on a conservative solid track. Never feed a
    // decorative bolt or the display LOD into the contact address.
    layer.band(key, "iron", a, b, x, [head, -h], [head, 0], "contact", {
      ...ends,
      top: true,
      floor: true,
    });
    if (lod === 2) {
      layer.band(key + ".head", "polish", a, b, x, [head, -h], [head, 0], "visual", {
        ...ends,
        top: true,
      });
      continue;
    }
    if (lod === 0) {
      layer.band(key + ".foot", "iron", a, b, x, [foot, -h], [foot, -0.9 * h], "visual", {
        ...ends,
        floor: true,
      });
      layer.band(
        key + ".foot",
        "iron",
        a,
        b,
        x,
        [foot, -0.9 * h],
        [web, -0.78 * h],
        "visual",
        ends,
      );
      layer.band(key + ".web", "iron", a, b, x, [web, -0.78 * h], [web, -0.36 * h], "visual", ends);
      layer.band(
        key + ".web",
        "iron",
        a,
        b,
        x,
        [web, -0.36 * h],
        [head, -0.25 * h],
        "visual",
        ends,
      );
    } else {
      layer.band(key + ".web", "iron", a, b, x, [foot, -h], [head, -0.25 * h], "visual", {
        ...ends,
        floor: true,
      });
    }
    layer.band(key + ".head", "polish", a, b, x, [head, -0.25 * h], [head, 0], "visual", {
      ...ends,
      top: true,
    });
  }
}
/** @param layer - Bearer exclusion cuts. @param run - Track segment.
 * @param seed - Addressed random stream. A half-bay setback at each end
 * avoids double sleepers at a joined landing. Material tone, weathering
 * and clipped edges vary independently, never the rail seats. */
function sleepers(
  layer: Formation,
  run: RailRun,
  seed: number,
  reserved?: readonly [number, number],
) {
  const { skin, plan } = layer;
  const { p, d } = plan;
  const count = Math.max(1, Math.round(run.path.length / p.pitch));
  for (let i = 0; i < count; i++) {
    const f = routeFrame(run.path, (i + 0.5) / count);
    const a = advance(f, -p.sleeperWidth / 2),
      b = advance(f, p.sleeperWidth / 2);
    const key = run.id + "." + String(i) + ".sleeper";
    const tone = fraction(seed, i, 0);
    const paint = tone < 0.26 ? "dark" : tone > 0.73 ? "pale" : "timber";
    const width =
      d.tieHalf - Math.max(0, p.overhang - 0.18) * 0.5 * p.damage * fraction(seed, i, 1);
    const bevel = skin.lod === 0 ? p.chamfer : 0;
    const h = -p.railHeight;
    const ends = { start: true, end: true };
    layer.band(key, paint, a, b, 0, [width, -d.height], [width, h], "contact", {
      ...ends,
      top: true,
    });
    // Do not draw the buried bottom against the ballast. At far detail only
    // the sleeper top is visible; its full physical box stays in contact.
    layer.band(key, paint, a, b, 0, [width, -d.height], [width, h - bevel], "visual", {
      ...ends,
      top: !bevel,
      topOnly: skin.lod === 2,
    });
    if (bevel)
      layer.band(key, paint, a, b, 0, [width, h - bevel], [width - bevel, h], "visual", {
        ...ends,
        top: true,
      });
    const covered =
      p.infill > 0 &&
      Math.abs((i + 0.5) / count - 0.5) * run.path.length < (p.infill + p.sleeperWidth) / 2;
    // A crossing insert owns the surface above ties, including its two
    // flange recesses. Reserve a full projected bay so that a neighbouring
    // marker, clip, grain or tuft cannot bleed into the cut.
    const station = ((i + 0.5) * run.path.length) / count;
    const masked = reserved && station >= reserved[0] - p.pitch && station <= reserved[1] + p.pitch;
    if (!covered && !masked) {
      fittings(skin, plan, run, f, i, seed);
      ballastDetails(skin, plan, run, f, i, seed);
    }
  }
}
/** @param skin - Route batch. @param plan - Admitted level crossing.
 * Infill is split at each rail with explicit flange clearance. Board ends
 * stop at the shelf; approaches and their traversal checks are separate. */
function crossingBoards(skin: RouteSkin, plan: RailPlan) {
  const { p, d, base } = plan;
  if (!p.infill) return;
  const count = Math.ceil(p.infill / p.plank),
    pitch = p.infill / count;
  const width = p.gauge / 2 - p.flangeway;
  const edge = p.gauge / 2 + p.headWidth + p.flangeway;
  for (let i = 0; i < count; i++) {
    const z = (p.length - p.infill) / 2 + i * pitch;
    const a = advance(base, z + 0.004),
      b = advance(base, z + pitch - 0.004);
    for (const [key, l, r] of [
      ["left", -d.shelf, -edge],
      ["centre", -width, width],
      ["right", edge, d.shelf],
    ] as const) {
      prism(
        skin,
        "infill." + key + "." + String(i) + ".board",
        "planking",
        a,
        b,
        l,
        r,
        -p.railHeight,
        -0.007,
        { solid: true, start: true, end: true },
      );
    }
  }
}
/** @param skin - Shared static geometry sink. @param plan - All alignment
 * constraints resolved. @param run - One continuous member. @param seed -
 * Stream address. All structural stations use the shared analytic frame. */
function trackwork(
  skin: RouteSkin,
  plan: RailPlan,
  run: RailRun,
  seed: number,
  reserved?: readonly [number, number],
) {
  const { d } = plan,
    cuts = reservations(plan, run);
  const bed = new Formation(skin, plan, cuts.bed);
  const rails = new Formation(skin, plan, cuts.rails);
  const frames = stations(run.path);
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i];
    if (!a || !b) throw new RangeError("Missing formation station");
    bed.band(
      run.id + ".formation",
      "ballast",
      a,
      b,
      0,
      [d.width / 2, -d.depth],
      [d.shelf, -d.height],
      "solid",
      {
        start: i === 1 && run.exposed.includes("start"),
        end: i === frames.length - 1 && run.exposed.includes("end"),
        floor: true,
        top: true,
      },
    );
  }
  runningRail(rails, run, frames, -1);
  runningRail(rails, run, frames, 1);
  sleepers(new Formation(skin, plan, cuts.ties), run, seed, reserved);
}
/** @param edits - Bounded, sparse configuration. @param position - Local
 * top-of-track pose. @param signal - Optional caller cancellation fence.
 * @returns One sealed static model, actual pick and contact buffers, public
 * interfaces and measured endpoint errors. Does not mutate a World. */
export async function buildRail(
  edits: Partial<RailParameters> = {},
  position: RailPlacement = {},
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  return buildRailMember(planRail(edits, position), signal);
}
/** @param plan - Admitted rail section. @param signal - Shared job fence.
 * @param reserved - Optional longitudinal interval where the separate
 * level-crossing insert owns all detail above sleeper seats. It is never
 * applied to a standalone track and cannot be set by an inspector preset.
 * @returns The same sealed and independently checked resident contract. */
export async function buildRailMember(
  plan: RailPlan,
  signal?: AbortSignal,
  reserved?: readonly [number, number],
) {
  signal?.throwIfAborted();
  const { p, d, runs, ports } = plan;
  const structure = {
    footY: plan.base.center[1] - p.trestle,
    piers: p.piers,
    pierWidth: p.pierWidth,
    shaftSpread: 0,
    trussHeight: p.truss,
    panelLength: p.trussBay,
    girderDepth: p.girderDepth,
    frameColor: p.frameColor,
    wear: p.weathering,
  };
  const skin = new RouteSkin("rail", p.lod === 0 ? 0 : p.lod === 1 ? 1 : 2, {
    ...railPalette(p),
    ...(p.trestle ? bridgePalette(structure) : {}),
  });
  for (const run of runs) {
    signal?.throwIfAborted();
    // Hash the local name, not an iteration index; a new sibling does not
    // move a surviving stone, clip or individually addressed bearer.
    let seed = p.seed;
    for (const ch of run.id) seed = Math.imul(seed, 31) + ch.charCodeAt(0);
    trackwork(skin, plan, run, seed, reserved);
    if (p.trestle) addBridge(skin, "trestle", run.path, d.width, structure, d.depth);
  }
  crossingBoards(skin, plan);
  const out = await skin.build(
    ports,
    { ...(reserved ? { reserved } : {}), parameters: p, paths: runs.map((r) => r.path) },
    signal,
  );
  const gaugeError = verifyRailEdges(out, ports);
  return { ...out, ports, gaugeError };
}
