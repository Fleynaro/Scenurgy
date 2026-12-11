# Rule explorer and generation report

[Player](../README.md) · [GUI](../../../../docs/GUI_PLAN.md) · [Planning](../../../world-host/planning/README.md) · [Rules](../../../../packages/solver/rules/README.md)

[Rule explorer](catalog.png) · [Generation report](report.png) · [Entity details on a narrow screen](mobile.png)

The [Playwright suite](../../../../tests/browser/generation-inspector.spec.ts) captures the settlement policy and **A seated workspace** (seed 41047) at 1280 × 800. The 390 × 844 capture shows the house in **Beside the current** and its constraints on the watercourse and clearing. These are production Chromium captures. The small viewport checks layout and navigation only.

## How to read a world

Open **New world → Rule explorer** before choosing a preset. Search supports several words, actor IDs, operation names, output types, providers and source paths. Combine the search with the asset pack, rule kind, scope and entity type filters. **Vocabulary** includes type ancestry, provider outputs, properties and operation signatures. Follow a chip to a related record and use **Previous record** to return to the previous selection and filters. On a phone, selecting a row opens a full-width detail page. **Back to list** returns to its results. Escape closes the dialog and restores focus.

**Inspect draft** admits the same form or edited Director input as **Generate world**. A draft can declare local policies. It has no committed effects. A fresh form preview gets a disposable address, so a subsequent form launch can have a different root and hash. Preview leaves the last run alone.

**Generation report** appears when the command is admitted. Its three columns lead to searchable lists.

| Section | What it proves |
| --- | --- |
| Requirements | The original normalized constraints, role declarations, shapes, local programs and overrides. The overview also retains the exact submitted JSON, effective seed, catalog and request hash. |
| Applied rules | Distinct programs with at least one supported goal, covered slot or confirmed predicate on the selected branch. Effect counts count those records. Several records can come from a single match. A suppressed effect is shown alongside its replacement and excluded from the applied count. |
| Entities | The confirmed owners for request and inferred roles, including the site surface. A placement count excludes that shared terrain owner. A group links all of its members, including an explicitly included occupant. |

The rule detail separates **When**, **Then** and **Run evidence**. Entity links show participants in a match. A participant may already exist as an explicit requirement. **Candidate providers** are discovered from manifest types and advertised capabilities. The entity card shows the provider actually bound, where applicable.

Try **A seated workspace**. The single activity requires a surface. The next rule equips it with seating. Follow a table or chair to its chosen joinery recipe. **Two worktables** adds two Director rules to the installed list. Filter by **Request** and inspect the east group. **One seat turned away** lets you inspect a suppressed orientation and its replacement on just one chair. **Field school** connects the requested class size to occupied cells and derived seats. **Beside the current** keeps the house, the watercourse and the clearing constraints visible together.

## Ownership and limits

[GeneratorInspector](GeneratorInspector.tsx) loads only on demand. [Catalog discovery](catalog.ts) walks verified settings, manifest pages and the pack programs behind them. [Rule descriptions](rule-description.ts) combine pack-authored text with executable triggers and outputs. The current inventory has 18 site and four furnishing rules in the player. Four headless access policies have reference scope. Two frontage policies ship as pack exports. The two direct terrain hosts contribute vocabulary and actual measurements. Their geometric code is outside the declarative rule inventory. A historical furniture lock displays its own rule operands and pin. Current-only programs remain discoverable as another edition.

[Run state](run.ts) is local to one mounted player. [The controller](../entry.ts) fences results by launch identity. The [host evidence contract](../../../world-host/planning/inspection.ts) reports a selected expansion, effective matches and detached readback. [Trace extraction](trace.ts) keeps role and constraint IDs distinct, follows shared roots and handles authored slot coverage. [Lookup indexes](indexes.ts) join by installation, edition and rule namespace. They never match by label or infer a policy from a similar-looking output. The application derives the dependency order for display, without counting search iterations. Opening the inspector cannot run a solver, materialize assets or influence a grant.

[Overview](Overview.tsx), [record details](Detail.tsx) and [measurements](Measurements.tsx) use inert text. The native modal blocks background input. Large records are serialized for the expanded disclosure or explicit export. A new launch replaces the previous report. **Export JSON** downloads local diagnostics containing formal requirements, world IDs and observed data. Review it before sharing. The original free-text prompt, credentials, renderer, telemetry streams and workers are outside this report. It has no authority as a command or checkpoint.

A stopped or cancelled launch leaves no successful effects in its report. Rejected provisional branches are excluded. A cold checkpoint retains only the existing journal evidence. A recovered site can show persisted service reasons, a recovered room can show checked objects, and the terrain adapters can read back measurements. No restoration path reruns generation to manufacture history. Save the report separately to keep the full original request and trace.

## Reproduction and regression checks

Run `npm exec vitest run tests/unit/inspector-catalog.test.ts tests/integration/generation/inspection-index.test.ts tests/integration/generation/furnishing-inspection.test.ts tests/integration/generation/site-composition.test.ts` and `npm run test:browser -- generation-inspector.spec.ts`. [Browser cases](../../../../tests/browser/generation-inspector.spec.ts) exercise preflight, filtering, links, a second launch, export, replacement, refusal, touch-sized layout and cold recovery.

What if two independent requirements ask for the same activity? The [index regression](../../../../tests/integration/generation/inspection-index.test.ts) checks that both IDs reach the shared result. What if a compatible surface is idle or a local collection is empty? The policy remains discoverable without receiving a spurious activation. An [assignment regression](../../../../tests/integration/generation/relational-rules/defaults.test.ts) checks that the selected witness survives a later search branch. [Floor](../../../../tests/integration/generation/furnishing-inspection.test.ts) and [site](../../../../tests/integration/generation/site-composition.test.ts) tests compare retained World data with observation enabled and disabled.

## What if the request or catalog changes?

The invariant is that an applied rule must have specific evidence on the selected, committed branch. The solver owns support and effective groundings, the coordinator gates publication, and the player only joins the result to descriptive metadata. Both a single seated activity and a group with an existing member use these links. An idle table, rejected provider or cancelled attempt cannot acquire a firing through type compatibility.

An additional implementation on a verified manifest enters the vocabulary of that installation through catalog discovery. A compatible candidate only appears as the chosen provider if its actual binding is published. An installation with a new executable rule family must also expose its trusted programs, origins and evidence to the inspector. Geometric hosts expose their own measurements. These boundaries preserve the authority of the solver and the packs. No branch looks up a preset, seed or role spelling. This is evidence for inspection of the current GD01–GD06 paths. Cross-host composition and the other pending [P20](../../../../docs/PROJECT_ISSUES.md#p20) gates remain open.
