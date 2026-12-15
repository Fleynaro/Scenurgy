"""Keep worker timing attached to the terminal result, never the hint."""
from pathlib import Path
import hashlib
import sys

def replace(path, old, new):
    f = Path(path)
    text = f.read_text()
    if text.count(old) != 1:
        raise ValueError(f'Unexpected observer input in {path}')
    f.write_text(text.replace(old, new))

if sys.argv[1] == "B":
    # Only viewer.ts overlaps the passive clocks. Verify that the only
    # change from the candidate is an extra argument at the flight call.
    original = "                notice,\n              ),\n              lease,"
    opt_in = "                (): boolean => !!session && !document.hidden && flight.hasInput,\n"
    candidate = Path("candidate-viewer").read_text()
    stock = candidate.replace(opt_in, "")
    if (candidate.count(opt_in) != 1 or
        hashlib.sha256(stock.encode()).hexdigest() != "18421bc64665ba67d21edef8b013a2a6da50d5e581596feee4edbfd959383571"):
        raise ValueError("Unexpected controller delta")
    replace("apps/client/generation/viewer.ts", original,
            original.replace("notice,\n", "notice,\n" + opt_in))

probe = "tools/urban-flight/probe.mjs"
replace(probe, 'if (variant !== "A") throw Error("Stock attribution only");',
        'if (!["A","B"].includes(variant)) throw Error("Expected A or B");')
replace(probe, "            if (!t) return;", """            if (!t) return;
            if (data.kind === "vector.street") {
              if (t.claim) throw Error("Duplicate claim on centre");
              t.claim = {x:data.owner.x, z:data.owner.z, at:performance.now()};
              return;
            }""")
replace("tools/urban-flight/worker-clock.js",
        "    if (!sample) return Reflect.apply(post,this,args);",
        '    if (!sample || args[0]?.kind === "vector.street") return Reflect.apply(post,this,args);')
