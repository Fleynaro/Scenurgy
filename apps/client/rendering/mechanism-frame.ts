import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  compileRigidStroke,
  type MechanismOutput,
  type RigidStroke,
} from "@scenurgy/asset-sdk/mechanisms";

type Vector = [number, number, number];
const axes = [0, 1, 2] as const;

/** Fit the whole swept stroke once. The World pack and Player share the SDK
 * certificate: an object may slide, turn, then slide again, and a hinge can
 * peak between any two observed frames. Bounds are camera data, never draws.
 * @param model - Post-validation, signed provider geometry.
 * @returns An enclosing box for every indexed vertex through all allowed poses. */
export function mechanismFrame(model: GalleryModel) {
  const low: Vector = [Infinity, Infinity, Infinity];
  const high: Vector = [-Infinity, -Infinity, -Infinity];
  const moving = new Map<string, RigidStroke>();
  for (const control of model.mechanisms?.controls ?? []) {
    const chains = new Map<string, MechanismOutput[]>();
    for (const output of control.outputs) {
      const chain = chains.get(output.part) ?? [];
      chain.push(output);
      chains.set(output.part, chain);
    }
    for (const [part, chain] of chains) {
      const sweep = compileRigidStroke(chain, control.initial);
      if (!sweep || moving.has(part)) throw Error("Uncertified inspection travel");
      moving.set(part, sweep);
    }
  }
  for (const mesh of model.meshes) {
    if (mesh.background) continue;
    const ranges = mesh.surfaces?.length
      ? mesh.surfaces
      : [{ part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length }];
    for (const { part, firstIndex, indexCount } of ranges) {
      const sweep = moving.get(part);
      // Indexed triangles share vertices within each member. Evaluate a
      // moving point only once; fixed draws need neither a set nor a curve.
      const seen = sweep ? new Set<number>() : undefined;
      for (let i = firstIndex; i < firstIndex + indexCount; i++) {
        const index = mesh.indices[i];
        if (index === undefined) throw Error("Missing inspection face");
        if (seen?.has(index)) continue;
        seen?.add(index);
        const offset = index * 3;
        const p = mesh.positions;
        const stroke = sweep?.([Number(p[offset]), Number(p[offset + 1]), Number(p[offset + 2])]);
        for (const j of axes) {
          low[j] = Math.min(low[j], stroke?.min[j] ?? Number(p[offset + j]));
          high[j] = Math.max(high[j], stroke?.max[j] ?? Number(p[offset + j]));
        }
      }
    }
  }
  if (![...low, ...high].every(Number.isFinite)) throw Error("Unmeasured inspection extent");
  const center: Vector = [0, 0, 0],
    size: Vector = [0, 0, 0];
  for (const i of axes) {
    center[i] = (low[i] + high[i]) / 2;
    size[i] = high[i] - low[i];
  }
  const positions = new Float32Array(24);
  for (let i = 0; i < 8; i++)
    for (const j of axes) positions[i * 3 + j] = i & (1 << j) ? high[j] : low[j];
  const indices = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7]);
  return { center, size, span: Math.max(...size, 0.001), source: { positions, indices } };
}
