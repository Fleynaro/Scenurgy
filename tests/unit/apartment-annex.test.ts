import { expect, it } from "vitest";
import { addition, annexTypes } from "@scenurgy/buildings-pack/apartments/annex";
import { decodeApartment, defaults } from "@scenurgy/buildings-pack/apartments/parameters";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";

const bounds = { minX: -10, back: -6.5, front: 6.5, height: 2.8 };

/** @param s - An emitted box. Only the decorative arch ribs are rotated.
 * @param x - Centreline through the annex.
 * @param width - Door width, metres.
 * @param front - Street limit along +Z.
 * @returns True for a solid obstacle penetrating the first 1.65 m of a
 * 2.25 m high entrance path. The 1 µm tolerance ignores pure boundary contact. */
function blocks(s: Shape, x: number, width: number, front: number) {
  const [a, b, c] = s.center,
    [w, h, d] = s.size;
  return (
    s.options.solid &&
    Math.abs(a - x) < (width + w) / 2 - 1e-6 &&
    b + h / 2 > 1e-6 &&
    b - h / 2 < 2.25 - 1e-6 &&
    c + d / 2 > front - 1.65
  );
}

it("keeps a shared wall single and closes an exposed flank from slab to roof", () => {
  const d = new Draft(0);
  addition(d, defaults, bounds);
  expect(d.groups.size + d.shapes.length).toBe(0);
  for (const annex of ["studio", "wintergarden", "arcade"]) {
    const p = decodeApartment({ annex });
    const joined = new Draft(0),
      separate = new Draft(0);
    addition(joined, p, bounds);
    addition(separate, p, { ...bounds, detached: true });
    expect(joined.shapes.some((s) => s.id === "annex.flank")).toBe(false);
    const wall = separate.shapes.find((s) => s.id === "annex.flank");
    const roof = separate.shapes.find((s) => s.id === "annex.roof");
    if (!wall || !roof) throw Error("Open detached flank");
    expect(wall.options.solid).toBe(true);
    expect(wall.center[0] + wall.size[0] / 2).toBeCloseTo(bounds.minX);
    expect(wall.center[1] - wall.size[1] / 2).toBeCloseTo(0);
    expect(wall.center[1] + wall.size[1] / 2).toBeCloseTo(roof.center[1] - roof.size[1] / 2);
    expect(roof.finish).toBe(annex === "wintergarden" ? "glass" : "roof");
    expect(separate.shapes.some((s) => s.type === "Arch")).toBe(annex === "arcade");
    expect(separate.shapes.filter((s) => s.type === "DoorLeaf")).toHaveLength(
      annex === "arcade" ? 0 : 2,
    );
    // Deliberate obstruction demonstrates that the opening test detects a solid infill.
    expect(
      blocks(
        { ...wall, center: [bounds.minX - p.annexSpan / 2, 1, bounds.front - 0.2] },
        bounds.minX - p.annexSpan / 2,
        p.doorWidth,
        bounds.front,
      ),
    ).toBe(true);
  }
});

it("reserves the full entrance and retains stock identity in 303 combinations across three levels", () => {
  const vocabulary = new Set<string>(annexTypes);
  for (const annex of ["studio", "wintergarden", "arcade"]) {
    for (let i = 0; i <= 100; i++) {
      // Include the widest door on the narrowest footprint and its converse.
      const p = decodeApartment({
        annex,
        annexSpan: 4 + i / 10,
        doorWidth: 1.85 - i * 0.0075,
        abandonment: i / 100,
      });
      const strip = {
        ...bounds,
        height: (1 + (i % 3)) * (2.8 + i * 0.012),
        front: bounds.front + i / 6,
        detached: i % 2 === 0,
      };
      const x = strip.minX - p.annexSpan / 2;
      const slots = new Set<string>();
      let count = Infinity;
      for (const level of [0, 1, 2]) {
        const d = new Draft(level, 230 + i);
        addition(d, p, strip);
        const owners = new Set(["building", ...d.groups.keys(), ...d.shapes.map((s) => s.id)]);
        expect(d.shapes.length).toBeLessThan(count);
        count = d.shapes.length;
        for (const s of d.shapes) {
          if (!s.options.parent || !owners.has(s.options.parent) || !vocabulary.has(s.type))
            throw Error("Unbound annex member " + s.id);
          const key = [s.id, s.type, s.finish, s.options.parent].join("/");
          if (level === 0) slots.add(key);
          else if (!slots.has(key)) throw Error("Changed stock " + s.id);
          if (blocks(s, x, p.doorWidth, strip.front)) throw Error("Blocked passage " + s.id);
          if (!s.options.solid) continue;
          if (
            s.center[0] - s.size[0] / 2 < strip.minX - p.annexSpan - 1e-6 ||
            s.center[0] + s.size[0] / 2 > strip.minX + 1e-6 ||
            s.center[2] - s.size[2] / 2 < strip.back - 1e-6 ||
            s.center[2] + s.size[2] / 2 > strip.front + 1e-6
          )
            throw Error("Contact outside envelope " + s.id);
        }
      }
    }
  }
});
