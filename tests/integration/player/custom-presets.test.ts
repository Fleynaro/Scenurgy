import { GenerationGateway, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { describe, expect, it } from "vitest";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import { furnishing } from "../../../apps/client/player/capabilities/furnishing.player";
import { elevation } from "../../../apps/client/player/capabilities/elevation.player";
import { subtractiveGround } from "../../../apps/client/player/capabilities/subtractive-ground.player";

const root = "eeeeeeee-1000-4000-8000-000000000001";
const other = "ffffffff-2000-4000-8000-000000000002";
const command = parseDurableId("test:fresh-preset", "");

describe("portable player generation preset", () => {
  it.each([elevation, subtractiveGround, furnishing])(
    "preserves $title intent, including omitted assertions, under a new root and command",
    async (capability) => {
      const seed = "340282366920938463463374607431768211455";
      const request = await capability.author(
        seed,
        root,
        new Map(capability.parameters.map((p) => [p.id, p.initial])),
      );
      const original = await capability.admission(request);
      const wire = request.command
        .replace('"seed":"' + seed + '",', "")
        .replace('"constraints":', '"expectedRevision":0.00,"constraints":');
      const file = await exportGenerationPreset(wire, original.metadata, original.authority);
      expect(file).toContain('"defaultSeed":"' + seed + '"');
      for (const value of [
        request.identity.world,
        request.identity.timeline,
        original.authority.context.continuity,
        original.authority.scope.frame,
        '"commandId"',
        '"world"',
        '"timeline"',
        '"frame"',
      ])
        expect(file).not.toContain(value);
      const data = readGenerationPreset(file);
      const fresh = allocatePlayerDraft(data.seed, other);
      const grant = await capability.admission(fresh);
      const loaded = await data.rebind(grant.metadata, grant.authority, command);
      const admitted = await capability.review(fresh, loaded.command);
      expect(loaded.command).not.toContain('"seed":');
      expect(loaded.command).toContain('"expectedRevision":0.00');
      expect(loaded.command).toContain(fresh.identity.world);
      expect(admitted.hash).toBe(loaded.hash);
      // Re-export is byte-stable for the same intent, despite new writer coordinates and idempotency identity.
      expect(await exportGenerationPreset(loaded.command, grant.metadata, grant.authority)).toBe(
        file,
      );
    },
  );

  it.each(["Match set", "walnut"])(
    "authors one rule for all assigned users with finish %s",
    async (accent) => {
      const values = new Map(furnishing.parameters.map((p) => [p.id, p.initial]));
      values.set("accent", accent);
      // The number of style obligations in the wire stays constant, even when
      // the admitted assignment set grows. Only an explicit timber exception
      // needs singleton finish requirements in this first local-rule subset.
      for (const size of [1, 4, 6]) {
        values.set("seat-count", String(size));
        const request = await furnishing.author("41010", root, values);
        const { metadata, authority } = await furnishing.admission(request);
        const accepted = await new GenerationGateway(metadata, authority).admit(request.command);
        if (accepted.kind !== "Admitted") throw Error("Expected generation");
        const { rules, constraints } = accepted.ir;
        expect(rules).toHaveLength(1);
        expect(rules[0]?.collection).toMatchObject({ owner: "worktop", via: "layout:assigned" });
        expect(rules[0]?.derive).toHaveLength(accent === "Match set" ? 2 : 1);
        expect(constraints.filter((c) => c.id.startsWith("finish."))).toHaveLength(
          accent === "Match set" ? 0 : size,
        );
      }
    },
  );

  it("preserves decimal assertions while refusing rounding, identity injection and unavailable metadata", async () => {
    const request = await elevation.author(
      "41017",
      root,
      new Map(elevation.parameters.map((p) => [p.id, p.initial])),
    );
    const original = await elevation.admission(request),
      { metadata, authority } = original;
    const wire = request.command
      .replace('"seed":"41017"', '"seed":4.1017e4')
      .replace('"value":0.001', '"value":0.00100000000000000001');
    const saved = await exportGenerationPreset(wire, metadata, authority);
    expect(saved).toContain('"seed":4.1017e4');
    expect(saved).toContain('"value":0.00100000000000000001');
    const restored = await readGenerationPreset(saved).rebind(metadata, authority, command);
    expect(restored.command).toContain('"seed":4.1017e4');
    expect(restored.command).toContain('"value":0.00100000000000000001');
    await expect(
      new GenerationGateway(metadata, authority).admit(
        wire.replace("4.1017e4", "41017.000000000000001"),
      ),
    ).rejects.toMatchObject({ path: "/seed" });
    const cases = [
      saved.replace('"intent":{', '"intent":{"world":"other:world",'),
      saved.replace('"extent":{', '"extent":{"frame":"other:frame",'),
      saved.replace('"entities":[{', '"entities":[{"worldRef":"local:nonportable",'),
      saved.replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1'),
      saved.replace('"schemaVersion":1', '"schemaVersion":2'),
      saved.replace('"kind":', '"authorization":"not-a-wire-field","kind":'),
    ];
    for (const tampered of cases) expect(() => readGenerationPreset(tampered)).toThrow();
    // A valid pin still cannot elevate the active spatial grant or install vocabulary.
    const beyond = saved.replace('"min":[-64', '"min":[-6500');
    expect(beyond).not.toBe(saved);
    await expect(
      readGenerationPreset(beyond).rebind(metadata, authority, command),
    ).rejects.toMatchObject({ code: "InvalidRequirement" });
    const foreignOperation = saved.replace("nature:reliefAtLeast", "foreign:uninstalled");
    await expect(
      readGenerationPreset(foreignOperation).rebind(metadata, authority, command),
    ).rejects.toMatchObject({ code: "UnknownVocabulary" });
    const otherGrant = await subtractiveGround.admission(
      allocatePlayerDraft(parseWorldSeed("41017"), other),
    );
    await expect(
      readGenerationPreset(saved).rebind(otherGrant.metadata, otherGrant.authority, command),
    ).rejects.toMatchObject({ path: "/catalogLock" });
    await expect(
      readGenerationPreset(saved.replace('"seed":4.1017e4', '"seed":41018')).rebind(
        metadata,
        authority,
        command,
      ),
    ).rejects.toMatchObject({ path: "/seed" });
    await expect(
      exportGenerationPreset(
        wire.replace('"constraints":', '"expectedRevision":2,"constraints":'),
        metadata,
        authority,
      ),
    ).rejects.toMatchObject({ path: "/expectedRevision" });
  });
});
