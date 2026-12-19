import { parseLocalId } from "@scenurgy/contracts";
import { budget, indexIds, integer, invalid, positive, vector } from "./check-values";
import type { AssetRig, AssetSkin } from "./rig";

/** Structural subset shared by production batches and gallery draws. */
interface Deformable {
  /** Bind vertices. */ readonly positions: Float32Array;
  /** Optional per-vertex multipliers. */ readonly colors?: Float32Array;
  /** Optional bone bindings and deformations. */ readonly skin?: AssetSkin;
}

/** Validate the relationships that cross draw boundaries before any GPU
 * allocation. The same walk collects the buffers to transfer or to charge.
 * @param rig - Shared provider rig, absent on rigid models.
 * @param batches - Vertex streams in that rig's local frame.
 * @param maxBytes - Hard cap on unique supplemental buffer storage.
 * @param maxRecords - Hard cap on rig and deformation descriptors.
 * @returns Unique backing buffers, also suitable for postMessage transfer. */
export function rigBuffers(
  rig: AssetRig | undefined,
  batches: readonly Deformable[],
  maxBytes: number,
  maxRecords = 8192,
): Set<ArrayBuffer> {
  const buffers = new Set<ArrayBuffer>();
  const path = "/geometry/rig";
  let bytes = 0,
    records = 0;
  /** @param count - Newly observed bounded records. */
  function charge(count: number) {
    records += count;
    if (records > maxRecords) budget(path, "Rig records exceed budget");
  }
  /** @param stream - Actual array. @param length - Required scalar count.
   * @param unsigned - Sparse indices use explicit unsigned integers. */
  function check(stream: Uint32Array | Float32Array, length: number, unsigned = false) {
    if (
      !(unsigned ? stream instanceof Uint32Array : stream instanceof Float32Array) ||
      !(stream.buffer instanceof ArrayBuffer) ||
      stream.length !== length
    )
      invalid(path, "Invalid deformation stream");
    if (!buffers.has(stream.buffer)) {
      bytes += stream.buffer.byteLength;
      if (bytes > maxBytes) budget(path, "Rig or colour streams exceed budget");
      buffers.add(stream.buffer);
    }
    if (!unsigned && !stream.every(Number.isFinite)) invalid(path, "Non-finite rig or colour data");
  }
  const channels = new Set<string>();
  if (rig) {
    if (rig.stature !== undefined) positive(rig.stature, path);
    charge(rig.joints.length + rig.clips.length + rig.channels.length + rig.expressions.length);
    if (!rig.joints.length) invalid(path, "Missing bind skeleton");
    indexIds(rig.joints, path);
    indexIds(rig.clips, path);
    vector(rig.focus.at, path);
    positive(rig.focus.radius, path);
    if (rig.focus.joint !== undefined) {
      integer(rig.focus.joint, path);
      if (rig.focus.joint >= rig.joints.length) invalid(path, "Missing focus joint");
    }
    if (rig.channelSet !== undefined) parseLocalId(rig.channelSet, path);
    for (const [i, j] of rig.joints.entries()) {
      integer(j.parent, path, -1);
      if (j.parent >= i) invalid(path, "Joint parent must precede its children");
      vector(j.at, path);
    }
    if (rig.attention !== undefined) {
      charge(1);
      const target = rig.attention;
      const wire: unknown = target;
      if (typeof wire !== "object" || wire === null || Array.isArray(wire))
        invalid(path, "Missing head control");
      const bone = rig.joints.find((item) => item.id === target.joint);
      if (!bone || bone.parent < 0) invalid(path, "Expected a non-root head control joint");
      for (const limit of [target.yaw, target.pitch]) {
        positive(limit, path);
        if (limit > Math.PI / 2) invalid(path, "Head rotation exceeds a quarter turn");
      }
    }
    for (const id of rig.channels) {
      parseLocalId(id, path);
      if (channels.has(id)) invalid(path, "Duplicate deformation channel");
      channels.add(id);
    }
    for (const preset of rig.expressions) {
      const values = Object.entries(preset.values);
      charge(values.length);
      for (const [id, w] of values)
        if (!channels.has(id) || !Number.isFinite(w) || w < 0 || w > 1)
          invalid(path, "Invalid expression mix");
    }
    for (const clip of rig.clips) {
      positive(clip.duration, path);
      if (clip.faceKeys !== undefined) {
        const keys = clip.faceKeys;
        if (
          !Array.isArray(keys) ||
          keys.length < 2 ||
          keys.length > 512 ||
          keys[0]?.phase !== 0 ||
          keys[keys.length - 1]?.phase !== 1
        )
          invalid(path, "Facial clock must span the clip from 0 to 1");
        charge(keys.length);
        let last = -1;
        for (const key of clip.faceKeys) {
          if (!Number.isFinite(key.phase) || key.phase <= last || key.phase > 1)
            invalid(path, "Unordered facial keyframe");
          last = key.phase;
          const entries = Object.entries(key.values);
          charge(entries.length);
          for (const [ch, value] of entries)
            if (!channels.has(ch) || !Number.isFinite(value) || value < 0 || value > 1)
              invalid(path, "Unbound or invalid facial keyframe coefficient");
        }
      }

      if (!clip.tracks.length) invalid(path, "Motion clip has no tracks");
      charge(clip.tracks.length);
      const seen = new Set<number>();
      for (const {
        joint,
        rotations,
        translations,
        rotationTimes,
        translationTimes,
      } of clip.tracks) {
        integer(joint, path);
        if (joint >= rig.joints.length || seen.has(joint))
          invalid(path, "Missing or repeated track joint");
        seen.add(joint);
        const frames = rotations.length / 4;
        integer(frames, path, 2);
        check(rotations, frames * 4);
        // Explicit clocks must span the same cycle as the rest of the
        // group, but may use different spacing and independent key counts.
        // Charge their transferable storage just like the samples themselves.
        function clock(times: Float32Array, count: number) {
          integer(count, path, 2);
          check(times, count);
          if (times[0] !== 0 || times[count - 1] !== Math.fround(clip.duration))
            invalid(path, "Key clock must span the complete motion clip");
          for (let i = 1; i < count; i++)
            if (!((times[i] ?? NaN) > (times[i - 1] ?? NaN)))
              invalid(path, "Key times must increase");
        }
        if (rotationTimes !== undefined) clock(rotationTimes, frames);
        if (translationTimes !== undefined) {
          if (!translations) invalid(path, "Key clock without translations");
          clock(translationTimes, translations.length / 3);
        }
        if (translations) check(translations, (translationTimes?.length ?? frames) * 3);
        for (let k = 0; k < rotations.length; k += 4) {
          let squared = 0;
          for (let lane = 0; lane < 4; lane++) squared += (rotations[k + lane] ?? NaN) ** 2;
          if (Math.abs(squared - 1) > 1e-5) invalid(path, "Animation requires unit quaternions");
        }
      }
    }
  }
  for (const { positions, colors, skin } of batches) {
    const n = positions.length / 3;
    if (colors) check(colors, n * 4);
    if (!skin) continue;
    if (!rig) invalid(path, "Missing skeleton for skinned draw");
    check(skin.indices, 4 * n);
    check(skin.weights, 4 * n);
    let sum = 0;
    for (let i = 0; i < 4 * n; i++) {
      const index = skin.indices[i] ?? NaN,
        weight = skin.weights[i] ?? NaN;
      integer(index, path);
      if (index >= rig.joints.length || weight < 0) invalid(path, "Invalid bone influence");
      sum += weight;
      if (i % 4 === 3) {
        if (Math.abs(sum - 1) > 1e-5) invalid(path, "Skin weights must sum to one");
        sum = 0;
      }
    }
    charge(skin.morphs.length);
    const seen = new Set<string>();
    for (const { channel, modulator, vertices, deltas } of skin.morphs) {
      const pair = channel + "/" + (modulator ?? "");
      if (
        !channels.has(channel) ||
        (modulator !== undefined && !channels.has(modulator)) ||
        seen.has(pair)
      )
        invalid(path, "Unknown or duplicate morph binding");
      seen.add(pair);
      check(vertices, vertices.length, true);
      check(deltas, vertices.length * 3);
      let last = -1;
      for (const vertex of vertices) {
        if (vertex <= last || vertex >= n) invalid(path, "Invalid sparse morph vertex");
        last = vertex;
      }
    }
  }
  return buffers;
}
