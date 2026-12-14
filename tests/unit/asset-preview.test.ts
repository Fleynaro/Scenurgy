import { describe, expect, it } from "vitest";
import { decodeAssetPreview } from "../../apps/client/assets/preview/asset-preview-protocol";
import { decodeAssetViewReply } from "../../apps/client/assets/committed/asset-view-protocol";

const trace = "0123456789abcdef0123456789abcdef";

/** @returns A small cloned job reply with one visible batch and a two-part hierarchy. */
function reply() {
  return {
    kind: "asset.preview.result",
    digest: "a".repeat(64),
    traceId: trace,
    bounds: { min: [0, 0, 0], max: [1, 1, 0] },
    meshes: [
      {
        id: "pad.mesh",
        surfaces: [
          {
            firstIndex: 0,
            indexCount: 3,
            part: "pad",
            slot: "pad.finish",
            appearance: "interior:saddleLeather",
          },
        ],
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
        indices: new Uint16Array([0, 1, 2]),
      },
    ],
    triangles: 1,
    parts: [
      { id: "frame", type: "interior:Seat", ports: [] },
      { id: "pad", type: "interior:Cushion", parent: "frame", ports: ["sit"] },
    ],
  };
}

describe("asset preview reply", () => {
  it("preserves a stable parent, type and port for the visible surface", () => {
    // Parent identity remains usable even when a representation does not
    // emit a separate batch for the ancestor.
    const decoded = decodeAssetPreview(reply(), trace);
    expect(decoded.meshes[0]?.surfaces[0]?.part).toBe("pad");
    expect(decoded.parts[1]).toMatchObject({ parent: "frame", ports: ["sit"] });
  });

  it("rejects inconsistent or oversized attribution before GPU installation", () => {
    const { parts, meshes, ...stamp } = reply();
    // Each bad projection would otherwise enter an ancestry walk or leave
    // a displayed batch with no stable semantic identity.
    const bad = [
      { parts: [parts[1]], meshes },
      {
        parts: parts.map((part) => ({ ...part, parent: part.id === "pad" ? "frame" : "pad" })),
        meshes,
      },
      { parts: [...parts, parts[0]], meshes },
      { parts: [parts[0]], meshes },
      { parts, meshes: [...meshes, ...meshes], triangles: 2 },
      {
        parts: parts.map((part) => ({
          ...part,
          ports: Array.from({ length: 17 }, (_, i) => "port" + String(i)),
        })),
        meshes,
      },
    ];
    for (const input of bad)
      expect(() => decodeAssetPreview({ ...stamp, ...input }, trace)).toThrow();
  });

  it("rejects gaps, overlaps, off-triangle boundaries and unowned surfaces before installation", () => {
    const baseline = reply();
    const mesh = baseline.meshes[0];
    if (mesh === undefined) throw new Error("Missing reference draw");
    const a = {
      firstIndex: 0,
      indexCount: 3,
      part: "pad",
      slot: "pad.finish",
      appearance: "interior:saddleLeather",
    };
    const b = {
      ...a,
      firstIndex: 3,
      part: "frame",
      slot: "frame.finish",
      appearance: "interior:oakOil",
    };
    const project = (surfaces: readonly (typeof a)[]) =>
      decodeAssetPreview(
        {
          ...baseline,
          triangles: 2,
          meshes: [{ ...mesh, indices: new Uint16Array([0, 1, 2, 0, 2, 1]), surfaces }],
        },
        trace,
      );
    expect(project([a, b]).meshes[0]?.surfaces).toEqual([a, b]);
    for (const bad of [
      [a],
      [a, { ...b, firstIndex: 0 }],
      [a, { ...b, firstIndex: 4 }],
      [{ ...a, indexCount: 1 }, b],
      [a, { ...b, part: "unowned" }],
      [a, { ...b, slot: a.slot }],
    ])
      expect(() => project(bad)).toThrow();
  });

  it("requires the requested view hash and the original committed recipe before using render buffers", () => {
    const requestHash = "b".repeat(64);
    const geometry = reply();
    const output = { kind: "asset.view.result", version: 1, requestHash, geometry };
    // Matching view replies can still be stale when the bytes represent
    // another recipe. Neither a valid triangle array nor its trace alone
    // permits CPU upload under the wrong durable binding.
    expect(decodeAssetViewReply(output, requestHash, trace, geometry.digest).triangles).toBe(1);
    expect(() => decodeAssetViewReply(output, "c".repeat(64), trace, geometry.digest)).toThrow(
      /demand/,
    );
    expect(() => decodeAssetViewReply(output, requestHash, trace, "c".repeat(64))).toThrow(
      /committed binding/,
    );
  });
});
