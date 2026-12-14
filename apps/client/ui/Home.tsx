import { useRef, useState } from "react";
import { AtlasLandscape } from "./AtlasLandscape";
import { BrandMark } from "./BrandMark";
import { Icon } from "./Icon";
import { currentAppearance, saveAppearance } from "./shell";
import type { Appearance } from "./shell";

const destinations = [
  {
    id: "models",
    title: "Asset Browser",
    description: "Browse asset packs, spin models and inspect animations.",
    icon: "cube",
    href: "/models.html",
  },
  {
    id: "studio",
    title: "Open Studio",
    description: "Preview native assembly, materials and physics in isolation.",
    icon: "layers",
    href: "/studio.html",
  },
  {
    id: "preview",
    title: "Run engine preview",
    description: "Inspect a live scene with physics and materials.",
    icon: "sliders",
    href: "/probe.html",
  },
] as const;

/** @returns The local appearance controls and their native, focus-trapping modal. */
function Settings() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const firstControl = useRef<HTMLInputElement>(null);
  const [appearance, setAppearance] = useState(currentAppearance);
  const [message, setMessage] = useState("");

  /** @param change - Complete state of the two independent appearance settings. */
  function update(change: Appearance): void {
    setAppearance(change);
    setMessage(
      saveAppearance(change)
        ? "Preferences saved."
        : "Preferences apply for this session. Storage is unavailable.",
    );
  }

  /** Restores the starting focus on every open, including after a prior change. */
  function open(): void {
    setMessage("");
    dialog.current?.showModal();
    firstControl.current?.focus();
  }

  return (
    <>
      <button
        type="button"
        className="home-settings-opener"
        ref={opener}
        onClick={open}
        aria-haspopup="dialog"
        aria-controls="settings"
      >
        <Icon name="sliders" size={17} /> <span>Settings</span>
      </button>
      <dialog
        className="home-settings"
        id="settings"
        ref={dialog}
        aria-labelledby="settings-heading"
        onClose={() => opener.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <form method="dialog">
          <header className="home-dialog-heading">
            <h2 id="settings-heading">Settings</h2>
            <button className="home-close" type="submit" aria-label="Close settings">
              <Icon name="close" />
            </button>
          </header>
          <p className="home-dialog-note">Adjust how Scenurgy looks on this device.</p>
          <label className="home-setting-row">
            <span>
              <strong id="contrast-label">High contrast</strong>
              <small id="contrast-help">Increase the contrast of text and borders.</small>
            </span>
            <input
              ref={firstControl}
              type="checkbox"
              aria-labelledby="contrast-label"
              aria-describedby="contrast-help"
              checked={appearance.contrast}
              onChange={(event) => {
                update({ ...appearance, contrast: event.target.checked });
              }}
            />
          </label>
          <label className="home-setting-row">
            <span>
              <strong id="motion-label">Reduce motion</strong>
              <small id="motion-help">Turn off interface animations.</small>
            </span>
            <input
              type="checkbox"
              aria-labelledby="motion-label"
              aria-describedby="motion-help"
              checked={appearance.motion}
              onChange={(event) => {
                update({ ...appearance, motion: event.target.checked });
              }}
            />
          </label>
          <div className="home-dialog-actions">
            <p role="status" aria-live="polite">
              {message}
            </p>
            <button className="home-primary" type="submit">
              Done
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** @returns The renderer-free player home. Links remain real destinations for sharing and native browser actions. */
export function Home() {
  return (
    <main className="home-shell">
      <header className="home-masthead">
        <a className="home-wordmark" href="/" aria-label="Scenurgy home">
          <BrandMark /> SCENURGY
        </a>
        <div className="home-utilities">
          <span className="home-build">
            <i aria-hidden="true" /> Dev build
          </span>
          <Settings />
        </div>
      </header>
      <nav className="home-menu" aria-label="Main menu">
        <section className="home-hero" aria-labelledby="home-heading">
          <AtlasLandscape />
          <div className="home-hero-copy">
            <p className="home-kicker">Procedural world engine</p>
            <h1 id="home-heading">
              Imagine a world. <em>Shape its story.</em>
            </h1>
            <p className="home-intro">
              Draw a map or start from a seed. Generate landscapes, cities and interiors, then
              explore them in 3D.
            </p>
            <div className="home-start">
              <a className="home-primary" href="/generation.html">
                <Icon name="plus" size={19} /> New world
              </a>
              <a className="home-primary home-games" href="/games.html">
                <Icon name="play" size={18} /> Games
              </a>
            </div>
          </div>
        </section>
        <section className="home-toolkit" aria-labelledby="home-tool-heading">
          <h2 id="home-tool-heading">Explore the engine</h2>
          <div className="home-cards">
            {destinations.map((item) => (
              <a
                key={item.id}
                className={"home-card home-card-" + item.id}
                href={item.href}
                aria-labelledby={"home-" + item.id}
                aria-describedby={"home-" + item.id + "-description"}
              >
                <span className="home-card-icons">
                  <span className="home-card-symbol">
                    <Icon name={item.icon} size={23} />
                  </span>
                  <Icon name="diagonal" size={17} />
                </span>
                <h3 id={"home-" + item.id}>{item.title}</h3>
                <p id={"home-" + item.id + "-description"}>{item.description}</p>
              </a>
            ))}
          </div>
        </section>
      </nav>
      <footer className="home-footer">
        <Icon name="download" size={16} /> Export your map from the world editor to keep your draft.
      </footer>
    </main>
  );
}
