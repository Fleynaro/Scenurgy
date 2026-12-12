import { describe, expect, it } from "vitest";
import { decodeHouse, defaults, houseFields } from "@scenurgy/buildings-pack/houses/parameters";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { checkedValues } from "../../apps/client/gallery/catalog";

describe("residential assignments", () => {
  it("shares the editor schema while admitting continuous independent pins", () => {
    expect(checkedValues({ fields: houseFields }, defaults)).toEqual(defaults);
    expect(decodeHouse({ gothic: 0.734, scifi: 0.92, roof: "flat", floors: 8 })).toMatchObject({
      gothic: 0.734,
      scifi: 0.92,
      roof: "flat",
      floors: 8,
    });
    expect(Object.isFrozen(defaults)).toBe(true);
  });
  it.each([
    { floors: 0 },
    { floors: 2.5 },
    { roof: "unknown" },
    { abandonment: 1.01 },
    { interior: 1 },
    { annexSide: "south" },
    { pitch: NaN },
    { width: Infinity },
    { interior: undefined },
    { wallColour: 0.1 },
    { rooms: 7 },
  ])("rejects invalid assignments %o", (invalid) => {
    expect(() => decodeHouse(invalid)).toThrow();
  });
  it("addresses rather than sequences decoration across levels", () => {
    const a = new Draft(0, 100),
      b = new Draft(2, 100);
    a.random("removed");
    expect(a.random("window")).toBe(b.random("window"));
    expect(a.random("window")).not.toBe(new Draft(0, 101).random("window"));
    a.beam("test", "TimberBrace", "beam", [-1, 1, 0], [2, 5, 0], 0.12, 0.08);
    expect(a.shapes[0]).toMatchObject({ center: [0.5, 3, 0], size: [5, 0.12, 0.08] });
    expect(() => {
      b.box("void", "Wall", "wall", [0, 0, 0], [0, 1, 1]);
    }).toThrow();
  });
});
