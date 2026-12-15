import { afterEach, expect, it, vi } from "vitest";
import { games, selectedGame, spaceGame } from "../../apps/client/games/registry";
import {
  admitSpaceRequest,
  admitSpaceSelection,
  openSpace,
  readSpace,
} from "../../apps/client/games/space-launch";

const selection = {
  model: "star-wars/x-wing",
  preset: "Patrol",
  values: { wings: 0.4 },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

it("keeps fleet battles on the same route alongside both ground games", () => {
  expect(games.map(({ id }) => id)).toEqual(["drive", "city", "space"]);
  expect(selectedGame("?game=space")).toBe(spaceGame);
  expect(() => selectedGame("?game=drive&game=space")).toThrow();
  expect(() => selectedGame("?game=custom-module")).toThrow();
});

it("bounds a space session recipe without sharing editable look data", () => {
  const values = { wings: 0.4 };
  const request = admitSpaceRequest({
    pilot: { ...selection, values },
    contacts: [{ model: "star-wars/venator" }, { model: "star-wars/invisible-hand" }],
    quality: "ultra",
    materials: "hd",
    seed: 0xffff_ffff,
  });
  values.wings = 0;
  expect(request.pilot.values).toEqual({ wings: 0.4 });
  for (const bad of [
    { ...request, contacts: [...request.contacts, ...request.contacts] },
    { ...request, seed: Infinity },
    { ...request, quality: "hd" },
    { ...request, materials: "high" },
    { ...request, simulation: { integrity: 0 } },
  ])
    expect(() => admitSpaceRequest(bad)).toThrow();
  for (const bad of [
    { model: "../venator" },
    { model: "vehicles/modern-car" },
    { model: "star-wars/venator?anything" },
    { ...selection, values: { mesh: [[0]] } },
    { ...selection, values: { wings: NaN } },
    { ...selection, values: JSON.parse('{"__proto__":1}') as unknown },
    { ...selection, preset: "x".repeat(129) },
  ])
    expect(() => admitSpaceSelection(bad)).toThrow();
});

it("sends a one-use recipe only to the fresh tab and closes on transfer error", () => {
  const state = new Map<string, string>();
  const storage = {
    setItem(k: string, v: string) {
      state.set(k, v);
    },
    getItem: (k: string) => state.get(k) ?? null,
    removeItem(k: string) {
      state.delete(k);
    },
  };
  const tab = {
    opener: {},
    sessionStorage: storage,
    location: { replace: vi.fn() },
    close: vi.fn(),
  };
  const spawn = vi.fn(() => tab);
  vi.stubGlobal("window", {
    open: spawn,
    location: { origin: "http://127.0.0.1:5173" },
    sessionStorage: storage,
  });
  openSpace({ pilot: selection, quality: "eco" });
  expect(tab.opener).toBeNull();
  expect(tab.location.replace).toHaveBeenCalledWith("http://127.0.0.1:5173/games.html?game=space");
  expect(readSpace()).toEqual({ pilot: selection, quality: "eco" });
  expect(readSpace()).toBeUndefined();
  tab.location.replace.mockImplementationOnce(() => {
    throw Error("Not allowed");
  });
  expect(() => {
    openSpace({ pilot: selection, quality: "eco" });
  }).toThrow();
  expect(tab.close).toHaveBeenCalledTimes(1);
});
