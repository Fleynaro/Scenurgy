import { copyFile, mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createServer } from "vite";
import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import type { PlayerControls } from "@scenurgy/player-sdk";
import type * as Registry from "../../../apps/client/player/capabilities/registry";
import { promptWorld } from "../../../apps/client/player/prompt-world";

/** Run the production registry under Vite in a fresh installation. The test supplies only
 * files that a pack would ship. No fixture is ever globbed into the real player build.
 * @param packEntries - Filenames to install under the isolated pack.
 * @param verify - Exercise the resulting registry while its module loader is live.
 * @returns After all reader and filesystem resources have been released. */
async function withInstallation(
  packEntries: readonly string[],
  verify: (registry: typeof Registry) => void | Promise<void>,
) {
  const root = await mkdtemp(join(tmpdir(), "scenurgy-player-"));
  const registryPath = "apps/client/player/capabilities/registry.ts";
  const registryDir = dirname(join(root, registryPath));
  const packDir = join(root, "asset-packs", "survey", "player");
  try {
    await Promise.all([
      mkdir(registryDir, { recursive: true }),
      mkdir(packDir, { recursive: true }),
    ]);
    await Promise.all([
      copyFile(resolve(registryPath), join(root, registryPath)),
      ...packEntries.map((name) =>
        copyFile(
          resolve("tests/integration/player/pack-presentation.fixture.ts"),
          join(packDir, name),
        ),
      ),
      symlink(resolve("node_modules"), join(root, "node_modules"), "junction"),
    ]);
    const server = await createServer({
      root,
      configFile: false,
      logLevel: "silent",
      cacheDir: join(root, "cache"),
      server: { middlewareMode: true, hmr: false, watch: null, ws: false },
      ssr: { noExternal: [/^@scenurgy\//u] },
    });
    try {
      await verify((await server.ssrLoadModule("/" + registryPath)) as typeof Registry);
    } finally {
      await server.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it("discovers a separately bundled presentation, admits its prompt and reopens its exact catalog", async () => {
  await withInstallation(
    ["survey.player.ts"],
    async ({ playerCapabilities, resolvePlayerCatalog }) => {
      expect(playerCapabilities.map((entry) => entry.id)).toEqual(["access-survey"]);
      const [capability] = playerCapabilities;
      if (!capability) throw Error("Missing pack projection");
      const signal = new AbortController().signal;
      const prompt = (type: string) =>
        promptWorld(
          "Survey the east bank",
          "41017",
          "auto",
          playerCapabilities,
          capability,
          {
            translate(input) {
              expect(input).toContain("East survey edge");
              return Promise.resolve(
                JSON.stringify({ kind: "form", type, values: { bank: 30 }, assumptions: [] }),
              );
            },
          },
          signal,
        );
      await expect(prompt("uninstalled")).rejects.toMatchObject({ code: "UnknownVocabulary" });
      const offer = await prompt(capability.id);
      if (offer.kind !== "offer") throw Error("Expected an admitted survey");
      expect(offer.request.ir?.scope.max).toEqual([30, 16, 34]);
      const lock = (await capability.genesis(offer.request)).catalog;
      const recipient = await resolvePlayerCatalog(lock, offer.request);
      expect(recipient.capability).toBe(capability);
      await expect(resolvePlayerCatalog("0".repeat(64), offer.request)).rejects.toThrow(
        /unavailable/iu,
      );
      await expect(
        capability.review(offer.request, offer.request.command.replace(lock, "0".repeat(64))),
      ).rejects.toMatchObject({ path: "/catalog" });

      // The test projection uses only the status port. A real World and receipt back its readout.
      const status = { textContent: "" };
      const controls = { status } as PlayerControls;
      const telemetry = new Telemetry("test-player", false);
      const view = await capability.open(
        { kind: "fresh", request: offer.request },
        controls,
        telemetry,
        signal,
      );
      expect(status.textContent).toBe("access:spanning-surface");
      expect(view.journal.head().commandCursor).toBe(1);
      const checkpoint = view.journal.captureRootCheckpoint();
      view.dispose();
      expect(status.textContent).toBe("");
      const journal = WorldJournal.recover(recipient.genesis, checkpoint);
      const restored = await recipient.capability.open(
        { kind: "restored", journal },
        controls,
        telemetry,
        signal,
      );
      expect(status.textContent).toBe("access:spanning-surface");
      expect(restored.journal.head().commandCursor).toBe(1);
      restored.dispose();
      await telemetry.shutdown();
    },
  );
}, 30_000);

it("refuses to install two presentations with the same menu ID", async () => {
  await expect(withInstallation(["old.player.ts", "new.player.ts"], () => {})).rejects.toThrow(
    /ambiguous player capability/iu,
  );
});
