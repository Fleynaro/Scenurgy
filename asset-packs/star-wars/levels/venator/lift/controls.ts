import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { common, controls, type Channels } from "../bridge/controls";

/** Distinct stops, not a continuous animation slider. Each legal choice
 * corresponds to one real car and one shut pair of remote landing doors. */
const ranges = {
  ...common,
  rise: [6, 220, 0.01, 12, "Finished floor separation (m)", "Shaft"],
  width: [5.6, 9, 0.1, 6, "Shaft width (m)", "Shaft"],
  depth: [5.6, 9, 0.1, 6, "Shaft depth (m)", "Shaft"],
  sillDepth: [0.55, 0.95, 0.05, 0.75, "Exterior sill depth (m)", "Shaft"],
  runnerWidth: [0.08, 0.24, 0.01, 0.16, "Guide width (m)", "Shaft"],
  bandPitch: [1.5, 6, 0.1, 3.2, "Ring frame spacing (m)", "Shaft"],
  leafInset: [0.06, 0.18, 0.01, 0.12, "Landing leaf setback (m)", "Landing"],
  lampCount: [2, 8, 1, 5, "Header lamp bars", "Landing"],
  buttonRows: [2, 8, 1, 5, "Keypad rows", "Landing"],
  guideRows: [1, 5, 1, 3, "Side light rows", "Car"],
  cabinHeight: [3.5, 4, 0.05, 3.7, "Cabin clear height (m)", "Car"],
  coveWidth: [0.15, 0.42, 0.01, 0.28, "Ceiling lens width (m)", "Car"],
} as const;
export type VenatorLiftControls = Channels<typeof ranges> & {
  readonly parkedAt: "lower" | "upper";
};
const c = controls(ranges);
export const venatorLiftFields: readonly GalleryField[] = [
  ...c.fields,
  {
    key: "parkedAt",
    kind: "select",
    group: "Car",
    label: "Occupied stop",
    options: [
      { value: "lower", label: "Lower deck" },
      { value: "upper", label: "Bridge deck" },
    ],
  },
];
export const venatorLiftDefaults: VenatorLiftControls = { ...c.defaults, parkedAt: "lower" };
/** Both the shelf and the composition entry point validate the same recipe. */
export function liftControls(edits: Partial<VenatorLiftControls>) {
  return checkedGalleryValues(
    { fields: venatorLiftFields },
    { ...venatorLiftDefaults, ...edits },
  ) as VenatorLiftControls;
}
