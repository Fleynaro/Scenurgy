import { expect, it } from "vitest";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { createSitePromptField } from "../../../apps/client/player/site-editor/prompt";
import {
  sketchVocabulary,
  standardVocabulary,
} from "../../../apps/client/player/site-editor/vocabulary";

it("shows authorized capabilities across installed fixture packs without expanding the prompt budget", async () => {
  const kit = await bundledSite();
  const vocabulary = sketchVocabulary(kit);
  const extension = vocabulary.stockGuide.slice(standardVocabulary.stockGuide.length);
  expect(extension.length).toBeGreaterThan(320);
  expect(extension.length).toBeLessThanOrEqual(600);
  expect(extension.endsWith(" …")).toBe(true);

  // A first-600-characters prefix advertises the early stock namespaces
  // and silently hides later ones. Each of these independent packs now has
  // usable qualified role hints with the same prefix budget.
  const fields = createSitePromptField(vocabulary),
    capabilities = [
      "built:Housing",
      "civic-fixtures:Monument",
      "station-fixtures:Stop",
      "street-fixtures:Barrier",
      "utility-fixtures:WaterFixture",
    ];
  for (const form of capabilities) {
    expect(extension).toContain(form);
    expect(() => fields.encode({ items: [{ id: "needed", form }] })).not.toThrow();
  }
  expect(() =>
    fields.encode({ items: [{ id: "needed", form: "imaginary-pack:Treasure" }] }),
  ).toThrow();

  // This is a prompt representation change only. The exact catalog still
  // allows a fully qualified concrete pin not included as a prompt example.
  const extra = Object.keys(vocabulary.forms).find(
    (type) => type.startsWith("street-fixtures:") && !extension.includes(type),
  );
  if (!extra) throw Error("No deliberately omitted concrete prompt detail");
  expect(() => fields.encode({ items: [{ id: "explicit", form: extra }] })).not.toThrow();
}, 15000);
