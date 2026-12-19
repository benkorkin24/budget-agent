// מאני — האווטאר החי. מטבע-פליז נושם עם פנים מזכוכית, עיניים שעוקבות אחרי האצבע,
// מצבי רוח, דיבור, ותנועה חופשית בין המסכים.
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // גיליוש: רוזטה של קווים כמו בהדפס ביטחון של שטר
  function rosette(R, r, d, turns, steps) {
    let p = "";
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2 * turns;
      const x = (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
      const y = (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
      p += (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    }
    return p + "Z";
  }

  const svg = `
<svg viewBox="-64 -64 128 128" xmlns="${NS}" aria-hidden="true">
  <defs>
    <radialGradient id="mBody" cx="-0.3" cy="-0.4" r="1.25">
      <stop offset="0" stop-color="#FFF1C8"/><stop offset=".35" stop-color="#E9C982"/>
      <stop offset=".75" stop-color="#B8893F"/><stop offset="1" stop-color="#6E4E1D"/>
    </radialGradient>
    <radialGradient id="mGlass" cx="-.2" cy="-.5" r="1.1">
      <stop offset="0" stop-color="#1F5446"/><stop offset=".6" stop-color="#0C2A22"/><stop offset="1" stop-color="#05140F"/>
    </radialGradient>
    <radialGradient id="mEye" cx=".5" cy=".4" r=".6">
      <stop offset="0" stop-color="#F4FFF6"/><stop offset=".55" stop-color="#B6F0C6"/><stop offset="1" stop-color="#6FD49A"/>
    </radialGradient>
    <filter id="mGlow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" result="b"/>
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <clipPath id="mClip"><circle r="39"/></clipPath>
  </defs>
  <g id="mAura" opacity=".55">
    <circle r="58" fill="none" stroke="#F2D9A0" stroke-opacity=".18" stroke-width="1"/>
    <circle id="mOrbit" r="2.6" cx="58" cy="0" fill="#F2D9A0"/>
  </g>
  <g id="mTilt">
    <circle r="50" fill="url(#mBody)"/>
    <g id="mRim" stroke="#7A5722" stroke-opacity=".55" stroke-width=".45" fill="none">
      <path d="${rosette(46, 6.5, 4.6, 1, 420)}"/>
      <path d="${rosette(44, 5.2, 3.2, 1, 420)}" transform="rotate(7)"/>
    </g>
    <circle r="41.5" fill="none" stroke="#FFF3D0" stroke-opacity=".7" stroke-width="1.2"/>
    <circle r="39" fill="url(#mGlass)"/>
    <g clip-path="url(#mClip)">
      <path d="${rosette(36, 4.5, 3.2, 1, 500)}" stroke="#2E6B59" stroke-opacity=".28" stroke-width=".5" fill="none" id="mGuil"/>
      <g id="mFace">
        <g id="mBrows" stroke="#B6F0C6" stroke-width="2.4" stroke-linecap="round" opacity="0">
          <line id="mBrowL" x1="-19" y1="-19" x2="-8" y2="-17"/><line id="mBrowR" x1="19" y1="-19" x2="8" y2="-17"/>
        </g>
        <g filter="url(#mGlow)">
          <g id="mEyeL" transform="translate(-13 -5)"><rect id="mEyeLr" x="-4.6" y="-7.5" width="9.2" height="15" rx="4.6" fill="url(#mEye)"/></g>
          <g id="mEyeR" transform="translate(13 -5)"><rect id="mEyeRr" x="-4.6" y="-7.5" width="9.2" height="15" rx="4.6" fill="url(#mEye)"/></g>
          <path id="mMouth" d="M-9 13 Q0 20 9 13" stroke="#B6F0C6" stroke-width="2.6" stroke-linecap="round" fill="none"/>
        </g>
        <ellipse cx="-23" cy="9" rx="5" ry="3" fill="#F08AA0" opacity=".22"/>
        <ellipse cx="23" cy="9" rx="5" ry="3" fill="#F08AA0" opacity=".22"/>
      </g>
      <ellipse cx="-14" cy="-28" rx="20" ry="7" fill="#fff" opacity=".07" transform="rotate(-18)"/>
    </g>
    <ellipse cx="-22" cy="-34" rx="12" ry="5" fill="#fff" opacity=".45" transform="rotate(-35)"/>
  </g>
</svg>`;

  const MOUTHS = {
    happy: "M-9 13 Q0 20 9 13",
    big: "M-10 11 Q0 23 10 11 Q0 15 -10 11",
    neutral: "M-7 15 Q0 16 7 15",
    concerned: "M-8 17 Q0 12 8 17",
    o: "M-3.5 14 Q0 10 3.5 14 Q0 18 -3.5 14",
    talkA: "M-7 12 Q0 21 7 12 Q0 14 -7 12",
    talkB: "M-6 13 Q0 17 6 13 Q0 14 -6 13",
  };

  const M = {
    el: null, body: null, bubble: null, anchor: null, size: 110, mood_: "happy",
    pos: { x: 0, y: 0 }, look: { x: 0, y: 0 }, talking: null, bubbleT: null, drag: null,
  };

  function $(id) { return M.el.querySelector("#" + id); }

  M.mount = function () {
    M.el = document.getElementById("mani");
    M.body = document.getElementById("maniBody");
    M.bubble = document.getElementById("maniBubble");
    M.body.innerHTML = svg;
    M.parts = {
      face: $("mFace"), eyeL: $("mEyeLr"), eyeR: $("mEyeRr"), mouth: $("mMouth"), brows: $("mBrows"),
      browL: $("mBrowL"), browR: $("mBrowR"), tilt: $("mTilt"), rim: $("mRim"), guil: $("mGuil"), orbit: $("mOrbit"),
    };
    // מבט אחרי האצבע/העכבר
    const onPoint = (e) => {
      const p = e.touches ? e.touches[0] : e;
      if (!p) return;
      M.lookAt(p.clientX, p.clientY);
    };
    addEventListener("pointermove", onPoint, { passive: true });
    addEventListener("touchstart", onPoint, { passive: true });
    addEventListener("scroll", () => M.follow(), { passive: true });
    addEventListener("resize", () => M.follow());
    setupDrag();
    if (!reduce) loop();
    blinkLoop();
    idleLoop();
  };

  // ---------- תנועה ומיקום ----------
  function place(x, y, size, quick) {
    M.size = size;
    M.el.style.width = M.el.style.height = size + "px";
    M.el.style.transition = quick ? "transform .35s ease-out, width .6s, height .6s" : "";
    M.pos = { x, y };
    M.el.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`;
    const vw = innerWidth;
    M.el.dataset.side = x < vw * 0.33 ? "left" : x > vw * 0.67 ? "right" : "center";
    M.el.dataset.vert = y - size / 2 < 150 ? "below" : "above";
  }

  function dockPoint(size) {
    const tab = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--tab-h")) || 66;
    const safe = 0;
    return { x: 18 + size / 2, y: innerHeight - tab - safe - size / 2 - 22 };
  }

  // anchor: אלמנט במה (המאני יושב עליו) או null = עגינה בפינה
  M.goTo = function (anchor, size) {
    M.anchor = anchor || null;
    M.anchorSize = size || 76;
    M.el.classList.add("flying");
    clearTimeout(M.flyT);
    M.flyT = setTimeout(() => M.el.classList.remove("flying"), 900);
    M.follow(false);
  };

  M.follow = function (quick = true) {
    if (M.drag) return;
    const a = M.anchor;
    if (a && a.offsetParent) {
      const r = a.getBoundingClientRect();
      const size = Math.min(M.anchorSize, r.width, r.height) || M.anchorSize;
      const visible = r.bottom > 70 && r.top < innerHeight - 90;
      if (visible) { M.el.classList.remove("docked"); return place(r.left + r.width / 2, r.top + r.height / 2, size, quick); }
    }
    M.el.classList.add("docked");
    const s = 72, d = M.custom || dockPoint(s);
    place(d.x, d.y, s, quick);
  };

  // ---------- גרירה וטאפ ----------
  function setupDrag() {
    let start = null;
    M.el.addEventListener("pointerdown", (e) => {
      start = { x: e.clientX, y: e.clientY, t: Date.now(), moved: false };
      M.el.setPointerCapture(e.pointerId);
    });
    M.el.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) > 8) { start.moved = true; M.drag = true; M.el.classList.add("flying"); }
      if (start.moved) {
        M.el.style.transition = "none";
        M.el.style.transform = `translate(${e.clientX - M.size / 2}px, ${e.clientY - M.size / 2}px)`;
        M.pos = { x: e.clientX, y: e.clientY };
      }
    });
    const end = () => {
      if (!start) return;
      const wasDrag = start.moved;
      start = null;
      if (wasDrag) {
        M.drag = false;
        M.el.classList.remove("flying");
        // נשאר איפה ששחררו אותו (בגבולות המסך) כשהוא בעגינה
        const s = M.size;
        const x = Math.max(s / 2 + 6, Math.min(innerWidth - s / 2 - 6, M.pos.x));
        const y = Math.max(s / 2 + 50, Math.min(innerHeight - s / 2 - 80, M.pos.y));
        if (M.el.classList.contains("docked")) M.custom = { x, y };
        M.react("hop");
        M.say(["וואו, טיסה!", "פה נוח לי.", "שמתי עין על התקציב מכאן."][Math.floor(Math.random() * 3)], 2200);
        M.follow(false);
      } else if (M.onTap) M.onTap();
    };
    M.el.addEventListener("pointerup", end);
    M.el.addEventListener("pointercancel", end);
    M.el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && M.onTap) { e.preventDefault(); M.onTap(); } });
  }

  // ---------- פנים ----------
  M.lookAt = function (cx, cy) {
    const dx = cx - M.pos.x, dy = cy - M.pos.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 260);
    M.look = { x: (dx / d) * 5 * k, y: (dy / d) * 4 * k };
    clearTimeout(M.lookT);
    M.lookT = setTimeout(() => (M.look = { x: 0, y: 0 }), 2600);
  };

  let cur = { x: 0, y: 0 }, t0 = performance.now();
  function loop() {
    const now = performance.now(), t = (now - t0) / 1000;
    cur.x += (M.look.x - cur.x) * 0.12;
    cur.y += (M.look.y - cur.y) * 0.12;
    const p = M.parts;
    p.face.setAttribute("transform", `translate(${cur.x.toFixed(2)} ${cur.y.toFixed(2)})`);
    p.tilt.setAttribute("transform", `rotate(${(cur.x * 1.2).toFixed(2)}) scale(${(1 + Math.sin(t * 1.5) * 0.012).toFixed(4)})`);
    p.rim.setAttribute("transform", `rotate(${(t * 6) % 360})`);
    p.guil.setAttribute("transform", `rotate(${(-t * 4) % 360})`);
    const a = t * 0.9;
    p.orbit.setAttribute("cx", (Math.cos(a) * 58).toFixed(1));
    p.orbit.setAttribute("cy", (Math.sin(a) * 20).toFixed(1));
    p.orbit.setAttribute("opacity", Math.sin(a) > 0 ? 1 : 0.35);
    requestAnimationFrame(loop);
  }

  function setEyes(h, rx) {
    for (const e of [M.parts.eyeL, M.parts.eyeR]) {
      e.setAttribute("height", h); e.setAttribute("y", -h / 2); e.setAttribute("rx", rx ?? Math.min(4.6, h / 2));
    }
  }
  function blink() {
    if (M.mood_ === "happyClosed") return;
    setEyes(1.6, 0.8);
    setTimeout(() => applyMood(), 120);
  }
  function blinkLoop() {
    setTimeout(() => { blink(); if (Math.random() < 0.25) setTimeout(blink, 240); blinkLoop(); }, 2600 + Math.random() * 3200);
  }

  function applyMood() {
    const m = M.mood_, p = M.parts;
    p.brows.setAttribute("opacity", m === "concerned" || m === "thinking" ? 1 : 0);
    if (m === "concerned") {
      p.browL.setAttribute("y1", -16); p.browL.setAttribute("y2", -20);
      p.browR.setAttribute("y1", -16); p.browR.setAttribute("y2", -20);
      setEyes(12); if (!M.talking) p.mouth.setAttribute("d", MOUTHS.concerned);
    } else if (m === "thinking") {
      p.browL.setAttribute("y1", -19); p.browL.setAttribute("y2", -19);
      p.browR.setAttribute("y1", -22); p.browR.setAttribute("y2", -18);
      setEyes(13); if (!M.talking) p.mouth.setAttribute("d", MOUTHS.o);
    } else if (m === "excited") {
      setEyes(16); if (!M.talking) p.mouth.setAttribute("d", MOUTHS.big);
    } else if (m === "neutral") {
      setEyes(15); if (!M.talking) p.mouth.setAttribute("d", MOUTHS.neutral);
    } else {
      setEyes(15); if (!M.talking) p.mouth.setAttribute("d", MOUTHS.happy);
    }
  }

  M.mood = function (m, ms) {
    M.mood_ = m; applyMood();
    clearTimeout(M.moodT);
    if (ms) M.moodT = setTimeout(() => { M.mood_ = "happy"; applyMood(); }, ms);
  };

  M.talk = function (on) {
    clearInterval(M.talking); M.talking = null;
    if (!on) return applyMood();
    let i = 0;
    M.talking = setInterval(() => {
      const opts = [MOUTHS.talkA, MOUTHS.talkB, MOUTHS.o, MOUTHS.talkB];
      M.parts.mouth.setAttribute("d", opts[i++ % opts.length]);
    }, 130);
  };

  M.react = function (kind) {
    M.el.classList.remove("hop", "shake");
    void M.el.offsetWidth;
    M.el.classList.add(kind);
    setTimeout(() => M.el.classList.remove(kind), 650);
  };

  M.say = function (text, ms) {
    if (!text) return;
    M.bubble.textContent = text;
    M.bubble.classList.add("show");
    M.talk(true);
    const dur = ms || Math.min(7000, 1600 + text.length * 55);
    clearTimeout(M.bubbleT); clearTimeout(M.talkT);
    M.talkT = setTimeout(() => M.talk(false), Math.min(dur, 600 + text.length * 45));
    M.bubbleT = setTimeout(() => M.bubble.classList.remove("show"), dur);
    M.lastSay = Date.now();
  };
  M.hush = function () { M.bubble.classList.remove("show"); M.talk(false); };

  // ---------- התנהגות חופשית ----------
  function idleLoop() {
    setTimeout(() => {
      const r = Math.random();
      if (r < 0.35) { // מסתכל סביב
        M.look = { x: (Math.random() - 0.5) * 10, y: (Math.random() - 0.5) * 6 };
        setTimeout(() => (M.look = { x: 0, y: 0 }), 1500);
      } else if (r < 0.5 && !reduce) {
        M.react("hop");
      } else if (r < 0.62 && M.idleTip && Date.now() - (M.lastSay || 0) > 40000) {
        M.say(M.idleTip());
      }
      idleLoop();
    }, 6000 + Math.random() * 7000);
  }

  window.Mani = M;
})();
