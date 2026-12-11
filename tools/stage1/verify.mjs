// Node 22 runs the same strict TypeScript policy as Vitest. The CLI is deliberately thin:
// no artifact writer, arbitrary manifest command, reproducer, or snapshot update path exists.
import { collectReleaseInputs } from "./inputs.ts";
import { inspectStage1 } from "./preflight.ts";

const report = inspectStage1(collectReleaseInputs(process.cwd(), process.argv.slice(2)));
console.log(JSON.stringify(report, null, 2));
// No trusted, complete Stage 1 profile is registered yet. This command is not verify:foundation.
process.exitCode = 1;
