import { EnclosurePanel } from "./EnclosurePanel";
import { useState } from "react";
import { LAND_USE_AREAS, LAND_USES, LIMITS, REGIONAL_STYLES, RIVER_CONTINUATIONS } from "@scenurgy/generation-pack/authoring";
import type {
  Area,
  Context,
  Feature,
  LandUse,
  Need,
  Values,
} from "@scenurgy/generation-pack";
import type { Mode } from "./vectors";
import { label, mm, moveVertex, vertices } from "./vectors";

type Scalar = number | boolean | string;

/** Omit an inherited control. A zero is explicit, never the reset sentinel. */
function change<T extends object>(
  value: T,
  key: string,
  next: Scalar | undefined,
): T {
  const result = { ...value, [key]: next };
  if (next === undefined) Reflect.deleteProperty(result, key);
  return result;
}

/** Defer committing numeric input until blur; intermediate "-" and decimal
 * values should neither jump to zero nor create a history entry per keystroke. */
export function Numeric({
  name,
  value,
  write,
  min,
  max,
  step = "any",
  hint = "Auto",
}: {
  name: string;
  value: number | undefined;
  write: (v: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number | "any";
  hint?: string;
}) {
  return (
    <label className="numeric">
      {name}
      <input
        aria-label={name}
        key={String(value)}
        type="number"
        min={min}
        max={max}
        step={step}
        placeholder={hint}
        defaultValue={value ?? ""}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const field = e.currentTarget;
          if (!field.checkValidity()) {
            field.reportValidity();
            field.value = value?.toString() ?? "";
            return;
          }
          const v = field.value === "" ? undefined : field.valueAsNumber;
          if (v !== value) write(v);
          if (v === undefined) field.value = value?.toString() ?? "";
        }}
      />
    </label>
  );
}

const axes = [
  "density",
  "urbanDetail",
  "urbanSpread",
  "urbanRelief",
  "cultivation",
  "plantCover",
  "cost",
  "centrality",
  "winter",
  "roadWear",
  "wetness",
  "riverfront",
  "parkPaths",
  "industry",
  "overheadUtilities",
  "walkLeftDemand",
  "walkRightDemand",
  "warmth",
  "snow",
  "gothic",
  "royal",
  "scifi",
] as const;
const axisLabels: Partial<Record<(typeof axes)[number], string>> = {
  scifi: "Sci-fi",
  cost: "Affluence / cost",
  centrality: "Urban centre influence",
  winter: "Winter leaf-off",
  roadWear: "Road wear",
  wetness: "Wetness",
  riverfront: "Urban riverfront",
  parkPaths: "Park paths (field opt-in)",
  industry: "Industrial activity intensity",
  overheadUtilities: "Overhead utilities",
  walkLeftDemand: "Local walk · left (Russia)",
  walkRightDemand: "Local walk · right (Russia)",
  warmth: "Climate warmth",
  snow: "Snow cover",
  urbanDetail: "Urban detail",
  urbanSpread: "Urban spread",
  urbanRelief: "Urban relief",
  cultivation: "Field cultivation",
  plantCover: "Natural plant cover",
};
const landUseLabels: Record<LandUse, string> = {
  mixed: "Mixed / default stock",
  residential: "Residential",
  industrial: "Industrial",
  service: "Transport & workshops",
};

/** Each local attribute inherits independently. Never normalize the axes into a style choice. */
export function Mix({
  value = {},
  onChange,
  landUse = false,
}: {
  value: Context | undefined;
  onChange: (context: Context) => void;
  /** An exterior global or drawable ground scope, not an object/line style. */
  landUse?: boolean;
}) {
  return (
    <div className="mix">
      <label>
        Era
        <select
          value={value.era ?? ""}
          onChange={(e) => {
            onChange(change(value, "era", e.target.value || undefined));
          }}
        >
          <option value="">Auto / inherit</option>
          <option value="medieval">Medieval</option>
          <option value="modern">Modern</option>
          <option value="scifi">Sci-fi</option>
        </select>
      </label>
      <label>
        Regional style
        <select
          value={value.region ?? ""}
          onChange={(e) => {
            onChange(change(value, "region", e.target.value || undefined));
          }}
        >
          <option value="">Auto / inherit</option>
          {REGIONAL_STYLES.map(({ id, label: name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Building tradition
        <select
          value={value.tradition ?? ""}
          onChange={(e) => {
            onChange(change(value, "tradition", e.target.value || undefined));
          }}
        >
          <option value="">Auto / inherit</option>
          <option value="timber-merchant">Timber merchant (medieval)</option>
          <option value="warm-masonry">Warm masonry (medieval)</option>
          <option value="rural-croft">Croft hamlet (medieval)</option>
        </select>
      </label>
      {landUse && (
        <label title="Auto inherits the wider plan; Mixed explicitly cancels an exclusive district.">
          District land use
          <select
            value={value.landUse ?? ""}
            onChange={(e) => {
              const selected = LAND_USES.find((use) => use === e.currentTarget.value);
              onChange(change(value, "landUse", selected));
            }}
          >
            <option value="">Auto / inherit</option>
            {LAND_USES.map((use) => <option key={use} value={use}>{landUseLabels[use]}</option>)}
          </select>
        </label>
      )}
      {axes.map((key) => {
        const level = value[key];
        const title = axisLabels[key] ?? label(key);
        return (
          <div className="axis" key={key}>
            <span>{title}</span>
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              aria-label={title}
              value={level ?? 0.5}
              className={level === undefined ? "inherited" : ""}
              aria-valuetext={level === undefined ? "Inherit" : String(level)}
              onPointerUp={(e) => {
                if (level === undefined)
                  onChange(change(value, key, e.currentTarget.valueAsNumber));
              }}
              onChange={(e) => {
                onChange(change(value, key, e.target.valueAsNumber));
              }}
            />
            <button
              title={level === undefined ? "Pin at 0.5" : "Remove override"}
              aria-label={(level === undefined ? "Set " : "Reset ") + title}
              onClick={() => {
                onChange(
                  change(value, key, level === undefined ? 0.5 : undefined),
                );
              }}
            >
              {level === undefined ? "Auto" : `${String(level.toFixed(2))} ×`}
            </button>
          </div>
        );
      })}
    </div>
  );
}
const classes: Record<Mode, readonly string[]> = {
  exterior: [
    "building",
    "house",
    "apartment",
    "commercial",
    "industrial",
    "tavern",
    "coaching-inn",
    "merchant-house",
    "market-stall",
    "draw-well",
    "stock-trough",
    "tree",
    "shrub",
    "grass",
    "rock",
    "flower",
    "fence",
    "street-light",
    "bench",
    "planter",
    "shelter",
  ],
  interior: [
    "sofa",
    "chair",
    "table",
    "bed",
    "bookshelf",
    "armchair",
    "stool",
    "desk",
    "kettle",
    "potted-plant",
    "vase",
    "lantern",
    "laptop",
    "refrigerator",
    "coffee-table",
  ],
};

/** Typed scalar overrides are explicit. Keeping them across class changes
 * allows the resolver to flag a bad combination instead of losing intent. */
function Overrides({
  params = {},
  set,
}: {
  params: Values | undefined;
  set: (params: Values) => void;
}) {
  const [name, setName] = useState(""),
    [text, setText] = useState("");
  const kind = (value: string): Scalar =>
    value === "true"
      ? true
      : value === "false"
        ? false
        : value.trim() !== "" && Number.isFinite(Number(value))
          ? Number(value)
          : value;
  return (
    <div className="overrides">
      {Object.entries(params).map(([k, v]) => (
        <div key={k}>
          <span>
            {k}: {String(v)}
          </span>
          <button
            aria-label={`Remove ${String(k)}`}
            onClick={() => {
              set(change(params, k, undefined));
            }}
          >
            ×
          </button>
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          set(change(params, name, kind(text)));
          setName("");
          setText("");
        }}
      >
        <input
          aria-label="Parameter name"
          placeholder="width"
          required
          value={name}
          pattern={"[A-Za-z][A-Za-z0-9_\\-]{0,63}"}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <input
          aria-label="Parameter value"
          placeholder="12"
          required
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <button aria-label="Set parameter" type="submit">
          +
        </button>
      </form>
    </div>
  );
}

function yawInput(
  value: number | undefined,
  write: (yaw: number | undefined) => void,
) {
  return (
    <Numeric
      name="Heading (°)"
      min={-360}
      max={360}
      value={
        value === undefined
          ? undefined
          : Number(((value * 180) / Math.PI).toFixed(5))
      }
      write={(v) => {
        write(v === undefined ? undefined : (v * Math.PI) / 180);
      }}
    />
  );
}

/** @param props - One requested class either pinned directly or repeated inside its host region. */
function Demand<T extends Need>({
  need,
  mode,
  onChange,
  pin = false,
}: {
  need: T;
  mode: Mode;
  onChange: (need: T) => void;
  pin?: boolean;
}) {
  return (
    <div className="demand">
      <label>
        Object class
        <input
          list={!pin && mode === "exterior" ? "eligible-area-classes" : "eligible-classes"}
          type="text"
          value={need.classId}
          onChange={(e) => {
            onChange({ ...need, classId: e.target.value });
          }}
        />
      </label>
      {!pin &&
        yawInput(need.yaw, (v) => {
          onChange(change(need, "yaw", v));
        })}
      <details>
        <summary>Child context</summary>
        <Mix
          value={need.context}
          onChange={(context) => {
            onChange({ ...need, context });
          }}
        />
      </details>
      <details>
        <summary>Provider &amp; controls</summary>
        <label>
          Provider ID
          <input
            type="text"
            placeholder="Auto"
            value={need.providerId ?? ""}
            onChange={(e) => {
              onChange(change(need, "providerId", e.target.value || undefined));
            }}
          />
        </label>
        <p>
          {mode === "exterior"
            ? "Building controls include width, depth (m) and floors."
            : "Sofa controls include width, depth (m), seats and wear."}{" "}
          Unsupported controls are reported on generation.
        </p>
        <Overrides
          params={need.params}
          set={(params) => {
            onChange({ ...need, params });
          }}
        />
      </details>
    </div>
  );
}

function Quotas({
  feature,
  mode,
  set,
}: {
  feature: Area;
  mode: Mode;
  set: (value: Feature) => void;
}) {
  const needs = feature.required ?? [];
  return (
    <section className="requirements">
      <h3>Required within area</h3>
      {needs.map((need, i) => {
        const replace = (value: typeof need) => {
          set({
            ...feature,
            required: needs.map((old, j) => (i === j ? value : old)),
          });
        };
        return (
          <details open key={need.id}>
            <summary>{need.id}</summary>
            <Numeric
              name="Count"
              value={need.count}
              write={(n) => {
                replace(change(need, "count", n));
              }}
              min={1}
              max={LIMITS.required}
              step={1}
              hint="1"
            />
            <Demand need={need} mode={mode} onChange={replace} />
            <button
              className="remove"
              onClick={() => {
                set({ ...feature, required: needs.filter((_, j) => i !== j) });
              }}
            >
              Remove request
            </button>
          </details>
        );
      })}
      <button
        onClick={() => {
          let i = needs.length + 1;
          while (needs.some((n) => n.id === `need-${String(i)}`)) i++;
          set({
            ...feature,
            required: [
              ...needs,
              {
                id: `need-${String(i)}`,
                classId: mode === "exterior" ? "house" : "chair",
                count: 1,
              },
            ],
          });
        }}
      >
        + Require an object
      </button>
    </section>
  );
}

/** One focused vertex at a time keeps large rings and imported maps editable on a handset. */
export function Inspector({
  features,
  feature,
  mode,
  vertex,
  onChange,
  remove,
}: {
  feature: Feature;
  features: readonly Feature[];
  mode: Mode;
  vertex: number;
  onChange: (value: Feature, vertex?: number) => void;
  remove: () => void;
}) {
  const ps = vertices(feature),
    index = Math.min(ps.length - 1, vertex),
    p = ps[index];
  const put = (value: Feature) => {
    onChange(value, index);
  };
  const raisedTram =
    feature.kind === "line" && feature.role === "tram" && !!feature.height;
  const isRoom =
    feature.kind === "point" &&
    ["room", "entry", "exit"].includes(feature.role);
  // Point authoring stays independent of district-wide street surveys.
  const fairDistrict=feature.kind==="area" && feature.role==="district" && feature.context?.landUse==="mixed";
  const pinClasses = mode === "exterior" && feature.kind === "point" && feature.role === "object"
    ? [...classes.exterior, "amusement-court"]
    : classes[mode];
  return (
    <>
      <h2>
        {label(feature.role)} · {feature.id}
      </h2>
      {mode === "exterior" && <datalist id="eligible-area-classes">
        {[...classes.exterior, "sports-court", ...(fairDistrict?["amusement-court"]:[])].map(key => <option key={key} value={key} />)}
      </datalist>}
      <datalist id="eligible-classes">
        {pinClasses.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>
      {feature.kind !== "point" && (
        <label>
          Vertex
          <select
            value={index}
            onChange={(e) => {
              onChange(feature, Number(e.target.value));
            }}
          >
            {ps.map((_, i) => (
              <option value={i} key={i}>
                {i + 1} / {ps.length}
              </option>
            ))}
          </select>
        </label>
      )}
      {p && (
        <div className="pair">
          {(["x", "z"] as const).map((key) => (
            <Numeric
              key={key}
              name={`${String(key.toUpperCase())} (m)`}
              value={p[key]}
              min={-LIMITS.coordinate}
              max={LIMITS.coordinate}
              write={(v) => {
                if (v !== undefined)
                  put(moveVertex(feature, index, { ...p, [key]: v }));
              }}
            />
          ))}
        </div>
      )}
      {feature.kind !== "point" && p && (
        <div className="pair">
          <button
            disabled={ps.length >= LIMITS.verticesPerFeature}
            onClick={() => {
              const next =
                ps[index + 1] ?? (feature.kind === "area" ? ps[0] : undefined);
              const before = ps[index - 1] ?? p;
              const q = next
                ? mm({ x: (p.x + next.x) / 2, z: (p.z + next.z) / 2 })
                : mm({ x: 2 * p.x - before.x, z: 2 * p.z - before.z });
              onChange(
                {
                  ...feature,
                  points: [
                    ...ps.slice(0, index + 1),
                    q,
                    ...ps.slice(index + 1),
                  ],
                },
                index + 1,
              );
            }}
          >
            Insert vertex
          </button>
          <button
            disabled={ps.length <= (feature.kind === "area" ? 3 : 2)}
            onClick={() => {
              onChange(
                { ...feature, points: ps.filter((_, i) => index !== i) },
                Math.max(0, index - 1),
              );
            }}
          >
            Drop vertex
          </button>
        </div>
      )}
      {mode === "interior" && (
        <Numeric
          name="Floor"
          value={feature.floor}
          min={-LIMITS.floor}
          max={LIMITS.floor}
          step={1}
          hint="0"
          write={(v) => {
            put(change(feature, "floor", v));
          }}
        />
      )}
      {feature.kind === "point" &&
        yawInput(feature.yaw ?? feature.need?.yaw, (v) => {
          const turned = change(feature, "yaw", v);
          put(
            turned.need?.yaw !== undefined
              ? { ...turned, need: change(turned.need, "yaw", undefined) }
              : turned,
          );
        })}
      {feature.kind === "line" && (
        <Numeric
          name="Width (m)"
          value={feature.width}
          min={
            feature.role === "river"
              ? 8
              : feature.role === "road"
                ? 2
                : feature.role === "tram"
                  ? raisedTram
                    ? 18
                    : 10.6
                  : 0.8
          }
          max={
            feature.role === "river" ? 160 : feature.role === "road" ? 30 : 24
          }
          write={(v) => {
            put(change(feature, "width", v));
          }}
        />
      )}
      {feature.kind === "line" && (feature.role === "river" || feature.role === "road") && (
        <label title={feature.role === "river"
          ? "Only add a short bend in clear terrain. Existing roads, water and reserved land stay intact."
          : "Connect through clear countryside to a confirmed road or town. Drawn vertices stay in place; a blocked route is left alone."}>
          {feature.role === "river" ? "River continuation" : "Road continuation"}
          <select
            value={feature.continuation ?? ""}
            onChange={(e) => {
              const selected = RIVER_CONTINUATIONS.find((value) => value === e.currentTarget.value);
              put(change(feature, "continuation", selected));
            }}
          >
            <option value="">{feature.role === "river" ? "Keep drawn endpoints" : "Use default road routing"}</option>
            <option value="start">At first vertex</option>
            <option value="end">At last vertex</option>
            <option value="both">At both ends</option>
          </select>
        </label>
      )}
      {feature.kind === "line" && feature.role === "tram" && (
        <>
          <label>
            Tram level
            <select
              value={raisedTram ? "elevated" : "street"}
              onChange={(e) => {
                const elevated = e.target.value === "elevated";
                // An elevated median needs a wider road envelope for supporting
                // columns and stop access. Never submit an invalid transient value.
                put(
                  elevated
                    ? {
                        ...feature,
                        width: Math.max(18, feature.width ?? 20),
                        height: 7,
                      }
                    : { ...feature, height: 0 },
                );
              }}
            >
              <option value="street">At grade</option>
              <option value="elevated">Elevated</option>
            </select>
          </label>
          {raisedTram && (
            <Numeric
              name="Tram deck above ground (m)"
              value={feature.height}
              min={6.4}
              max={9}
              hint="7"
              write={(v) => put({ ...feature, height: v ?? 7 })}
            />
          )}
        </>
      )}
      {feature.kind === "line" && feature.role === "corridor" && (
        <Numeric
          name="Height (m)"
          value={feature.height}
          min={1.8}
          max={16}
          write={(v) => {
            put(change(feature, "height", v));
          }}
        />
      )}
      {feature.kind === "point" &&
        isRoom &&
        (["width", "depth", "height"] as const).map((k) => (
          <Numeric
            key={k}
            name={`${String(label(k))} (m)`}
            value={feature[k]}
            min={0.1}
            max={128}
            write={(v) => {
              put(change(feature, k, v));
            }}
          />
        ))}
      {feature.kind === "point" && feature.need && (
        <Demand
          mode={mode}
          need={feature.need}
          pin
          onChange={(need) => {
            put({ ...feature, need });
          }}
        />
      )}
      <details open>
        <summary>Local context</summary>
        <Numeric
          name="Priority"
          value={feature.priority}
          min={-1000}
          max={1000}
          step={1}
          write={(v) => {
            put(change(feature, "priority", v));
          }}
        />
        <Mix
          value={feature.context}
          landUse={mode === "exterior" && feature.kind === "area" && LAND_USE_AREAS.includes(feature.role)}
          onChange={(context) => {
            put({ ...feature, context });
          }}
        />
      </details>
      {mode === "exterior" && feature.kind === "area" && (
        <EnclosurePanel area={feature} features={features} write={put} />
      )}
      {feature.kind === "area" && (
        <Quotas feature={feature} mode={mode} set={put} />
      )}
      <button onClick={remove} className="remove">
        Delete feature
      </button>
    </>
  );
}
