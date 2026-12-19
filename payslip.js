// קריאת תלוש משכורת במכשיר (PDF: pdf.js, תמונה/סריקה: Tesseract) + ניתוח והשוואה לתלוש הקודם.
(function () {
  const fmt = (n) => "₪" + Math.round(n || 0).toLocaleString("he-IL");
  const MN = ["ינואר","פברואר","מרץ","אפריל","מאי","יוני","יולי","אוגוסט","ספטמבר","אוקטובר","נובמבר","דצמבר"];
  const mName = (m) => MN[+m.slice(5, 7) - 1] + " " + m.slice(0, 4);
  const pct = (a, b) => (b ? ((a / b) * 100).toFixed(1) + "%" : "—");

  // נתוני מס 2025 (הוקפאו עד 2027). לאמת מול רשות המסים.
  const BRACKETS = [[7010, 0.10], [10060, 0.14], [16150, 0.20], [22440, 0.31], [46690, 0.35], [Infinity, 0.47]];
  const POINT = 242;

  const FIELDS = [
    { id: "month", label: "חודש התלוש", type: "month", full: true },
    { id: "gross", label: "שכר ברוטו", labels: ["סה\"כ ברוטו", "שכר ברוטו", "ברוטו למס", "סה\"כ תשלומים", "ברוטו"] },
    { id: "net", label: "נטו לתשלום", labels: ["נטו לתשלום", "שכר נטו", "סכום לתשלום", "נטו בבנק", "נטו"] },
    { id: "base", label: "שכר יסוד", labels: ["שכר יסוד", "שכר בסיס", "משכורת בסיס", "שכר חודשי"] },
    { id: "overtime", label: "שעות נוספות", labels: ["שעות נוספות", "ש. נוספות", "ש\"נ 125", "נוספות"] },
    { id: "incomeTax", label: "מס הכנסה", labels: ["מס הכנסה", "מ. הכנסה", "מס הכנ"] },
    { id: "nationalIns", label: "ביטוח לאומי", labels: ["ביטוח לאומי", "ב. לאומי", "בטוח לאומי", "ב.לאומי"] },
    { id: "health", label: "מס בריאות", labels: ["מס בריאות", "ביטוח בריאות", "דמי בריאות", "בטוח בריאות"] },
    { id: "pensionEmp", label: "פנסיה (עובד)", labels: ["פנסיה עובד", "תגמולי עובד", "גמל עובד", "קרן פנסיה", "פנסיה"] },
    { id: "pensionEr", label: "פנסיה (מעסיק)", labels: ["פנסיה מעביד", "פנסיה מעסיק", "תגמולי מעביד", "תגמולי מעסיק", "גמל מעביד"] },
    { id: "severance", label: "פיצויים (מעסיק)", labels: ["פיצויים", "פיצוי"] },
    { id: "studyEmp", label: "השתלמות (עובד)", labels: ["השתלמות עובד", "קרן השתלמות", "קה\"ש עובד", "השתלמות"] },
    { id: "studyEr", label: "השתלמות (מעסיק)", labels: ["השתלמות מעביד", "השתלמות מעסיק", "קה\"ש מעביד"] },
    { id: "creditPoints", label: "נקודות זיכוי", labels: ["נקודות זיכוי", "נק. זיכוי", "נק זיכוי", "נקודות"], points: true },
  ];

  function loadScript(src) {
    return new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) return res();
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("לא הצלחתי לטעון רכיב קריאה. בדוק חיבור לאינטרנט."));
      document.head.appendChild(s);
    });
  }

  async function pdfText(file, onProg) {
    await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = "";
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      // מקבצים פריטים לשורות לפי גובה
      const rows = {};
      for (const it of tc.items) {
        const y = Math.round(it.transform[5] / 3);
        (rows[y] = rows[y] || []).push(it);
      }
      Object.keys(rows).sort((a, b) => b - a).forEach((y) => {
        text += rows[y].sort((a, b) => b.transform[4] - a.transform[4]).map((it) => it.str).join(" ") + "\n";
      });
      onProg && onProg(0.2 + (0.3 * i) / pdf.numPages);
    }
    if (text.replace(/\s/g, "").length > 60) return { text };
    // PDF סרוק: מרנדרים את העמוד הראשון לתמונה ומעבירים ל-OCR
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: 2.2 });
    const c = document.createElement("canvas");
    c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
    return { canvas: c };
  }

  async function ocr(img, onProg) {
    await loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
    const r = await Tesseract.recognize(img, "heb+eng", {
      logger: (m) => { if (m.status === "recognizing text" && onProg) onProg(0.5 + m.progress * 0.5); },
    });
    return r.data.text;
  }

  const NUM = /-?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|-?\d+(?:\.\d{1,2})?/g;
  const toN = (s) => parseFloat(String(s).replace(/,/g, ""));

  function parse(text) {
    const lines = text.split(/\n+/).map((l) => l.replace(/[״]/g, '"').replace(/\s+/g, " ").trim()).filter(Boolean);
    const out = {}, found = {};
    const used = new Set();
    for (const f of FIELDS) {
      if (!f.labels) continue;
      for (const lab of f.labels) {
        const rev = lab.split("").reverse().join("");
        const idx = lines.findIndex((l, i) => !used.has(i + ":" + f.id) && (l.includes(lab) || l.includes(rev)));
        if (idx < 0) continue;
        // מספרים בשורה עצמה, ואם אין, בשורה הבאה
        let nums = (lines[idx].match(NUM) || []).map(toN);
        if (!nums.length && lines[idx + 1]) nums = (lines[idx + 1].match(NUM) || []).map(toN);
        let v = null;
        if (f.points) v = nums.find((x) => x >= 0.5 && x <= 15 && String(x).length <= 5);
        else {
          const dec = (lines[idx].match(NUM) || []).filter((s) => /\.\d{2}$/.test(s)).map(toN).filter((x) => x > 0);
          const pool = (dec.length ? dec : nums).filter((x) => x >= 1 && x < 1e6 && !(x >= 1900 && x <= 2100 && Number.isInteger(x)));
          if (pool.length) v = f.id === "gross" || f.id === "net" ? Math.max(...pool) : pool[pool.length - 1];
        }
        if (v != null && !isNaN(v)) { out[f.id] = v; found[f.id] = true; break; }
      }
    }
    // שפיות: נטו לא יכול להיות גדול מברוטו
    if (out.gross && out.net && out.net > out.gross) [out.gross, out.net] = [out.net, out.gross];
    const m = text.match(/(0?[1-9]|1[0-2])[\/.\-](20\d{2})/);
    if (m) { out.month = `${m[2]}-${String(m[1]).padStart(2, "0")}`; found.month = true; }
    return { values: out, found };
  }

  async function claudeExtract(file, key) {
    const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.readAsDataURL(file); });
    const isPdf = file.type === "application/pdf";
    const block = isPdf
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
      : { type: "image", source: { type: "base64", media_type: file.type || "image/jpeg", data: b64 } };
    const ids = FIELDS.map((f) => `${f.id} (${f.label})`).join(", ");
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({
        model: "claude-opus-5-5", max_tokens: 800,
        messages: [{ role: "user", content: [block, { type: "text", text: `זה תלוש משכורת ישראלי. החזר JSON בלבד עם השדות: ${ids}. סכומים חודשיים כמספרים, month בפורמט YYYY-MM. שדה שלא מופיע: null. בלי טקסט נוסף.` }] }],
      }),
    });
    if (!r.ok) throw new Error("Claude: " + r.status);
    const d = await r.json();
    const t = (d.content || []).map((b) => b.text || "").join("");
    const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    const values = {}, found = {};
    for (const f of FIELDS) if (j[f.id] != null && j[f.id] !== "") { values[f.id] = f.type === "month" ? j[f.id] : +j[f.id]; found[f.id] = true; }
    return { values, found };
  }

  async function read(file, onProg, key) {
    onProg(0.05);
    if (key) {
      try { const r = await claudeExtract(file, key); onProg(1); return r; } catch (e) { console.warn(e); }
    }
    let text = "";
    if (file.type === "application/pdf") {
      const r = await pdfText(file, onProg);
      text = r.text || (await ocr(r.canvas, onProg));
    } else {
      text = await ocr(file, onProg);
    }
    onProg(1);
    return parse(text);
  }

  // ---------- ניתוח ----------
  function bracketTax(income) {
    let tax = 0, prev = 0;
    for (const [top, rate] of BRACKETS) {
      if (income > prev) tax += (Math.min(income, top) - prev) * rate;
      prev = top;
    }
    return tax;
  }
  function marginal(income) { for (const [top, rate] of BRACKETS) if (income <= top) return rate; return 0.47; }

  function analyze(p, prev) {
    const g = p.gross || 0;
    const pts = [];
    const add = (c, i, html) => pts.push({ c, i, html });
    const ded = (p.incomeTax || 0) + (p.nationalIns || 0) + (p.health || 0) + (p.pensionEmp || 0) + (p.studyEmp || 0);
    const other = g && p.net ? Math.max(0, g - p.net - ded) : 0;

    if (g && p.net) add("var(--brass)", "₪", `מכל 100 ₪ ברוטו נכנסים לחשבון <b>${Math.round((p.net / g) * 100)} ₪</b>. סך הניכויים: ${fmt(g - p.net)}.`);

    // מס הכנסה
    if (g) {
      const mr = marginal(g);
      add("var(--sky)", "%", `המדרגה השולית שלך: <b>${Math.round(mr * 100)}%</b>. כל 1,000 ₪ תוספת ברוטו ישאירו לך בערך ${fmt(1000 * (1 - mr - (g > 7500 ? 0.12 : 0.043)))} נטו (אחרי מס, ביטוח לאומי ובריאות).`);
      if (p.incomeTax != null) {
        const pointsVal = (p.creditPoints || 2.25) * POINT;
        const pensionCredit = Math.min(p.pensionEmp || 0, g * 0.07) * 0.35 * 0.8; // קירוב גס
        const est = Math.max(0, bracketTax(g) - pointsVal - pensionCredit);
        add("var(--sky)", "מ", `מס הכנסה: <b>${fmt(p.incomeTax)}</b> (${pct(p.incomeTax, g)} מהברוטו).` +
          (Math.abs(p.incomeTax - est) > Math.max(250, est * 0.25)
            ? ` לפי חישוב גס ציפיתי לכ-${fmt(est)}. ${p.incomeTax > est ? "אם אתה מרוויח רק כאן, בדוק נקודות זיכוי וטופס 101; אם יש לך עוד מעסיק, ייתכן שחסר תיאום מס." : "ייתכן שיש לך זיכויים נוספים (תואר, שחרור, ילדים, יישוב מזכה)."}`
            : " זה בטווח הסביר לפי המדרגות ונקודות הזיכוי."));
      }
    }
    if (p.creditPoints != null) {
      if (p.creditPoints < 2.25) add("var(--over)", "!", `רשומות רק <b>${p.creditPoints}</b> נקודות זיכוי. הבסיס לתושב ישראל הוא 2.25 (אישה: 2.75). כדאי לבדוק את טופס 101 מול השכר.`);
      else add("var(--ok)", "✓", `<b>${p.creditPoints}</b> נקודות זיכוי ≈ ${fmt(p.creditPoints * POINT)} הנחה במס בחודש. מגיע לך יותר? חייל משוחרר, תואר, ילדים ויישוב מזכה מוסיפים נקודות.`);
    }
    // פנסיה
    if (g) {
      const base = p.base || g;
      if (!p.pensionEmp) add("var(--over)", "!", "לא זיהיתי הפרשה לפנסיה. אם אתה עובד יותר מחצי שנה (או שלושה חודשים עם קרן קודמת), המעסיק חייב להפריש. שווה לבדוק במסלקה הפנסיונית.");
      else {
        const r = p.pensionEmp / base;
        add(r < 0.055 ? "var(--warn)" : "var(--ok)", r < 0.055 ? "!" : "✓", `פנסיה (עובד): <b>${fmt(p.pensionEmp)}</b> = ${(r * 100).toFixed(1)}% מ${p.base ? "שכר היסוד" : "הברוטו"}. ${r < 0.055 ? "נמוך מ-6% החובה. ייתכן שההפרשה לא מחושבת מכל רכיבי השכר." : "תקין (מינימום 6%)."}`);
      }
      if (p.pensionEr) {
        const r = p.pensionEr / base, s = (p.severance || 0) / base;
        add(r < 0.065 ? "var(--warn)" : "var(--ok)", r < 0.065 ? "!" : "✓", `המעסיק מפריש לפנסיה ${(r * 100).toFixed(1)}%${p.severance ? ` ולפיצויים ${(s * 100).toFixed(1)}%` : ""}. החובה: 6.5% + 6% פיצויים. סה"כ נכנס לחיסכון הפנסיוני שלך החודש: <b>${fmt((p.pensionEmp || 0) + p.pensionEr + (p.severance || 0))}</b>.`);
      }
      // השתלמות
      if (p.studyEmp || p.studyEr) {
        add("var(--ok)", "✓", `קרן השתלמות: ${fmt((p.studyEmp || 0) + (p.studyEr || 0))} בחודש${p.studyEr ? ` (מתוכם ${fmt(p.studyEr)} מהמעסיק)` : ""}. אחרי 6 שנים זה כסף נזיל ופטור ממס רווחי הון, אפיק החיסכון הטוב ביותר לשכיר.`);
      } else add("var(--warn)", "?", "לא זיהיתי קרן השתלמות. אם אין לך, זה הדבר הראשון לבקש במו\"מ על שכר: 7.5% מהמעסיק, פטור ממס.");
      if (p.nationalIns || p.health) add("var(--note-dim)", "ב", `ביטוח לאומי ובריאות: ${fmt((p.nationalIns || 0) + (p.health || 0))} (${pct((p.nationalIns || 0) + (p.health || 0), g)}). אין עליהם נקודות זיכוי, והם מתעדכנים כל ינואר.`);
      if (other > 50) add("var(--warn)", "?", `יש עוד ${fmt(other)} ניכויים שלא שויכו (ועד עובדים, הלוואה, ביטוח, שווי רכב/ארוחות וכו'). שווה לוודא שכל שורה מוכרת לך.`);
      if (p.overtime) add("var(--brass)", "ש", `שעות נוספות: ${fmt(p.overtime)} (${pct(p.overtime, g)} מהברוטו). שים לב שהנטו בחודשים בלי שעות נוספות יהיה נמוך יותר; תכנן לפי הנטו הבסיסי.`);
    }
    if (p.month && p.month.endsWith("-01")) add("var(--note-dim)", "1", "תלוש ינואר: תקרות ביטוח לאומי, נקודות זיכוי ושכר מינימום מתעדכנים, אז שינוי קטן בנטו הוא צפוי.");

    // השוואה לקודם
    let diff = [];
    if (prev) {
      for (const f of FIELDS) {
        if (f.type === "month") continue;
        const a = prev[f.id], b = p[f.id];
        if (a == null && b == null) continue;
        const d = (b || 0) - (a || 0);
        if (Math.abs(d) >= (f.points ? 0.01 : 1)) diff.push({ label: f.label, a, b, d, points: f.points });
      }
      const dn = (p.net || 0) - (prev.net || 0);
      if (Math.abs(dn) > 20) {
        const why = [];
        const dg = (p.gross || 0) - (prev.gross || 0);
        if (Math.abs(dg) > 20) why.push(`הברוטו ${dg > 0 ? "עלה" : "ירד"} ב-${fmt(Math.abs(dg))}`);
        const dt = (p.incomeTax || 0) - (prev.incomeTax || 0);
        if (Math.abs(dt) > 20) why.push(`מס ההכנסה ${dt > 0 ? "עלה" : "ירד"} ב-${fmt(Math.abs(dt))}`);
        const dov = (p.overtime || 0) - (prev.overtime || 0);
        if (Math.abs(dov) > 20) why.push(`שעות נוספות ${dov > 0 ? "+" : "-"}${fmt(Math.abs(dov))}`);
        pts.unshift({ c: dn > 0 ? "var(--ok)" : "var(--over)", i: dn > 0 ? "▲" : "▼", html: `הנטו ${dn > 0 ? "עלה" : "ירד"} ב-<b>${fmt(Math.abs(dn))}</b> לעומת ${prev.month ? mName(prev.month) : "התלוש הקודם"}${why.length ? ": " + why.join(", ") : ""}.` });
      }
    }
    return { pts, diff, other };
  }

  window.Payslip = { FIELDS, read, parse, analyze, fmt };
})();
