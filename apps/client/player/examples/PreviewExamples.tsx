import type { GalleryBuilder, GalleryPreset } from "@scenurgy/asset-sdk";
import { presetLink } from "../../gallery/preset-links";

/** A presentation-only contribution. Unlike a portable World draft, this
 * descriptor carries neither values, code for constructing geometry nor a seed. */
type Preview = Pick<GalleryBuilder, "id" | "name" | "description"> & {
  readonly presets: readonly Pick<GalleryPreset, "name" | "description">[];
};

// Match gallery discovery's pack identity without pulling the executable
// gallery catalog, preset layouts or a worker into the authoring screen.
const metadata = import.meta.glob<readonly Preview[]>(
  "../../../../asset-packs/*/gallery-previews.ts",
  { eager: true, import: "default" },
);
const groups = Object.entries(metadata).flatMap(([path, entries]) => {
  const pack = path.split("/").at(-2) ?? "";
  return entries.map((entry) => ({ ...entry, key: pack + "/" + entry.id }));
});

/** @returns Links to independent previews above the ordinary world draft
 * choices, or nothing when no pack opts in. Opening a new tab preserves
 * the current unsaved requirements and any pending authoring work. */
export function PreviewExamples() {
  if (!groups.length) return null;
  return (
    <>
      {groups.map((group) => (
        <section key={group.key} aria-label={group.name} className="example-previews">
          <h2>{group.name}</h2>
          <p>
            {group.description} Edit in Asset Browser (new tab) without changing your world draft.
          </p>
          <div>
            {group.presets.map(({ name, description }) => (
              <a
                key={name}
                href={presetLink(group.key, name)}
                target="_blank"
                rel="noopener noreferrer"
                title={description}
              >
                {name}
              </a>
            ))}
          </div>
        </section>
      ))}
      <h2>World drafts</h2>
    </>
  );
}
