"""Recreate the exact Ara outer proxy provenance in its own directory."""
from pathlib import Path
from sys import argv
from tops import run

# First source quad -> size, including separate collar, jacket shell, front inset and trousers.
OUTER = {
    "male_casualsuit05": ("smart-jacket", "284f3c3191c6e07e1f1818bf5505e3f5a5eaa2f3a112894956eb9382c9977853",
                          {0: 234, 194: 1600, 1454: 308, 1762: 856}, 1762),
}

if __name__ == "__main__":
    if len(argv) != 3:
        raise SystemExit("Usage: python3 -B outer.py PINNED_ARA_ZIP NEW_OUTPUT_DIR")
    run(Path(argv[1]), Path(argv[2]), OUTER)
