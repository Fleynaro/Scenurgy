import type { GalleryMesh, GalleryValues } from "@scenurgy/asset-sdk";
import { wallLantern, shelteredBrazier } from "./native";
import {
  fireColour,
  lampSurvey,
  periodLightPower,
  type LanternSeat,
  type LightKind,
  type PeriodLightMode,
} from "./profile";

export class PeriodFault extends Error {}

/** @param kind - Native offer. @param edits - Validated sparse author controls.
 * @param sample - Address-keyed [0,1) variation. @returns Same values as the
 * actual model and policy, not an executable recipe or generic street lamp. */
export function fixtureValues(
  kind: LightKind,
  edits: GalleryValues = {},
  sample: (k: string) => number = () => 0.5,
): Readonly<{ controls: Record<string, number>; mode: PeriodLightMode; height: number }> {
  const wall = kind === "wall-oil-lantern";
  const card = wall ? wallLantern : shelteredBrazier;
  const values = wall
    ? {
        width: Math.round(138 + sample("width") * 75),
        depth: Math.round(120 + sample("depth") * 64),
        height: Math.round(178 + sample("height") * 133),
        roof: Math.round(52 + sample("cap") * 48),
        crossbars: Math.floor(sample("guards") * 3),
        arm: Math.round(52 + sample("clear") * 56),
      }
    : {
        radius: Math.round(184 + sample("radius") * 96),
        stand: Math.round(124 + sample("stand") * 121),
        bowl: Math.round(122 + sample("bowl") * 56),
        legs: sample("leg") < 0.4 ? 4 : 3,
      };
  const defaults = {
    ...card.presets[0]?.values,
    ...values,
    brightness: Math.round(36 + 51 * sample("burn")) / 100,
    heat: Math.round(30 + 42 * sample("filter")) / 100,
    metallic: 0.64,
    polish: 0.22,
    wear: Math.round(18 + 39 * sample("soot")) / 100,
    paint: sample("paint") < 0.58 ? 0x40382c : 0x595043,
  };
  const mode = edits.lightMode ?? "auto",
    height = edits.mountHeight ?? Math.round(2640 + sample("bearing") * 350);
  if (mode !== "auto" && mode !== "on" && mode !== "off") throw new PeriodFault("Bad light mode");
  if (
    wall &&
    (typeof height !== "number" || !Number.isInteger(height) || height < 2300 || height > 3460)
  )
    throw new PeriodFault("Wall bearing is 2300…3460 mm above grade");
  const fields = new Map(card.fields.map((f) => [f.key, f]));
  const controls: Record<string, number> = { lod: 0, size: 1 };
  for (const [k, v] of Object.entries({ ...defaults, ...edits })) {
    if (k === "lightMode" || (k === "mountHeight" && wall)) continue;
    const f = fields.get(k);
    if (
      !f ||
      f.kind !== "range" ||
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < f.min ||
      v > f.max ||
      Math.abs((v - f.min) / f.step - Math.round((v - f.min) / f.step)) > 1e-6
    )
      throw new PeriodFault("Unsupported fixture control: " + k);
    if (k === "lod" && Object.hasOwn(edits, k))
      throw new PeriodFault("LOD is owned by the page, not a light dial");
    if (k === "metallic" && v < 0.5) throw new PeriodFault("The mount must remain metal");
    if (k === "size" && v !== 1)
      throw new PeriodFault("Set actual component dimensions to preserve the seat");
    controls[k] = v;
  }
  return { controls, mode, height: wall ? Number(height) : 0 };
}

/** @param kind - Native stock. @param lod - One requested world tier.
 * @param edits - Sparse editable dials. @param sample - Stable seed sampler.
 * @returns Translated transferable meshes and measured mount metadata.
 * A default auto flame reaches the worker as dormant; the host decides how
 * the current hour projects opacity and emission, without mutating this stock. */
export function periodStock(
  kind: LightKind,
  lod: 0 | 1 | 2,
  edits: GalleryValues = {},
  sample?: (k: string) => number,
) {
  const { controls, mode, height } = fixtureValues(kind, edits, sample);
  const part = kind === "wall-oil-lantern" ? wallLantern : shelteredBrazier;
  // The sparse, untrusted edit map was snapped against its actual native
  // range fields above; no emissive textures or undocumented hooks.
  const num = (k: string) => Number(controls[k]);
  const survey =
    kind === "wall-oil-lantern"
      ? lampSurvey.wall({
          height: num("height"),
          plateHeight: num("plateHeight"),
          arm: num("arm"),
          depth: num("depth"),
          flame: num("flame"),
        })
      : lampSurvey.bowl({ stand: num("stand"), bowl: num("bowl") });
  const offset = "plate" in survey ? (height - survey.plate) * 0.001 : 0;
  const checked = { ...controls, lod };
  const source = part.buildNative(checked, lod);
  const color = fireColour(num("heat")),
    brightness = num("brightness");
  const intensity = periodLightPower(mode, 0, brightness);
  const rgb = (v: number) => [(v >>> 16) / 255, ((v >>> 8) & 255) / 255, (v & 255) / 255] as const;
  const warm = rgb(color);
  const slots = new Map(source.construction.slots.map((s) => [s.id, s]));
  const parts = new Map(source.construction.parts.map((s) => [s.id, s.type]));
  const meshes: GalleryMesh[] = source.meshes.flatMap((m) => {
    const flame = m.surfaces?.some((s) => s.part === survey.part) ?? false;
    if (flame && (mode === "off" || brightness === 0)) return [];
    const positions = offset ? m.positions.slice() : m.positions;
    if (offset)
      for (let i = 1; i < positions.length; i += 3) positions[i] = Number(positions[i]) + offset;
    const surfaces = (m.surfaces ?? []).map((r) => {
      const s = slots.get(r.slot),
        type = s && parts.get(s.part);
      if (!s || !type) throw Error("Lost exterior fixture semantic owner");
      return { ...r, partType: type, ...(!flame && { substance: s.substance }) };
    });
    return [
      {
        ...m,
        positions,
        surfaces,
        ...(m.material === "glass"
          ? {
              stock: "glass" as const,
              color: [0.718, 0.648, 0.548] as const,
              opacity: 0.21,
              roughness: 0.237,
            }
          : m.material === "brass"
            ? { stock: "metal" as const, color: rgb(num("trim")) }
            : !flame && m.material !== "ink"
              ? { stock: "metal" as const }
              : {}),
        ...(flame && {
          color: warm,
          opacity: intensity > 0 ? 1 : 0,
          emission: survey.emission * intensity,
        }),
      },
    ];
  });
  const reach = source.construction.bounds.max[2];
  const seat: LanternSeat | undefined =
    kind === "wall-oil-lantern"
      ? {
          normal: [0, 0, 1],
          center: [0, height * 0.001, 0],
          half: [num("plateWidth") * 0.0005, num("plateHeight") * 0.0005],
          reach,
        }
      : undefined;
  const params = {
    ...controls,
    ...(seat && {
      mountHeight: height,
      bearingX: seat.center[0],
      bearingY: seat.center[1],
      bearingZ: 0,
      plateHalfWidth: seat.half[0],
      plateHalfHeight: seat.half[1],
      mountReach: seat.reach,
    }),
    periodLight: true,
    lampX: 0,
    lampY: offset + survey.y * 0.001,
    lampZ: survey.z * 0.001,
    lampRange: survey.range,
    lampCandela: survey.candela,
    lampEmission: survey.emission,
    lightColor: color,
    lightPart: survey.part,
    lightMode: mode,
    brightness,
  } satisfies GalleryValues;
  return { meshes, params, seat };
}
