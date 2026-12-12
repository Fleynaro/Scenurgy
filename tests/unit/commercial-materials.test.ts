import { expect, it } from "vitest";
import { decodeCommercial, styles } from "@scenurgy/buildings-pack/commercial/parameters";
import { palette, substances } from "@scenurgy/buildings-pack/commercial/materials";
import { finishes } from "@scenurgy/buildings-pack/houses/draft";
it("keeps every commercial surface typed through blended styles, abandonment and manual paint", () => {
  for (const key of Object.keys(styles)) {
    const p = decodeCommercial({ [key]: 1, luxury: 0.93, technology: 0.96 });
    const clean = palette(p),
      worn = palette({ ...p, abandonment: 1 });
    const substance = substances(p);
    for (const role of finishes) {
      const name = "buildings:finish." + role;
      expect(substance[role]).toBeTruthy();
      const a = clean[name],
        b = worn[name];
      if (!a || !b) throw Error("Missing finish " + role);
      expect(b.roughness).toBeGreaterThanOrEqual(a.roughness);
      expect(b.roughness).toBeLessThanOrEqual(1);
      expect(b.emission ?? 0).toBe(0);
    }
    const override = { ...p, customColours: true, glassColour: 0x332211 };
    expect(palette(override)["buildings:finish.glass"]?.rgb).toBe(0x332211);
    expect(substances(override)).toEqual(substance);
  }
});
