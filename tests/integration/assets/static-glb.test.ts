import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { importStaticGlb } from "@scenurgy/asset-runtime";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { StaticGlbDesign } from "@scenurgy/asset-runtime";

/** @param value - Authored fixture node or slot name. @returns Stable local identity. */
const key = (value: string) => parseLocalId(value, "");
const model = parseSymbol("fixture:Courier", "");
const metal = parseSymbol("fixture:metal", "");
const identity = [0, 0, 0, 1] as const;
const turn = [0, Math.SQRT1_2, 0, Math.SQRT1_2] as const;
const shift = [0, 1, 2] as const;
const signal = new AbortController().signal;
const limits = { modelBytes: 8192, bytes: 1024, triangles: 32, signal };

/**
 * @param moved - Offset for the authored child from its parent.
 * @param lastIndex - Triangle endpoint, deliberately invalid in one case.
 * @returns Independent binary glTF fixture and separately approved design sidecar.
 */
function fixture(moved: readonly number[] = shift, lastIndex = 2) {
  const document = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: "hull", translation: [2, 0, 0], rotation: turn, children: [1] },
      { name: "drive", translation: moved, mesh: 0 },
    ],
    materials: [{ name: "drive.finish" }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    buffers: [{ byteLength: 78 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 36 },
      { buffer: 0, byteOffset: 72, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: 3, type: "SCALAR" },
    ],
  };
  const json = Buffer.from(JSON.stringify(document), "utf8");
  const jsonBytes = Math.ceil(json.length / 4) * 4;
  const binAt = 20 + jsonBytes,
    binBytes = 80;
  const body = Buffer.alloc(binAt + 8 + binBytes);
  body.write("glTF");
  body.writeUInt32LE(2, 4);
  body.writeUInt32LE(body.length, 8);
  body.writeUInt32LE(jsonBytes, 12);
  body.write("JSON", 16);
  body.fill(0x20, 20, binAt);
  json.copy(body, 20);
  body.writeUInt32LE(binBytes, binAt);
  body.write("BIN\0", binAt + 4);
  const xyz = [0, 0, 0, 1, 0, 0, 0, 1, 0];
  const normals = [0, 0, 1, 0, 0, 1, 0, 0, 1];
  [...xyz, ...normals].forEach((value, i) => body.writeFloatLE(value, binAt + 8 + i * 4));
  [0, 1, lastIndex].forEach((value, i) => body.writeUInt16LE(value, binAt + 80 + i * 2));
  const design: StaticGlbDesign = {
    digest: createHash("sha256").update(body).digest("hex"),
    parts: [
      { id: key("hull"), type: model, pose: { position: [2, 0, 0], rotation: turn } },
      {
        id: key("drive"),
        type: model,
        parent: key("hull"),
        pose: { position: shift, rotation: identity },
      },
    ],
    slots: [
      {
        id: key("drive.finish"),
        part: key("drive"),
        substance: metal,
        appearance: metal,
        optical: { kind: "opaque" },
      },
    ],
  };
  return { body, design };
}

it("imports actual GLB positions and normals through the approved local frames", async () => {
  const { body, design } = fixture();
  const finish = vi.fn();
  const [mesh] = await importStaticGlb(body, design, {
    ...limits,
    observe: () => ({
      child: () => {
        throw new Error("Fixture has no child span");
      },
      finish,
    }),
  });
  if (mesh === undefined) throw new Error("Expected the authored drive surface");
  // A +90-degree yaw sends +X to -Z and +Z to +X. Check the actual
  // decoded and transformed arrays using that explicit independent mapping.
  [4, 1, 0, 4, 1, -1, 4, 2, 0].forEach((value, i) => {
    expect(mesh.positions[i]).toBeCloseTo(value, 6);
  });
  [1, 0, 0, 1, 0, 0, 1, 0, 0].forEach((value, i) => {
    expect(mesh.normals[i]).toBeCloseTo(value, 6);
  });
  expect(mesh.surfaces).toEqual([{ firstIndex: 0, indexCount: 3, slot: "drive.finish" }]);
  expect(finish).toHaveBeenCalledWith("ok", "Imported", {
    "scenurgy.asset.authored_primitives": 1,
  });
});

it("distinguishes approved bytes, local transforms and owned buffer budgets", async () => {
  const { body, design } = fixture();
  await expect(
    importStaticGlb(body, { ...design, digest: "0".repeat(64) }, limits),
  ).rejects.toMatchObject({ code: "InvalidAsset", message: /digest mismatch/ });
  const moved = fixture([0, 1, 2.02]);
  // A catalog could legitimately pin different bytes. Its approval still
  // cannot attest to an unchanged drive pose when the artifact moved it.
  await expect(importStaticGlb(moved.body, moved.design, limits)).rejects.toMatchObject({
    code: "InvalidAsset",
    path: "/model/nodes/1",
    message: /approved part placement/,
  });
  const bad = fixture(shift, 3);
  await expect(importStaticGlb(bad.body, bad.design, limits)).rejects.toMatchObject({
    code: "InvalidAsset",
    message: /outside its vertex array/,
  });
  await expect(importStaticGlb(body, design, { ...limits, triangles: 0 })).rejects.toMatchObject({
    code: "BudgetExceeded",
  });
  const corrupted = Buffer.from(body);
  corrupted.writeUInt32LE(0xffffffff, 12);
  const corruptPin = createHash("sha256").update(corrupted).digest("hex");
  await expect(
    importStaticGlb(corrupted, { ...design, digest: corruptPin }, limits),
  ).rejects.toMatchObject({ code: "InvalidAsset", message: /alignment or length/ });
});
