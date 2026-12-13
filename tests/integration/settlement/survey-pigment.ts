import { createHash } from "node:crypto";
import { canonicalJson } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

/** Only opt in at archives whose historical optical hash includes affected
 * plants or limestone. No physics/contact hash or live archive format changes.
 * Retain the original 45a8616 indexed geometry, alpha and all non-plant
 * non-cavern pigments, including the actual wet, built and road surfaces.
 * @param cavernOwner - Only the named stone/earth gallery whose colour
 * changed. Never exclude a dwelling floor or outcrop sharing a part name.
 * @param mesh - Real cold frame in material submission order. @returns The
 * pre-correction structural pin, then the full corrected optical pin.
 */
export function surveyPigment(mesh: SiteGeometry, cavernOwner?: string) {
  return new SurveyPigment().append(mesh, cavernOwner).finish();
}

/** Two independent checksums for ordered pages and hash-of-page assertions. Structural
 * halves were measured before removing the baked light. Preserve alpha,
 * colour stream length, every index/normal/part/address, and the exact
 * other pigments in mixed batches. Never mutate a received batch. */
export class SurveyPigment {
  private readonly physical = createHash("sha256");
  private readonly optical = createHash("sha256");
  /** @param mesh - Ordered batches. @param cavernOwner - Explicit cavern slot owner if present. @returns Same archive for chaining. */
  append(mesh: SiteGeometry, cavernOwner?: string) {
    for (const b of mesh.batches) {
      let mask: Float32Array | undefined;
      for (const p of b.parts) {
        const plant = p.owner === null && p.part.startsWith("plant:");
        const cave =
          cavernOwner !== undefined &&
          p.owner === cavernOwner &&
          ((b.material === "earth" && (p.part === "floor" || p.part === "approach")) ||
            (b.material === "stone" && ["arch", "vault", "endwall"].includes(p.part)));
        if (!plant && !cave) continue;
        mask ??= b.colors.slice();
        for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
          const k = 4 * Number(b.indices[i]);
          mask[k] = mask[k + 1] = mask[k + 2] = 0;
        }
      }
      const parts = canonicalJson(b.parts);
      for (const h of [this.physical, this.optical])
        h.update(b.material)
          .update(b.positions)
          .update(b.normals)
          .update(h === this.physical && mask ? mask : b.colors)
          .update(b.indices)
          .update(parts);
    }
    return this;
  }
  /** @param mesh - One delivered page. @returns Same archive, preserving the
   * historical page boundaries rather than concatenating raw geometry. */
  page(mesh: SiteGeometry) {
    const p = new SurveyPigment().append(mesh);
    this.physical.update(p.physical.digest("hex"));
    this.optical.update(p.optical.digest("hex"));
    return this;
  }
  /** @param k - Existing scope prefix. @returns Same archive. */
  key(k: string) {
    this.physical.update(k);
    this.optical.update(k);
    return this;
  }
  /** @returns Dual SHA-256: historical shape, corrected full stream. */
  finish() {
    return this.physical.digest("hex") + ":" + this.optical.digest("hex");
  }
}
