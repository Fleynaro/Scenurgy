import { parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  restoreTerrainPortal,
  terrainPortalGeneration,
} from "@scenurgy/nature-pack/portals";
import { describe, expect, it } from "vitest";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import type { PlayerCapability } from "../../../apps/client/player/capabilities/contract";
import { elevation } from "../../../apps/client/player/capabilities/elevation.player";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { subtractiveGround } from "../../../apps/client/player/capabilities/subtractive-ground.player";
import { terrainGenesis } from "../../../apps/client/terrain/terrain-region";

const root = "12345678-0000-4000-8000-0123456789ab";
const defaults = (capability: PlayerCapability) =>
  new Map(capability.parameters.map((input) => [input.id, input.initial]));

describe("player-installed world capabilities", () => {
  it("submits different directed routes through one catalog and retains independently recovered physical meaning", async () => {
    const signal = new AbortController().signal;
    const west = await subtractiveGround.author("41017", root, defaults(subtractiveGround));
    const values = defaults(subtractiveGround);
    for (const [key, value] of [
      ["portal-from-x", "9"],
      ["portal-from-z", "2"],
      ["portal-to-x", "9"],
      ["portal-to-z", "11"],
      ["portal-width", "2"],
      ["portal-headroom", "2"],
    ] as const)
      values.set(key, value);
    const south = await subtractiveGround.author("41017", root, values);
    expect(south.hash).not.toBe(west.hash);
    const base = await subtractiveGround.genesis(south);
    expect(base.catalog).toBe((await subtractiveGround.genesis(west)).catalog);
    // Equivalent quantities in edited raw JSON reduce to the same request as the *second*
    // form, not the first set of example coordinates. No parser round-trip in player code.
    const raw = south.command.replaceAll('"unit":"m","value":2', '"unit":"cm","value":200');
    expect(raw).not.toBe(south.command);
    const direct = await subtractiveGround.review(south, raw);
    expect(direct).toMatchObject({ command: raw, hash: south.hash });
    const writer = new WorldJournal(base);
    expect(
      await (await terrainPortalGeneration(writer)).handle(direct.command, signal),
    ).toMatchObject({
      kind: "Committed",
      outcome: { hash: south.hash },
    });
    const { capability, genesis } = await resolvePlayerCatalog(writer.head().catalog, south);
    expect(capability).toBe(subtractiveGround);
    // Replay supplies only saved events and receipts. The pose, clearances, geometry and
    // reserve belong to the old World, not to currently visible form defaults.
    const replayed = WorldJournal.recover(genesis, writer.captureRootCheckpoint());
    const result = await restoreTerrainPortal(replayed, signal);
    expect(result).toMatchObject({
      placement: { from: [9, 2], to: [9, 11], widthM: 2, headroomM: 2 },
      passage: { axis: "z" },
    });
    expect(result?.mesh.geometry.indices.length).toBeGreaterThan(0);
    expect(replayed.head().commandCursor).toBe(1);
  });

  it("preserves the historical upland root format and refuses unknown or ambiguous installations", async () => {
    const context = allocatePlayerDraft(parseWorldSeed("41017"), root);
    const existing = await terrainGenesis(context.seed, context.identity);
    const actual = await resolvePlayerCatalog(existing.catalog, context);
    expect(actual.capability).toBe(elevation);
    expect(actual.genesis).toEqual(existing);
    // The archive's hash is only a key into a trusted installation; it is never a module
    // identifier or a reason to try the current menu's first provider as a silent fallback.
    await expect(resolvePlayerCatalog("0".repeat(64), context)).rejects.toThrow(/unavailable/i);
    await expect(
      resolvePlayerCatalog(existing.catalog, context, [elevation, elevation]),
    ).rejects.toThrow(/ambiguous/i);
  });

  it("declines foreign and duplicate-key JSON before a World or render device is allocated", async () => {
    const request = await subtractiveGround.author("41017", root, defaults(subtractiveGround));
    await expect(
      subtractiveGround.review(
        request,
        request.command.replace('"seed":"41017"', '"seed":"41018"'),
      ),
    ).rejects.toMatchObject({ path: "/seed" });
    await expect(
      subtractiveGround.review(
        request,
        request.command.replace('"seed":"41017"', '"seed":"41017","seed":"41017"'),
      ),
    ).rejects.toThrow(/duplicate/i);
    // Both capability scopes accept this root namespace, but neither may widen to the
    // other's catalog even if the user pastes a complete, otherwise valid other document.
    await expect(elevation.review(request, request.command)).rejects.toMatchObject({
      path: "/catalog",
    });
    const invalid = defaults(subtractiveGround);
    invalid.set("portal-width", "2e0");
    await expect(subtractiveGround.author("41017", root, invalid)).rejects.toThrow(
      /finite frame metres/,
    );
    invalid.delete("portal-width");
    await expect(subtractiveGround.author("41017", root, invalid)).rejects.toThrow(
      /Missing player/,
    );
  });
});
