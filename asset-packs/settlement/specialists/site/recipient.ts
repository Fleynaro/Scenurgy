import type { InstalledLayoutCapability } from "@scenurgy/generation";
import { siteGeneration, type SiteOperation } from "./generation";
import type { SiteInstallation } from "./installation";

/** @param installation - Trusted provider graph selected before reading commands.
 * @param operation - Optional host-owned worker placement port. Its result is still a proposal.
 * @returns A host link for this exact lock. The same generation coordinator
 * grants constraint receipts and validates occupied continuations. A caller
 * cannot switch the current World to this edition by changing its JSON. */
export function siteLayoutCapability(
  installation: SiteInstallation,
  operation?: SiteOperation,
): InstalledLayoutCapability {
  return {
    catalog: installation.metadata.lock,
    open: (journal, tracing) =>
      siteGeneration(journal, operation, { ...tracing, installation, recordConstraints: true }),
  };
}
