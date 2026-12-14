import { outwardTriangle, rigBuffers, type GalleryMesh, type AssetRig } from "@scenurgy/asset-sdk";
import { ContractFault, parseLocalId } from "@scenurgy/contracts";

/** @param x - Candidate PBR factor. @returns True inside the closed unit interval. */
function unit(x: number): boolean {
  return Number.isFinite(x) && x >= 0 && x <= 1;
}

/** @param value - Runtime tuple from a provider. @returns True for three components. */
export function isTriple(value: readonly unknown[]): boolean {
  return value.length === 3;
}

/** @param rig - The only skin palette allowed on this wearer.
 * @returns A per-job verifier tracking actual draw, triangle and backing-store
 * budgets across body and all layers, including fully masked surfaces. */
export function inspectOutfit(rig: AssetRig) {
  const buffers = new Set<ArrayBuffer>();
  let bytes = 0,
    draws = 0,
    triangles = 0,
    ranges = 0;
  /** @param data - Shared views must not hide the cost of the whole allocation. */
  function charge(data: ArrayBufferLike) {
    if (!(data instanceof ArrayBuffer)) throw Error("Non-transferable wearable buffer");
    if (buffers.has(data)) return;
    buffers.add(data);
    bytes += data.byteLength;
    if (bytes > 64 * 1024 * 1024)
      throw new ContractFault("BudgetExceeded", "/equipment", "Equipment byte budget exceeded");
  }
  /** @param meshes - One provider result. @param owner - Source identity for diagnostics. */
  return (meshes: readonly GalleryMesh[], owner: string): void => {
    draws += meshes.length;
    if (!meshes.length || draws > 4096) throw Error("Empty or excessive draws for " + owner);
    for (const mesh of meshes) {
      const { positions: p, normals: n, indices: t, skin, color, flow, detail, surfaces } = mesh;
      triangles += t.length / 3;
      ranges += surfaces?.length ?? 1;
      if (triangles > 500000 || ranges > 8192)
        throw new ContractFault(
          "BudgetExceeded",
          "/equipment",
          "Equipment triangle or range budget exceeded",
        );
      if (
        !(p instanceof Float32Array) ||
        !p.length ||
        p.length % 3 ||
        !(n instanceof Float32Array) ||
        n.length !== p.length ||
        !(t instanceof Uint16Array || t instanceof Uint32Array) ||
        !t.length ||
        t.length % 3 ||
        !skin
      )
        throw Error("Unbound or malformed geometry for " + owner);
      charge(p.buffer);
      charge(n.buffer);
      charge(t.buffer);
      if (flow) charge(flow.buffer);
      if (
        !mesh.part ||
        !mesh.material ||
        !isTriple(color) ||
        !color.every(unit) ||
        [
          mesh.roughness,
          mesh.metallic,
          mesh.weathering,
          mesh.clearFinish,
          mesh.opacity,
          detail?.strength,
          detail?.nap,
        ].some((v) => v !== undefined && !unit(v)) ||
        (detail && !["grain", "fibres", "weave"].includes(detail.kind)) ||
        (mesh.weatheringScale !== undefined &&
          !(Number.isFinite(mesh.weatheringScale) && mesh.weatheringScale > 0)) ||
        (mesh.emission !== undefined && !(Number.isFinite(mesh.emission) && mesh.emission >= 0)) ||
        (detail?.nap !== undefined && detail.kind !== "fibres") ||
        (detail?.kind === "fibres") !== !!flow ||
        (flow &&
          (!(flow instanceof Float32Array) ||
            flow.length !== (2 * p.length) / 3 ||
            !flow.every(Number.isFinite)))
      )
        throw Error("Invalid wearable surface finish for " + owner);
      if (
        !p.every(Number.isFinite) ||
        !n.every(Number.isFinite) ||
        t.some((i) => i >= p.length / 3)
      )
        throw Error("Invalid indexed geometry for " + owner);
      // Check the actual final geometry too: a supplier can adjust a hem
      // or replace a shell after it has passed the fitting helper.
      for (let i = 0; i < n.length; i += 3) {
        const x = n[i] ?? NaN,
          y = n[i + 1] ?? NaN,
          z = n[i + 2] ?? NaN;
        if (Math.abs(x * x + y * y + z * z - 1) > 1e-3)
          throw Error("Invalid wearable normal for " + owner);
      }
      for (let i = 0; i < t.length; i += 3) {
        if (!outwardTriangle(p, n, t, i))
          throw Error("Invalid wearable winding for " + owner + "/" + mesh.part);
      }
      if (surfaces) {
        let next = 0;
        for (const s of surfaces) {
          parseLocalId(s.slot, "/equipment/slot");
          if (
            !s.part ||
            s.firstIndex !== next ||
            !Number.isSafeInteger(s.indexCount) ||
            s.indexCount < 3 ||
            s.indexCount % 3
          )
            throw Error("Invalid surface interval for " + owner);
          next += s.indexCount;
        }
        if (next !== t.length) throw Error("Unmapped surfaces for " + owner);
      }
    }
    for (const buffer of rigBuffers(rig, meshes, 64 * 1024 * 1024)) charge(buffer);
  };
}
