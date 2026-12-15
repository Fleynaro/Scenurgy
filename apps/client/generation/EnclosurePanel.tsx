import type { Area, Feature } from "@scenurgy/generation-pack";

/** A wall circuit is a district works order, not a roof style. Keep the two
 * references in the draft, even when one was deleted: replacing one half
 * with an inferred wall would invalidate both gates. */
export function EnclosurePanel({
  area,
  features,
  write,
}: {
  area: Area;
  features: readonly Feature[];
  write: (next: Area) => void;
}) {
  if (area.role !== "city" && area.role !== "district") return null;
  const link = area.enclosure;
  const roads = features.filter((f) => f.kind === "line" && f.role === "road");
  const contours = features.filter((f) => f.kind === "area" && f.role === "context");
  function options(items: readonly Feature[], value: string | undefined) {
    return (
      <>
        {value && !items.some((f) => f.id === value) && (
          <option value={value}>Missing: {value}</option>
        )}
        {items.map((f) => (
          <option key={f.id} value={f.id}>
            {f.id}
          </option>
        ))}
      </>
    );
  }
  function belt(key: "inner" | "outer") {
    if (!link) return null;
    const draft = link;
    return (
      <label>
        {key === "outer" ? "Outer wall contour" : "Inner wall contour"}
        <select
          value={draft[key] ?? ""}
          onChange={(e) => {
            const id = e.target.value;
            const next = { ...draft };
            if (id) next[key] = id;
            else if (key === "inner") delete next.inner;
            else delete next.outer;
            write({ ...area, enclosure: next });
          }}
        >
          <option value="">{draft.inner || draft.outer ? "Choose contour…" : "Auto"}</option>
          {options(contours, draft[key])}
        </select>
      </label>
    );
  }
  return (
    <details open={!!link}>
      <summary>Enclosure</summary>
      <p>
        Two medieval wall circuits. Choose a narrow road drawn from outside into town. Cross each
        wall once, at right angles.
      </p>
      <label>
        Gate approach
        <select
          value={link?.approach ?? ""}
          onChange={(e) => {
            const approach = e.target.value;
            const next = { ...area };
            if (approach) next.enclosure = { ...link, approach };
            else delete next.enclosure;
            write(next);
          }}
        >
          <option value="">No enclosure</option>
          {options(roads, link?.approach)}
        </select>
      </label>
      {link && (
        <>
          <p>
            Use a 2.5–6.35 m road. Leave both walls on Auto or draw two Context areas and assign
            both.
          </p>
          {belt("outer")}
          {belt("inner")}
          {!!link.outer !== !!link.inner && (
            <p role="status">
              Both contours are required. The drawing will not generate as a mixed pair.
            </p>
          )}
          {(link.outer || link.inner) && (
            <button
              type="button"
              onClick={() => {
                write({ ...area, enclosure: { approach: link.approach } });
              }}
            >
              Auto both contours
            </button>
          )}
        </>
      )}
    </details>
  );
}
