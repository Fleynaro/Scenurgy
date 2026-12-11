import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import {
  axes,
  cellIndex,
  denied,
  observed,
  readField,
  subtractiveVolumeVersion,
  uv,
} from "./contract";
import type { Axis, SubtractiveVolume, VolumeBuild, VolumeOptions } from "./contract";

const meshId = parseLocalId("rock-boundary", ""),
  slot = parseLocalId("rock", "");
/** Exterior and underground are boundaries of *one* owned solid field. Adjacent occupied cells
 * never emit an interior quad; opening the face of a cliff cannot leave an unedited terrain cap. */
export class SubtractiveVolumeBuilder {
  /** @param q - One bounded frame, authoritative column substrate and allowed subtractive regions.
   * @param options - Work, diagnostics and cancellation. @returns Fresh CPU buffers, with no World
   * writes or assertion that a requested portal is traversable; the separate verifier decides that. */
  public build(q: SubtractiveVolume, options: VolumeOptions = {}): VolumeBuild {
    return observed(options, "nature.volume.build", () => {
      const field = readField(q, options);
      if (field.kind !== "Field") return field;
      const n = q.size,
        solid = field.solid;
      const sides: { p: Vec3; axis: Axis; sign: 1 | -1 }[] = [];
      for (let z = 0; z < n[2]; z++) {
        options.signal?.throwIfAborted();
        for (let y = 0; y < n[1]; y++)
          for (let x = 0; x < n[0]; x++) {
            if (!solid[cellIndex(n, x, y, z)]) continue;
            const p: Vec3 = [x, y, z];
            for (const axis of axes)
              for (const sign of [-1, 1] as const) {
                const next: [number, number, number] = [x, y, z];
                next[axis] += sign;
                if (next[axis] >= 0 && next[axis] < n[axis] && solid[cellIndex(n, ...next)])
                  continue;
                if (sides.length === field.maxFaces) return denied("BudgetExceeded", "Budget");
                sides.push({ p, axis, sign });
              }
          }
      }
      if (!sides.length) return denied("Unknown", "Empty");
      const positions = new Float32Array(sides.length * 12),
        normals = new Float32Array(positions.length),
        indices = new Uint16Array(sides.length * 6),
        contactIndices = new Uint16Array(indices.length);
      const contactPoints: number[] = [],
        weld = new Map<number, number>();
      for (const [i, face] of sides.entries()) {
        const { p, axis, sign } = face,
          [u, v] = uv[axis];
        const render: number[] = [],
          contact: number[] = [];
        for (const corner of sign === 1 ? [0, 1, 3, 2] : [0, 2, 3, 1]) {
          const a: [number, number, number] = [...p];
          if (sign === 1) a[axis]++;
          a[u] += corner % 2;
          a[v] += Math.floor(corner / 2);
          const xyz = a.map((value, j) => (Number(q.originMm[j]) + value * q.cellMm) / 1000);
          positions.set(xyz, (4 * i + render.length) * 3);
          normals[(4 * i + render.length) * 3 + axis] = sign;
          render.push(4 * i + render.length);
          const key = a[0] + (n[0] + 1) * (a[1] + (n[1] + 1) * a[2]);
          let owner = weld.get(key);
          if (owner === undefined) {
            owner = contactPoints.length / 3;
            weld.set(key, owner);
            contactPoints.push(...xyz);
          }
          contact.push(owner);
        }
        // Opposite diagonals exercise the separation between shading and native indexed contact.
        indices.set(
          [0, 1, 2, 0, 2, 3].map((k) => Number(render[k])),
          6 * i,
        );
        contactIndices.set(
          [0, 1, 3, 1, 2, 3].map((k) => Number(contact[k])),
          6 * i,
        );
      }
      return {
        kind: "Built",
        mesh: {
          frame: q.frame,
          sourcePin: q.sourcePin,
          version: subtractiveVolumeVersion,
          geometry: {
            id: meshId,
            positions,
            normals,
            indices,
            mapping: { kind: "triplanar", metresPerUnit: 1 },
            surfaces: [{ slot, firstIndex: 0, indexCount: indices.length }],
          },
          collision: { positions: Float32Array.from(contactPoints), indices: contactIndices },
        },
      };
    });
  }
}
