import { ruleGuide } from "@scenurgy/rule-sdk";
import { circulationRules, circulationSetting } from "./semantics/rules/circulation.rules";
import { installedCirculation } from "./specialists/circulation/catalog";
import { parseLocalId } from "@scenurgy/contracts";
import type { Catalog } from "@scenurgy/contracts";
import type { RuleInspection, RuleTemplate, RuleReference } from "@scenurgy/generation/planning";
import {
  accessPrograms,
  accessPolicyIds,
  accessRuleGuide,
  buildingFrontageOperations,
  frontageRuleGuide,
  frontageDeclarations,
  frontagePrograms,
  siteRules,
  siteRuleGuide,
} from "./index";
import { installedSite, siteContext } from "./specialists/site/catalog";

/** @returns A read-only example binding of formal operands. Its external types have no
 * installation pins and cannot be promoted to installed symbols through template discovery. */
function frontage(): RuleTemplate {
  const required = frontageDeclarations.requiredTypes.map((id) => ({
    id,
    kind: "type" as const,
    label: id.slice(id.indexOf(":") + 1).replace(/([a-z])([A-Z])/gu, "$1 $2"),
  }));
  return {
    id: "frontage",
    name: "Building frontage",
    pack: "Settlement",
    sources: { settlement: "asset-packs/settlement/semantics/building-frontage.ts" },
    guide: frontageRuleGuide,
    definitions: [
      ...required,
      ...frontageDeclarations.vocabulary,
      ...buildingFrontageOperations,
      ...frontageDeclarations.rules.map((s) => ({ ...s, kind: "rule" as const })),
    ],
    usage: Object.fromEntries(
      required.map((s) => [
        s.id,
        "The frontage policy requires the host to supply this type when installing the export.",
      ]),
    ),
    relational: frontagePrograms({
      parcel: parseLocalId("parcel", ""),
      building: parseLocalId("building", ""),
    }),
  };
}

/** @param metadata - Host-verified catalog with any additional linked providers.
 * @param setting - Active discovery scope.
 * @returns Pack knowledge only if the activated site policy pin matches this implementation.
 * The standalone export remains outside this setting and cannot enter a Director request. */
export async function inspect(
  metadata: Catalog,
  setting: string,
): Promise<RuleInspection | undefined> {
  if (setting === circulationSetting) {
    const { pin } = await installedCirculation();
    if (metadata.packPin(pin.namespace)?.digest !== pin.digest) return;
    return {
      pack: "Settlement",
      sources: { circulation: "asset-packs/settlement/semantics/rules/circulation.rules.ts" },
      constructive: circulationRules.map((r) => r.constructive),
      guide: ruleGuide(circulationRules),
    };
  }
  if (setting !== siteContext.setting) return undefined;
  const { pin } = await installedSite();
  if (metadata.packPin(pin.namespace)?.digest !== pin.digest) return undefined;
  return {
    pack: "Settlement",
    sources: { site: "asset-packs/settlement/semantics/site.ts" },
    constructive: siteRules,
    guide: siteRuleGuide(),
  };
}

/** @returns The independent frontage policy and the headless access scope. The reference
 * host links the physical implementations and supplies a verified edition. Its historical
 * access lock predates the optional constructive program in the ingress namespace. */
export async function references(): Promise<readonly RuleReference[]> {
  const { installedGoalAccess, installedAccess } = await import("./specialists/access/catalog");
  const [current, historical] = await Promise.all([installedGoalAccess(), installedAccess()]);
  const project = (edition: typeof current) => ({
    pack: "Settlement",
    sources: {
      access: "asset-packs/settlement/semantics/access-vocabulary.ts",
      ingress: "asset-packs/settlement/semantics/access-vocabulary.ts",
    },
    guide: accessRuleGuide,
    constructive: edition.goals,
    relational: accessPrograms(parseLocalId("owner", "")),
  });
  return [
    frontage(),
    {
      id: "access",
      name: "Physical access",
      setting: accessPolicyIds.setting,
      metadata: current.metadata,
      projections: [project(current)],
      implementations: new Map(current.providers.map((p) => [p.id, p])),
      providerSource: "asset-packs/settlement/specialists/access/catalog.ts",
      historical: [
        {
          name: "Historical access installation",
          metadata: historical.metadata,
          projections: [project(historical)],
        },
      ],
    },
  ];
}
