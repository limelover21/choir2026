/* 무대 화면 꾸미기 · 배경음악 — admin.html 에서 씁니다.
   행사마다 바꿀 수 있게: 행사 이름·표어·일시·장소·말씀·디자인·움직이는 꾸미기·글자체·음악.
   설정과 음악 파일은 이 노트북 브라우저에만 저장됩니다 (인터넷에 올라가지 않음). */
(() => {
const LOOK_KEY = "cc-look";
const DEF = {
  preset: "성탄", top: "동래언약교회 성탄절 특별행사", t1: "기관별 ", t2: "찬양", t3: "대회",
  motto: "한마음으로 찬양하는 성탄의 기쁨", date: "12월 25일(금) 성탄절 오전 10시 30분", place: "교회당", pill: "12월 25일 성탄절",
  verse: "지극히 높은 곳에서는 하나님께 영광이요 땅에서는 하나님이 기뻐하신 사람들 중에 평화로다", ref: "누가복음 2장 14절",
  sub: "여섯 기관이 준비한 특별한 찬양으로 예수님의 탄생을 함께 기뻐합니다",
  memTab: "추억 사진", memTitle: "지난 성탄 찬양의 추억", newsTab: "네덜란드 소식",
  theme: "성탄", fx: "눈", font: "Jua",
};
const PRESETS = {
  "성탄": { ...DEF },
  "추수": { preset: "추수", date: "", place: "교회당", top: "동래언약교회 추수감사절", t1: "추수", t2: "감사", t3: "절", motto: "한 해의 열매를 주신 하나님께 감사", pill: "추수감사절",
    verse: "범사에 감사하라 이것이 그리스도 예수 안에서 너희를 향하신 하나님의 뜻이니라", ref: "데살로니가전서 5장 18절",
    sub: "한 해 동안 베풀어 주신 은혜를 함께 감사합니다", memTab: "감사의 추억", memTitle: "올 한 해 감사의 순간들", theme: "추수", fx: "낙엽" },
  "부활": { preset: "부활", date: "", place: "교회당", top: "동래언약교회 부활절", t1: "부활절 ", t2: "찬양", t3: "예배", motto: "다시 사신 주님을 찬양합니다", pill: "부활절",
    verse: "그가 여기 계시지 않고 그가 말씀하시던 대로 살아나셨느니라", ref: "마태복음 28장 6절",
    sub: "살아나신 예수님을 온 성도가 함께 기뻐합니다", memTab: "추억 사진", memTitle: "부활의 기쁨을 함께한 순간들", theme: "봄", fx: "꽃잎" },
  "교회": { preset: "교회", date: "", place: "교회당", top: "동래언약교회", t1: "온 교회 ", t2: "가족", t3: " 축제", motto: "함께 모여 기뻐하는 날", pill: "환영합니다",
    verse: "보라 형제가 연합하여 동거함이 어찌 그리 선하고 아름다운고", ref: "시편 133편 1절",
    sub: "온 성도가 한 가족으로 함께하는 시간입니다", memTab: "추억 사진", memTitle: "함께한 추억", theme: "교회", fx: "빛망울" },
  "축하": { preset: "축하", date: "", place: "교회당", top: "동래언약교회", t1: "", t2: "축하", t3: "합니다", motto: "기쁜 날을 함께 축하합니다", pill: "축하합니다",
    verse: "항상 기뻐하라 쉬지 말고 기도하라 범사에 감사하라", ref: "데살로니가전서 5장 16~18절",
    sub: "함께 기뻐하고 축복하는 시간입니다", memTab: "추억 사진", memTitle: "함께한 추억", theme: "축하", fx: "색종이" },
};
const THEMES = {
  "성탄": { name: "성탄 (밤하늘·눈 마을)" },
  "추수": { name: "추수감사 (가을 들판)", v: { paper: "#fbf3e4", pine: "#7a3410", pine2: "#9a4a16", red: "#c2410c", red2: "#8a2f0a", gold: "#e0a028", gold2: "#fff0cf" },
    hero: "radial-gradient(900px 300px at 50% 0,#e8a04a,transparent 70%),linear-gradient(#7a3410,#b8602a 70%,#d98a3e)", dark: "radial-gradient(1000px 500px at 50% 0,#a8521e,transparent 70%),linear-gradient(#3a1a08,#6a3412)",
    hills: ["#d9a55a", "#c58a3e", "#a8702a"], sky: "#fbe6c4" },
  "봄": { name: "봄·부활절 (꽃 들판)", v: { paper: "#fbfaf0", pine: "#2f5d3a", pine2: "#3f7d4a", red: "#d94f78", red2: "#a8335a", gold: "#f2b134", gold2: "#fff5d6" },
    hero: "radial-gradient(900px 300px at 50% 0,#fff6c8,transparent 70%),linear-gradient(#7fbce0,#bfe2f2 70%,#e8f5e0)", dark: "radial-gradient(1000px 500px at 50% 0,#3f7d4a,transparent 70%),linear-gradient(#173524,#2c5a3a)",
    hills: ["#bfe3a8", "#9fd08a", "#7fbf6a"], sky: "#eaf6e4" },
  "교회": { name: "교회 (단정한 남색·금색)", v: { paper: "#f7f5f0", pine: "#1d3557", pine2: "#264b7a", red: "#a87a1c", red2: "#7a5810", gold: "#d4a73a", gold2: "#fbf1d8" },
    hero: "radial-gradient(900px 320px at 50% 0,#3a5a9a,transparent 70%),linear-gradient(#0f1d3a,#1d3557 70%,#2a4a7a)", dark: "radial-gradient(1000px 500px at 50% 0,#2a4a7a,transparent 70%),linear-gradient(#0b1630,#162a4f)",
    hills: ["#dfe5ee", "#cdd6e3", "#b9c5d6"], sky: "#eef2f7" },
  "축하": { name: "축하 (귀여운 파스텔)", v: { paper: "#fff8fb", pine: "#6a3d8f", pine2: "#8a55b5", red: "#ec4f86", red2: "#c0326a", gold: "#ffc24d", gold2: "#fff3d1" },
    hero: "radial-gradient(900px 300px at 50% 0,#fff,transparent 70%),linear-gradient(#ffd1e3,#ffe6c7 60%,#d9ecff)", dark: "radial-gradient(1000px 500px at 50% 0,#8a55b5,transparent 70%),linear-gradient(#2a1840,#4a2a6a)",
    hills: ["#ffd9e8", "#e7d6ff", "#cfe8ff"], sky: "#fff0f6" },
  "세련": { name: "세련 (블랙·골드)", v: { paper: "#f6f2ea", pine: "#2a2418", pine2: "#3a3224", red: "#a8863a", red2: "#7a6024", gold: "#c9a45c", gold2: "#f6ecd6" },
    hero: "radial-gradient(900px 300px at 50% 0,#4a3c22,transparent 70%),linear-gradient(#0c0c0d,#1a1814 70%,#2a2418)", dark: "radial-gradient(1000px 500px at 50% 0,#3a3020,transparent 70%),linear-gradient(#0a0a0a,#18160f)",
    hills: ["#e9e2d2", "#ddd3bd", "#cfc3a8"], sky: "#f6f2ea" },
};
const FONTS = {
  "Jua": { name: "주아체 (동글·기본)", css: "Jua" }, "Do Hyeon": { name: "도현체 (또렷)", css: "Do+Hyeon" }, "Black Han Sans": { name: "검은고딕 (굵게)", css: "Black+Han+Sans" },
  "Gowun Batang": { name: "고운바탕 (따뜻한 명조)", css: "Gowun+Batang:wght@700" }, "Nanum Myeongjo": { name: "나눔명조 (단정)", css: "Nanum+Myeongjo:wght@800" },
  "Gaegu": { name: "개구체 (손글씨)", css: "Gaegu:wght@700" }, "Nanum Pen Script": { name: "나눔손글씨 펜", css: "Nanum+Pen+Script" },
};
const FX = { "없음": "없음", "눈": "❄️ 눈 내리기", "낙엽": "🍂 낙엽", "꽃잎": "🌸 꽃잎", "하트": "💗 하트", "반짝이": "✨ 반짝반짝", "빛망울": "🟡 빛망울", "색종이": "🎉 색종이" };

let L = load();
function load() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(LOOK_KEY) || "{}")); } catch (e) { return { ...DEF }; } }
function save() { try { localStorage.setItem(LOOK_KEY, JSON.stringify(L)); } catch (e) {} }
const e = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ── 머리 그림: 성탄이 아니면 테마 장식 + 리본 ── */
function genericTop(th, txt) {
  const T = THEMES[th], c = T.v, ff = `'${L.font}', Jua, sans-serif`;
  const orn = {
    "추수": (x, s) => `<g transform="translate(${x} 70) scale(${s})">${[0, 1, 2, 3, 4].map(i => `<ellipse cx="${-30 + i * 15}" cy="${(i % 2) * 8}" rx="18" ry="8" fill="${["#c2410c", "#d97706", "#a16207", "#9a3412", "#e0a028"][i]}" transform="rotate(${-40 + i * 20} ${-30 + i * 15} 0)"/>`).join("")}<circle cx="0" cy="28" r="20" fill="#e07a1f"/><path d="M0 8 v-10" stroke="#5a3a1a" stroke-width="4"/><g fill="#7a3fa0">${[[-30, 24], [-22, 36], [-38, 36], [-30, 48]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="7"/>`).join("")}</g></g>`,
    "봄": (x, s) => `<g transform="translate(${x} 66) scale(${s})">${[[-34, 0, "#ff9ab8"], [0, -14, "#fff"], [32, 4, "#ffd36b"], [-10, 26, "#c9a0ff"]].map(([a, b, col]) => `<g transform="translate(${a} ${b})">${[0, 72, 144, 216, 288].map(r => `<ellipse cx="0" cy="-10" rx="7" ry="11" fill="${col}" transform="rotate(${r})"/>`).join("")}<circle r="5" fill="#f2b134"/></g>`).join("")}</g>`,
    "교회": (x, s) => `<g transform="translate(${x} 66) scale(${s})"><circle r="40" fill="#fff6d6" opacity=".18"/><rect x="-5" y="-38" width="10" height="70" fill="#f6e3a8"/><rect x="-24" y="-20" width="48" height="10" fill="#f6e3a8"/></g>`,
    "축하": (x, s) => `<g transform="translate(${x} 70) scale(${s})">${[[-26, -6, "#ff7aa2"], [0, -20, "#7ec8ff"], [26, -4, "#ffd36b"]].map(([a, b, col]) => `<ellipse cx="${a}" cy="${b}" rx="16" ry="20" fill="${col}"/><path d="M${a} ${b + 20} q4 20 -2 40" stroke="#fff" stroke-width="1.5" fill="none"/>`).join("")}</g>`,
    "세련": (x, s) => `<g transform="translate(${x} 70) scale(${s})" stroke="#c9a45c" stroke-width="2" fill="none"><path d="M-50 0 H-12 M12 0 H50"/><rect x="-7" y="-7" width="14" height="14" transform="rotate(45)" fill="#c9a45c"/></g>`,
  }[th];
  return `<svg class="top" viewBox="0 0 1000 190" role="img" aria-label="${e(txt)}">
  <defs><linearGradient id="ribg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.red}"/><stop offset="1" stop-color="${c.red2}"/></linearGradient></defs>
  ${orn(90, 1.3)}${orn(910, 1.3)}${orn(230, .8)}${orn(770, .8)}
  <path d="M300 60 L268 60 L280 80 L268 100 L300 100Z M700 60 L732 60 L720 80 L732 100 L700 100Z" fill="${c.red2}"/>
  <path d="M290 52 Q500 30 710 52 L710 104 Q500 84 290 104Z" fill="url(#ribg)"/>
  <path d="M290 52 Q500 30 710 52" fill="none" stroke="${c.gold}" stroke-width="2.5"/>
  <text x="500" y="84" text-anchor="middle" font-family="${ff}" font-size="30" fill="#fff">${e(txt)}</text></svg>`;
}
function genericBottom(th) {
  const T = THEMES[th], [h1, h2, h3] = T.hills, c = T.v;
  const tree = (x, y, s, col) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="0" width="8" height="26" fill="#7a5a3a"/><circle cx="0" cy="-8" r="22" fill="${col}"/></g>`;
  const tcol = th === "추수" ? ["#d97706", "#c2410c", "#a16207"] : th === "봄" ? ["#7fbf6a", "#ffb3c9", "#9fd08a"] : th === "축하" ? ["#ffb3c9", "#c9a0ff", "#9fd0ff"] : ["#8aa07a", "#6f8a62", "#a3b38f"];
  return `<svg class="village" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <rect width="1200" height="200" fill="${T.sky}" opacity=".0"/>
  <path d="M0 140 Q200 100 420 132 T820 120 T1200 132 V200 H0Z" fill="${h1}"/>
  ${tree(60, 120, 1.2, tcol[0])}${tree(120, 134, .9, tcol[1])}${tree(1120, 118, 1.2, tcol[2])}${tree(1060, 132, .9, tcol[0])}${tree(300, 128, .8, tcol[1])}${tree(880, 126, .9, tcol[2])}
  <g transform="translate(560 54)"><rect x="10" y="60" width="70" height="66" fill="#f4ead8"/><path d="M0 64 L45 26 L90 64Z" fill="${c.red2}"/><rect x="33" y="0" width="24" height="40" fill="#f4ead8"/><path d="M28 4 L45 -14 L62 4Z" fill="${c.red2}"/>
   <rect x="43" y="-34" width="4" height="22" fill="${c.gold}"/><rect x="37" y="-28" width="16" height="4" fill="${c.gold}"/><rect x="37" y="92" width="16" height="34" rx="8" fill="#5a3a24"/><rect x="18" y="76" width="12" height="16" rx="6" fill="#ffd774"/><rect x="60" y="76" width="12" height="16" rx="6" fill="#ffd774"/></g>
  <path d="M0 168 Q300 150 600 164 T1200 160 V200 H0Z" fill="${h2}"/>
  <path d="M0 186 Q400 176 800 186 T1200 184 V200 H0Z" fill="${h3}"/></svg>`;
}

/* ── 움직이는 꾸미기 (CSS) ── */
function particles() {
  const s = document.getElementById("snow"); if (!s) return;
  const k = L.fx; s.className = "fx-" + k; if (k === "없음") { s.innerHTML = ""; return; }
  const n = (innerWidth < 600 ? .5 : 1) * ({ "눈": 55, "낙엽": 26, "꽃잎": 34, "하트": 24, "반짝이": 40, "빛망울": 18, "색종이": 50 }[k] || 30);
  const R = Math.random, cols = { "낙엽": ["#c2410c", "#d97706", "#a16207", "#9a3412", "#e0a028"], "꽃잎": ["#ffc4d6", "#ffd9e4", "#fff0f4", "#ffb3c9"], "하트": ["#ff7aa2", "#ff4d6d", "#ffb3c6"], "색종이": ["#ff5d8f", "#ffc24d", "#7ec8ff", "#8ad98a", "#c9a0ff"] }[k];
  s.innerHTML = Array.from({ length: Math.round(n) }, () => {
    const size = k === "눈" ? 2 + R() * 5 : k === "빛망울" ? 60 + R() * 120 : k === "반짝이" ? 10 + R() * 18 : k === "색종이" ? 7 + R() * 6 : 12 + R() * 14;
    const col = cols ? cols[Math.floor(R() * cols.length)] : "";
    const pos = k === "반짝이" ? `top:${R() * 100}%;` : k === "빛망울" ? `top:${R() * 100}%;` : "";
    return `<i style="${pos}left:${R() * 100}%;font-size:${size}px;width:${size}px;height:${k === "색종이" ? size * .5 : size}px;${col ? `--c:${col};` : ""}opacity:${0.5 + R() * 0.5};--dx:${(R() * 160 - 80).toFixed(0)}px;animation-duration:${(k === "반짝이" ? 2 + R() * 3 : k === "빛망울" ? 14 + R() * 14 : 8 + R() * 10).toFixed(1)}s;animation-delay:-${(R() * 18).toFixed(1)}s">${k === "하트" ? "♥" : ""}</i>`;
  }).join("");
}

/* ── 글자체·색 ── */
const JUA_SEL = "h1,h2,h3,.jua,.motto span,.hero .pill,.card>.head,.cv-sub,.mem-title span,.lt-head b,.orn .nm,.big-msg,.aw .lbl,.aw .who,.aw .cover,.rank,.sum b,.welcome .name";
function css() {
  let el = document.getElementById("look-css"); if (!el) { el = document.createElement("style"); el.id = "look-css"; document.head.appendChild(el); }
  const T = THEMES[L.theme] || THEMES["성탄"], v = T.v;
  let out = "";
  if (v) out += `:root{--paper:${v.paper};--pine:${v.pine};--pine2:${v.pine2};--red:${v.red};--red2:${v.red2};--gold:${v.gold};--gold2:${v.gold2}}
.hero{background:${T.hero}}body.mem,body.news{background:${T.dark}}
.motto span,.mem-title span{background:linear-gradient(var(--red),var(--red2))}
.hero h1{color:var(--pine)}.foot{background:${T.hills[2]}33}
body{background:linear-gradient(${v.paper},var(--paper) 30%,${v.paper})}
.orn{border-color:var(--gold)}.pano figure::before{background:linear-gradient(var(--red),var(--red2))}
.aw.first{background:linear-gradient(150deg,var(--red),var(--red2))}.aw.second{background:linear-gradient(150deg,var(--pine2),var(--pine))}`;
  if (L.font && L.font !== "Jua") out += `${JUA_SEL}{font-family:"${L.font}","Jua","Noto Sans KR",sans-serif!important}`;
  el.textContent = out;
  if (L.font && L.font !== "Jua" && FONTS[L.font] && !document.getElementById("look-font")) {
    const lk = document.createElement("link"); lk.id = "look-font"; lk.rel = "stylesheet"; lk.href = `https://fonts.googleapis.com/css2?family=${FONTS[L.font].css}&display=swap`; document.head.appendChild(lk);
  } else if (document.getElementById("look-font") && !document.getElementById("look-font").href.includes(FONTS[L.font]?.css || "@@")) {
    document.getElementById("look-font").href = `https://fonts.googleapis.com/css2?family=${(FONTS[L.font] || FONTS.Jua).css}&display=swap`;
  }
}

/* ── 화면에 반영 ── */
function apply() {
  const q = s => document.querySelector(s), xmas = L.theme === "성탄";
  document.title = `${(L.t1 + L.t2 + L.t3).trim() || "행사"} 무대 화면`;
  const h1 = q(".hero h1"); if (h1) h1.innerHTML = `${e(L.t1)}<em>${e(L.t2)}</em>${e(L.t3)}`;
  const m = q(".motto span"); if (m) { m.textContent = L.motto; m.parentElement.hidden = !L.motto; }
  const top = document.querySelector(".hero .sky > div, #hero-top");
  const ht = document.getElementById("hero-top");
  if (ht) ht.innerHTML = xmas ? HERO_TOP.replace("동래언약교회 성탄절 특별행사", e(L.top)).replace(/font-family="Jua, sans-serif"/, `font-family="'${L.font}', Jua, sans-serif"`) : genericTop(L.theme, L.top);
  const vil = q("svg.village"); if (vil) vil.outerHTML = xmas ? VILLAGE : genericBottom(L.theme);
  const when = (L.date ? `<span><b>일시</b> ${e(L.date)}</span>` : "") + (L.place ? `<span><b>장소</b> ${e(L.place)}</span>` : "");
  document.querySelectorAll(".when").forEach(w => { w.innerHTML = when; w.hidden = !L.date && !L.place; });
  const vc = q(".verse.cv"); if (vc) { vc.innerHTML = L.verse ? `“${e(L.verse)}”<small>${e(L.ref)}</small>` : ""; vc.hidden = !L.verse; }
  const cs = q(".cv-sub"); if (cs) cs.textContent = L.sub;
  const ft = q(".foot"); if (ft) ft.innerHTML = [L.verse ? `“${e(L.verse)}” (${e(L.ref)})` : "", [L.date, L.place].filter(Boolean).map(e).join(" · ")].filter(Boolean).join("<br>");
  const mt = q("#memories .mem-title span"); if (mt) mt.textContent = L.memTitle;
  const nm = q('nav a[data-t="memories"]'); if (nm) nm.textContent = L.memTab;
  const nn = q('nav a[data-t="news"]'); if (nn) nn.textContent = L.newsTab;
  document.body.classList.toggle("not-xmas", !xmas);
  css(); particles();
}

/* ── 설정 화면 (관리: 설정 맨 위) ── */
const FIELDS = [["top", "맨 위 리본 문구"], ["t1", "제목 앞부분"], ["t2", "제목 강조 (색 글씨)"], ["t3", "제목 뒷부분"], ["motto", "표어 (빨간 띠)"], ["pill", "표지 알약 문구"],
  ["date", "일시 (예: 11월 16일(주일) 오전 11시)"], ["place", "장소"], ["verse", "말씀 구절"], ["ref", "말씀 출처"], ["sub", "표지 아래 문구"], ["memTab", "‘추억 사진’ 탭 이름"], ["memTitle", "추억 화면 제목"], ["newsTab", "‘소식’ 탭 이름"]];
function panel() {
  const host = document.getElementById("lookset"); if (!host) return;
  host.innerHTML = `
  <p class="lead">행사가 바뀌면 여기만 고치면 됩니다. <b>버튼 하나로 행사에 맞게</b> 바꾸고, 글자는 아래 칸에서 고치세요. 이 노트북에만 저장됩니다.</p>
  <div class="lk-pre">${Object.entries({ "성탄": "🎄 성탄 찬양대회", "추수": "🍂 추수감사절", "부활": "🌸 부활절", "교회": "⛪ 교회 행사", "축하": "🎉 축하 잔치" }).map(([k, v]) => `<button type="button" data-lkp="${k}" class="${L.preset === k ? "on" : ""}">${v}</button>`).join("")}</div>
  <div class="lk-grid">
    <label>디자인<select data-lk="theme">${Object.entries(THEMES).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
    <label>움직이는 꾸미기<select data-lk="fx">${Object.entries(FX).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
    <label>제목 글자체<select data-lk="font">${Object.entries(FONTS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join("")}</select></label>
    ${FIELDS.map(([k, n]) => `<label class="${k === "verse" || k === "sub" ? "wide" : ""}">${n}<input data-lk="${k}" maxlength="${k === "verse" ? 120 : 60}"></label>`).join("")}
  </div>
  <div class="tools"><button type="button" id="lk-exp">설정 파일로 저장 (다른 노트북용)</button><label class="btn" for="lk-imp" style="display:inline-flex;align-items:center">설정 파일 불러오기</label><input type="file" id="lk-imp" accept=".json" hidden><button type="button" id="lk-def">처음 설정으로</button></div>`;
  fill();
  host.addEventListener("input", ev => { const k = ev.target.dataset.lk; if (!k) return; L[k] = ev.target.value; save(); apply(); window.STAGE.onChange?.(); });
  host.addEventListener("click", ev => {
    const p = ev.target.dataset.lkp; if (p) { L = { ...L, ...PRESETS[p] }; save(); fill(); apply(); window.STAGE.onChange?.(); host.querySelectorAll("[data-lkp]").forEach(b => b.classList.toggle("on", b.dataset.lkp === p)); toast?.("행사에 맞게 바꿨습니다. 글자는 아래 칸에서 고치세요"); }
    if (ev.target.id === "lk-def") { L = { ...DEF }; save(); fill(); apply(); window.STAGE.onChange?.(); }
    if (ev.target.id === "lk-exp") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(L, null, 2)], { type: "application/json" })); a.download = `무대화면설정_${(L.t1 + L.t2 + L.t3).trim() || "행사"}.json`; a.click(); }
  });
  document.getElementById("lk-imp").addEventListener("change", async ev => { const f = ev.target.files[0]; if (!f) return; try { L = { ...DEF, ...JSON.parse(await f.text()) }; save(); fill(); apply(); window.STAGE.onChange?.(); toast?.("설정을 불러왔습니다"); } catch (x) { toast?.("설정 파일이 아닙니다"); } ev.target.value = ""; });
}
function fill() { document.querySelectorAll("#lookset [data-lk]").forEach(el => { if (document.activeElement !== el) el.value = L[el.dataset.lk] ?? ""; }); }

/* ── 배경음악: 이 노트북에 저장한 음악 파일 + 내장 오르골 ── */
const MDB = {
  db: null,
  open() { return this.db || (this.db = new Promise((res, rej) => { const r = indexedDB.open("cc-music", 1); r.onupgradeneeded = () => r.result.createObjectStore("m", { autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); },
  async run(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction("m", mode), q = fn(t.objectStore("m")); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); }); },
  add(v) { return this.run("readwrite", s => s.add(v)); }, keys() { return this.run("readonly", s => s.getAllKeys()); }, all() { return this.run("readonly", s => s.getAll()); }, del(k) { return this.run("readwrite", s => s.delete(k)); },
};
/* 오르골 (저작권 없는 옛 곡) — [음, 박] / 음: C4=60 */
const N = n => { const m = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }; const r = /^([A-G])(#?)(\d)$/.exec(n); return 12 * (+r[3] + 1) + m[r[1]] + (r[2] ? 1 : 0); };
const SONG = s => s.trim().split(/\s+/).map(x => { const [a, b] = x.split(":"); return [a === "R" ? null : N(a), +b]; });
const BOX = {
  "고요한 밤": { bpm: 150, notes: SONG("G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1.5 G4:.5 E4:1 G4:1.5 F4:.5 D4:1 C4:6") },
  "기쁨의 노래 (환희의 송가)": { bpm: 112, notes: SONG("E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:.5 D4:2 E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:.5 C4:2 D4:1 D4:1 E4:1 C4:1 D4:1 E4:.5 F4:.5 E4:1 C4:1 D4:1 E4:.5 F4:.5 E4:1 D4:1 C4:1 D4:1 G3:2 E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:.5 C4:2") },
  "나 같은 죄인 살리신": { bpm: 96, notes: SONG("G3:1 C4:2 E4:.5 C4:.5 E4:2 D4:1 C4:2 A3:1 G3:2 G3:1 C4:2 E4:.5 C4:.5 E4:2 D4:1 G4:2 E4:.5 G4:.5 G4:2 E4:.5 C4:.5 E4:2 D4:1 C4:2 A3:1 G3:2 G3:1 C4:2 E4:.5 C4:.5 E4:2 D4:1 C4:3 R:1") },
  "징글벨": { bpm: 140, notes: SONG("E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2 E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 G4:1 G4:1 F4:1 D4:1 C4:4") },
};
const MP = { list: [], idx: 0, on: false, vol: Number(localStorage.getItem("cc-mvol") || 0.6), duck: false, audio: new Audio(), ac: null, gain: null, boxTimer: null, boxSong: localStorage.getItem("cc-mbox") || "고요한 밤" };
MP.audio.preload = "auto";
MP.audio.addEventListener("ended", () => next());
function volNow() { return MP.vol * (MP.duck ? 0.12 : 1); }
function setVol() { MP.audio.volume = Math.min(1, volNow()); if (MP.gain) MP.gain.gain.setTargetAtTime(volNow() * 0.5, MP.ac.currentTime, 0.3); }
async function loadMusic() {
  let keys = [], vals = []; try { keys = await MDB.keys(); vals = await MDB.all(); } catch (x) {}
  MP.list.forEach(m => m.url && URL.revokeObjectURL(m.url));
  MP.list = vals.map((v, i) => ({ key: keys[i], name: v.name, url: URL.createObjectURL(v.blob) }));
  if (MP.idx >= MP.list.length) MP.idx = 0; mlist(); bar();
}
function boxStop() { clearTimeout(MP.boxTimer); MP.boxTimer = null; if (MP.gain) { const g = MP.gain; g.gain.setTargetAtTime(0, MP.ac.currentTime, 0.2); setTimeout(() => g.disconnect(), 800); MP.gain = null; } }
function boxPlay() {   // 오르골 소리: 맑은 종소리(사인파 + 배음) + 아래 옥타브 살짝
  boxStop(); const ac = MP.ac || (MP.ac = new AudioContext()); ac.resume();
  const g = ac.createGain(); g.gain.value = volNow() * 0.5; g.connect(ac.destination); MP.gain = g;
  const dl = ac.createDelay(); dl.delayTime.value = 0.28; const fb = ac.createGain(); fb.gain.value = 0.28; dl.connect(fb).connect(dl); dl.connect(g);
  const song = BOX[MP.boxSong] || BOX["고요한 밤"], beat = 60 / song.bpm;
  let t = ac.currentTime + 0.1;
  const ding = (midi, at, len, amp) => { const f = 440 * Math.pow(2, (midi - 69) / 12);
    for (const [mul, a] of [[1, 1], [2, .35], [3, .12]]) { const o = ac.createOscillator(), e2 = ac.createGain(); o.type = "sine"; o.frequency.value = f * mul;
      e2.gain.setValueAtTime(0, at); e2.gain.linearRampToValueAtTime(amp * a, at + 0.01); e2.gain.exponentialRampToValueAtTime(0.0008, at + Math.max(0.6, len * 1.6));
      o.connect(e2); e2.connect(g); e2.connect(dl); o.start(at); o.stop(at + Math.max(0.7, len * 1.7)); } };
  for (const [m, b] of song.notes) { if (m != null) { ding(m + 12, t, b * beat, 0.32); if (b >= 1) ding(m, t, b * beat, 0.12); } t += b * beat; }
  MP.boxTimer = setTimeout(() => { if (MP.on && !MP.list.length) boxPlay(); }, (t - ac.currentTime + 1.2) * 1000);
}
function play() {
  MP.on = true;
  if (MP.list.length) { boxStop(); const m = MP.list[MP.idx % MP.list.length]; if (MP.audio.src !== m.url) MP.audio.src = m.url; setVol(); MP.audio.play().catch(() => { MP.on = false; bar(); toast?.("음악 버튼을 한 번 눌러 주세요"); }); }
  else boxPlay();
  bar();
}
function stop() { MP.on = false; MP.audio.pause(); boxStop(); bar(); }
function next() { if (MP.list.length) { MP.idx = (MP.idx + 1) % MP.list.length; MP.audio.src = MP.list[MP.idx].url; if (MP.on) play(); } else if (MP.on) boxPlay(); bar(); }
function bar() {
  const b = document.getElementById("mp"); if (!b) return;
  b.querySelector(".mp-tg").textContent = MP.on ? "⏸ 음악 끄기" : "🎵 음악 켜기";
  b.querySelector(".mp-nm").textContent = MP.list.length ? MP.list[MP.idx % MP.list.length].name.replace(/\.[^.]+$/, "") : "오르골 · " + MP.boxSong;
  b.classList.toggle("on", MP.on);
}
function mlist() {
  const el = document.getElementById("mlist"); if (!el) return;
  el.innerHTML = MP.list.length ? MP.list.map((m, i) => `<li><span>${i + 1}. ${e(m.name)}</span><button type="button" data-mplay="${i}">▶</button><button type="button" data-mdel="${m.key}">✕</button></li>`).join("")
    : `<li class="lead" style="list-style:none">음악 파일이 없으면 아래 <b>오르골</b> 곡이 나옵니다.</li>`;
}
function musicUI() {
  document.body.insertAdjacentHTML("beforeend", `<div id="mp" hidden><button type="button" class="mp-tg">🎵 음악 켜기</button><button type="button" class="mp-nx" title="다음 곡">⏭</button><input type="range" class="mp-vol" min="0" max="1" step="0.05" title="소리 크기"><span class="mp-nm"></span></div>`);
  const b = document.getElementById("mp");
  b.querySelector(".mp-tg").onclick = () => MP.on ? stop() : play();
  b.querySelector(".mp-nx").onclick = next;
  const vr = b.querySelector(".mp-vol"); vr.value = MP.vol; vr.oninput = () => { MP.vol = +vr.value; localStorage.setItem("cc-mvol", MP.vol); setVol(); };
  const host = document.getElementById("musicset"); if (host) {
    host.innerHTML = `<p class="lead">무대 화면 왼쪽 아래 <b>🎵 음악 켜기</b> 버튼으로 켜고 끕니다. 음악 파일(mp3)을 넣으면 순서대로 계속 이어서 나오고, 추억·소식 동영상에 소리가 있으면 그동안 음악이 <b>저절로 작아집니다</b>. 이 노트북에만 저장됩니다.</p>
    <div class="tools"><label class="btn" for="mf" style="display:inline-flex;align-items:center">음악 파일 불러오기 (여러 개)</label><input type="file" id="mf" accept="audio/*,.mp3,.m4a,.wav,.ogg" multiple hidden></div>
    <ol id="mlist" class="mlist"></ol>
    <div class="tools"><label style="display:flex;gap:8px;align-items:center">오르골 곡 <select id="mbox">${Object.keys(BOX).map(k => `<option>${k}</option>`).join("")}</select></label><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="mauto"> 추억·소식 화면을 열면 저절로 켜기</label></div>
    <p class="lead" style="margin:0;font-size:14px">무료 음악: <b>pixabay.com/ko/music</b> (출처 표시 필요 없음) · 오르골 곡은 저작권이 없는 옛 찬송·명곡입니다.</p>`;
    mlist();
    const mb = document.getElementById("mbox"); mb.value = MP.boxSong; mb.onchange = () => { MP.boxSong = mb.value; localStorage.setItem("cc-mbox", MP.boxSong); if (MP.on && !MP.list.length) boxPlay(); bar(); };
    const au = document.getElementById("mauto"); au.checked = localStorage.getItem("cc-mauto") === "1"; au.onchange = () => localStorage.setItem("cc-mauto", au.checked ? "1" : "0");
    document.getElementById("mf").onchange = async ev => { const fs = [...ev.target.files]; let ok = 0; for (const f of fs) { try { await MDB.add({ name: f.name, blob: f }); ok++; } catch (x) {} } ev.target.value = ""; await loadMusic(); toast?.(`음악 ${ok}곡을 저장했습니다`); };
    host.addEventListener("click", async ev => { const d = ev.target.dataset.mdel, p = ev.target.dataset.mplay;
      if (d != null) { await MDB.del(Number(d)); await loadMusic(); }
      if (p != null) { MP.idx = Number(p); MP.audio.src = MP.list[MP.idx].url; play(); } });
  }
  bar(); loadMusic();
}

window.STAGE = {
  look: () => L, apply, panel, particles, musicUI,
  pill: t => ({ cover: L.pill || "환영합니다", memories: L.memTab, news: L.newsTab, progress: "심사 진행 중", awards: "시상 발표", results: "최종 결과", board: "집계 관리", setup: "설정", login: "무대 화면" })[t],
  showPlayer(v) { const b = document.getElementById("mp"); if (b) b.hidden = !v; },
  duck(v) { MP.duck = v; setVol(); },
  autoMusic() { if (!MP.on && localStorage.getItem("cc-mauto") === "1") play(); },
};
})();
