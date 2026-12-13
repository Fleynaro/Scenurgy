import { expect, it } from "vitest";
import {
  chooseHatchStates,
  decodeHatchStates,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/escape-pod-gallery/scene/plan";

it("applies individual continuous hatch choices without changing their unstated neighbours", () => {
  const selected = decodeHatchStates('{"port.0":1,"starboard.3":0.5}');
  const ids = ["starboard.3", "port.0", "starboard.2"];
  expect([...chooseHatchStates(ids, selected)]).toEqual([
    ["starboard.3", 0.5],
    ["port.0", 1],
    ["starboard.2", 0],
  ]);
  expect([...chooseHatchStates(ids, { "port.0": 0 }, 1)]).toEqual([
    ["starboard.3", 1],
    ["port.0", 0],
    ["starboard.2", 1],
  ]);
});

it("rejects repeated keys, unknown stations, and bytes outside the physical range", () => {
  expect(() => decodeHatchStates('{"port.0":0.3,"port.0":1}')).toThrow();
  expect(() => decodeHatchStates('{"port.0":"1"}')).toThrow();
  expect(() => decodeHatchStates('{"port.0":1.1}')).toThrow();
  expect(() => chooseHatchStates(["port.0", "port.0"], {})).toThrow(/repeated/);
  expect(() => chooseHatchStates(["port.0"], { "port.1": 1 })).toThrow(/does not exist/);
  expect(() => chooseHatchStates(["port.0"], {}, NaN)).toThrow(/finite/);
});
