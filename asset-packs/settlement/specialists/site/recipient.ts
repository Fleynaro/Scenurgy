import type { InstalledLayoutCapability } from "@scenurgy/generation";
import type { CourseReader } from "../course/activation";
import { siteGeneration, type SiteObserver, type SiteOperation } from "./generation";
import type { WalkApproachReader } from "./walk-approach";
import type { SiteInstallation } from "./installation";

/** @param installation - Trusted provider graph selected before reading commands.
 * @param operation - Optional host-owned worker placement port. Its result is still a proposal.
 * @param ports - Optional measurement and post-commit inspection hooks owned by this session.
 * @returns A host link for this exact lock. The same generation coordinator
 * grants constraint receipts and validates occupied continuations. A caller
 * cannot switch the current World to this edition by changing its JSON. */
export function siteLayoutCapability(
  installation: SiteInstallation,
  operation?: SiteOperation,
  ports: {
    readonly course?: CourseReader;
    readonly inspect?: SiteObserver;
    readonly walkApproach?: WalkApproachReader;
  } = {},
): InstalledLayoutCapability {
  // Snapshot only the named hooks. A later edit to the host's options object
  // cannot swap a measurement provider or override the grant at dispatch.
  const { course, inspect, walkApproach } = ports;
  return {
    catalog: installation.metadata.lock,
    open: (journal, tracing) =>
      siteGeneration(journal, operation, {
        ...tracing,
        installation,
        recordConstraints: true,
        ...(course && { course }),
        ...(inspect && { inspect }),
        ...(walkApproach && { walkApproach }),
      }),
  };
}
