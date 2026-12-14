import type * as GraphControl from "./graph-control";
import { ContractFault } from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import type { RequirementEditor, GraphEdit } from "@scenurgy/world-host/requirement-editor";
import type { EditablePlayerRequest } from "./capabilities/contract";
import { bindRoleControls } from "./role-controls";
import { renderOperand } from "./requirement-operands";

/** One dialog owns one metadata snapshot and one telemetry lifetime, with no World writer. */
interface DialogState {
  /** Validated command and independently retained installation from the active source. */
  draft?: EditablePlayerRequest;
  /** Immutable metadata session, populated only when the source has passed admission. */
  editor?: RequirementEditor;
  /** Owned for this modal lifetime and released on every dismissal path. */
  telemetry?: Telemetry;
  /** Supersedes a still-resolving catalog page without applying it to a more recent query. */
  query: number;
  /** Local form edits also retire asynchronous admission of a previously clicked Apply. */
  edits: number;
  /** Opaque continuation, valid only for the recorded filter. */
  next: string | undefined;
  /** Exact filter used by the last visible page. */
  search: string;
  /** Lexical operand producers in the signature’s declared order. */
  readers?: (() => string | GraphEdit)[];
  /** A request for an optional control may finish after another row was selected. */
  render: number;
  graphs?: typeof GraphControl;
  usage?: Readonly<Record<string, string>>;
}

/** @param readDraft - Capture checked bytes and an independent grant for this authoring session.
 * @param install - Called only by explicit Apply after whole-command readmission.
 * @param available - False while unapplied text is active; mode switching cannot silently omit it.
 * @returns Dispose/invalidate this modal when its source draft or document is retired. */
export function bindRequirementDialog(
  readDraft: () => Promise<EditablePlayerRequest>,
  install: (draft: EditablePlayerRequest) => void,
  available: () => boolean,
): () => void {
  const dialog = document.querySelector("#requirements-dialog"),
    opener = document.querySelector("#requirements-open");
  if (!(dialog instanceof HTMLDialogElement) || !(opener instanceof HTMLButtonElement))
    throw Error("Missing requirement dialog");
  /** @param id - Authored ID inside this one dialog. @param type - Native element class.
   * @returns Type-checked DOM binding; a missing control is a broken host installation. */
  function element<T extends HTMLElement>(id: string, type: { new (): T }): T {
    const el = document.getElementById(id);
    if (!(el instanceof type)) throw Error("Missing requirement control " + id);
    return el;
  }
  const section = element("edit-section", HTMLSelectElement),
    roleFields = element("role-fields", HTMLElement),
    predicateFields = element("predicate-fields", HTMLElement);
  const body = element("requirements-body", HTMLElement),
    close = element("requirements-close", HTMLButtonElement),
    row = element("requirement-row", HTMLSelectElement),
    id = element("requirement-id", HTMLInputElement),
    op = element("requirement-op", HTMLSelectElement),
    search = element("requirement-search", HTMLInputElement),
    find = element("requirement-find", HTMLButtonElement),
    next = element("requirement-next", HTMLButtonElement),
    args = element("requirement-operands", HTMLElement),
    strength = element("requirement-strength", HTMLSelectElement),
    rank = element("requirement-priority", HTMLElement),
    tier = element("requirement-tier", HTMLInputElement),
    weight = element("requirement-weight", HTMLInputElement),
    lock = element("requirement-lock", HTMLElement),
    schema = element("requirement-schema", HTMLElement),
    status = element("requirement-status", HTMLElement),
    apply = element("requirement-apply", HTMLButtonElement);
  let active: DialogState | undefined;
  const retire = (): void => {
    if (active?.telemetry) void active.telemetry.shutdown();
    active = undefined;
    if (dialog.open) dialog.close();
    body.hidden = true;
    apply.disabled = true;
    schema.textContent = "";
    args.replaceChildren();
    op.replaceChildren();
    row.replaceChildren();
  };
  /** @param error - Bounded host/gateway failure. Keep invalid input available for correction. */
  const failure = (error: unknown): void => {
    status.textContent =
      error instanceof ContractFault
        ? "Check " + (error.path || "/") + " · " + error.message
        : "Could not open or validate these requirements.";
    if (error instanceof ContractFault) {
      const match = /\/args\/(\d+)/u.exec(error.path);
      if (match?.[1])
        args.children
          .item(Number(match[1]))
          ?.querySelector<HTMLElement>("input, select, textarea")
          ?.focus();
    }
  };
  const updateSection = (): void => {
    const roles = section.value === "roles";
    roleFields.hidden = !roles;
    predicateFields.hidden = roles;
    apply.textContent = roles ? "Apply role change" : "Apply requirement";
    apply.disabled =
      !active?.editor || (roles ? !roleControls.ready() : !op.value || !active.readers);
  };
  const roleControls = bindRoleControls(() => active?.editor, updateSection, failure);
  section.addEventListener("change", updateSection);
  const renderArgs = (): void => {
    const state = active;
    args.replaceChildren();
    schema.textContent = "";
    apply.disabled = true;
    if (!state?.editor) return;
    const render = ++state.render;
    delete state.readers;
    if (!op.value) return;
    const selected = state.editor.rows.find((r) => r.id === row.value);
    const description = state.editor.describe(
      op.value,
      selected?.op === op.value ? selected.args : [],
    );
    schema.textContent = JSON.stringify(description.schema, null, 2);
    if (!state.graphs && description.operands.some((f) => f.input.kind === "graph")) {
      // Keep the graph form and its styles off the ordinary player entry.
      // An earlier import must not revive a cancelled or changed selection.
      void import("./graph-control")
        .then((controls) => {
          if (active !== state || render !== state.render) return;
          state.graphs = controls;
          renderArgs();
        })
        .catch((error: unknown) => {
          if (active === state && render === state.render) failure(error);
        });
      return;
    }
    state.readers = description.operands.map((field, index) => {
      const group = document.createElement("div");
      args.append(group);
      return renderOperand(group, field, index, state.graphs, state.usage?.[description.id]);
    });
    updateSection();
  };
  const selectRow = (): void => {
    const editor = active?.editor;
    if (!editor) return;
    const selected = editor.rows.find((r) => r.id === row.value);
    let suffix = 1;
    const ids = new Set(editor.rows.map((r) => r.id));
    while (ids.has("requirement-" + String(suffix))) suffix++;
    id.value = selected?.id ?? "requirement-" + String(suffix);
    if (selected) {
      if (![...op.options].some((o) => o.value === selected.op))
        op.add(new Option(editor.describe(selected.op).label, selected.op));
      op.value = selected.op;
    }
    strength.value = selected?.strength ?? "hard";
    tier.value = selected?.tier ?? "0";
    weight.value = selected?.weight ?? "1";
    rank.hidden = strength.value !== "soft";
    renderArgs();
  };
  /** @param state - Current visible editor. @param cursor - Continuation of the exact same filter.
   * @returns After showing one page while retaining any already edited active operation. */
  const loadPage = async (state: DialogState, cursor?: string): Promise<void> => {
    if (!state.editor) return;
    const request = ++state.query,
      filter = search.value;
    const page = await state.editor.discover(filter, cursor);
    if (active !== state || request !== state.query || filter !== search.value) return;
    const previous = op.selectedOptions[0];
    op.replaceChildren(...page.operations.map((s) => new Option(s.label, s.id)));
    if (previous) {
      if (![...op.options].some((o) => o.value === previous.value))
        op.add(new Option(previous.text, previous.value));
      op.value = previous.value;
    } else renderArgs();
    state.search = filter;
    state.next = page.next;
    next.hidden = !page.next;
    status.textContent = page.operations.length ? "" : "No predicates match this page.";
  };
  const open = async (): Promise<void> => {
    retire();
    dialog.showModal();
    section.value = "requirements";
    updateSection();
    if (!available()) {
      status.textContent =
        "Apply the interpretation or close text input before editing other requirements.";
      return;
    }
    const state: DialogState = { query: 0, edits: 0, next: undefined, search: "", render: 0 };
    active = state;
    search.value = "";
    next.hidden = true;
    status.textContent = "Reading the active catalog…";
    try {
      const [draft, api, observe, settings] = await Promise.all([
        readDraft(),
        import("@scenurgy/world-host/requirement-editor"),
        import("@scenurgy/telemetry"),
        import("../diagnostics/telemetry-config"),
      ]);
      if (active !== state) return;
      const grant = await draft.capability.admission(draft.request);
      if (active !== state) return;
      const telemetry = new observe.Telemetry(
        "scenurgy.player",
        import.meta.env.DEV,
        settings.telemetryOptions(),
      );
      state.telemetry = telemetry;
      lock.textContent = grant.authority.context.setting + " · Catalog " + grant.metadata.lock;
      state.draft = draft;
      if (grant.usage) state.usage = grant.usage;
      state.editor = await api.openRequirementEditor(
        draft.request.command,
        grant.metadata,
        grant.authority,
        (name) => telemetry.observe(name),
        grant.graphIssue,
      );
      if (active !== state) return;
      row.replaceChildren(
        ...state.editor.rows.map((r) => new Option(r.id, r.id)),
        new Option("New requirement", ""),
      );
      await loadPage(state);
      if (active !== state) return;
      selectRow();
      roleControls.open();
      body.hidden = false;
      row.focus();
    } catch (error) {
      if (active === state) failure(error);
    }
  };
  const submit = async (): Promise<void> => {
    const state = active;
    if (!state?.editor || !state.draft || apply.disabled) return;
    if (section.value !== "roles" && !state.readers) return;
    const version = ++state.edits;
    apply.disabled = true;
    try {
      const mode = strength.value;
      if (mode !== "hard" && mode !== "default" && mode !== "soft")
        throw Error("Invalid strength choice");
      const result =
        section.value === "roles"
          ? await state.editor.applyRole(roleControls.change())
          : await state.editor.apply({
              ...(row.value ? { replace: row.value } : {}),
              id: id.value,
              op: op.value,
              args: state.readers?.map((read) => read()) ?? [],
              priority:
                mode === "soft"
                  ? { strength: mode, tier: tier.value, weight: weight.value }
                  : { strength: mode },
            });
      if (active !== state || state.edits !== version) return;
      const draft = state.draft;
      retire();
      install({ capability: draft.capability, request: { ...draft.request, ...result } });
    } catch (error) {
      if (active === state && state.edits === version) {
        failure(error);
        apply.disabled = false;
      }
    }
  };
  const edited = (): void => {
    if (active?.editor) {
      active.edits++;
      status.textContent = "";
      updateSection();
    }
  };
  dialog.addEventListener("input", edited);
  dialog.addEventListener("change", edited);
  opener.addEventListener("click", () => {
    void open();
  });
  close.addEventListener("click", retire);
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    retire();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) retire();
  });
  row.addEventListener("change", selectRow);
  op.addEventListener("change", renderArgs);
  strength.addEventListener("change", () => {
    rank.hidden = strength.value !== "soft";
  });
  search.addEventListener("input", () => {
    if (active) {
      active.query++;
      next.hidden = true;
    }
  });
  /** @param more - User explicitly requested the next page of the current filter. */
  const discover = (more: boolean): void => {
    const state = active;
    if (!state || (more && (search.value !== state.search || !state.next))) return;
    void loadPage(state, more ? state.next : undefined).catch((error: unknown) => {
      if (active === state) failure(error);
    });
  };
  find.addEventListener("click", () => {
    discover(false);
  });
  next.addEventListener("click", () => {
    discover(true);
  });
  apply.addEventListener("click", () => {
    void submit();
  });
  return retire;
}
