/** Presentation and admission share the same keys. Regional placement policies
 * remain separate from this list so a new style cannot change the default. */
export const REGIONAL_STYLES = [
  { id: "american", label: "American (original)" },
  { id: "russia", label: "Russian" },
] as const;
export type RegionalStyle = (typeof REGIONAL_STYLES)[number]["id"];
