import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type {
  InstalledLayoutCapability,
  InstalledLayoutRegistryOptions,
} from "@scenurgy/generation";
import { accessLayoutCapability, installedAccess } from "./access-world";

/**
 * Link independently verified editions before any director input is read. Unknown
 * catalog locks stay unsupported. Legacy scene readers are explicit test links only.
 * @param options - Optional shared OpenTelemetry observation factory for dispatch.
 * @param additions - Trusted host links, including worker-backed operations such as furnishing.
 * @returns One World.Generate handler for the exact recipient lock.
 */
export async function installedWorldGeneration(
  options: InstalledLayoutRegistryOptions = {},
  additions: readonly InstalledLayoutCapability[] = [],
) {
  const links = additions.map(({ catalog, open }) => ({ catalog, open }));
  return new InstalledLayoutRegistry(
    [accessLayoutCapability(await installedAccess()), ...links],
    options,
  );
}
