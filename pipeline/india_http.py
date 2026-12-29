"""Shared HTTP helpers for the India pipeline. Never invents numbers."""
from __future__ import annotations

import datetime as dt
import io
import time
from typing import Any

import requests

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    "Accept": "*/*",
}


def session() -> requests.Session:
    s = requests.Session()
    s.headers.update(UA)
    return s


def get(s: requests.Session, url: str, timeout: int = 40, retries: int = 3, **kw) -> requests.Response:
    last: Exception | None = None
    for i in range(retries):
        try:
            r = s.get(url, timeout=timeout, **kw)
            return r
        except Exception as e:
            last = e
            time.sleep(1.5 * (i + 1))
    raise last  # type: ignore[misc]


def nse_session() -> requests.Session:
    s = session()
    try:
        s.get("https://www.nseindia.com/", timeout=20)
    except Exception:
        pass
    s.headers.update({"Referer": "https://www.nseindia.com/", "Accept": "application/json,text/plain,*/*"})
    return s


def yahoo_chart(sym: str, range_: str = "5y") -> dict[str, Any]:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{requests.utils.quote(sym)}?range={range_}&interval=1d&includePrePost=false"
    r = requests.get(url, headers=UA, timeout=30)
    r.raise_for_status()
    res = (r.json().get("chart") or {}).get("result")
    if not res:
        raise RuntimeError(f"Yahoo chart empty for {sym}")
    meta = res[0].get("meta") or {}
    ts = res[0].get("timestamp") or []
    q = ((res[0].get("indicators") or {}).get("quote") or [{}])[0]
    closes = q.get("close") or []
    vols = q.get("volume") or []
    rows = []
    for t, c, v in zip(ts, closes, vols):
        if c is None:
            continue
        d = dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()
        rows.append({"d": d, "c": float(c), "v": None if v is None else float(v)})
    # de-dup keep last
    by = {}
    for row in rows:
        by[row["d"]] = row
    series = [by[k] for k in sorted(by)]
    return {
        "symbol": sym,
        "currency": meta.get("currency"),
        "name": meta.get("shortName") or meta.get("longName") or sym,
        "last": meta.get("regularMarketPrice"),
        "lastTime": meta.get("regularMarketTime"),
        "series": series,
        "asOf": series[-1]["d"] if series else None,
    }


def pending(reason: str, source: str | None = None) -> dict[str, Any]:
    out = {"status": "pending", "reason": reason, "value": None}
    if source:
        out["source"] = source
    return out


def ok(value: Any, **extra) -> dict[str, Any]:
    return {"status": "ok", "value": value, **extra}


def ist_now() -> tuple[dt.datetime, str]:
    now = dt.datetime.now(dt.timezone.utc)
    ist = now + dt.timedelta(hours=5, minutes=30)
    return now, ist.strftime("%-d %b %Y, %H:%M IST")


def parse_nse_date(s: str) -> str | None:
    s = (s or "").strip()
    for fmt in ("%d-%b-%Y", "%d-%m-%Y", "%d/%m/%Y", "%Y-%m-%d", "%d %b %Y"):
        try:
            return dt.datetime.strptime(s, fmt).date().isoformat()
        except ValueError:
            continue
    return None
