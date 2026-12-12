import { useMemo, useState } from "react";
import { canonicalWearableSlots, wearableLayers } from "@scenurgy/asset-sdk";
import type { Catalog } from "./catalog";
import { matches, packName } from "./catalog";
import { fitting, initialLook } from "./wardrobe";
import type { Garment, Look } from "./wardrobe";
import "./outfit.css";

const labels = new Map(canonicalWearableSlots.map((slot) => [slot.id, slot.label]));
const slotLabel = (id: string) => labels.get(id) ?? id;

/** @param props - Shared immutable appearance, catalog and one history transaction.
 * @returns A provider-neutral wardrobe. A filter never changes the worn pieces.
 * The worker, not this panel, decides whether anatomy and physical fit admit the outfit. */
export function OutfitPanel({
  catalog,
  cards,
  look,
  active,
  select,
  apply,
}: {
  readonly catalog: Catalog;
  readonly cards: ReadonlyMap<string, Garment>;
  readonly look: Look;
  readonly active: string;
  readonly select: (provider: string) => void;
  readonly apply: (next: Look) => void;
}) {
  const [slot, setSlot] = useState(""),
    [layer, setLayer] = useState(""),
    [query, search] = useState("");
  const [choice, pick] = useState("");
  const bodies = catalog.items.filter((c) => c.acceptsEquipment);
  const options = useMemo(() => [...cards.values()], [cards]);
  const slots = useMemo(
    () => [...new Set(options.flatMap((c) => c.wearable.slots))].sort(),
    [options],
  );
  const layers = wearableLayers.filter((value) => options.some((c) => c.wearable.layer === value));
  const sets = (catalog.outfits ?? []).map((s, i) => ({
    key: "set-" + String(i),
    label: s.name + " · " + String(s.providers.length) + " items",
    pieces: s.providers.flatMap((p) => cards.get(p) ?? []),
  }));
  const items = options
    .filter(
      (c) =>
        (!slot || c.wearable.slots.includes(slot)) &&
        (!layer || c.wearable.layer === layer) &&
        (!query || matches(c, query)) &&
        !look.outfit.some((p) => p.provider === c.wearable.id),
    )
    .map((c) => ({ key: c.key, label: c.name + " · " + packName(c.pack), pieces: [c] }));
  const available = [...items, ...(!slot && !layer && !query ? sets : [])];
  const selected = available.find((o) => o.key === choice) ?? available[0];
  const change = fitting(
    cards,
    look.outfit,
    selected?.pieces ?? [],
    bodies.find((b) => b.key === look.key)?.equipmentDefaults,
  );
  const worn = look.outfit
    .flatMap((p) => cards.get(p.provider) ?? [])
    .sort(
      (a, b) => wearableLayers.indexOf(a.wearable.layer) - wearableLayers.indexOf(b.wearable.layer),
    );
  return (
    <section className="outfit-panel" aria-label="Equipment">
      <label>
        Character
        <select
          aria-label="Character builder"
          value={look.key}
          onChange={(e) => {
            const body = bodies.find((c) => c.key === e.currentTarget.value);
            if (body) apply({ ...initialLook(catalog, body), outfit: look.outfit });
          }}
        >
          {bodies.map((b) => (
            <option key={b.key} value={b.key}>
              {b.name} · {packName(b.pack)}
            </option>
          ))}
        </select>
      </label>
      <div className="outfit-picker">
        <input
          type="search"
          value={query}
          aria-label="Find wearables"
          placeholder="Search clothing, armour, packs…"
          onChange={(e) => {
            search(e.currentTarget.value);
          }}
        />
        <div className="outfit-filters">
          <select
            aria-label="Equipment slot"
            value={slot}
            onChange={(e) => {
              setSlot(e.currentTarget.value);
            }}
          >
            <option value="">All slots</option>
            {slots.map((value) => (
              <option key={value} value={value}>
                {slotLabel(value)}
              </option>
            ))}
          </select>
          <select
            aria-label="Equipment layer"
            value={layer}
            onChange={(e) => {
              setLayer(e.currentTarget.value);
            }}
          >
            <option value="">All layers</option>
            {layers.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <select
          aria-label="Wearable or outfit"
          value={selected?.key ?? ""}
          onChange={(e) => {
            pick(e.currentTarget.value);
          }}
        >
          {!selected && <option value="">No more matches</option>}
          {!slot && !layer && !query && !!sets.length && (
            <optgroup label="Outfit sets">
              {sets.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          )}
          {!!items.length && (
            <optgroup label="Individual items">
              {items.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {selected && (
          <p>
            {selected.pieces
              .map((c) =>
                selected.pieces.length === 1
                  ? c.wearable.layer + " · " + c.wearable.slots.map(slotLabel).join(", ")
                  : c.name,
              )
              .join(", ")}
          </p>
        )}
        {change.removed.length > 0 && (
          <p className="replace-warning">Replaces: {change.removed.join(", ")}</p>
        )}
        <button
          className="equip-piece"
          disabled={
            !selected || (!change.removed.length && change.outfit.length === look.outfit.length)
          }
          onClick={() => {
            apply({ ...look, outfit: change.outfit });
            select(selected?.pieces[0]?.wearable.id ?? "");
            pick("");
          }}
        >
          {change.removed.length ? "Replace & equip" : "Equip"}
        </button>
      </div>
      <div className="outfit-heading">
        <h3>Equipped · {worn.length}</h3>
        {!!worn.length && (
          <button
            onClick={() => {
              apply({ ...look, outfit: [] });
            }}
          >
            Clear outfit
          </button>
        )}
      </div>
      {!worn.length ? (
        <p>
          Pick a piece or a full set. Your character’s original clothing returns when you clear the
          outfit.
        </p>
      ) : (
        <div className="outfit-list" role="group" aria-label="Equipped items">
          {worn.map((c) => {
            const id = c.wearable.id;
            return (
              <div key={id} data-wearable={id}>
                <button
                  aria-pressed={id === active}
                  onClick={() => {
                    select(id);
                  }}
                >
                  <span>{c.name}</span>
                  <small>
                    {c.wearable.layer} · {c.wearable.slots.map(slotLabel).join(", ")}
                  </small>
                </button>
                <button
                  title={"Remove " + c.name}
                  aria-label={"Remove " + c.name}
                  onClick={() => {
                    apply({ ...look, outfit: look.outfit.filter((p) => p.provider !== id) });
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
      {cards.get(active) && (
        <div className="piece-heading">
          <h3>{cards.get(active)?.name}</h3>
          <p>{cards.get(active)?.description}</p>
        </div>
      )}
    </section>
  );
}
