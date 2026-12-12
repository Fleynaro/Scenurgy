import type { EnvironmentField, EnvironmentProvider } from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import { celestial } from "./orbit";
import { resolveAtmosphere } from "./parameters";
import type { Atmosphere } from "./parameters";
import { illuminate } from "./transport";
import type { SkyFrame } from "./transport";

/**
 * Pure per-observer optical field. This builder has no renderer, network,
 * World or clock dependency; several cameras may seek the same field.
 */
export class SkyBuilder implements EnvironmentProvider<Atmosphere, SkyFrame> {
  /** Public installation identity, not an entity or visible surface ID. */
  public readonly id = parseSymbol("atmosphere:Daylight", "/environment");
  /** Changes to defaults or optical interpretation require a new edition. */
  public readonly version = 1;

  /**
   * @param input - Optional presentation overrides admitted once per edit.
   * @returns A pure field with constant work per sample and no integration history.
   */
  public prepare(input: Partial<Atmosphere> = {}): EnvironmentField<Atmosphere, SkyFrame> {
    const parameters = resolveAtmosphere(input);
    return {
      parameters,
      sample: (seconds) => illuminate(parameters, celestial(parameters, seconds)),
    };
  }
}
