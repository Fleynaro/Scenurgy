import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { InstalledLayoutRegistryOptions } from "@scenurgy/generation";
import { crossingGeneration, installedCrossing } from "../crossing/generation";
import { hallGeneration, installedHall } from "../hall/generation";
import { accessGeneration, installedAccess } from "./access-world";

/**
 * Trusted application links for the finite editions served by this entry. Installations resolve
 * independently; neither mutable launch metadata nor a request scenario label selects execution.
 * @param options - Optional shared OpenTelemetry observation factory for the dispatch boundary.
 * @returns One ordinary World.Generate handler serving both installed catalog locks.
 */
export async function installedWorldGeneration(options: InstalledLayoutRegistryOptions = {}) {
  // This table is at the application composition boundary. Geometry providers and contracts
  // do not import the peer fixture or this wiring; adding a link cannot grant new authority
  // to an already saved World with a different pin.
  const links = [
    { installed: installedHall, open: hallGeneration },
    { installed: installedCrossing, open: crossingGeneration },
    { installed: installedAccess, open: accessGeneration },
  ] as const;
  return new InstalledLayoutRegistry(
    await Promise.all(
      links.map(async ({ installed, open }) => ({
        catalog: (await installed()).catalog,
        open,
      })),
    ),
    options,
  );
}
