import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryMesh,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import {
  circuitControls,
  fields,
  sectionControls,
  skyFields,
  wiring,
  type Circuit,
  type Control,
  type Lod,
  type Section,
} from "./controls";
import { take } from "./projection";

/** @param keys - Physical section members this family can actually edit.
 * @returns An explicit allow-list. Adding a raw loft control must not
 * inadvertently widen the public surface of every editor. */
export function pickedControls<K extends keyof Section>(...keys: K[]) {
  return Object.fromEntries<Control>(keys.map((k) => [k, sectionControls[k]])) as Record<
    K,
    Control
  >;
}

/** @param controls - Family-specific geometry contract.
 * @returns A common inspection stage and value adapter. It only handles
 * envelopes, never chooses an architecture from a name or a preset index. */
export function workshop<K extends keyof Section>(controls: Readonly<Record<K, Control>>) {
  type Profile = Pick<Section, K>;
  const shape = { fields: fields(controls) };
  const inputs = [...skyFields, ...shape.fields, ...fields(circuitControls)];
  const select = (v: GalleryValues) =>
    Object.fromEntries(Object.keys(controls).map((key) => [key, Number(v[key])])) as Profile;
  return {
    fields: inputs,
    select,
    values: (s: Section) => ({ ...wiring, ...select(s), phase: 0, lod: 0, visibility: 9400 }),
    admit: (p: Profile) => select(checkedGalleryValues(shape, p)),
    builder:
      (
        generate: (p: Profile, c: Circuit, phase: number, lod: Lod) => readonly GalleryMesh[],
      ): GalleryBuilder["build"] =>
      (input) => {
        const values = checkedGalleryValues({ fields: inputs }, input);
        const phase = Number(values.phase) / 100;
        const lod = values.lod === 0 ? 0 : values.lod === 1 ? 1 : 2;
        return {
          meshes: generate(select(values), take(values, wiring), phase, lod),
          stage: {
            profile: "landscape",
            floor: "panel",
            elevation: 0.29,
            atmosphere: { phase, visibility: Number(values.visibility) },
          },
        };
      },
  };
}
