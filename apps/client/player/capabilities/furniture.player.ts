import {
  furnitureWorldCatalogs,
  furnitureWorldFields,
} from "@scenurgy/furniture-pack/world/fields";
import { fixtureRegistration } from "./rigid-fixture/editor";

// Keep the original Dresser handle, including for historical checkpoints.
// Discovery imports small field descriptions, not the heavy rule installation.
if (furnitureWorldFields[0]?.id !== "dresser") throw Error("Missing primary furniture editor");
export const registration = fixtureRegistration({
  order: 67,
  id: "furniture-dresser",
  title: "Dresser with interactions",
  view: "furniture",
  section: "Furniture interactions",
  forms: furnitureWorldFields,
  catalog: (id) => furnitureWorldCatalogs[id],
  async load(id) {
    const { furnitureWorldScenarios } = await import("@scenurgy/furniture-pack/world/scenario");
    return furnitureWorldScenarios.find((item) => item.id === id);
  },
});
