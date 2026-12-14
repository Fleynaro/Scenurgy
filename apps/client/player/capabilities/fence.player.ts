import {
  fenceWorldCatalog,
  fenceWorldControl,
  fenceWorldFields,
  fenceWorldTargets,
} from "@scenurgy/streetscape-pack/world/fields";
import { fixtureRegistration } from "./rigid-fixture/editor";

const stroke = fenceWorldFields.fields.find(({ id }) => id === "opening");
if (!stroke) throw Error("Missing gate swing scale");

// The centre is shut; both ends are open. These are UI shortcuts for a
// continuous stroke, never a three-position constraint on the World track.
const scale = {
  min: stroke.min,
  max: stroke.max,
  step: stroke.step,
  unit: "°",
  targets: fenceWorldTargets,
};
export const registration = fixtureRegistration({
  order: 68,
  id: "streetscape-gate",
  title: fenceWorldFields.label,
  view: "fence",
  section: "Gate interactions",
  forms: [fenceWorldFields],
  catalog: () => fenceWorldCatalog,
  scale: (control) => (control.id === fenceWorldControl ? scale : undefined),
  async load() {
    return (await import("@scenurgy/streetscape-pack/world/scenario")).fenceWorldScenario;
  },
});
