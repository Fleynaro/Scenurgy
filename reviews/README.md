# Engineering reviews

[Scenurgy](../README.md) · [Issue register](../docs/PROJECT_ISSUES.md) · [Goal-driven generation contract](../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

These reports record the behavior of specific source revisions. Use the commit in each report to reproduce the observations, and the issue register to check current status. A review can propose a fix or acceptance test. Approval, implementation and verification are tracked separately.

## Reports

- [12 December 2026 · P20 recovery](2026-12-12-p20-recovery.md) traces admission, physical negotiation, publication, restoration, pack substitution and remaining release risks.

- [11 December 2026 · Can the director leave most of the world unspecified?](2026-12-11-goal-driven-generation.md) follows World.Generate from the director's constraints through rule expansion, placement, publication and recovery. It includes a finding index, source permalinks, regression cases and [runnable probes](2026-12-11-goal-driven-generation.md#reproducing-the-findings).

## Reading the evidence

Each report distinguishes stock behavior, test installations and static analysis. Run examples against their pinned source in a disposable checkout with the repository's Node version and locked dependencies. Keep temporary inputs and generated output outside version control. The root [documentation check](../tools/check-docs.mjs) checks local links and anchors. Confirm source line links against the referenced Git revision when adding a report.
