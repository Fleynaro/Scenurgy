import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Skyline } from "@scenurgy/generation-pack/urban";
import { ENTRY_SCENE_LIMIT } from "@scenurgy/generation-pack/preview/entry-courses";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import { surfaces } from "../../apps/client/generation/materials";
import { sampling } from "../../apps/client/gallery/rendering/quality";

it("caps simultaneous live/staged owner atlases and reclaims the departing batch", () => {
  const skyline = new Skyline({ x: 0, z: 0 }, true);
  skyline.building("house", { x: 20, y: 5, z: 50 }, 0, decodeHouse({ interior: false }));
  const part = skyline.finish();
  const raw = part?.entryCourses;
  if (!part || !raw) throw Error("No horizon texture fixture");
  const engine = new NullEngine();
  // Simulate an admitting WebGL2 capability; this tests leases, not a shader.
  Object.defineProperty(engine, "webGLVersion", { value: 2 });
  const caps = engine.getCaps();
  caps.maxTextureSize = 2048;
  caps.maxTexturesImageUnits = 16;
  caps.standardDerivatives = true;
  const allocate = engine.createRawTexture.bind(engine);
  engine.createRawTexture = (...args) => {
    const texture = allocate(...args);
    texture.isReady = true;
    return texture;
  };
  const scene = new Scene(engine);
  const chart = surfaces(scene, sampling("standard", caps, 64, 64, 1), () => 0, 4, true);
  const count = () => scene.textures.filter((t) => t.name === "Horizon entry courses").length;
  try {
    const initial = Array.from({ length: ENTRY_SCENE_LIMIT / 2 }, () =>
      chart({ ...part, entryCourses: raw.slice() }),
    );
    expect(count()).toBe(initial.length);
    const incoming = Array.from({ length: ENTRY_SCENE_LIMIT / 2 + 5 }, () =>
      chart({ ...part, entryCourses: raw.slice() }),
    );
    for (const hidden of incoming) hidden.setEnabled(false);
    expect(count()).toBe(ENTRY_SCENE_LIMIT);
    expect(new Set([...initial, ...incoming].map((m) => m.material)).size).toBe(1);
    for (const departing of initial) departing.dispose();
    const retiring = chart.sweep();
    while (!retiring.next().done) {
      // Consume the same amortized sweep as the real window owner.
    }
    expect(count()).toBe(ENTRY_SCENE_LIMIT / 2);
    const after = chart({ ...part, entryCourses: raw.slice() });
    expect(count()).toBe(ENTRY_SCENE_LIMIT / 2 + 1);
    // Also exercise an unsupported environment with admitted negative
    // addresses kept in the old-width rendering path and no new texture.
    const legacy = surfaces(scene, sampling("standard", caps, 64, 64, 1));
    const notOptedIn = legacy(part);
    expect(count()).toBe(ENTRY_SCENE_LIMIT / 2 + 1);
    expect(notOptedIn.getVerticesData("courseWidth")?.some((w) => w < 0)).toBe(true);
    after.dispose();
    notOptedIn.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
  expect(scene.textures).toHaveLength(0);
});
