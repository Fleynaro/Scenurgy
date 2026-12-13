import { freezeData, type PackPin } from "@scenurgy/contracts";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import { defineRule, ensureExists, entity, require as need } from "@scenurgy/rule-sdk";
import { supportRelation } from "../../semantics/site-stock";
import type { SiteProviderPack } from "./installation";

/** Neutral local Site capability, not a particular shell, floor slot or builder. */
export const siteWorkroomType = "workable:Interior";
/** Binds the activity to this owner. A shape that merely provides shelter does not suffice. */
export const siteWorkroomUse = "workable:use.work";

/** Only explicitly enrolled, physically verified producers can realize this data-only type. */
export const workroomSitePack: SiteProviderPack = freezeData({
  namespace: "workable",
  version: "1.0.0",
  recipes: [],
  symbols: [
    { id: siteWorkroomType, kind: "type", label: "Furnishable workspace inside a measured shell" },
    {
      id: siteWorkroomUse,
      kind: "operation",
      label: "Require seated work on this owner's verified interior floor",
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    },
  ],
  uses: [{ type: siteWorkroomType, operation: siteWorkroomUse }],
  usage: {
    [siteWorkroomType]: "Select any linked interior with an independently checked working floor.",
    [siteWorkroomUse]:
      "Provide a work surface and seated use on the selected interior floor. The director need not name either furnishing or a builder.",
  },
} satisfies SiteProviderPack);

const source = "asset-packs/settlement/specialists/site/workroom.ts";
const room = entity("room", siteWorkroomType, { requestedBy: siteWorkroomUse });
const desk = ensureExists("workroom-policy:surface", "site:Work", {
  owner: room,
  via: supportRelation,
});
const furnished = defineRule({
  id: "workroom-policy:require",
  name: "Furnish an admitted workspace",
  description:
    "Host one working surface on the selected interior and activate its ordinary seated use.",
  source,
  match: room,
  then: [
    desk,
    need("working-floor", supportRelation, room, desk),
    need("seated-use", "site:use.work", desk),
  ],
});

/** @param site - Exact pinned kernel implementing service and support relations.
 * @param workroom - Exact separately installed neutral metadata.
 * @returns One opt-in positive Rule SDK program; it names no stock or floor slot.
 * The existing Site journal verifies every selected geometry and causal edge. */
export async function linkWorkroomSemantics(site: PackPin, workroom: PackPin) {
  if (site.namespace !== "site" || workroom.namespace !== workroomSitePack.namespace)
    throw RangeError("Unlinked workroom policy dependencies");
  return installGenerationPacks([
    {
      id: "workroom-policy",
      semantics: () =>
        Promise.resolve([
          {
            namespace: "workroom-policy",
            version: "1.0.0",
            pack: "Seated interior work",
            source,
            dependencies: [site, workroom],
            rules: [furnished],
            predicates: [],
          },
        ]),
    },
  ]).semantics("site:setting");
}
