"""On-demand refresh for the World + India dashboard.
No scheduler. Run from the repo root:

    python3 pipeline/refresh.py
    python3 pipeline/refresh.py --india-only
    python3 pipeline/refresh.py --global-only
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys

ROOT = os.path.join(os.path.dirname(__file__), "..")
PY = sys.executable

GLOBAL = [
    "pipeline/build_snapshot.py",
    "pipeline/build_bond.py",
    "pipeline/issuer_flows.py",
    "pipeline/build_flows_tf.py",
    "pipeline/build_all_assets.py",
    "pipeline/build_returns.py",
    "pipeline/build_trend.py",
]
INDIA = [
    "pipeline/build_india.py",
    "pipeline/build_india_trend.py",
]


def run(script):
    print("==>", script, flush=True)
    r = subprocess.run([PY, script], cwd=ROOT)
    if r.returncode != 0:
        print(f"FAILED {script} exit {r.returncode}", flush=True)
    return r.returncode


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--india-only", action="store_true")
    p.add_argument("--global-only", action="store_true")
    args = p.parse_args()
    steps = []
    if not args.india_only:
        steps += GLOBAL
    if not args.global_only:
        steps += INDIA
    codes = [run(s) for s in steps]
    sys.exit(0 if all(c == 0 for c in codes) else 1)


if __name__ == "__main__":
    main()
