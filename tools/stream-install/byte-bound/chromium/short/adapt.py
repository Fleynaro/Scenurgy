"""Build a test-only short probe from an exact inventory-checked source."""
import hashlib
import sys
from pathlib import Path

path = Path(sys.argv[1])
src = path.read_bytes()
if hashlib.sha256(src).hexdigest() != "602b47279906b446dec9cbd110944960b5341e568f3447e3772fc0aad2d921dc":
    raise SystemExit("unexpected parent probe")
text = src.decode()
changes = [
    ('import { observe } from "./observe.mjs";',
     'import { observe } from "./observe.mjs";\nimport { install, beginTrace, endTrace, cpu } from "./timing.mjs";\n'
     'const mode = process.env.SHORT_TRACE_MODE;\n'
     'if (!["off", "longtask", "trace"].includes(mode)) throw Error("Choose one observer mode");'),
    ('count: 4,', 'count: 2,'),
    ('  await page.addInitScript(observe, { atomic: false, count: scenario.count });',
     '  if (mode === "off") await page.addInitScript(observe, { atomic: false, count: scenario.count });\n'
     '  else await page.addInitScript({ content: "(" + observe.toString() + ")({ atomic:false, count:2 }); (" +\n'
     '    install.toString() + ")(" + (mode === "trace") + ");" });'),
    ('  const gen = Date.now();',
     '  const trace = mode === "trace" ? await beginTrace(system) : { available:false, reason:"off" };\n'
     '  const startProcess = mode === "trace" ? await processClock() : null;\n'
     '  const gen = Date.now();'),
    ('  async function roles() {',
     '  async function processClock() {\n'
     '    const a = process.hrtime.bigint();\n'
     '    const data = await system.send("SystemInfo.getProcessInfo").catch(() => ({processInfo:[]}));\n'
     '    return { data:data.processInfo, ns:a, latencyMs:Number(process.hrtime.bigint()-a)/1e6 };\n'
     '  }\n  async function roles() {'),
    ('  await system.detach();\n  await page.keyboard.up("d");',
     '  await page.keyboard.up("d");'),
    ('  if (faults.length) throw Error(faults[0]);',
     '  if (faults.length) throw Error(faults[0]);\n'
     '  const endProcess = startProcess ? await processClock() : null;\n'
     '  const browser = mode === "off" ? null : await page.evaluate(() => window.scenurgyShortTrace());\n'
     '  const traced = await endTrace(system, trace, browser?.marks, labels);\n'
     '  await system.detach();\n'
     '  const processCpu = startProcess && endProcess ? {\n'
     '    wallMs:Number(endProcess.ns-startProcess.ns)/1e6,\n'
     '    cdpBracketMs:[startProcess.latencyMs,endProcess.latencyMs],\n'
     '    cpuMs:cpu(startProcess.data,endProcess.data),\n'
     '  } : null;\n'
     '  writeFileSync(out + "/timing.json", JSON.stringify({ mode, browser, trace:traced, processCpu }));'),
    ('      { timeout: 147000 },', '      { timeout: 105000 },')
]
for old, new in changes:
    if text.count(old) != 1:
        raise SystemExit("unexpected probe structure")
    text = text.replace(old,new)
Path(sys.argv[2]).write_text(text)
