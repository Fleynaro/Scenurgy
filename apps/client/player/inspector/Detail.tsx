import { useState } from "react";
import { Measurements } from "./Measurements";
import { Icon } from "../../ui/Icon";
import type { InspectorRule, InspectorSymbol } from "./catalog-types";
import { entityKey, inputKey, ruleKey, symbolKey } from "./indexes";
import type { Item, InspectionIndex } from "./indexes";
import type { GroundedEffect } from "./trace";

export interface Navigation {
  readonly model: InspectionIndex;
  readonly visit: (item: Item) => void;
}

/** @param props - A possibly large record. @returns Raw data only while the
 * disclosure is open. The original Director string is preserved byte for byte. */
export function Raw({ label, data }: { readonly label: string; readonly data: unknown }) {
  const [shown, set] = useState(false);
  return (
    <details
      className="gx-raw"
      onToggle={(event) => {
        set(event.currentTarget.open);
      }}
    >
      <summary>{label}</summary>
      {shown && (
        <pre tabIndex={0}>{typeof data === "string" ? data : JSON.stringify(data, null, 2)}</pre>
      )}
    </details>
  );
}

/** @param props - Human labels and optional values from installed or verified data. */
function Fields({ values }: { readonly values: Readonly<Record<string, string | undefined>> }) {
  return (
    <dl className="gx-fields">
      {Object.entries(values).map(
        ([key, value]) =>
          value && (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** @param props - Exact, namespaced references. @returns Linked records in this
 * snapshot, omitting missing targets instead of guessing another installation. */
function Links({
  nav,
  title,
  keys,
}: {
  readonly nav: Navigation;
  readonly title: string;
  readonly keys: readonly string[];
}) {
  const rows = [...new Set(keys)].flatMap((k) => nav.model.index.get(k) ?? []);
  if (!rows.length) return null;
  return (
    <div className="gx-links">
      <h4>{title}</h4>
      {rows.map((row) => (
        <button
          key={row.key}
          type="button"
          onClick={() => {
            nav.visit(row);
          }}
          title={row.subtitle}
        >
          {row.kind === "symbol" ? row.symbol.id : row.title}
          <Icon name="diagonal" size={13} />
        </button>
      ))}
    </div>
  );
}

/** @param props - Bounded references to the executable declaration and pack edition. */
function Source({
  model,
  row,
}: {
  readonly model: InspectionIndex;
  readonly row: InspectorRule | InspectorSymbol;
}) {
  const host = model.installations.get(row.installation);
  const director = row.kind === "Director";
  const version = row.pin?.version;
  return (
    <>
      <h4>Source</h4>
      <Fields
        values={{
          Installation: host?.name ?? row.installation,
          "Asset pack": director
            ? "This request only"
            : row.pack + (version ? " · " + version : ""),
          Module: row.source,
          Edition: row.editionLock ? "Retained for this world" : undefined,
          Scope: director ? "Director" : host?.scope,
        }}
      />
      {row.pin && (
        <Raw
          label="Version & catalog lock"
          data={{ pack: row.pin, lock: row.editionLock ?? host?.lock, settings: host?.settings }}
        />
      )}
    </>
  );
}

/** @param props - All matched effects of one policy, including replaced defaults.
 * Keep effects at their true granularity instead of calling every output a separate firing. */
function Evidence({
  nav,
  effects,
}: {
  readonly nav: Navigation;
  readonly effects: readonly GroundedEffect[];
}) {
  const [limit, set] = useState(12);
  if (!effects.length) return null;
  const applied = effects.filter((e) => !e.suppressed).length;
  return (
    <section className="gx-evidence" aria-label="Run evidence">
      <h4>
        Run evidence · {applied} applied
        {applied < effects.length ? " · " + String(effects.length - applied) + " suppressed" : ""}
      </h4>
      {effects.slice(0, limit).map((effect, i) => {
        const upstream = nav.model.lists.applied.filter(
          (item) =>
            item.kind === "rule" &&
            item.effects.some(
              (e) =>
                e.result &&
                effect.premises?.some((p) => p.kind === e.result?.kind && p.id === e.result.id),
            ),
        );
        return (
          <div className={"gx-effect" + (effect.suppressed ? " gx-muted-effect" : "")} key={i}>
            <strong>
              {effect.suppressed ? "Suppressed · " : ""}
              {effect.description}
            </strong>
            <Links
              nav={nav}
              title="Premises"
              keys={[
                ...(effect.premises ?? []).map((p) => inputKey(p.kind, p.id)),
                ...upstream.map((r) => r.key),
                ...(effect.antecedents ?? []).map((a) =>
                  ruleKey(nav.model.run?.installation ?? "", a.rule, a.kind === "local"),
                ),
                ...(effect.overrides ?? []).map((id) => inputKey("override", id)),
              ]}
            />
            <Links nav={nav} title="Involved entities" keys={effect.roles.map(entityKey)} />
            {effect.detail != null && <Raw label="Evidence data" data={effect.detail} />}
          </div>
        );
      })}
      {effects.length > limit && (
        <button
          type="button"
          onClick={() => {
            set(limit + 24);
          }}
        >
          Show more evidence
        </button>
      )}
    </section>
  );
}

/** @param props - Rule declaration and exact observed effects for this run. */
function RuleDetails({
  nav,
  item,
}: {
  readonly nav: Navigation;
  readonly item: Extract<Item, { kind: "rule" }>;
}) {
  const r = item.rule;
  const symbols = (ids: readonly string[]) => ids.map((id) => symbolKey(r.installation, id));
  const historical = r.retained.find((v) => v.lock === nav.model.run?.lock);
  return (
    <>
      <p>{r.description}</p>
      {historical && <Raw label="Run edition · retained definition" data={historical} />}
      <div className="gx-flow">
        {(
          [
            ["When", r.triggers],
            ["Then", r.outputs],
          ] as const
        ).map(
          ([caption, items]) =>
            items.length > 0 && (
              <section key={caption}>
                <h4>{caption}</h4>
                {items.map((value, i) => (
                  <div key={i}>{value}</div>
                ))}
              </section>
            ),
        )}
      </div>
      <Evidence nav={nav} effects={item.effects} />
      {r.effects.length > 0 && (
        <>
          <h4>Effect policy</h4>
          {r.effects.map((e) => (
            <div key={e.id} className="gx-policy">
              <code>{e.id}</code> {e.strength}
              {e.replaceable ? " · replaceable" : " · fixed"}
            </div>
          ))}
        </>
      )}
      <Links nav={nav} title="Entity types" keys={symbols(r.entities)} />
      <Links nav={nav} title="Operations" keys={symbols(r.operations)} />
      <Links nav={nav} title="Compatible outputs" keys={symbols(r.compatibleTypes)} />
      <Links nav={nav} title="Candidate providers" keys={symbols(r.providers)} />
      <Source model={nav.model} row={r} />
      <Raw label="Rule definition" data={r.definition} />
      {!!r.retained.length && <Raw label="Retained editions" data={r.retained} />}
    </>
  );
}

/** @param props - Symbol in one installation. Upward and downward links both
 * use manifest IDs, never display labels or unqualified names. */
function SymbolDetails({
  nav,
  symbol: s,
}: {
  readonly nav: Navigation;
  readonly symbol: InspectorSymbol;
}) {
  const { lists } = nav.model;
  const symbols = (ids: readonly string[]) => ids.map((id) => symbolKey(s.installation, id));
  const other = lists.vocabulary.flatMap((item) =>
    item.kind === "symbol" && item.symbol.installation === s.installation ? [item.symbol] : [],
  );
  const related = lists.rules.filter(
    (item) =>
      item.kind === "rule" &&
      item.rule.installation === s.installation &&
      [
        item.rule.id,
        ...item.rule.entities,
        ...item.rule.compatibleTypes,
        ...item.rule.operations,
        ...item.rule.providers,
      ].includes(s.id),
  );
  return (
    <>
      {s.description && <p>{s.description}</p>}
      <Fields
        values={{
          Aliases: s.aliases?.join(", "),
          Arguments: s.signature?.args
            .map((a) => (a.kind === "variable" ? a.allowed.join(" | ") : (a.dimension ?? a.kind)))
            .join(" → "),
          Result: s.signature?.result.kind,
          Property: s.property && s.property.domain.kind + " · " + s.property.owner,
          Settings: s.settings?.join(", "),
        }}
      />
      <Links nav={nav} title="Parent types" keys={symbols(s.parents ?? [])} />
      <Links
        nav={nav}
        title="Subtypes"
        keys={symbols(other.filter((o) => o.parents?.includes(s.id)).map((o) => o.id))}
      />
      <Links nav={nav} title="Output types" keys={symbols(s.outputs ?? [])} />
      <Links
        nav={nav}
        title="Providers"
        keys={symbols(other.filter((o) => o.outputs?.includes(s.id)).map((o) => o.id))}
      />
      <Links
        nav={nav}
        title="Properties"
        keys={symbols(other.filter((o) => o.property?.appliesTo.includes(s.id)).map((o) => o.id))}
      />
      <Links nav={nav} title="Related rules" keys={related.map((r) => r.key)} />
      {s.installation === nav.model.run?.installation && (
        <Links
          nav={nav}
          title="Entities in this run"
          keys={lists.entities
            .filter(
              (e) => e.kind === "entity" && (e.entity.provider === s.id || e.entity.type === s.id),
            )
            .map((e) => e.key)}
        />
      )}
      <Source model={nav.model} row={s} />
      <Raw label="Symbol definition" data={s} />
    </>
  );
}

/** @param props - Selected input, output, policy or symbol. @returns A drill-down
 * that preserves links in both directions without retaining the running World. */
export function Detail({ nav, item }: { readonly nav: Navigation; readonly item: Item }) {
  const { lists, run } = nav.model,
    installation = run?.installation ?? "";
  const key =
    item.kind === "input"
      ? item.input.id
      : item.kind === "rule"
        ? item.rule.id
        : item.kind === "entity"
          ? item.entity.owner
          : item.symbol.id;
  return (
    <>
      <div className="gx-meta">
        {item.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
        {item.applied && <b>Applied</b>}
      </div>
      <h3>{item.title}</h3>
      <code className="gx-id">{key}</code>
      {item.kind === "rule" ? (
        <RuleDetails nav={nav} item={item} />
      ) : item.kind === "symbol" ? (
        <SymbolDetails nav={nav} symbol={item.symbol} />
      ) : item.kind === "input" ? (
        <>
          <p>{item.input.description}</p>
          {item.input.kind === "constraint" &&
            run?.phase === "Committed" &&
            item.input.strength === "hard" &&
            !run.request?.ir?.commit.allowPartial && (
              <div className="gx-confirmed">Verified at commit</div>
            )}
          <Links
            nav={nav}
            title="Definitions & inputs"
            keys={[
              ...item.input.links,
              ...item.input.roles.map((r) => inputKey("role", r)).filter((k) => k !== item.key),
            ]}
          />
          <Links
            nav={nav}
            title="Used by"
            keys={lists.requirements
              .filter(
                (r) =>
                  r.kind === "input" &&
                  r.key !== item.key &&
                  (r.input.links.includes(item.key) ||
                    (item.input.kind === "role" && r.input.roles.includes(item.input.id))),
              )
              .map((r) => r.key)}
          />
          <Links
            nav={nav}
            title="Triggered rules"
            keys={lists.applied
              .filter(
                (r) =>
                  r.kind === "rule" &&
                  (r.effects.some(
                    (e) =>
                      !e.suppressed &&
                      (e.premises?.some((p) => inputKey(p.kind, p.id) === item.key) ||
                        (item.input.kind === "override" && e.overrides?.includes(item.input.id))),
                  ) ||
                    (item.input.kind === "rule" && item.input.links.includes(r.key))),
              )
              .map((r) => r.key)}
          />
          <Links
            nav={nav}
            title="Related entities"
            keys={lists.entities
              .filter(
                (r) =>
                  r.kind === "entity" &&
                  (item.input.roles.includes(r.entity.role) ||
                    (r.entity.group && item.input.roles.includes(r.entity.group))),
              )
              .map((r) => r.key)}
          />
          <Raw label="Normalized requirement" data={item.input.data} />
        </>
      ) : (
        <>
          <p>{item.entity.description}</p>
          <Fields
            values={{
              Role: item.entity.role,
              Group: item.entity.group,
              Output: item.entity.type,
              Provider: item.entity.provider,
            }}
          />
          <Links
            nav={nav}
            title="Requirements"
            keys={lists.requirements
              .filter(
                (r) =>
                  r.kind === "input" &&
                  (r.input.roles.includes(item.entity.role) ||
                    (item.entity.group && r.input.roles.includes(item.entity.group))),
              )
              .map((r) => r.key)}
          />
          <Links
            nav={nav}
            title="Rules involving this entity"
            keys={lists.applied
              .filter(
                (r) =>
                  r.kind === "rule" &&
                  r.effects.some((e) => !e.suppressed && e.roles.includes(item.entity.role)),
              )
              .map((r) => r.key)}
          />
          <Links
            nav={nav}
            title="Catalog entries"
            keys={[
              symbolKey(installation, item.entity.type),
              symbolKey(installation, item.entity.provider ?? ""),
            ]}
          />
          <Measurements data={item.entity.detail} />
          <Raw label="Entity details" data={item.entity.detail ?? item.entity} />
        </>
      )}
    </>
  );
}
