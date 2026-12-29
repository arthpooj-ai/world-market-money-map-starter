"""Build data/trend.json: bucket flow tables (Trend & Conclusion tab) + Groq-generated trend summaries.
Uses GROQ_API_KEY from the environment; the key is never printed or written."""
import json, os, re, sys, urllib.request, datetime
sys.path.insert(0, os.path.dirname(__file__))
from trend_tables import build_tables, fmt_usd, TREND_ORDER, TF

ROOT = os.path.join(os.path.dirname(__file__), '..')
MODEL = os.environ.get('GROQ_MODEL', 'openai/gpt-oss-120b')  # override with the GROQ_MODEL env var
URL = 'https://api.groq.com/openai/v1/chat/completions'
GROUP_NAMES = {'equity': 'Equity buckets', 'sectors': 'US sector buckets', 'bond': 'Bond buckets'}

def cell(w):
    if w['flow'] is None: return 'n/a'
    return fmt_usd(w['flow']) + ('*' if w['status'] == 'partial' else '')

def table_text(rows):
    lines = ['bucket | ' + ' | '.join(TREND_ORDER)]
    for r in rows:
        lines.append(r['label'] + ' | ' + ' | '.join(cell(r['wins'][p]) for p in TREND_ORDER))
    return '\n'.join(lines)

def horizon_tops(rows):
    out = {}
    for p in TREND_ORDER:
        vals = [r for r in rows if r['wins'][p]['flow'] is not None]
        ins = sorted([r for r in vals if r['wins'][p]['flow'] > 0], key=lambda r: -r['wins'][p]['flow'])[:3]
        outs = sorted([r for r in vals if r['wins'][p]['flow'] < 0], key=lambda r: r['wins'][p]['flow'])[:3]
        out[p] = {'in': [{'id': r['id'], 'label': r['label'], 'flow': r['wins'][p]['flow'], 'status': r['wins'][p]['status']} for r in ins],
                  'out': [{'id': r['id'], 'label': r['label'], 'flow': r['wins'][p]['flow'], 'status': r['wins'][p]['status']} for r in outs]}
    return out

def prompt(T):
    parts = [f"Net ETF money flows (USD), each window ending {T['end']}. Columns run long term to short term: 3Y, 1Y, 6M, 3M, 1M, 1W. '+' = net inflow, '-' = net outflow, '*' = partial window (see notes), 'n/a' = not available.",
             "\nCROSS-MARKET TOTALS (stocks = sum of the equity buckets; bonds = bond buckets excluding cash; cash = T-bill ETFs):", table_text(T['cross']),
             "\nEQUITY BUCKETS:", table_text(T['groups']['equity']),
             "\nUS SECTOR BUCKETS (SPDR sector ETFs):", table_text(T['groups']['sectors']),
             "\nBOND BUCKETS:", table_text(T['groups']['bond'])]
    return '\n'.join(parts)

SYSTEM = """You are a careful market analyst. You receive computed net money-flow tables for US-listed ETFs.
Write plain-English summaries of where money has been flowing, walking from the long term (3Y) to the short term (1W) and ending at 'right now' (the latest 1W and 1M).
STRICT GROUNDING RULES:
- Every dollar figure you write must be copied exactly from the tables (same sign and same rounding, e.g. +$24.47B or -$446M). Never compute, add, round differently or invent figures. You may omit the '*' partial marker.
- Use bucket names as written in the tables (short forms like 'US large cap' are fine).
- Before writing 'only', 'largest', 'biggest' or 'top', check the row values at that horizon; several buckets can have inflows or outflows at once.
- Do not give investment advice, price targets or predictions. Describe flows only. Note when recent windows are partial if relevant.
Return ONLY a JSON object with this shape:
{"overall": {"trend_summary": "...", "conclusion": "..."},
 "equity": {"trend_summary": "...", "conclusion": "..."},
 "sectors": {"trend_summary": "...", "conclusion": "..."},
 "bond": {"trend_summary": "...", "conclusion": "..."}}
overall: stocks vs bonds vs cash, from 3Y down to 1W (trend_summary 3-5 sentences; conclusion 1-2 sentences saying where money is flowing right now across markets).
equity / sectors / bond: trend_summary 3-5 sentences walking 3Y -> 1Y -> 6M -> 3M -> 1M -> 1W naming the top inflows and outflows; conclusion 1-2 short direct sentences: where money is flowing right now in that group."""

DASHES = str.maketrans({c: '-' for c in '\u2010\u2011\u2012\u2013\u2014\u2015\u2212'})
FIG = re.compile(r'[+\-−]?\$\s?\d[\d,]*(?:\.\d+)?\s?[KMBT]\b')

def norm_fig(s):
    s = s.replace('−', '-').replace(' ', '').replace(',', '')
    return s if s[0] in '+-' else '+' + s

def allowed_figs(T):
    ok = set()
    for rows in [T['cross']] + list(T['groups'].values()):
        for r in rows:
            for p in TREND_ORDER:
                f = r['wins'][p]['flow']
                if f is None: continue
                ok.add(norm_fig(fmt_usd(f)))
                ok.add(norm_fig(fmt_usd(f)).lstrip('+'))
    return ok

def check(out, T):
    ok = allowed_figs(T); bad = []
    def walk(x):
        if isinstance(x, str):
            for m in FIG.findall(x.translate(DASHES)):
                n = norm_fig(m)
                if n not in ok and n.lstrip('+') not in ok: bad.append(m)
        elif isinstance(x, dict):
            for v in x.values(): walk(v)
        elif isinstance(x, list):
            for v in x: walk(v)
    walk(out)
    return bad

SECTIONS = {'type': 'object', 'properties': {'trend_summary': {'type': 'string'}, 'conclusion': {'type': 'string'}}, 'required': ['trend_summary', 'conclusion'], 'additionalProperties': False}
SCHEMA = {'type': 'json_schema', 'json_schema': {'name': 'trend_conclusion', 'strict': True, 'schema': {'type': 'object', 'properties': {k: SECTIONS for k in ['overall', 'equity', 'sectors', 'bond']}, 'required': ['overall', 'equity', 'sectors', 'bond'], 'additionalProperties': False}}}

def groq(messages, model):
    key = os.environ.get('GROQ_API_KEY')
    if not key: raise RuntimeError('GROQ_API_KEY not set')
    body = json.dumps({'model': model, 'messages': messages, 'temperature': 0.2, 'max_completion_tokens': 12000, 'reasoning_effort': 'medium', 'response_format': SCHEMA}).encode()
    req = urllib.request.Request(URL, data=body, headers={'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'User-Agent': 'world-market-money-map/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)

def main():
    T = build_tables()
    data_text = prompt(T)
    prompt_dump = os.environ.get('TREND_PROMPT_DUMP')  # optional: save the LLM prompt for inspection
    if prompt_dump:
        os.makedirs(os.path.dirname(os.path.abspath(prompt_dump)), exist_ok=True)
        open(prompt_dump, 'w').write(data_text)
    msgs = [{'role': 'system', 'content': SYSTEM}, {'role': 'user', 'content': data_text}]
    model = MODEL; calls = 0; out = None; bad = []; used_model = None
    if not os.environ.get('GROQ_API_KEY'):
        now = datetime.datetime.now(datetime.timezone.utc)
        ist = now + datetime.timedelta(hours=5, minutes=30)
        partial_funds = sorted(t for t, f in TF['funds'].items() if f.get('daily') and f['daily'][-1][0] < T['end'])
        trend = {
            'builtAtUtc': now.isoformat(timespec='seconds'),
            'latestFlowDate': T['end'], 'starts': T['starts'], 'order': TREND_ORDER,
            'cross': [{'id': r['id'], 'label': r['label'], 'cells': {p: {'flow': r['wins'][p]['flow'], 'status': r['wins'][p]['status']} for p in TREND_ORDER}} for r in T['cross']],
            'groups': {g: {'name': GROUP_NAMES[g],
                           'rows': [{'id': r['id'], 'label': r['label'], 'cells': {p: {'flow': r['wins'][p]['flow'], 'status': r['wins'][p]['status']} for p in TREND_ORDER}} for r in rows],
                           'tops': horizon_tops(rows)} for g, rows in T['groups'].items()},
            'crossTops': horizon_tops(T['cross']),
            'llm': {'status': 'pending', 'reason': 'summary not generated — add GROQ_API_KEY', 'provider': 'Groq', 'model': None, 'generatedAtIST': None, 'output': None},
            'fundsBehindEnd': partial_funds,
            'sources': TF.get('sources'),
        }
        json.dump(trend, open(os.path.join(ROOT, 'data', 'trend.json'), 'w'), indent=1)
        print('GROQ_API_KEY not set; wrote tables and pending LLM state')
        return
    for attempt in range(4):
        try:
            resp = groq(msgs, model)
        except urllib.error.HTTPError as e:
            detail = e.read().decode()[:300]
            if e.code in (400, 404) and 'model' in detail.lower() and model != 'openai/gpt-oss-120b':
                model = 'openai/gpt-oss-120b'; continue
            raise SystemExit(f'Groq HTTP {e.code}: {detail}')
        calls += 1
        txt = resp['choices'][0]['message']['content']
        out = json.loads(txt)
        used_model = resp.get('model', model)
        missing = [k for k in ['overall', 'equity', 'sectors', 'bond'] if not (isinstance(out.get(k), dict) and out[k].get('trend_summary') and out[k].get('conclusion'))]
        bad = check(out, T)
        if missing: print('missing sections:', missing); bad = bad + ['missing:' + m for m in missing]
        if not bad: break
        print('ungrounded figures:', bad)
        msgs = msgs[:2] + [{'role': 'assistant', 'content': txt}, {'role': 'user', 'content': f'These dollar figures are not in the tables: {bad}. Rewrite the JSON using only figures copied exactly from the tables.'}]
    now = datetime.datetime.now(datetime.timezone.utc)
    ist = now + datetime.timedelta(hours=5, minutes=30)
    partial_funds = sorted(t for t, f in TF['funds'].items() if f.get('daily') and f['daily'][-1][0] < T['end'])
    trend = {
        'builtAtUtc': now.isoformat(timespec='seconds'),
        'latestFlowDate': T['end'], 'starts': T['starts'], 'order': TREND_ORDER,
        'cross': [{'id': r['id'], 'label': r['label'], 'cells': {p: {'flow': r['wins'][p]['flow'], 'status': r['wins'][p]['status']} for p in TREND_ORDER}} for r in T['cross']],
        'groups': {g: {'name': GROUP_NAMES[g],
                       'rows': [{'id': r['id'], 'label': r['label'], 'cells': {p: {'flow': r['wins'][p]['flow'], 'status': r['wins'][p]['status']} for p in TREND_ORDER}} for r in rows],
                       'tops': horizon_tops(rows)} for g, rows in T['groups'].items()},
        'crossTops': horizon_tops(T['cross']),
        'llm': {'provider': 'Groq', 'model': used_model, 'generatedAtUtc': now.isoformat(timespec='seconds'),
                'generatedAtIST': ist.strftime('%-d %b %Y, %H:%M IST'), 'calls': calls, 'groundingCheck': 'passed' if not bad else 'failed', 'ungroundedFigures': bad,
                'output': out},
        'fundsBehindEnd': partial_funds,
        'sources': TF.get('sources'),
    }
    json.dump(trend, open(os.path.join(ROOT, 'data', 'trend.json'), 'w'), indent=1)
    print('model', used_model, 'calls', calls, 'grounding', trend['llm']['groundingCheck'], 'bad', bad)
    print(json.dumps(out, indent=1))

if __name__ == '__main__':
    main()
