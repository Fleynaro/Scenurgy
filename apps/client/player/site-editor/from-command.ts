import { decodeStrictJson } from "@scenurgy/contracts";
import { siteType } from "@scenurgy/settlement-pack";
import type { GenerationDraft, OperandDraft, ShapeDraft } from "@scenurgy/contracts";
import type {
  SiteLink,
  SiteSample,
  SiteSketch,
  SiteStyle,
  SketchItem,
} from "@scenurgy/settlement-pack";
import { itemLabels, layers, relations } from "./sketch";
import { readSiteSketch } from "./read";

/** @param command - Already admitted wire bytes from the local installation. Returns only
 * a candidate form projection. The caller must recompile and readmit it under the original
 * root and compare the entire semantic hash before offering the user an editable sketch. */
export function sketchCandidate(command: string): SiteSketch | undefined {
  // Only inspect this shape after authoritative admission. Non-basic operand representations
  // (including registered aliases or alternate geometry) may have no lossless form view.
  const wire = decodeStrictJson(command) as GenerationDraft;
  const scalar = (value: OperandDraft | undefined): number => {
    if (typeof value !== "number") throw Error("Not a basic numeric operand");
    return value;
  };
  const reference = (value: OperandDraft | undefined): string => {
    if (!value || typeof value !== "object" || !("ref" in value)) throw Error("Not a direct role");
    return value.ref;
  };
  const shape = (arg: OperandDraft | undefined): ShapeDraft | undefined =>
    arg && typeof arg === "object" && "shape" in arg ? wire.shapes?.[arg.shape] : undefined;
  const palette = (args: readonly OperandDraft[]): SiteStyle => ({
    period: scalar(args[0]),
    richness: scalar(args[1]),
    hue: scalar(args[2]),
  });
  try {
    const argsOf = (op: string) => wire.constraints.find((c) => c.op === op)?.args ?? [];
    const step = scalar(argsOf("site:resolution")[0]),
      land = argsOf("site:land");
    const samples: SiteSample[] = [],
      links: SiteLink[] = [],
      items = new Map<string, SketchItem>();
    const vocabulary = Object.keys(itemLabels) as SketchItem["form"][];
    for (const entity of wire.entities) {
      const form = vocabulary.find((key) => siteType(key) === entity.type);
      if (!form) return undefined;
      items.set(entity.id, { id: entity.id, form });
    }
    for (const { op, args } of wire.constraints) {
      const kind = (Object.keys(relations) as SiteLink["kind"][]).find(
        (key) => "site:" + key === op,
      );
      if (kind)
        links.push({
          kind,
          from: reference(args[0]),
          to: reference(args[1]),
          distance: scalar(args[2]),
        });
      if (op === "site:paint") {
        const field = shape(args[0]);
        if (field?.kind !== "field") return undefined;
        const layer = (Object.keys(layers) as SiteSample["layer"][]).find(
          (key) => "site:paint." + key === field.channel,
        );
        if (!layer) return undefined;
        for (const [x, z, value] of field.samples) samples.push({ at: [x, z], layer, value });
      }
      if (!["site:at", "site:inside", "site:floors", "site:finish"].includes(op)) continue;
      const id = reference(args[0]),
        item = items.get(id),
        geometry = shape(args[1]);
      if (!item) return undefined;
      if (op === "site:at" && geometry?.kind === "point")
        items.set(id, {
          ...item,
          pin: [geometry.position[0] / step - 0.5, geometry.position[2] / step - 0.5],
        });
      if (op === "site:inside" && geometry?.kind === "volume")
        items.set(id, {
          ...item,
          region: [
            geometry.min[0] / step,
            geometry.min[2] / step,
            geometry.max[0] / step - 1,
            geometry.max[2] / step - 1,
          ],
        });
      if (op === "site:floors") items.set(id, { ...item, floors: scalar(args[1]) });
      if (op === "site:finish") items.set(id, { ...item, style: palette(args.slice(1)) });
    }
    const sketch: SiteSketch = {
      size: wire.scope.max[0] / step,
      cellSize: step,
      style: palette(argsOf("site:palette")),
      relief: scalar(land[0]),
      vegetation: scalar(land[1]),
      rivers: scalar(land[2]),
      lakes: scalar(land[3]),
      samples,
      items: [...items.values()],
      links,
    };
    return readSiteSketch(JSON.stringify(sketch));
  } catch {
    // A previously admitted request can be more expressive than the player controls.
    return undefined;
  }
}
