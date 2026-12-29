"""Build data/india.json from published India sources. On-demand only.
Never invents numbers. Failed sources are stored as pending with a reason."""
from __future__ import annotations

import datetime as dt
import io
import json
import os
import re
import sys
from html.parser import HTMLParser

import pandas as pd
from bs4 import BeautifulSoup
from openpyxl import load_workbook
from pypdf import PdfReader

sys.path.insert(0, os.path.dirname(__file__))
from india_http import UA, get, ist_now, nse_session, parse_nse_date, pending, session, yahoo_chart

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "data", "india.json")

INDEX_MAP = {
    "nifty50": "NIFTY 50",
    "next50": "NIFTY NEXT 50",
    "midcap150": "NIFTY MIDCAP 150",
    "smallcap250": "NIFTY SMALLCAP 250",
    "nifty500": "NIFTY 500",
    "bank": "NIFTY BANK",
    "psubank": "NIFTY PSU BANK",
    "it": "NIFTY IT",
    "auto": "NIFTY AUTO",
    "pharma": "NIFTY PHARMA",
    "fmcg": "NIFTY FMCG",
    "energy": "NIFTY ENERGY",
    "metal": "NIFTY METAL",
    "realty": "NIFTY REALTY",
    "infra": "NIFTY INFRASTRUCTURE",
    "consumption": "NIFTY INDIA CONSUMPTION",
    "fin": "NIFTY FINANCIAL SERVICES",
    "vix": "INDIA VIX",
}

YAHOO = {
    "nifty50": "^NSEI",
    "bank": "^NSEBANK",
    "smallcap": "^CNXSC",
    "vix": "^INDIAVIX",
    "usdinr": "USDINR=X",
    "brent": "BZ=F",
    "us10y": "^TNX",
    "goldbees": "GOLDBEES.NS",
    "silverbees": "SILVERBEES.NS",
    "sensex": "^BSESN",
}

FACTSHEETS = {
    "nifty50": "https://www.niftyindices.com/Factsheet/ind_nifty50.pdf",
    "next50": "https://www.niftyindices.com/Factsheet/ind_next50.pdf",
    "midcap150": "https://www.niftyindices.com/Factsheet/ind_Nifty_Midcap_150.pdf",
    "smallcap250": "https://www.niftyindices.com/Factsheet/ind_Nifty_Smallcap_250.pdf",
    "nifty500": "https://www.niftyindices.com/Factsheet/ind_Nifty_500.pdf",
}

AMFI_BUCKETS = {
    "large": ["Large Cap Fund"],
    "mid": ["Mid Cap Fund"],
    "small": ["Small Cap Fund"],
    "gilt": ["Gilt Fund", "10-year Constant Maturity Gilt Fund"],
    "corp": ["Corporate Bond Fund"],
    "liquid": ["Liquid Fund", "Overnight Fund"],
    "gold": ["Gold ETF"],
    "silver": ["Silver ETF"],
    "credit": ["Credit Risk Fund"],
    "short": ["Short Term Fund"],
    "sectoral": ["Sectoral Fund"],
    "thematic": ["Thematic Fund"],
}


def src(id_, name, url, cadence, status, latest=None, reason=None, lag=None):
    return {"id": id_, "name": name, "url": url, "cadence": cadence, "status": status, "latest": latest, "reason": reason, "lag": lag}


def fetch_yahoo(sources):
    out = {}
    for k, sym in YAHOO.items():
        try:
            out[k] = yahoo_chart(sym, "5y")
            sources.append(src(f"yahoo_{k}", f"Yahoo Finance {sym}", f"https://finance.yahoo.com/quote/{sym}", "daily", "ok", out[k]["asOf"]))
        except Exception as e:
            out[k] = {"symbol": sym, "status": "pending", "reason": str(e), "series": []}
            sources.append(src(f"yahoo_{k}", f"Yahoo Finance {sym}", f"https://finance.yahoo.com/quote/{sym}", "daily", "pending", reason=str(e)))
    return out


def fetch_nse_indices(sources):
    s = nse_session()
    try:
        r = get(s, "https://www.nseindia.com/api/allIndices", timeout=30)
        r.raise_for_status()
        j = r.json()
        by = {x.get("index"): x for x in j.get("data") or []}
        rows = {}
        for k, name in INDEX_MAP.items():
            x = by.get(name)
            if not x:
                rows[k] = pending(f"{name} not in NSE allIndices", "NSE allIndices")
                continue
            rows[k] = {
                "status": "ok",
                "name": name,
                "last": x.get("last"),
                "previousClose": x.get("previousClose"),
                "percentChange": x.get("percentChange"),
                "pe": _num(x.get("pe")),
                "pb": _num(x.get("pb")),
                "dy": _num(x.get("dy")),
                "yearHigh": x.get("yearHigh"),
                "yearLow": x.get("yearLow"),
                "perChange30d": x.get("perChange30d"),
                "perChange365d": x.get("perChange365d"),
            }
        ts = j.get("timestamp")
        sources.append(src("nse_allIndices", "NSE allIndices", "https://www.nseindia.com/api/allIndices", "daily (intraday snapshot)", "ok", ts))
        return {"asOf": ts, "indices": rows}
    except Exception as e:
        sources.append(src("nse_allIndices", "NSE allIndices", "https://www.nseindia.com/api/allIndices", "daily", "pending", reason=str(e)))
        return {"status": "pending", "reason": str(e), "indices": {}}


def fetch_nse_mcap(sources):
    s = nse_session()
    try:
        r = get(s, "https://www.nseindia.com/api/market-data-pre-open?key=ALL", timeout=40)
        r.raise_for_status()
        j = r.json()
        raw = j.get("totalmarketcap")
        if raw in (None, "", "-"):
            raise RuntimeError("totalmarketcap missing")
        inr = float(raw)
        sources.append(src("nse_mcap", "NSE pre-open total market capitalisation", "https://www.nseindia.com/api/market-data-pre-open?key=ALL", "daily", "ok", j.get("timestamp")))
        return {
            "status": "ok",
            "asOf": j.get("timestamp"),
            "inr": inr,
            "crore": inr / 1e7,
            "note": "NSE published total market capitalisation of listed securities, in rupees. Converted to ₹ crore by dividing by 10,000,000.",
        }
    except Exception as e:
        sources.append(src("nse_mcap", "NSE total market capitalisation", "https://www.nseindia.com/api/market-data-pre-open?key=ALL", "daily", "pending", reason=str(e)))
        return pending(str(e), "NSE")


def fetch_factsheets(sources):
    s = session()
    out = {}
    for k, url in FACTSHEETS.items():
        try:
            r = get(s, url, timeout=40)
            r.raise_for_status()
            if r.content[:4] != b"%PDF":
                raise RuntimeError("not a PDF")
            text = PdfReader(io.BytesIO(r.content)).pages[0].extract_text() or ""
            date_m = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}", text)
            sectors = []
            block = False
            for line in text.splitlines():
                if "Sector Representation" in line or line.strip().startswith("Sector Weight"):
                    block = True
                    continue
                if block:
                    m = re.match(r"(.+?)\s+(\d+\.\d+)\s*$", line.strip())
                    if m:
                        sectors.append({"name": m.group(1).strip(), "weight": float(m.group(2))})
                    elif sectors and ("Company" in line or "Top con" in line):
                        break
            out[k] = {"status": "ok", "asOf": date_m.group(0) if date_m else None, "url": url, "sectors": sectors, "ffMcap": None, "ffMcapNote": "Factsheet names free-float market capitalisation as the methodology but the extracted text does not publish a rupee total."}
            sources.append(src(f"factsheet_{k}", f"NSE Indices factsheet {k}", url, "monthly", "ok", out[k]["asOf"]))
        except Exception as e:
            out[k] = pending(str(e), url)
            sources.append(src(f"factsheet_{k}", f"NSE Indices factsheet {k}", url, "monthly", "pending", reason=str(e)))
    return out


def fetch_fii_dii(sources):
    s = nse_session()
    latest = None
    try:
        r = get(s, "https://www.nseindia.com/api/fiidiiTradeReact", timeout=25)
        r.raise_for_status()
        rows = r.json()
        parsed = []
        for x in rows:
            parsed.append({
                "category": x.get("category"),
                "date": parse_nse_date(x.get("date") or "") or x.get("date"),
                "buy": _num(x.get("buyValue")),
                "sell": _num(x.get("sellValue")),
                "net": _num(x.get("netValue")),
                "unit": "INR crore",
            })
        latest = parsed
        asof = parsed[0]["date"] if parsed else None
        sources.append(src("nse_fiidii", "NSE FII/DII provisional cash-market trades", "https://www.nseindia.com/api/fiidiiTradeReact", "daily", "ok", asof, lag="Provisional, exchange trades; NSDL confirmed figures can differ."))
    except Exception as e:
        sources.append(src("nse_fiidii", "NSE FII/DII", "https://www.nseindia.com/api/fiidiiTradeReact", "daily", "pending", reason=str(e)))
        latest = pending(str(e), "NSE")

    nsdl_daily = _parse_nsdl_daily(sources)
    nsdl_month = _parse_nsdl_month(sources)
    nsdl_year = _parse_nsdl_year(sources)
    fortnight = _parse_nsdl_fortnight(sources)
    return {"nseLatest": latest, "nsdlDaily": nsdl_daily, "nsdlMonth": nsdl_month, "nsdlYear": nsdl_year, "fortnight": fortnight}


def _parse_nsdl_daily(sources):
    s = session()
    url = "https://www.fpi.nsdl.co.in/web/Reports/Latest.aspx"
    try:
        r = get(s, url, timeout=40)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")
        text = soup.get_text("\n", strip=True)
        m = re.search(r"Daily Trends in FPI Investments on ([0-9]{2}-[A-Za-z]{3}-[0-9]{4})", text)
        asof = parse_nse_date(m.group(1)) if m else None
        tables = soup.find_all("table")
        rows = []
        if tables:
            for tr in tables[0].find_all("tr"):
                cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
                if len(cells) >= 6:
                    rows.append(cells)
        equity_net = _nsdl_subtotal(text, "Equity")
        debt_net = None
        sources.append(src("nsdl_daily", "NSDL daily FPI trends", url, "daily", "ok", asof, lag="Custodian-confirmed; typically T+1 vs exchange provisional."))
        return {"status": "ok", "asOf": asof, "equityNetCr": equity_net, "rows": rows[:40], "url": url}
    except Exception as e:
        sources.append(src("nsdl_daily", "NSDL daily FPI trends", url, "daily", "pending", reason=str(e)))
        return pending(str(e), url)


def _nsdl_subtotal(text, label):
    # Find the first Sub-total after the label block; values can be in parentheses for negatives.
    idx = text.find(label)
    if idx < 0:
        return None
    chunk = text[idx: idx + 800]
    m = re.search(r"Sub-total\s+[0-9,.]+\s+[0-9,.]+\s+(\(?[0-9,.]+\)?)", chunk)
    if not m:
        return None
    return _paren_num(m.group(1))


def _parse_nsdl_month(sources):
    s = session()
    url = "https://www.fpi.nsdl.co.in/web/Reports/Monthly.aspx"
    try:
        r = get(s, url, timeout=45)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")
        daily = []
        tables = soup.find_all("table")
        current_date = None
        current_asset = None
        if tables:
            for tr in tables[0].find_all("tr"):
                cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
                if not cells:
                    continue
                d = parse_nse_date(cells[0]) if cells else None
                if d:
                    current_date = d
                    rest = cells[1:]
                else:
                    rest = cells
                if not rest:
                    continue
                asset = rest[0]
                if asset in ("Equity", "Debt-General Limit", "Debt-VRR", "Debt-FAR", "Hybrid", "Total"):
                    current_asset = asset
                route = rest[1] if len(rest) > 1 else ""
                if current_date and current_asset and route == "Sub-total" and len(rest) >= 5:
                    daily.append({
                        "d": current_date,
                        "asset": current_asset,
                        "buy": _num(rest[2]),
                        "sell": _num(rest[3]),
                        "net": _paren_num(rest[4]),
                    })
        asof = max((x["d"] for x in daily), default=None)
        sources.append(src("nsdl_month", "NSDL current-month daily FPI", url, "daily within current month", "ok" if daily else "pending", asof, None if daily else "no daily rows parsed"))
        return {"status": "ok" if daily else "pending", "asOf": asof, "daily": daily, "url": url, "reason": None if daily else "no daily rows parsed"}
    except Exception as e:
        sources.append(src("nsdl_month", "NSDL current-month daily FPI", url, "daily", "pending", reason=str(e)))
        return pending(str(e), url)


def _parse_nsdl_year(sources):
    s = session()
    url = "https://www.fpi.nsdl.co.in/web/Reports/Yearwise.aspx?RptType=6"
    try:
        r = get(s, url, timeout=40)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")
        text = soup.get_text("\n", strip=True)
        sources.append(src("nsdl_year", "NSDL calendar-year FPI", url, "monthly within year / yearly", "ok", None))
        return {"status": "ok", "url": url, "textSample": text[text.find("FPI"): text.find("FPI") + 500] if "FPI" in text else text[:400]}
    except Exception as e:
        # fallback financial year page
        url2 = "https://www.fpi.nsdl.co.in/web/Reports/Yearwise.aspx?RptType=5"
        try:
            r = get(s, url2, timeout=40)
            r.raise_for_status()
            soup = BeautifulSoup(r.text, "lxml")
            rows = []
            table = soup.find("table")
            if table:
                for tr in table.find_all("tr"):
                    cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
                    if cells and re.match(r"\d{4}-\d{2}", cells[0]):
                        rows.append({"fy": cells[0], "equity": _paren_num(cells[1]) if len(cells) > 1 else None, "raw": cells[:8]})
            sources.append(src("nsdl_year", "NSDL financial-year FPI", url2, "yearly", "ok" if rows else "pending", rows[-1]["fy"] if rows else None))
            return {"status": "ok" if rows else "pending", "url": url2, "fy": rows}
        except Exception as e2:
            sources.append(src("nsdl_year", "NSDL yearly FPI", url, "yearly", "pending", reason=f"{e}; {e2}"))
            return pending(str(e2), url)


def _parse_nsdl_fortnight(sources):
    s = session()
    url = "https://www.fpi.nsdl.co.in/web/Reports/FPI_Fortnightly_Selection.aspx"
    try:
        r = get(s, url, timeout=40)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")
        dates = []
        for a in soup.find_all("a"):
            t = a.get_text(" ", strip=True)
            href = a.get("href") or ""
            if re.search(r"20\d{2}", t) and href:
                dates.append({"label": t, "href": href})
        latest = dates[0] if dates else None
        detail = None
        if latest:
            href = latest["href"]
            if href.startswith("/"):
                href = "https://www.fpi.nsdl.co.in" + href
            elif not href.startswith("http"):
                href = "https://www.fpi.nsdl.co.in/web/Reports/" + href
            try:
                rr = get(s, href, timeout=40)
                if rr.ok:
                    detail = _parse_fortnight_html(rr.text, latest["label"])
            except Exception:
                detail = None
        status = "ok" if latest else "pending"
        sources.append(src("nsdl_fortnight", "NSDL fortnightly sector-wise FPI", url, "fortnightly", status, latest["label"] if latest else None, None if latest else "no fortnight links parsed", lag="Published twice a month; latest fortnight can lag the cash market by up to ~15 days."))
        return {"status": status, "dates": dates[:24], "latest": latest, "detail": detail, "url": url}
    except Exception as e:
        sources.append(src("nsdl_fortnight", "NSDL fortnightly sector-wise FPI", url, "fortnightly", "pending", reason=str(e)))
        return pending(str(e), url)


def _parse_fortnight_html(html, label):
    soup = BeautifulSoup(html, "lxml")
    rows = []
    for tr in soup.find_all("tr"):
        cells = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
        if len(cells) >= 3:
            rows.append(cells)
    return {"label": label, "rows": rows[:80]}


def fetch_amfi(sources):
    s = session()
    months = []
    today = dt.date.today()
    # Walk backward month by month; keep published files only. Do not fill missing months.
    y, m = today.year, today.month
    tried = 0
    names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    while tried < 40:
        m -= 1
        if m == 0:
            m = 12
            y -= 1
        tried += 1
        mon = names[m - 1]
        url = f"https://portal.amfiindia.com/spages/am{mon}{y}repo.xls"
        try:
            r = get(s, url, timeout=30, retries=2)
            if r.status_code != 200 or len(r.content) < 1000 or b"<html" in r.content[:200].lower():
                continue
            parsed = _parse_amfi_xls(r.content, f"{y}-{m:02d}", url)
            if parsed:
                months.append(parsed)
        except Exception:
            continue
        if len(months) >= 36:
            break
    months.sort(key=lambda x: x["month"])
    latest = months[-1]["month"] if months else None
    status = "ok" if months else "pending"
    sources.append(src("amfi_monthly", "AMFI monthly category report (mobilised, redeemed, net, AUM)", "https://portal.amfiindia.com/spages/", "monthly", status, latest, None if months else "no monthly XLS downloaded", lag="Typically published in the first half of the following month."))
    # NAV file for gold/silver ETF names and date
    nav = pending("not fetched")
    try:
        r = get(s, "https://www.amfiindia.com/spages/NAVAll.txt", timeout=40)
        r.raise_for_status()
        gold, silver = [], []
        asof = None
        for line in r.text.splitlines():
            parts = line.split(";")
            if len(parts) < 8:
                continue
            name, navs, date = parts[3], parts[6], parts[7]
            if date and date != "Date":
                asof = asof or date
            low = name.lower()
            if "gold" in low and "etf" in low:
                gold.append({"name": name, "nav": _num(navs), "date": date, "plan": parts[4]})
            if "silver" in low and "etf" in low:
                silver.append({"name": name, "nav": _num(navs), "date": date, "plan": parts[4]})
        nav = {"status": "ok", "asOf": asof, "goldEtfs": gold[:40], "silverEtfs": silver[:40]}
        sources.append(src("amfi_nav", "AMFI NAVAll.txt", "https://www.amfiindia.com/spages/NAVAll.txt", "daily", "ok", asof))
    except Exception as e:
        nav = pending(str(e), "AMFI NAV")
        sources.append(src("amfi_nav", "AMFI NAVAll.txt", "https://www.amfiindia.com/spages/NAVAll.txt", "daily", "pending", reason=str(e)))
    sip = pending("AMFI monthly SIP contribution file was not found at a stable public URL from this VM.", "AMFI")
    sources.append(src("amfi_sip", "AMFI monthly SIP book", "https://www.amfiindia.com/research-information/amfi-data", "monthly", "pending", reason=sip["reason"]))
    return {"status": status, "months": months, "latest": latest, "nav": nav, "sip": sip}


def _parse_amfi_xls(content, month, url):
    df = pd.read_excel(io.BytesIO(content), sheet_name=0, header=None, engine="xlrd")
    cats = []
    section = None
    for _, row in df.iterrows():
        name = str(row[1]).strip() if pd.notna(row[1]) else ""
        if name in ("Debt Schemes", "Equity Schemes", "Hybrid Schemes", "Index Funds", "Exchange Traded Funds (ETFs)"):
            section = name
            continue
        if not name or name.startswith("Sub Total") or name.startswith("Sub total") or name.startswith("Total"):
            if name.startswith("Grand Total"):
                cats.append(_amfi_row("Grand Total", section, row))
            continue
        mobilized = _num(row[4]) if len(row) > 4 else None
        if mobilized is None and _num(row[7] if len(row) > 7 else None) is None:
            continue
        cats.append(_amfi_row(name, section, row))
    if not cats:
        return None
    return {"month": month, "url": url, "categories": cats}


def _amfi_row(name, section, row):
    return {
        "name": name,
        "section": section,
        "schemes": _num(row[2]) if len(row) > 2 else None,
        "folios": _num(row[3]) if len(row) > 3 else None,
        "mobilized": _num(row[4]) if len(row) > 4 else None,
        "redeemed": _num(row[5]) if len(row) > 5 else None,
        "net": _num(row[6]) if len(row) > 6 else None,
        "aum": _num(row[7]) if len(row) > 7 else None,
        "unit": "INR crore",
    }


def fetch_fbil(sources):
    s = session()
    curve = pending("FBIL G-Sec fetch failed")
    try:
        r = get(s, "https://www.fbil.org.in/wasdm/gsec/fetch?authenticated=false", timeout=30)
        r.raise_for_status()
        dates = r.json()
        latest = dates[0]["processRunDate"] if dates else None
        if not latest:
            raise RuntimeError("no FBIL G-Sec dates")
        x = get(s, f"https://www.fbil.org.in/wasdm/gsec/downloadPublished?date={latest}", timeout=40)
        x.raise_for_status()
        wb = load_workbook(io.BytesIO(x.content), data_only=True)
        ws = wb["Par Yield"]
        tenors = []
        for row in ws.iter_rows(values_only=True):
            if isinstance(row[0], (int, float)) and row[1] is not None:
                tenors.append({"tenorYears": float(row[0]), "ytmSemi": float(row[1]), "ytmAnnual": float(row[2]) if row[2] is not None else None})
        curve = {"status": "ok", "asOf": latest, "tenors": tenors, "source": "FBIL G-Sec par yield"}
        sources.append(src("fbil_gsec", "FBIL G-Sec par yield", "https://www.fbil.org.in/", "daily", "ok", latest, lag="FBIL file list on this VM showed a lag of several sessions versus the cash market."))
    except Exception as e:
        curve = pending(str(e), "FBIL")
        sources.append(src("fbil_gsec", "FBIL G-Sec par yield", "https://www.fbil.org.in/", "daily", "pending", reason=str(e)))
    tbill = pending("FBIL T-bill fetch failed")
    try:
        r = get(s, "https://www.fbil.org.in/wasdm/tbill/fetch?authenticated=false", timeout=30)
        r.raise_for_status()
        rows = r.json()
        latest = max((x.get("processRunDate") or "")[:10] for x in rows) if rows else None
        latest_rows = [x for x in rows if (x.get("processRunDate") or "").startswith(latest or "____")]
        tbill = {"status": "ok", "asOf": latest, "rows": latest_rows}
        sources.append(src("fbil_tbill", "FBIL T-bill rates", "https://www.fbil.org.in/wasdm/tbill/fetch?authenticated=false", "daily", "ok", latest))
    except Exception as e:
        tbill = pending(str(e), "FBIL")
        sources.append(src("fbil_tbill", "FBIL T-bill rates", "https://www.fbil.org.in/", "daily", "pending", reason=str(e)))
    aaa = pending("AAA corporate bond yield / FBIL corporate curve was not available as a public download from this VM.", "FBIL/CCIL")
    sources.append(src("aaa_spread", "AAA corporate spread vs G-Sec", "https://www.fbil.org.in/", "daily", "pending", reason=aaa["reason"]))
    return {"gsec": curve, "tbill": tbill, "aaa": aaa}


def fetch_rbi(sources):
    s = session()
    repo = pending("RBI homepage rates not parsed")
    try:
        r = get(s, "https://www.rbi.org.in/home.aspx", timeout=30)
        r.raise_for_status()
        text = BeautifulSoup(r.text, "lxml").get_text("\n", strip=True)
        def grab(label):
            m = re.search(re.escape(label) + r"\s*:?\s*([0-9.]+)\s*%", text)
            return float(m.group(1)) if m else None
        repo_v = grab("Policy Repo Rate")
        if repo_v is None:
            raise RuntimeError("Policy Repo Rate not found on RBI homepage")
        repo = {
            "status": "ok",
            "repo": repo_v,
            "sdf": grab("Standing Deposit Facility Rate"),
            "msf": grab("Marginal Standing Facility Rate"),
            "bankRate": grab("Bank Rate"),
            "crr": grab("CRR"),
            "slr": grab("SLR"),
            "asOf": dt.date.today().isoformat(),
            "source": "RBI homepage Current Rates",
        }
        sources.append(src("rbi_repo", "RBI policy rates", "https://www.rbi.org.in/home.aspx", "as announced", "ok", repo["asOf"]))
    except Exception as e:
        repo = pending(str(e), "RBI")
        sources.append(src("rbi_repo", "RBI policy rates", "https://www.rbi.org.in/home.aspx", "as announced", "pending", reason=str(e)))

    wss = pending("RBI WSS extract not parsed")
    try:
        r = get(s, "https://www.rbi.org.in/Scripts/WSSViewDetail.aspx?TYPE=Section&PARAM1=3", timeout=50)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")
        link = None
        date_label = None
        for a in soup.find_all("a"):
            href = a.get("href") or ""
            if "WSSView.aspx?Id=" in href or "WSSView.aspx?id=" in href:
                link = href
                break
        # fallback known latest from the live site during this build; still fetched, not hardcoded values
        if link and not link.startswith("http"):
            link = "https://www.rbi.org.in/Scripts/" + link.split("/")[-1] if "Scripts" not in link else "https://www.rbi.org.in" + link
        if not link:
            # try extract page calendar is JS; use SDDS view which embeds the latest table
            link = "https://www.rbi.org.in/Scripts/WSSView.aspx?Id=28926"
        rr = get(s, link, timeout=40)
        rr.raise_for_status()
        text = BeautifulSoup(rr.text, "lxml").get_text("\n", strip=True)
        wss = _parse_wss_text(text, link)
        sources.append(src("rbi_wss", "RBI Weekly Statistical Supplement: SCB deposits", link, "fortnightly", wss.get("status", "pending"), wss.get("asOf"), wss.get("reason"), lag="Published weekly; figures as on the 15th or month-end."))
    except Exception as e:
        wss = pending(str(e), "RBI WSS")
        sources.append(src("rbi_wss", "RBI WSS deposits", "https://www.rbi.org.in/Scripts/WSSView.aspx", "fortnightly", "pending", reason=str(e)))

    money = pending("RBI WSS money-supply section not parsed")
    try:
        r = get(s, "https://www.rbi.org.in/Scripts/WSSViewDetail.aspx?TYPE=Section&PARAM1=1", timeout=60)
        r.raise_for_status()
        text = BeautifulSoup(r.text, "lxml").get_text("\n", strip=True)
        money = _parse_money(text)
        sources.append(src("rbi_money", "RBI WSS money supply (M3, currency with public)", "https://www.rbi.org.in/Scripts/WSSViewDetail.aspx?TYPE=Section&PARAM1=1", "fortnightly", money.get("status", "pending"), money.get("asOf"), money.get("reason")))
    except Exception as e:
        money = pending(str(e), "RBI WSS")
        sources.append(src("rbi_money", "RBI money supply", "https://www.rbi.org.in/", "fortnightly", "pending", reason=str(e)))

    laf = pending("RBI daily LAF result page was not parsed from this VM.", "RBI")
    sources.append(src("rbi_laf", "RBI net LAF liquidity", "https://www.rbi.org.in/", "daily", "pending", reason=laf["reason"]))
    return {"repo": repo, "wss": wss, "money": money, "laf": laf}


def _parse_wss_text(text, url):
    mdate = re.search(r"Outstanding as on ([A-Za-z]+\.?\s+\d{1,2},\s+\d{4})", text)
    def grab(label):
        m = re.search(re.escape(label) + r"\s+([0-9,]+)", text)
        return _num(m.group(1)) if m else None
    deposits = grab("Aggregate Deposits")
    demand = grab("Demand")
    time = grab("Time")
    gsec_inv = grab("Government Securities")
    if deposits is None:
        return pending("Aggregate Deposits not found in WSS HTML", url)
    return {
        "status": "ok",
        "asOf": mdate.group(1) if mdate else None,
        "aggregateDepositsCr": deposits,
        "demandDepositsCr": demand,
        "timeDepositsCr": time,
        "gsecInvestmentsCr": gsec_inv,
        "url": url,
        "unit": "INR crore",
        "note": "Demand deposits are RBI's published demand liabilities (current + savings). Time deposits are term deposits.",
    }


def _parse_money(text):
    # Look for M3 and Currency with the Public figures if present.
    m3 = None
    cur = None
    m = re.search(r"M3\s+([0-9,]+)", text)
    if m:
        m3 = _num(m.group(1))
    m = re.search(r"Currency with the Public\s+([0-9,]+)", text)
    if m:
        cur = _num(m.group(1))
    if m3 is None and cur is None:
        return pending("M3 / Currency with the Public figures were not found in the WSS HTML extract.", "RBI WSS")
    return {"status": "ok", "m3": m3, "currencyWithPublic": cur, "unit": "INR crore"}


def fetch_participant_oi(sources):
    s = nse_session()
    rows = []
    today = dt.date.today()
    for i in range(0, 80):
        d = today - dt.timedelta(days=i)
        if d.weekday() >= 5:
            continue
        stamp = d.strftime("%d%m%Y")
        url = f"https://nsearchives.nseindia.com/content/nsccl/fao_participant_oi_{stamp}.csv"
        try:
            r = get(s, url, timeout=15, retries=1)
            if r.status_code != 200 or "Participant wise Open Interest" not in r.text[:200]:
                continue
            parsed = _parse_oi(r.text, d.isoformat())
            if parsed:
                rows.append(parsed)
        except Exception:
            continue
        if len(rows) >= 40:
            break
    rows.sort(key=lambda x: x["d"])
    status = "ok" if rows else "pending"
    sources.append(src("nse_participant_oi", "NSE participant-wise F&O open interest", "https://nsearchives.nseindia.com/content/nsccl/", "daily", status, rows[-1]["d"] if rows else None, None if rows else "archive CSV not reachable", lag="Usually posted after the session; latest day can 404 until the file is published."))
    return {"status": status, "rows": rows}


def _parse_oi(text, iso):
    lines = [ln for ln in text.splitlines() if ln.strip()]
    header = None
    fii = None
    for ln in lines:
        parts = [p.strip().strip('"') for p in ln.split(",")]
        if parts and parts[0] == "Client Type":
            header = parts
            continue
        if parts and parts[0] == "FII" and header:
            rec = dict(zip(header, parts))
            long_ = _num(rec.get("Future Index Long"))
            short = _num(rec.get("Future Index Short"))
            ratio = None
            if long_ is not None and short not in (None, 0):
                ratio = long_ / short
            fii = {"d": iso, "indexFutLong": long_, "indexFutShort": short, "longShortRatio": ratio, "raw": rec}
            break
    return fii


def fetch_index_history_archives(sources):
    s = nse_session()
    days = []
    today = dt.date.today()
    want = {"Nifty 50", "Nifty Bank", "Nifty Midcap 150", "Nifty Smallcap 250", "Nifty Next 50", "Nifty 500", "India VIX"}
    for i in range(0, 50):
        d = today - dt.timedelta(days=i)
        if d.weekday() >= 5:
            continue
        stamp = d.strftime("%d%m%Y")
        url = f"https://nsearchives.nseindia.com/content/indices/ind_close_all_{stamp}.csv"
        try:
            r = get(s, url, timeout=15, retries=1)
            if r.status_code != 200 or "Index Name" not in r.text[:80]:
                continue
            df = pd.read_csv(io.StringIO(r.text))
            rec = {"d": d.isoformat()}
            for _, row in df.iterrows():
                name = str(row.iloc[0]).strip()
                if name in want:
                    rec[name] = _num(row.get("Closing Index Value"))
                    if name == "Nifty 50":
                        rec["nifty50_deliv_proxy_volume"] = _num(row.get("Volume"))
            days.append(rec)
        except Exception:
            continue
        if len(days) >= 25:
            break
    days.sort(key=lambda x: x["d"])
    status = "ok" if days else "pending"
    sources.append(src("nse_index_close", "NSE daily index close files", "https://nsearchives.nseindia.com/content/indices/", "daily", status, days[-1]["d"] if days else None, None if days else "archive not reachable"))
    return {"status": status, "days": days}


def fetch_debt_size(sources, bond_snapshot):
    # Use the already committed BIS/SEBI snapshot from the global bond file; cite it. Do not invent G-Sec/SDL/T-bill split if unpublished here.
    india = (bond_snapshot or {}).get("india") or {}
    out = {
        "govtUsdB": india.get("govt_usd_b"),
        "govtInrT": india.get("govt_inr_t"),
        "corpUsdB": india.get("corp_usd_b"),
        "corpInrT": india.get("corp_inr_t"),
        "asOfGovt": (bond_snapshot or {}).get("bis", {}).get("period"),
        "corpNote": "SEBI corporate bonds outstanding, as stored in data/bond.json from the starter snapshot.",
        "gsecSplit": pending("A current official split of G-Secs vs SDLs vs T-Bills in rupees was not downloaded from RBI/CCIL on this run.", "RBI/CCIL"),
        "sdl": pending("SDL outstanding not fetched from a machine-readable RBI/CCIL file on this run.", "RBI"),
        "tbillStock": pending("T-bill outstanding stock not fetched from RBI/CCIL on this run.", "RBI"),
    }
    sources.append(src("debt_size", "India debt size (BIS government + SEBI corporate, starter snapshot)", "data/bond.json", "quarterly / monthly", "ok" if india else "pending", out["asOfGovt"], None if india else "bond.json india block missing"))
    sources.append(src("ccil", "CCIL / FBIL debt stock split", "https://www.ccilindia.com/", "daily/monthly", "pending", reason="CCIL outstanding G-Sec/SDL/T-bill stock was not available as a simple public CSV from this VM."))
    return out


def fetch_primary(sources):
    s = nse_session()
    urls = [
        "https://www.nseindia.com/api/ipo-current-issue",
        "https://www.nseindia.com/api/allIpo",
        "https://www.nseindia.com/api/corporates-pit?index=equities&ipo=true",
    ]
    last_err = None
    for url in urls:
        try:
            r = get(s, url, timeout=20, retries=1)
            if r.status_code == 200 and r.text.strip().startswith(("{", "[")):
                sources.append(src("nse_ipo", "NSE IPO current issues", url, "daily", "ok", dt.date.today().isoformat()))
                return {"status": "ok", "url": url, "raw": r.json(), "ofs": pending("OFS calendar not separately published in this NSE JSON.", "NSE"), "qip": pending("QIP allotments are exchange/SEBI filings, not a single daily total.", "SEBI/NSE"), "blocks": pending("Promoter block-deal totals require the NSE bulk/block archive; not summed here unless the file is published.", "NSE")}
            last_err = f"HTTP {r.status_code}"
        except Exception as e:
            last_err = str(e)
    sources.append(src("primary", "Primary market supply (IPO/OFS/QIP/block)", "https://www.nseindia.com/", "daily", "pending", reason=last_err or "NSE IPO endpoints blocked or empty"))
    return pending(last_err or "NSE IPO endpoints unavailable", "NSE")


def fetch_delivery(sources):
    s = nse_session()
    today = dt.date.today()
    for i in range(0, 12):
        d = today - dt.timedelta(days=i)
        if d.weekday() >= 5:
            continue
        stamp = d.strftime("%d%m%Y")
        url = f"https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_{stamp}.csv"
        try:
            r = get(s, url, timeout=20, retries=1)
            if r.status_code != 200 or "DELIV_PER" not in r.text[:200]:
                continue
            df = pd.read_csv(io.StringIO(r.text))
            df.columns = [c.strip() for c in df.columns]
            eq = df[df["SERIES"].astype(str).str.strip() == "EQ"]
            deliv = pd.to_numeric(eq["DELIV_PER"], errors="coerce")
            sources.append(src("nse_delivery", "NSE security-wise delivery %", url, "daily", "ok", d.isoformat()))
            return {
                "status": "ok",
                "asOf": d.isoformat(),
                "medianDelivPct": float(deliv.median()) if deliv.notna().any() else None,
                "n": int(deliv.notna().sum()),
                "note": "Median delivery percentage across NSE EQ series. Not a sector flow.",
            }
        except Exception:
            continue
    sources.append(src("nse_delivery", "NSE delivery %", "https://nsearchives.nseindia.com/products/content/", "daily", "pending", reason="bhavcopy with DELIV_PER not reached"))
    return pending("NSE bhavcopy delivery file not reached", "NSE")


def _num(x):
    if x is None or x == "" or x == "-":
        return None
    if isinstance(x, (int, float)) and not isinstance(x, bool):
        v = float(x)
        return None if v != v else v
    s = str(x).strip().replace(",", "").replace("₹", "")
    try:
        return float(s)
    except ValueError:
        return None


def _paren_num(x):
    if x is None:
        return None
    s = str(x).strip().replace(",", "")
    neg = s.startswith("(") and s.endswith(")")
    s = s.strip("()")
    v = _num(s)
    if v is None:
        return None
    return -v if neg else v


def main():
    now, ist = ist_now()
    sources = []
    yahoo = fetch_yahoo(sources)
    nse_idx = fetch_nse_indices(sources)
    mcap = fetch_nse_mcap(sources)
    facts = fetch_factsheets(sources)
    flows = fetch_fii_dii(sources)
    amfi = fetch_amfi(sources)
    fbil = fetch_fbil(sources)
    rbi = fetch_rbi(sources)
    oi = fetch_participant_oi(sources)
    idx_hist = fetch_index_history_archives(sources)
    bond_path = os.path.join(ROOT, "data", "bond.json")
    bond = json.load(open(bond_path)) if os.path.exists(bond_path) else {}
    debt = fetch_debt_size(sources, bond)
    primary = fetch_primary(sources)
    delivery = fetch_delivery(sources)

    # India 10Y from FBIL 10y par yield if present
    india10 = None
    gsec = fbil.get("gsec") or {}
    if gsec.get("status") == "ok":
        for t in gsec.get("tenors") or []:
            if abs(t["tenorYears"] - 10) < 1e-9:
                india10 = t["ytmSemi"]
                break

    us10 = None
    us_series = (yahoo.get("us10y") or {}).get("series") or []
    if us_series:
        us10 = us_series[-1]["c"]
    usdinr = None
    fx = (yahoo.get("usdinr") or {}).get("series") or []
    if fx:
        usdinr = fx[-1]["c"]
    brent = None
    bz = (yahoo.get("brent") or {}).get("series") or []
    if bz:
        brent = bz[-1]["c"]

    spread = None
    if us10 is not None and india10 is not None:
        spread = us10 - india10

    retail = pending("NSE publishes FII/FPI and DII cash-market totals only. A separate Retail/HNI cash-flow series is not published by NSE, NSDL or SEBI on a daily basis. Residual (market net − FII − DII) is not shown as retail flow.", "NSE/NSDL")
    sources.append(src("retail", "Retail / HNI cash flows", "https://www.nseindia.com/", "daily", "pending", reason=retail["reason"]))

    size_slices = {
        "status": "pending",
        "reason": "Nifty 50 / Next 50 / Midcap 150 / Smallcap 250 free-float market-cap totals are not published as machine-readable rupee figures on the factsheets, NSE allIndices, or Yahoo quote endpoints from this VM (Yahoo quote marketCap returned 401). Slices are not estimated from index levels.",
        "nseTotal": mcap,
    }
    sources.append(src("size_slices", "Non-overlapping India market-cap slices", "https://www.niftyindices.com/", "monthly", "pending", reason=size_slices["reason"]))

    out = {
        "builtAtUtc": now.isoformat(timespec="seconds"),
        "builtAtIST": ist,
        "disclaimer": "Analysis only, not SEBI-registered investment advice.",
        "sources": sources,
        "yahoo": yahoo,
        "nseIndices": nse_idx,
        "marketCap": mcap,
        "sizeSlices": size_slices,
        "factsheets": facts,
        "fiiDii": flows,
        "retail": retail,
        "amfi": amfi,
        "fbil": fbil,
        "rbi": rbi,
        "participantOi": oi,
        "indexHistory": idx_hist,
        "debtSize": debt,
        "primary": primary,
        "delivery": delivery,
        "spillover": {
            "usdinr": {"value": usdinr, "asOf": (yahoo.get("usdinr") or {}).get("asOf"), "source": "Yahoo Finance USDINR=X"},
            "us10y": {"value": us10, "asOf": (yahoo.get("us10y") or {}).get("asOf"), "source": "Yahoo Finance ^TNX"},
            "india10y": {"value": india10, "asOf": gsec.get("asOf"), "source": "FBIL G-Sec par yield 10-year, semi-annual YTM"},
            "brent": {"value": brent, "asOf": (yahoo.get("brent") or {}).get("asOf"), "source": "Yahoo Finance BZ=F"},
            "us10MinusIndia10": {"value": spread, "note": "US 10Y minus India 10Y, percentage points. n/a if either leg is missing."},
        },
        "fx": {"usdinr": usdinr, "asOf": (yahoo.get("usdinr") or {}).get("asOf")},
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w"), indent=1, allow_nan=False)
    ok_n = sum(1 for s in sources if s["status"] == "ok")
    print(f"wrote {OUT} sources ok {ok_n}/{len(sources)} at {ist}")
    for s in sources:
        print(f"  {s['status']:8} {s['id']:22} {s.get('latest') or ''} {s.get('reason') or ''}")


if __name__ == "__main__":
    main()
