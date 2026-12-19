// מאני · סוכן התקציב האישי — לוגיקה ראשית. הנתונים נשמרים רק במכשיר (localStorage).
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fmt = (n) => "₪" + Math.round(n || 0).toLocaleString("he-IL");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const KEY = "budget-agent-v1";

  const CATS = [
    { id: "home", name: "משק בית", c: "#D4AF6A", share: 0.22, kind: "need" },
    { id: "bills", name: "חשבונות", c: "#9FB6C6", share: 0.12, kind: "need" },
    { id: "transport", name: "תחבורה", c: "#8FD19E", share: 0.08, kind: "need" },
    { id: "health", name: "בריאות", c: "#F08A9A", share: 0.04, kind: "need" },
    { id: "shopping", name: "קניות", c: "#E59AC0", share: 0.1, kind: "want" },
    { id: "fun", name: "בילויים", c: "#B79CF0", share: 0.1, kind: "want" },
    { id: "food", name: "אוכל בחוץ", c: "#F0A868", share: 0.08, kind: "want" },
    { id: "invest", name: "השקעה וחיסכון", c: "#7CC4E0", share: 0.2, kind: "future" },
    { id: "other", name: "אחר", c: "#C8C3B0", share: 0.06, kind: "want" },
  ];
  const catById = Object.fromEntries(CATS.map((c) => [c.id, c]));

  // ---------- מצב ----------
  const blank = () => ({ settings: { name: "", key: "", voice: false }, payslips: [], plan: { horizon: 1, start: ym(new Date()), income: 0, limits: {}, goals: [] }, tx: [], chat: [] });
  let S;
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { S = blank(); }
  const save = () => localStorage.setItem(KEY, JSON.stringify(S));

  function ym(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function ymAdd(s, n) { const [y, m] = s.split("-").map(Number); return ym(new Date(y, m - 1 + n, 1)); }
  const HEB_M = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  const monthName = (s) => { const [y, m] = s.split("-").map(Number); return HEB_M[m - 1] + " " + y; };
  const todayStr = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  let viewMonth = ym(new Date());
  let market = [];

  function ask1(title, { type = "text", value = "", placeholder = "" } = {}) {
    return new Promise((res) => {
      const d = $("#askDlg"), i = $("#askInput");
      $("#askTitle").textContent = title;
      i.type = type; i.value = value; i.placeholder = placeholder;
      i.inputMode = type === "number" ? "decimal" : "text";
      d.returnValue = "";
      d.onclose = () => res(d.returnValue === "ok" ? i.value.trim() : null);
      d.showModal(); setTimeout(() => i.focus(), 50);
    });
  }
  function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("show"), 2200); }

  // ---------- חישובים ----------
  function monthStats(month) {
    const list = S.tx.filter((t) => t.date.slice(0, 7) === month);
    const by = {};
    for (const t of list) by[t.cat] = (by[t.cat] || 0) + t.amount;
    const spent = list.reduce((s, t) => s + t.amount, 0);
    const totalLimit = CATS.reduce((s, c) => s + (+S.plan.limits[c.id] || 0), 0);
    const now = new Date();
    const [y, m] = month.split("-").map(Number);
    const dim = new Date(y, m, 0).getDate();
    const isCur = month === ym(now);
    const day = isCur ? now.getDate() : month < ym(now) ? dim : 0;
    const daysLeft = isCur ? dim - now.getDate() + 1 : month > ym(now) ? dim : 0;
    const cats = CATS.map((c) => ({ ...c, spent: by[c.id] || 0, limit: +S.plan.limits[c.id] || 0 }));
    // קצב: הוצאה בפועל מול הצפוי לנקודה הזו בחודש (בלי השקעה, שהיא "טובה")
    const spendNoInv = spent - (by.invest || 0);
    const limNoInv = totalLimit - (+S.plan.limits.invest || 0);
    const expected = limNoInv * (day / dim);
    const pace = expected > 0 ? spendNoInv / expected : 0;
    return { list, by, spent, totalLimit, dim, day, daysLeft, cats, pace, isCur };
  }

  function goalCalc(g) {
    const now = new Date(), end = new Date(g.deadline);
    const months = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + end.getMonth() - now.getMonth());
    return { ...g, perMonth: Math.max(0, (g.target - g.saved) / months), months };
  }

  function context() {
    const st = monthStats(ym(new Date()));
    const p = S.payslips[S.payslips.length - 1];
    const inc = +S.plan.income || (p && p.net) || 0;
    const savingsPlanned = (+S.plan.limits.invest || 0) + S.plan.goals.reduce((s, g) => s + goalCalc(g).perMonth, 0);
    const C = {
      name: S.settings.name, spent: st.spent, totalLimit: st.totalLimit, daysLeft: st.daysLeft, pace: st.pace,
      cats: st.cats, goals: S.plan.goals.map((g) => ({ ...goalCalc(g), deadline: new Date(g.deadline).toLocaleDateString("he-IL") })),
      payslip: p, market, savingsRate: inc ? Math.min(1, (+S.plan.limits.invest || 0) / inc) : null,
    };
    C.summary = [
      `שם: ${S.settings.name || "לא צוין"}. תאריך: ${new Date().toLocaleDateString("he-IL")}.`,
      `הכנסה נטו חודשית מתוכננת: ${inc ? fmt(inc) : "לא הוגדרה"}. טווח תכנון: ${S.plan.horizon === 6 ? "חצי שנה" : "חודש"}.`,
      `החודש: הוצאות ${fmt(st.spent)} מתוך תקרה ${fmt(st.totalLimit)}, נותרו ${st.daysLeft} ימים. קצב מול תכנון: ${st.pace ? Math.round(st.pace * 100) + "%" : "—"}.`,
      "לפי נושא (הוצא/תקרה): " + st.cats.map((c) => `${c.name} ${fmt(c.spent)}/${fmt(c.limit)}`).join("; "),
      p ? `תלוש אחרון ${p.month}: ברוטו ${fmt(p.gross)}, נטו ${fmt(p.net)}, מס הכנסה ${fmt(p.incomeTax)}, פנסיה עובד ${fmt(p.pensionEmp)}, נקודות זיכוי ${p.creditPoints ?? "?"}.` : "אין תלוש.",
      S.plan.goals.length ? "יעדים: " + S.plan.goals.map((g) => `${g.title} ${fmt(g.saved)}/${fmt(g.target)} עד ${g.deadline}`).join("; ") : "אין יעדים.",
      `חיסכון מתוכנן בחודש: ${fmt(savingsPlanned)}.`,
      market.length ? "שוק: " + market.slice(0, 8).map((m) => `${m.name} ${m.chg > 0 ? "+" : ""}${m.chg}%`).join(", ") : "",
    ].join("\n");
    return C;
  }

  // ---------- ניווט ----------
  const SCREEN_LINES = {
    home: () => homeLine(),
    salary: () => S.payslips.length ? "הנה התקציר מהתלוש האחרון. העלה תלוש חדש ואראה לך מה השתנה." : "תעלה תלוש ואסביר לך כל שורה בו.",
    plan: () => S.plan.goals.length ? "בוא נראה איך אתה עומד ביעדים." : "נקבע יחד תקרות ויעדים, ואני אעקוב.",
    budget: () => { const st = monthStats(viewMonth); return st.totalLimit ? `${Math.round((st.spent / st.totalLimit) * 100)}% מהתקציב נוצל החודש.` : "כל קנייה שתרשום תיכנס לגרף."; },
    chat: () => "על מה נדבר?",
  };
  let current = "home";
  function go(name, silent) {
    if (!$("#s-" + name)) return;
    current = name;
    $$(".screen").forEach((s) => s.classList.toggle("active", s.id === "s-" + name));
    $$(".tabbar button").forEach((b) => b.classList.toggle("on", b.dataset.go === name));
    scrollTo({ top: 0 });
    if (location.hash !== "#" + name) history.replaceState(null, "", name === "home" ? location.pathname : "#" + name);
    render(name);
    const anchor = name === "home" ? $("#homeStage") : name === "chat" ? $("#chatStage") : null;
    Mani.goTo(anchor, name === "home" ? 180 : 74);
    if (!silent) setTimeout(() => Mani.say(SCREEN_LINES[name]()), 450);
    if (name === "chat") setTimeout(() => $("#chatLog").lastElementChild?.scrollIntoView({ block: "end" }), 50);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]");
    if (b) go(b.dataset.go);
  });

  function render(name) {
    if (name === "home") renderHome();
    if (name === "salary") renderSalary();
    if (name === "plan") renderPlan();
    if (name === "budget") renderBudget();
    if (name === "chat") renderChat();
  }

  // ---------- בית ----------
  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? "לילה טוב" : h < 12 ? "בוקר טוב" : h < 17 ? "צהריים טובים" : h < 21 ? "ערב טוב" : "לילה טוב";
  }
  function homeLine() {
    const st = monthStats(ym(new Date()));
    if (!st.totalLimit) return "בוא נתחיל: קבע תקציב חודשי ב\"תכנון קדימה\", ואני אחשב לך כמה מותר להוציא כל יום.";
    const left = st.totalLimit - st.spent;
    if (left < 0) return `חרגנו מהתקציב החודשי ב-${fmt(-left)}. בוא נראה יחד איפה אפשר לקזז.`;
    if (st.pace > 1.15) return `הקצב החודש קצת מהיר: ${Math.round(st.pace * 100)}% מהמתוכנן. עדיין יש ${fmt(left)} לעבוד איתם.`;
    if (st.pace && st.pace < 0.85) return `כל הכבוד! אתה מתחת לקצב המתוכנן. נשארו ${fmt(left)} לחודש.`;
    return `נשארו ${fmt(left)} לחודש הזה. אתה בדרך הנכונה.`;
  }

  function ring(el, frac, color) {
    const r = 40, C = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
    el.innerHTML = `<svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/>
      <circle cx="48" cy="48" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C * f} ${C}" transform="rotate(-90 48 48)" style="transition:stroke-dasharray .8s"/>
      <text x="48" y="54" text-anchor="middle" font-size="17" font-weight="800" fill="#E7F1E6" font-family="Assistant">${Math.round(frac * 100)}%</text></svg>`;
  }

  function renderHome() {
    const name = S.settings.name;
    $("#greet").textContent = greeting() + (name ? ", " + name : "");
    $("#greetSub").textContent = homeLine();
    const st = monthStats(ym(new Date()));
    if (st.totalLimit) {
      const left = st.totalLimit - st.spent;
      const per = left > 0 && st.daysLeft ? left / st.daysLeft : 0;
      $("#dailyAllow").textContent = fmt(per);
      $("#dailyNote").textContent = left >= 0 ? `נשארו ${fmt(left)} ל-${st.daysLeft} ימים. ניצלת ${fmt(st.spent)} מתוך ${fmt(st.totalLimit)}.` : `חריגה של ${fmt(-left)} מהתקציב החודשי.`;
      const frac = st.spent / st.totalLimit;
      ring($("#todayRing"), frac, frac > 1 ? "var(--over)" : st.pace > 1.1 ? "var(--warn)" : "var(--brass)");
    } else {
      $("#dailyAllow").textContent = "—";
      $("#dailyNote").innerHTML = 'בנה <a href="#plan" data-go="plan" style="color:var(--brass-2)">תכנון חודשי</a> כדי שאחשב לך תקציב יומי.';
      ring($("#todayRing"), 0, "var(--brass)");
    }
    renderQuote();
    renderMarket();
  }

  function renderQuote() {
    if (typeof QUOTES === "undefined") return;
    const idx = Math.floor(Date.now() / 86400000) % QUOTES.length;
    const q = QUOTES[idx];
    $("#quoteCard").innerHTML = `<h2>משפט היום</h2><span class="quote-tag">${new Date().toLocaleDateString("he-IL")}</span>
      <blockquote>${esc(q.q)}</blockquote><cite>${esc(q.a)}${q.s ? ", " + esc(q.s) : ""}</cite>
      <p class="q-m">${esc(q.m)}</p>
      <div class="q-ask"><b>שאלה למחשבה:</b> ${esc(q.ask)}
      <div><button class="chip-btn" id="revealAns" style="margin-top:8px">חשבתי, הראה תשובה</button></div>
      <p class="q-ans hidden" id="qAns">${esc(q.ans)}</p></div>`;
    $("#revealAns").onclick = () => { $("#qAns").classList.remove("hidden"); $("#revealAns").remove(); Mani.mood("excited", 2500); Mani.say("ככה לומדים באמת: קודם חושבים, אחר כך בודקים."); };
  }

  // ---------- שוק ----------
  function spark(arr, up) {
    if (!arr || arr.length < 2) return "";
    const min = Math.min(...arr), max = Math.max(...arr), w = 100, h = 24;
    const pts = arr.map((v, i) => `${((i / (arr.length - 1)) * w).toFixed(1)},${(h - ((v - min) / (max - min || 1)) * (h - 2) - 1).toFixed(1)}`).join(" ");
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline points="${pts}" fill="none" stroke="${up ? "#8FD19E" : "#E8586C"}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const priceFmt = (m) => {
    const v = m.price;
    if (v == null) return "—";
    if (m.sym === "^TNX") return v.toFixed(2) + "%";
    if (/ILS=X/.test(m.sym)) return "₪" + v.toFixed(3);
    const d = v < 10 ? 2 : v < 1000 ? 2 : 0;
    return (m.cur === "USD" && !/^\^/.test(m.sym) ? "$" : "") + v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
  };
  function renderTicker() {
    if (!market.length) return;
    const one = market.map((m) => `<span class="tk"><b>${esc(m.name)}</b><span class="p">${priceFmt(m)}</span><span class="${m.chg >= 0 ? "up" : "down"}">${m.chg >= 0 ? "▲" : "▼"} ${Math.abs(m.chg ?? 0).toFixed(2)}%</span></span>`).join("");
    $("#tickerTrack").innerHTML = one + one;
    $("#tickerTrack").style.animationDuration = Math.max(40, market.length * 5) + "s";
  }
  function renderMarket() {
    if (!market.length) { $("#mkGrid").innerHTML = '<p class="muted small">טוען נתוני שוק…</p>'; return; }
    const pick = ["^GSPC", "QQQ", "^TA125.TA", "BTC-USD", "ETH-USD", "USDILS=X", "GC=F", "^VIX"];
    $("#mkGrid").innerHTML = pick.map((s) => market.find((m) => m.sym === s)).filter(Boolean).map((m) =>
      `<div class="mk"><span class="n">${esc(m.name)}</span><span class="c ${m.chg >= 0 ? "up" : "down"} num">${m.chg >= 0 ? "+" : ""}${(m.chg ?? 0).toFixed(2)}%</span><span class="v num">${priceFmt(m)}</span><span></span>${spark(m.spark, (m.spark?.at(-1) ?? 0) >= (m.spark?.[0] ?? 0))}</div>`).join("");
    const t = market.asOf ? new Date(market.asOf * 1000) : null;
    $("#mkAsOf").textContent = (t ? "מניות ומדדים: עודכן " + t.toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "") + (market.liveCrypto ? " · קריפטו: חי" : "") + ". הגרפים: חודש אחרון.";
  }
  async function loadMarket() {
    try {
      const r = await fetch("data/market.json?t=" + Math.floor(Date.now() / 60000), { cache: "no-store" });
      const d = await r.json();
      market = d.items; market.asOf = d.asOf;
    } catch { /* אופליין */ }
    // קריפטו בזמן אמת ישירות מ-CoinGecko
    try {
      const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true");
      const d = await r.json();
      const map = { bitcoin: "BTC-USD", ethereum: "ETH-USD", solana: "SOL-USD" };
      for (const [id, sym] of Object.entries(map)) {
        const m = market.find((x) => x.sym === sym);
        if (m && d[id]) { m.price = d[id].usd; m.chg = +d[id].usd_24h_change.toFixed(2); }
      }
      market.liveCrypto = true;
    } catch { /* לא נורא */ }
    renderTicker();
    if (current === "home") renderMarket();
  }

  // ---------- משכורת ----------
  let slipDraft = null;
  function slipFormOpen(values, found) {
    slipDraft = values;
    const last = S.payslips[S.payslips.length - 1];
    $("#slipFields").innerHTML = Payslip.FIELDS.map((f) => {
      const v = values[f.id] ?? (f.type === "month" ? (last ? ymAdd(last.month, 1) : ym(new Date())) : "");
      return `<label class="field ${f.full ? "full" : ""} ${found && found[f.id] ? "found" : ""}"><span>${f.label}</span>
        <input name="${f.id}" type="${f.type === "month" ? "month" : "number"}" ${f.type === "month" ? "" : 'inputmode="decimal" step="0.01"'} value="${esc(v)}"></label>`;
    }).join("");
    $("#slipForm").classList.remove("hidden");
    $("#slipForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function onSlipFile(file) {
    if (!file) return;
    $("#slipProg").classList.remove("hidden");
    const setP = (p) => { $("#slipBar").style.width = Math.round(p * 100) + "%"; };
    $("#slipProgTxt").textContent = S.settings.key ? "Claude קורא את התלוש…" : "קורא את התלוש במכשיר…";
    Mani.mood("thinking"); Mani.say("רגע, אני קורא את התלוש…", 60000);
    try {
      const r = await Payslip.read(file, setP, S.settings.key);
      const n = Object.keys(r.found).length;
      Mani.mood("happy"); Mani.say(n >= 4 ? `זיהיתי ${n} שדות. תבדוק שהכל נכון.` : "התלוש קשה לקריאה. מילאתי מה שהצלחתי, השלם את השאר.");
      slipFormOpen(r.values, r.found);
    } catch (e) {
      Mani.mood("concerned", 3000); Mani.say("לא הצלחתי לקרוא את הקובץ. אפשר למלא ידנית.");
      toast(e.message || "שגיאה בקריאה");
      slipFormOpen({}, {});
    } finally { $("#slipProg").classList.add("hidden"); $("#slipFile").value = ""; }
  }

  function renderSalary() {
    const list = S.payslips.slice().sort((a, b) => a.month.localeCompare(b.month));
    S.payslips = list;
    const p = list[list.length - 1];
    const box = $("#slipSummary");
    if (!p) { box.innerHTML = '<div class="panel empty">עוד אין תלושים. העלה את האחרון ואסכם לך אותו.</div>'; $("#slipHistory").innerHTML = ""; return; }
    const prev = list[list.length - 2];
    const A = Payslip.analyze(p, prev);
    const g = p.gross || 0;
    const segs = [
      ["נטו", p.net, "#8FD19E"], ["מס הכנסה", p.incomeTax, "#7CC4E0"], ["ביטוח לאומי ובריאות", (p.nationalIns || 0) + (p.health || 0), "#9FB6C6"],
      ["פנסיה", p.pensionEmp, "#D4AF6A"], ["השתלמות", p.studyEmp, "#B79CF0"], ["אחר", A.other, "#C8C3B0"],
    ].filter((s) => s[1] > 0);
    box.innerHTML = `<div class="panel">
      <div class="panel-head"><h2>תקציר ${monthName(p.month)}</h2><button class="chip-btn" id="useNet">השתמש בנטו לתכנון</button></div>
      <div class="slip-hero"><div><div class="l">נטו לתשלום</div><div class="v num">${fmt(p.net)}</div></div><div><div class="l">ברוטו</div><div class="v num">${fmt(g)}</div></div></div>
      ${g ? `<div class="flow">${segs.map((s) => `<i style="width:${(s[1] / g) * 100}%;background:${s[2]}" title="${s[0]}"></i>`).join("")}</div>
      <div class="legend">${segs.map((s) => `<span style="--c:${s[2]}">${s[0]} ${Math.round((s[1] / g) * 100)}%</span>`).join("")}</div>` : ""}
      <h3>נקודות חשובות</h3>
      <ul class="points">${A.pts.map((x) => `<li data-i="${x.i}" style="--c:${x.c}"><span>${x.html}</span></li>`).join("")}</ul>
      ${A.diff.length ? `<h3>שינויים מ${monthName(prev.month)}</h3><table class="diff"><tbody>${A.diff.map((d) => `<tr><td>${d.label}</td><td class="num muted">${d.points ? d.a ?? "—" : fmt(d.a)}</td><td class="num ${d.d > 0 ? (/מס|ביטוח|בריאות/.test(d.label) ? "down" : "up") : (/מס|ביטוח|בריאות/.test(d.label) ? "up" : "down")}">${d.d > 0 ? "+" : ""}${d.points ? d.d.toFixed(2) : fmt(d.d).replace("₪-", "-₪")}</td></tr>`).join("")}</tbody></table>` : ""}
      <p class="tiny muted" style="margin-top:10px">החישובים לפי מדרגות המס ונקודת הזיכוי של 2025 (הוקפאו עד 2027). אומדן בלבד, לא תחליף לבדיקת שכר מקצועית.</p>
      <div class="row"><button class="ghost-btn" id="editSlip">ערוך תלוש</button></div></div>`;
    $("#useNet").onclick = () => { S.plan.income = Math.round(p.net); save(); toast("הנטו עודכן בתכנון"); go("plan"); };
    $("#editSlip").onclick = () => { slipEditing = p.id; slipFormOpen(p, {}); };
    $("#slipHistory").innerHTML = list.length > 1 ? `<div class="panel"><h2>היסטוריית תלושים</h2>${list.slice().reverse().map((x) =>
      `<div class="hist-item"><span>${monthName(x.month)}</span><span class="num">${fmt(x.net)} נטו</span><button class="icon-btn" style="width:32px;height:32px;font-size:.9rem" data-delslip="${x.id}" aria-label="מחק">×</button></div>`).join("")}</div>` : "";
    $$("[data-delslip]").forEach((b) => (b.onclick = () => { if (confirm("למחוק את התלוש?")) { S.payslips = S.payslips.filter((x) => x.id !== b.dataset.delslip); save(); renderSalary(); } }));
  }
  let slipEditing = null;

  // ---------- תכנון ----------
  function renderPlan() {
    $$("#horizonSeg button").forEach((b) => b.classList.toggle("on", +b.dataset.h === S.plan.horizon));
    $("#planIncome").value = S.plan.income || "";
    const p = S.payslips[S.payslips.length - 1];
    $("#incomeHint").textContent = p ? `הנטו בתלוש האחרון: ${fmt(p.net)}` : "טיפ: העלה תלוש ב\"משכורת\" והנטו יתמלא אוטומטית.";
    $("#limitRows").innerHTML = CATS.map((c) => `<div class="lim-row"><span class="dot" style="--c:${c.c}"></span><span>${c.name}</span>
      <input type="number" inputmode="decimal" data-lim="${c.id}" value="${S.plan.limits[c.id] || ""}" placeholder="0"></div>`).join("");
    $$("[data-lim]").forEach((i) => i.addEventListener("input", () => { S.plan.limits[i.dataset.lim] = +i.value || 0; save(); allocUI(); planReport(); }));
    allocUI();
    renderGoals();
    planReport();
  }
  function allocUI() {
    const inc = +S.plan.income || 0;
    const tot = CATS.reduce((s, c) => s + (+S.plan.limits[c.id] || 0), 0);
    const base = Math.max(inc, tot) || 1;
    $("#allocBar").innerHTML = CATS.map((c) => `<i style="width:${((+S.plan.limits[c.id] || 0) / base) * 100}%;background:${c.c}"></i>`).join("");
    const free = inc - tot;
    $("#allocNote").innerHTML = !inc ? "הזן הכנסה כדי לראות כמה מחולק." :
      free >= 0 ? `חילקת ${fmt(tot)} מתוך ${fmt(inc)}. <b style="color:var(--ok)">${fmt(free)}</b> עוד לא משויכים${free > 0 ? " (שווה להעביר אותם לחיסכון)" : ""}.` :
      `<b style="color:var(--over)">חילקת ${fmt(-free)} יותר מההכנסה.</b> צריך לקצץ באחד הנושאים.`;
  }
  function renderGoals() {
    const gl = $("#goalList");
    if (!S.plan.goals.length) { gl.innerHTML = '<p class="empty small">עוד אין יעדים. יעד ראשון מומלץ: קרן חירום של 3 חודשי הוצאות.</p>'; return; }
    gl.innerHTML = S.plan.goals.map((g0) => {
      const g = goalCalc(g0), f = Math.min(1, g.saved / g.target);
      return `<div class="goal"><div class="goal-top"><b>${esc(g.title)}</b><span class="num">${fmt(g.saved)} / ${fmt(g.target)}</span></div>
        <div class="meter"><i style="width:${f * 100}%"></i></div>
        <div class="goal-top small muted"><span>${f >= 1 ? "הושג! 🎉" : `${fmt(g.perMonth)} בחודש · ${g.months} חודשים`}</span>
        <span><button class="chip-btn" data-gadd="${g.id}">+ הפקדה</button> <button class="chip-btn" data-gedit="${g.id}">עריכה</button></span></div></div>`;
    }).join("");
    $$("[data-gadd]").forEach((b) => (b.onclick = async () => {
      const v = parseFloat(await ask1("כמה הפקדת ליעד?", { type: "number", placeholder: "500" }));
      if (!v) return;
      const g = S.plan.goals.find((x) => x.id === b.dataset.gadd);
      g.saved = (+g.saved || 0) + v; save(); renderGoals(); planReport();
      Mani.mood("excited", 2500); Mani.react("hop"); Mani.say(g.saved >= g.target ? `הגעת ליעד "${g.title}"! מטורף!` : `יפה! עוד ${fmt(g.target - g.saved)} ל"${g.title}".`);
    }));
    $$("[data-gedit]").forEach((b) => (b.onclick = () => openGoal(b.dataset.gedit)));
  }
  let goalEditing = null;
  function openGoal(id) {
    goalEditing = id || null;
    const g = id ? S.plan.goals.find((x) => x.id === id) : null;
    $("#goalDlgTitle").textContent = g ? "עריכת יעד" : "יעד חיסכון חדש";
    $("#gTitle").value = g?.title || ""; $("#gTarget").value = g?.target || ""; $("#gSaved").value = g?.saved ?? 0;
    const d = new Date(); d.setMonth(d.getMonth() + (S.plan.horizon === 6 ? 6 : 1));
    $("#gDate").value = g?.deadline || d.toISOString().slice(0, 10);
    $("#goalDlg").showModal();
  }
  $("#goalDlg").addEventListener("close", () => {
    if ($("#goalDlg").returnValue !== "ok") return;
    const g = { id: goalEditing || uid(), title: $("#gTitle").value.trim(), target: +$("#gTarget").value, saved: +$("#gSaved").value || 0, deadline: $("#gDate").value };
    if (!g.title || !g.target) return;
    if (goalEditing) S.plan.goals = S.plan.goals.map((x) => (x.id === g.id ? g : x)); else S.plan.goals.push(g);
    save(); renderGoals(); planReport();
    Mani.say(`צריך לשים בצד ${fmt(goalCalc(g).perMonth)} בחודש ל"${g.title}". אני אזכיר לך.`);
  });

  function planReport() {
    const box = $("#planReport");
    const tot = CATS.reduce((s, c) => s + (+S.plan.limits[c.id] || 0), 0);
    if (!tot) { box.innerHTML = '<h2>דוח עמידה ביעדים</h2><p class="empty small">אחרי שתקבע תקרות, כאן תראה ציון חודשי, מה עבד ומה פחות.</p>'; return; }
    const H = S.plan.horizon, months = [];
    const cur = ym(new Date());
    const start = H === 6 ? (S.plan.start && S.plan.start <= cur ? S.plan.start : cur) : cur;
    for (let i = 0; i < H; i++) months.push(ymAdd(start, i));
    const rows = months.map((m) => ({ m, st: monthStats(m) }));
    const st = monthStats(cur);
    // ציון: מבוסס על עמידה בתקרות לפי נושא (רק נושאים צרכניים), בונוס על השקעה
    let score = 100;
    const good = [], bad = [];
    for (const c of st.cats) {
      if (!c.limit) continue;
      const expected = c.limit * (st.day / st.dim);
      if (c.id === "invest") {
        if (c.spent >= expected * 0.9 && c.spent > 0) good.push(`השקעת ${fmt(c.spent)} כמתוכנן. זה הכסף שעובד בשבילך.`);
        else if (st.day > 10) { bad.push(`בהשקעה וחיסכון: ${fmt(c.spent)} מתוך ${fmt(c.limit)}. כדאי להעביר בתחילת החודש, לא בסופו.`); score -= 8; }
        continue;
      }
      if (c.spent > c.limit) { bad.push(`${c.name}: חריגה של ${fmt(c.spent - c.limit)} מהתקרה.`); score -= 14; }
      else if (expected && c.spent > expected * 1.25 && c.spent > 100) { bad.push(`${c.name}: מהיר מהקצב (${fmt(c.spent)} מתוך ${fmt(c.limit)} כבר ביום ${st.day}).`); score -= 6; }
      else if (c.spent > 0 && c.spent <= expected) good.push(`${c.name}: בשליטה, ${fmt(c.limit - c.spent)} נשארו.`);
    }
    const inc = +S.plan.income || 0;
    if (inc && tot > inc) { bad.push("התקרות גבוהות מההכנסה. התכנון עצמו בגירעון."); score -= 15; }
    for (const g0 of S.plan.goals) {
      const g = goalCalc(g0);
      if (g.saved < g.target && g.perMonth > inc * 0.3 && inc) bad.push(`היעד "${g.title}" דורש ${fmt(g.perMonth)} בחודש, יותר מ-30% מההכנסה. שקול להאריך את המועד.`);
    }
    score = Math.max(0, Math.min(100, score));
    const grade = score >= 90 ? "מצוין" : score >= 75 ? "טוב" : score >= 55 ? "בינוני" : "דורש תיקון";
    box.innerHTML = `<h2>דוח עמידה ביעדים</h2>
      <div class="score"><div class="grade num">${score}</div><div><b>${grade}</b><div class="small muted">${monthName(cur)}, יום ${st.day} מתוך ${st.dim}</div></div></div>
      ${H === 6 ? `<div class="months">${rows.map(({ m, st: s }) => { const f = s.totalLimit ? s.spent / s.totalLimit : 0; return `<div><i><b style="height:${Math.min(100, f * 100)}%;--c:${f > 1 ? "var(--over)" : m === cur ? "var(--brass)" : "var(--ok)"}"></b></i>${HEB_M[+m.slice(5) - 1].slice(0, 3)}'</div>`; }).join("")}</div>
      <p class="tiny muted">ניצול התקציב בכל חודש בטווח: ${monthName(months[0])} עד ${monthName(months[H - 1])}.</p>` : ""}
      ${good.length ? `<h3>מה עובד</h3><ul class="points">${good.map((t) => `<li data-i="✓" style="--c:var(--ok)"><span>${esc(t)}</span></li>`).join("")}</ul>` : ""}
      ${bad.length ? `<h3>מה לתקן</h3><ul class="points">${bad.map((t) => `<li data-i="!" style="--c:var(--over)"><span>${esc(t)}</span></li>`).join("")}</ul>` : ""}
      ${!good.length && !bad.length ? '<p class="small muted">עוד אין מספיק הוצאות החודש כדי לנתח. רשום קניות ב"תקציב".</p>' : ""}`;
  }

  $("#horizonSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    S.plan.horizon = +b.dataset.h; if (S.plan.horizon === 6) S.plan.start = ym(new Date());
    save(); renderPlan();
    Mani.say(S.plan.horizon === 6 ? "חצי שנה: אעקוב אחרי כל חודש ואראה לך מגמה." : "חודש אחד: מתמקדים בעכשיו.");
  });
  $("#planIncome").addEventListener("input", (e) => { S.plan.income = +e.target.value || 0; save(); allocUI(); });
  $("#suggestSplit").onclick = () => {
    const inc = +S.plan.income || (S.payslips.at(-1)?.net ?? 0);
    if (!inc) { toast("הזן קודם הכנסה חודשית"); $("#planIncome").focus(); return; }
    S.plan.income = Math.round(inc);
    for (const c of CATS) S.plan.limits[c.id] = Math.round((inc * c.share) / 50) * 50;
    save(); renderPlan();
    Mani.mood("excited", 2000);
    Mani.say("חילקתי לפי 50/30/20: חצי לצרכים, 30% לרצונות, 20% לחיסכון. שנה מה שלא מתאים לך.", 6000);
  };
  $("#addGoal").onclick = () => openGoal();

  // ---------- תקציב ----------
  let selCat = "home";
  function renderCatChips() {
    $("#catChips").innerHTML = CATS.map((c) => `<button type="button" data-cat="${c.id}" class="${c.id === selCat ? "on" : ""}" style="--c:${c.c}">${c.name}</button>`).join("");
  }
  $("#catChips").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; selCat = b.dataset.cat; renderCatChips(); });

  function renderBudget() {
    $("#mTitle").textContent = monthName(viewMonth);
    if (!$("#addDate").value || $("#addDate").value.slice(0, 7) !== viewMonth) $("#addDate").value = viewMonth === ym(new Date()) ? todayStr() : viewMonth + "-01";
    renderCatChips();
    const st = monthStats(viewMonth);
    // עוגה
    const pie = $("#pie");
    const R = 100, r0 = 66, cx = 110, cy = 110;
    const parts = st.cats.filter((c) => c.spent > 0);
    if (!parts.length) pie.innerHTML = `<circle cx="110" cy="110" r="${(R + r0) / 2}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${R - r0}"/>`;
    else {
      let a0 = -Math.PI / 2, html = "";
      for (const c of parts) {
        const a1 = a0 + (c.spent / st.spent) * Math.PI * 2 - (parts.length > 1 ? 0.012 : 0);
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
        const full = parts.length === 1;
        html += full ? `<circle cx="110" cy="110" r="${(R + r0) / 2}" fill="none" stroke="${c.c}" stroke-width="${R - r0}" data-pc="${c.id}"/>`
          : `<path d="M${p(R, a0)} A${R} ${R} 0 ${large} 1 ${p(R, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z" fill="${c.c}" data-pc="${c.id}"/>`;
        a0 = a1 + (parts.length > 1 ? 0.012 : 0);
      }
      pie.innerHTML = html;
    }
    $("#pieTotal").textContent = fmt(st.spent);
    $("#pieOf").textContent = st.totalLimit ? `מתוך ${fmt(st.totalLimit)}` : "הוצאות החודש";
    // טבלת נושאים
    const rows = st.cats.filter((c) => c.spent > 0 || c.limit > 0).sort((a, b) => b.spent - a.spent);
    $("#catTable").innerHTML = rows.length ? rows.map((c) => {
      const f = c.limit ? c.spent / c.limit : 0, left = c.limit - c.spent;
      return `<div class="cat-row" data-row="${c.id}"><div class="top-line"><span class="name"><span class="dot" style="--c:${c.c}"></span>${c.name} <span class="pct">${st.spent ? Math.round((c.spent / st.spent) * 100) : 0}%</span></span><b class="num">${fmt(c.spent)}</b></div>
        ${c.limit ? `<div class="meter ${f > 1 ? "over" : ""}" style="--c:${c.c}"><i style="width:${Math.min(100, f * 100)}%"></i></div>
        <div class="sub"><span>תקרה ${fmt(c.limit)}</span>${left >= 0 ? `<span>נשארו ${fmt(left)}</span>` : `<span class="left-over">חריגה ${fmt(-left)}</span>`}</div>` : `<div class="sub"><span>אין תקרה לנושא הזה</span></div>`}</div>`;
    }).join("") : '<p class="empty small">עוד אין הוצאות בחודש הזה. הוסף את הקנייה הראשונה למעלה.</p>';
    $$("#pie [data-pc]").forEach((p) => p.addEventListener("click", () => {
      $$("#pie [data-pc]").forEach((x) => x.classList.toggle("hl", x === p));
      const c = st.cats.find((x) => x.id === p.dataset.pc);
      Mani.say(`${c.name}: ${fmt(c.spent)}, שהם ${Math.round((c.spent / st.spent) * 100)}% מההוצאות.`);
      $(`[data-row="${c.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }));
    // רשימה
    const list = st.list.slice().sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);
    $("#txList").innerHTML = list.length ? list.map((t) => {
      const c = catById[t.cat] || catById.other;
      return `<li><span class="dot" style="--c:${c.c}"></span><span class="t-main"><span>${esc(t.note || c.name)}</span><small>${c.name} · ${new Date(t.date).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" })}</small></span><b class="num">${fmt(t.amount)}</b><button class="del" data-del="${t.id}" aria-label="מחק">×</button></li>`;
    }).join("") : '<li class="empty">אין הוצאות להצגה.</li>';
    $$("[data-del]").forEach((b) => (b.onclick = () => { S.tx = S.tx.filter((t) => t.id !== b.dataset.del); save(); renderBudget(); toast("ההוצאה נמחקה"); }));
  }
  $("#mPrev").onclick = () => { viewMonth = ymAdd(viewMonth, -1); renderBudget(); };
  $("#mNext").onclick = () => { viewMonth = ymAdd(viewMonth, 1); renderBudget(); };
  $("#addForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const amount = parseFloat($("#addAmount").value);
    if (!(amount > 0)) return;
    const t = { id: uid(), ts: Date.now(), amount, cat: selCat, note: $("#addNote").value.trim(), date: $("#addDate").value || todayStr() };
    S.tx.push(t); save();
    $("#addAmount").value = ""; $("#addNote").value = "";
    viewMonth = t.date.slice(0, 7);
    renderBudget();
    // תגובת מאני
    const st = monthStats(viewMonth);
    const c = st.cats.find((x) => x.id === t.cat);
    if (t.cat === "invest") { Mani.mood("excited", 2500); Mani.react("hop"); Mani.say(`${fmt(amount)} להשקעה. העתיד שלך אומר תודה! 🌱`); }
    else if (c.limit && c.spent > c.limit) { Mani.mood("concerned", 3500); Mani.react("shake"); Mani.say(`אוי. ${c.name} עבר את התקרה ב-${fmt(c.spent - c.limit)}. נקזז מנושא אחר?`); }
    else if (c.limit && c.spent > c.limit * 0.8) { Mani.mood("concerned", 2500); Mani.say(`נרשם. ב${c.name} נשארו רק ${fmt(c.limit - c.spent)}.`); }
    else { Mani.mood("happy"); Mani.react("hop"); Mani.say(c.limit ? `נרשם. ב${c.name} נשארו ${fmt(c.limit - c.spent)}.` : `נרשם: ${fmt(amount)} ב${c.name}.`); }
  });

  // ---------- צ'אט ----------
  function addMsg(role, text, src) {
    const d = document.createElement("div");
    d.className = "msg " + role;
    d.innerHTML = esc(text).replace(/\n/g, "<br>") + (src ? `<span class="src">${esc(src)}</span>` : "");
    $("#chatLog").appendChild(d);
    d.scrollIntoView({ behavior: "smooth", block: "end" });
    return d;
  }
  function renderChat() {
    $("#chatMode").textContent = S.settings.key ? "מחובר ל-Claude · תשובות חכמות" : "ידע פיננסי מובנה · בחינם";
    if (!$("#chatLog").children.length) {
      if (!S.chat.length) S.chat.push({ role: "bot", text: `היי${S.settings.name ? " " + S.settings.name : ""}, אני מאני. אני מכיר את התקציב, התלוש והיעדים שלך, ויודע הרבה על מס, פנסיה ושוק ההון. מה תרצה לדעת?` });
      S.chat.slice(-40).forEach((m) => addMsg(m.role, m.text, m.src));
    }
    $("#suggest").innerHTML = Brain.suggestions.map((s) => `<button type="button">${esc(s)}</button>`).join("");
  }
  $("#suggest").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) ask(b.textContent); });
  $("#chatForm").addEventListener("submit", (e) => { e.preventDefault(); const t = $("#chatText").value.trim(); if (t) ask(t); });

  async function ask(q) {
    $("#chatText").value = "";
    addMsg("me", q);
    const hist = S.chat.slice();
    S.chat.push({ role: "me", text: q });
    const typing = addMsg("bot typing", "");
    typing.innerHTML = "מאני חושב <i>•</i><i>•</i><i>•</i>";
    Mani.mood("thinking");
    const wait = new Promise((r) => setTimeout(r, S.settings.key ? 0 : 500 + Math.random() * 500));
    const [res] = await Promise.all([Brain.answer(q, context(), hist, S.settings.key), wait]);
    typing.remove();
    addMsg("bot", res.text, res.src);
    S.chat.push({ role: "bot", text: res.text, src: res.src });
    S.chat = S.chat.slice(-80); save();
    Mani.mood(res.mood || "happy", 3000);
    speak(res.text);
  }

  // דיבור: הקראה (TTS) והקלטה (זיהוי דיבור)
  function speak(text) {
    if (!S.settings.voice || !("speechSynthesis" in window)) { Mani.talk(true); setTimeout(() => Mani.talk(false), Math.min(4000, text.length * 25)); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[•₪]/g, (c) => (c === "₪" ? " שקלים " : "")).slice(0, 600));
    u.lang = "he-IL"; u.rate = 1.05;
    const v = speechSynthesis.getVoices().find((v) => v.lang.startsWith("he"));
    if (v) u.voice = v;
    u.onstart = () => Mani.talk(true);
    u.onend = u.onerror = () => Mani.talk(false);
    speechSynthesis.speak(u);
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const mic = $("#micBtn"); mic.hidden = false;
    let rec = null;
    mic.onclick = () => {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = "he-IL"; rec.interimResults = true;
      rec.onresult = (e) => { $("#chatText").value = [...e.results].map((r) => r[0].transcript).join(""); };
      rec.onend = () => { mic.classList.remove("rec"); rec = null; const t = $("#chatText").value.trim(); if (t) ask(t); };
      rec.onerror = () => toast("לא שמעתי. נסה שוב או הקלד.");
      mic.classList.add("rec"); Mani.mood("thinking"); Mani.say("אני מקשיב…", 3000);
      rec.start();
    };
  }

  // ---------- הגדרות, גיבוי והתקנה ----------
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, "");
  function openSettings() {
    $("#setName").value = S.settings.name; $("#setVoice").checked = S.settings.voice; $("#setKey").value = S.settings.key;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    $("#installHelp").innerHTML = ios ? "באייפון: פתח את הקישור ב-Safari, הקש על כפתור השיתוף ⬆︎ ובחר \"הוספה למסך הבית\"." :
      "באנדרואיד: פתח ב-Chrome, תפריט ⋮ ← \"התקנת אפליקציה\". או סרוק את הקוד מהמחשב:";
    $("#qrBox").innerHTML = `<img alt="קוד QR לקישור האפליקציה" src="https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=0&data=${encodeURIComponent(appUrl())}">`;
    $("#settingsDlg").showModal();
  }
  $("#openSettings").onclick = openSettings;
  $("#settingsDlg").addEventListener("close", () => {
    S.settings.name = $("#setName").value.trim();
    S.settings.voice = $("#setVoice").checked;
    S.settings.key = $("#setKey").value.trim();
    save(); render(current);
  });
  $("#shareLink").onclick = async () => {
    const data = { title: "מאני · סוכן התקציב האישי", text: "סוכן תקציב אישי לטלפון. פתח והוסף למסך הבית:", url: appUrl() };
    if (navigator.share) { try { await navigator.share(data); } catch { } }
    else { await navigator.clipboard?.writeText(appUrl()); toast("הקישור הועתק"); }
  };
  $("#exportData").onclick = () => {
    const b = new Blob([JSON.stringify({ ...S, settings: { ...S.settings, key: "" } }, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `mani-backup-${todayStr()}.json`; a.click();
  };
  $("#importData").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); const key = S.settings.key; S = Object.assign(blank(), d); S.settings.key = S.settings.key || key; save(); toast("הגיבוי שוחזר"); $("#settingsDlg").close(); go("home"); }
    catch { toast("הקובץ לא תקין"); }
  };
  $("#wipeData").onclick = () => { if (confirm("למחוק את כל הנתונים מהמכשיר? אי אפשר לבטל.")) { localStorage.removeItem(KEY); location.reload(); } };

  // באנר התקנה
  let deferred = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; showInstall(); });
  function showInstall() {
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    const mobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);
    if (standalone || !mobile || +localStorage.getItem("mani-install-snooze") > Date.now()) return;
    const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua), inApp = /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\//i.test(ua);
    $("#installTxt").textContent = inApp ? "פתח את הקישור ב-Safari או Chrome כדי להתקין את מאני." : ios ? "להתקנה: שיתוף ⬆︎ ← \"הוספה למסך הבית\"." : deferred ? "התקן את מאני כאפליקציה בטלפון." : "להתקנה: תפריט ⋮ ← \"התקנת אפליקציה\".";
    $("#installBtn").hidden = !deferred;
    $("#installBanner").classList.remove("hidden");
  }
  $("#installBtn").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("#installBanner").classList.add("hidden"); };
  $("#installClose").onclick = () => { localStorage.setItem("mani-install-snooze", Date.now() + 14 * 864e5); $("#installBanner").classList.add("hidden"); };

  // ---------- משכורת: חיבורים ----------
  $("#slipFile").onchange = (e) => onSlipFile(e.target.files[0]);
  $("#slipManual").onclick = () => { slipEditing = null; slipFormOpen({}, {}); };
  $("#slipCancel").onclick = () => { $("#slipForm").classList.add("hidden"); slipEditing = null; };
  $("#slipForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target), p = { id: slipEditing || uid() };
    for (const f of Payslip.FIELDS) { const v = fd.get(f.id); p[f.id] = f.type === "month" ? v || ym(new Date()) : v === "" ? null : +v; }
    if (!p.net && !p.gross) { toast("צריך לפחות ברוטו או נטו"); return; }
    S.payslips = S.payslips.filter((x) => x.id !== p.id && x.month !== p.month);
    S.payslips.push(p);
    if (!S.plan.income && p.net) S.plan.income = Math.round(p.net);
    save(); slipEditing = null;
    $("#slipForm").classList.add("hidden");
    renderSalary();
    $("#slipSummary").scrollIntoView({ behavior: "smooth" });
    Mani.mood("excited", 2500); Mani.react("hop");
    Mani.say("הנה התקציר. סימנתי מה תקין ומה שווה לבדוק.");
  });

  // ---------- רקע נושם: הדפס גיליוש ----------
  function background() {
    const cv = $("#bg"), ctx = cv.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W, H, dpr;
    const size = () => { dpr = Math.min(1.5, devicePixelRatio || 1); W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; };
    size(); addEventListener("resize", size);
    const blobs = [
      { x: 0.2, y: 0.15, r: 0.55, c: [23, 90, 72], sp: 0.00011 },
      { x: 0.85, y: 0.5, r: 0.5, c: [120, 92, 40], sp: 0.00008 },
      { x: 0.3, y: 0.9, r: 0.6, c: [18, 70, 80], sp: 0.0001 },
    ];
    const ros = [
      { x: 0.82, y: 0.2, R: 0.34, k: 7, d: 0.55 },
      { x: 0.12, y: 0.72, R: 0.42, k: 11, d: 0.62 },
    ];
    let last = 0;
    function frame(t) {
      if (!reduce) requestAnimationFrame(frame);
      if (t - last < 40) return; // ~25fps מספיק לרקע נושם
      last = t;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#0B2620"; ctx.fillRect(0, 0, W, H);
      const m = Math.min(W, H);
      for (const b of blobs) {
        const bx = (b.x + Math.sin(t * b.sp * 6) * 0.08) * W, by = (b.y + Math.cos(t * b.sp * 5) * 0.06) * H;
        const br = b.r * m * (1 + Math.sin(t * b.sp * 9) * 0.08);
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        g.addColorStop(0, `rgba(${b.c},.55)`); g.addColorStop(1, `rgba(${b.c},0)`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      // רוזטות גיליוש נושמות
      ctx.lineWidth = 0.7 * dpr;
      for (const [i, r] of ros.entries()) {
        const breath = 1 + Math.sin(t * 0.0006 + i * 2) * 0.05;
        const R = r.R * m * breath, cx = r.x * W, cy = r.y * H;
        const rot = t * 0.00003 * (i ? -1 : 1);
        for (let layer = 0; layer < 3; layer++) {
          ctx.beginPath();
          const d = r.d + layer * 0.08 + Math.sin(t * 0.0004 + layer) * 0.03;
          for (let s = 0; s <= 720; s++) {
            const a = (s / 720) * Math.PI * 2;
            const rr = R * (1 - layer * 0.12) * (1 - d * 0.3 + d * 0.3 * Math.cos(r.k * a + rot * 40));
            const x = cx + rr * Math.cos(a + rot), y = cy + rr * Math.sin(a + rot);
            s ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.strokeStyle = layer === 1 ? "rgba(212,175,106,.10)" : "rgba(143,209,158,.06)";
          ctx.stroke();
        }
      }
      // קווי גל עדינים כמו בשטר
      ctx.strokeStyle = "rgba(212,175,106,.05)";
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        const y0 = H * (0.35 + k * 0.05);
        for (let x = 0; x <= W; x += 8 * dpr) {
          const y = y0 + Math.sin(x / (90 * dpr) + t * 0.0005 + k * 0.6) * 18 * dpr * (1 + Math.sin(t * 0.0003 + k) * 0.3);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
    requestAnimationFrame(frame);
    if (reduce) frame(1000);
  }

  // ---------- אתחול ----------
  background();
  Mani.mount();
  Mani.onTap = () => {
    if (current !== "chat") { go("chat", true); Mani.say("שאל אותי מה שתרצה."); }
    else { Mani.react("hop"); Mani.say(["אני כאן!", "מה נשמע?", "שאלה טובה מחכה לי?"][Math.floor(Math.random() * 3)]); }
  };
  const TIPS = [
    () => "טיפ: הוראת קבע לחיסכון ביום שאחרי המשכורת עובדת יותר טוב מכוח רצון.",
    () => { const st = monthStats(ym(new Date())); return st.totalLimit ? `נשארו ${fmt(Math.max(0, st.totalLimit - st.spent))} החודש.` : "עוד לא קבענו תקציב. נעשה את זה?"; },
    () => "דמי ניהול של 0.5% פחות יכולים להיות שווים מאות אלפי שקלים לאורך הקריירה.",
    () => "קנייה מעל 200 ₪ שלא תכננת? חכה 48 שעות. אם עדיין רוצה, סבבה.",
    () => { const b = market.find((m) => m.sym === "^GSPC"); return b ? `ה-S&P 500 ${b.chg >= 0 ? "עלה" : "ירד"} ${Math.abs(b.chg).toFixed(2)}% בסגירה האחרונה.` : "אפשר לגרור אותי לכל מקום במסך."; },
    () => "אפשר לגרור אותי לכל מקום במסך, ולהקיש עליי כדי לדבר.",
  ];
  Mani.idleTip = () => TIPS[Math.floor(Math.random() * TIPS.length)]();

  const first = !S.settings.name && !S.tx.length && !S.payslips.length;
  const start = (location.hash || "#home").slice(1);
  go(["home", "salary", "plan", "budget", "chat"].includes(start) ? start : "home", true);
  setTimeout(() => {
    Mani.mood("excited", 2500); Mani.react("hop");
    Mani.say(first ? "היי! אני מאני, הסוכן הפיננסי שלך. בוא נתחיל ממשכורת או מתקציב." : homeLine(), 6000);
  }, 700);
  if (first) setTimeout(async () => { const n = await ask1("נעים מאוד! איך לקרוא לך?", { placeholder: "השם שלך" }); if (n) { S.settings.name = n.trim().slice(0, 20); save(); renderHome(); Mani.say(`נעים מאוד, ${S.settings.name}! 🤝`); } }, 2600);

  loadMarket();
  setInterval(loadMarket, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { loadMarket(); render(current); } });
  setTimeout(showInstall, 4000);

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((r) => r.update());
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded) { reloaded = true; location.reload(); } });
  }
})();
