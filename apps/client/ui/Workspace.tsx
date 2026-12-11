import { Icon } from "./Icon";
import { BrandMark } from "./BrandMark";
import "./workspace.css";

/** @returns Common navigation for instrumented and normal player screens. */
export function WorkspaceHeader() {
  return (
    <header className="workspace-nav">
      <a className="workspace-brand" href="/" aria-label="Scenurgy home">
        <BrandMark /> SCENURGY
      </a>
      <a className="workspace-back" href="/">
        <Icon name="back" /> Main menu
      </a>
    </header>
  );
}
