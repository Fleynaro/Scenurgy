import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { MaterialDefines } from "@babylonjs/core/Materials/materialDefines";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { expect, it } from "vitest";
import { EarthFinish } from "../../../apps/client/generation/earth-finish";

for (const kind of ["soil", "sod"] as const) it("switches the " + kind + " finish on retained materials", () => {
  const engine = new NullEngine();
  try {
    const material = new PBRMaterial("ground", new Scene(engine));
    const plugin = new EarthFinish(material, kind, "standard");
    const defines = new MaterialDefines();
    const vertices = plugin.getCustomCode("vertex");
    expect(vertices).toBeNull();
    for (const tier of ["standard", "hd", "eco", "ultra", "standard"] as const) {
      plugin.setQuality(tier);
      plugin.prepareDefines(defines);
      expect(defines.SCENURGY_EARTH).toBe(tier !== "eco");
      expect(defines.SCENURGY_EARTH_FINE).toBe(tier === "hd" || tier === "ultra");
      expect(defines.SCENURGY_SOD).toBe(kind === "sod" && tier !== "eco");
    }
  } finally {
    engine.dispose();
  }
});
