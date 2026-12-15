import { it, expect } from "vitest";
import { fixtures } from "@scenurgy/streetscape-pack";
it("retains actual advertising artwork on large Far boards without phantom colliders", () => {
  const board = fixtures.find((f) => f.id === "advertising-board");
  if (!board) throw Error("Missing billboard");
  for (const artwork of ["summit", "coast", "skyline", "festival"]) {
    const { geometry, construction } = board.native.buildNative({ artwork }, 2);
    const parts = geometry.flatMap((batch) => batch.surfaces.map((s) => s.slot));
    for (const group of ["motif", "title"])
      expect(parts.some((id) => id.startsWith(group + ".glyph."))).toBe(true);
    expect(construction.colliders.some((c) => c.part.includes(".glyph."))).toBe(false);
  }
});
