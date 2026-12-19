import { useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import type { GalleryMesh, GalleryValues, MotionProvider } from "@scenurgy/asset-sdk";
import { installation } from "../../assets/installed-packs";
import { Icon } from "../../ui/Icon";
import type { Card } from "../catalog";
import type { Viewer } from "../rendering";
import type { RigPlayer } from "../rendering/rig";
import type { GallerySession } from "../session";
import { Playback, reason, type Draft } from "./playback";
import { storyboard } from "./storyboard";
import { Inspection } from "./Inspection";
import { Composition } from "./MotionComposition";
import { Transport } from "./Transport";
import "./editor.css";

/** All scene objects are borrowed. Only the admitted data and timestamp survive tab changes. */
interface Props {
  readonly viewer: Viewer;
  readonly player: RigPlayer;
  readonly session: GallerySession;
  readonly surfaces: readonly GalleryMesh[];
  readonly capture: boolean;
  readonly saved: RefObject<{ draft: Draft; time: number } | null>;
  readonly item: Card;
  readonly values: GalleryValues;
  readonly choose: (values: GalleryValues) => void;
  readonly parameters: () => void;
  readonly dock: HTMLDivElement;
  readonly save: (blob: Blob, name: string) => void;
}

/** @param provider - Trusted registration. @param id - Optional preset ID.
 * @returns A checked draft, including a blank score for providers without examples. */
function preset(provider: MotionProvider, id?: string): Draft {
  const sample = id === undefined ? provider.presets[0] : provider.presets.find((p) => p.id === id);
  if (id !== undefined && !sample) throw Error("Unknown motion preset.");
  return {
    provider,
    preset: sample?.id ?? "",
    request: provider.decode(sample?.request ?? { version: 1, duration: 2, seed: 1, tracks: [] }),
  };
}

/** @param props - Current admitted rig, shared viewport and draft retention.
 * @returns A controlled editor using the same playback object for input and automation. */
export default function Editor({
  viewer,
  player,
  session,
  surfaces,
  capture,
  saved,
  item,
  values,
  choose,
  parameters,
  dock,
  save,
}: Props) {
  const [providers, list] = useState<readonly MotionProvider[]>([]);
  const live = useRef<Playback | null>(null);
  const [active, show] = useState<Playback>();
  const [history, remember] = useState<readonly { draft: Draft; time: number; track: number }[]>(
    [],
  );
  const [index, select] = useState(0);
  const [playing, play] = useState(false);
  const [error, fail] = useState("");
  const [progress, report] = useState<number>();
  const cancelled = useRef(false);
  const [query, search] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [text, write] = useState("");
  /** @param draft - Full requirements. @param time - Restore absolute cursor after a rig edit.
   * @returns The installed projection. Validation or compilation can fail before takeover. */
  function install(draft: Draft, time = 0) {
    const current = new Playback(viewer, player.rig, session, draft, time, capture, surfaces);
    live.current?.dispose();
    live.current = current;
    play(false);
    select(0);
    remember([]);
    show(current);
    fail("");
    write(JSON.stringify(draft.request, null, 2));
    return current;
  }
  /** @param fn - Input operation. The previous score remains visible for repair on rejection. */
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (error) {
      fail(reason(error));
    }
  }
  useLayoutEffect(() => {
    let alive = true;
    void installation
      .motions()
      .then((available) => {
        const all = available.filter((p) => p.supportsRig?.(player.rig) ?? true);
        if (!alive) return;
        list(all);
        const first = all[0];
        if (!first) throw Error("No motion providers are installed.");
        if (capture) {
          window.motionPreview = {
            async load(id, key) {
              const provider = key ? all.find((p) => p.id === key) : first;
              if (!provider) throw Error("Unknown motion provider.");
              const current = install(preset(provider, id));
              const { duration, events } = current.draft.request;
              await current.draw(0, "perspective");
              return { duration, events: events?.map((e) => e.time) ?? [] };
            },
            async frame(time, angle) {
              const current = live.current;
              if (!current) throw Error("Load a motion first.");
              await current.draw(time, angle);
              return current.frame;
            },
            async sheet(angle) {
              const current = live.current;
              if (!current) throw Error("Load a motion first.");
              return (await storyboard(current, angle)).toDataURL("image/png");
            },
          };
        } else {
          const prior = saved.current;
          if (prior && all.includes(prior.draft.provider)) {
            // A new mesh detail retargets the retained score at the same
            // cursor. Do not replace its selected view with Perspective.
            install(prior.draft, prior.time);
          } else {
            install(preset(first));
            viewer.camera("perspective");
          }
        }
      })
      .catch((err: unknown) => {
        if (alive) fail(reason(err));
      });
    return () => {
      alive = false;
      cancelled.current = true;
      if (capture) delete window.motionPreview;
      if (live.current) {
        saved.current = { draft: live.current.draft, time: live.current.frame.time };
        live.current.dispose();
        live.current = null;
      }
    };
  }, [player, viewer, session, capture, saved, surfaces]);

  const provider = active?.draft.provider ?? providers[0];
  const selected = provider?.presets.find((p) => p.id === active?.draft.preset);
  const presets =
    provider?.presets.filter(
      (p) =>
        p === selected ||
        [p.name, p.category, p.description, p.id]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    ) ?? [];
  /** @param make - New candidate. @param track - Selected layer after admission.
   * Retain a bounded history of immutable inputs, never Babylon or worker resources. */
  function edit(make: () => unknown, track: number) {
    if (!provider || !active) return;
    attempt(() => {
      const request = provider.decode(make());
      const time = active.frame.time;
      install({ provider, preset: "", request }, time);
      remember([...history.slice(-9), { draft: active.draft, time, track: index }]);
      select(Math.min(track, Math.max(0, request.tracks.length - 1)));
    });
  }
  /** @param source - Untrusted score text. Admission precedes all worker and scene changes. */
  function read(source: string) {
    if (!provider) return;
    if (source.length > 1024 * 1024) throw Error("Motion input exceeds 1 MiB.");
    const json: unknown = JSON.parse(source);
    edit(() => json, 0);
  }
  /** Capture the user's actual camera, restoring their cursor even after cancellation. */
  async function captureSheet() {
    if (!active) return;
    play(false);
    cancelled.current = false;
    report(0);
    try {
      const sheet = await storyboard(active, undefined, (n) => {
        report(n);
        return !cancelled.current;
      });
      sheet.toBlob((blob) => {
        if (blob && live.current === active)
          save(blob, (selected?.id ?? "motion") + "-storyboard.png");
        else if (!blob) fail("PNG encoding failed.");
      });
    } catch (error) {
      fail(reason(error));
    } finally {
      report(undefined);
    }
  }
  if (capture) return error ? <p role="alert">{error}</p> : null;
  return (
    <section className="motion-editor" aria-label="Motion editor">
      {error && (
        <p className="gallery-warning" role="alert">
          {error}
        </p>
      )}
      {!provider && !error && <p>Loading animation providers…</p>}
      <fieldset disabled={progress !== undefined}>
        <div className="motion-row">
          <label>
            Character
            <select
              aria-label="Character"
              value={item.presets.findIndex((p) =>
                item.fields.every((f) => p.values[f.key] === values[f.key]),
              )}
              onChange={(e) => {
                const next = item.presets[Number(e.target.value)];
                if (next) choose(next.values);
              }}
            >
              <option disabled value="-1">
                Custom
              </option>
              {item.presets.map((p, i) => (
                <option key={i} value={i}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button onClick={parameters} title="Edit appearance and proportions">
            <Icon name="sliders" size={15} /> Appearance
          </button>
        </div>
        {provider && (
          <>
            <label>
              Animation builder
              <select
                aria-label="Animation builder"
                value={provider.id}
                onChange={(e) => {
                  const next = providers.find((p) => p.id === e.target.value);
                  if (next)
                    attempt(() => {
                      install(preset(next));
                    });
                }}
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.version}
                  </option>
                ))}
              </select>
            </label>
            <div className="motion-preset">
              <h3>
                Motion preset <small>{provider.presets.length} studies</small>
              </h3>
              <input
                type="search"
                aria-label="Search motion presets"
                placeholder="Search movements and props"
                value={query}
                onChange={(e) => {
                  search(e.target.value);
                }}
              />
              <select
                aria-label="Motion preset"
                value={selected?.id ?? ""}
                onChange={(e) => {
                  attempt(() => {
                    install(preset(provider, e.target.value));
                  });
                }}
              >
                {!selected && (
                  <option disabled value="">
                    Custom composition
                  </option>
                )}
                {[...new Set(presets.map((p) => p.category))].map((category) => (
                  <optgroup label={category} key={category}>
                    {presets
                      .filter((p) => p.category === category)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {selected && <p>{selected.description}</p>}
              {selected && (
                <details>
                  <summary>Expected results</summary>
                  <ul>
                    {selected.expected.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            {active && (
              <>
                <div className="pose-actions">
                  <button
                    onClick={() => {
                      viewer.camera("perspective");
                    }}
                  >
                    <Icon name="expand" size={16} /> Full body
                  </button>
                  <button
                    onClick={() => {
                      viewer.camera("portrait");
                    }}
                  >
                    <Icon name="portrait" size={17} /> Face close-up
                  </button>
                </div>
                {history.length > 0 && (
                  <button
                    className="undo-motion"
                    onClick={() => {
                      attempt(() => {
                        const prev = history.at(-1);
                        if (!prev) return;
                        install(prev.draft, prev.time);
                        select(prev.track);
                        remember(history.slice(0, -1));
                      });
                    }}
                  >
                    Undo edit
                  </button>
                )}
                <Composition active={active} index={index} select={select} edit={edit} />
                <Inspection active={active} play={play} edit={edit} busy={progress !== undefined} />
                <details>
                  <summary>Requirements JSON</summary>
                  <textarea
                    aria-label="Motion requirements"
                    value={text}
                    onChange={(e) => {
                      write(e.target.value);
                    }}
                    spellCheck={false}
                  />
                  <div className="pose-actions">
                    <button
                      onClick={() => {
                        attempt(() => {
                          read(text);
                        });
                      }}
                    >
                      Apply JSON
                    </button>
                    <button
                      onClick={() => {
                        write(JSON.stringify(active.draft.request, null, 2));
                        fail("");
                      }}
                    >
                      Revert text
                    </button>
                  </div>
                </details>
                <div className="pose-actions">
                  <button
                    onClick={() => {
                      file.current?.click();
                    }}
                  >
                    <Icon name="upload" size={15} />
                    Import JSON
                  </button>
                  <input
                    type="file"
                    hidden
                    ref={file}
                    aria-label="Motion file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      const f = e.currentTarget.files?.[0];
                      e.currentTarget.value = "";
                      if (!f) return;
                      if (f.size > 1024 * 1024) {
                        fail("Motion file exceeds 1 MiB.");
                        return;
                      }
                      void f
                        .text()
                        .then((source) => {
                          if (live.current === active) read(source);
                        })
                        .catch((err: unknown) => {
                          fail(reason(err));
                        });
                    }}
                  />
                  <button
                    onClick={() => {
                      save(
                        new Blob([JSON.stringify(active.draft.request, null, 2)], {
                          type: "application/json",
                        }),
                        (selected?.id ?? "motion") + ".json",
                      );
                    }}
                  >
                    <Icon name="download" size={15} />
                    Export JSON
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </fieldset>
      {active && (
        <>
          <button
            onClick={() => {
              if (progress !== undefined) cancelled.current = true;
              else void captureSheet();
            }}
          >
            <Icon name="grid" size={16} />
            {progress === undefined ? "Save storyboard" : "Cancel · " + String(progress) + "/20"}
          </button>
          {createPortal(
            <Transport
              active={active}
              playing={playing}
              play={play}
              fail={fail}
              selected={index}
              select={select}
              busy={progress !== undefined}
            />,
            dock,
          )}
        </>
      )}
    </section>
  );
}
