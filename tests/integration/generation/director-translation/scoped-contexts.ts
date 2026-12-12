import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { ParameterContextDraft } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";

export const scopeInstruction =
  "In the lower ward default to two storeys. Use three in the east ward; keep the gatehouse at its exact existing height.";
export const originalLexeme = "2.0000";
const floors = (value: number) => ({ op: "site:floors", value });
export const oldContext = {
  id: "archivedWaiver",
  roles: ["archive"],
  defaults: [floors(2)],
} satisfies ParameterContextDraft;
export const scopes: readonly ParameterContextDraft[] = [
  { id: "ward", roles: [], defaults: [floors(2)] },
  { id: "lower", parent: "ward", roles: ["cabins", "gate"], defaults: [] },
  { id: "east", parent: "ward", roles: ["lookout"], defaults: [floors(3)] },
];

/** @param kit - Exact active Standard installation.
 * @returns Real editable draft and directly authored equivalent. No World is allocated. */
export function scopeFixture(kit: SiteInstallation) {
  const root = playerGenesis(
    allocatePlayerDraft(parseWorldSeed(650918), "a5267445-48e0-468e-b210-964775b4eb6e"),
    kit.metadata.lock,
  );
  const sketch: SiteSketch = {
    size: 26,
    cellSize: 4.5,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { hue: 131, period: 0.34, richness: 0.42 },
    items: [
      { id: "cabins", form: "house", amount: [2, 2], region: [2, 2, 12, 12] },
      { id: "gate", form: "house", pin: [4, 18], floors: 1 },
      { id: "lookout", form: "house", region: [15, 4, 22, 11] },
      { id: "archive", form: "house", region: [16, 16, 22, 23] },
      { id: "spare", form: "house", region: [8, 16, 13, 23] },
    ],
    samples: [{ at: [13, 13], layer: "forest", value: 0.47 }],
    links: [],
  };
  const base = siteDraft(root, sketch);
  const exact = (contexts: readonly ParameterContextDraft[]) =>
    canonicalJson({ ...base, contexts }).replace(
      '"op":"site:floors","value":2',
      '"op":"site:floors","value":' + originalLexeme,
    );
  return {
    root,
    sketch,
    original: exact([oldContext]),
    manuallyScoped: exact([oldContext, ...scopes]),
  };
}

/** @param contexts - Model candidate rows, not authoritative edits.
 * @param instruction - Exact original input for provenance. @returns Local fixture model JSON. */
export function scopedReply(contexts = scopes, instruction = scopeInstruction) {
  return canonicalJson({
    kind: "proposal",
    edits: contexts.map((value) => ({
      target: "contexts",
      value,
      source: { start: 0, end: instruction.length },
    })),
    assumptions: [],
  }).replace('"op":"site:floors","value":3', '"op":"site:floors","value":3.000');
}
