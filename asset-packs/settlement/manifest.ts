import type { GenerationPack } from "@scenurgy/generation/planning";
export const accessModule = Object.freeze({
  id: "settlement:access",
  load: () => import("./specialists/access/world"),
});
export const siteModule = Object.freeze({
  id: "settlement:site",
  load: () => import("./specialists/site"),
});

export const circulationModule = Object.freeze({
  id: "settlement:circulation",
  load: () => import("./specialists/circulation"),
});

/** Lazy trusted registration. Importing the manifest never constructs a model or opens a World. */
export default {
  id: "settlement",
  specialists: [siteModule, accessModule, circulationModule],
  async layouts() {
    const [access, site, circulation] = await Promise.all([
      accessModule.load(),
      siteModule.load(),
      circulationModule.load(),
    ]);
    const [previous, current, survey] = await Promise.all([
      access.installedAccess(),
      access.installedGoalAccess(),
      site.installedSite(),
    ]);
    return [
      ...[previous, current].map(access.accessLayoutCapability),
      circulation.circulationCapability(await circulation.installedCirculation()),
      {
        catalog: survey.metadata.lock,
        open: (journal, tracing) =>
          site.siteGeneration(journal, undefined, { ...tracing, recordConstraints: true }),
      },
    ];
  },
  references: async () => (await import("./inspection")).references(),
  inspect: async (metadata, setting) => (await import("./inspection")).inspect(metadata, setting),
} satisfies GenerationPack;
