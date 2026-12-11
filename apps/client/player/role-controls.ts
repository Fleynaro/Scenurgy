import type { RequirementEditor } from "@scenurgy/world-host/requirement-editor";

/** @param current - Current editor or undefined after cancellation. @param update - Recompute Apply state.
 * @param failure - Present an actionable error without installing a partial draft.
 * @returns A scoped set of native inputs with a single data-only change at submission. */
export function bindRoleControls(
  current: () => RequirementEditor | undefined,
  update: () => void,
  failure: (err: unknown) => void,
) {
  const mode = document.querySelector("#role-action"),
    selected = document.querySelector("#role-selected"),
    id = document.querySelector("#role-id"),
    type = document.querySelector("#role-type"),
    search = document.querySelector("#role-search"),
    find = document.querySelector("#role-find"),
    next = document.querySelector("#role-next"),
    existing = document.querySelector("#role-existing"),
    name = document.querySelector("#role-name"),
    vocabulary = document.querySelector("#role-vocabulary");
  if (
    !(mode instanceof HTMLSelectElement) ||
    !(selected instanceof HTMLSelectElement) ||
    !(id instanceof HTMLInputElement) ||
    !(type instanceof HTMLSelectElement) ||
    !(search instanceof HTMLInputElement) ||
    !(find instanceof HTMLButtonElement) ||
    !(next instanceof HTMLButtonElement) ||
    !(existing instanceof HTMLElement) ||
    !(name instanceof HTMLElement) ||
    !(vocabulary instanceof HTMLElement)
  )
    throw Error("Missing role editor controls");
  let ticket = 0,
    cursor: string | undefined;
  const sync = (): void => {
    existing.hidden = mode.value === "add";
    name.hidden = mode.value === "remove";
    vocabulary.hidden = mode.value !== "add";
    update();
  };
  /** @param page - Opaque cursor for the identical filter; old replies cannot populate a new editor. */
  const discover = async (page?: string): Promise<void> => {
    const editor = current(),
      epoch = ++ticket;
    if (!editor) return;
    try {
      const results = await editor.types(search.value, page);
      if (current() !== editor || epoch !== ticket) return;
      type.replaceChildren(
        new Option("Select an entity type", ""),
        ...results.types.map((item) => new Option(item.label, item.id)),
      );
      cursor = results.next;
      next.hidden = !cursor;
      update();
    } catch (err) {
      if (current() === editor && epoch === ticket) failure(err);
    }
  };
  mode.addEventListener("change", sync);
  search.addEventListener("input", () => {
    ticket++;
    cursor = undefined;
    next.hidden = true;
    type.replaceChildren();
    update();
  });
  find.addEventListener("click", () => {
    void discover();
  });
  next.addEventListener("click", () => {
    if (cursor) void discover(cursor);
  });
  return {
    /** Restore controls from this one admitted snapshot. Never reuse outgoing role IDs. */
    open() {
      const editor = current();
      if (!editor) return;
      selected.replaceChildren(
        ...editor.roles.map((r) => new Option(r.id + " · " + r.label, r.id)),
      );
      id.value = search.value = "";
      mode.value = "add";
      type.replaceChildren();
      cursor = undefined;
      next.hidden = true;
      sync();
      void discover();
    },
    /** True when a type or existing role has been selected for the requested operation. */
    ready: () =>
      mode.value === "add"
        ? Boolean(type.value && id.value)
        : Boolean(selected.value && (mode.value === "remove" || id.value)),
    /** Read only the action-specific fields, ignoring stale values in the hidden controls. */
    change(): Parameters<RequirementEditor["applyRole"]>[0] {
      if (mode.value === "add") return { kind: "add", id: id.value, type: type.value };
      if (mode.value === "rename") return { kind: "rename", id: selected.value, name: id.value };
      if (mode.value === "remove") return { kind: "remove", id: selected.value };
      throw Error("Unknown role action");
    },
  };
}
