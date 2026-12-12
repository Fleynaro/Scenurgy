import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { apartmentFields, decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { survey } from "@scenurgy/buildings-pack/apartments/survey";

/** @param pins - Only the influences being compared, all unrelated pins stay fixed.
 * @returns A digest of actual geometry excluding materials, labels and identifiers.
 * Equal silhouettes with painted-on ornament would give the same digest. Changing
 * even a single jamb depth, sloping a canopy or removing a pane changes the stock. */
function geometry(pins: Record<string, number>) {
  const p = decodeApartment({ floors: 3, interior: false, customColours: true, ...pins });
  const { d } = survey(p, 273, 0);
  return createHash("sha256")
    .update(
      JSON.stringify(
        d.shapes.map(({ center, size, points, options }) => [
          center,
          size,
          points,
          options.rotateX,
          options.rotateY,
          options.rotateZ,
        ]),
      ),
    )
    .digest("hex");
}

it("changes geometry at intermediate and full strength for each independent style and abandonment", () => {
  const fields = apartmentFields.filter((f) => f.group === "Style mix");
  expect(fields).toHaveLength(21);
  const base = geometry({});
  for (const key of [...fields.map((f) => f.key), "abandonment"]) {
    const intermediate = geometry({ [key]: 0.49 });
    const full = geometry({ [key]: 1 });
    expect(intermediate, key).not.toBe(base);
    expect(full, key).not.toBe(base);
  }
  // The strongest weight can select a roof while weaker influences still
  // affect the architecture. A single winner-take-all style cannot pass.
  const hybrid = { haussmann: 0.96, scifi: 0.57, panel: 0.62 };
  const mixed = geometry(hybrid);
  for (const key of Object.keys(hybrid))
    expect(geometry({ ...hybrid, [key]: 0 }), key).not.toBe(mixed);
}, 15000);
