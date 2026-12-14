import type { TreeDetail } from "../tree/canopy-form";

/** Cosmetic communities. A model is shared; position, tilt, pigment and
 * vigour are local environmental responses, never separate World entities. */
export const coverForms = ["tuft", "sedge", "heath", "outcrop"] as const;
export type CoverForm = (typeof coverForms)[number];
export type CoverLevel = TreeDetail;
/** Each part is a single positive-volume shell with two caps. */
export interface CoverShell {
  /** Stable feature key, retained between representations. */ readonly key: string;
  /** Parent on the same model. */ readonly parent?: string;
  /** Geometry family and local annotation. */ readonly kind:
    | "Crown"
    | "Blade"
    | "Spike"
    | "Culm"
    | "Stem"
    | "Sprig"
    | "Shoot"
    | "Boulder"
    | "Flake";
  /** Zero-based turn on a phyllotactic spiral. */ readonly ordinal: number;
  /** Vertices on each closed section. */ readonly rays: number;
  /** Interior sections; cone caps are separate. */ readonly rings: number;
}

/** @param form - Supported stock class.
 * @param level - Near, intermediate or distant. @returns Surface order and
 * exact costs for this LOD. Prefixes select surviving blades in a low
 * discrepancy spiral. Keeping the main shoot separate prevents a seed
 * spike or a leaf spray from acquiring the parent stem's material. */
export function coverParts(form: CoverForm, level: CoverLevel): CoverShell[] {
  if (!coverForms.includes(form) || !Number.isInteger(level) || level < 0 || level > 2)
    throw Error("Invalid ground stock");
  const parts: CoverShell[] = [];
  const add = (
    kind: CoverShell["kind"],
    ordinal: number,
    rays: number,
    rings: number,
    parent?: string,
  ) => {
    const key = kind.toLowerCase() + "-" + String(ordinal);
    parts.push({ key, ordinal, kind, rays, rings, ...(parent && { parent }) });
    return key;
  };
  const select = (near: number, mid: number, far: number) =>
    level === 0 ? near : level === 1 ? mid : far;
  if (form !== "outcrop") add("Crown", 0, select(6, 4, 3), select(2, 2, 1));
  if (form === "outcrop") {
    const stone = add("Boulder", 0, select(11, 7, 5), select(4, 2, 1));
    for (let i = 0; i < select(3, 2, 0); i++)
      add("Flake", i, select(6, 4, 3), select(2, 1, 1), stone);
  } else if (form === "heath") {
    for (let i = 0; i < select(7, 4, 1); i++) {
      // Opposed ray pairs preserve outward smoothing on a leaning axis.
      // Three-sided sections have no opposite edge and can reverse the
      // averaged normal on the oblique face of a heavily splayed cane.
      const wood = add("Stem", i, 4, select(2, 1, 1), "crown-0");
      const sprig = add("Sprig", i, select(6, 5, 6), select(2, 2, 1), wood);
      // Keep the same shoot key on the retained side of each branch,
      // even when reducing each triplet to its foremost lateral bud.
      for (let j = 0; j < select(3, 1, 0); j++) add("Shoot", 3 * i + j, 4, 1, sprig);
    }
  } else {
    if (form === "sedge") {
      const stalk = add("Culm", 0, select(6, 4, 3), select(2, 1, 1), "crown-0");
      add("Spike", 0, select(7, 4, 3), select(3, 2, 1), stalk);
    }
    // Coarsen by omitting secondary blades, not by collapsing the leaf
    // cross-section. Its narrow diamond needs a true front and a back.
    const amount = form === "sedge" ? select(10, 5, 1) : select(13, 7, 2);
    for (let i = 0; i < amount; i++) add("Blade", i, 4, select(3, 2, 1), "crown-0");
  }
  return parts;
}
