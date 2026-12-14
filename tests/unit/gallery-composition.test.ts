import { describe, it, expect } from "vitest";
import type { MotionProgram, MotionRequest } from "@scenurgy/asset-sdk";
import { combine, duplicate } from "../../apps/client/gallery/motion/composition";

/** Arbitrary provider order and identifiers, unrelated to the registered examples. */
const first: MotionRequest = {
  version: 1,
  duration: 2,
  seed: 712,
  tracks: [{ kind: "breath", id: "cue" }],
  events: [{ id: "L1.cue", time: 1 }],
  roles: { pivot: "marker" },
};
const second: MotionRequest = {
  version: 1,
  duration: 4,
  seed: 1,
  tracks: [
    { kind: "root", id: "pass", move: [0, 0, 0], start: 0.2, duration: 0.7 },
    {
      kind: "reach",
      id: "pin",
      joint: "pivot",
      target: { space: "prop", id: "socket", at: [0, 0, 0] },
      sync: "cue",
    },
    { kind: "face", id: "after", sync: "pass", channels: { lip: 0.3 }, duration: 0.4 },
  ],
  events: [{ id: "cue", time: 1 }],
  props: [
    {
      id: "socket",
      shape: "sphere",
      size: [0.2, 0.2, 0.2],
      color: "#121212",
      target: { space: "joint", id: "cue", at: [0, 0, 0] },
    },
  ],
};
const program: MotionProgram = {
  sample() {
    throw Error("Placement should not sample a pose.");
  },
  intervals: second.tracks.map((track) => ({ track, start: 1, duration: 3 })),
};
describe("motion composition", () => {
  it("namespaces props and marker dependencies without moving a joint or double-shifting relative syncs", () => {
    for (const offset of [0, 0.25, 2]) {
      const result = combine(first, program, second, program, offset);
      expect(result.seed).toBe(712);
      expect(result.duration).toBe(4 + offset);
      expect(result.tracks[0]).toMatchObject({ id: "cue", duration: 2 });
      expect(result.tracks[1]).toMatchObject({ id: "L2.pass", start: 0.2 + offset });
      expect(result.tracks[2]).toMatchObject({
        id: "L2.pin",
        sync: "L2.cue",
        joint: "pivot",
        duration: 3,
        target: { id: "L2.socket" },
      });
      expect(result.tracks[2]?.start).toBeUndefined();
      expect(result.tracks[3]?.sync).toBe("L2.pass");
      expect(result.events?.[1]).toEqual({ id: "L2.cue", time: 1 + offset });
      expect(result.props?.[0]).toMatchObject({
        id: "L2.socket",
        target: { id: "cue" },
        start: offset,
        duration: 4,
      });
    }
    expect(first.duration).toBe(2);
    expect(second.props?.[0]?.id).toBe("socket");
  });
  it("pins inherited prop clocks when appending late attachments", () => {
    const a = { ...second, props: second.props?.map((p) => ({ ...p, start: 1 })) ?? [] };
    const b = {
      ...second,
      props: second.props?.map((p) => ({ ...p, start: 0.25, duration: 1 })) ?? [],
    };
    expect(
      combine(a, program, b, program, 5).props?.map(({ start, duration }) => [start, duration]),
    ).toEqual([
      [1, 3],
      [5.25, 1],
    ]);
  });
  it("rejects conflicting role assignments and missing timing evidence", () => {
    expect(() =>
      combine(first, program, { ...second, roles: { pivot: "other" } }, program, 0),
    ).toThrow("Conflicting role");
    expect(() =>
      combine(
        first,
        program,
        second,
        {
          sample() {
            throw Error();
          },
        },
        0,
      ),
    ).toThrow("Resolve");
    expect(duplicate(duplicate(first, 0), 0).tracks.map((t) => t.id)).toEqual([
      "cue",
      "copy1",
      "copy2",
    ]);
  });
});
