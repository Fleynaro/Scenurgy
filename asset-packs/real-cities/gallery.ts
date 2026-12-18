import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import schema from "./catalogue.generated.json";
/** Discovery reads descriptors only, never the four raw survey tiles, detailed houses or complete scene.
 * Archive data and heavy native builders enter the worker through the explicitly requested branch. */
export default (schema as unknown as Omit<GalleryBuilder, "build">[]).map(
  (row) =>
    ({
      ...row,
      ...(row.id === "perm-kondratovo-karl-marx"
        ? {
            spatial: {
              open: async (v) => (await import("./perm/kondratovo/stream/provider")).open(v),
              cell: async (v, id, lod) =>
                (await import("./perm/kondratovo/stream/provider")).cell(v, id, lod),
            },
          }
        : {}),
      build: async (values) => {
        const all = (await import("./gallery-full")).default,
          owner = all.find((c) => c.id === row.id);
        if (!owner) throw Error("Missing authored builder: " + row.id);
        return owner.build(values);
      },
    }) satisfies GalleryBuilder,
);
