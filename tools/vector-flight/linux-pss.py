"""Optionally sample the Chromium process tree during a Linux flight probe."""

from collections import deque
import json
import os
from pathlib import Path
import subprocess
import sys
import time


def process_tree():
    table = {}
    for row in os.scandir("/proc"):
        if not row.name.isdecimal():
            continue
        try:
            # /proc/task/*/children is not mounted on every cloud runner.
            fields = (Path(row.path) / "stat").read_text().rsplit(")", 1)[1].split()
            table.setdefault(int(fields[1]), []).append(int(row.name))
        except (OSError, IndexError, ValueError):
            continue
    return table


def sample_pss(runner_pid):
    tree = process_tree()
    queue = deque(tree.get(runner_pid, ()))
    unique = set()
    total = 0
    measured = 0
    while queue:
        pid = queue.popleft()
        if pid in unique:
            continue
        unique.add(pid)
        queue.extend(tree.get(pid, ()))
        try:
            lines = Path(f"/proc/{pid}/smaps_rollup").read_text().splitlines()
            value = next(line for line in lines if line.startswith("Pss:"))
            total += int(value.split()[1]) * 1024
            measured += 1
        except (OSError, ValueError, StopIteration):
            continue
    # Never compare a partial tree against a fully measured one. A
    # transient process exit simply invalidates this sample.
    if measured and measured == len(unique):
        return total, measured
    return None


def measure(command):
    out = Path(os.environ.get("OUTPUT_DIR", "."))
    proc = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    with proc.stdout as stream:
        os.set_blocking(stream.fileno(), False)
        observed = []
        ready = False
        ended = False
        tail = b""
        try:
            while proc.poll() is None:
                buf = stream.read() or b""
                if buf:
                    sys.stdout.buffer.write(buf)
                    sys.stdout.buffer.flush()
                    # These markers belong to the probe, and can span reads.
                    text = tail + buf
                    ready = ready or b"READY buffered " in text
                    ended = ended or b"COPIED FRAME " in text or b"\nTRACE " in text
                    tail = text[-32:]
                if ready and not ended:
                    result = sample_pss(proc.pid)
                    if result:
                        observed.append(result)
                time.sleep(0.25)
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait()
            sys.stdout.buffer.write(stream.read() or b"")
            sys.stdout.buffer.flush()
    peak, count = max(observed, default=(None, None))
    report = {
        "peakBrowserTreePssBytes": peak,
        "processCountAtPeak": count,
        "samples": len(observed),
        "window": "first ready to fourth frame copied" if "--handoffs=4" in command else "first ready to second frame copied",
        "note": "Proportional Linux resident bytes; excludes Node and does not measure GPU VRAM.",
    }
    (out / "process-pss.json").write_text(json.dumps(report, indent=2) + "\n")
    return proc.returncode


if __name__ == "__main__":
    if not sys.platform.startswith("linux") or len(sys.argv) < 2:
        sys.exit("Usage on Linux: OUTPUT_DIR=run python3 linux-pss.py node tools/vector-flight/probe.mjs [options]")
    sys.exit(measure(sys.argv[1:]))
