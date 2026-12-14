import { describe, expect, it } from "vitest";
import { decodeLevel, planLevel, station } from "@scenurgy/levels-pack";
import type { LevelIntent } from "@scenurgy/levels-pack";

/** This request and its mirror are not Gallery stock. Exact endpoints are
 * recovered by integrating tangent vectors instead of calling the planner. */
const elbow: LevelIntent = {
  rooms: [
    { id: "hatch", at: [-12, 3, 8], shape: "round", width: 11 },
    { id: "atrium", shape: "box", width: 16, height: 8 },
  ],
  links: [
    {
      id: "flight",
      from: "hatch",
      to: "atrium",
      bearing: 23,
      turn: -63,
      rise: 3.7,
      run: 16,
      width: 3.5,
      endWidth: 4.4,
      profile: "square",
      endProfile: "round",
      stairs: true,
      finish: { pipes: 0, lamps: 6 },
    },
  ],
};
describe("level ports", () => {
  it("links different sections, signs, grades and sizes independently of names or list order", () => {
    for (let i = 0; i < 128; i++) {
      const link = {
        ...elbow.links?.[0],
        id: "deck" + String(i),
        from: "hatch",
        to: "atrium",
        turn: (i % 2 ? -1 : 1) * (17 + (i % 75)),
        bearing: i * 2.5,
        rise: i % 3 ? 3.7 : -3.1,
      };
      const request = { ...elbow, links: [link] };
      const layout = planLevel(request, i);
      const run = layout.links[0];
      if (!run) throw Error("No transition");
      expect(run.steps).toBe(Math.ceil(Math.abs(link.rise) / 0.18));
      expect(run.finish.pipes).toBe(0);
      const a = (link.bearing * Math.PI) / 180,
        t = (link.turn * Math.PI) / 180,
        r = run.length / t;
      expect(run.b.at[0] - run.a.at[0]).toBeCloseTo(r * (Math.sin(a + t) - Math.sin(a)), 7);
      expect(run.b.at[2] - run.a.at[2]).toBeCloseTo(r * (Math.cos(a) - Math.cos(a + t)), 7);
      expect(run.b.at[1] - run.a.at[1]).toBeCloseTo(link.rise, 7);
      expect(station(run, 1).at).toEqual(run.b.at);
      expect(station(run, 0).at).toEqual(run.a.at);
      expect(planLevel({ ...request, rooms: [...(request.rooms ?? [])].reverse() }, i)).toEqual(
        layout,
      );
    }
  });
  it("counts distinct deck elevations after, not in addition to, exact and generated climbs", () => {
    for (const rise of [-5, 3.63, 5])
      for (const decks of [2, 3, 4]) {
        const layout = planLevel(
          {
            count: 6,
            decks,
            rooms: [{ id: "north" }, { id: "south" }],
            links: [{ id: "fixed", from: "north", to: "south", run: 15, rise, stairs: true }],
          },
          59,
        );
        const edge = layout.links.find((p) => p.id === "fixed");
        if (!edge) throw Error("Explicit link disappeared");
        expect(edge.b.at[1] - edge.a.at[1]).toBeCloseTo(rise);
        expect(new Set(layout.rooms.map((r) => r.at[1].toFixed(5))).size).toBe(decks);
      }
    expect(() => planLevel({ ...elbow, decks: 1 })).toThrow();
  });
  it("grows sparse demand into a bounded, connected multideck graph", () => {
    for (const seed of [0, 1, 2, 7, 21, 98, 1337, 0xffffffff]) {
      const result = planLevel(
        {
          count: [7, 10],
          decks: 3,
          branching: 0.5,
          curvature: 0.4,
          finish: { abandonment: 1 },
          rooms: [{ id: "boss", finish: { abandonment: 0 } }],
        },
        seed,
      );
      expect(result.rooms.length).toBeGreaterThanOrEqual(7);
      expect(result.links).toHaveLength(result.rooms.length - 1);
      expect(new Set(result.rooms.map((r) => r.at[1])).size).toBe(3);
      expect(result.rooms.find((v) => v.id === "boss")?.finish.abandonment).toBe(0);
      expect(result.links.filter((p) => p.steps)).toHaveLength(2);
      for (const room of result.rooms) expect(room.ports.length).toBeGreaterThan(0);
    }
  });
  it("closes a pinned cycle and rejects a false closing length", () => {
    const rooms = ["a", "b", "c", "d"].map((id, i) => ({
      id,
      at: [i === 1 || i === 2 ? 20 : 0, 0, i > 1 ? 20 : 0] as const,
      width: 8,
      shape: "box" as const,
    }));
    const links = rooms.map((room, i) => ({
      id: "path" + String(i),
      from: room.id,
      to: rooms[(i + 1) % 4]?.id ?? "",
      run: 12,
    }));
    expect(planLevel({ rooms, links }).links).toHaveLength(4);
    expect(() =>
      planLevel({ rooms, links: links.map((p, i) => (i ? p : { ...p, run: 13 })) }),
    ).toThrow();
  });
  it("refuses overlapping rooms, repeated sockets, excessive grades and budget exhaustion", () => {
    const rooms = [{ id: "a" }, { id: "b" }, { id: "c" }];
    const links = [
      { id: "one", from: "a", to: "b", bearing: 12 },
      { id: "two", from: "a", to: "c", bearing: 12 },
    ];
    expect(() => planLevel({ rooms, links })).toThrow();
    expect(() =>
      planLevel({
        rooms: [
          { id: "a", at: [0, 0, 0] },
          { id: "b", at: [1, 0, 1] },
        ],
      }),
    ).toThrow();
    expect(() =>
      planLevel({ ...elbow, links: [{ id: "r", from: "hatch", to: "atrium", run: 2, rise: 4 }] }),
    ).toThrow();
    expect(() => planLevel({ count: 6 }, 3, 1)).toThrow(/budget/);
  });
  it("rejects malformed or silently ignored constraints", () => {
    for (const text of [
      '{"count":2,"count":3}',
      '{"finish":{"pipes":1.5}}',
      '{"x":true}',
      '{"count":[8,3]}',
      '{"rooms":[{"id":"a"},{"id":"a"}]}',
      '{"rooms":[{"id":"a","shape":"round","width":8,"depth":9}]}',
      '{"links":[{"id":"dangling","from":"x","to":"y"}]}',
    ])
      expect(() => decodeLevel(text)).toThrow();
  });
});
