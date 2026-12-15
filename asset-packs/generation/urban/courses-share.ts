import type { Instance, ProjectedMesh } from "../contracts";

type Stream = Uint16Array | Uint32Array | Float32Array;

function eligible(m: ProjectedMesh) {
  return (
    m.surfaces?.length &&
    !m.unlit &&
    !m.emission &&
    !m.flow &&
    !m.skin &&
    !m.background &&
    !m.courseWidth &&
    !m.courseProfile
  );
}

/** @param plots - Completed addresses, after rejection and pairing.
 * @returns Identical signed triangles and face ranges. Runs of rigid
 * details often start with the very same box indices or axis normals,
 * despite having different lengths. Alias only a prefix of a longer
 * occurrence that will itself be transferred in this very packet.
 * A dropped template must never increase the payload of its neighbour.
 */
export function shareCourses(plots: readonly Instance[]): readonly Instance[] {
  const all = new Set<Stream>();
  function admit(stream: Stream | undefined) {
    if (
      stream &&
      stream.byteLength >= 384 &&
      stream.byteLength === stream.buffer.byteLength &&
      !(stream.byteLength & 3)
    )
      all.add(stream);
  }
  for (const item of plots) {
    if (item.contact) continue;
    for (const m of item.meshes) {
      if (!eligible(m)) continue;
      admit(m.indices);
      admit(m.normals);
    }
  }
  if (all.size < 2) return plots;
  const pairs = new Map<Stream, Stream>(),
    bins = new Map<string, Stream[]>();
  for (const a of [...all].sort((x, y) => y.byteLength - x.byteLength)) {
    const words = new Uint32Array(a.buffer);
    const key = [a.constructor.name, words[0], words[3], words[8], words[25], words[72]].join(":");
    const choices = bins.get(key) ?? [];
    for (const owner of choices) {
      if (owner.byteLength <= a.byteLength) continue;
      const prefix = new Uint32Array(owner.buffer, 0, words.length);
      // No numeric equality or quantisation. Preserve all bits including
      // negative zero in the source. Cap comparisons for common flat faces.
      let j = 0;
      while (j < words.length && prefix[j] === words[j]) j++;
      if (j !== words.length) continue;
      pairs.set(a, owner.subarray(0, a.length));
      break;
    }
    if (!pairs.has(a) && choices.length < 6) {
      choices.push(a);
      bins.set(key, choices);
    }
  }
  if (!pairs.size) return plots;
  function view<T extends Stream>(a: T) {
    return (pairs.get(a) ?? a) as T;
  }
  return plots.map((item) => {
    if (
      item.contact ||
      !item.meshes.some((m) => pairs.has(m.indices) || (m.normals && pairs.has(m.normals)))
    )
      return item;
    return {
      ...item,
      meshes: item.meshes.map((m) => {
        if (!eligible(m)) return m;
        const indices = view(m.indices),
          normals = m.normals && view(m.normals);
        if (indices === m.indices && normals === m.normals) return m;
        return { ...m, indices, ...(normals && { normals }) };
      }),
    };
  });
}
