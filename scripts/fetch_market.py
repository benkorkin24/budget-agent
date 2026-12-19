#!/usr/bin/env python3
"""Fetch market snapshot (indices, ETFs, FX, commodities, crypto) from Yahoo chart API into data/market.json.
Runs in a GitHub Action (Yahoo has no CORS, so the page can't call it directly)."""
import json, os, time, urllib.request, concurrent.futures as cf

SYMBOLS = [
    ("^GSPC", "S&P 500"), ("QQQ", "QQQ"), ("^IXIC", "נאסד״ק"), ("^DJI", "דאו ג׳ונס"),
    ("^TA125.TA", "ת״א 125"), ("^TA35.TA", "ת״א 35"), ("USDILS=X", "דולר/שקל"), ("EURILS=X", "יורו/שקל"),
    ("GC=F", "זהב"), ("CL=F", "נפט"), ("^TNX", "אג״ח 10 שנים"), ("^VIX", "VIX פחד"),
    ("BTC-USD", "ביטקוין"), ("ETH-USD", "אית׳ריום"), ("SOL-USD", "סולנה"),
]

def get(sym):
    url = "https://query1.finance.yahoo.com/v8/finance/chart/%s?range=1mo&interval=1d" % urllib.parse.quote(sym)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.load(r)["chart"]["result"][0]
            m = d["meta"]
            closes = [c for c in (d.get("indicators", {}).get("quote", [{}])[0].get("close") or []) if c is not None]
            price = m.get("regularMarketPrice")
            prev = m.get("chartPreviousClose") if len(closes) < 2 else closes[-2]
            chg = m.get("regularMarketChangePercent")
            if chg is None and price and prev:
                chg = (price / prev - 1) * 100
            return {"sym": sym, "price": price, "chg": round(chg, 2) if chg is not None else None,
                    "cur": m.get("currency"), "spark": [round(c, 4) for c in closes[-22:]]}
        except Exception as e:  # noqa
            time.sleep(2 + attempt * 3)
    return None

import urllib.parse  # noqa: E402

def main():
    out = []
    with cf.ThreadPoolExecutor(5) as ex:
        res = list(ex.map(lambda s: get(s[0]), SYMBOLS))
    for (sym, name), r in zip(SYMBOLS, res):
        if r:
            r["name"] = name
            out.append(r)
    if not out:
        raise SystemExit("no data")
    path = os.path.join(os.path.dirname(__file__), "..", "data", "market.json")
    data = {"asOf": int(time.time()), "items": out}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print("wrote", len(out), "symbols")

if __name__ == "__main__":
    main()
