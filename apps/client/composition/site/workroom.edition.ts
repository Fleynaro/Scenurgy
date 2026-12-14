import type { SiteEditionLink } from "./editions";

/** Exact explicitly linked author/reader. Neither a role name nor a saved shape selects it. */
export const workroomCatalog = "e37fe8290f7e1e4e9aead38107dc40e0de61d2af8a8edf21c1ee8d496a9b051a";

/** @returns The same pinned room suppliers, furnishing and policy for authoring,
 * Worker reconstruction and cold World reads. Participants use the ordinary
 * Site writer under one revision, not a placement-specific writer. */
export async function loadWorkroomSite() {
  return (await import("./workroom-link")).assembleWorkroomSite();
}

export default [
  { catalog: workroomCatalog, load: loadWorkroomSite },
] satisfies readonly SiteEditionLink[];
