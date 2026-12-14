import { linkAssetProvider, type InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { HumanBuilder, decodeHuman } from "./builder";
import { operation, parameters } from "./parameters";

/** @param pin - Verified worker edition. @returns A stateless provider with
 * separate decoders for sparse requests and fully specified replay inputs. */
export function linkHuman(pin: PackPin): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: parameters,
    prepared: decodeHuman,
    create: () => new HumanBuilder(pin.digest),
  });
}
