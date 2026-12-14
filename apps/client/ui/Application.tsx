import { lazy, Suspense, useLayoutEffect, useState } from "react";
import type { MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { Home } from "./Home";
import { applySavedAppearance } from "./shell";
import "./shell.css";

// These routes also have HTML entries for bookmarks and static hosting. Keep both the
// generator registry and diagnostic worker imports out of the initial menu graph.
const GalleryScreen = lazy(() => import("../gallery/GalleryScreen"));
const WorldScreen = lazy(() => import("../player/WorldScreen"));
const ProbeScreen = lazy(() => import("../diagnostics/ProbeScreen"));

/** @returns The address including any typed preset or checkpoint request. */
function currentRoute(): string {
  return location.pathname + location.search;
}

/** @returns A single foreground screen. Navigation retires the old route's resources
 * even when the next module is still downloading. Studio has its own installation. */
function Application() {
  const [route, setRoute] = useState(currentRoute);
  const path = route.split("?")[0];
  const player = path === "/world.html",
    probe = path === "/probe.html",
    gallery = path === "/models.html";

  useLayoutEffect(() => {
    const followHistory = () => {
      setRoute(currentRoute());
    };
    window.addEventListener("popstate", followHistory);
    return () => {
      window.removeEventListener("popstate", followHistory);
    };
  }, []);

  useLayoutEffect(() => {
    document.title = gallery
      ? "Scenurgy | Asset Browser"
      : player
        ? "Scenurgy | Explore a world"
        : probe
          ? "Scenurgy | Foundation probe"
          : "Scenurgy";
    if (!gallery) window.scrollTo(0, 0);
  }, [route, player, probe, gallery]);

  /** @param event - Only intercept ordinary in-tab links belonging to this shell.
   * Native downloads, fragments, new tabs and other software keep browser handling. */
  function follow(event: MouseEvent): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      !(event.target instanceof Element)
    )
      return;
    const anchor = event.target.closest("a");
    if (
      !(anchor instanceof HTMLAnchorElement) ||
      !anchor.href ||
      anchor.target ||
      anchor.hasAttribute("download") ||
      anchor.origin !== location.origin ||
      anchor.hash ||
      !["/", "/index.html", "/world.html", "/probe.html", "/models.html"].includes(anchor.pathname)
    )
      return;
    event.preventDefault();
    if (anchor.href !== location.href) {
      history.pushState(null, "", anchor.href);
      setRoute(currentRoute());
    }
  }
  return (
    <div onClick={follow}>
      <Suspense
        key={gallery ? path : route}
        fallback={
          <main className="route-loading" role="status">
            Opening workspace…
          </main>
        }
      >
        {gallery ? (
          <GalleryScreen route={route} />
        ) : player ? (
          <WorldScreen />
        ) : probe ? (
          <ProbeScreen />
        ) : (
          <Home />
        )}
      </Suspense>
    </div>
  );
}

applySavedAppearance();
const root = document.getElementById("app");
if (!root) throw Error("Missing Scenurgy application host");
createRoot(root).render(<Application />);
