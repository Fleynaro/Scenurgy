import { createRoot } from "react-dom/client";
import { applySavedAppearance } from "../ui/shell";
import "../ui/shell.css";
import "./editor.css";
import { Editor } from "./Editor";

applySavedAppearance();
const host = document.querySelector("#app");
if (!host) throw Error("Missing generation host");
const root = createRoot(host);
root.render(<Editor />);
// A cached document is coming back, not ending its lifetime.
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) root.unmount();
});
