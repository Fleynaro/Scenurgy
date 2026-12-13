import type { SiteCompanionReader } from "./companion-read";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";

/** A checked-in composition root for a content-addressed Site reader. */
export interface SiteEditionLink {
  /** Released digest of the complete catalog, including provider and policy editions. */
  readonly catalog: string;
  /** @returns Trusted installation reconstructed in the calling renderer or worker realm. */
  readonly load: () => Promise<SiteInstallation>;
  /** Optional cold SDK companions, resolved only by an explicit retained viewport. */
  readonly companions?: () => Promise<SiteCompanionReader>;
}

/** @param links - Trusted local declarations discovered by the build.
 * @returns An exact-lock reader. Unknown locks return undefined without invoking a loader.
 * Concurrent reads share one verification. A failed verification is retained in this realm,
 * since substituting another provider would change the meaning of the saved lock. */
export function linkSiteEditions(links: readonly SiteEditionLink[]) {
  const loaders = new Map<string, SiteEditionLink["load"]>();
  const linked = new Map<string, Promise<SiteInstallation>>();
  for (const { catalog, load } of links) {
    if (!/^[0-9a-f]{64}$/u.test(catalog) || typeof load !== "function")
      throw Error("Invalid Site edition declaration");
    if (loaders.has(catalog)) throw Error("Duplicate Site edition: " + catalog);
    loaders.set(catalog, load);
  }

  /** @param catalog - Exact digest supplied by the head or decoded packet.
   * @returns The verified installation promise for a registered digest, or undefined. */
  return (catalog: string): Promise<SiteInstallation> | undefined => {
    const load = loaders.get(catalog);
    if (load === undefined) return;
    const existing = linked.get(catalog);
    if (existing) return existing;
    // Capture the promise before invoking the loader, so simultaneous worker or
    // player reads share the digest check, even when the loader rejects.
    const pending = Promise.resolve().then(async () => {
      const kit = await load();
      if (kit.metadata.lock !== catalog) throw Error("Unlinked site packet edition");
      return kit;
    });
    linked.set(catalog, pending);
    return pending;
  };
}
