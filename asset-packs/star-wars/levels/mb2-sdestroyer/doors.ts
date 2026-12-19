import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { type MechanismControl, type MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { mountGateControl } from "@scenurgy/levels-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { gateMargin, Structure, type Detail, type Paint, type Profile } from "./modules";

/** Source GLB contains splits and bind extents, but no controller animation.
 * This reusable plate profile assumes two straight ornamental slides. */
export interface SplitOpening {
  readonly id: string;
  readonly at: Vec3;
  readonly axis: 0 | 2;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}
const railGap = 0.038;
const strike = 0.005;
const meeting = 0.0025;
const bottom = 0.007;
const top = 0.006;
const ticks = 78; // 1.3 s at the shared 60 Hz fixed mechanism clock.
const rect = (a: number, b: number, c: number, d: number): Profile => [a, b, c, d, c, d];

/** Install two individually owned renders and a tiny visible local
 * indicator. A native control moves only those three parts, never the
 * fixed gate frame. No claim of dynamic World collision in this preview.
 * Bind geometry stores the advertised initial fraction exactly once. */
export function splitOpening(g: SplitOpening, lod: Detail, open = true) {
  const [x, y, z] = g.at;
  const yaw = g.axis === 0 ? 0 : -Math.PI / 2;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const place = (side: number, height: number, normal: number): Vec3 => [
    x + c * normal - s * side,
    y + height,
    z + s * normal + c * side,
  ];
  const depth = g.depth * 0.68,
    half = g.width / 2,
    travel = half + railGap;
  if (!(depth > 0.08 && half > 0.4 && g.height > bottom + top))
    throw new RangeError("Unsupported door frame depth");
  const initial = open ? 1 : 0,
    meshes: GalleryMesh[] = [],
    outputs: MechanismOutput[] = [];
  /** Keep a moving leaf in dedicated material batches. Its subranges
   * preserve frame-local semantic detail, but all belong to the same
   * rigid controller for drawing and selection. */
  const collect = (w: Structure, owner: string) => {
    for (const mesh of w.draws())
      meshes.push({
        ...mesh,
        part: owner,
        surfaces: mesh.surfaces?.map((a) => ({ ...a, sourcePart: owner })) ?? [],
      });
  };
  for (const sign of [-1, 1] as const) {
    const key = sign < 0 ? "left" : "right",
      part = "leaf." + key,
      owner = g.id + "." + part;
    const offset = sign * travel * initial;
    const a = offset + (sign < 0 ? -half + strike : meeting),
      b = offset + (sign < 0 ? -meeting : half - strike);
    const w = new Structure();
    const put = (id: string, paint: Paint, p: Profile, front: number, thickness: number) =>
      w.prism(id, paint, p, (u, v, d) => place(u, v, front - d), thickness, true, false);
    put(owner, "gate-leaf", rect(a, b, bottom, g.height - top), depth / 2, depth);
    // Raised face strips occupy the blank stock only. They stop before the
    // seam, stay within the door thickness envelope, and never block a rail.
    if (lod !== 2) {
      const u = sign < 0 ? b - 0.095 : a + 0.095;
      put(
        owner + ".face",
        "frame",
        rect(a + 0.06, b - 0.06, g.height * 0.41, g.height * 0.57),
        depth / 2 + 0.008,
        0.008,
      );
      put(
        owner + ".strip",
        "sill",
        rect(u - 0.014, u + 0.014, g.height * 0.3, g.height * 0.67),
        depth / 2 + 0.01,
        0.01,
      );
    }
    collect(w, owner);
    outputs.push({ part, kind: "translate", delta: [0, 0, sign * travel] });
  }
  // Separate fixed track and visible motor status tab in the jamb.
  // Only the tab moves (last portion of the stroke), rather than misleadingly
  // binding the entire fixed wall face as part of the door mechanism.
  const tab = "indicator",
    u = -half - gateMargin.jamb * 0.5;
  const p = new Structure(),
    q = new Structure(),
    offset = initial * 0.15;
  p.prism(
    g.id + ".indicator.track",
    "frame",
    rect(u - 0.042, u + 0.042, 1.02, 1.31),
    (a, b, d) => place(a, b, g.depth * 0.5 + 0.013 - d),
    0.013,
    true,
    false,
  );
  q.prism(
    g.id + "." + tab,
    "light",
    rect(u - 0.026, u + 0.026, 1.075 + offset, 1.111 + offset),
    (a, b, d) => place(a, b, g.depth * 0.5 + 0.017 - d),
    0.005,
    true,
    false,
  );
  meshes.push(...p.draws());
  collect(q, g.id + "." + tab);
  outputs.push({ part: tab, kind: "translate", delta: [0, 0.15, 0], phase: [0.78, 0.96] });
  const control = mountGateControl(
    {
      id: "open",
      label: "Side-sliding door",
      initial,
      durationTicks: ticks,
      outputs,
      endpointLabels: ["Closed", "Open"],
    } satisfies MechanismControl,
    {
      origin: g.at,
      yaw,
      owner: g.id,
      path: [g.id.split(".").at(-1) ?? g.id],
    },
  );
  return { meshes, control };
}
