import {
  battlePlanets,
  type BattleEra,
  type BattlePlanetId,
} from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { classLabel, eras, factions, roster, type BattleOptions } from "./space/battle-roster";

interface Setup {
  readonly options: BattleOptions;
  readonly change: (value: BattleOptions) => void;
  readonly seed: number;
  readonly model: string;
}

/** @param props - Admitted choices and parent-owned updates.
 * @returns A compact, accessible fleet setup. Every era switch installs its
 * first faction as a unit; stale combinations cannot make it to the worker. */
export function BattleSetup({ options, change, seed, model }: Setup) {
  const { era, side } = options;
  const sides = eras[era];
  const fleet = roster(options, Number.isInteger(seed) ? seed : 0, { model });
  const pilot = options.observe ? undefined : fleet[0];
  const rows = pilot ? fleet.slice(1) : fleet;
  const distinct = new Set(fleet.map((member) => member.id)).size;
  function selectEra(next: BattleEra) {
    change({ ...options, era: next, side: eras[next][0] });
  }
  return (
    <>
      <div className="battle-fields">
        <label>
          Era
          <select
            aria-label="Era"
            value={era}
            onChange={(e) => {
              selectEra(e.currentTarget.value === "empire" ? "empire" : "republic");
            }}
          >
            <option value="republic">Republic · Clone Wars</option>
            <option value="empire">Empire · Civil War</option>
          </select>
        </label>
        {!options.observe && <label>
          Your faction
          <select
            value={side}
            onChange={(e) => {
              change({
                ...options,
                side: sides.find((x) => x === e.currentTarget.value) ?? sides[0],
              });
            }}
          >
            {sides.map((s) => (
              <option key={s} value={s}>
                {factions[s]}
              </option>
            ))}
          </select>
        </label>}
        <label>
          Fighters per side
          <select
            value={options.fighters}
            onChange={(e) => {
              change({ ...options, fighters: Number(e.currentTarget.value) });
            }}
          >
            {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n === 2 ? "2 · Performance" : n === 6 ? "6 · Compact" : n === 8 ? "8 · Standard" : n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Capitals per side
          <select
            value={options.capitals}
            onChange={(e) => {
              change({ ...options, capitals: Number(e.currentTarget.value) });
            }}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
          </select>
        </label>
        <label>
          {options.observe ? "Intensity" : "Difficulty"}
          <select
            value={options.difficulty}
            onChange={(e) => {
              const v = e.currentTarget.value;
              if (v === "relaxed" || v === "standard" || v === "intense")
                change({ ...options, difficulty: v });
            }}
          >
            <option value="relaxed">Relaxed</option>
            <option value="standard">Standard</option>
            <option value="intense">Intense</option>
          </select>
        </label>
        <label>
          Field size
          <select
            value={options.scale}
            onChange={(e) => {
              change({ ...options, scale: Number(e.currentTarget.value) });
            }}
          >
            <option value={0.8}>Close</option>
            <option value={1}>Standard</option>
            <option value={1.3}>Wide</option>
            <option value={1.6}>Expansive</option>
          </select>
        </label>
      </div>
      <label className="battle-support">
        <input
          type="checkbox"
          checked={options.support}
          onChange={(e) => {
            change({ ...options, support: e.currentTarget.checked });
          }}
        />{" "}
        Include support craft
      </label>
      <details className="battle-roster">
        <summary>{fleet.length} ships · {distinct} models · View both fleets</summary>
        {sides.map((s) => {
          const members = rows.filter((row) => row.side === s);
          const manifest = new Map(members.map((p) => [p.id, p]));
          return (
            <section key={s}>
              <strong>{factions[s]}</strong>
              {pilot?.side === s && <p>You · {pilot.name}</p>}
              {Array.from(manifest.values(), (p) => {
                const n = members.filter((m) => m.id === p.id).length;
                return (
                  <p key={p.id}>
                    {n} × {n > 1 ? classLabel(p.name) : p.name} · {p.duty}
                  </p>
                );
              })}
            </section>
          );
        })}
      </details>
    </>
  );
}

/** @param props - Pack identity, never a shader or external texture URL. */
export function OrbitSetup({
  value,
  change,
}: {
  value: BattlePlanetId;
  change: (id: BattlePlanetId) => void;
}) {
  return (
    <label>
      Planet
      <select
        aria-label="Planet"
        value={value}
        onChange={(e) => {
          const next = battlePlanets.find((p) => p.id === e.currentTarget.value);
          if (next) change(next.id);
        }}
      >
        {battlePlanets.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
