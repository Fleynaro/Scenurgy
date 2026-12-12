import type { InstalledLayoutCapability } from "@scenurgy/generation";
import { siteGeneration } from "./generation";
import type { SiteInstallation } from "./installation";

/** @param installation - Trusted provider graph selected before reading commands.
 * @returns A host link for this exact lock. The same generation coordinator
 * grants constraint receipts and validates occupied continuations. A caller
 * cannot switch the current World to this edition by changing its JSON. */
export function siteLayoutCapability(installation: SiteInstallation): InstalledLayoutCapability {
  return {
    catalog: installation.metadata.lock,
    open: (journal, tracing) =>
      siteGeneration(journal, undefined, { ...tracing, installation, recordConstraints: true }),
  };
}
