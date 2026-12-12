import type { SiteEditionLink } from "./editions";

/** Exact build-linked reader. Authoring needs the separate live Player grant;
 * neither this declaration nor an archive reinterprets v1/c670. */
export const gradeReplayCatalog =
  "ef0d5a0dfb1ef4f054365ac34ecc3c50633ac8ecf34cedcfb4b4529161fe4aa7";

export default [
  {
    catalog: gradeReplayCatalog,
    async load() {
      const [
        { habitatSitePack, layeredRoadSitePack },
        { installReplayableLiteralElevation },
        { indexedGradeReader },
      ] = await Promise.all([
        import("@scenurgy/settlement-pack/specialists/input"),
        import("@scenurgy/settlement-pack/transport/literal-elevation"),
        import("../transport/grade-replay"),
      ]);
      return installReplayableLiteralElevation(
        [habitatSitePack, layeredRoadSitePack],
        indexedGradeReader,
      );
    },
  },
] satisfies readonly SiteEditionLink[];
