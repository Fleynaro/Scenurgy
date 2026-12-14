import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/** Vite resolves extensionless imports by probing extensions in order.
 * Windows can therefore select `composition.ts` before `Composition.tsx`.
 * Compare extensionless source paths case-insensitively on every host. */
it("keeps TypeScript module paths unambiguous on case-insensitive filesystems", () => {
  const paths = new Map<string, string>();
  const collisions: string[] = [];
  for (const root of ["apps", "asset-packs", "packages"]) {
    for (const entry of readdirSync(root, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (
        !entry.isFile() ||
        !/\.[cm]?tsx?$/u.test(entry.name) ||
        /\.d\.ts$/u.test(entry.name)
      )
        continue;
      const path = join(entry.parentPath, entry.name).replaceAll("\\", "/");
      if (/(?:^|\/)(?:node_modules|dist|\.vite)(?:\/|$)/u.test(path)) continue;
      const key = path.replace(/\.[cm]?tsx?$/u, "").toLowerCase();
      const previous = paths.get(key);
      if (previous) collisions.push(`${previous} and ${path}`);
      else paths.set(key, path);
    }
  }
  expect(collisions).toEqual([]);
});
