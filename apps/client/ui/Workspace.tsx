import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { BrandMark } from "./BrandMark";
import "./workspace.css";

/** @param props - Optional workspace-specific inspection controls.
 * @returns Common navigation for instrumented and normal player screens. */
export function WorkspaceHeader({ children }: { readonly children?: ReactNode }) {
  return (
    <header className="workspace-nav">
      <a className="workspace-brand" href="/" aria-label="Scenurgy home">
        <BrandMark /> SCENURGY
      </a>
      {children && <div className="workspace-tools">{children}</div>}
      <a className="workspace-back" href="/">
        <Icon name="back" /> Main menu
      </a>
    </header>
  );
}
