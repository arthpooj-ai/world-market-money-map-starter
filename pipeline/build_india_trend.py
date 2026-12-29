"""Build data/india_trend.json from data/india.json. Groq only if GROQ_API_KEY is set.
Without a key, writes a pending LLM block. Never fabricates a summary."""
from __future__ import annotations

import json
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from india_http import ist_now

ROOT = os.path.join(os.path.dirname(__file__), "..")
INDIA = os.path.join(ROOT, "data", "india.json")
OUT = os.path.join(ROOT, "data", "india_trend.json")
MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")
URL = "https://api.groq.com/openai/v1/chat/completions"


def cat_net(month, names):
    total = 0.0
    n = 0
    for c in month.get("categories") or []:
        if str(c.get("name") or "").lower() in {n.lower() for n in names} and c.get("net") is not None:
            total += c["net"]
            n += 1
    return total if n else None


def tables(india):
    months = (india.get("amfi") or {}).get("months") or []
    buckets = {
        "large": ["Large Cap Fund"],
        "mid": ["Mid Cap Fund"],
        "small": ["Small Cap Fund"],
        "gilt": ["Gilt Fund", "10-year Constant Maturity Gilt Fund"],
        "corp": ["Corporate Bond Fund"],
        "liquid": ["Liquid Fund", "Overnight Fund"],
        "gold": ["Gold ETF"],
        "silver": ["Silver ETF"],
    }
    rows = []
    for bid, names in buckets.items():
        cells = {}
        for label, n in [("1M", 1), ("3M", 3), ("6M", 6), ("1Y", 12), ("3Y", 36)]:
            window = months[-n:] if months else []
            if len(window) < n:
                cells[label] = {"flow": None, "status": "na", "note": f"only {len(window)} published AMFI months"}
            else:
                vals = [cat_net(m, names) for m in window]
                if any(v is None for v in vals):
                    cells[label] = {"flow": None, "status": "na", "note": "category missing in a month"}
                else:
                    cells[label] = {"flow": sum(vals), "status": "ok" if len(window) == n else "partial", "note": f"{window[0]['month']} to {window[-1]['month']}"}
        cells["1W"] = {"flow": None, "status": "na", "note": "AMFI category flows are monthly; 1W is n/a"}
        rows.append({"id": bid, "label": bid, "cells": cells})
    fii_daily = ((india.get("fiiDii") or {}).get("nsdlMonth") or {}).get("daily") or []
    equity = [x for x in fii_daily if x.get("asset") == "Equity" and x.get("net") is not None]
    fii_cells = {"1W": None, "1M": None, "3M": None, "6M": None, "1Y": None, "3Y": None}
    if equity:
        last = equity[-5:]
        fii_cells["1W"] = {"flow": sum(x["net"] for x in last), "status": "partial" if len(last) < 5 else "ok", "note": f"{len(last)} published NSDL equity sessions"}
        fii_cells["1M"] = {"flow": sum(x["net"] for x in equity), "status": "partial", "note": "NSDL current-month daily equity only"}
    for k, v in list(fii_cells.items()):
        if v is None:
            fii_cells[k] = {"flow": None, "status": "na", "note": "NSDL history shorter than this window"}
    rows.append({"id": "fii", "label": "FII equity (NSDL)", "cells": fii_cells})
    return {"amfiLatest": (india.get("amfi") or {}).get("latest"), "rows": rows}


def groq_summary(T):
    key = os.environ.get("GROQ_API_KEY")
    if not key:
        return {
            "status": "pending",
            "reason": "summary not generated — add GROQ_API_KEY",
            "provider": "Groq",
            "model": None,
            "output": None,
        }
    prompt = "India flow tables in INR crore. Use only these figures.\n" + json.dumps(T, indent=1)
    body = json.dumps({
        "model": MODEL,
        "messages": [
            {"role": "system", "content": "Write a grounded India flow summary. Copy figures exactly. No investment advice. Return JSON {trend_summary, conclusion}."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }).encode()
    req = urllib.request.Request(URL, data=body, headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        resp = json.load(r)
    txt = resp["choices"][0]["message"]["content"]
    out = json.loads(txt)
    now, ist = ist_now()
    return {"status": "ok", "provider": "Groq", "model": resp.get("model", MODEL), "generatedAtIST": ist, "output": out}


def main():
    india = json.load(open(INDIA))
    T = tables(india)
    now, ist = ist_now()
    llm = groq_summary(T)
    json.dump({"builtAtUtc": now.isoformat(timespec="seconds"), "builtAtIST": ist, "tables": T, "llm": llm}, open(OUT, "w"), indent=1)
    print("wrote", OUT, "llm", llm["status"], llm.get("reason") or "")


if __name__ == "__main__":
    main()
