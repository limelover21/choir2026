/* 찬양대회 공통 코드 — 심사위원 화면(index.html)과 무대·관리 화면(admin.html)이 함께 씁니다. */
const CRIT = [
  ["music", "음악적 완성도", 25, "음정, 박자, 화음의 조화", '<path d="M9 17V5l10-2v12" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="15" r="3"/>'],
  ["delivery", "찬양의 전달력", 25, "가사 전달, 표현력, 감동", '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4" fill="none" stroke="currentColor" stroke-width="2"/>'],
  ["teamwork", "팀워크 및 참여도", 20, "전체의 조화, 적극적인 참여", '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6zM12 20c0-4 2-6 4-6 3 0 6 2 6 6z"/>'],
  ["stage", "준비도 및 무대 완성도", 20, "연습 정도, 구성, 진행의 완성도", '<path d="M12 2l3 7 7 .6-5.4 4.6 1.7 7L12 17.5 5.7 21.2l1.7-7L2 9.6 9 9z"/>'],
  ["theme", "성탄 주제 적합성", 10, "예수님의 탄생과 성탄 의미의 표현", '<path d="M10 2h4v6h6v4h-6v10h-4V12H4V8h6z"/>'],
];
const MAXS = Object.fromEntries(CRIT.map(c => [c[0], c[2]]));
/* 등급제: 1~5등급 → 배점의 1/5 씩 (25점: 5·10·15·20·25 / 20점: 4·8·12·16·20 / 10점: 2·4·6·8·10) */
const GRADES = { 1: "매우 미흡", 2: "미흡", 3: "보통", 4: "우수", 5: "매우 우수" };
const gpts = (k, g) => g * MAXS[k] / 5;
const gradeOf = (k, v) => { const g = Number(v) / (MAXS[k] / 5); return Number.isInteger(g) && g >= 1 && g <= 5 ? g : null; };
const CNAME = Object.fromEntries(CRIT.map(c => [c[0], c[1]]));
const icon = i => `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">${CRIT[i][4]}</svg>`;
const PRIZES = { first: "20만원", second: "10만원", ai: "5만원" };

const $ = id => document.getElementById(id);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const f2 = v => (Math.round(v * 100) / 100).toFixed(2);
const total = s => CRIT.reduce((a, [k]) => a + Number(s[k] || 0), 0);
const fmt = v => (Number.isInteger(Number(v)) ? String(Number(v)) : Number(v).toFixed(1));

/* ── 체험 모드: config.js 에 Supabase 주소가 아직 없을 때만 동작 (연결하면 자동으로 꺼짐) ──
   관리자 코드 DEMO, 심사위원 코드 111111(1번 기관) ~ 666666(6번 기관). 이 PC 브라우저에만 저장. */
const TRIAL = (() => { const u = (window.CC_CONFIG || {}).SUPABASE_URL || ""; return !u || u.includes("여기에"); })(); // Supabase 연결 전이면 어디서 열든 체험 모드
const TRIAL_KEY = "cc-trial-db";
function trialApi(fn, a) {
  const T0 = ["주일학교", "중고나라", "청년회", "한나", "바나바", "뵈뵈"];
  let saved = null; try { saved = JSON.parse(localStorage.getItem(TRIAL_KEY) || "null"); } catch (e) { saved = window.__ccTrial || null; }
  let db = saved || { teams: T0, tie: ["music", "delivery", "teamwork", "stage", "theme"], ai: null, closed: false, scores: [] };
  const codes = [0, 1, 2, 3, 4, 5].map(i => String(i + 1).repeat(6));
  const save = () => { window.__ccTrial = db; try { localStorage.setItem(TRIAL_KEY, JSON.stringify(db)); } catch (e) {} };
  const fail = m => { throw new Error(m); };
  const admin = () => { if (String(a.p_admin || "").trim().toUpperCase() !== "DEMO") fail("체험 모드 관리자 코드는 DEMO 입니다"); };
  const full = () => ({ teams: db.teams, tie: db.tie, ai: db.ai, closed: db.closed, judges: codes.map((code, idx) => ({ idx, code })), scores: db.scores });
  const judge = () => { const j = codes.indexOf(String(a.p_code || "").trim()); if (j < 0) fail("체험 모드 심사위원 코드는 111111 ~ 666666 입니다"); return j; };
  const jview = j => ({ judge: j, teams: db.teams, closed: db.closed, scores: db.scores.filter(x => x.judge === j).map(({ judge, ...r }) => r) });
  const r = (lo, hi) => Math.round(lo + Math.random() * (hi - lo));
  switch (fn) {
    case "judge_login": return jview(judge());
    case "judge_submit": { const j = judge(), t = +a.p_team;
      if (db.closed) fail("심사가 마감되었습니다"); if (t === j) fail("본인 기관은 심사할 수 없습니다");
      const v = { music: +a.p_music, delivery: +a.p_delivery, teamwork: +a.p_teamwork, stage: +a.p_stage, theme: +a.p_theme };
      if (!(v.music <= 25 && v.delivery <= 25 && v.teamwork <= 20 && v.stage <= 20 && v.theme <= 10) || Object.values(v).some(x => !(x >= 0))) fail("배점을 넘는 점수가 있습니다");
      if (db.scores.some(x => x.judge === j && x.team === t)) fail("이미 제출한 심사표입니다. 수정은 집계 담당자에게 요청하세요");
      db.scores.push({ judge: j, team: t, ...v, submitted_at: new Date().toISOString() }); save(); return jview(j); }
    case "admin_get": admin(); return full();
    case "admin_save_settings": admin(); if ((a.p_teams || []).length !== 6) fail("기관은 6개여야 합니다"); db.teams = a.p_teams; db.tie = a.p_tie; save(); return full();
    case "admin_set_ai": admin(); db.ai = a.p_ai; save(); return full();
    case "admin_set_closed": admin(); db.closed = !!a.p_closed; save(); return full();
    case "admin_reopen": admin(); db.scores = db.scores.filter(x => !(x.judge === +a.p_judge && x.team === +a.p_team)); save(); return full();
    case "admin_demo": admin();
      for (let j = 0; j < 6; j++) for (let t = 0; t < 6; t++) if (j !== t && !db.scores.some(x => x.judge === j && x.team === t))
        db.scores.push({ judge: j, team: t, music: 5 * r(3, 5), delivery: 5 * r(3, 5), teamwork: 4 * r(3, 5), stage: 4 * r(3, 5), theme: 2 * r(3, 5), submitted_at: new Date().toISOString() });
      save(); return full();
    case "admin_reset": admin(); db.scores = []; db.ai = null; db.closed = false; save(); return full();
  }
  fail("알 수 없는 요청입니다");
}
if (TRIAL) addEventListener("DOMContentLoaded", () => {
  const b = document.createElement("div");
  b.style.cssText = "position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:99;background:#c8102e;color:#fff;padding:6px 16px;border-radius:999px;font:600 13px/1.4 'Noto Sans KR',sans-serif;box-shadow:0 4px 12px #0003;pointer-events:none";
  b.style.whiteSpace = "nowrap"; b.textContent = innerWidth < 640 ? "체험 모드 · 실제 행사 아님" : "체험 모드 · 관리자 DEMO · 심사위원 111111~666666 · 이 PC에만 저장(실제 행사 아님)";
  document.body.appendChild(b);
});

/* Supabase 함수 호출 (config.js 의 주소·키 사용) */
async function api(fn, args) {
  const cfg = window.CC_CONFIG || {};
  if (!cfg.SUPABASE_URL || cfg.SUPABASE_URL.includes("여기에")) {
    if (TRIAL) return trialApi(fn, args || {});
    throw new Error("config.js 에 Supabase 주소와 키를 먼저 넣어 주세요");
  }
  let res;
  try {
    res = await fetch(`${cfg.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: Object.assign({ "Content-Type": "application/json", apikey: cfg.SUPABASE_ANON_KEY.trim() },
        cfg.SUPABASE_ANON_KEY.trim().startsWith("eyJ") ? { Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY.trim()}` } : {}), // 새 키(sb_publishable_)는 apikey 헤더만
      body: JSON.stringify(args || {}),
    });
  } catch (e) { throw new Error("인터넷 연결을 확인해 주세요"); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error((body && body.message) || `서버 오류 (${res.status})`);
  return body;
}

let toastTimer;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 3000); }
function ask(msg, okText, onOk) {
  $("dlg-msg").textContent = msg; $("dlg-ok").textContent = okText || "확인";
  $("dlg").classList.add("on"); $("dlg-ok").focus();
  $("dlg-ok").onclick = () => { $("dlg").classList.remove("on"); onOk(); };
  $("dlg-no").onclick = () => $("dlg").classList.remove("on");
}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} },
};

/* 순위 계산: 평균 총점 → 동점 기준 항목 평균 순 */
function tally(teams, scores, tie) {
  const r = teams.map((name, t) => {
    const ss = scores.filter(s => s.team === t);
    const avg = {}; for (const [k] of CRIT) avg[k] = ss.length ? ss.reduce((a, s) => a + Number(s[k]), 0) / ss.length : 0;
    return { t, name, n: ss.length, avg, total: ss.length ? ss.reduce((a, s) => a + total(s), 0) / ss.length : 0, each: ss.map(total) };
  });
  const key = x => [x.total, ...tie.map(k => x.avg[k])];
  const cmp = (a, b) => { const A = key(a), B = key(b); for (let i = 0; i < A.length; i++) { const d = B[i] - A[i]; if (Math.abs(d) > 1e-9) return d; } return 0; };
  r.sort(cmp);
  r.forEach((x, i) => { x.rank = i && cmp(r[i - 1], x) === 0 ? r[i - 1].rank : i + 1; });
  r.forEach(x => { x.joint = r.filter(y => y.rank === x.rank).length > 1; x.byTie = !x.joint && r.some(y => y !== x && Math.abs(y.total - x.total) < 1e-9); });
  return r;
}

/* 밤하늘 머리: 꼬마전구 줄, 포인세티아, 종, 눈송이, 빨간 리본 */
const POINSETTIA = (x, y, r) => `<g transform="translate(${x} ${y})">${Array.from({ length: 6 }, (_, i) => `<path d="M0 0 Q${r * .35} ${-r * .55} 0 ${-r} Q${-r * .35} ${-r * .55} 0 0Z" fill="${i % 2 ? "#d81b3a" : "#b5102b"}" transform="rotate(${i * 60})"/>`).join("")}${Array.from({ length: 6 }, (_, i) => `<path d="M0 0 Q${r * .25} ${-r * .4} 0 ${-r * .7} Q${-r * .25} ${-r * .4} 0 0Z" fill="#e8334f" transform="rotate(${i * 60 + 30})"/>`).join("")}<circle r="${r * .14}" fill="#f2c14e"/></g>`;
const FLAKE = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9">${[0, 60, 120].map(a => `<path d="M0 -10V10M-4 -7l4 3 4-3M-4 7l4-3 4 3" transform="rotate(${a})" fill="none"/>`).join("")}</g>`;
const HERO_TOP = `
<svg class="top" viewBox="0 0 1000 190" role="img" aria-label="동래언약교회 성탄절 특별행사">
 <defs><linearGradient id="rib" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0263f"/><stop offset="1" stop-color="#a30d26"/></linearGradient>
  <radialGradient id="bulb"><stop offset="0" stop-color="#fff8d6"/><stop offset=".5" stop-color="#ffd36b"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient>
  <linearGradient id="bell" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#c98a12"/></linearGradient></defs>
 <path d="M0 14 Q250 60 500 22 T1000 14" fill="none" stroke="#2b3b2a" stroke-width="2"/>
 ${Array.from({ length: 21 }, (_, i) => { const x = i * 50 + 0; const t = x / 1000; const y = t < .5 ? 14 + Math.sin(t * 2 * Math.PI) * 26 : 22 + Math.sin((t - .5) * 2 * Math.PI) * -8 + 0; return `<circle cx="${x}" cy="${y + 4}" r="11" fill="url(#bulb)"/><circle cx="${x}" cy="${y + 4}" r="3.5" fill="#fff3c4"/>`; }).join("")}
 ${[[160, 70, .9], [860, 80, 1], [300, 120, .6], [700, 130, .7], [70, 150, .7], [940, 160, .6]].map(f => FLAKE(...f)).join("")}
 <g transform="translate(40 18)"><path d="M0 -20 L-8 40 M14 -20 L60 30" stroke="#1f6b3d" stroke-width="10" stroke-linecap="round"/></g>
 ${POINSETTIA(40, 40, 34)}${POINSETTIA(95, 22, 22)}${POINSETTIA(960, 38, 34)}${POINSETTIA(905, 20, 22)}
 <g transform="translate(120 70) rotate(-12)"><path d="M0 -22 C16 -22 18 -4 20 14 L26 22 H-26 L-20 14 C-18 -4 -16 -22 0 -22Z" fill="url(#bell)"/><circle cy="26" r="5" fill="#c98a12"/><path d="M-14 -24 q14 -14 28 0" fill="none" stroke="#c8102e" stroke-width="5"/></g>
 <g transform="translate(500 60)"><path d="M-8 -30 h16 v-10 l-8 -10 -8 10z M-1 -62 h2 v-10 h-2z M-5 -68 h10 v2 h-10z" fill="#fff" opacity=".95"/></g>
 <path d="M300 60 L268 60 L280 80 L268 100 L300 100Z M700 60 L732 60 L720 80 L732 100 L700 100Z" fill="#8d0b20"/>
 <path d="M290 52 Q500 30 710 52 L710 104 Q500 84 290 104Z" fill="url(#rib)"/>
 <path d="M290 52 Q500 30 710 52" fill="none" stroke="#f6c453" stroke-width="2.5"/>
 <text x="500" y="84" text-anchor="middle" font-family="Jua, sans-serif" font-size="30" fill="#fff">동래언약교회 성탄절 특별행사</text>
</svg>`;
/* 기관 아이콘 (포스터 순서: 새싹·책·음표·튤립·악수·꽃) */
const TEAM_ICONS = [
  '<path d="M12 22V12" stroke="#2f8a3e" stroke-width="2.4"/><path d="M12 13C12 7 7 5 3 6c0 5 4 8 9 7zM12 11c0-5 4-7 9-6 0 5-4 7-9 6z" fill="#3fa34d"/>',
  '<path d="M2 5c4-1 7 0 10 2v14c-3-2-6-3-10-2zM22 5c-4-1-7 0-10 2v14c3-2 6-3 10-2z" fill="#f4e3c3" stroke="#8a5a2b" stroke-width="1.6"/><path d="M5 9h4M5 12h4M15 9h4M15 12h4" stroke="#c98a12" stroke-width="1.4"/>',
  '<path d="M9 18V5l11-2v13" fill="none" stroke="#c8102e" stroke-width="2.4"/><circle cx="6.5" cy="18" r="3.2" fill="#c8102e"/><circle cx="17.5" cy="16" r="3.2" fill="#c8102e"/>',
  '<path d="M12 22v-8" stroke="#2f8a3e" stroke-width="2.2"/><path d="M12 18c-3-3-6-2-7-1 2 2 5 2 7 1z" fill="#3fa34d"/><path d="M6 4l3 3 3-4 3 4 3-3v5a6 6 0 0 1-12 0z" fill="#e8334f"/>',
  '<path d="M2 11l4-4 5 2 4-3 7 5-4 5-6-1-3 2-4-2z" fill="#f2b36d" stroke="#a5652a" stroke-width="1.3"/><path d="M9 12l3 2 3-2" fill="none" stroke="#a5652a" stroke-width="1.3"/>',
  '<g fill="#ef5b7a">' + [0, 72, 144, 216, 288].map(a => `<ellipse cx="12" cy="6.5" rx="3.6" ry="5" transform="rotate(${a} 12 12)"/>`).join("") + '</g><circle cx="12" cy="12" r="3" fill="#f2c14e"/>',
];
const teamIcon = (i, size = 40) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${TEAM_ICONS[i % 6]}</svg>`;
const BOW = `<svg class="bow" viewBox="0 0 80 44" aria-hidden="true"><path d="M40 20 C22 2 4 4 6 18 C8 30 26 28 40 20Z M40 20 C58 2 76 4 74 18 C72 30 54 28 40 20Z" fill="#d81b3a"/><path d="M40 22 L28 42 L34 42 L40 30 L46 42 L52 42Z" fill="#b5102b"/><ellipse cx="40" cy="20" rx="7" ry="6" fill="#b5102b"/><path d="M14 12 q8 0 16 6 M66 12 q-8 0 -16 6" stroke="#ff6b82" stroke-width="2" fill="none"/></svg>`;
const EVENT_INFO = `<div class="when"><span><b>일시</b> 12월 25일(금) 성탄절 오전 10시 30분</span><span><b>장소</b> 교회당</span></div>`;

const VILLAGE = `
<svg class="village" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
 <defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf8ef" stop-opacity="0"/><stop offset="1" stop-color="#e8f0f5"/></linearGradient>
  <symbol id="tree" viewBox="0 0 60 100"><rect x="26" y="82" width="8" height="14" fill="#6b4a2a"/>
   <path d="M30 0 L56 40 H44 L60 64 H46 L60 86 H0 L14 64 H0 L16 40 H4 Z" fill="#1f6b3d"/>
   <path d="M30 0 L42 18 Q30 24 18 18 Z M16 40 Q30 48 44 40 L48 46 Q30 54 12 46 Z M14 64 Q30 72 46 64 L50 70 Q30 78 10 70 Z" fill="#fff"/></symbol>
  <symbol id="house" viewBox="0 0 80 70"><rect x="8" y="28" width="64" height="42" fill="#c98b5a"/><path d="M0 32 L40 4 L80 32 Z" fill="#7a3b2e"/><path d="M0 32 L40 4 L80 32 L74 34 L40 10 L6 34 Z" fill="#fff"/>
   <rect x="18" y="40" width="14" height="12" fill="#ffd774"/><rect x="48" y="40" width="14" height="12" fill="#ffd774"/><rect x="34" y="52" width="12" height="18" fill="#5a2e1e"/></symbol>
 </defs>
 <rect width="1200" height="200" fill="url(#sky)"/>
 <path d="M0 150 Q200 110 400 140 T800 130 T1200 140 V200 H0Z" fill="#dce8ef"/>
 <use href="#tree" x="20" y="70" width="60" height="100"/><use href="#tree" x="80" y="95" width="45" height="75"/><use href="#tree" x="1110" y="70" width="60" height="100"/><use href="#tree" x="1070" y="100" width="42" height="70"/>
 <use href="#house" x="150" y="105" width="90" height="78"/><use href="#house" x="950" y="110" width="84" height="72"/>
 <g transform="translate(300 40)"><rect x="40" y="70" width="90" height="80" fill="#e9d3b0"/><path d="M30 76 L85 30 L140 76 Z" fill="#8d2f24"/><path d="M30 76 L85 30 L140 76 L132 78 L85 38 L38 78Z" fill="#fff"/>
  <rect x="70" y="0" width="30" height="50" fill="#e9d3b0"/><path d="M64 4 L85 -18 L106 4Z" fill="#8d2f24"/><rect x="83" y="-44" width="4" height="28" fill="#e5a823"/><rect x="75" y="-36" width="20" height="4" fill="#e5a823"/>
  <rect x="78" y="14" width="14" height="20" rx="7" fill="#ffd774"/><rect x="54" y="92" width="16" height="24" rx="8" fill="#ffd774"/><rect x="100" y="92" width="16" height="24" rx="8" fill="#ffd774"/><rect x="74" y="118" width="22" height="32" rx="11" fill="#5a2e1e"/></g>
 <g transform="translate(560 60)"><path d="M0 110 L60 50 L120 110 Z" fill="#6b4a2a"/><path d="M0 110 L60 50 L120 110 L112 112 L60 60 L8 112Z" fill="#fff"/><rect x="14" y="108" width="92" height="40" fill="#3a2414"/>
  <ellipse cx="60" cy="140" rx="18" ry="6" fill="#ffe7a1"/><circle cx="60" cy="134" r="6" fill="#fff6d6"/><path d="M34 148 q-4 -26 8 -30 q10 2 8 30z M86 148 q4 -26 -8 -30 q-10 2 -8 30z" fill="#1d1410"/>
  <path d="M60 10 l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4z" fill="#e5a823"/><path d="M60 46 L60 30" stroke="#e5a823" stroke-width="2" opacity=".6"/></g>
 <use href="#house" x="740" y="112" width="80" height="70"/><use href="#tree" x="860" y="85" width="54" height="90"/><use href="#tree" x="250" y="110" width="40" height="66"/><use href="#tree" x="690" y="110" width="40" height="66"/>
 <path d="M0 176 Q300 160 600 172 T1200 170 V200 H0Z" fill="#fff"/>
</svg>`;

function decorate() {
  const h = $("hero-top"); if (h) h.innerHTML = HERO_TOP;
  const w = $("when"); if (w) w.innerHTML = EVENT_INFO;
  const v = $("village"); if (v) v.outerHTML = VILLAGE;
  const s = $("snow"); if (!s) return;
  const n = window.innerWidth < 600 ? 28 : 55;
  s.innerHTML = Array.from({ length: n }, () => {
    const size = 2 + Math.random() * 5;
    return `<i style="left:${Math.random() * 100}%;width:${size}px;height:${size}px;opacity:${0.5 + Math.random() * 0.5};--dx:${(Math.random() * 80 - 40).toFixed(0)}px;animation-duration:${(8 + Math.random() * 10).toFixed(1)}s;animation-delay:-${(Math.random() * 18).toFixed(1)}s"></i>`;
  }).join("");
}

