/** @returns Native modal controls for the catalog-backed editor. The dialog controller
 * owns the current draft, field readers and focus lifecycle inside these stable slots. */
export function RequirementDialog() {
  return (
    <dialog id="requirements-dialog" aria-labelledby="requirements-heading">
      <h2 id="requirements-heading">Structured requirements</h2>
      <div id="requirements-body" hidden>
        <label htmlFor="edit-section">Edit</label>
        <select id="edit-section">
          <option value="requirements">Requirements</option>
          <option value="roles">Entity roles</option>
        </select>
        <div id="role-fields" hidden>
          <label htmlFor="role-action">Role action</label>
          <select id="role-action">
            <option value="add">Add a new role</option>
            <option value="rename">Rename a role</option>
            <option value="remove">Remove a role</option>
          </select>
          <div id="role-existing">
            <label htmlFor="role-selected">Current role</label>
            <select id="role-selected"></select>
          </div>
          <div id="role-name">
            <label htmlFor="role-id">New role ID</label>
            <input id="role-id" maxLength={128} />
          </div>
          <div id="role-vocabulary">
            <label htmlFor="role-type">Entity type</label>
            <select id="role-type"></select>
            <details>
              <summary>Find entity types</summary>
              <label htmlFor="role-search">Search types</label>
              <input id="role-search" maxLength={256} />
              <button type="button" id="role-find">
                Search types
              </button>
              <button type="button" id="role-next" hidden>
                Next type page
              </button>
            </details>
          </div>
          <p>Reassign references before renaming or removing a role they use.</p>
        </div>
        <div id="predicate-fields">
          <div className="requirement-identity">
            <label>
              Requirement <select id="requirement-row"></select>
            </label>
            <label>
              Requirement ID <input id="requirement-id" maxLength={128} />
            </label>
          </div>
          <label>
            Catalog operation <select id="requirement-op"></select>
          </label>
          <details>
            <summary>Find catalog operations</summary>
            <label>
              Search operations <input id="requirement-search" maxLength={256} />
            </label>
            <button id="requirement-find" type="button">
              Search catalog
            </button>
            <button id="requirement-next" type="button" hidden>
              Next page
            </button>
          </details>
          <fieldset>
            <legend>Arguments</legend>
            <div id="requirement-operands"></div>
          </fieldset>
          <label htmlFor="requirement-strength">Strength</label>
          <select id="requirement-strength">
            <option value="hard">Hard requirement</option>
            <option value="default">Default requirement</option>
            <option value="soft">Soft preference</option>
          </select>
          <div id="requirement-priority" hidden>
            <label>
              Priority tier{" "}
              <input id="requirement-tier" inputMode="numeric" maxLength={32} defaultValue="0" />
            </label>
            <label>
              Weight{" "}
              <input id="requirement-weight" inputMode="decimal" maxLength={96} defaultValue="1" />
            </label>
          </div>
          <details>
            <summary>Operation JSON schema</summary>
            <p id="requirement-lock"></p>
            <pre id="requirement-schema"></pre>
          </details>
        </div>
      </div>
      <footer>
        <p id="requirement-status" role="status" aria-label="Requirement editor status"></p>
        <div className="intent-actions">
          <button id="requirement-apply" type="button" disabled>
            Apply requirement
          </button>
          <button id="requirements-close" type="button">
            Cancel editing
          </button>
        </div>
      </footer>
    </dialog>
  );
}
