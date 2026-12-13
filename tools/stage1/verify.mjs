// Node 22 runs the same strict TypeScript policy as Vitest. The CLI is deliberately thin:
// no artifact writer, arbitrary manifest command, reproducer, or snapshot update path exists.
import { collectReleaseInputs } from "./inputs.ts";
import { inspectStage1 } from "./preflight.ts";
import { describeLocalProfiles } from "./local-profile.ts";

const inputs = collectReleaseInputs(process.cwd(), process.argv.slice(2));
const report = inspectStage1(inputs);
// Advertise the exact source-only recipes when the local script is present.
// This is a static inventory, not evidence or release profile wiring.
const localSourceProfiles = inputs.scripts.has("verify:stage1:local")
  ? describeLocalProfiles()
  : [];
console.log(JSON.stringify({ ...report, localSourceProfiles }, null, 2));
// No trusted, complete Stage 1 profile is registered yet. This command is not verify:foundation.
process.exitCode = 1;
