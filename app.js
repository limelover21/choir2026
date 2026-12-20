/* 나의 포털 — 앱 본체
   저장: Firebase(설정 시) 또는 이 브라우저(체험 모드). 일기는 비밀문구로 암호화. */
{
/* ───────── 공통 도구 ───────── */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const md = s => { const d = parse(s); return (d.getMonth() + 1) + '.' + d.getDate() + ' ' + WD[d.getDay()]; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const CATS = [['personal','개인','#22C55E'],['work','업무','#3B82F6'],['study','공부','#14B8A6'],['church','교회','#A855F7'],['family','가족','#F0554A']];
const CAT = Object.fromEntries(CATS.map(c => [c[0], c]));
const MOODS = [['최고','#22C55E'],['좋음','#84CC16'],['보통','#9FB3C8'],['지침','#F0A02E'],['힘듦','#F0554A']];
const INTERVAL = [0, 1, 3, 7, 14, 30, 60, 120];
const SUB = Object.fromEntries(SUBJECTS.map(s => [s.id, s]));
const subOf = id => SUB[id] || { id, name: '성경', lang: 'ko-KR', color: '#A855F7' };

let toastT = null, undoFn = null;
function toast(msg, fn) {
  undoFn = fn || null; $('tmsg').textContent = msg; $('tundo').hidden = !fn;
  $('toast').classList.add('on'); clearTimeout(toastT);
  toastT = setTimeout(() => { $('toast').classList.remove('on'); undoFn = null; }, 5000);
}
$('tundo').onclick = () => { if (undoFn) undoFn(); undoFn = null; $('toast').classList.remove('on'); };
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('복사했습니다. 붙여 넣으세요.'); }
  catch (e) {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); toast('복사했습니다. 붙여 넣으세요.'); } catch (_) { toast('복사하지 못했습니다'); }
    t.remove();
  }
}

/* ───────── 저장소 ───────── */
const COLS = ['routines','checks','todos','diary','books','reads','bible','notes','progress','cards','studylog','settings','jubo','hw','prayer','ptopics','workout','tlog','hanna','pets'];
const S = {}; COLS.forEach(c => S[c] = {});
const Store = { mode: 'loading', uid: null, email: '', fs: null, refs: {}, q: {}, member: false, personal: '' };
const isMem = () => Store.member && Store.mode === 'cloud';
const LKEY = 'myportal-v1';

function put(col, id, data) { S[col] = { ...S[col], [id]: data }; persist(col, id, data); if (col === 'workout' || col === 'books' || col === 'reads') famStats(); if (col === 'hanna') hPub(); render(); }
function del(col, id) { const n = { ...S[col] }; delete n[id]; S[col] = n; persist(col, id, null); if (col === 'books' || col === 'reads') famStats(); if (col === 'hanna') hPub(); render(); }
let saveT = null;
function persist(col, id, data) {
  if (Store.mode === 'cloud') {
    const k = col + '/' + id, ref = Store.refs[col].doc(id);
    Store.q[k] = (Store.q[k] || Promise.resolve()).then(() => data ? ref.set(data) : ref.delete())
      .catch(e => toast('저장 실패: ' + (e.code || e.message)));
  } else if (Store.mode === 'local') {
    clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LKEY, JSON.stringify(S)); } catch (e) {} }, 200);
  }
}
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }

async function startStore() {
  const cfg = window.FIREBASE_CONFIG;
  if (cfg && cfg.apiKey && !/여기/.test(cfg.apiKey)) {
    try {
      const v = '10.12.2', b = 'https://www.gstatic.com/firebasejs/' + v + '/';
      await loadScript(b + 'firebase-app-compat.js');
      await Promise.all([loadScript(b + 'firebase-auth-compat.js'), loadScript(b + 'firebase-firestore-compat.js')]);
      firebase.initializeApp(cfg);
      const fs = firebase.firestore();
      try { await fs.enablePersistence({ synchronizeTabs: true }); } catch (e) {}
      Store.fs = fs;
      firebase.auth().getRedirectResult().catch(() => {});
      firebase.auth().onAuthStateChanged(u => onUser(u, cfg));
      return;
    } catch (e) { console.error(e); }
  }
  Store.mode = 'local';
  try { const o = JSON.parse(localStorage.getItem(LKEY) || 'null'); if (o) COLS.forEach(c => S[c] = o[c] || {}); } catch (e) {}
  $('who').textContent = '체험 모드 · 이 브라우저에만 저장';
  afterLoad();
}
async function sha256(t) { const h = await crypto.subtle.digest('SHA-256', te.encode(t)); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
const ownerCode = email => sha256('myportal:' + String(email || '').trim().toLowerCase());
async function isOwner(u, cfg) { if (cfg.ownerHash) return (await ownerCode(u.email)) === cfg.ownerHash.trim(); if (cfg.ownerEmail) return u.email === cfg.ownerEmail; return true; }
async function onUser(u, cfg) {
  if (!u) { Store.mode = 'login'; $('who').textContent = ''; render(); return; }
  if (!(await isOwner(u, cfg))) {
    const fid = localStorage.getItem(FIDKEY);
    if (fid) { Store.mode = 'member'; Store.member = true; Store.personal = ''; Store.uid = u.uid; Store.email = u.email || ''; Store.name = u.displayName || localStorage.getItem('myportal-famname') || ''; $('who').textContent = memLabel(u) + (famKindH() ? ' · 한나회' : ' · 가족 숙제방'); applyTheme(); famListen(fid, false); render(); return; }
    if (u.isAnonymous) { firebase.auth().signOut(); Store.mode = 'login'; render(); return; }
    Store.mode = 'denied'; Store.email = u.email; render(); firebase.auth().signOut(); return;
  }
  attachUser(u, u.email + ' · 클라우드 저장');
}
function attachUser(u, label) {
  Store.mode = 'cloud'; Store.uid = u.uid; Store.email = u.email || '';
  $('who').textContent = label;
  const base = Store.fs.collection('users').doc(u.uid);
  Store.refs.photos = base.collection('photos');
  let first = 0;
  COLS.forEach(c => {
    Store.refs[c] = base.collection(c);
    Store.refs[c].onSnapshot(snap => {
      const o = {}; snap.forEach(d => { o[d.id] = d.data(); }); S[c] = o;
      if (++first === COLS.length) afterLoad(); else if (first > COLS.length) onData(c);
    }, e => toast('불러오기 실패: ' + e.code));
  });
}
async function anonLogin() {
  const n = val('anonName'); if (!n) { $('anonName').focus(); return; }
  try { localStorage.setItem('myportal-famname', n); } catch (e) {}
  try { await firebase.auth().signInAnonymously(); }
  catch (e) { toast(e.code === 'auth/operation-not-allowed' ? '관리자가 아직 "이름으로 들어가기"를 켜지 않았습니다. 구글로 로그인해 주세요.' : '들어가지 못했습니다: ' + (e.code || e.message)); }
}
const memLabel = u => u.isAnonymous ? Store.name + ' (이름으로 참여)' : (u.email || Store.name);
/* 승인된 가족: 관리자가 열어 준 개인 공간(members/{uid})이 있으면 나만의 포털을 씁니다 */
async function memberPersonal() {
  if (Store.personal === 'trying' || Store.mode !== 'member') return;
  Store.personal = 'trying';
  let ok = false;
  try { ok = (await Store.fs.collection('members').doc(Store.uid).get()).exists; } catch (e) {}
  if (!ok) { Store.personal = 'wait'; render(); clearTimeout(Store.pt); Store.pt = setTimeout(memberPersonal, 30000); return; }
  Store.personal = 'on'; const u = firebase.auth().currentUser;
  attachUser(u, memLabel(u) + ' · 우리 가족');
}
function login() {
  const p = new firebase.auth.GoogleAuthProvider();
  firebase.auth().signInWithPopup(p).catch(() => firebase.auth().signInWithRedirect(p));
}
function afterLoad() { Store.loaded = true; applyTheme(); famInit(); hDuesListen(); petListen(); Crypt.tryRemembered().then(() => { decAll(); decPrayer(); render(); }); }
function onData(c) { if (c === 'settings') { famInit(); hDuesListen(); petListen(); } if (c === 'diary') decAll(); if (c === 'prayer' || c === 'ptopics') decPrayer(); render(); }

/* ───────── 일기 암호화 ───────── */
const te = new TextEncoder(), td = new TextDecoder();
const b64 = buf => { const u = new Uint8Array(buf); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(t); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const Crypt = {
  key: null,
  kname() { return 'myportal-key-' + (Store.uid || 'local'); },
  async derive(pass, salt) {
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  },
  async enc(text) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, te.encode(text));
    const all = new Uint8Array(12 + ct.byteLength); all.set(iv); all.set(new Uint8Array(ct), 12); return b64(all);
  },
  async dec(s, key) {
    const a = unb64(s); const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, key || this.key, a.slice(12)); return td.decode(pt);
  },
  async setup(pass, remember) {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    this.key = await this.derive(pass, salt);
    put('settings', 'crypto', { salt, check: await this.enc('myportal-ok') });
    if (remember) await this.remember();
  },
  async unlock(pass, remember) {
    const c = S.settings.crypto; const k = await this.derive(pass, c.salt);
    try { if (await this.dec(c.check, k) !== 'myportal-ok') return false; } catch (e) { return false; }
    this.key = k; if (remember) await this.remember(); return true;
  },
  async remember() { try { localStorage.setItem(this.kname(), b64(await crypto.subtle.exportKey('raw', this.key))); } catch (e) {} },
  forget() { try { localStorage.removeItem(this.kname()); } catch (e) {} this.key = null; DEC = {}; PDEC = {}; },
  async tryRemembered() {
    try {
      const r = localStorage.getItem(this.kname()); if (!r || !S.settings.crypto) return;
      const k = await crypto.subtle.importKey('raw', unb64(r), 'AES-GCM', true, ['encrypt', 'decrypt']);
      if (await this.dec(S.settings.crypto.check, k) === 'myportal-ok') this.key = k;
    } catch (e) {}
  }
};
let DEC = {};
async function decAll() {
  if (!Crypt.key) return;
  let changed = false;
  for (const [d, e] of Object.entries(S.diary)) {
    if (!e.enc || (DEC[d] && DEC[d].enc === e.enc)) continue;
    try { DEC[d] = { enc: e.enc, text: await Crypt.dec(e.enc) }; changed = true; } catch (_) { DEC[d] = { enc: e.enc, text: '(이 비밀문구로 열 수 없는 기록)' }; }
  }
  for (const d of Object.keys(DEC)) if (!S.diary[d]) { delete DEC[d]; changed = true; }
  if (changed && route === 'diary') render();
}

/* ───────── 소리: 듣기 · 따라 말하기 · 녹음 ───────── */
const Speech = {
  say(text, lang, rate = 1) {
    if (!('speechSynthesis' in window)) { toast('이 브라우저는 읽어주기를 지원하지 않습니다'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate;
    const v = speechSynthesis.getVoices().find(v => v.lang && v.lang.replace('_', '-').toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)) && v.lang.toLowerCase().includes(lang.slice(3).toLowerCase()))
      || speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  },
  listen(lang) {
    return new Promise((ok, no) => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { no(new Error('따라 말하기는 크롬에서 됩니다')); return; }
      const r = new SR(); r.lang = lang; r.interimResults = false; r.maxAlternatives = 3;
      let got = false;
      r.onresult = e => { got = true; ok([...e.results[0]].map(a => a.transcript)); };
      r.onerror = e => no(new Error(e.error === 'not-allowed' ? '마이크 사용을 허용해 주세요' : e.error === 'no-speech' ? '소리가 들리지 않았습니다' : '인식 실패: ' + e.error));
      r.onend = () => { if (!got) no(new Error('소리가 들리지 않았습니다')); };
      r.start();
    });
  },
  rec: null, chunks: [], clips: {},
  async record(id, btn) {
    if (this.rec && this.rec.state === 'recording') { this.rec.stop(); return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.chunks = []; this.rec = new MediaRecorder(st);
      this.rec.ondataavailable = e => this.chunks.push(e.data);
      this.rec.onstop = () => {
        st.getTracks().forEach(t => t.stop());
        if (this.clips[id]) URL.revokeObjectURL(this.clips[id]);
        this.clips[id] = URL.createObjectURL(new Blob(this.chunks, { type: this.rec.mimeType }));
        btn.textContent = '녹음'; btn.classList.remove('on');
        const p = document.querySelector('[data-act="play"][data-id="' + CSS.escape(id) + '"]'); if (p) p.hidden = false;
        new Audio(this.clips[id]).play();
      };
      this.rec.start(); btn.textContent = '멈춤'; btn.classList.add('on');
    } catch (e) { toast('마이크를 쓸 수 없습니다: 브라우저에서 마이크를 허용해 주세요'); }
  },
  play(id) { if (this.clips[id]) new Audio(this.clips[id]).play(); }
};
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
const ZH = '零一二三四五六七八九';
function num2zh(n) {
  n = +n; if (n < 10) return ZH[n];
  if (n < 100) { const t = Math.floor(n / 10), o = n % 10; return (t === 1 ? '' : ZH[t]) + '十' + (o ? ZH[o] : ''); }
  return String(n).split('').map(d => ZH[+d]).join('');
}
function norm(s, lang) {
  if (lang.startsWith('zh')) return s.replace(/\d+/g, m => num2zh(m)).replace(/[\s，。！？、,.!?；;：:"'“”‘’（）()]/g, '').split('');
  return s.toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').replace(/-/g, ' ').split(/\s+/).filter(Boolean);
}
function align(target, said) {
  const n = target.length, m = said.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = target[i] === said[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ok = new Array(n).fill(false); let i = 0, j = 0;
  while (i < n && j < m) { if (target[i] === said[j]) { ok[i] = true; i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return ok;
}
async function shadow(text, lang, outId) {
  const out = $(outId); if (!out) return;
  out.innerHTML = '<span class="muted">듣는 중… 지금 말해 보세요</span>';
  try {
    const alts = await Speech.listen(lang);
    const tgt = norm(text, lang); let best = null;
    for (const a of alts) { const ok = align(tgt, norm(a, lang)); const sc = Math.round(ok.filter(Boolean).length / Math.max(1, tgt.length) * 100); if (!best || sc > best.sc) best = { sc, ok, a }; }
    const sep = lang.startsWith('zh') ? '' : ' ';
    const marked = tgt.map((t, i) => best.ok[i] ? '<span class="okc">' + esc(t) + '</span>' : '<span class="bad">' + esc(t) + '</span>').join(sep);
    const msg = best.sc >= 90 ? '훌륭합니다' : best.sc >= 70 ? '좋습니다. 빨간 부분만 다시' : '빨간 부분을 듣고 다시 해 보세요';
    out.innerHTML = '<b>' + best.sc + '점</b> · ' + msg + '<br>' + marked + '<br><span class="muted">알아들은 말: ' + esc(best.a) + '</span>';
    logStudy(curSubFor(lang));
  } catch (e) { out.innerHTML = '<span class="muted">' + esc(e.message) + '</span>'; }
}
const curSubFor = lang => (SUBJECTS.find(s => s.id === studySub && s.lang === lang) || SUBJECTS.find(s => s.lang === lang) || {}).id;

/* ───────── 공부 기록 ───────── */
function logStudy(sub) {
  if (!sub) return; const t = today(), cur = S.studylog[t] || {};
  if (cur[sub]) return; put('studylog', t, { ...cur, [sub]: true });
}
function planFor(sub) { const p = (S.settings.plan || {})[sub]; return p || SUB[sub].days; }
const todaysSubjects = () => SUBJECTS.filter(s => planFor(s.id).includes(new Date().getDay()));
const lessonDone = id => !!(S.progress[id] && S.progress[id].done);
const nextLesson = s => s.lessons.find(l => !lessonDone(l.id)) || s.lessons[s.lessons.length - 1];
const dueCards = sub => Object.entries(S.cards).filter(([, c]) => (!sub || c.sub === sub) && (c.due || '') <= today());
function addCards(sub, items) {
  const have = new Set(Object.values(S.cards).filter(c => c.sub === sub).map(c => c.front));
  let n = 0;
  items.forEach(([front, pr, ko, back]) => {
    if (!front || have.has(front)) return; have.add(front);
    put('cards', uid(), { sub, front, pr: pr || '', ko: ko || '', back: back || '', box: 0, due: today(), lapses: 0, created: Date.now() }); n++;
  });
  return n;
}

/* ───────── 화면 ───────── */
let route = 'home', sel = today(), todoCat = 'all', todoState = 'open', studySub = SUBJECTS[0].id, studyLesson = null,
  revSub = '', revShow = false, revListen = false, diaryQ = '', bookSel = null, pending = false, dTimer = null, dPend = null;
const main = $('main');
function render() {
  const a = document.activeElement;
  if (a && main.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'file') { pending = true; return; }
  pending = false;
  const tab = TABOF[route] || route;
  document.querySelectorAll('#tabs a').forEach(x => x.setAttribute('aria-current', x.dataset.r === tab ? 'page' : 'false'));
  if (Store.mode === 'loading') { main.innerHTML = '<p class="loading">불러오는 중…</p>'; return; }
  if (Store.mode === 'login') { main.innerHTML = vLogin(); return; }
  document.body.classList.toggle('fammode', Store.mode === 'member');
  document.body.classList.toggle('memb', isMem());
  if (Store.mode === 'member') { const bs = document.querySelector('.brand > span:last-child'), H = famIsH(); if (bs) bs.textContent = H ? '동래언약교회 한나회' : '나의 포털'; document.title = H ? '한나회' : '나의 포털'; main.innerHTML = vFam(); if (H && famTab === 'acct') setTimeout(hFit, 0); return; }
  if (Store.mode === 'denied') { main.innerHTML = '<div class="lock card"><h2>주인만 사용할 수 있습니다</h2><p class="muted">' + esc(Store.email) + ' 계정은 이 포털에 등록되어 있지 않습니다.<br>가족이라면 관리자에게 받은 초대 링크로 들어와 주세요.</p></div>'; return; }
  if (isMem() && (route === 'study' || route === 'review' || route === 'hanna')) route = 'home';
  const V = { home: vHome, todo: vTodo, study: vStudy, review: vReview, diary: vDiary, books: vBooks, faith: vFaith, workout: () => woView === 'log' ? vTlog() : vWorkout(), settings: vSettings, hanna: vHanna, pets: vPets }[route] || vHome;
  main.innerHTML = segFor(route) + V();
  if (route === 'hanna' && (hView === 'print' || hView === 'acct')) setTimeout(hFit, 0);
}
main.addEventListener('focusout', () => setTimeout(() => { if (pending) render(); }, 0));
function go() { const h = location.hash.slice(1); route = ['home','todo','study','review','diary','books','faith','workout','settings','hanna','pets'].includes(h) ? h : 'home'; flushDiary(); const a = document.activeElement; if (a && main.contains(a)) a.blur(); pending = false; window.scrollTo(0, 0); render(); }
window.addEventListener('hashchange', go);

const TABOF = { review: 'study', diary: 'record', books: 'record', faith: 'record', workout: 'record', pets: 'record', settings: 'more', hanna: 'more' };
function segFor(r) {
  const a = (h, n, on) => `<a href="#${h}"${on ? ' aria-current="page"' : ''}>${n}</a>`;
  if (r === 'study' || r === 'review') { const n = dueCards().length; return `<nav class="seg" aria-label="공부">${a('study', '교재 · 수업', r === 'study')}${a('review', '복습' + (n ? `<b>${n}</b>` : ''), r === 'review')}</nav>`; }
  if (['diary', 'books', 'faith', 'workout', 'pets'].includes(r)) return `<nav class="seg" aria-label="기록">${a('diary', '일기', r === 'diary')}${a('workout', '운동', r === 'workout')}${a('books', '독서', r === 'books')}${a('faith', '신앙', r === 'faith')}${a('pets', '반려동물', r === 'pets')}</nav>`;
  if ((r === 'settings' || r === 'hanna') && !isMem()) return `<nav class="seg" aria-label="더보기">${a('settings', '설정', r === 'settings')}${a('hanna', '한나회', r === 'hanna')}</nav>`;
  return '';
}
const famInvited = () => !!(famParam || hannaParam || localStorage.getItem(FIDKEY));
const vLogin = () => famInvited() && famKindH() ? `<div class="lock card"><h1>한나회</h1><p class="sub">동래언약교회 한나회방에 초대받으셨습니다. 둘 중 편한 방법으로 들어오세요.</p>
  <h3 style="margin-top:16px">이름만 넣고 들어가기</h3><div class="row2"><input type="text" id="anonName" placeholder="성함 (예: 홍길동)" aria-label="이름"><button class="btn pri" data-act="anonlogin">들어가기</button></div>
  <p class="muted" style="margin-top:6px">구글 계정 없이 이 폰에서만 씁니다. 봉사 당번표에 적힌 성함 그대로 적어 주시면 내 차례가 표시됩니다.</p>
  <h3 style="margin-top:16px">구글 계정으로 들어가기</h3><button class="btn" data-act="login">구글로 로그인</button>
  <p class="muted" style="margin-top:6px">폰·노트북 어디서든 같은 사람으로 이어집니다.</p></div>`
  : famInvited() ? `<div class="lock card"><h1>우리 가족 숙제방</h1><p class="sub">가족 숙제방에 초대받으셨습니다. 둘 중 편한 방법으로 들어오세요.</p>
  <h3 style="margin-top:16px">이름만 넣고 들어가기</h3><div class="row2"><input type="text" id="anonName" placeholder="예: 아빠, 하은" aria-label="이름"><button class="btn pri" data-act="anonlogin">들어가기</button></div>
  <p class="muted" style="margin-top:6px">구글 계정 없이 이 폰에서만 씁니다. 폰을 바꾸거나 인터넷 기록을 지우면 다시 요청해야 합니다.</p>
  <h3 style="margin-top:16px">구글 계정으로 들어가기</h3><button class="btn" data-act="login">구글로 로그인</button>
  <p class="muted" style="margin-top:6px">폰·노트북 어디서든 같은 사람으로 이어집니다.</p><p style="margin-top:14px"><a href="guide.html" target="_blank" rel="noopener">사용 안내</a></p></div>`
  : `<div class="lock card"><h1>나의 포털</h1><p class="sub">본인 구글 계정으로 로그인하세요.</p><button class="btn pri" data-act="login">구글로 로그인</button></div>`;

/* 오늘 */
const routinesFor = s => Object.entries(S.routines).filter(([, r]) => (r.days || []).includes(parse(s).getDay())).sort((a, b) => (a[1].time || '').localeCompare(b[1].time || ''));
const doneMap = s => (S.checks[s] && S.checks[s].done) || {};
const rate = s => { const r = routinesFor(s); if (!r.length) return null; const d = doneMap(s); return r.filter(([id]) => d[id]).length / r.length; };
function todoRow(id, x) {
  const late = !x.done && x.due && x.due < today(), c = CAT[x.cat] || CAT.personal;
  const due = !x.due ? '날짜 없음' : x.due === today() ? '오늘' : x.due === addDays(today(), 1) ? '내일' : md(x.due);
  return `<li class="li${x.done ? ' done' : ''}"><input type="checkbox" class="ck" data-act="todo" data-id="${esc(id)}" ${x.done ? 'checked' : ''} aria-label="${esc(x.title)}">
  <span class="tx"><span class="t">${esc(x.title)}</span><small class="${late ? 'late' : ''}"><span class="chip" style="background:${c[2]}">${c[1]}</span>${late ? '기한 지남 · ' : ''}${esc(due)}</small></span>
  <button class="star${x.star ? ' on' : ''}" data-act="star" data-id="${esc(id)}" aria-label="중요">★</button><button class="x" data-act="deltodo" data-id="${esc(id)}" aria-label="삭제">×</button></li>`;
}
const sortTodo = l => l.sort((a, b) => (a[1].done - b[1].done) || ((b[1].star ? 1 : 0) - (a[1].star ? 1 : 0)) || (a[1].due || '9999').localeCompare(b[1].due || '9999') || (a[1].created || 0) - (b[1].created || 0));
function streakOf(set) { let s = today(), n = 0; if (!set.has(s)) s = addDays(s, -1); while (set.has(s)) { n++; s = addDays(s, -1); } return n; }
function bibleStreak() { return streakOf(new Set(Object.values(S.bible).map(v => v.date))); }
function studyStreak() { return streakOf(new Set(Object.entries(S.studylog).filter(([, v]) => Object.keys(v || {}).length).map(([d]) => d))); }
const bookPage = id => Object.values(S.reads).reduce((p, r) => r.book === id && +r.to > p ? +r.to : p, 0);
const ring = (r, w, pct, color) => { const c = 2 * Math.PI * r; return `<circle r="${r}" cx="75" cy="75" stroke="var(--track)" stroke-width="${w}"/><circle r="${r}" cx="75" cy="75" stroke="${color}" stroke-width="${w}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(1, pct))).toFixed(1)}"${pct > 0 ? '' : ' opacity="0"'}/>`; };
const miniRing = (pct, col) => { const c = 2 * Math.PI * 12; return `<svg viewBox="0 0 30 30" aria-hidden="true"><circle r="12" cx="15" cy="15" stroke="var(--track)"/>${pct > 0 ? `<circle r="12" cx="15" cy="15" stroke="${col || 'var(--c-routine)'}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(1, pct))).toFixed(1)}"/>` : ''}</svg>`; };
const hm = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
function todayItems() {
  const t = today(), dm = doneMap(t), log = S.studylog[t] || {}, items = [];
  routinesFor(t).forEach(([id, r]) => items.push({ kind: 'routine', id, time: r.time || '', title: r.title, label: '루틴', color: 'var(--c-routine)', done: !!dm[id] }));
  if (!isMem()) todaysSubjects().forEach(s => { const l = nextLesson(s); items.push({ kind: 'lesson', id: l.id, sub: s.id, time: '', title: `${s.name} · ${l.title}`, label: '공부' + (dueCards(s.id).length ? ` · 복습 ${dueCards(s.id).length}장` : ''), color: s.color, done: !!log[s.id] }); });
  const wd = parse(t).getDay(), FC = '#A855F7';
  { const P = woPlan(), w = woDay(t), ok = (w.squat || 0) >= P.squat && (w.plank || 0) >= P.plankSets && (w.jump || 0) >= P.jumpSets;
    items.push({ kind: 'workout', id: 'stAm', time: P.stAm, title: '아침 스트레칭', label: '운동', color: WOC, done: !!w.stAm });
    items.push({ kind: 'workout', id: 'stPm', time: P.stPm, title: '자기 전 스트레칭', label: '운동', color: WOC, done: !!w.stPm });
    items.push({ kind: 'workout', id: 'wo', time: '', title: '스쿼트 ' + P.squat + '개 · 플랭크 ' + P.plankSets + '번', label: `제자리 뛰기 ${w.jump || 0}/${P.jumpSets}회 · 화장실 갈 때마다`, color: WOC, done: ok }); }
  { const P = woPlan(), sw = woSwimWeek(t); if (P.swimDay !== 'none' && (!sw && (P.swimDay !== '' ? +P.swimDay === wd : wd === 6) || woDay(t).swim)) items.push({ kind: 'workout', id: 'swim', time: '', title: '수영', label: P.swimDay !== '' ? '주 1회 · ' + WD[+P.swimDay] + '요일' : '이번 주 아직 안 함', color: WOC, done: !!woDay(t).swim }); }
  if (isMem()) { const fw = Fam.state === 'ready' ? famWeekId() : null, fd = DAYS[wd]; if (fw && Fam.weeks[fw].days[fd]) items.push({ kind: 'faith', id: 'fam', time: '', title: '가정성경읽기 · ' + Fam.weeks[fw].days[fd].range, label: '우리 가족 숙제 · ' + Fam.weeks[fw].days[fd].qs.length + '문항', color: FC, done: famDayDone(fw, Fam.me, fd) }); }
  else if (wd >= 1 && wd <= 5) items.push({ kind: 'faith', id: 'qt', time: '06:00', title: '새벽 말씀 묵상 · 기도', label: '신앙', color: FC, done: Object.values(S.bible).some(v => v.date === t) });
  const hd = isMem() ? null : todayHwDay(), hh = HW(); if (hd) items.push({ kind: 'faith', id: 'hw', time: '', title: '가정성경읽기 · ' + hh.days[hd].range, label: '교회 숙제 · ' + hh.days[hd].qs.length + '문항', color: FC, done: hwDone(hh, hd) });
  const jj = isMem() ? null : JB(); if (wd === 0 && jj && jj.family) items.push({ kind: 'faith', id: 'home', time: '18:30', title: '가정기도회', label: jj.family.theme ? '주제: ' + jj.family.theme : '주일 저녁', color: FC, done: !!jj.familyDone });
  Object.entries(S.todos).forEach(([id, x]) => {
    const late = !x.done && x.due && x.due < t;
    const show = x.done ? (x.doneAt && ymd(new Date(x.doneAt)) === t) : (!x.due || x.due <= t);
    if (show) items.push({ kind: 'todo', id, time: '', title: x.title, label: (CAT[x.cat] || CAT.personal)[1] + (late ? ' · ' + md(x.due) + ' 마감' : ''), color: (CAT[x.cat] || CAT.personal)[2], done: !!x.done, late, star: x.star, created: x.created || 0 });
  });
  return items;
}
function pickNow(items) {
  const now = hm(), soon = (() => { const d = new Date(Date.now() + 90 * 6e4); return pad(d.getHours()) + ':' + pad(d.getMinutes()); })();
  const back = (() => { const d = new Date(Date.now() - 60 * 6e4); return pad(d.getHours()) + ':' + pad(d.getMinutes()); })();
  const open = items.filter(i => !i.done);
  const timed = open.filter(i => i.time).sort((a, b) => a.time.localeCompare(b.time));
  const up = timed.find(i => i.time >= back);
  if (up && up.time <= soon) return up;
  const late = open.find(i => i.late); if (late) return late;
  const lesson = open.find(i => i.kind === 'lesson'); if (lesson) return lesson;
  const todo = open.filter(i => i.kind === 'todo').sort((a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0))[0]; if (todo) return todo;
  return up || timed[0] || null;
}
function greet() { const h = new Date().getHours(); return h < 5 ? '편안한 밤입니다' : h < 11 ? '좋은 아침입니다' : h < 17 ? '좋은 오후입니다' : h < 21 ? '오늘도 수고하셨습니다' : '하루를 정리할 시간입니다'; }
function vHome() {
  const t = today(), d = new Date(), items = todayItems();
  const R = items.filter(i => i.kind === 'routine' || i.kind === 'workout'), T = items.filter(i => i.kind === 'todo'), L = items.filter(i => i.kind === 'lesson');
  const frac = a => a.length ? a.filter(i => i.done).length / a.length : null;
  const fr = frac(R), ft = frac(T), fl = frac(L), parts = [fr, ft, fl].filter(v => v != null);
  const day = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 100) : 0;
  const cnt = a => `${a.filter(i => i.done).length}<small> / ${a.length}</small>`;
  const due = dueCards().length, ss = studyStreak(), bs = bibleStreak(), lateN = T.filter(i => i.late).length;
  const reading = Object.entries(S.books).filter(([, b]) => b.status === 'reading')[0];
  const now = pickNow(items), nowLbl = !now ? '' : now.time ? (now.time <= hm() ? '지금 · ' + now.time : '다음 · ' + now.time) : now.late ? '밀린 일' : now.kind === 'lesson' ? '오늘의 공부' : '오늘 할 일';
  const nowBtn = !now ? '' : now.kind === 'workout' ? (/^st/.test(now.id) ? `<button class="btn pri" data-act="wost" data-k="${now.id}">완료</button>` : `<a class="btn pri" href="#workout">운동하기</a>`) : now.kind === 'faith' ? `<button class="btn pri" data-act="fgo" data-k="${now.id}">열기</button>` : now.kind === 'lesson' ? `<button class="btn pri" data-act="openlesson" data-sub="${now.sub}" data-id="${now.id}">수업 시작</button>`
    : `<button class="btn pri" data-act="${now.kind === 'routine' ? 'rdone' : 'tdone'}" data-id="${esc(now.id)}">완료</button>`;
  // 타임라인: 시간 정한 일 → 오늘 중 (밀린 일, 공부, 할 일)
  const timed = items.filter(i => i.time).sort((a, b) => a.time.localeCompare(b.time));
  const free = items.filter(i => !i.time).sort((a, b) => (a.done - b.done) || ((b.late ? 1 : 0) - (a.late ? 1 : 0)) || ((a.kind === 'lesson' ? 0 : 1) - (b.kind === 'lesson' ? 0 : 1)) || ((b.star ? 1 : 0) - (a.star ? 1 : 0)) || (a.created || 0) - (b.created || 0));
  const row = i => {
    const tt = i.time ? esc(i.time) : i.late ? '밀림' : i.kind === 'lesson' ? '공부' : i.kind === 'faith' ? '숙제' : i.kind === 'workout' ? '운동' : '';
    const end = i.kind === 'workout' && /^st/.test(i.id) ? `<input type="checkbox" class="ck" data-act="wost" data-k="${i.id}" ${i.done ? 'checked' : ''} aria-label="${esc(i.title)}">` : i.kind === 'workout' ? `<a class="btn sm${i.done ? '' : ' pri'}" href="#workout">${i.done ? '보기' : '열기'}</a>` : i.kind === 'faith' ? `<button class="btn sm${i.done ? '' : ' pri'}" data-act="fgo" data-k="${i.id}">${i.done ? '보기' : '열기'}</button>` : i.kind === 'lesson' ? `<button class="btn sm${i.done ? '' : ' pri'}" data-act="openlesson" data-sub="${i.sub}" data-id="${i.id}">${i.done ? '이어서' : '시작'}</button>`
      : `<input type="checkbox" class="ck" data-act="${i.kind === 'routine' ? 'routine' : 'todo'}" data-id="${esc(i.id)}" ${i.done ? 'checked' : ''} aria-label="${esc(i.title)}">`;
    return `<li class="${i.done ? 'done' : ''}" style="--c:${i.color}"><span class="tt${i.late ? ' late' : ''}">${tt}</span><span class="rail"><span class="nd"></span></span><span class="tx"><span class="t">${esc(i.title)}</span><span class="kind">${esc(i.label)}</span></span><span class="end">${end}</span></li>`;
  };
  const sep = s => `<li class="sep"><span></span><span class="rail"></span><span class="tx">${s}</span><span></span></li>`;
  const tl = (timed.length ? timed.map(row).join('') : '') + (free.length ? (timed.length ? sep('오늘 중') : '') + free.map(row).join('') : '');
  let wk = ''; const st = addDays(t, -((d.getDay() + 6) % 7));
  for (let i = 0; i < 7; i++) { const s = addDays(st, i), r = rate(s), sl = Object.keys(S.studylog[s] || {}).length; wk += `<div class="day${s === t ? ' td' : ''}">${WD[parse(s).getDay()]}<b>${parse(s).getDate()}</b>${miniRing(r || 0)}<span class="s${sl ? '' : ' no'}" title="${sl ? '공부함' : ''}"></span></div>`; }
  return `<div class="today"><div>
    <section>
      <div class="eyebrow">${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일</div>
      <div class="hello">${greet()}${(S.settings.profile || {}).name ? ', ' + esc(S.settings.profile.name) : ''}</div>
      <div class="hero">
        <div class="rings"><svg viewBox="0 0 150 150" aria-hidden="true">${ring(66, 13, fr || 0, 'var(--c-routine)')}${ring(49, 13, ft || 0, 'var(--c-todo)')}${isMem() ? '' : ring(32, 13, fl || 0, 'var(--c-study)')}</svg><div class="pct"><div><b>${day}%</b><small>하루 진행</small></div></div></div>
        <div class="legend">
          <button data-go="todo"><span class="sw" style="background:var(--c-routine)"></span><span class="lb">루틴</span><span class="v">${cnt(R)}</span></button>
          <button data-go="todo"><span class="sw" style="background:var(--c-todo)"></span><span class="lb">할 일</span><span class="v">${cnt(T)}</span></button>
          ${isMem() ? '' : `<button data-go="study"><span class="sw" style="background:var(--c-study)"></span><span class="lb">공부</span><span class="v">${cnt(L)}</span></button>`}
        </div>
      </div>
      <div class="chips">
        ${isMem() ? '' : `<button data-go="study" class="${ss ? 'hot' : ''}">🔥 공부 ${ss}일 연속</button>`}
        ${due ? `<button data-go="review">🃏 복습 ${due}장</button>` : ''}
        ${lateN ? `<button data-go="todo" style="color:var(--bad)">밀린 일 ${lateN}건</button>` : ''}
        <button data-go="faith">📖 말씀 ${bs}일</button>
        ${reading ? `<button data-go="books">📚 ${reading[1].pages ? Math.round(bookPage(reading[0]) / reading[1].pages * 100) + '%' : esc(reading[1].title)}</button>` : ''}
        <button data-go="diary">${S.diary[t] ? '✍️ 일기 씀' : '✍️ 일기 쓰기'}</button>
        ${petChips()}
        ${!isMem() && hNext() ? (n => `<button data-go="hanna" class="${hPpl(n).includes(hMe()) ? 'hot' : ''}">🍚 ${n.date === t ? '오늘' : hMD(n.date)} 봉사${hPpl(n).includes(hMe()) ? ' · 내 차례' : ''}</button>`)(hNext()) : ''}
      </div>
    </section>
    ${now ? `<section class="now"><div class="lbl">${esc(nowLbl)}</div><div class="what">${esc(now.title)}</div><div class="why">${esc(now.label)}</div><div class="go">${nowBtn}</div></section>`
      : `<section class="now clear"><div class="lbl">오늘 할 일 끝</div><div class="what">${items.length ? '오늘 계획을 모두 마쳤습니다 🎉' : '오늘 계획이 비어 있습니다'}</div><div class="why">${items.length ? '일기로 하루를 정리해 보세요.' : '할 일 메뉴에서 루틴을 넣어 보세요.'}</div></section>`}
    <section class="card"><div class="hd"><h2>이번 주</h2><span class="muted">${isMem() ? "고리: 루틴" : "고리: 루틴 · 점: 공부한 날"}</span></div><div class="week">${wk}</div></section>
  </div><div>
    <section class="card"><div class="hd"><h2>오늘 타임라인</h2><a href="#todo" class="muted">관리</a></div>
      ${tl ? `<ul class="tl">${tl}</ul>` : '<p class="empty">할 일 메뉴에서 매일 반복할 루틴을 넣어 보세요. ‘추천 루틴 넣기’로 바로 시작할 수 있습니다.</p>'}
      <div class="quick"><input type="text" id="qTodo" placeholder="＋ 오늘 할 일 추가 (Enter)" aria-label="오늘 할 일 추가"><select id="qCat" aria-label="분야">${CATS.map(c => `<option value="${c[0]}">${c[1]}</option>`).join('')}</select></div>
    </section>
  </div></div>`;
}

/* 할 일 + 루틴 관리 */
const PRESET = [['06:30','성경 1장 읽기',[0,1,2,3,4,5,6]],['07:10','중국어 복습 카드',[0,1,2,3,4,5,6]],['08:30','오늘 할 일 정리',[1,2,3,4,5]],['12:40','점심 후 산책',[1,2,3,4,5]],['21:00','책 20쪽',[0,1,2,3,4,5,6]],['21:30','일기 쓰기',[0,1,2,3,4,5,6]]];
function vTodo() {
  const all = Object.entries(S.todos), open = all.filter(([, x]) => !x.done);
  let l = all.filter(([, x]) => (todoState === 'done') === !!x.done && (todoCat === 'all' || (x.cat || 'personal') === todoCat));
  if (todoState === 'done') l.sort((a, b) => (b[1].doneAt || 0) - (a[1].doneAt || 0)); else sortTodo(l);
  const rr = Object.entries(S.routines).sort((a, b) => (a[1].time || '').localeCompare(b[1].time || ''));
  return `<h1>할 일</h1><p class="sub">업무·개인·공부·교회·가족 할 일을 한곳에.</p>
  <div class="g2"><section class="card">
    <div class="row2"><input type="text" id="tTitle" placeholder="할 일 입력 후 Enter" aria-label="할 일"><select id="tCat" aria-label="분야">${CATS.map(c => `<option value="${c[0]}"${todoCat === c[0] ? ' selected' : ''}>${c[1]}</option>`).join('')}</select><input type="date" id="tDue" value="${today()}" aria-label="마감일"><button class="btn pri" data-act="addtodo">추가</button></div>
    <div class="pills">${[['all','전체','']].concat(CATS).map(([k, n, c]) => `<button data-act="tcat" data-k="${k}" aria-pressed="${todoCat === k}">${c ? `<span class="dot" style="background:${c}"></span>` : ''}${n} ${k === 'all' ? open.length : open.filter(([, x]) => (x.cat || 'personal') === k).length}</button>`).join('')}</div>
    <div class="pills"><button data-act="tstate" data-k="open" aria-pressed="${todoState === 'open'}">남은 일</button><button data-act="tstate" data-k="done" aria-pressed="${todoState === 'done'}">완료</button></div>
    <ul>${l.length ? l.map(([id, x]) => todoRow(id, x)).join('') : '<li class="empty">' + (todoState === 'done' ? '완료한 일이 없습니다.' : '남은 일이 없습니다.') + '</li>'}</ul>
  </section><section class="card"><div class="hd"><h2>루틴 관리</h2><button class="btn sm" data-act="preset">추천 루틴 넣기</button></div>
    <div class="row2"><input type="time" id="rTime" value="07:00" aria-label="시간"><input type="text" id="rTitle" placeholder="매일 반복할 일" aria-label="루틴"></div>
    <div class="pills" id="rDays">${[1,2,3,4,5,6,0].map(i => `<button data-act="rday" data-k="${i}" aria-pressed="true">${WD[i]}</button>`).join('')}</div>
    <button class="btn pri" data-act="addroutine">루틴 추가</button>
    <ul style="margin-top:10px">${rr.length ? rr.map(([id, r]) => `<li class="li"><span class="tm">${esc(r.time)}</span><span class="tx"><span class="t">${esc(r.title)}</span><small>${(r.days || []).length === 7 ? '매일' : (r.days || []).slice().sort((a, b) => (a + 6) % 7 - (b + 6) % 7).map(i => WD[i]).join(' ')}</small></span><button class="x" data-act="delroutine" data-id="${esc(id)}" aria-label="삭제">×</button></li>`).join('') : '<li class="empty">아직 루틴이 없습니다.</li>'}</ul>
  </section></div>`;
}

/* 공부 */
function vStudy() {
  const s = SUB[studySub], done = s.lessons.filter(l => lessonDone(l.id)).length;
  if (!studyLesson || !s.lessons.find(l => l.id === studyLesson)) studyLesson = nextLesson(s).id;
  const L = s.lessons.find(l => l.id === studyLesson);
  const curStage = Math.min(...s.lessons.filter(l => !lessonDone(l.id)).map(l => l.stage).concat([s.stages.length - 1]));
  const notes = Object.entries(S.notes).filter(([, n]) => n.sub === s.id).sort((a, b) => (b[1].date || '').localeCompare(a[1].date || '') || (b[1].created || 0) - (a[1].created || 0));
  const isLang = s.lang !== 'ko-KR';
  const phr = (L.phrases || []).map((p, i) => { const pid = L.id + '-' + i; return `<div class="phr"><div class="o ${s.id === 'cn' ? 'zh' : ''}">${esc(p[0])}</div>${p[1] ? `<div class="p">${esc(p[1])}</div>` : ''}${p[2] ? `<div class="h">${esc(p[2])}</div>` : ''}<div class="m">${esc(p[3])}</div>
    <div class="act"><button class="btn sm" data-act="say" data-t="${esc(p[0])}" data-l="${s.lang}">듣기</button><button class="btn sm" data-act="slow" data-t="${esc(p[0])}" data-l="${s.lang}">천천히</button><button class="btn sm pri" data-act="shadow" data-t="${esc(p[0])}" data-l="${s.lang}" data-o="sc-${pid}">따라 말하기</button><button class="btn sm" data-act="rec" data-id="${pid}">녹음</button><button class="btn sm" data-act="play" data-id="${pid}" ${Speech.clips[pid] ? '' : 'hidden'}>내 목소리</button></div><div class="score" id="sc-${pid}"></div></div>`; }).join('');
  return `<p class="sub">교재로 매일 연습하고, 과외 선생님과 수업한 결과를 붙여 넣어 진도를 쌓습니다.</p>
  <div class="pills">${SUBJECTS.map(x => `<button data-act="sub" data-k="${x.id}" aria-pressed="${x.id === s.id}"><span class="dot" style="background:${x.color}"></span>${esc(x.name)}</button>`).join('')}</div>
  <div class="g2"><section class="card">
    <h2>${esc(s.name)}</h2><p class="muted" style="margin:4px 0 8px">최종 목표: ${esc(s.goal)}</p>
    <div class="prog"><i style="width:${Math.round(done / s.lessons.length * 100)}%"></i></div><p class="muted">1단계 ${done}/${s.lessons.length}과 완료</p>
    <div class="stages">${s.stages.map((g, i) => `<div class="stage${i === curStage ? ' cur' : i < curStage ? ' done' : ''}"><span class="no">${i + 1}</span><div><b>${esc(g.title)}</b> <span class="muted">${g.weeks}주</span><div class="muted">끝나면: ${esc(g.can)}</div></div></div>`).join('')}</div>
    <h3>전체 레슨</h3><div class="lessons">${s.lessons.map((l, i) => `<button class="lesson${l.id === L.id ? ' sel' : ''}" data-act="lesson" data-id="${l.id}"><span class="st${lessonDone(l.id) ? ' ok' : ''}">${lessonDone(l.id) ? '완료' : (i + 1) + '과'}</span><span class="tx">${esc(l.title)}</span></button>`).join('')}</div>
    ${new Set(s.lessons.map(l => l.stage)).size < s.stages.length ? '<p class="muted" style="margin-top:10px">다음 단계 교재는 이 단계를 마치면 과외 선생님에게 요청해 붙여 넣으면 됩니다.</p>' : ''}
  </section><section class="card">
    <div class="hd"><div><h2>${esc(L.title)}</h2><span class="muted">목표: ${esc(L.goal)}</span></div><button class="btn${lessonDone(L.id) ? ' on' : ''}" data-act="done" data-id="${L.id}">${lessonDone(L.id) ? '완료됨 ✓' : '완료 표시'}</button></div>
    ${L.text ? `<p>${esc(L.text)}</p>` : ''}${(L.points || []).map(p => `<div class="point">${esc(p)}</div>`).join('')}
    ${phr}
    ${(L.words || []).length ? `<h3>단어</h3><ul>${L.words.map(w => `<li class="li"><span class="tx"><span class="t ${s.id === 'cn' ? 'zh' : ''}">${esc(w[0])} ${w[1] ? `<small style="color:var(--acc)">${esc(w[1])}</small>` : ''}</span><small>${esc(w[2] ? w[2] + ' · ' : '')}${esc(w[3])}</small></span>${isLang ? `<button class="btn sm" data-act="say" data-t="${esc(w[0])}" data-l="${s.lang}">듣기</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${L.tpl ? `<h3>양식</h3><div class="note">${esc(L.tpl)}</div><button class="btn sm" data-act="ltpl">양식 복사</button>` : ''}
    <h3>과제</h3><p>${esc(L.task)}</p>
    ${L.ask ? `<div class="row2" style="margin:6px 0 10px"><button class="btn" data-act="lask">AI에게 시킬 문구 복사</button><span class="muted">Claude·제미나이에 붙여 넣으면 초안을 만들어 줍니다</span></div>` : ''}
    <div class="row2">${isLang && (L.phrases || []).length ? '<button class="btn" data-act="tocards">이 과 문장·단어 복습 카드로 담기</button>' : ''}<button class="btn sig" data-act="tutor">과외 수업 시작 문구 복사</button></div>
    <h3>과외 수업 결과 붙여넣기</h3>
    <textarea id="paste" rows="5" placeholder="과외 선생님이 수업 끝에 준 #수업 … 결과를 그대로 붙여 넣으세요"></textarea>
    <button class="btn pri" data-act="paste" style="margin-top:6px">진도 저장</button>
    <h3>진도 노트</h3>${notes.length ? notes.slice(0, 8).map(([id, n]) => `<div class="note"><div class="eh"><span>${md(n.date)} · ${esc(n.lesson || '')}</span><button class="x" data-act="delnote" data-id="${esc(id)}" aria-label="삭제">×</button></div>${n.good ? '잘한 것: ' + esc(n.good) + '\n' : ''}${n.weak ? '약한 것: ' + esc(n.weak) + '\n' : ''}${n.next ? '다음: ' + esc(n.next) : ''}</div>`).join('') : '<p class="empty">아직 수업 기록이 없습니다.</p>'}
  </section></div>`;
}
function tutorPrompt() {
  const s = SUB[studySub], L = s.lessons.find(l => l.id === studyLesson);
  const notes = Object.values(S.notes).filter(n => n.sub === s.id).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 3);
  const weak = Object.values(S.cards).filter(c => c.sub === s.id && c.lapses).sort((a, b) => b.lapses - a.lapses).slice(0, 6);
  return `오늘 ${s.name} 수업 시작합니다.
현재: ${s.stages[L.stage].title} / ${L.title} (목표: ${L.goal})
${(L.phrases || []).length ? '이번 과 핵심 문장:\n' + L.phrases.map(p => '- ' + p[0] + (p[1] ? ' (' + p[1] + ')' : '') + ' = ' + p[3]).join('\n') : (L.text ? '이번 과 내용: ' + L.text : '')}
과제: ${L.task}
${notes.length ? '최근 진도 노트:\n' + notes.map(n => `- ${n.date} ${n.lesson || ''} / 잘한 것: ${n.good || '-'} / 약한 것: ${n.weak || '-'}`).join('\n') : '최근 진도 노트: 없음(첫 수업)'}
${weak.length ? '자주 틀리는 것: ' + weak.map(c => c.front).join(', ') : ''}
복습 퀴즈로 시작해서, 이번 과를 실전 연습시켜 주세요. 수업 끝에는 정해진 양식(#수업 … / #단어)으로 결과를 출력해 주세요.`;
}
function parseResult(txt) {
  const lines = txt.replace(/```\w*/g, '').split(/\r?\n/).map(s => s.trim());
  const h = lines.find(l => l.startsWith('#수업'));
  const r = { sub: studySub, date: today(), lesson: '', good: '', weak: '', next: '', words: [] };
  if (h) {
    const m = h.replace('#수업', '').trim().split(/\s+/);
    const sb = SUBJECTS.find(s => m[0] && (s.name.replace(/\s/g, '').startsWith(m[0].replace(/\s/g, '')) || m[0].startsWith(s.name.slice(0, 2)) || s.id === m[0]));
    if (sb) { r.sub = sb.id; m.shift(); }
    if (m[0] && /^\d{4}-\d{2}-\d{2}$/.test(m[0])) r.date = m.shift();
    r.lesson = m.join(' ');
  }
  let inW = false;
  for (const l of lines) {
    if (l.startsWith('#단어')) { inW = true; continue; }
    if (l.startsWith('#')) { inW = false; continue; }
    if (inW && l.includes('|')) { const p = l.split('|').map(x => x.trim()); r.words.push(p.length >= 4 ? [p[0], p[1], p[2], p[3]] : p.length === 3 ? [p[0], p[1], '', p[2]] : [p[0], '', '', p[1] || '']); continue; }
    const kv = l.match(/^(잘한\s*것|약한\s*것|다음)\s*[:：]\s*(.*)$/);
    if (kv) r[kv[1].startsWith('잘') ? 'good' : kv[1].startsWith('약') ? 'weak' : 'next'] = kv[2];
  }
  return (h || r.words.length) ? r : null;
}

/* 복습 */
function vReview() {
  const list = dueCards(revSub).sort((a, b) => (a[1].due || '').localeCompare(b[1].due || '') || (a[1].created || 0) - (b[1].created || 0));
  const total = Object.values(S.cards).filter(c => !revSub || c.sub === revSub).length;
  const langSubs = SUBJECTS.filter(s => s.lang !== 'ko-KR').concat(Object.values(S.cards).some(c => c.sub === 'bible') ? [subOf('bible')] : []);
  let body;
  if (!list.length) body = `<div class="flash"><div class="front">오늘 복습 끝</div><div class="back">${total ? '다음 카드는 정해진 날에 다시 나옵니다.' : '공부 메뉴에서 ‘복습 카드로 담기’를 누르거나, 과외 결과를 붙여 넣으면 카드가 생깁니다.'}</div></div>`;
  else {
    const [id, c] = list[0], s = subOf(c.sub);
    body = `<div class="flash">${revListen && !revShow ? '<div class="back">듣고 뜻을 떠올려 보세요</div>' : `<div class="front ${c.sub === 'cn' ? 'zh' : ''}${c.front.length > 30 ? ' long' : ''}">${esc(c.front)}</div>`}
      ${revShow ? `${revListen ? `<div class="front ${c.sub === 'cn' ? 'zh' : ''}${c.front.length > 30 ? ' long' : ''}">${esc(c.front)}</div>` : ''}${c.pr ? `<div class="p">${esc(c.pr)}</div>` : ''}${c.ko ? `<div class="back">${esc(c.ko)}</div>` : ''}<div class="back"><b>${esc(c.back)}</b></div>` : ''}
      <div class="row2" style="justify-content:center"><button class="btn" data-act="say" data-t="${esc(c.front)}" data-l="${s.lang}">듣기</button><button class="btn" data-act="shadow" data-t="${esc(c.front)}" data-l="${s.lang}" data-o="sc-rev">따라 말하기</button></div><div class="score" id="sc-rev"></div></div>
      ${revShow ? `<div class="big2"><button class="btn" data-act="again" data-id="${esc(id)}">다시 (1)</button><button class="btn pri" data-act="know" data-id="${esc(id)}">알아요 (2)</button></div>` : `<div class="big2"><button class="btn pri" style="grid-column:1/-1" data-act="reveal">정답 보기 (Space)</button></div>`}`;
  }
  return `<p class="sub">틀린 것은 내일, 맞힌 것은 3일 → 7일 → 14일 뒤에 다시 나옵니다. 오늘 남은 카드 <b>${list.length}</b>장 / 전체 ${total}장</p>
  <div class="pills"><button data-act="revsub" data-k="" aria-pressed="${!revSub}">전체</button>${langSubs.map(s => `<button data-act="revsub" data-k="${s.id}" aria-pressed="${revSub === s.id}"><span class="dot" style="background:${s.color}"></span>${esc(s.name)} ${dueCards(s.id).length}</button>`).join('')}<button data-act="revlisten" aria-pressed="${revListen}">듣기 모드</button></div>
  <div style="max-width:640px">${body}</div>`;
}

/* 일기 */
function vDiary() {
  if (!S.settings.crypto) return `<div class="lock card"><h2>일기 비밀문구 만들기</h2><p class="muted">일기는 이 비밀문구로 암호화되어 저장됩니다. 저장소에는 알아볼 수 없는 글자만 남습니다.<br><b style="color:var(--bad)">비밀문구를 잊으면 누구도 일기를 복구할 수 없습니다.</b> 종이에 적어 안전한 곳에 두세요.</p>
    <div class="row2" style="margin:12px 0"><input type="password" id="pw1" placeholder="비밀문구 (8자 이상)" aria-label="비밀문구"><input type="password" id="pw2" placeholder="한 번 더" aria-label="비밀문구 확인"></div>
    <label class="muted"><input type="checkbox" id="pwRem" checked> 이 기기에서는 다시 묻지 않기</label><br><br><button class="btn pri" data-act="pwset">만들기</button></div>`;
  if (!Crypt.key) return `<div class="lock card"><h2>일기 잠금 해제</h2><p class="muted">비밀문구를 입력하세요.</p><div class="row2" style="margin:12px 0"><input type="password" id="pw" placeholder="비밀문구" aria-label="비밀문구"><button class="btn pri" data-act="unlock">열기</button></div><label class="muted"><input type="checkbox" id="pwRem" checked> 이 기기에서는 다시 묻지 않기</label></div>`;
  const e = S.diary[sel] || {}, txt = dPend && dPend.date === sel ? dPend.text : (DEC[sel] ? DEC[sel].text : ''), mood = dPend && dPend.date === sel ? dPend.mood : e.mood;
  const q = diaryQ.trim().toLowerCase();
  const past = Object.keys(S.diary).filter(d => d !== sel && (!q || (DEC[d] && DEC[d].text.toLowerCase().includes(q)))).sort().reverse().slice(0, q ? 60 : 10);
  return `<p class="sub">암호화되어 저장됩니다. 자동 저장.</p>
  <div class="g2"><section class="card">
    <div class="hd"><div class="row2"><button class="btn sm" data-act="dprev" aria-label="이전 날">◀</button><b>${md(sel)}</b><button class="btn sm" data-act="dnext" aria-label="다음 날">▶</button>${sel !== today() ? '<button class="btn sm" data-act="dtoday">오늘</button>' : ''}</div><span class="muted" id="dstat">${dPend ? '저장 중…' : e.updated ? '저장됨 ' + new Date(e.updated).toTimeString().slice(0, 5) : ''}</span></div>
    <div class="moods">${MOODS.map(([n, c], i) => `<button data-act="mood" data-k="${i + 1}" aria-pressed="${mood === i + 1}"><span class="dot" style="background:${c}"></span>${n}</button>`).join('')}</div>
    ${dReadOf() ? `<article class="paper"><div class="pdate">${md(sel)}${mood ? ` · <span class="dot" style="background:${MOODS[mood - 1][1]}"></span> ${MOODS[mood - 1][0]}` : ''}</div>${txt.trim() || (e.photos || []).length ? richText(txt, e.photos) : '<p class="muted">아직 쓴 일기가 없습니다.</p>'}</article>
    <div class="row2" style="margin-top:10px"><button class="btn" data-act="dread">✏️ 고쳐 쓰기</button></div>` : `<textarea id="dText" rows="12" placeholder="오늘 있었던 일, 감사한 일, 내일의 다짐…" aria-label="일기">${esc(txt)}</textarea>
    <div class="row2" style="margin:8px 0;flex-wrap:wrap"><button class="btn sm" data-act="dread">📖 예쁘게 보기</button><button class="btn sm" data-act="txhd" data-k="dText">■ 소제목</button>${txt.trim() ? '' : '<button class="btn sm" data-act="dtpl">틀 넣기</button>'}<span class="muted" style="font-size:13px">사진의 <b>↳ 글에 넣기</b>로 사진 자리를 정해요</span></div>
    <div class="phs">${phThumbs(e.photos, 'diary:' + sel)}${phAdd('diary:' + sel)}</div>`}
    ${S.diary[sel] || txt ? `<div class="row2" style="margin-top:14px;justify-content:flex-end"><button class="btn sm del" data-act="ddel">🗑 이 날 일기 지우기</button></div>` : ''}
  </section><section class="card"><h2>지난 일기</h2><input type="search" id="dSearch" value="${esc(diaryQ)}" placeholder="검색" aria-label="지난 일기 검색" style="width:100%;margin:10px 0">
    ${past.map(d => `<div class="entry"><div class="eh"><a href="#diary" data-act="dgo" data-k="${d}">${md(d)}</a>${S.diary[d].mood ? `<span class="dot" style="background:${MOODS[S.diary[d].mood - 1][1]}"></span>` : ''}${(S.diary[d].photos || []).length ? ` <small class="muted">📷 ${S.diary[d].photos.length}</small>` : ''}</div><p>${esc(((DEC[d] && DEC[d].text) || '').slice(0, 120))}</p></div>`).join('') || '<p class="empty">' + (q ? '검색 결과가 없습니다.' : '아직 지난 일기가 없습니다.') + '</p>'}
  </section></div>`;
}
function queueDiary(patch) {
  const base = dPend && dPend.date === sel ? dPend : { date: sel, mood: (S.diary[sel] || {}).mood || 0, text: DEC[sel] ? DEC[sel].text : '' };
  dPend = { ...base, ...patch }; clearTimeout(dTimer); dTimer = setTimeout(flushDiary, 800);
  const st = $('dstat'); if (st) st.textContent = '저장 중…';
}
async function flushDiary() {
  clearTimeout(dTimer); if (!dPend || !Crypt.key) return;
  const p = dPend; dPend = null;
  const phs = (S.diary[p.date] || {}).photos || [];
  if (!p.text.trim() && !p.mood && !phs.length) { if (S.diary[p.date]) del('diary', p.date); return; }
  const enc = await Crypt.enc(p.text);
  DEC[p.date] = { enc, text: p.text };
  put('diary', p.date, { enc, mood: p.mood, updated: Date.now(), ...(phs.length ? { photos: phs } : {}) });
  const st = $('dstat'); if (st && route === 'diary') st.textContent = '저장됨 ' + new Date().toTimeString().slice(0, 5);
}
window.addEventListener('pagehide', flushDiary);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDiary(); });

/* ───────── 사진: 폰에서 찍은 사진을 줄여서 저장 (일기 사진은 일기 비밀문구로 잠금) ───────── */
const PH = {};
async function shrink(file) {
  const img = await new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => no(new Error('사진을 읽지 못했습니다')); i.src = u; });
  let max = 1280, q = 0.75, out = '';
  for (let k = 0; k < 6; k++) {
    const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * r)); c.height = Math.max(1, Math.round(img.naturalHeight * r));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL('image/jpeg', q); if (out.length < 450000) return out;
    max = Math.round(max * 0.8); q = Math.max(0.5, q - 0.08);
  }
  return out;
}
async function photoSave(dataUrl, enc) {
  const id = uid(), doc = enc ? { enc: await Crypt.enc(dataUrl), at: Date.now() } : { data: dataUrl, at: Date.now() };
  PH[id] = dataUrl;
  if (Store.mode === 'cloud') await Store.refs.photos.doc(id).set(doc);
  else localStorage.setItem('myportal-ph-' + id, JSON.stringify(doc));
  return id;
}
async function photoLoad(id) {
  if (PH[id]) return; PH[id] = 'loading';
  try {
    let d = null;
    if (Store.mode === 'cloud') { const x = await Store.refs.photos.doc(id).get(); d = x.exists ? x.data() : null; }
    else d = JSON.parse(localStorage.getItem('myportal-ph-' + id) || 'null');
    PH[id] = !d ? 'err' : d.enc ? (Crypt.key ? await Crypt.dec(d.enc) : 'locked') : d.data;
  } catch (e) { PH[id] = 'err'; }
  document.querySelectorAll(`img[data-ph="${id}"]`).forEach(i => { const v = PH[id]; if (/^data:/.test(v)) i.src = v; else i.alt = v === 'locked' ? '잠긴 사진' : '사진을 열 수 없음'; });
}
function photoDel(id) { delete PH[id]; if (Store.mode === 'cloud') Store.refs.photos.doc(id).delete().catch(() => {}); else localStorage.removeItem('myportal-ph-' + id); }
const phThumbs = (ids, ctx) => (ids || []).map(id => { if (!PH[id]) setTimeout(() => photoLoad(id), 0); const v = PH[id];
  return `<span class="ph"><img data-ph="${esc(id)}"${/^data:/.test(v || '') ? ` src="${v}"` : ''} alt="사진" data-act="phview" data-id="${esc(id)}"><button class="x" data-act="phdel" data-id="${esc(id)}" data-k="${esc(ctx)}" aria-label="사진 지우기">×</button><b class="phn">${(ids || []).indexOf(id) + 1}</b><button class="phin" data-act="phins" data-id="${esc(id)}" data-k="${esc(ctx)}" aria-label="사진 ${(ids || []).indexOf(id) + 1}을 글에 넣기">↳ 글에 넣기</button></span>`; }).join('');
/* 글 속 사진: [사진1] 표시 자리에 사진이 들어갑니다 */
const PHTOK = /\[사진\s*(\d+)\]/g;
const phCaret = {};
document.addEventListener('focusout', e => { if (e.target.id === 'dText' || e.target.id === 'bReview') phCaret[e.target.id] = e.target.selectionStart; });
document.addEventListener('mousedown', e => { if (e.target.closest('[data-act=txhd]')) e.preventDefault(); }); // 글쓰기 칸 커서를 그대로 둠
function phInsertAt(text, pos, toks) {
  text = text || ''; if (pos == null || pos > text.length) pos = text.length;
  const before = text.slice(0, pos), after = text.slice(pos), ins = toks.map(n => `[사진${n}]`).join('\n'), head = before + (before && !before.endsWith('\n') ? '\n' : '') + ins;
  phInsertAt.end = head.length; return head + (after.startsWith('\n') ? '' : '\n') + after;
}
function phRenum(text, n) { return (text || '').replace(PHTOK, (m, k) => +k === n ? '' : +k > n ? `[사진${+k - 1}]` : m).replace(/\n{3,}/g, '\n\n'); }
function richText(text, ids) {
  ids = ids || []; const used = new Set();
  const fig = n => { const id = ids[n - 1]; if (!id) return ''; used.add(id); if (!PH[id]) setTimeout(() => photoLoad(id), 0); const v = PH[id];
    return `<figure class="pfig"><img data-ph="${esc(id)}"${/^data:/.test(v || '') ? ` src="${v}"` : ''} alt="사진 ${n}" data-act="phview" data-id="${esc(id)}"></figure>`; };
  const html = (text || '').split(/\n{2,}/).map(par => {
    const parts = par.split(/(\[사진\s*\d+\])/);
    return parts.map(p => { const m = /^\[사진\s*(\d+)\]$/.exec(p); if (m) return fig(+m[1]);
      const t = p.replace(/^\n+|\n+$/g, ''); if (!t.trim()) return '';
      return t.split('\n').map(l => /^■/.test(l) ? `<h4>${esc(l.replace(/^■\s*/, ''))}</h4>` : l.trim() ? `<p>${esc(l)}</p>` : '').join(''); }).join('');
  }).join('');
  const rest = ids.filter(id => !used.has(id));
  return html + (rest.length ? `<div class="pgal">${rest.map(id => { if (!PH[id]) setTimeout(() => photoLoad(id), 0); const v = PH[id]; return `<img data-ph="${esc(id)}"${/^data:/.test(v || '') ? ` src="${v}"` : ''} alt="사진" data-act="phview" data-id="${esc(id)}">`; }).join('')}</div>` : '');
}
async function phIns(id, ctx) {
  const { kind, id: oid } = phOwner(ctx), ta = $(kind === 'diary' ? 'dText' : 'bReview'); if (!ta) return;
  const ids = kind === 'diary' ? (S.diary[oid] || {}).photos || [] : (S.books[oid] || {}).photos || [], n = ids.indexOf(id) + 1; if (!n) return;
  const pos = phCaret[ta.id] != null ? phCaret[ta.id] : ta.value.length;
  ta.value = phInsertAt(ta.value, pos, [n]); phCaret[ta.id] = phInsertAt.end;
  if (kind === 'diary') { queueDiary({ text: ta.value }); await flushDiary(); } else bookReviewSave({}, true);
  toast(`[사진${n}]을 글에 넣었습니다 · 📖 예쁘게 보기에서 확인하세요`);
}
const phAdd = ctx => `<label class="btn sm phadd">📷 사진 올리기<input type="file" accept="image/*" multiple hidden data-phup="${esc(ctx)}"></label>`;
function phOwner(ctx) { const [kind, id] = [ctx.slice(0, ctx.indexOf(':')), ctx.slice(ctx.indexOf(':') + 1)]; return { kind, id }; }
async function phUpload(input) {
  const { kind, id } = phOwner(input.dataset.phup), files = [...input.files]; input.value = '';
  if (!files.length) return;
  if (kind === 'diary' && !Crypt.key) { toast('일기를 먼저 열어 주세요'); return; }
  toast('사진 올리는 중… (' + files.length + '장)');
  const ids = [];
  for (const f of files) { try { ids.push(await photoSave(await shrink(f), kind === 'diary')); } catch (e) { toast('사진 저장 실패: ' + (e.code || e.message)); } }
  if (!ids.length) return;
  if (kind === 'book') { const b = S.books[id]; if (b) { const ta = $('bReview'), all = [...(b.photos || []), ...ids], toks = ids.map(x => all.indexOf(x) + 1);
    const cur = ta ? ta.value : (b.review || {}).text || '', txt = phInsertAt(cur, phCaret.bReview, toks); phCaret.bReview = phInsertAt.end; if (ta) ta.value = txt;
    put('books', id, { ...b, photos: all, review: { ...(b.review || {}), text: txt, updated: Date.now() } }); } }
  if (kind === 'diary') {
    await flushDiary();
    const e = S.diary[id], all = [...((e || {}).photos || []), ...ids], text = phInsertAt(DEC[id] ? DEC[id].text : '', phCaret.dText, ids.map(x => all.indexOf(x) + 1)), enc = await Crypt.enc(text); phCaret.dText = phInsertAt.end;
    DEC[id] = { enc, text };
    put('diary', id, { enc, mood: (e || {}).mood || 0, updated: Date.now(), photos: all });
  }
  toast('사진 ' + ids.length + '장을 올렸습니다');
}
async function phRemove(id, ctx) {
  const { kind, id: oid } = phOwner(ctx);
  if (!confirm('이 사진을 지울까요?')) return;
  const col = kind === 'book' ? 'books' : 'diary', o = S[col][oid]; if (!o) return;
  const n = (o.photos || []).indexOf(id) + 1, photos = (o.photos || []).filter(x => x !== id);
  if (kind === 'book') put(col, oid, { ...o, photos, review: o.review ? { ...o.review, text: phRenum(o.review.text, n) } : o.review });
  else { await flushDiary(); const text = phRenum(DEC[oid] ? DEC[oid].text : '', n), enc = await Crypt.enc(text); DEC[oid] = { enc, text }; put(col, oid, { ...S.diary[oid], enc, photos }); }
  photoDel(id);
}
function phView(id) {
  const v = PH[id]; if (!/^data:/.test(v || '')) return;
  const d = document.createElement('div'); d.className = 'phbig'; d.innerHTML = `<img src="${v}" alt="사진"><button class="btn sm" aria-label="닫기">닫기</button>`;
  d.addEventListener('click', () => d.remove()); document.body.appendChild(d);
}

/* 독서 */
const BTPL = '■ 이 책을 고른 이유\n\n■ 기억에 남는 내용·구절\n\n■ 느낀 점\n\n■ 나에게 적용할 점\n\n■ 이런 사람에게 추천해요\n';
/* 이미 쓴 일기·독후감은 '예쁘게 보기'로 열고, 처음 쓰는 날·책은 글쓰기로 엽니다 (열 때 한 번 정하고, 쓰는 중에는 바뀌지 않음) */
let dMode = { k: null, read: false }, bMode = { k: null, read: false };
const hasRev = b => !!(b && ((b.review && (b.review.text || b.review.line)) || (b.photos || []).length));
function dReadOf() { if (!Store.loaded) return !!S.diary[sel]; if (dMode.k !== sel) dMode = { k: sel, read: !!S.diary[sel] }; return dMode.read; }
function bReadOf(id, b) { if (!Store.loaded) return hasRev(b); if (bMode.k !== id) bMode = { k: id, read: hasRev(b) }; return bMode.read; }
function bookReview(id, b) {
  const r = b.review || {};
  if (bReadOf(id, b)) return `<div class="hd" style="margin-top:14px"><h3 style="margin:0">독후감 · 서평</h3><button class="btn sm" data-act="bread">✏️ 고쳐 쓰기</button></div>
    <article class="paper"><div class="pdate">${esc(b.author || '')}${r.updated ? (b.author ? ' · ' : '') + md(ymd(new Date(r.updated))) : ''}</div><h2 class="ptitle">${esc(b.title)}</h2>
      ${r.stars ? `<div class="pstars">${'★'.repeat(r.stars)}<span>${'★'.repeat(5 - r.stars)}</span></div>` : ''}
      ${r.line ? `<blockquote>${esc(r.line)}</blockquote>` : ''}
      ${r.text || (b.photos || []).length ? richText(r.text, b.photos) : '<p class="muted">아직 독후감이 없습니다.</p>'}</article>`;
  return `<div class="hd" style="margin-top:14px"><h3 style="margin:0">독후감 · 서평</h3><button class="btn sm" data-act="bread">📖 예쁘게 보기</button></div>
    <div class="stars" role="group" aria-label="별점">${[1, 2, 3, 4, 5].map(n => `<button data-act="bstar" data-k="${n}" aria-pressed="${(r.stars || 0) >= n}" aria-label="${n}점">★</button>`).join('')}${r.stars ? `<small class="muted">${r.stars}점</small>` : '<small class="muted">별점</small>'}</div>
    <input type="text" id="bLine" value="${esc(r.line || '')}" placeholder="한 줄 평 (예: 다시 읽고 싶은 따뜻한 책)" aria-label="한 줄 평" style="margin:6px 0">
    <textarea id="bReview" rows="8" placeholder="책을 읽고 느낀 점, 기억하고 싶은 내용, 나에게 적용할 점을 자유롭게 적어 보세요" aria-label="독후감">${esc(r.text || '')}</textarea>
    <div class="row2" style="margin-top:6px;flex-wrap:wrap"><button class="btn sm" data-act="txhd" data-k="bReview">■ 소제목</button>${r.text ? '' : '<button class="btn sm" data-act="btpl">독후감 틀 넣기</button>'}<label class="muted"><input type="checkbox" id="bShare"${r.share ? ' checked' : ''}> 가족방에 독후감 보여 주기</label><button class="btn sm pri" data-act="brsave" style="margin-left:auto">저장</button></div>
    ${r.updated ? `<p class="muted" style="margin:4px 0 0">저장됨 · ${md(ymd(new Date(r.updated)))}</p>` : ''}
    <h3>사진</h3><p class="muted" style="margin-top:-4px">책 표지, 밑줄 친 쪽 등 · 사진의 <b>↳ 글에 넣기</b>를 누르면 커서 자리에 [사진1]이 들어가고, 📖 예쁘게 보기에서 그 자리에 사진이 나옵니다</p>
    <div class="phs">${phThumbs(b.photos, 'book:' + id)}${phAdd('book:' + id)}</div>`;
}
function bookReviewSave(patch, quiet) {
  const b = S.books[bookSel]; if (!b) return;
  const r = { ...(b.review || {}), line: val('bLine') ?? '', text: ($('bReview') || {}).value ?? '', share: !!($('bShare') || {}).checked, ...patch, updated: Date.now() };
  const d = { ...b, review: r };
  if (quiet) { S.books = { ...S.books, [bookSel]: d }; persist('books', bookSel, d); famStats(); return; }
  put('books', bookSel, d);
}
function vBooks() {
  const bs = Object.entries(S.books).sort((a, b) => (b[1].created || 0) - (a[1].created || 0));
  if (bookSel && !S.books[bookSel]) bookSel = null;
  if (!bookSel && bs.length) bookSel = (bs.find(([, b]) => b.status === 'reading') || bs[0])[0];
  const y = String(new Date().getFullYear());
  const groups = [['reading','읽는 중'],['want','읽고 싶은 책'],['done','다 읽음']];
  let det = '<p class="empty">왼쪽에서 책을 고르세요.</p>';
  if (bookSel) {
    const b = S.books[bookSel], p = bookPage(bookSel), pct = b.pages ? Math.min(100, Math.round(p / b.pages * 100)) : 0;
    const rs = Object.entries(S.reads).filter(([, r]) => r.book === bookSel).sort((a, c) => (c[1].date || '').localeCompare(a[1].date || ''));
    const delBtn = `<div class="row2" style="margin-top:16px;justify-content:flex-end"><button class="btn sm del" data-act="delbook">🗑 이 책 지우기</button></div>`;
    det = `<div class="hd"><div><h2>${esc(b.title)}</h2><span class="muted">${esc(b.author || '')}${b.pages ? ' · 총 ' + b.pages + '쪽' : ''}</span></div>
      <select id="bSt" aria-label="상태">${groups.map(([k, n]) => `<option value="${k}"${b.status === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      ${b.pages ? `<div class="prog"><i style="width:${pct}%"></i></div><p class="muted">${p}쪽까지 · ${pct}%</p>` : ''}
      <div class="row2"><input type="date" id="eDate" value="${today()}" aria-label="날짜"><input type="number" id="eTo" placeholder="몇 쪽까지" aria-label="쪽"></div>
      <textarea id="eNote" rows="3" style="margin-top:8px" placeholder="느낀 점, 인상 깊은 구절" aria-label="독서 메모"></textarea>
      <div class="row2" style="margin-top:6px"><button class="btn pri" data-act="addread">기록</button></div>
      ${bookReview(bookSel, b)}
      <h3>기록 ${rs.length}개</h3>${rs.map(([id, r]) => `<div class="entry"><div class="eh"><span>${md(r.date)}${r.to ? ' · ' + esc(r.to) + '쪽까지' : ''}</span><button class="x" data-act="delread" data-id="${esc(id)}" aria-label="삭제">×</button></div>${r.note ? `<p>${esc(r.note)}</p>` : ''}</div>`).join('')}${delBtn}`;
  }
  return `<p class="sub">올해 다 읽은 책 ${bs.filter(([, b]) => b.status === 'done' && (b.finished || '').startsWith(y)).length}권</p>
  <div class="g2"><section class="card"><div class="row2"><input type="text" id="bTitle" placeholder="책 제목" aria-label="책 제목"><input type="text" id="bAuthor" placeholder="지은이" aria-label="지은이"><input type="number" id="bPages" placeholder="쪽수" aria-label="쪽수"><button class="btn pri" data-act="addbook">추가</button></div>
    ${groups.map(([k, n]) => { const l = bs.filter(([, b]) => b.status === k); return l.length ? `<h3>${n}</h3>` + l.map(([id, b]) => `<button class="lesson${id === bookSel ? ' sel' : ''}" style="margin-bottom:6px" data-act="book" data-id="${esc(id)}"><span class="tx"><b>${esc(b.title)}</b><br><small>${esc(b.author || '')}${b.pages ? ' · ' + bookPage(id) + '/' + b.pages + '쪽' : ''}</small></span></button>`).join('') : ''; }).join('') || '<p class="empty">읽는 책을 추가하세요.</p>'}
  </section><section class="card">${det}</section></div>`;
}

/* 신앙 */
/* 받은 편지함: 밴드에서 '공유'로 들어온 말씀·주보 PDF (이 기기에 보관) */
const Inbox = {
  db() { return new Promise((ok, no) => { const r = indexedDB.open('myportal-inbox', 1); r.onupgradeneeded = () => { r.result.createObjectStore('inbox', { keyPath: 'id' }); r.result.createObjectStore('files', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
  async all(store) { const d = await this.db(); return new Promise((ok, no) => { const q = d.transaction(store).objectStore(store).getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => no(q.error); }); },
  async put(store, v) { const d = await this.db(); return new Promise((ok, no) => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).put(v); t.oncomplete = ok; t.onerror = () => no(t.error); }); },
  async del(store, id) { const d = await this.db(); return new Promise((ok, no) => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).delete(id); t.oncomplete = ok; t.onerror = () => no(t.error); }); }
};
let FILES = [], sharedText = '';
async function loadFiles() { try { FILES = (await Inbox.all('files')).sort((a, b) => b.at - a.at); } catch (e) { FILES = []; } if (route === 'faith') render(); }
async function takeShared() {
  if (!/[?&]shared=/.test(location.search)) return;
  history.replaceState(null, '', location.pathname + '#faith');
  try {
    const items = (await Inbox.all('inbox')).sort((a, b) => a.at - b.at);
    const texts = items.map(i => i.text).filter(Boolean), nf = items.reduce((n, i) => n + (i.files || []).length, 0);
    if (texts.length) sharedText = texts[texts.length - 1];
    for (const i of items) await Inbox.del('inbox', i.id);
    if (texts.length) faithTab = 'qt';
    toast(texts.length && nf ? '말씀과 파일을 받았습니다' : texts.length ? '밴드에서 받은 말씀을 넣었습니다. 묵상을 적어 보세요' : nf ? '주보 파일을 받았습니다' : '받은 내용이 없습니다');
  } catch (e) { toast('받은 내용을 읽지 못했습니다'); }
  await loadFiles();
  const pdf = FILES.find(f => /pdf/i.test(f.type || f.name) && Date.now() - f.at < 600000);
  if (pdf) importJuboFile(pdf.data || await pdf.blob.arrayBuffer(), pdf.name); else render();
}
const guessPassage = t => { const m = (t || '').match(/([가-힣]{1,8})\s*(\d{1,3})\s*(장|편|:)\s*(?:(\d{1,3})\s*절?)?(?:\s*[-~]\s*(\d{1,3})\s*절?)?/); return m ? (m[1] + ' ' + m[2] + (m[4] ? ':' + m[4] + (m[5] ? '-' + m[5] : '') : m[3] === ':' ? '' : m[3])) : ''; };
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';

/* ───────── 신앙: 주보 · 숙제 · 묵상 · 기도 · 가정기도회 ───────── */
const DAYS = ['주일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const DAYS_S = ['주일', '월', '화', '수', '목', '금', '토'];
let faithTab = 'week', hwDay = null, hwShow = {}, pdfBusy = '', juboDraft = null;
const weekStart = s => addDays(s, -parse(s).getDay());
/* 주일에 새 주보를 올리기 전까지는 지난 주 자료를 그대로 보여 줍니다 (주일 하루 여유) */
const curWeekId = () => { const ids = Object.keys(S.hw).concat(Object.keys(S.jubo)).filter(d => d <= today() && d > addDays(today(), parse(today()).getDay() === 0 ? -8 : -7)).sort(); return ids.pop() || weekStart(today()); };
/* 신앙 화면에서 지난 주를 골라 다시 볼 수 있습니다 (자료는 주마다 따로 남아 있어요) */
let faithWk = null;
const viewWeekId = () => route === 'faith' && faithWk && (S.hw[faithWk] || S.jubo[faithWk]) ? faithWk : curWeekId();
const HW = () => S.hw[viewWeekId()];
const JB = () => S.jubo[viewWeekId()];
function faithWkBar() {
  const cur = curWeekId(), ids = [...new Set(Object.keys(S.hw).concat(Object.keys(S.jubo)))].filter(d => d <= cur || d === cur).sort().reverse();
  if (ids.length < 2 && !faithWk) return '';
  const v = viewWeekId(), lab = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일 주${d === cur ? ' (이번 주)' : ''}`;
  return `<div class="row2 fwk" style="margin:0 0 10px;align-items:center"><label class="muted hsmall" for="fWk">📅 지난 주 다시 보기</label><select id="fWk" aria-label="주 고르기">${ids.map(d => `<option value="${d}"${d === v ? ' selected' : ''}>${lab(d)}</option>`).join('')}</select>${v !== cur ? `<button class="btn sm" data-act="fwknow">이번 주로</button>` : ''}</div>${v !== cur ? `<p class="pbad hsmall" style="margin:0 0 10px">지난 주(${lab(v)}) 자료를 보고 있어요.</p>` : ''}`;
}
const dayIdx = s => DAYS.indexOf(s.replace(/\s/g, '')) >= 0 ? DAYS.indexOf(s.replace(/\s/g, '')) : DAYS_S.indexOf(s.replace(/요일|\s/g, ''));
const todayHwDay = () => { const h = HW(); if (!h) return null; const d = DAYS[parse(today()).getDay()]; return h.days && h.days[d] ? d : null; };
const hwDone = (h, d) => !!(h && h.done && h.done[d]);

/* PDF → 글줄 묶음 */
async function loadPdfjs() {
  if (window.pdfjsLib) return;
  let dir = 'lib/';
  try { await loadScript(dir + 'pdf.min.js'); } catch (e) { dir = ''; await loadScript('pdf.min.js'); }
  pdfjsLib.GlobalWorkerOptions.workerSrc = dir + 'pdf.worker.min.js';
}
function toLines(items) {
  items.sort((a, b) => b.y - a.y || a.x - b.x);
  const L = [];
  for (const it of items) {
    const l = L[L.length - 1];
    if (l && Math.abs(l.y - it.y) < Math.max(2, it.h * 0.45)) l.items.push(it); else L.push({ y: it.y, h: it.h, items: [it] });
  }
  const out = []; let prevY = null, prevH = 10;
  for (const l of L) {
    l.items.sort((a, b) => a.x - b.x);
    let s = '', end = null;
    for (const it of l.items) { if (end != null && it.x - end > it.h * 0.22 && !/\s$/.test(s)) s += ' '; s += it.s; end = it.x + it.w; }
    s = s.replace(/\s+/g, ' ').trim(); if (!s) continue;
    if (prevY != null && prevY - l.y > Math.max(prevH, l.h) * 2.1) out.push('');
    out.push(s); prevY = l.y; prevH = l.h;
  }
  return out;
}
function splitByGap(items, x0, x1) {
  const w = Math.ceil(x1 - x0); if (w < 60 || items.length < 6) return [items];
  const cov = new Uint16Array(w + 1);
  for (const it of items) for (let x = Math.max(0, Math.floor(it.x - x0)); x <= Math.min(w, Math.ceil(it.x + it.w - x0)); x++) cov[x]++;
  const lines = new Set(items.map(i => Math.round(i.y))).size, lim = Math.max(1, Math.floor(lines * 0.06));
  let best = null, run = 0;
  for (let x = Math.floor(w * 0.25); x <= Math.floor(w * 0.85); x++) { if (cov[x] <= lim) { run++; if (run >= 4 && (!best || run > best.len)) best = { at: x0 + x - run / 2, len: run }; } else run = 0; }
  if (!best) return [items];
  const A = items.filter(i => i.x + i.w / 2 < best.at), B = items.filter(i => i.x + i.w / 2 >= best.at);
  return A.length && B.length ? [...splitByGap(A, x0, best.at), ...splitByGap(B, best.at, x1)] : [items];
}
async function pdfBlocks(buf) {
  await loadPdfjs();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false }).promise, blocks = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), W = page.view[2], tc = await page.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 9, s: i.str }));
    const halves = W > page.view[3] ? [[0, W / 2], [W / 2, W]] : [[0, W]];
    halves.forEach(([a, b], hi) => {
      const its = items.filter(i => i.x + i.w / 2 >= a && i.x + i.w / 2 < b);
      // 아래쪽 기도 상자처럼 단 안이 다시 둘로 나뉜 곳은 띠를 나눠 따로 자름
      const cut = its.filter(i => /교회와\s*복음을\s*위한|성도를\s*위한\s*기도/.test(i.s)).reduce((m, i) => Math.max(m, i.y + i.h), -1);
      const bands = cut > 0 ? [its.filter(i => i.y > cut + 1), its.filter(i => i.y <= cut + 1)] : [its];
      bands.forEach((band, bi) => splitByGap(band, a, b).forEach((g, gi) => { const lines = toLines(g); if (lines.length) blocks.push({ p, c: hi, b: bi, g: gi, lines }); }));
    });
  }
  return blocks;
}

/* 글줄 묶음 → 주보 한 주 */
const qJoin = (arr, l) => { if (arr.length) arr[arr.length - 1] += ' ' + l; };
function parseJubo(blocks) {
  const all = blocks.map(b => b.lines.join('\n')).join('\n');
  const J = { sched: [], news: [], am: [], pm: [], pmq: null, meal: [], church: [], saints: [], family: null };
  const H = { date: '', intro: '', memory: '', days: {} };
  const m = all.match(/주후\s*(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})/); if (m) J.date = H.date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  const findB = re => blocks.find(b => b.lines.some(l => re.test(l)));
  const after = (b, re) => { const i = b.lines.findIndex(l => re.test(l)); return b.lines.slice(i + 1); };
  // 가정성경읽기 (요일별 질문)
  for (const b of blocks) {
    let cur = null;
    for (const l of b.lines) {
      const d = l.match(/^(주일|[월화수목금토]요일)\s*\(([^)]+)\)\s*$/);
      if (d) { cur = H.days[d[1]] = { range: d[2].trim(), qs: [] }; continue; }
      if (!cur) continue;
      if (!l || /^(이번\s*주|암송|가정성경읽기|[“"])/.test(l)) { if (l === '') continue; cur = null; continue; }
      const q = l.match(/^(\d{1,2})\.\s*(.+)/);
      if (q) cur.qs.push({ q: q[2] }); else if (cur.qs.length) cur.qs[cur.qs.length - 1].q += ' ' + l;
    }
  }
  const ib = findB(/^가정성경읽기/); if (ib) { const t = after(ib, /^가정성경읽기/).join(' '); const im = t.match(/[“"](.+?)[”"]\s*\(([^)]+)\)/); if (im) H.intro = im[1] + ' (' + im[2] + ')'; }
  for (const b of blocks.filter(b => b.lines.some(l => /암송/.test(l))).concat(blocks)) { const t = b.lines.join(' ').replace(/\s+/g, ' '); const all2 = [...t.matchAll(/[“"][^“”"]*\(\s*\)[^“”"]*[”"]\s*\([^)]+\)/g)]; if (all2.length) { const best = all2.reverse().find(m => /[가-힣]\s*\d+\s*:\s*\d+/.test(m[0].slice(m[0].lastIndexOf('(')))) || all2[0]; H.memory = best[0].replace(/\s*(이번\s*주|암송\s*구절)\s*/g, ''); break; } }
  // 오후 설교 질문
  const pb = findB(/오후\s*설교의\s*이해/);
  if (pb) {
    const ls = after(pb, /오후\s*설교의\s*이해/).filter(Boolean); const P = { title: ls[0] || '', theme: '', items: [] }; let i = 1;
    if (/^주제/.test(ls[1] || '')) { P.theme = ls[1].replace(/^주제\s*:?\s*/, ''); i = 2; }
    let blank = false;
    for (const l of after(pb, /오후\s*설교의\s*이해/).slice(0)) {
      if (!l) { blank = true; continue; }
      if (l === ls[0] || l === ls[1]) continue;
      const rh = l.match(/^(I{1,3}|IV|V|Ⅰ|Ⅱ|Ⅲ|Ⅳ)\.\s*(.+)/), q = l.match(/^(\d{1,2})\.\s*(.+)/);
      if (rh) P.items.push({ h: rh[2] }); else if (q) P.items.push({ q: q[2] });
      else if (blank) break; else { const last = P.items[P.items.length - 1]; if (last && last.q) last.q += ' ' + l; }
      blank = false;
    }
    J.pmq = P;
  }
  // 가정기도회 (주보 3·4쪽)
  const fi = blocks.findIndex(b => b.lines.some(l => /가정기도회\s*\[/.test(l)));
  if (fi >= 0) {
    const fb = blocks[fi], st = fb.lines.findIndex(l => /가정기도회\s*\[/.test(l)), F = { title: fb.lines[st], order: [], theme: '', body: [] };
    let mode = 'order';
    const rest = fb.lines.slice(st + 1).concat([''], (blocks[fi + 1] && blocks[fi + 1].p === fb.p + 1 && blocks[fi + 1].c === 0) ? blocks[fi + 1].lines : []);
    for (const l of rest) {
      if (mode === 'order') { if (/^주제\s*:/.test(l)) { F.theme = l.replace(/^주제\s*:\s*/, ''); mode = 'body'; continue; } if (l) F.order.push(l.replace(/[.·…‥]{3,}/g, ' — ').replace(/\s+—\s+/, ' — ')); continue; }
      if (!l) { F.body.push(''); continue; }
      if (/^(\d+\.|\d\))\s/.test(l) || !F.body.length || F.body[F.body.length - 1] === '') F.body.push(l); else F.body[F.body.length - 1] += ' ' + l;
    }
    F.body = F.body.filter((x, i, a) => x || (a[i - 1] && a[i - 1] !== ''));
    J.family = F;
  }
  // 밥상기도회 나눔
  const meb = findB(/밥상기도회/); if (meb) { for (const l of after(meb, /밥상기도회/)) { if (/위한\s*기도/.test(l)) break; const q = l.match(/^(\d)\.\s*(.+)/); if (q) J.meal.push(q[2]); else if (l && J.meal.length) qJoin(J.meal, l); } }
  // 기도 제목
  const takeList = re => { const b = findB(re); if (!b) return []; const out = []; for (const l of after(b, re)) { if (!l) continue; if (/^\d+\.\s/.test(l) || /위하여$|위해$|^[가-힣\s]+(기도|교회)$/.test(l) || !out.length) out.push(l); else qJoin(out, l); } return out; };
  J.church = takeList(/교회와\s*복음을\s*위한\s*기도/); J.saints = takeList(/성도를\s*위한\s*기도/);
  // 주간소식
  const nb = findB(/^주간소식/); if (nb) { for (const l of after(nb, /^주간소식/)) { if (/^(한 주간도|우리 교회는)/.test(l)) break; if (!l) continue; if (/^\d+\.\s/.test(l) || !J.news.length) J.news.push(l); else qJoin(J.news, l); } }
  // 목회일정
  const sb = findB(/목회일정/); if (sb) { const mm = sb.lines.join(' ').match(/(\d{2,4})년\s*(\d{1,2})월\s*목회일정/); const y = mm ? (mm[1].length === 2 ? '20' + mm[1] : mm[1]) : (J.date || today()).slice(0, 4), mo = mm ? pad(mm[2]) : (J.date || today()).slice(5, 7);
    for (const l of after(sb, /목회일정/)) { const d = l.match(/^(\d{1,2})일\s*\((.)\)\s*(.+)/); if (d) J.sched.push({ date: `${y}-${mo}-${pad(d[1])}`, title: d[3] }); } }
  const wb = (re) => { const b = findB(re); return b ? b.lines.slice(b.lines.findIndex(l => re.test(l))).filter(Boolean) : []; };
  J.am = wb(/^주일오전예배/); J.pm = wb(/^주일오후예배/);
  return { J, H };
}
async function importJuboFile(buf, name) {
  pdfBusy = '주보를 읽는 중…'; render();
  try {
    const { J, H } = parseJubo(await pdfBlocks(buf));
    if (!J.date) J.date = H.date = weekStart(today());
    juboDraft = { J, H, name };
    faithTab = 'week';
  } catch (e) { console.error(e); toast('주보를 읽지 못했습니다: ' + e.message); }
  pdfBusy = ''; render();
}
function saveDraft() {
  const { J, H, name } = juboDraft, id = J.date, old = S.hw[id] || {};
  put('jubo', id, { ...J, src: name, created: Date.now() });
  const days = { ...(old.days || {}) };
  for (const [d, v] of Object.entries(H.days)) { const o = days[d] || {}; days[d] = { range: v.range, qs: v.qs.map((q, i) => ({ ...((o.qs || [])[i] || {}), q: ((o.qs || [])[i] || {}).q || q.q })) }; }
  put('hw', id, { ...old, date: id, intro: H.intro || old.intro || '', memory: H.memory || old.memory || '', days, done: old.done || {}, mark: old.mark || {} });
  juboDraft = null; toast('이번 주 주보를 저장했습니다'); famPublish(true);
  if (localStorage.getItem('myportal-ak')) setTimeout(() => askClaude('all'), 300);
}

/* 답 붙여넣기 (제미나이·Claude 답 형식) — 번호가 빠지거나 꾸밈이 달라도 읽도록 */
const BIBLE = '창세기 출애굽기 레위기 민수기 신명기 여호수아 사사기 룻기 사무엘상 사무엘하 열왕기상 열왕기하 역대상 역대하 에스라 느헤미야 에스더 욥기 시편 잠언 전도서 아가 이사야 예레미야애가 예레미야 에스겔 다니엘 호세아 요엘 아모스 오바댜 요나 미가 나훔 하박국 스바냐 학개 스가랴 말라기 마태복음 마가복음 누가복음 요한복음 사도행전 로마서 고린도전서 고린도후서 갈라디아서 에베소서 빌립보서 골로새서 데살로니가전서 데살로니가후서 디모데전서 디모데후서 디도서 빌레몬서 히브리서 야고보서 베드로전서 베드로후서 요한일서 요한이서 요한삼서 유다서 요한계시록'.split(' ');
const isVerse = b => { const v = b.match(/^([1-3]?\s?[가-힣]+(?:\s?[가-힣]+)?)\s*(\d{1,3})\s*(?::|장\s*)(\d{1,3})절?((?:\s*[-~]\s*\d{1,3}절?)?)\s*(?:\(개역개정\))?\s*[:：\-–]?\s*(.*)$/); return v && (BIBLE.includes(v[1].replace(/\s/g, '')) || /^[“"]/.test(v[5])) ? v : null; };
const qNorm = s => String(s || '').replace(/[^\p{L}\p{N}]/gu, '');
function parseAnswers(txt) {
  const out = { days: {}, start: '', memory: '' };
  txt = String(txt || '').replace(/ /g, ' ');
  const dm = txt.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/); if (dm) out.start = `${dm[1]}-${pad(dm[2])}-${pad(dm[3])}`;
  const ref = S.hw[out.start ? weekStart(out.start) : viewWeekId()] || {};
  let cur = null, curD = '', q = null, last = 0, mem = false;
  const refQs = () => (((ref.days || {})[curD] || {}).qs || []).map(x => qNorm(x.q));
  const like = (a, b) => { if (!a || !b) return false; const k = Math.min(10, a.length, b.length); return k >= 4 && (a.includes(b.slice(0, k)) || b.includes(a.slice(0, k))); };
  const newQ = (i, text) => { q = { q: text, sum: '', verses: [] }; cur.qs[i] = q; last = i + 1; };
  for (const raw of txt.split(/\r?\n/)) {
    let l = raw.replace(/\*\*|__/g, '').replace(/^\s*>\s*/, '').replace(/^\s*#{1,6}\s*/, '').replace(/^(\d{1,2})\\\./, '$1.').trim();
    if (!l) continue;
    const b = l.replace(/^[*\-•·▶▷►✔✅📌📖🔹🔸]+\s*/u, '').trim();
    if (/^(이번\s*주\s*)?암송/.test(b) && b.length < 30) { mem = true; cur = null; continue; }
    const d = b.match(/^(주일|[월화수목금토]요일)\s*(?:[\(（]\s*([^)）]+)[\)）]|[:：\-–—]\s*(.+)|\s+(\S.*))?\s*$/);
    if (d && b.length < 45 && !/[?？]/.test(b)) { mem = false; curD = d[1]; cur = out.days[curD] = { range: (d[2] || d[3] || d[4] || '').trim(), qs: [] }; q = null; last = 0; continue; }
    if (mem) { out.memory += (out.memory ? ' ' : '') + b; continue; }
    if (!cur) continue;
    const R = refQs();
    const qq = b.match(/^(?:Q|질문)?\s*(\d{1,2})\s*(?:[.)．:：]|번\s*[.)．:：]?)\s*(.+)/i);
    if (qq) {
      const i = +qq[1] - 1, t = qq[2].trim();
      if (!R.length ? (i === last || i === 0 || /[?？]\s*$/.test(t)) : (like(qNorm(t), R[i]) || (i === last && i < R.length))) { newQ(i, t.replace(/^질문\s*[:：]\s*/, '')); continue; }
    }
    if (/^핵심\s*정리/.test(b)) { if (q) q.sum = b.replace(/^핵심\s*정리\s*[:：\-–]?\s*/, ''); continue; }
    if (R.length) { const i = R.findIndex((r, k) => k >= last && like(qNorm(b), r) && qNorm(b).length <= r.length + 15); if (i >= 0) { newQ(i, b); continue; } }
    if (!isVerse(b) && !/절\)?[.。]?\s*$/.test(b) && (/[?？]\s*$/.test(b) || /[?？.]?\s*\(\s*\d[\d:,~\-–\s]*\)\s*$/.test(b))) { newQ(last, b); continue; }
    if (!q) continue;
    const s = b.match(/^핵심\s*정리\s*[:：\-–]?\s*(.*)/);
    if (s) { q.sum = s[1]; continue; }
    const v = isVerse(b);
    if (v) {
      q.verses.push({ ref: v[1].trim() + ' ' + v[2] + ':' + v[3] + v[4].replace(/[\s절]/g, '').replace('~', '-'), text: v[5].replace(/^[“"]|[”"]\s*$/g, '').trim() }); continue;
    }
    if (q.verses.length && !/^(핵심|성경)/.test(b)) q.verses[q.verses.length - 1].text += ' ' + b.replace(/^[“"]|[”"]\s*$/g, ''); else if (!q.sum) q.sum = b; else q.sum += ' ' + b;
  }
  for (const d of Object.values(out.days)) d.qs = d.qs.filter(Boolean);
  return Object.keys(out.days).length ? out : null;
}
function saveAnswers(a) {
  const id = a.start ? weekStart(a.start) : viewWeekId(), old = S.hw[id] || { date: id, days: {}, done: {}, mark: {} }, days = { ...(old.days || {}) };
  let n = 0;
  for (const [d, v] of Object.entries(a.days)) {
    const o = days[d] || { range: v.range, qs: [] };
    const qs = v.qs.map((x, i) => { n++; return { ...((o.qs || [])[i] || {}), q: ((o.qs || [])[i] || {}).q || x.q, sum: x.sum, verses: x.verses }; });
    days[d] = { range: o.range || v.range, qs: qs.length >= (o.qs || []).length ? qs : (o.qs || []).map((x, i) => qs[i] || x) };
  }
  put('hw', id, { ...old, date: id, days, memoryAns: a.memory || old.memoryAns || '' });
  if (id === curWeekId()) famPublish(true);
  return { id, n };
}
const FORMAT = `항상 아래 형식으로 답변해 줘.
1. 요일 및 성경 장·절 구분 (예: ### 주일 (에스더 4-5장))
2. 원본 질문 그대로 표기 (번호 그대로, 예: 1. 질문)
3. 핵심 정리 (개역개정 본문 표현 위주로 간결하게 요약) — "* 핵심 정리: …" 한 줄
4. 개역개정 성경 구절 전문(원문)을 빠짐없이 수록 — 구절마다 "* 책이름 장:절 \"본문\"" 한 줄씩`;
function hwPrompt(which) {
  const h = HW(); if (!h) return '';
  const ds = DAYS.filter(d => h.days[d] && (which === 'all' || d === which));
  const s = parse(h.date), e = parse(addDays(h.date, 6));
  return `가정성경읽기(${s.getFullYear()}년 ${s.getMonth() + 1}월 ${s.getDate()}일~${e.getDate()}일) ${which === 'all' ? '모든 요일' : which} 질문입니다.
${FORMAT}
${h.memory && which === 'all' ? `\n마지막에 "### 암송구절" 아래 이번 주 암송구절의 빈칸을 채운 개역개정 구절 전문을 적어 줘: ${h.memory}\n` : ''}
${ds.map(d => `### ${d} (${h.days[d].range})\n` + h.days[d].qs.map((q, i) => `${i + 1}. ${q.q}`).join('\n')).join('\n\n')}`;
}
async function askClaude(which) {
  const key = localStorage.getItem('myportal-ak');
  if (!key) { toast('더보기 → Claude 연결에 API 키를 먼저 넣어 주세요'); return; }
  pdfBusy = 'Claude가 답을 정리하는 중… (1~3분)'; render();
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-opus-5-5', max_tokens: 32000, fallbacks: 'default', messages: [{ role: 'user', content: hwPrompt(which) }] })
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
    if (j.stop_reason === 'refusal') throw new Error('Claude가 이 요청에 답하지 않았습니다');
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    const a = parseAnswers(text); if (!a) throw new Error('답 형식을 읽지 못했습니다');
    const { n } = saveAnswers(a); toast(`답 ${n}개를 받아 넣었습니다${j.stop_reason === 'max_tokens' ? ' (일부가 잘렸을 수 있습니다)' : ''}`);
  } catch (e) { toast('Claude 연결 실패: ' + e.message); }
  pdfBusy = ''; render();
}

/* 암호화 기록 (개인기도 · 기도제목) */
let PDEC = {};
async function decPrayer() {
  if (!Crypt.key) return; let ch = false;
  for (const col of ['prayer', 'ptopics']) for (const [id, v] of Object.entries(S[col])) {
    const k = col + '/' + id; if (PDEC[k] && PDEC[k].enc === v.enc) continue;
    try { PDEC[k] = { enc: v.enc, o: JSON.parse(await Crypt.dec(v.enc)) }; ch = true; } catch (_) { PDEC[k] = { enc: v.enc, o: null }; }
  }
  if (ch && route === 'faith') render();
}
async function putEnc(col, id, o) { const enc = await Crypt.enc(JSON.stringify(o)); PDEC[col + '/' + id] = { enc, o }; put(col, id, { enc, at: Date.now() }); }
const topics = kind => Object.entries(S.ptopics).map(([id]) => [id, (PDEC['ptopics/' + id] || {}).o]).filter(([, o]) => o && o.kind === kind);

/* 화면 */
const md2 = s => esc(s).replace(/\n/g, '<br>');
function vFaith() {
  const tabs = isMem() ? [['fam', '우리 가족'], ['qt', '묵상'], ['pray', '기도']] : [['week', '이번 주'], ['hw', '숙제'], ['qt', '묵상'], ['pray', '기도'], ['home', '가정기도회'], ['fam', '우리 가족']];
  if (isMem() && !tabs.some(([k]) => k === faithTab)) faithTab = 'fam';
  const h = HW(), td = todayHwDay();
  const head = `<div class="pills">${tabs.map(([k, n]) => `<button data-act="ftab" data-k="${k}" aria-pressed="${faithTab === k}">${n}${k === 'hw' && td && !hwDone(h, td) ? ' <span class="dot" style="background:var(--sig)"></span>' : ''}</button>`).join('')}</div>`;
  const busy = pdfBusy ? `<div class="card" style="margin-bottom:16px"><b>${esc(pdfBusy)}</b></div>` : '';
  if (faithTab === 'fam' && !isMem()) famEnsure((S.settings.family || {}).id);
  return head + busy + (/week|hw|home/.test(faithTab) && !isMem() && !juboDraft ? faithWkBar() : '') + ({ week: fWeek, hw: fHw, qt: fQt, pray: fPray, home: fHome, fam: vFam }[faithTab] || fWeek)();
}
function fWeek() {
  if (juboDraft) {
    const { J, H } = juboDraft, nd = Object.keys(H.days).length, nq = Object.values(H.days).reduce((n, d) => n + d.qs.length, 0);
    return `<section class="card"><div class="hd"><h2>주보 확인 · ${md(J.date)}</h2><div class="row2"><button class="btn" data-act="jcancel">취소</button><button class="btn pri" data-act="jsave">이번 주로 저장</button></div></div>
      <p class="muted">아래처럼 나눴습니다. 맞으면 저장하세요.</p>
      <ul>
        <li class="li"><span class="tx"><span class="t">가정성경읽기 숙제</span><small>${nd}일 · ${nq}문항 · ${Object.entries(H.days).sort((a, b) => dayIdx(a[0]) - dayIdx(b[0])).map(([d, v]) => d.replace('요일', '') + ' ' + v.range).join(' / ')}</small></span></li>
        <li class="li"><span class="tx"><span class="t">이번 주 암송구절</span><small>${esc(H.memory || '못 찾음')}</small></span></li>
        <li class="li"><span class="tx"><span class="t">오후 설교 문답</span><small>${J.pmq ? esc(J.pmq.title) + ' · ' + J.pmq.items.filter(i => i.q).length + '문항' : '못 찾음'}</small></span></li>
        <li class="li"><span class="tx"><span class="t">가정기도회</span><small>${J.family ? esc(J.family.theme || J.family.title) + ' · 순서 ' + J.family.order.length + '개 · 요약 ' + J.family.body.filter(Boolean).length + '문단' : '못 찾음'}</small></span></li>
        <li class="li"><span class="tx"><span class="t">밥상기도회 나눔</span><small>${J.meal.length}개</small></span></li>
        <li class="li"><span class="tx"><span class="t">기도 제목</span><small>교회와 복음 ${J.church.length}줄 · 성도 ${J.saints.length}줄</small></span></li>
        <li class="li"><span class="tx"><span class="t">주간소식 · 목회일정</span><small>소식 ${J.news.length}개 · 일정 ${J.sched.length}개</small></span></li>
      </ul></section>`;
  }
  const j = JB(), h = HW();
  const up = `<label class="btn pri" style="display:inline-flex;align-items:center">주보 PDF 올리기<input type="file" id="jUp" accept="application/pdf,.pdf" hidden></label>`;
  if (!j) return `<section class="card"><h2>이번 주 주보</h2><p class="muted">밴드에서 주보 PDF를 열고 <b>공유 → 나의 포털</b>을 누르거나, 아래 버튼으로 올리세요. 숙제 · 암송 · 문답 · 가정기도회 · 기도 제목이 한 번에 들어갑니다.</p>${up}
    ${FILES.length ? `<h3>받은 파일</h3><ul>${FILES.map(f => `<li class="li"><span class="tx"><span class="t">${esc(f.name)}</span><small>${md(ymd(new Date(f.at)))} 받음</small></span><button class="btn sm pri" data-act="fread" data-id="${esc(f.id)}">주보로 읽기</button><button class="x" data-act="fdel" data-id="${esc(f.id)}" aria-label="삭제">×</button></li>`).join('')}</ul>` : ''}</section>`;
  const wd = parse(today()).getDay();
  return `<div class="grid"><section class="card"><div class="hd"><h2>${md(j.date)} 주보</h2>${up.replace('btn pri', 'btn sm')}</div>
    <h3>이번 주 숙제</h3><ul>${DAYS.filter(d => h && h.days[d]).map(d => `<li class="li${hwDone(h, d) ? ' done' : ''}"><span class="tm">${d.replace('요일', '')}</span><span class="tx"><span class="t">${esc(h.days[d].range)}</span><small>${h.days[d].qs.length}문항${DAYS.indexOf(d) === wd ? ' · 오늘' : ''}</small></span><button class="btn sm" data-act="hwgo" data-k="${d}">${hwDone(h, d) ? '다시 보기' : '풀기'}</button></li>`).join('')}</ul>
    ${h && h.memory ? `<h3>이번 주 암송구절</h3><p>${esc(h.memory)}</p>` : ''}
    ${j.sched.length ? `<h3>목회일정</h3><ul>${j.sched.map((s, i) => `<li class="li"><span class="tm">${md(s.date).replace(/ .*/, '')}</span><span class="tx"><span class="t">${esc(s.title)}</span></span><button class="btn sm" data-act="schedtodo" data-k="${i}">할 일로</button></li>`).join('')}</ul>` : ''}
  </section><section class="card"><h2>주간소식</h2><ul>${j.news.map(n => `<li class="li"><span class="tx">${esc(n)}</span></li>`).join('') || '<li class="empty">없음</li>'}</ul>
    ${j.am.length ? `<details><summary><b>주일오전예배 순서</b></summary><p class="muted">${j.am.map(esc).join('<br>')}</p></details>` : ''}
    ${j.pm.length ? `<details><summary><b>주일오후예배 순서</b></summary><p class="muted">${j.pm.map(esc).join('<br>')}</p></details>` : ''}
  </section></div>`;
}
function fHw() {
  const h = HW();
  if (!h) return `<section class="card"><h2>숙제</h2><p class="muted">이번 주 주보를 올리거나, 제미나이·Claude에게 받은 답을 아래에 붙여 넣으면 숙제가 만들어집니다.</p>${pasteBox()}</section>`;
  const ds = DAYS.filter(d => h.days[d]);
  if (!hwDay || !h.days[hwDay]) hwDay = todayHwDay() || ds[0];
  const D = h.days[hwDay], hasAns = D.qs.some(q => q.sum || (q.verses || []).length), mk = h.mark || {};
  const hasKey = !!localStorage.getItem('myportal-ak');
  return `<div class="pills">${ds.map(d => `<button data-act="hwday" data-k="${d}" aria-pressed="${d === hwDay}">${hwDone(h, d) ? '✓ ' : ''}${d.replace('요일', '')}</button>`).join('')}</div>
  <div class="g2 wide"><section class="card">
    <div class="hd"><div><h2>${hwDay} · ${esc(D.range)}</h2><span class="muted">${D.qs.length}문항 · 내 답을 먼저 적고, 답 확인으로 비교하세요${famMineOk() && Fam.weeks[h.date] ? ' · 가족방 내 답과 자동으로 같이 저장됩니다' : ''}</span></div>
      <div class="row2">${hasAns ? copyBtn(`${hwDay} · ${D.range}\n\n` + D.qs.map((q, i) => qCopyText(q, i + 1)).join('\n\n'), '하루 전체 복사') : ''}<button class="btn${hwDone(h, hwDay) ? ' on' : ''}" data-act="hwdone">${hwDone(h, hwDay) ? '완료 ✓' : '오늘 숙제 완료'}</button></div></div>
    ${D.qs.map((q, i) => { const k = hwDay + '-' + i, open = hwShow[k]; return `<div class="phr"><div class="m" style="color:var(--ink);font-weight:600">${i + 1}. ${esc(q.q)}</div>
      <textarea id="my-${k}" rows="2" style="margin-top:8px" placeholder="내 답을 먼저 적어 보세요" aria-label="내 답">${esc((h.mine || {})[k] || '')}</textarea>
      ${open ? (q.sum || (q.verses || []).length ? `<div class="point" style="margin-top:10px"><b>핵심 정리</b><br>${esc(q.sum || '')}</div>${(q.verses || []).map(v => `<div class="note"><b>${esc(v.ref)}</b><br>${esc(v.text)}</div>`).join('')}` : '<p class="muted">아직 답이 없습니다. 오른쪽에서 답을 받아 오세요.</p>') : ''}
      <div class="act"><button class="btn sm${open ? '' : ' pri'}" data-act="hwshow" data-k="${k}">${open ? '접기' : '답 확인'}</button>
      ${open && hasAns ? `<button class="btn sm${mk[k] === 'ok' ? ' on' : ''}" data-act="hwmark" data-k="${k}" data-v="ok">알았음</button><button class="btn sm${mk[k] === 'again' ? ' on' : ''}" data-act="hwmark" data-k="${k}" data-v="again">다시 볼 것</button>` : ''}
      ${open ? qCopyBtns(q, i + 1) : ''}
      ${(q.verses || []).length && open ? `<button class="btn sm" data-act="say" data-t="${esc(q.verses.map(v => v.text).join(' '))}" data-l="ko-KR">구절 듣기</button>` : ''}</div></div>`; }).join('')}
  </section><section class="card"><h2>답 받기</h2>
    <p class="muted">${hasAns ? '이 요일은 답이 들어 있습니다. 다시 받으면 새 답으로 바뀝니다.' : '아직 답이 없습니다.'}</p>
    <div class="row2" style="margin:8px 0">${hasKey ? `<button class="btn sig" data-act="askc" data-k="${hwDay}">Claude에게 바로 묻기 (${hwDay.replace('요일', '')})</button><button class="btn" data-act="askc" data-k="all">이번 주 전체 묻기</button>` : ''}</div>
    <div class="row2"><button class="btn" data-act="hwcopy" data-k="${hwDay}">요청 문구 복사 (${hwDay.replace('요일', '')})</button><button class="btn" data-act="hwcopy" data-k="all">이번 주 전체 문구 복사</button></div>
    <p class="muted" style="margin-top:6px">문구를 제미나이나 Claude에 붙여 넣고, 받은 답을 아래에 붙여 넣으세요.${hasKey ? '' : ' (더보기에서 Claude API 키를 넣으면 버튼 한 번으로 받아옵니다)'}</p>
    ${pasteBox()}
    ${h.memory ? `<h3>이번 주 암송구절</h3><p>${esc(h.memory)}</p>${h.memoryAns ? `<details><summary class="muted">정답 보기</summary><p>${esc(h.memoryAns)}</p></details>` : ''}<div class="row2"><button class="btn sm" data-act="memcard">암송 카드로 담기</button>${h.memoryAns ? `<button class="btn sm" data-act="say" data-t="${esc(h.memoryAns)}" data-l="ko-KR">듣기</button>` : ''}</div>` : ''}
  </section></div>`;
}
const pasteBox = () => `<textarea id="ansPaste" rows="5" style="margin-top:10px" placeholder="받은 답을 그대로 붙여 넣으세요 (### 주일 (에스더 4-5장) …)"></textarea><button class="btn pri" data-act="anssave" style="margin-top:6px">답 저장</button>`;
function fQt() {
  const vs = Object.entries(S.bible).sort((a, b) => (b[1].date || '').localeCompare(a[1].date || '') || (b[1].created || 0) - (a[1].created || 0));
  return `<div class="grid"><section class="card"><div class="hd"><h2>오늘 묵상</h2><span class="muted">말씀 ${bibleStreak()}일 연속</span></div>
    <p class="muted" style="margin:0 0 8px">밴드 새벽 말씀 → 공유 → 나의 포털</p>
    <textarea id="vText" rows="${sharedText ? 7 : 3}" placeholder="새벽 말씀을 공유하거나 붙여 넣으세요" aria-label="받은 말씀">${esc(sharedText)}</textarea>
    <div class="row2" style="margin:8px 0"><input type="date" id="vDate" value="${today()}" aria-label="날짜"><input type="text" id="vPass" value="${esc(guessPassage(sharedText))}" placeholder="본문 예: 요한복음 3:16" aria-label="본문"></div>
    <textarea id="vNote" rows="4" placeholder="와닿은 말씀 · 묵상 · 오늘의 적용" aria-label="묵상"></textarea>
    <button class="btn pri" data-act="addbible" style="margin-top:8px">기록</button>
  </section><section class="card"><h2>지난 묵상</h2>
    ${vs.slice(0, 30).map(([id, v]) => `<div class="entry"><div class="eh"><span>${md(v.date)} · ${esc(v.passage || '')}</span><button class="x" data-act="delbible" data-id="${esc(id)}" aria-label="삭제">×</button></div>${v.note ? `<p>${esc(v.note)}</p>` : ''}${v.text ? `<details><summary class="muted">받은 말씀 보기</summary><p>${esc(v.text)}</p></details>` : ''}</div>`).join('') || '<p class="empty">아직 기록이 없습니다.</p>'}
  </section></div>`;
}
function lockBox() {
  if (!S.settings.crypto) return `<section class="card"><h2>기도 노트 잠금</h2><p class="muted">개인기도와 기도제목은 일기와 같은 비밀문구로 암호화됩니다. <a href="#diary">일기</a>에서 비밀문구를 먼저 만들어 주세요.</p></section>`;
  return `<section class="card"><h2>기도 노트 잠금 해제</h2><div class="row2" style="margin-top:10px"><input type="password" id="pw" placeholder="일기 비밀문구" aria-label="비밀문구"><button class="btn pri" data-act="unlock">열기</button></div><label class="muted"><input type="checkbox" id="pwRem" checked> 이 기기에서는 다시 묻지 않기</label></section>`;
}
function fPray() {
  const j = JB(), t = today(), todayDone = !!(S.checks['pray-' + t]);
  const church = j ? `<section class="card"><div class="hd"><h2>이번 주 교회 기도 제목</h2><label class="muted"><input type="checkbox" class="ck" data-act="praydone" ${todayDone ? 'checked' : ''} style="vertical-align:middle"> 오늘 기도함</label></div>
    ${j.church.length ? `<h3>교회와 복음을 위한 기도</h3>${j.church.map(l => `<p style="margin:4px 0">${esc(l)}</p>`).join('')}` : ''}
    ${j.saints.length ? `<h3>성도를 위한 기도</h3>${j.saints.map(l => `<p style="margin:4px 0">${esc(l)}</p>`).join('')}` : ''}</section>` : '';
  if (!Crypt.key) return `<div class="grid">${lockBox()}${church}</div>`;
  const note = (PDEC['prayer/' + t] || {}).o || {};
  const tl = (kind, label, ph) => { const l = topics(kind), open = l.filter(([, o]) => !o.answered), ans = l.filter(([, o]) => o.answered);
    return `<h3>${label}</h3><ul>${open.map(([id, o]) => `<li class="li"><span class="tx"><span class="t">${o.who ? `<b>${esc(o.who)}</b> · ` : ''}${esc(o.text)}</span><small>${md(o.since)}부터</small></span><button class="btn sm" data-act="tans" data-id="${esc(id)}">응답됨</button><button class="x" data-act="tdel" data-id="${esc(id)}" aria-label="삭제">×</button></li>`).join('') || '<li class="empty">아직 없습니다.</li>'}</ul>
    <div class="row2" style="margin-top:6px">${kind !== 'me' ? `<input type="text" id="tw-${kind}" placeholder="${kind === 'family' ? '가족 이름' : '누구를 위해'}" style="flex:0 1 120px" aria-label="대상">` : ''}<input type="text" id="tt-${kind}" placeholder="${ph}" aria-label="기도제목"><button class="btn sm" data-act="tadd" data-k="${kind}">추가</button></div>
    ${ans.length ? `<details style="margin-top:8px"><summary class="muted">응답 기록 ${ans.length}</summary>${ans.map(([, o]) => `<p class="muted" style="margin:4px 0">${md(o.answered)} · ${o.who ? esc(o.who) + ' · ' : ''}${esc(o.text)}</p>`).join('')}</details>` : ''}`; };
  return `<div class="grid"><section class="card"><div class="hd"><h2>오늘 개인기도</h2><span class="muted">암호화되어 저장</span></div>
    ${[['thanks', '감사', '오늘 감사한 일'], ['repent', '회개', '돌아볼 것'], ['ask', '간구', '내 기도'], ['resolve', '결단', '오늘 지킬 한 가지']].map(([k, n, ph]) => `<label class="muted" style="display:block;margin-top:8px">${n}</label><textarea id="pn-${k}" rows="2" placeholder="${ph}">${esc(note[k] || '')}</textarea>`).join('')}
    <button class="btn pri" data-act="psave" style="margin-top:8px">기도 노트 저장</button>
  </section><section class="card"><h2>기도제목</h2>${tl('me', '나의 기도제목', '예: 건강, 은퇴 이후의 길')}${tl('others', '중보기도', '기도제목')}</section>${church}</div>`;
}
function fHome() {
  const j = JB(), F = j && j.family;
  const fam = Crypt.key ? topics('family') : null;
  const famBox = Fam.state === 'ready' ? `<section class="card"><div class="hd"><h2>가족 기도제목</h2><button class="btn sm" data-act="fgo" data-k="fam">우리 가족방</button></div>${famPrayList(true) || '<p class="empty">우리 가족방 → 기도제목에서 가족마다 올려 보세요.</p>'}<button class="btn sm" data-act="famptcopy" style="margin-top:8px">모아서 복사</button></section>` : !Crypt.key ? lockBox() : `<section class="card"><h2>가족 기도제목</h2><ul>${fam.filter(([, o]) => !o.answered).map(([id, o]) => `<li class="li"><span class="tx"><span class="t"><b>${esc(o.who || '')}</b> · ${esc(o.text)}</span><small>${md(o.since)}부터</small></span><button class="btn sm" data-act="tans" data-id="${esc(id)}">응답됨</button><button class="x" data-act="tdel" data-id="${esc(id)}" aria-label="삭제">×</button></li>`).join('') || '<li class="empty">가족마다 기도제목을 나누고 적어 두세요.</li>'}</ul>
    <div class="row2" style="margin-top:6px"><input type="text" id="tw-family" placeholder="가족 이름" style="flex:0 1 120px" aria-label="가족"><input type="text" id="tt-family" placeholder="기도제목" aria-label="기도제목"><button class="btn sm" data-act="tadd" data-k="family">추가</button></div></section>`;
  if (!F) return `<div class="grid"><section class="card"><h2>가정기도회</h2><p class="muted">이번 주 주보를 올리면 가정기도회 순서와 설교 요약, 밥상기도회 나눔 질문이 여기에 나옵니다.</p></section>${famBox}</div>`;
  const done = !!(j.familyDone);
  return `<div class="g2"><section class="card"><div class="hd"><div><h2>${esc(F.title.replace(/^동래언약교회\s*/, ''))}</h2>${F.theme ? `<span class="muted">주제: ${esc(F.theme)}</span>` : ''}</div><button class="btn${done ? ' on' : ''}" data-act="famdone">${done ? '마침 ✓' : '가정기도회 마침'}</button></div>
    <h3>순서</h3><ul>${F.order.map(o => `<li class="li"><span class="tx">${esc(o)}</span></li>`).join('')}</ul>
    ${j.meal.length ? `<h3>밥상 나눔</h3>${j.meal.map((q, i) => `<div class="point">${i + 1}. ${esc(q)}</div>`).join('')}` : ''}
    <details><summary><b>설교 요약 펼치기</b> <span class="muted">(${F.body.filter(Boolean).length}문단)</span></summary>${F.body.filter(Boolean).map(p => `<p style="margin:0 0 10px">${esc(p)}</p>`).join('')}</details>
  </section><div style="display:grid;gap:20px">${famBox}${j.pmq ? `<section class="card"><h2>오후 설교 문답</h2><p class="muted">${esc(j.pmq.title)}${j.pmq.theme ? '<br>주제: ' + esc(j.pmq.theme) : ''}</p>${j.pmq.items.map(it => it.h ? `<h3>${esc(it.h)}</h3>` : `<div class="point">${esc(it.q)}</div>`).join('')}</section>` : ''}</div></div>`;
}

/* ───────── 우리 가족 (함께 하는 숙제 · 기도제목) ─────────
   관리자(나)가 가족방을 만들고 가족을 초대합니다.
   클라우드: families/{id} 아래 weeks · answers · prayers · joins
   체험 모드: 이 기기에 저장하고 가족이 번갈아 적습니다. */
const FKEY = 'myportal-family', FIDKEY = 'myportal-fam';
const famParam = new URLSearchParams(location.search).get('fam');
if (famParam) { try { localStorage.setItem(FIDKEY, famParam); localStorage.removeItem('myportal-famkind'); } catch (e) {} }
const hannaParam = new URLSearchParams(location.search).get('hanna');
if (hannaParam) { try { localStorage.setItem(FIDKEY, hannaParam); localStorage.setItem('myportal-famkind', 'hanna'); } catch (e) {} }
const famKindH = () => localStorage.getItem('myportal-famkind') === 'hanna';
const famIsH = () => Fam.doc ? Fam.doc.kind === 'hanna' : (Store.member && famKindH());
const famPE = () => Object.entries(Fam.prayers).filter(([, p]) => !p.kind);
const FCOLORS = ['#3346D3', '#D9622B', '#2E9A5A', '#A855F7', '#E0457B', '#0EA5E9', '#CA8A04'];
const Fam = { id: null, doc: null, weeks: {}, answers: {}, prayers: {}, joins: {}, stats: {}, cheers: {}, chal: {}, state: 'none', me: null, act: null, admin: false, refs: null, offs: [], retry: null };
let famTab = 'hw', famDay = null, famWeek = null, famOpen = {};

const clean = o => JSON.parse(JSON.stringify(o));
function famLocalSave() { if (Store.mode !== 'local') return; try { localStorage.setItem(FKEY, JSON.stringify({ id: Fam.id, doc: Fam.doc, weeks: Fam.weeks, answers: Fam.answers, prayers: Fam.prayers, stats: Fam.stats, cheers: Fam.cheers, chal: Fam.chal })); } catch (e) {} }
function famPut(col, id, data) { data = clean(data); Fam[col] = { ...Fam[col], [id]: data }; if (Store.mode === 'local') famLocalSave(); else Fam.refs.collection(col).doc(id).set(data).catch(e => toast('저장 실패: ' + (e.code || e.message))); render(); }
function famDel(col, id) { const n = { ...Fam[col] }; delete n[id]; Fam[col] = n; if (Store.mode === 'local') famLocalSave(); else Fam.refs.collection(col).doc(id).delete().catch(e => toast('삭제 실패: ' + (e.code || e.message))); render(); }
function famSet(doc) { doc = clean(doc); Fam.doc = doc; if (Store.mode === 'local') famLocalSave(); else Fam.refs.set(doc).catch(e => toast('저장 실패: ' + (e.code || e.message))); render(); }

function famInit() {
  if (Store.mode === 'local') {
    try { const o = JSON.parse(localStorage.getItem(FKEY) || 'null'); if (o && o.doc) Object.assign(Fam, o, { state: 'ready', admin: true, me: 'me' }); } catch (e) {}
    if (!Fam.act) Fam.act = 'me'; if (Fam.state === 'ready') { famStats(); famMerge(); } return;
  }
  if (Store.member) return;
  if (route === 'hanna' && hView === 'room') return;
  const fid = (S.settings.family || {}).id; if (fid && Store.mode === 'cloud' && Fam.id !== fid) famListen(fid, true);
}
function famListen(fid, admin) {
  Fam.offs.forEach(f => f()); Fam.offs = []; clearTimeout(Fam.retry);
  Object.assign(Fam, { id: fid, admin, me: Store.uid, doc: null, weeks: {}, answers: {}, prayers: {}, joins: {}, stats: {}, cheers: {}, chal: {}, dues: {}, state: 'loading' });
  if (!Fam.act) Fam.act = Store.uid;
  const r = Fam.refs = Store.fs.collection('families').doc(fid);
  Fam.offs.push(r.onSnapshot(s => {
    if (!s.exists) { Fam.doc = null; Fam.state = admin ? 'none' : 'gone'; render(); return; }
    const first = !Fam.doc; Fam.doc = s.data(); Fam.state = 'ready'; if (!admin) setTimeout(petListen, 0);
    const isH = Fam.doc.kind === 'hanna';
    if (!admin && Store.mode === 'member' && isH) { try { localStorage.setItem('myportal-famkind', 'hanna'); } catch (e) {} hRoomSync(); if (first) famTab = 'duty'; }
    if (!admin && Store.mode === 'member' && !isH && Store.personal !== 'trying' && Store.personal !== 'on') memberPersonal();
    if (admin && first && !isH) famBackfill();
    if (admin && first && isH) hPub(true);
    if (!Fam.doc.members[Fam.act]) Fam.act = Fam.me;
    if (first) { setTimeout(famStats, 1500); ['weeks', 'answers', 'prayers', 'stats', 'cheers', 'chal'].concat(admin ? ['joins'] : [], isH ? ['dues'] : []).forEach(c => Fam.offs.push(r.collection(c).onSnapshot(q => { const o = {}; q.forEach(d => { o[d.id] = d.data(); }); Fam[c] = o; if (c === 'answers' || c === 'weeks') famMerge(); if (c === 'cheers') famCheerNote(); render(); }, e => console.warn(c, e.code)))); }
    render();
  }, e => { if (admin) { Fam.state = 'error'; toast('가족방을 열지 못했습니다: ' + e.code); render(); } else famWait(fid); }));
}
/* 운동·독서 현황: 가족방에 내 요약만 올립니다 (일기·기도 등은 올리지 않음) */
let famStatT = null;
function famStats() {
  clearTimeout(famStatT); famStatT = setTimeout(() => {
    if (Fam.state !== 'ready' || !Fam.doc || Fam.doc.kind === 'hanna' || (Store.mode !== 'cloud' && Store.mode !== 'local')) return;
    const me = Fam.me, t = today(), wo = {};
    for (let i = 0; i < 14; i++) { const d = addDays(t, -i), f = woFrac(d); if (f > 0 || woDay(d).swim) wo[d] = { f: Math.round(f * 100) / 100, s: woDay(d).swim ? 1 : 0 }; }
    const days = new Set(Object.keys(S.workout).filter(d => woFrac(d) > 0 || woDay(d).swim));
    const reading = Object.entries(S.books).filter(([, b]) => b.status === 'reading').sort((a, b) => (b[1].created || 0) - (a[1].created || 0))[0];
    const y = String(new Date().getFullYear());
    const done = Object.values(S.books).filter(b => b.status === 'done' && (b.finished || '').startsWith(y)).sort((a, b) => (b.finished || '').localeCompare(a.finished || ''));
    const share = b => b && b.review && b.review.share ? { line: b.review.line || '', stars: b.review.stars || 0, text: (b.review.text || '').replace(PHTOK, '').replace(/\n{3,}/g, '\n\n').slice(0, 2000) } : (b && b.review && b.review.stars ? { stars: b.review.stars } : null);
    const data = { mid: me, at: Date.now(), wo, streak: streakOf(days),
      book: reading ? { title: reading[1].title, page: bookPage(reading[0]), pages: +reading[1].pages || 0 } : null,
      done: done.length, last: done[0] ? { title: done[0].title, review: share(done[0]) } : null,
      readDays: Object.values(S.reads).filter(r => r.date > addDays(t, -7)).length,
      rd: [...new Set(Object.values(S.reads).map(r => r.date).filter(d => d > addDays(t, -14) && d <= t))].sort() };
    const old = Fam.stats[me]; if (old && JSON.stringify({ ...old, at: 0 }) === JSON.stringify({ ...data, at: 0 })) return;
    famPut('stats', me, data);
  }, 1200);
}
/* 관리자: 승인된 가족마다 개인 공간 열쇠(members 문서)를 만들어 둡니다 */
function famBackfill() {
  if (Store.mode !== 'cloud' || !Fam.doc) return;
  Object.entries(Fam.doc.members || {}).forEach(([m, o]) => { if (m !== Fam.doc.admin && o.acct) Store.fs.collection('members').doc(m).set({ fid: Fam.id, name: o.name, at: Date.now() }).catch(e => console.warn('members', e.code)); });
}
async function famWait(fid) {
  Fam.state = 'join'; Fam.doc = null;
  try { const j = await Store.fs.collection('families').doc(fid).collection('joins').doc(Store.uid).get(); if (j.exists) Fam.state = 'waiting'; } catch (e) {}
  render(); clearTimeout(Fam.retry);
  if (Fam.state === 'waiting') Fam.retry = setTimeout(() => famListen(fid, false), 20000);
}
function famCreate(name) {
  const me = Store.mode === 'local' ? 'me' : Store.uid, myName = (S.settings.profile || {}).name || '나';
  const doc = { name, admin: me, uids: [me], members: { [me]: { name: myName, acct: Store.mode !== 'local', order: 0, color: FCOLORS[0] } }, reveal: 'verse', created: Date.now() };
  if (Store.mode === 'local') { Object.assign(Fam, { id: 'local', doc, weeks: {}, answers: {}, prayers: {}, state: 'ready', admin: true, me, act: me }); famLocalSave(); famPublish(true); render(); toast('가족방을 만들었습니다'); return; }
  const id = Store.fs.collection('families').doc().id;
  Store.fs.collection('families').doc(id).set(doc).then(() => { put('settings', 'family', { id }); famListen(id, true); famPublish(true); toast('가족방을 만들었습니다. 관리에서 가족을 초대하세요'); })
    .catch(e => toast('가족방을 만들지 못했습니다: ' + (e.code || e.message)));
}
function famPublish(silent) {
  const h = HW(); if (!h) { if (!silent) toast('먼저 이번 주 주보를 올려 주세요'); return; }
  const j = JB();
  const data = { date: h.date, days: h.days, memory: h.memory || '', memoryAns: h.memoryAns || '', intro: h.intro || '', theme: j && j.family ? j.family.theme || '' : '', meal: j ? j.meal || [] : [], at: Date.now() };
  if (Fam.admin && (Fam.refs || Store.mode === 'local')) famPut('weeks', h.date, data);
  if (Store.mode === 'cloud' && !Store.member) [(S.settings.family || {}).id, (S.settings.hroom || {}).id].filter(x => x && x !== Fam.id).forEach(x => Store.fs.collection('families').doc(x).collection('weeks').doc(h.date).set(clean(data)).catch(e => console.warn('weeks', e.code)));
  if (!silent) toast('이번 주 숙제를 가족에게 보냈습니다');
}
const famMembers = () => Object.entries((Fam.doc || {}).members || {}).sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
const famM = mid => ((Fam.doc || {}).members || {})[mid] || { name: '(나간 가족)', color: '#9AA4B2' };
const famCanAct = mid => mid === Fam.me || (Fam.admin && !famM(mid).acct);
const famWeekId = () => { const ks = Object.keys(Fam.weeks).sort(); if (famWeek && Fam.weeks[famWeek]) return famWeek; return ks.filter(k => k <= today()).pop() || ks[ks.length - 1] || null; };
const famAns = (w, mid) => Fam.answers[w + '_' + mid] || { mid, week: w, a: {}, done: {} };
const chipOf = mid => `<span class="chip" style="background:${famM(mid).color}">${esc(famM(mid).name)}</span>`;
const famDayDone = (w, mid, d) => !!famAns(w, mid).done[d];

function vFam() {
  const member = Store.mode === 'member';
  const wait = member && Store.personal === 'wait' ? '<p class="muted" style="margin:0 0 10px">운동·할 일·일기 같은 나만의 기능은 관리자가 포털을 한 번 열면 자동으로 열립니다.</p>' : '';
  if (Fam.state !== 'ready') return member ? (famKindH() ? hWord(famGate()) : famGate()) : famSetup();
  const H = famIsH(), nReq = famReqs().filter(([, p]) => !p.answered).length;
  const tabs = H ? (Fam.admin ? [['hw', '숙제'], ['pray', '중보기도'], ['admin', '관리' + (Object.keys(Fam.joins).length || nReq ? ' ●' : '')]] : [['duty', '봉사'], ['hw', '숙제'], ['pray', '중보기도'], ['note', '공지'], ['acct', hIsTreas() ? '회계 ✏️' : '회계']])
    : [['hw', '숙제'], ['show', '함께 보기'], ['talk', '주일 발표'], ['pray', '기도제목'], ['board', '현황']].concat(Store.member ? [['pets', '🐾 반려동물']] : []).concat(Fam.admin ? [['admin', '관리' + (Object.keys(Fam.joins).length ? ' ●' : '')]] : []);
  if (!tabs.some(([k]) => k === famTab)) famTab = tabs[0][0];
  const acts = famMembers().filter(([m]) => famCanAct(m));
  const head = `<div class="hd" style="margin-bottom:4px"><h2 style="margin:0">${esc(Fam.doc.name)}</h2><span><a class="btn sm" href="guide.html" target="_blank" rel="noopener">사용 안내</a>${member ? ` <button class="btn sm" data-act="logout">로그아웃</button>` : ''}</span></div>
    <div class="pills">${tabs.map(([k, n]) => `<button data-act="famtab" data-k="${k}" aria-pressed="${famTab === k}">${n}</button>`).join('')}</div>
    ${acts.length > 1 && /hw|pray/.test(famTab) ? `<div class="pills famact"><span class="muted" style="align-self:center">적는 사람</span>${acts.map(([m, o]) => `<button data-act="famact" data-k="${esc(m)}" aria-pressed="${Fam.act === m}" style="${Fam.act === m ? `background:${o.color};color:#fff` : ''}">${esc(o.name)}</button>`).join('')}</div>` : ''}`;
  const out = head + wait + ({ hw: H ? hRoomHw : famHw, show: famShow, talk: famTalk, pray: famPray, board: famBoard, admin: famAdmin, duty: vHDuty, note: vHNote, acct: vHAcct, pets: vPets }[famTab] || famHw)();
  return H ? hWord(out) : out;
}
function famGate() {
  const fid = Fam.id || localStorage.getItem(FIDKEY);
  const box = (t, p, extra) => `<div class="lock card"><h2>${t}</h2><p class="muted">${p}</p>${extra || ''}<p style="margin-top:14px"><a href="guide.html" target="_blank" rel="noopener">사용 안내</a> · <button class="btn sm" data-act="logout">로그아웃</button></p></div>`;
  if (!fid) return box('가족 초대 링크가 필요합니다', '가족방 관리자에게 받은 초대 링크로 들어와 주세요.');
  if (Fam.state === 'loading' || Fam.state === 'none') return '<p class="loading">가족방을 여는 중…</p>';
  if (Fam.state === 'gone') return box('가족방이 없습니다', '관리자에게 새 초대 링크를 받아 주세요.');
  if (Fam.state === 'waiting') return box('승인을 기다리는 중입니다', '관리자가 승인하면 자동으로 열립니다. 이 화면을 그대로 두셔도 됩니다.', `<button class="btn" data-act="famretry">다시 확인</button>`);
  return box('가족방에 들어가기', '관리자가 승인하면 함께 숙제를 하고 기도제목을 나눌 수 있습니다. 가족이 알아볼 이름을 적어 주세요.',
    `<div class="row2" style="margin-top:10px"><input type="text" id="famName" value="${esc(Store.name || '')}" placeholder="예: 엄마, 하은" aria-label="이름"><button class="btn pri" data-act="famjoin">들어가기 요청</button></div>`);
}
function famSetup() {
  if (Fam.state === 'loading') return '<p class="loading">가족방을 여는 중…</p>';
  return `<div class="grid"><section class="card"><h2>우리 가족 숙제방 만들기</h2>
    <p class="muted">내가 관리자가 되어 가족을 초대합니다. 주보를 올리면 숙제와 AI 답이 가족에게 함께 갑니다.</p>
    <ul style="margin:8px 0 12px;padding-left:18px;line-height:1.8"><li>가족마다 <b>내 답</b>을 적고 제출하면, 정답과 다른 가족의 답이 열립니다</li><li><b>함께 보기</b>: 가정기도회 때 한 문제씩 넘기며 나눕니다</li><li><b>기도제목</b>: 가족이 각자 올리고, 함께 기도한 표시를 남깁니다</li><li>내 일기 · 개인기도는 가족방에 들어가지 않습니다</li></ul>
    <div class="row2"><input type="text" id="famNew" value="우리 가족" aria-label="가족방 이름"><button class="btn pri" data-act="famcreate">가족방 만들기</button></div>
  </section></div>`;
}
function famDays(w) { const W = Fam.weeks[w]; return W ? DAYS.filter(d => W.days[d]) : []; }
function famPickDay(w) { const ds = famDays(w); if (!famDay || !ds.includes(famDay)) { const t = DAYS[parse(today()).getDay()]; famDay = ds.includes(t) && w === famWeekId() ? t : ds[0]; } return ds; }
function famWeekSel(w) {
  const ks = Object.keys(Fam.weeks).sort().reverse(); if (ks.length < 2) return `<span class="muted">${md(w)} 주보</span>`;
  return `<select id="famWk" aria-label="주간">${ks.slice(0, 12).map(k => `<option value="${k}"${k === w ? ' selected' : ''}>${md(k)} 주보</option>`).join('')}</select>`;
}
const noWeek = () => `<section class="card"><h2>아직 이번 주 숙제가 없습니다</h2><p class="muted">${Fam.admin ? '신앙 → 이번 주에서 주보를 올리면 가족에게 자동으로 갑니다. 이미 올렸다면 관리에서 "이번 주 숙제 보내기"를 누르세요.' : '관리자가 주보를 올리면 여기에 숙제가 나옵니다.'}</p></section>`;
const famSunOpen = w => !!w && today() >= addDays(w, 7);
/* 📋 핵심·성경구절 복사 (질문 + 핵심 정리 + 구절 본문) */
const qCopyText = (q, n, noSum) => [n ? `${n}. ${q.q}` : q.q, q.sum && !noSum ? `핵심: ${q.sum}` : '', ...(q.verses || []).map(v => `▸ ${v.ref}\n${v.text}`)].filter(Boolean).join('\n');
const copyBtn = (t, label) => `<button class="btn sm" data-act="copyt" data-t="${esc(t)}">📋 ${label || '복사'}</button>`;
const vCopyText = q => (q.verses || []).map(v => `${v.ref}\n${v.text}`).join('\n\n');
const qCopyBtns = (q, n, noSum) => [q.sum && !noSum ? copyBtn(q.sum, '핵심') : '', (q.verses || []).length ? copyBtn(vCopyText(q), '구절') : '', q.sum && !noSum && (q.verses || []).length ? copyBtn(qCopyText(q, n, noSum), '전체') : ''].join('');
const verseHtml = (q, noSum) => (q.sum || (q.verses || []).length) ? `${noSum && q.sum ? '<p class="muted">핵심 정리는 주일에 열립니다.</p>' : ''}${q.sum && !noSum ? `<div class="point"><b>핵심 정리</b><br>${esc(q.sum)}</div>` : ''}${(q.verses || []).map(v => `<div class="note"><b>${esc(v.ref)}</b><br>${esc(v.text)}</div>`).join('')}<div class="row2" style="margin-top:6px;flex-wrap:wrap">${qCopyBtns(q, 0, noSum)}</div>` : '<p class="muted">아직 정답이 들어오지 않았습니다.</p>';
function famHw() {
  const w = famWeekId(); if (!w) return noWeek();
  const W = Fam.weeks[w], ds = famPickDay(w), D = W.days[famDay], m = Fam.act, A = famAns(w, m), sub = !!A.done[famDay];
  const others = famMembers().filter(([x]) => x !== m);
  return `<div class="hd">${famWeekSel(w)}</div><div class="pills">${ds.map(d => `<button data-act="famday" data-k="${d}" aria-pressed="${d === famDay}">${famDayDone(w, m, d) ? '✓ ' : ''}${d.replace('요일', '')}</button>`).join('')}</div>
  <section class="card"><div class="hd"><div><h2>${famDay} · ${esc(D.range)}</h2><span class="muted">${chipOf(m)}${famRv() === 'verse' ? (sub ? '제출했습니다 · 가족 답이 열렸습니다' : '참고 구절을 읽고 스스로 적어 보세요 · 제출하면 가족 답이 열립니다') + (famSunOpen(w) ? ' · 핵심 정리도 열렸습니다' : ' · 핵심 정리는 주일에 열립니다') : sub ? (famRv() === 'submit' ? '제출했습니다 · 정답과 가족 답이 열렸습니다' : '제출했습니다 · 가족 답이 열렸습니다') : famRv() === 'submit' ? '스스로 적고 제출하면 정답과 가족 답이 열립니다' : '스스로 적고 제출하면 가족 답이 열립니다'}</span></div></div>
    ${D.qs.map((q, i) => { const k = famDay + '-' + i, ans = others.filter(([x]) => famDayDone(w, x, famDay) && (famAns(w, x).a[k] || '').trim());
      return `<div class="phr"><div class="m" style="color:var(--ink);font-weight:600">${i + 1}. ${esc(q.q)}</div>
      ${famRv() === 'verse' && ((q.verses || []).length || q.sum) ? `<details style="margin-top:6px"><summary><b>${famSunOpen(w) ? '정답 보기' : '참고 구절'}</b></summary>${verseHtml(q, !famSunOpen(w))}</details>` : ''}
      <textarea id="fa-${k}" rows="2" style="margin-top:8px" placeholder="내 답" aria-label="${i + 1}번 내 답">${esc(A.a[k] || '')}</textarea>
      ${sub ? `${ans.length ? `<div style="margin-top:8px">${ans.map(([x]) => `<div class="note">${chipOf(x)}${esc(famAns(w, x).a[k])}</div>`).join('')}</div>` : ''}
        ${famRv() === 'submit' ? `<details style="margin-top:6px"><summary><b>정답 보기</b></summary>${verseHtml(q)}</details>` : ''}` : ''}</div>`; }).join('')}
    ${sub && famRv() === 'sunday' ? '<p class="muted" style="margin-top:8px">정답은 주일 발표 때 함께 펼쳐 봅니다.</p>' : ''}
    <div class="row2" style="margin-top:10px"><button class="btn${sub ? ' on' : ' pri'}" data-act="famsub" data-k="${famDay}">${sub ? '제출함 ✓ (다시 고치기)' : famDay + ' 숙제 제출'}</button></div>
    ${W.memory ? `<h3>이번 주 암송구절</h3><p>${esc(W.memory)}</p>${W.memoryAns && ((sub && famRv() === 'submit') || (famRv() === 'verse' && famSunOpen(w))) ? `<details><summary class="muted">정답 보기</summary><p>${esc(W.memoryAns)}</p></details>` : ''}` : ''}
  </section>`;
}
function famShow() {
  const w = famWeekId(); if (!w) return noWeek();
  const W = Fam.weeks[w], ds = famPickDay(w), D = W.days[famDay], ms = famMembers(), n = D.qs.length;
  const card = (q, i) => { const k = famDay + '-' + i, got = ms.filter(([x]) => (famAns(w, x).a[k] || '').trim());
    return `<article class="short"><div class="sn">${i + 1} / ${n} · ${famDay} · ${esc(D.range)}</div><div class="sq">${esc(q.q)}</div>
      <div class="row2"><button class="btn${famOpen[k] ? ' on' : ''}" data-act="famopen" data-k="${k}">가족 답 ${got.length}/${ms.length}</button>${famRv() !== 'never' ? `<button class="btn${famOpen[k + 'v'] ? ' on' : ' pri'}" data-act="famopen" data-k="${k}v">${famRv() === 'verse' && !famSunOpen(w) ? '구절' : '정답'}</button>` : ''}${(q.verses || []).length ? `<button class="btn" data-act="say" data-t="${esc(q.verses.map(v => v.text).join(' '))}" data-l="ko-KR">구절 듣기</button>` : ''}</div>
      ${famOpen[k] ? `<div>${ms.map(([x]) => `<div class="note">${chipOf(x)}${esc(famAns(w, x).a[k] || '아직 안 적음')}</div>`).join('')}</div>` : ''}
      ${famOpen[k + 'v'] && famRv() !== 'never' ? verseHtml(q, famRv() === 'verse' && !famSunOpen(w)) : ''}</article>`; };
  const last = `<article class="short"><div class="sn">마무리</div>${W.memory ? `<div class="sq" style="font-size:20px">${esc(W.memory)}</div>${W.memoryAns && famRv() !== 'never' && (famRv() !== 'verse' || famSunOpen(w)) ? `<button class="btn${famOpen.mem ? ' on' : ''}" data-act="famopen" data-k="mem">암송구절 정답</button>${famOpen.mem ? `<p>${esc(W.memoryAns)}</p>` : ''}` : ''}` : '<div class="sq">수고했습니다</div>'}
    <h3>함께 기도할 제목</h3>${famPrayList(true) || '<p class="muted">아직 올라온 기도제목이 없습니다.</p>'}</article>`;
  return `<div class="hd">${famWeekSel(w)}<span class="muted">위아래로 넘기세요</span></div><div class="pills">${ds.map(d => `<button data-act="famday" data-k="${d}" aria-pressed="${d === famDay}">${d.replace('요일', '')}</button>`).join('')}</div>
    <div class="shorts" tabindex="0" aria-label="한 문제씩 보기">${D.qs.map(card).join('')}${last}</div>`;
}
const prayCount = (p, d) => Object.keys((p.pray || {})[d] || {}).length;
function famPrayList(short) {
  const open = famPE().filter(([, p]) => !p.answered), t = today();
  return famMembers().map(([m]) => { const l = open.filter(([, p]) => p.mid === m).sort((a, b) => (a[1].at || 0) - (b[1].at || 0)); if (!l.length) return '';
    return `<div style="margin:10px 0">${chipOf(m)}<ul style="margin:4px 0 0">${l.map(([id, p]) => { const mine = !!(((p.pray || {})[t] || {})[Fam.act]);
      return `<li class="li"><span class="tx"><span class="t">${esc(p.text)}</span>${short ? '' : `<small>${md(p.since)}부터 · 오늘 ${prayCount(p, t)}명 기도</small>`}</span>${short ? '' : `<button class="btn sm${mine ? ' on' : ''}" data-act="famprayed" data-id="${esc(id)}">${mine ? '기도함 ✓' : '기도했어요'}</button>${famCanAct(p.mid) || Fam.admin ? `<button class="btn sm" data-act="famans" data-id="${esc(id)}">응답됨</button><button class="x" data-act="fampdel" data-id="${esc(id)}" aria-label="삭제">×</button>` : ''}`}</li>`; }).join('')}</ul></div>`; }).join('');
}
function famPray() {
  const ans = famPE().filter(([, p]) => p.answered).sort((a, b) => (b[1].answered || '').localeCompare(a[1].answered || ''));
  return `<div class="grid"><section class="card"><h2>기도제목 올리기</h2><p class="muted">${chipOf(Fam.act)}이름으로 올라갑니다. 가족방 사람들만 봅니다.</p>
    <textarea id="famPt" rows="3" placeholder="예: 기말고사 잘 준비하도록, 할머니 건강" aria-label="기도제목"></textarea>
    <button class="btn pri" data-act="famptadd" style="margin-top:8px">올리기</button>
  </section><section class="card"><div class="hd"><h2>가족 기도제목</h2><button class="btn sm" data-act="famptcopy">모아서 복사</button></div>
    ${famPrayList(false) || '<p class="empty">아직 없습니다. 가족마다 하나씩 올려 보세요.</p>'}
    ${ans.length ? `<details style="margin-top:8px"><summary class="muted">응답 기록 ${ans.length}</summary>${ans.map(([, p]) => `<p class="muted" style="margin:4px 0">${md(p.answered)} · ${esc(famM(p.mid).name)} · ${esc(p.text)}</p>`).join('')}</details>` : ''}
  </section></div>`;
}
function famBoard() {
  const w = famWeekId(), ms = famMembers(), ds = w ? famDays(w) : [], td = DAYS[parse(today()).getDay()];
  const cell = (m, d) => { const A = famAns(w, m), qn = Fam.weeks[w].days[d].qs.length, an = Fam.weeks[w].days[d].qs.filter((_, i) => (A.a[d + '-' + i] || '').trim()).length;
    return A.done[d] ? '<td class="ok">✓</td>' : an ? `<td>${an}/${qn}</td>` : '<td class="muted">·</td>'; };
  const todayLeft = w && ds.includes(td) ? ms.filter(([m]) => !famDayDone(w, m, td)) : [];
  const t = today(), wk = Array.from({ length: 7 }, (_, i) => addDays(weekStart(t), i));
  const prayed = m => Object.values(Fam.prayers).reduce((n, p) => n + wk.filter(d => ((p.pray || {})[d] || {})[m]).length, 0);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const dot = (x, d) => { const f = x ? x.f : 0; return `<span class="wdot" title="${md(d)}${x ? ' · ' + Math.round(f * 100) + '%' : ''}" style="background:${!x ? 'var(--track)' : f >= 1 ? WOC : 'color-mix(in srgb,' + WOC + ' ' + Math.max(25, Math.round(f * 100)) + '%, var(--track))'}">${x && x.s ? '🏊' : ''}</span>`; };
  const stat = m => { const st = Fam.stats[m]; if (!st) return `<tr><th>${chipOf(m)}</th><td colspan="3" class="muted">${famM(m).acct === false ? '계정 없이 참여 · 기록 없음' : '아직 기록이 없습니다'}</td></tr>`;
    const b = st.book, r = st.last && st.last.review;
    return `<tr><th>${chipOf(m)}</th><td><div class="wdots">${last7.map(d => dot((st.wo || {})[d], d)).join('')}</div><small class="muted">${st.streak ? '🔥 ' + st.streak + '일 연속' : '오늘 시작해 봐요'}</small> ${cheerBtn(m, 'wo')}</td>
      <td>${b ? `📖 ${esc(b.title)}${b.pages ? `<div class="prog" style="margin:4px 0"><i style="width:${Math.min(100, Math.round(b.page / b.pages * 100))}%"></i></div><small class="muted">${b.page}/${b.pages}쪽</small>` : ''}` : '<span class="muted">읽는 책 없음</span>'}<br>${cheerBtn(m, 'book')} <small class="muted">올해 ${st.done || 0}권 다 읽음${st.readDays ? ' · 이번 주 ' + st.readDays + '번 기록' : ''}</small></td>
      <td>${st.last ? `<small>최근 다 읽은 책</small><br><b>${esc(st.last.title)}</b>${r && r.stars ? ' ' + '★'.repeat(r.stars) : ''}${r && r.line ? `<br><small>“${esc(r.line)}”</small>` : ''}${r && r.text ? `<details><summary class="muted">독후감 보기</summary><p style="white-space:pre-wrap">${esc(r.text)}</p></details>` : ''}` : ''}</td></tr>`; };
  const health = `<section class="card" style="grid-column:1/-1"><h2>운동 · 독서 현황</h2><p class="muted">최근 7일 운동(진할수록 많이 함) · 연속 운동 · 읽는 책</p>
    <div style="overflow-x:auto"><table class="board stat"><tbody>${ms.map(([m]) => stat(m)).join('')}</tbody></table></div></section>`;
  return `<div class="grid">${famChalCard()}${health}<section class="card"><h2>이번 주 숙제 현황</h2>
    ${w ? `<div style="overflow-x:auto"><table class="board"><thead><tr><th></th>${ds.map(d => `<th${d === td ? ' class="td"' : ''}>${d.replace('요일', '')}</th>`).join('')}<th>합계</th><th>응원</th></tr></thead>
    <tbody>${ms.map(([m]) => `<tr><th>${chipOf(m)}</th>${ds.map(d => cell(m, d)).join('')}<td><b>${ds.filter(d => famDayDone(w, m, d)).length}</b>/${ds.length}</td><td>${cheerBtn(m, 'hw')}</td></tr>`).join('')}</tbody></table></div>
    ${ds.includes(td) ? `<p class="muted" style="margin-top:10px">${todayLeft.length ? '오늘 아직: ' + todayLeft.map(([m]) => esc(famM(m).name)).join(', ') : '오늘 숙제를 모두 마쳤습니다. 감사합니다!'}</p>` : ''}` : '<p class="muted">아직 숙제가 없습니다.</p>'}
  </section><section class="card"><h2>이번 주 함께 기도</h2><ul>${ms.map(([m]) => `<li class="li"><span class="tx"><span class="t">${chipOf(m)}</span><small>올린 제목 ${Object.values(Fam.prayers).filter(p => p.mid === m && !p.answered).length}개</small></span><b>${prayed(m)}번 기도</b></li>`).join('')}</ul></section></div>`;
}
/* 👏 응원: 이번 주(일~토) 가족끼리 운동·독서·숙제에 응원을 보냅니다 */
const CHEER = { wo: '운동', book: '독서', hw: '숙제' }, CHEERO = { wo: '운동을', book: '독서를', hw: '숙제를' };
const cheersOf = (m, kind) => { const wk = weekStart(today()); return Object.values(Fam.cheers || {}).filter(c => c.to === m && c.kind === kind && c.week === wk); };
function cheerBtn(m, kind) {
  const cs = cheersOf(m, kind), n = cs.length, who = cs.map(c => famM(c.from).name).join(', ');
  if (m === Fam.me) return n ? `<span class="cheer got" title="${esc(who)}">👏 ${n}</span>` : '';
  const mine = cs.some(c => c.from === Fam.me);
  return `<button class="cheer${mine ? ' on' : ''}" data-act="famcheer" data-id="${esc(m)}" data-k="${kind}" aria-pressed="${mine}" aria-label="${esc(famM(m).name)} ${CHEER[kind]} 응원하기" title="${esc(who || '첫 응원을 보내 보세요')}">👏${n ? ' ' + n : ''}</button>`;
}
function famCheer(m, kind) {
  const wk = weekStart(today()), id = wk + '_' + kind + '_' + m + '_' + Fam.me;
  if (Fam.cheers[id]) { famDel('cheers', id); return; }
  famPut('cheers', id, { from: Fam.me, to: m, kind, week: wk, date: today(), at: Date.now() });
  toast(famM(m).name + '님의 ' + CHEERO[kind] + ' 응원했습니다 👏');
}
function famCheerNote() {
  if (!Fam.me) return; const key = 'myportal-cheer-' + Fam.me, seen = +localStorage.getItem(key) || 0;
  const nw = Object.values(Fam.cheers || {}).filter(c => c.to === Fam.me && c.from !== Fam.me && (c.at || 0) > seen);
  if (!nw.length) return;
  try { localStorage.setItem(key, String(Math.max(...nw.map(c => c.at || 0)))); } catch (e) {}
  if (!seen) return; // 처음 연 날은 지난 응원으로 알림을 띄우지 않음
  const names = [...new Set(nw.map(c => famM(c.from).name))].join(', ');
  setTimeout(() => toast(nw.length === 1 ? `👏 ${names}님이 내 ${CHEERO[nw[0].kind]} 응원했어요` : `👏 응원 ${nw.length}개를 받았어요 · ${names}`), 600);
}
/* 🏆 가족 주간 도전: 관리자가 이번 주(일~토) 목표를 정하고, 각자 기록으로 자동 계산 */
const CHAL = [{ k: 'wo', n: '운동한 날', u: '일', max: 7 }, { k: 'read', n: '책 읽은 날', u: '일', max: 7 }, { k: 'hw', n: '숙제 제출', u: '일', max: 6 }, { k: 'pray', n: '가족 기도', u: '번', max: 99 }];
function chalVal(m, k, wk) {
  const t = today(), days = Array.from({ length: 7 }, (_, i) => addDays(wk, i)).filter(d => d <= t), st = Fam.stats[m] || {};
  if (k === 'wo') return days.filter(d => (st.wo || {})[d]).length;
  if (k === 'read') return days.filter(d => (st.rd || []).includes(d)).length;
  if (k === 'hw') { const w = Fam.weeks[wk] ? wk : famWeekId(); return w ? famDays(w).filter(d => famDayDone(w, m, d)).length : 0; }
  if (k === 'pray') return Object.values(Fam.prayers).reduce((n, p) => n + days.filter(d => ((p.pray || {})[d] || {})[m]).length, 0);
  return 0;
}
function famChalCard() {
  const wk = weekStart(today()), C = (Fam.chal || {})[wk], items = C ? CHAL.filter(c => (C.goal || {})[c.k] > 0) : [];
  const ms = famMembers().filter(([m, o]) => o.acct !== false || Fam.stats[m]);
  const form = Fam.admin ? `<details${C ? '' : ' open'} style="margin-top:10px"><summary><b>${C ? '도전 바꾸기' : '이번 주 도전 정하기'}</b></summary>
    <p class="muted">0이면 그 항목은 빼요. 가족 모두가 목표를 채우면 성공!</p>
    <div class="woset">${CHAL.map(c => `<label>${c.n} <input type="number" id="ch-${c.k}" min="0" max="${c.max}" value="${C ? (C.goal || {})[c.k] || 0 : c.k === 'wo' ? 3 : c.k === 'hw' ? 5 : 0}" style="max-width:70px"> ${c.u}</label>`).join('')}</div>
    <input type="text" id="chReward" value="${esc(C ? C.reward || '' : '')}" placeholder="성공하면? (예: 토요일 저녁 치킨 🍗)" aria-label="보상" style="margin-top:8px">
    <div class="row2" style="margin-top:8px"><button class="btn pri" data-act="famchal">저장</button>${C ? '<button class="btn" data-act="famchaldel">이번 주 도전 없애기</button>' : ''}</div></details>` : '';
  if (!items.length) return Fam.admin ? `<section class="card" style="grid-column:1/-1"><h2>🏆 이번 주 가족 도전</h2><p class="muted">이번 주(${md(wk)}~) 다 같이 할 목표를 정해 보세요.</p>${form}</section>` : '';
  const ok = (m, c) => chalVal(m, c.k, wk) >= C.goal[c.k], allOk = m => items.every(c => ok(m, c));
  const done = ms.filter(([m]) => allOk(m)).length, win = ms.length && done === ms.length;
  return `<section class="card chal${win ? ' win' : ''}" style="grid-column:1/-1"><div class="hd"><div><h2>🏆 이번 주 가족 도전</h2><span class="muted">${md(wk)} ~ ${md(addDays(wk, 6))} · ${items.map(c => c.n + ' ' + C.goal[c.k] + c.u).join(' · ')}</span></div><b>${done}/${ms.length}명</b></div>
    ${win ? `<p class="chalwin">🎉 우리 가족 이번 주 도전 성공!${C.reward ? ' ' + esc(C.reward) : ''}</p>` : C.reward ? `<p class="muted">성공하면: <b>${esc(C.reward)}</b></p>` : ''}
    ${ms.map(([m]) => `<div class="chrow"><div>${chipOf(m)}${allOk(m) ? ' ✅' : ''}</div><div class="chits">${items.map(c => { const v = chalVal(m, c.k, wk), g = C.goal[c.k];
      return `<div><small class="muted">${c.n}</small><div class="prog" style="margin:4px 0"><i style="width:${Math.min(100, Math.round(v / g * 100))}%;${v >= g ? 'background:var(--ok)' : ''}"></i></div><small>${Math.min(v, g)}/${g}${c.u}${v >= g ? ' ✓' : ''}</small></div>`; }).join('')}</div></div>`).join('')}
    ${form}</section>`;
}
function famAdmin() {
  const link = famLink(), local = Store.mode === 'local', w = famWeekId(), h = HW();
  const joins = Object.entries(Fam.joins);
  const meNm = ((Fam.doc.members || {})[Fam.doc.admin] || {}).name || '';
  return `<div class="grid">${famIsH() ? hReqAdmin() : ''}
  ${!famIsH() && meNm.trim() === '나' ? `<section class="card"><h2>👋 가족에게 보일 내 이름</h2><p class="hsmall">지금 내 이름이 <b>'나'</b>로 되어 있어서, 가족 화면에서는 누가 누구인지 헷갈려요. 가족이 알아볼 이름으로 바꿔 주세요.</p><div class="row2"><input type="text" id="famMe" value="haki*^.^*" aria-label="내 이름"><button class="btn pri sm" data-act="famme">바꾸기</button></div></section>` : ''}
  ${joins.length ? `<section class="card"><h2>들어오기 요청 ${joins.length}</h2><ul>${joins.map(([u, j]) => `<li class="li"><span class="tx"><span class="t"><b>${esc(j.name)}</b></span><small>${esc(j.email || '이름으로 참여 · 구글 계정 없음')}</small></span><button class="btn sm pri" data-act="famok" data-id="${esc(u)}">승인</button><button class="btn sm" data-act="famno" data-id="${esc(u)}">거절</button></li>`).join('')}</ul></section>` : ''}
  <section class="card"><h2>이번 주 숙제 보내기</h2>
    <p class="muted">${h ? `내 숙제: ${md(h.date)} 주보 · ${Object.keys(h.days || {}).length}일` : '아직 이번 주 주보가 없습니다.'}<br>${w ? `가족방: ${md(w)} 주보 · ${new Date(Fam.weeks[w].at).toTimeString().slice(0, 5)} 보냄` : '가족방에 보낸 숙제가 없습니다.'}</p>
    <p class="muted">주보를 올리거나 답을 받으면 자동으로 보내집니다. 숙제를 고쳤을 때만 눌러 주세요.</p>
    <button class="btn pri" data-act="fampub">이번 주 숙제 보내기</button></section>
  ${famIsH() ? '' : `<section class="card"><h2>AI 정답 공개</h2><p class="muted">내가 Claude·제미나이에게 받은 정답(핵심 정리·구절)을 가족에게 언제 보여 줄지 정합니다. 묻는 대화 내용과 API 키는 가족에게 가지 않습니다.</p>
    <div class="pills">${[['verse', '구절은 바로 · 핵심은 주일'], ['submit', '제출하면 바로'], ['sunday', '주일 발표 때만'], ['never', '보여 주지 않음']].map(([k, n]) => `<button data-act="famreveal" data-k="${k}" aria-pressed="${famRv() === k}">${n}</button>`).join('')}</div></section>`}
  <section class="card"><h2>가족</h2><ul>${famMembers().map(([m, o]) => `<li class="li"><span class="tx"><span class="t">${chipOf(m)}${m === Fam.doc.admin ? '<small class="muted">관리자</small>' : ''}</span><small>${m === Fam.doc.admin ? '나 (이 포털 주인)' : o.acct ? '자기 계정으로 참여' : '이 기기에서 대신 적기'}</small></span>${famIsH() && m !== Fam.doc.admin && o.acct ? `<button class="btn sm${hu(Fam.doc.treasurers).includes(m) ? ' on' : ''}" data-act="famtreas" data-id="${esc(m)}">${hu(Fam.doc.treasurers).includes(m) ? '💰 회계 ✓' : '회계 지정'}</button>` : ''}<button class="btn sm" data-act="famren" data-id="${esc(m)}">이름</button>${m !== Fam.doc.admin ? `<button class="x" data-act="famrm" data-id="${esc(m)}" aria-label="내보내기">×</button>` : ''}</li>`).join('')}</ul>
    ${famIsH() ? '' : `<h3>계정 없이 추가 (어린 자녀 등)</h3><div class="row2"><input type="text" id="famKid" placeholder="이름" aria-label="이름"><button class="btn sm" data-act="famkid">추가</button></div>
    <p class="muted" style="margin-top:6px">이 기기에서 "적는 사람"을 바꿔 가며 대신 적을 수 있습니다.</p>`}</section>
  <section class="card"><h2>가족 초대</h2>${local ? '<p class="muted">초대 링크는 Firebase를 연결한 뒤에 쓸 수 있습니다(설치안내 참고). 지금은 이 기기에서 가족을 추가해 번갈아 적으세요.</p>' :
    `<p class="muted">링크를 가족 단톡방이나 밴드로 보내세요. 가족이 구글 로그인이나 이름만 넣고 요청하면, 여기서 승인합니다. 승인 전에는 아무것도 볼 수 없습니다. 가족에게는 <a href="guide.html" target="_blank" rel="noopener">사용 안내</a> 링크도 함께 보내 주세요.</p>
    <input type="text" readonly value="${esc(link)}" aria-label="초대 링크" style="margin:8px 0"><div class="row2"><button class="btn pri" data-act="famlink">링크 복사</button>${navigator.share ? '<button class="btn" data-act="famshare">공유하기</button>' : ''}</div>`}</section>
  </div>`;
}
const famRv = () => (Fam.doc || {}).reveal || 'submit';
function famPresenters(w) {
  const P = (Fam.doc || {}).present || {}, skip = P.skip || [], list = famMembers().map(([m]) => m).filter(m => !skip.includes(m));
  const wk = Math.round(parse(w).getTime() / 6048e5), n = list.length;
  return { unit: P.unit || 'day', skip, list, at: i => n ? list[(((i + (P.shift || 0) + wk) % n) + n) % n] : null };
}
const famTalkWeek = () => { if (famWeek && Fam.weeks[famWeek]) return famWeek; return Object.keys(Fam.weeks).sort().filter(k => addDays(k, 7) <= today()).pop() || famWeekId(); };
function famTalk() {
  const w = famTalkWeek(); if (!w) return noWeek();
  const W = Fam.weeks[w], ds = famDays(w), ms = famMembers(), R = famPresenters(w), rv = famRv() !== 'never';
  let slot = 0; const plan = [];
  const body = ds.map(d => { const D = W.days[d], dp = R.unit === 'day' ? R.at(slot++) : null; if (dp) plan.push([d, dp]);
    return `<section class="card talkday"><div class="hd"><h2>${d} · ${esc(D.range)}</h2>${dp ? `<span>발표 ${chipOf(dp)}</span>` : ''}</div>
      ${D.qs.map((q, i) => { const k = d + '-' + i, qp = R.unit === 'q' ? R.at(slot++) : dp; if (R.unit === 'q' && qp) plan.push([d.replace('요일', '') + ' ' + (i + 1) + '번', qp]);
        const order = ms.map(([m]) => m).sort((a, b) => (b === qp) - (a === qp));
        const ans = order.map(m => { const t = (famAns(w, m).a[k] || '').trim(); return t ? `<div class="note${m === qp ? ' lead' : ''}">${chipOf(m)}${esc(t)}</div>` : ''; }).join('');
        return `<div class="phr"><div class="m" style="color:var(--ink);font-weight:700">${i + 1}. ${esc(q.q)}${R.unit === 'q' && qp ? ' ' + chipOf(qp) : ''}</div>
          ${ans || '<p class="muted">아직 적은 답이 없습니다.</p>'}
          ${rv ? (famOpen['t' + k] || famOpen.tall ? verseHtml(q) : `<button class="btn sm noprint" data-act="famopen" data-k="t${k}">정답 펼치기</button>`) : ''}</div>`; }).join('')}</section>`; }).join('');
  const who = {}; plan.forEach(([x, m]) => (who[m] = who[m] || []).push(x.replace('요일', '')));
  const ctl = Fam.admin ? `<div class="noprint"><div class="pills"><span class="muted" style="align-self:center">나누기</span>${[['day', '요일별'], ['q', '문항별']].map(([k, n]) => `<button data-act="famunit" data-k="${k}" aria-pressed="${R.unit === k}">${n}</button>`).join('')}<button data-act="famshift">순서 한 칸 돌리기</button></div>
    <div class="pills"><span class="muted" style="align-self:center">발표하는 사람</span>${ms.map(([m, o]) => `<button data-act="famskip" data-id="${esc(m)}" aria-pressed="${!R.skip.includes(m)}">${esc(o.name)}</button>`).join('')}</div></div>` : '';
  return `<div class="talk"><section class="card"><div class="hd"><div><h2>주일 발표 · ${md(w)} 주보 숙제</h2><span class="muted">한 주 동안 적은 답을 한 번에 봅니다 · 발표 순서는 매주 자동으로 돌아갑니다</span><div class="noprint" style="margin-top:6px">${famWeekSel(w)}</div></div>
      <div class="row2 noprint">${rv ? `<button class="btn sm${famOpen.tall ? ' on' : ''}" data-act="famopen" data-k="tall">정답 모두 펼치기</button>` : ''}<button class="btn sm" data-act="famfull">전체 화면</button><button class="btn sm" data-act="famprint">인쇄·PDF</button></div></div>
    <ul>${R.list.map(m => `<li class="li"><span class="tx"><span class="t">${chipOf(m)} ${esc((who[m] || []).join(', ') || '이번 주 발표 없음')}</span></span><small class="muted">숙제 ${ds.filter(d => famDayDone(w, m, d)).length}/${ds.length}</small></li>`).join('')}</ul>${ctl}</section>
    ${body}
    ${W.memory ? `<section class="card talkday"><h2>이번 주 암송구절</h2><p>${esc(W.memory)}</p>${W.memoryAns && rv ? (famOpen.tall || famOpen.tmem ? `<p><b>${esc(W.memoryAns)}</b></p>` : '<button class="btn sm noprint" data-act="famopen" data-k="tmem">정답 펼치기</button>') : ''}</section>` : ''}</div>`;
}
function famPrayText() {
  const open = famPE().map(x => x[1]).filter(p => !p.answered);
  return `[${Fam.doc.name} 기도제목 ${md(today())}]\n` + famMembers().map(([m, o]) => { const l = open.filter(p => p.mid === m); return l.length ? `■ ${o.name}\n` + l.map(p => ' - ' + p.text).join('\n') : ''; }).filter(Boolean).join('\n');
}
async function famAction(a, id, k, b) {
  switch (a) {
    case 'famtab': famTab = k; render(); return true;
    case 'famday': famDay = k; render(); return true;
    case 'famact': Fam.act = k; render(); return true;
    case 'famopen': famOpen[k] = !famOpen[k]; render(); return true;
    case 'famcreate': { const n = val('famNew') || '우리 가족'; famCreate(n); return true; }
    case 'famretry': famListen(Fam.id || localStorage.getItem(FIDKEY), false); return true;
    case 'famjoin': { const n = val('famName'); if (!n) { $('famName').focus(); return true; } const fid = Fam.id || localStorage.getItem(FIDKEY);
      try { await Store.fs.collection('families').doc(fid).collection('joins').doc(Store.uid).set({ name: n, email: Store.email || '', at: Date.now() }); Fam.state = 'waiting'; render(); Fam.retry = setTimeout(() => famListen(fid, false), 20000); }
      catch (e) { toast('요청하지 못했습니다: ' + (e.code || e.message)); } return true; }
    case 'famsub': { const w = famWeekId(), m = Fam.act, A = famAns(w, m), on = !A.done[k];
      document.querySelectorAll('textarea[id^="fa-"]').forEach(t => { A.a[t.id.slice(3)] = t.value; });
      famPut('answers', w + '_' + m, { ...A, mid: m, week: w, done: { ...A.done, [k]: on }, at: Date.now() }); famToHw(w, m, filled(A.a), { [k]: on }); if (on) toast(famM(m).name + ' · ' + k + ' 숙제를 제출했습니다'); return true; }
    case 'famptadd': { const t = val('famPt'); if (!t) { $('famPt').focus(); return true; } famPut('prayers', uid(), { mid: Fam.act, text: t, since: today(), answered: '', pray: {}, at: Date.now() }); toast('기도제목을 올렸습니다'); return true; }
    case 'famprayed': { const p = Fam.prayers[id], t = today(), d = { ...((p.pray || {})[t] || {}) }; if (d[Fam.act]) delete d[Fam.act]; else d[Fam.act] = true; famPut('prayers', id, { ...p, pray: { ...(p.pray || {}), [t]: d } }); return true; }
    case 'famans': { const p = Fam.prayers[id]; famPut('prayers', id, { ...p, answered: today() }); toast('응답 기록으로 옮겼습니다. 감사합니다'); return true; }
    case 'fampdel': if (confirm('이 기도제목을 지울까요?')) famDel('prayers', id); return true;
    case 'famptcopy': copy(famPrayText()); return true;
    case 'fampub': famPublish(false); return true;
    case 'famlink': copy(famLink()); return true;
    case 'famshare': navigator.share({ title: Fam.doc.name, text: famIsH() ? '동래언약교회 한나회방에 초대합니다. 이름만 넣거나 구글로 로그인해 들어오세요.' : Fam.doc.name + ' 숙제방에 초대합니다. 구글로 로그인해 들어오세요.', url: famLink() }).catch(() => {}); return true;
    case 'famhsave': { const w = famWeekId(), L = hLA(w); document.querySelectorAll('textarea[id^="fa-"]').forEach(t => { L.a[t.id.slice(3)] = t.value; }); L.done[k] = !L.done[k]; hLAset(w, L); if (L.done[k]) toast(k + ' 숙제를 했습니다 👍'); render(); return true; }
    case 'famreq': { const t = val('hrqT'), d = val('hrqD'); if (!t) { $('hrqT').focus(); return true; } famPut('prayers', 'rq' + uid(), { kind: 'req', mid: Fam.me, date: d, text: t, since: today(), answered: '', pray: {}, at: Date.now() }); toast('회장님께 바꾸기 요청을 보냈습니다'); return true; }
    case 'famtreas': { const t = hu(Fam.doc.treasurers), on = !t.includes(id); famSet({ ...Fam.doc, treasurers: on ? t.concat(id) : t.filter(x => x !== id) }); toast(famM(id).name + (on ? ' 님을 회계로 지정했습니다. 회비 장부를 적을 수 있습니다' : ' 님의 회계 권한을 뺐습니다')); return true; }
    case 'famreqok': { const p = Fam.prayers[id]; famPut('prayers', id, { ...p, answered: today() }); toast('처리했습니다'); return true; }
    case 'famreqdel': if (confirm('이 요청을 지울까요?')) famDel('prayers', id); return true;
    case 'famkid': { const n = val('famKid'); if (!n) { $('famKid').focus(); return true; } const ms = famMembers(), mid = 'k' + uid(); famSet({ ...Fam.doc, members: { ...Fam.doc.members, [mid]: { name: n, acct: false, order: ms.length, color: FCOLORS[ms.length % FCOLORS.length] } } }); toast(n + ' 님을 추가했습니다'); return true; }
    case 'famme': { const n = val('famMe'); if (!n) return true; famSet({ ...Fam.doc, members: { ...Fam.doc.members, [Fam.doc.admin]: { ...Fam.doc.members[Fam.doc.admin], name: n } } }); toast('가족에게 ' + n + '(으)로 보여요'); return true; }
    case 'famren': { const n = prompt('이름', famM(id).name); if (n && n.trim()) famSet({ ...Fam.doc, members: { ...Fam.doc.members, [id]: { ...famM(id), name: n.trim() } } }); return true; }
    case 'famrm': { if (!confirm(famM(id).name + ' 님을 가족방에서 내보낼까요? 적은 답은 남습니다.')) return true; const ms = { ...Fam.doc.members }; delete ms[id]; famSet({ ...Fam.doc, members: ms, uids: (Fam.doc.uids || []).filter(u => u !== id) }); if (Store.mode === 'cloud') Store.fs.collection('members').doc(id).delete().catch(() => {}); if (Fam.act === id) Fam.act = Fam.me; return true; }
    case 'famok': { const j = Fam.joins[id], n = famMembers().length; if (Store.mode === 'cloud' && !famIsH()) await Store.fs.collection('members').doc(id).set({ fid: Fam.id, name: j.name, at: Date.now() }).catch(e => toast('개인 공간을 열지 못했습니다: ' + e.code)); famSet({ ...Fam.doc, uids: [...new Set([...(Fam.doc.uids || []), id])], members: { ...Fam.doc.members, [id]: { name: j.name, acct: true, order: n, color: FCOLORS[n % FCOLORS.length] } } }); famDel('joins', id); toast(j.name + ' 님을 승인했습니다'); return true; }
    case 'famreveal': famSet({ ...Fam.doc, reveal: k }); return true;
    case 'famunit': famSet({ ...Fam.doc, present: { ...(Fam.doc.present || {}), unit: k } }); return true;
    case 'famshift': { const P = Fam.doc.present || {}; famSet({ ...Fam.doc, present: { ...P, shift: (P.shift || 0) + 1 } }); return true; }
    case 'famskip': { const P = Fam.doc.present || {}, sk = P.skip || []; famSet({ ...Fam.doc, present: { ...P, skip: sk.includes(id) ? sk.filter(x => x !== id) : sk.concat(id) } }); return true; }
    case 'famfull': { const el = document.querySelector('.talk'); if (el && el.requestFullscreen) el.requestFullscreen().catch(() => toast('전체 화면을 열지 못했습니다')); return true; }
    case 'famprint': famOpen.tall = famRv() !== 'never'; render(); setTimeout(() => window.print(), 200); return true;
    case 'famno': if (confirm('요청을 거절할까요?')) famDel('joins', id); return true;
    case 'famcheer': famCheer(id, k); return true;
    case 'famchal': { const goal = {}; CHAL.forEach(c => { goal[c.k] = Math.max(0, Math.min(c.max, +val('ch-' + c.k) || 0)); });
      if (!Object.values(goal).some(v => v > 0)) { toast('목표를 하나 이상 정해 주세요'); return true; }
      const wk = weekStart(today()); famPut('chal', wk, { week: wk, goal, reward: val('chReward'), by: Fam.me, at: Date.now() }); toast('이번 주 가족 도전을 정했습니다 🏆'); return true; }
    case 'famchaldel': if (confirm('이번 주 도전을 없앨까요?')) famDel('chal', weekStart(today())); return true;
  }
  return false;
}
/* 관리자 본인: 개인 숙제장(신앙→숙제)과 가족방 내 답을 자동으로 맞춥니다 (같은 주보 날짜일 때만) */
const famMineOk = () => !isMem() && (Store.mode === 'cloud' || Store.mode === 'local') && Fam.state === 'ready' && !!Fam.doc && Fam.doc.kind !== 'hanna' && !!Fam.me;
const filled = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => String(v || '').trim()));
function hwToFam(id, pa, pd) {
  if (!famMineOk() || !Fam.weeks[id]) return;
  const m = Fam.me, A = famAns(id, m);
  famPut('answers', id + '_' + m, { ...A, mid: m, week: id, a: { ...A.a, ...pa }, done: { ...A.done, ...pd }, at: Date.now() });
}
function famToHw(w, m, pa, pd) {
  if (m !== Fam.me || !famMineOk() || !S.hw[w]) return;
  const h = S.hw[w]; put('hw', w, { ...h, mine: { ...(h.mine || {}), ...pa }, done: { ...(h.done || {}), ...pd } });
}
let famMergeT = null;
function famMerge() {
  clearTimeout(famMergeT); famMergeT = setTimeout(() => {
    if (!famMineOk()) return;
    Object.keys(Fam.weeks).forEach(w => {
      const h = S.hw[w]; if (!h) return;
      const A = famAns(w, Fam.me), a = { ...A.a }, mine = { ...(h.mine || {}) }, d = { ...A.done }, hd = { ...(h.done || {}) };
      let fc = false, hc = false;
      new Set([...Object.keys(a), ...Object.keys(mine)]).forEach(k => {
        const x = String(a[k] || '').trim(), y = String(mine[k] || '').trim();
        if (!x && y) { a[k] = mine[k]; fc = true; } else if (x && !y) { mine[k] = a[k]; hc = true; }
      });
      new Set([...Object.keys(d), ...Object.keys(hd)]).forEach(k => {
        if (d[k] === undefined && hd[k] !== undefined) { d[k] = hd[k]; fc = true; } else if (hd[k] === undefined && d[k] !== undefined) { hd[k] = d[k]; hc = true; }
      });
      if (fc) famPut('answers', w + '_' + Fam.me, { ...A, mid: Fam.me, week: w, a, done: d, at: Date.now() });
      if (hc) put('hw', w, { ...h, mine, done: hd });
    });
  }, 800);
}
function famChange(e) {
  const t = e.target;
  if (t.id && t.id.startsWith('fa-') && famIsH()) { const w = famWeekId(), L = hLA(w); L.a[t.id.slice(3)] = t.value; hLAset(w, L); return true; }
  if (t.id && t.id.startsWith('fa-')) { const w = famWeekId(), m = Fam.act, A = famAns(w, m); famPut('answers', w + '_' + m, { ...A, mid: m, week: w, a: { ...A.a, [t.id.slice(3)]: t.value }, at: Date.now() }); famToHw(w, m, { [t.id.slice(3)]: t.value }, {}); return true; }
  if (t.id === 'famWk') { famWeek = t.value; famDay = null; render(); return true; }
  return false;
}

/* ───────── 운동 ─────────
   매일: 스트레칭 · 스쿼트 · 제자리 뛰기 · 플랭크 / 주 1회: 수영 */
const WO_DEF = { squat: 100, jump: 100, jumpSets: 3, plankSec: 60, plankSets: 3, swimDay: '', stAm: '06:30', stPm: '22:30' };
const woPlan = () => ({ ...WO_DEF, ...(isMem() ? { swimDay: 'none' } : {}), ...(S.settings.workout || {}) });
const woDay = d => S.workout[d] || {};
const WOC = '#0EA5E9';
function woParts(d) {
  const P = woPlan(), w = woDay(d);
  return [
    ['stretch', '스트레칭 (아침 · 자기 전)', ((w.stAm ? 1 : 0) + (w.stPm ? 1 : 0)) / 2, 1],
    ['squat', `스쿼트 ${P.squat}개`, Math.min(w.squat || 0, P.squat) / P.squat, 1],
    ['jump', `제자리 뛰기 (화장실 갈 때마다 ${P.jump}번)`, Math.min(w.jump || 0, P.jumpSets) / P.jumpSets, 1],
    ['plank', `플랭크 ${P.plankSec >= 60 && P.plankSec % 60 === 0 ? P.plankSec / 60 + '분' : P.plankSec + '초'} × ${P.plankSets}번`, Math.min(w.plank || 0, P.plankSets) / P.plankSets, 1]
  ];
}
const woFrac = d => { const p = woParts(d); return p.reduce((n, x) => n + x[2], 0) / p.length; };
const woFull = d => woParts(d).filter(x => x[2] >= 1).length;
const woDone = d => woFull(d) === 4;
const woSwimWeek = d => { const s = weekStart(d); return Array.from({ length: 7 }, (_, i) => addDays(s, i)).find(x => woDay(x).swim); };
function woStreak() { let n = 0, d = today(); if (!woDone(d)) d = addDays(d, -1); while (woDone(d)) { n++; d = addDays(d, -1); } return n; }
function woSet(patch, d) { d = d || today(); put('workout', d, { ...woDay(d), ...patch, at: Date.now() }); }

let woTimer = null, woLeft = 0;
function woStartPlank() {
  if (woTimer) { clearInterval(woTimer); woTimer = null; render(); return; }
  const P = woPlan(); woLeft = P.plankSec; Speech.say('시작', 'ko-KR', 1);
  const show = () => { const el = $('woT'); if (el) el.textContent = woLeft + '초'; };
  woTimer = setInterval(() => {
    woLeft--; show();
    if (woLeft === 10) Speech.say('10초', 'ko-KR', 1.1);
    if (woLeft <= 0) {
      clearInterval(woTimer); woTimer = null;
      const n = Math.min((woDay(today()).plank || 0) + 1, P.plankSets); woSet({ plank: n });
      try { navigator.vibrate && navigator.vibrate([300, 120, 300]); } catch (e) {}
      Speech.say(n >= P.plankSets ? '플랭크 끝. 수고하셨습니다' : `${n}번째 끝. 잠깐 쉬세요`, 'ko-KR', 1);
    }
  }, 1000);
  render(); show();
}

function vWorkout() {
  const t = today(), P = woPlan(), w = woDay(t), sw = woSwimWeek(t);
  const setBtns = (key, n, total, label) => `<div class="sets">${Array.from({ length: total }, (_, i) => `<button class="set${i < n ? ' on' : ''}" data-act="woset" data-k="${key}" data-v="${i + 1}" aria-label="${label} ${i + 1}세트">${i < n ? '✓' : i + 1}</button>`).join('')}</div>`;
  const pct = Math.round(woFrac(t) * 100);
  const daily = `<section class="card"><div class="hd"><div><h2>오늘 운동</h2><span class="muted">${md(t)} · ${woFull(t)}/4 · ${woStreak()}일 연속</span></div><b style="font-size:22px;color:${WOC}">${pct}%</b></div>
    <div class="prog" style="margin:4px 0 12px"><i style="width:${pct}%;background:${WOC}"></i></div>
    <div class="wo${w.stAm && w.stPm ? ' done' : ''}"><div><b>스트레칭</b><small>아침 ${P.stAm} · 자기 전 ${P.stPm}</small></div><div class="row2"><button class="btn${w.stAm ? ' on' : ' pri'}" data-act="wost" data-k="stAm">${w.stAm ? '아침 ✓' : '아침'}</button><button class="btn${w.stPm ? ' on' : ' pri'}" data-act="wost" data-k="stPm">${w.stPm ? '자기 전 ✓' : '자기 전'}</button></div></div>
    <div class="wo${(w.squat || 0) >= P.squat ? ' done' : ''}"><div><b>스쿼트 ${P.squat}개</b><small>${w.squat || 0} / ${P.squat}</small></div>
      <div class="row2">${[10, 20, 50].map(n => `<button class="btn sm" data-act="wosq" data-v="${n}">+${n}</button>`).join('')}<button class="btn sm${(w.squat || 0) >= P.squat ? ' on' : ' pri'}" data-act="wosq" data-v="all">${P.squat}개 다 함</button>${w.squat ? '<button class="x" data-act="wosq" data-v="0" aria-label="스쿼트 다시">↺</button>' : ''}</div></div>
    <div class="wo${(w.jump || 0) >= P.jumpSets ? ' done' : ''}"><div><b>제자리 뛰기</b><small>화장실 갈 때마다 ${P.jump}번 · 오늘 ${w.jump || 0}회 = ${(w.jump || 0) * P.jump}번 (목표 ${P.jumpSets}회 이상)</small></div>
      <div class="row2"><button class="btn pri" data-act="wojump" data-v="1">+1회 (${P.jump}번)</button>${w.jump ? '<button class="btn sm" data-act="wojump" data-v="-1" aria-label="한 회 빼기">−1</button>' : ''}</div></div>
    <div class="wo${(w.plank || 0) >= P.plankSets ? ' done' : ''}"><div><b>플랭크 ${P.plankSec}초</b><small>${w.plank || 0} / ${P.plankSets}번</small></div>
      <div class="row2">${(w.plank || 0) < P.plankSets ? `<button class="btn${woTimer ? ' sig' : ' pri'}" data-act="woplank">${woTimer ? '<span id="woT">' + woLeft + '초</span> · 멈춤' : '타이머 시작'}</button>` : ''}${setBtns('plank', w.plank || 0, P.plankSets, '플랭크')}</div></div>
  </section>`;
  const swim = `<section class="card"><div class="hd"><div><h2>이번 주 수영</h2><span class="muted">주 1회${P.swimDay !== '' ? ' · ' + WD[+P.swimDay] + '요일' : ''}</span></div>${sw ? `<b style="color:var(--ok)">${md(sw)} 함 ✓</b>` : '<span class="muted">아직</span>'}</div>
    ${w.swim ? `<p>오늘 ${w.swim.min ? w.swim.min + '분' : ''}${w.swim.dist ? ' · ' + w.swim.dist + 'm' : ''}${w.swim.note ? ' · ' + esc(w.swim.note) : ''} <button class="x" data-act="woswimdel" aria-label="오늘 수영 지우기">×</button></p>` : `<div class="row2" style="margin-top:8px"><input type="number" id="swMin" inputmode="numeric" placeholder="분" aria-label="수영 시간(분)" style="flex:0 1 90px"><input type="number" id="swDist" inputmode="numeric" placeholder="거리 m" aria-label="거리(m)" style="flex:0 1 110px"><input type="text" id="swNote" placeholder="메모 (자유형, 배영…)" aria-label="메모"></div><button class="btn pri" data-act="woswim" style="margin-top:8px">오늘 수영함</button>`}
  </section>`;
  // 이번 주 · 최근 4주
  const ws = weekStart(t), wk = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const sum = k => wk.reduce((n, d) => n + (woDay(d)[k] || 0), 0);
  const week = `<section class="card"><h2>이번 주</h2><div class="week">${wk.map(d => `<div class="day${d === t ? ' td' : ''}">${WD[parse(d).getDay()]}<b>${parse(d).getDate()}</b>${miniRing(d > t ? 0 : woFrac(d), WOC)}<span style="font-size:11px">${woDay(d).swim ? '수영' : '&nbsp;'}</span></div>`).join('')}</div>
    <ul style="margin-top:10px"><li class="li"><span class="tx">스쿼트</span><b>${sum('squat')}개</b></li><li class="li"><span class="tx">제자리 뛰기</span><b>${sum('jump') * P.jump}번</b></li><li class="li"><span class="tx">플랭크</span><b>${Math.round(sum('plank') * P.plankSec / 60 * 10) / 10}분</b></li><li class="li"><span class="tx">수영</span><b>${wk.filter(d => woDay(d).swim).length}회 · ${wk.reduce((n, d) => n + (+((woDay(d).swim || {}).dist) || 0), 0)}m</b></li></ul>
    <h3>최근 4주</h3><div class="heat">${Array.from({ length: 28 }, (_, i) => addDays(ws, i - 21)).map(d => `<i title="${md(d)}" style="opacity:${d > t ? .15 : .18 + woFrac(d) * .82};background:${woDay(d).swim ? 'var(--acc)' : WOC}"></i>`).join('')}</div>
    <p class="muted" style="margin-top:6px">진할수록 많이 한 날 · 남색은 수영한 날</p></section>`;
  const set = `<section class="card"><details><summary><b>목표 바꾸기</b></summary>
    <div class="woset"><label>아침 스트레칭 <input type="time" id="woSa" value="${P.stAm}"></label><label>자기 전 스트레칭 <input type="time" id="woSp" value="${P.stPm}"></label><label>스쿼트 <input type="number" id="woSq" value="${P.squat}"> 개</label><label>제자리 뛰기 한 번에 <input type="number" id="woJp" value="${P.jump}"> 번 · 하루 목표 <input type="number" id="woJs" value="${P.jumpSets}"> 회</label><label>플랭크 <input type="number" id="woPs" value="${P.plankSec}"> 초 × <input type="number" id="woPn" value="${P.plankSets}"> 번</label>
    <label>수영 요일 <select id="woSd"><option value="">정하지 않음</option><option value="none"${P.swimDay === 'none' ? ' selected' : ''}>수영 안 함</option>${[1, 2, 3, 4, 5, 6, 0].map(i => `<option value="${i}"${String(P.swimDay) === String(i) ? ' selected' : ''}>${WD[i]}요일</option>`).join('')}</select></label></div>
    <button class="btn" data-act="woplan" style="margin-top:8px">저장</button></details></section>`;
  return woPills() + `<div class="grid">${daily}<div style="display:grid;gap:20px;align-content:start">${P.swimDay === 'none' ? '' : swim}${week}${set}</div></div>`;
}
/* ───────── 운동일지 (실기 기록·훈련·몸 상태·피드백) : 각자 자기 것만, 가족 공유 안 함 ───────── */
let woView = 'today', tlDate = null, tlEv = null;
const woPills = () => `<div class="pills" style="margin-bottom:14px"><button data-act="woview" data-k="today" aria-pressed="${woView === 'today'}">오늘 운동</button><button data-act="woview" data-k="log" aria-pressed="${woView === 'log'}">운동일지</button></div>`;
const TL_DEF = [
  { id: 'lj', name: '제자리멀리뛰기', unit: 'cm', hi: true }, { id: 'su', name: '윗몸일으키기 (1분)', unit: '회', hi: true },
  { id: 'mb', name: '메디신볼 던지기', unit: 'm', hi: true }, { id: 's10', name: '10m 왕복달리기', unit: '초', hi: false },
  { id: 's20', name: '20m 왕복달리기', unit: '회', hi: true }, { id: 'sr', name: '좌전굴', unit: 'cm', hi: true },
  { id: 'bs', name: '배근력', unit: 'kg', hi: true }, { id: 'r100', name: '100m 달리기', unit: '초', hi: false }];
const TL_TPL = '■ 준비운동\n\n■ 본 훈련 (종목 · 세트 · 횟수)\n\n■ 보강 운동 (웨이트 등)\n\n■ 마무리 · 스트레칭\n';
const TL_COND = ['😫', '😕', '😐', '🙂', '😄'];
const tlEvents = () => (S.settings.tlog || {}).events || TL_DEF;
const tlNums = s => (String(s || '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
const tlBest = (e, arr) => arr && arr.length ? (e.hi ? Math.max(...arr) : Math.min(...arr)) : null;
const tlFmt = n => n == null ? '-' : (Math.round(n * 100) / 100).toString();
function tlHist(e) { return Object.keys(S.tlog).sort().map(d => [d, tlBest(e, (S.tlog[d].recs || {})[e.id])]).filter(([, v]) => v != null); }
function tlPB(e, exceptDay) { const vs = tlHist(e).filter(([d]) => d !== exceptDay).map(([, v]) => v); return vs.length ? (e.hi ? Math.max(...vs) : Math.min(...vs)) : null; }
function tlBadge(e, d) {
  const b = tlBest(e, ((S.tlog[d] || {}).recs || {})[e.id]), pb = tlPB(e, d);
  if (b == null) return pb == null ? '<span class="muted">기록 없음</span>' : `<span class="muted">최고 ${tlFmt(pb)}${esc(e.unit)}</span>`;
  if (pb == null) return `<b style="color:${WOC}">첫 기록 ${tlFmt(b)}${esc(e.unit)}</b>`;
  if (e.hi ? b > pb : b < pb) return `<b style="color:var(--ok)">🎉 최고 기록 경신! ${tlFmt(b)}${esc(e.unit)}</b> <span class="muted">(전 ${tlFmt(pb)})</span>`;
  const diff = Math.round((b - pb) * 100) / 100;
  return `<span class="muted">오늘 최고 ${tlFmt(b)} · 최고 기록 ${tlFmt(pb)}${esc(e.unit)} (${diff > 0 ? '+' : ''}${diff})</span>`;
}
function tlSave(patch, quiet) {
  const d = tlDate, o = { ...(S.tlog[d] || {}), ...patch, updated: Date.now() };
  if (quiet) { S.tlog = { ...S.tlog, [d]: o }; persist('tlog', d, o); return; }
  put('tlog', d, o);
}
function tlChart(e) {
  const h = tlHist(e).slice(-20);
  if (h.length < 2) return '<p class="muted">기록이 2번 이상 쌓이면 변화 그래프가 나옵니다.</p>';
  const W = 320, H = 140, px = 28, py = 16, vs = h.map(([, v]) => v), mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1;
  const X = i => px + (W - px * 2) * i / (h.length - 1), Y = v => H - py - (H - py * 2) * (v - mn) / rg;
  const pb = e.hi ? mx : mn, pts = h.map(([, v], i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="${esc(e.name)} 기록 변화">
    <polyline points="${pts}" fill="none" stroke="${WOC}" stroke-width="2.5" stroke-linejoin="round"/>
    ${h.map(([d, v], i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${v === pb ? 5 : 3.5}" fill="${v === pb ? 'var(--ok)' : WOC}"><title>${md(d)} · ${tlFmt(v)}${esc(e.unit)}</title></circle>`).join('')}
    <text x="${X(0)}" y="${H - 2}" font-size="10" fill="currentColor" opacity=".6">${md(h[0][0]).replace(/ .*/, '')}</text>
    <text x="${X(h.length - 1)}" y="${H - 2}" font-size="10" fill="currentColor" opacity=".6" text-anchor="end">${md(h[h.length - 1][0]).replace(/ .*/, '')}</text>
    <text x="2" y="${Y(mx) + 4}" font-size="10" fill="currentColor" opacity=".6">${tlFmt(mx)}</text><text x="2" y="${Y(mn) + 4}" font-size="10" fill="currentColor" opacity=".6">${tlFmt(mn)}</text></svg>
    <p class="muted">${e.hi ? '높을수록' : '낮을수록'} 좋은 종목 · 초록 점이 최고 기록 (${tlFmt(pb)}${esc(e.unit)}) · 최근 ${h.length}번</p>`;
}
function vTlog() {
  if (!tlDate) tlDate = today();
  const d = tlDate, o = S.tlog[d] || {}, ev = tlEvents(), t = today();
  if (!tlEv || !ev.find(e => e.id === tlEv)) tlEv = (ev.find(e => tlHist(e).length) || ev[0] || {}).id;
  const cur = ev.find(e => e.id === tlEv);
  const nav = `<div class="row2" style="align-items:center"><button class="btn sm" data-act="wotlday" data-k="-1" aria-label="전날">‹</button><input type="date" id="tlD" value="${d}" max="${t}" aria-label="날짜" style="max-width:170px"><button class="btn sm" data-act="wotlday" data-k="1" aria-label="다음 날"${d >= t ? ' disabled' : ''}>›</button>${d !== t ? '<button class="btn sm" data-act="wotlday" data-k="0">오늘</button>' : ''}</div>`;
  const recs = `<section class="card"><div class="hd"><div><h2>실기 기록</h2><span class="muted">여러 번 했으면 쉼표로 (예: 238, 245, 241) · 가장 좋은 기록으로 계산</span></div></div>
    ${ev.length ? ev.map(e => `<div class="wo"><div><b>${esc(e.name)}</b><small id="tlb-${esc(e.id)}">${tlBadge(e, d)}</small></div>
      <div class="row2" style="align-items:center"><input type="text" inputmode="decimal" id="tr-${esc(e.id)}" value="${esc(((o.recs || {})[e.id] || []).join(', '))}" placeholder="기록" aria-label="${esc(e.name)} 기록 (${esc(e.unit)})" style="max-width:150px"><span class="muted">${esc(e.unit)}</span></div></div>`).join('') : '<p class="muted">아래 종목 관리에서 종목을 추가하세요.</p>'}
    <details style="margin-top:10px"><summary><b>종목 관리</b></summary>
      <ul style="margin:8px 0">${ev.map(e => `<li class="li"><span class="tx"><span class="t">${esc(e.name)}</span><small>${esc(e.unit)} · ${e.hi ? '높을수록 좋음' : '낮을수록 좋음 (시간)'}</small></span><button class="x" data-act="wotlrm" data-k="${esc(e.id)}" aria-label="${esc(e.name)} 빼기">×</button></li>`).join('')}</ul>
      <div class="row2" style="flex-wrap:wrap"><input type="text" id="tlN" placeholder="종목 이름 (예: 사이드스텝)" aria-label="종목 이름"><input type="text" id="tlU" placeholder="단위 (cm, 회, 초…)" aria-label="단위" style="max-width:130px">
        <select id="tlH" aria-label="좋은 기록"><option value="1">높을수록 좋음</option><option value="0">낮을수록 좋음 (시간)</option></select><button class="btn sm pri" data-act="wotladd">추가</button></div>
      <p class="muted" style="margin-top:6px">종목을 빼도 이미 적은 기록은 지워지지 않습니다. 같은 이름으로 다시 추가하면 그대로 이어집니다.</p></details></section>`;
  const body = `<section class="card"><h2>몸 상태</h2>
    <h3>컨디션</h3><div class="pills">${TL_COND.map((c, i) => `<button data-act="wotlset" data-k="cond" data-v="${i + 1}" aria-pressed="${o.cond === i + 1}" aria-label="컨디션 ${i + 1}점" style="font-size:20px">${c}</button>`).join('')}</div>
    <h3>훈련 강도 <span class="muted" style="font-weight:400">(1 아주 쉬움 · 10 최대)</span></h3><div class="pills">${Array.from({ length: 10 }, (_, i) => `<button data-act="wotlset" data-k="rpe" data-v="${i + 1}" aria-pressed="${o.rpe === i + 1}">${i + 1}</button>`).join('')}</div>
    <div class="row2" style="margin-top:10px;flex-wrap:wrap"><label class="muted">잠 <input type="number" id="tl-sleep" min="0" max="24" step="0.5" value="${o.sleep ?? ''}" style="max-width:80px" aria-label="수면 시간"> 시간</label></div>
    <input type="text" id="tl-pain" value="${esc(o.pain || '')}" placeholder="아픈 곳 (예: 왼쪽 발목 약간 시큰)" aria-label="아픈 곳" style="margin-top:8px">
  </section>`;
  const train = `<section class="card"><div class="hd"><h2>훈련 내용</h2>${o.train ? '' : '<button class="btn sm" data-act="wotltpl">틀 넣기</button>'}</div>
    <textarea id="tl-train" rows="7" placeholder="오늘 한 훈련을 적어 보세요 (종목, 세트, 횟수, 무게, 시간)" aria-label="훈련 내용">${esc(o.train || '')}</textarea></section>`;
  const fb = `<section class="card"><h2>피드백 · 반성</h2>
    <h3>코치 선생님 피드백</h3><textarea id="tl-coach" rows="3" placeholder="선생님이 해 주신 말" aria-label="코치 피드백">${esc(o.coach || '')}</textarea>
    <h3>잘된 점</h3><textarea id="tl-good" rows="2" placeholder="오늘 잘된 것" aria-label="잘된 점">${esc(o.good || '')}</textarea>
    <h3>고칠 점 · 내일 목표</h3><textarea id="tl-fix" rows="2" placeholder="다음에 고칠 것, 내일 목표" aria-label="고칠 점">${esc(o.fix || '')}</textarea>
    <p class="muted" style="margin-top:6px">적는 대로 자동 저장 · 나만 볼 수 있습니다</p></section>`;
  const days = Object.keys(S.tlog).filter(x => x !== d).sort().reverse().slice(0, 10);
  const trend = `<section class="card"><h2>기록 변화</h2>
    ${ev.length ? `<select id="tlEv" aria-label="종목 고르기" style="margin-bottom:8px">${ev.map(e => `<option value="${esc(e.id)}"${e.id === tlEv ? ' selected' : ''}>${esc(e.name)}</option>`).join('')}</select>${cur ? tlChart(cur) : ''}` : ''}
    <h3>최고 기록</h3><ul>${ev.map(e => { const pb = tlPB(e); return pb == null ? '' : `<li class="li"><span class="tx">${esc(e.name)}</span><b>${tlFmt(pb)}${esc(e.unit)}</b></li>`; }).join('') || '<li class="empty">아직 기록이 없습니다</li>'}</ul>
    <h3>지난 일지</h3><ul>${days.map(x => { const y = S.tlog[x]; return `<li class="li"><span class="tm">${md(x).replace(/ .*/, '')}</span><span class="tx"><span class="t">${y.cond ? TL_COND[y.cond - 1] + ' ' : ''}${esc((y.train || y.fix || '').split('\n').find(l => l.trim() && !/^■/.test(l)) || (Object.keys(y.recs || {}).length ? '실기 기록' : '메모'))}</span>${y.pain ? `<small>아픈 곳: ${esc(y.pain)}</small>` : ''}</span><button class="btn sm" data-act="wotlgo" data-k="${x}">보기</button></li>`; }).join('') || '<li class="empty">아직 없습니다</li>'}</ul></section>`;
  return woPills() + `${nav}<div class="grid" style="margin-top:12px">${recs}<div style="display:grid;gap:20px;align-content:start">${body}${train}${fb}${trend}</div></div>`;
}
function tlChange(e) {
  const t = e.target, id = t.id || '';
  if (id.startsWith('tr-')) { const eid = id.slice(3), ev = tlEvents().find(x => x.id === eid); if (!ev) return true;
    const o = S.tlog[tlDate] || {}, recs = { ...(o.recs || {}) }, ns = tlNums(t.value); if (ns.length) recs[eid] = ns; else delete recs[eid];
    tlSave({ recs }, true); t.value = ns.join(', ');
    const bd = $('tlb-' + eid); if (bd) bd.innerHTML = tlBadge(ev, tlDate);
    if (ns.length && tlPB(ev, tlDate) != null && (ev.hi ? tlBest(ev, ns) > tlPB(ev, tlDate) : tlBest(ev, ns) < tlPB(ev, tlDate))) toast('🎉 ' + ev.name + ' 최고 기록 경신!');
    return true; }
  if (/^tl-(train|pain|coach|good|fix)$/.test(id)) { tlSave({ [id.slice(3)]: t.value }, true); return true; }
  if (id === 'tl-sleep') { tlSave({ sleep: t.value === '' ? null : +t.value }, true); return true; }
  if (id === 'tlD') { if (t.value) { tlDate = t.value > today() ? today() : t.value; render(); } return true; }
  if (id === 'tlEv') { tlEv = t.value; render(); return true; }
  return false;
}
async function woAction(a, k, b) {
  switch (a) {
    case 'woview': woView = k; render(); return true;
    case 'wotlday': tlDate = k === '0' ? today() : addDays(tlDate || today(), +k); if (tlDate > today()) tlDate = today(); render(); return true;
    case 'wotlgo': tlDate = k; render(); window.scrollTo(0, 0); return true;
    case 'wotlset': { const v = +b.dataset.v, o = S.tlog[tlDate] || {}; tlSave({ [k]: o[k] === v ? null : v }); return true; }
    case 'wotltpl': { const t = $('tl-train'); if (t && !t.value.trim()) { t.value = TL_TPL; t.focus(); } return true; }
    case 'wotladd': { const n = val('tlN'), u = val('tlU'); if (!n) { $('tlN').focus(); return true; }
      const ev = tlEvents(), same = ((S.settings.tlog || {}).gone || []).concat(TL_DEF).find(e => e.name === n);
      if (ev.find(e => e.name === n)) { toast('이미 있는 종목입니다'); return true; }
      put('settings', 'tlog', { ...(S.settings.tlog || {}), events: ev.concat({ id: same ? same.id : 'e' + Date.now().toString(36), name: n, unit: u || (same ? same.unit : ''), hi: val('tlH') !== '0' }) }); toast(n + ' 종목을 추가했습니다'); return true; }
    case 'wotlrm': { const ev = tlEvents(), e = ev.find(x => x.id === k); if (!e || !confirm(e.name + ' 종목을 목록에서 뺄까요? (적은 기록은 남아 있습니다)')) return true;
      const T = S.settings.tlog || {}; put('settings', 'tlog', { ...T, events: ev.filter(x => x.id !== k), gone: (T.gone || []).filter(x => x.name !== e.name).concat(e) }); return true; }
    case 'wost': { const on = !woDay(today())[k]; woSet({ [k]: on }); if (on) toast((k === 'stAm' ? '아침' : '자기 전') + ' 스트레칭 완료'); return true; }
    case 'wojump': { const n = Math.max(0, (woDay(today()).jump || 0) + +b.dataset.v); woSet({ jump: n }); if (+b.dataset.v > 0) toast(`제자리 뛰기 오늘 ${n}회 · ${n * woPlan().jump}번`); return true; }
    case 'wosq': { const P = woPlan(), v = b.dataset.v, cur = woDay(today()).squat || 0, n = v === 'all' ? P.squat : v === '0' ? 0 : Math.min(cur + +v, P.squat); woSet({ squat: n }); if (n >= P.squat && cur < P.squat) toast('스쿼트 ' + P.squat + '개 완료!'); return true; }
    case 'woset': { const v = +b.dataset.v, cur = woDay(today())[k] || 0; woSet({ [k]: cur >= v ? v - 1 : v }); return true; }
    case 'woplank': woStartPlank(); return true;
    case 'woswim': { const min = +val('swMin') || 0, dist = +val('swDist') || 0; woSet({ swim: { min, dist, note: val('swNote') } }); toast('이번 주 수영 완료!'); return true; }
    case 'woswimdel': { const o = { ...woDay(today()) }; delete o.swim; put('workout', today(), o); return true; }
    case 'woplan': { const n = (id, d) => Math.max(1, +val(id) || d); put('settings', 'workout', { squat: n('woSq', 100), jump: n('woJp', 100), jumpSets: n('woJs', 3), plankSec: n('woPs', 60), plankSets: n('woPn', 3), swimDay: val('woSd'), stAm: val('woSa') || '06:30', stPm: val('woSp') || '22:30' }); toast('목표를 저장했습니다'); return true; }
  }
  return false;
}

/* 설정 */
function vSettings() {
  const plan = id => planFor(id);
  return `<h1>설정</h1>
  <div class="grid"><section class="card"><h2>저장</h2>
    <p>${Store.mode === 'cloud' ? '클라우드 저장 중: ' + esc(Store.email) + '<br><span class="muted">PC·폰 어디서든 같은 내용이 보입니다.</span>' : '체험 모드: 이 브라우저에만 저장됩니다.<br><span class="muted">설치 안내서대로 Firebase를 연결하면 PC·폰에서 이어서 씁니다.</span>'}</p>
    <div class="row2">${Store.mode === 'cloud' ? '<button class="btn" data-act="logout">로그아웃</button>' : ''}<button class="btn" data-act="export">백업 파일 받기</button></div>
    <h3>백업 가져오기</h3><textarea id="imp" rows="3" placeholder="백업 파일 내용을 붙여 넣으세요"></textarea><button class="btn" data-act="import" style="margin-top:6px">가져오기</button>
  </section><section class="card"><h2>일기 잠금</h2>
    <p class="muted">${S.settings.crypto ? (Crypt.key ? '지금 열려 있습니다.' : '잠겨 있습니다.') : '아직 비밀문구가 없습니다. 일기 메뉴에서 만드세요.'}</p>
    ${Crypt.key ? '<button class="btn" data-act="lock">이 기기에서 잠그기</button>' : ''}
    <h3>첫 화면 인사 호칭</h3><div class="row2"><input type="text" id="pName" value="${esc((S.settings.profile || {}).name || '')}" placeholder="비워 두면 호칭 없이 인사" aria-label="호칭"><button class="btn sm" data-act="pname">저장</button></div>
    <h3>화면 디자인</h3><div class="pals">${PALS.map(([k, n, bg, ac]) => `<button class="pal" data-act="pal" data-k="${k}" aria-pressed="${((S.settings.ui || {}).pal || '') === k}" aria-label="${n} 디자인"><i style="background:${bg}"><b style="background:${ac}"></b></i>${n}</button>`).join('')}</div>
    <h3>밝기</h3><div class="pills">${[['','자동'],['dark','어둡게'],['light','밝게']].map(([k, n]) => `<button data-act="theme" data-k="${k}" aria-pressed="${(S.settings.ui || {}).theme === k || (!(S.settings.ui || {}).theme && !k)}">${n}</button>`).join('')}</div>
    <h3>글씨 크기</h3><div class="pills">${[['','보통'],['lg','크게'],['xl','아주 크게']].map(([k, n]) => `<button data-act="fs" data-k="${k}" aria-pressed="${((S.settings.ui || {}).fs || '') === k}">${n}</button>`).join('')}</div>
  </section>${Store.mode === 'local' ? `<section class="card"><h2>Firebase 연결 도우미</h2><p class="muted">본인 구글 메일을 넣으면 <b>확인 코드</b>를 만들어 줍니다. firebase-config.js의 ownerHash 칸에 이 코드를 넣으면, 공개 저장소에 메일 주소를 적지 않아도 됩니다. 메일은 이 기기 밖으로 나가지 않습니다.</p>
    <div class="row2"><input type="email" id="ohMail" placeholder="내구글메일@gmail.com" aria-label="구글 메일"><button class="btn sm" data-act="ohmake">코드 만들기</button></div><p id="ohOut" class="muted" style="word-break:break-all"></p></section>` : ''}${isMem() ? '' : `<section class="card"><h2>Claude 연결 (선택)</h2>
    <p class="muted">주보를 올리면 숙제 답을 Claude가 바로 정리해 줍니다. Anthropic Console에서 만든 API 키가 필요하고, 쓴 만큼 요금이 나옵니다(한 주 숙제 기준 수백 원 정도). 키는 <b>이 기기에만</b> 저장되고 다른 곳으로 보내지지 않습니다.</p>
    <div class="row2"><input type="password" id="akIn" placeholder="${localStorage.getItem('myportal-ak') ? '저장됨 (바꾸려면 새 키 입력)' : 'sk-ant-…'}" aria-label="Claude API 키"><button class="btn sm" data-act="aksave">저장</button>${localStorage.getItem('myportal-ak') ? '<button class="btn sm" data-act="akdel">지우기</button>' : ''}</div>
  </section><section class="card"><h2>요일별 수업 계획</h2>
    ${SUBJECTS.map(s => `<div style="margin:8px 0"><b>${esc(s.name)}</b><div class="pills">${[1,2,3,4,5,6,0].map(i => `<button data-act="plan" data-sub="${s.id}" data-k="${i}" aria-pressed="${plan(s.id).includes(i)}">${WD[i]}</button>`).join('')}</div></div>`).join('')}
  </section><section class="card"><h2>과외 선생님 지침</h2><p class="muted">claude.ai에서 과목별 프로젝트를 만들고, 지침 칸에 붙여 넣으세요.</p>
    ${SUBJECTS.map(s => `<button class="btn" style="margin:4px 6px 4px 0" data-act="tutorset" data-sub="${s.id}">${esc(s.name)} 지침 복사</button>`).join('')}
  </section>`}</div>`;
}
function applyTheme() { const u = S.settings.ui || {}, r = document.documentElement;
  if (u.theme) r.dataset.theme = u.theme; else delete r.dataset.theme;
  if (u.pal) r.dataset.pal = u.pal; else delete r.dataset.pal;
  if (u.fs) r.dataset.fs = u.fs; else delete r.dataset.fs; }
const PALS = [['', '종이', '#F6F3EE', '#3346D3'], ['blossom', '벚꽃', '#FBF0F3', '#D94F7A'], ['mint', '민트', '#EDF6F1', '#1F9A74'], ['sky', '하늘', '#EDF3FA', '#2F6FD6'], ['lavender', '라벤더', '#F3F0FA', '#7B5BD6'], ['sunny', '햇살', '#FBF5E4', '#B87400']];

/* ───────── 한나회: 점심식사 봉사 당번 ───────── */
let hView = 'duty', hMon = null, hEd = null, hTxt = 'band', hSel = null, hPv = 'q', hPq = null;
const HK = { ramen: ['간단식', '🍜', '#F29F2E', '#FFF4E2'], meal: ['식사', '🍚', '#5DAE3C', '#EEF8E8'], youth: ['청년회', '🙌', '#3F7FD6', '#E8F0FC'], barnabas: ['바나바회', '🎁', '#D9587F', '#FCE9EF'] };
const HROLE = { ramen: '간단식', ban: '식사조', dish: '설거지', tidy: '뒷정리' };
const hu = a => a || [];
const hP = () => S.hanna.plan || null, hPE = () => S.hanna.people || {};
const hSlots = () => (hP() && hP().slots) || [];
const hMD = s => { const d = parse(s); return (d.getMonth() + 1) + '/' + d.getDate(); };
const hWk = s => { const d = parse(s.date); return d.getDay() === 0 ? Math.floor((d.getDate() - 1) / 7) + 1 + '주' : WD[d.getDay()] + '요일'; };
const hVacR = () => hu(hPE().vac).map(x => String(x).split('~').map(y => y.trim()));
const hVac = d => hVacR().some(([a, b]) => d >= a && d <= b);
const hPpl = s => [s.ramen, ...hu(s.ban), ...hu(s.dish), s.tidy].filter(Boolean);
const hYear = () => (hP() && hP().year) || (hSlots()[0] ? +hSlots()[0].date.slice(0, 4) : new Date().getFullYear());
const hGrp = s => s.kind === 'barnabas' || s.kind === 'youth';
const hNext = () => hSlots().find(s => s.date >= today() && !hGrp(s)) || null;
const hMe = () => hPE().me || ((S.settings.profile || {}).name || '');
function hPool(s, role) {
  const P = hPE(), teach = hu(P.teach), ex = new Set(hu(P.excl));
  let L;
  if (role === 'ramen') L = hu(P.ramen);
  else if (role === 'ban') L = s.kind === 'youth' ? hu(P.youth) : [...hu(P.hanna), ...hu(P.bebe)];
  else L = (s.kind === 'youth' ? hu(P.youth) : [...hu(P.hanna), ...hu(P.bebe), ...hu(P.youth), ...hu(P.other)]).filter(p => !teach.includes(p) && !hu(P.nodish).includes(p));
  return [...new Set(L)].filter(p => !ex.has(p));
}
/* 원칙 점검: 어긋나는 자리를 모두 찾는다 (soft = 참고만) */
function hCheck(sl) {
  const P = hPE(), iss = [], mR = {}, mB = {}, mD = {};
  sl.forEach((s, i) => {
    if (hGrp(s)) return;
    const seen = {};
    hPpl(s).forEach(p => {
      if (seen[p]) iss.push({ i, p, msg: '같은 날 두 가지를 맡음' }); seen[p] = 1;
      if (hu(P.excl).includes(p)) iss.push({ i, p, msg: '빼기로 한 분' });
      const st = (P.start || {})[p]; if (st && s.date < st) iss.push({ i, p, msg: hMD(st) + '부터 들어오기로 함' });
      if (hVac(s.date) && hu(P.novac).includes(p) && [...hu(s.dish), s.tidy].includes(p)) iss.push({ i, p, msg: '방학 중 설거지·뒷정리는 쉬기로 함' });
    });
    [['ramen', [s.ramen]], ['ban', s.ban], ['dish', s.dish], ['tidy', [s.tidy]]].forEach(([r, a]) => hu(a).filter(Boolean).forEach(p => {
      if (!hu(P.excl).includes(p) && !hPool(s, r).includes(p)) iss.push({ i, p, msg: HROLE[r] + ' 명단에 없는 분', soft: true });
    }));
    const yn = [...hu(s.dish), s.tidy].filter(p => hu(P.youth).includes(p)); if (yn.length > (hVac(s.date) ? 2 : 1)) iss.push({ i, p: yn[yn.length - 1], msg: '청년이 같은 날 ' + yn.length + '명 (떨어뜨려 넣기)', soft: true });
    const m = s.date.slice(0, 7);
    if (s.ramen) (mR[m] = mR[m] || {})[s.ramen] = i;
    if (s.kind === 'meal') hu(s.ban).forEach(p => { (mB[m] = mB[m] || {})[p] = i; });
    [...hu(s.dish), s.tidy].filter(Boolean).forEach(p => { mD[m] = mD[m] || {}; (mD[m][p] = mD[m][p] || []).push(i); });
  });
  Object.keys(mR).forEach(m => Object.keys(mR[m]).forEach(p => { if (mB[m] && mB[m][p] != null) iss.push({ i: mB[m][p], p, msg: '같은 달에 간단식과 식사조를 모두 맡음' }); }));
  Object.keys(mD).forEach(m => Object.keys(mD[m]).forEach(p => { const n = mD[m][p].length, y = hu(P.youth).includes(p);
    if (n > (y ? 2 : 1)) iss.push({ i: mD[m][p][n - 1], p, msg: `이번 달 설거지·뒷정리 ${n}번`, soft: true }); }));
  return iss;
}
function hCount(sl) {
  const c = {}; const add = (p, r) => { if (!p) return; c[p] = c[p] || { ramen: 0, ban: 0, dish: 0, tidy: 0, all: 0, vac: 0 }; c[p][r]++; c[p].all++; };
  sl.forEach(s => { add(s.ramen, 'ramen'); hu(s.ban).forEach(p => add(p, 'ban')); hu(s.dish).forEach(p => add(p, 'dish')); add(s.tidy, 'tidy'); if (hVac(s.date)) hPpl(s).forEach(p => c[p] && c[p].vac++); });
  return c;
}
function hSetRole(s, role, ix, who) {
  const n = JSON.parse(JSON.stringify(s));
  if (role === 'ramen' || role === 'tidy') n[role] = who; else { n[role] = [...hu(n[role])]; n[role][+ix] = who; }
  return n;
}
function hGetRole(s, role, ix) { return role === 'ramen' || role === 'tidy' ? s[role] : hu(s[role])[+ix]; }
function hSave(slots, log) {
  const old = hP(); put('hanna', 'plan', { ...old, slots, updated: Date.now() });
  if (log) put('hanna', 'chg_' + uid(), { ...log, at: Date.now() });
  return old;
}

/* 글: 밴드(분기, 전 성도) / 카톡(월, 한나회) / 이번 주 알림 */
function hLine(s) {
  const d = parse(s.date), h = `▪ ${hMD(s.date)}` + (d.getDay() === 0 ? ` (${hWk(s)})` : ` (${WD[d.getDay()]})`), J = a => hu(a).join(', ');
  if (s.kind === 'youth') return `${h} 🙌 청년회 (식사·설거지·뒷정리)`;
  if (s.kind === 'barnabas') return `${h} 🎁 바나바회 (${s.note || ''})`;
  if (s.kind === 'ramen') return `${h} 🍜 간단식(라면): ${s.ramen || ''} / 설거지: ${J(s.dish)} / 뒷정리: ${s.tidy || ''}`;
  return `${h} 🍚 식사조: ${J(s.ban)} / 설거지: ${J(s.dish)} / 뒷정리: ${s.tidy || ''}`;
}
const hInM = m => hSlots().filter(s => +s.date.slice(5, 7) === m);
function hBandText(q) {
  const L = [`📢 ${hYear()}년 ${q}분기 점심식사 봉사 편성표`, '', '사랑하는 동래언약교회 성도 여러분,', `${q}분기(${3 * q - 2}~${3 * q}월) 주일 점심식사 봉사 순서를 안내드립니다.`, '', '🍜 1·3주 간단식(라면 포함)  🍚 2·4주 식사  🙌 5주 청년회', ''];
  for (let m = 3 * q - 2; m <= 3 * q; m++) { L.push(`【${m}월】`); hInM(m).forEach(s => L.push(hLine(s))); L.push(''); }
  return L.concat(['※ 사정이 생기시면 다른 분과 바꾸신 뒤 한나회에 알려 주세요.', '교회 일정상 변경 가능성 있습니다. 양해 바랍니다^^', '섬겨 주시는 모든 분께 감사드립니다 🙏']).join('\n');
}
function hKakaoText(m) {
  const ss = hInM(m), L = [`📌 [한나회] ${hYear()}년 ${m}월 점심식사 당번 안내`, '', `${m}월 당번입니다. 각자 순서 확인해 주세요 😊`, '', ...ss.map(hLine), '', '👭 이번 달 한나회 담당'];
  hu(hPE().hanna).forEach(p => {
    const st = (hPE().start || {})[p]; if (st && st > `${hYear()}-${pad(m)}-31`) return;
    const mine = []; ss.forEach(s => { const t = hMD(s.date); if (s.ramen === p) mine.push(t + ' 간단식'); if (hu(s.ban).includes(p)) mine.push(t + ' 식사조'); if (hu(s.dish).includes(p)) mine.push(t + ' 설거지'); if (s.tidy === p) mine.push(t + ' 뒷정리'); });
    L.push(`· ${p}: ${mine.length ? mine.join(', ') : '이번 달 쉼'}`);
  });
  return L.concat(['', '※ 못 하시게 되면 미리 바꿔 주시고 단톡방에 꼭 남겨 주세요.', '※ 간단식·식사조는 장보기와 준비를 미리 챙겨 주세요 🙏']).join('\n');
}
function hWeekText(s) {
  if (!s) return '';
  const d = parse(s.date), J = a => hu(a).join(', ');
  const L = [`🔔 이번 주일(${hMD(s.date)}) 점심식사 봉사 안내`, ''];
  if (s.kind === 'ramen') L.push(`🍜 간단식(라면): ${s.ramen}`); else L.push(`${s.kind === 'youth' ? '🙌 청년회 식사조' : '🍚 식사조'}: ${J(s.ban)}`);
  L.push(`🧽 설거지: ${J(s.dish)}`, `🧹 뒷정리: ${s.tidy || ''}`, '', '수고해 주셔서 감사합니다 🙏 혹시 못 하시게 되면 오늘 중으로 알려 주세요.');
  return L.join('\n');
}

/* 포스터 (A4 분기 / 월) */
function hRow(s) {
  const [n, ic, c, bg] = HK[s.kind], d = parse(s.date), J = a => hu(a).map(esc).join(' · ');
  const r = (lb, v, m) => `<div class="r${m ? ' main' : ''}"><span class="lb">${lb}</span><span class="nm">${v}</span></div>`;
  const body = hGrp(s) ? `<div class="spec">${s.kind === 'youth' ? '청년회가 섬깁니다<small>식사 · 설거지 · 뒷정리</small>' : '바나바회가 섬깁니다<small>' + esc(s.note || '') + '</small>'}</div>`
    : (s.kind === 'ramen' ? r('간단식', esc(s.ramen), 1) : r(s.kind === 'youth' ? '청년 식사조' : '식사조', J(s.ban), 1)) + r('설거지', J(s.dish)) + r('뒷정리', esc(s.tidy));
  return `<div class="hrow" style="--c:${c};--bg:${bg}"><div class="dt"><b>${hMD(s.date)}</b><span>${d.getDay() === 0 ? hWk(s) : WD[d.getDay()] + '요일'}</span><i>${ic} ${n}</i></div><div class="rs">${body}</div></div>`;
}
const hLegend = sm => [['ramen', '1·3주 간단식' + (sm ? '' : '(라면 포함)')], ['meal', '2·4주 식사'], ['youth', '5주 청년회']].concat(sm ? [] : [['barnabas', '바나바회']]).map(([k, t]) => `<span><i style="background:${HK[k][2]}"></i>${t}</span>`).join('');
const hMon1 = (m, ttl) => { const ss = hInM(m); return `<div class="mon"><div class="mh">${ttl || m + '월'}<small>${ss.length}번 섬김</small></div>${ss.map(hRow).join('')}</div>`; };
function hPosterQ(q) {
  return `<div class="hpo hq"><div class="phd"><i class="cl" style="left:-10mm;top:-8mm;width:46mm;height:24mm"></i><i class="cl" style="left:30mm;top:16mm;width:22mm;height:11mm"></i><i class="cl" style="left:250mm;top:-10mm;width:58mm;height:28mm"></i>
  <div class="ch">동래언약교회 · 한나회</div><h1>${hYear()}년 ${q}분기 점심식사 <em>봉사</em> 편성표</h1><div class="lg">${hLegend()}</div></div>
  <div class="cols">${[3 * q - 2, 3 * q - 1, 3 * q].map(m => hMon1(m)).join('')}</div>
  <div class="ft">섬겨 주시는 모든 손길에 감사드립니다 🙏 · 사정이 생기면 <b>미리 바꾸고 한나회에 알려 주세요</b> · 교회 일정상 변경될 수 있습니다</div></div>`;
}
function hPosterM(m) {
  return `<div class="hpo hm"><div class="phd"><i class="cl" style="left:-10mm;top:-8mm;width:40mm;height:22mm"></i><i class="cl" style="left:110mm;top:-6mm;width:50mm;height:24mm"></i>
  <div class="ch">동래언약교회 · 한나회</div><h1>${hYear()}년 ${m}월 점심식사 <em>봉사</em></h1><div class="lg">${hLegend(1)}</div></div>
  ${hMon1(m, m + '월 당번')}<div class="ft">섬겨 주시는 손길에 감사드립니다 🙏 사정이 생기면 미리 바꾸고 한나회에 알려 주세요</div></div>`;
}

/* 화면 */
function vHanna() {
  const tabs = [['duty', '📅 당번'], ['text', '📢 공지글'], ['print', '🖨 인쇄'], ['rule', '👥 명단·원칙'], ['note', '📝 회의록'], ['acct', '💰 회계'], ['room', '👭 회원방']];
  if (hView === 'room') return `<h1>한나회</h1><div class="pills hpills">${tabs.map(([k, n]) => `<button data-act="h_view" data-k="${k}" aria-pressed="${hView === k}">${n}</button>`).join('')}</div>` + vHRoom();
  const head = `<h1>한나회</h1><div class="pills hpills">${tabs.map(([k, n]) => `<button data-act="h_view" data-k="${k}" aria-pressed="${hView === k}">${n}</button>`).join('')}</div>`;
  if (!hP() && hView !== 'note' && hView !== 'acct') return head + hImportCard(true);
  return head + ({ duty: vHDuty, text: vHText, print: vHPrint, rule: vHRule, note: vHNote, acct: vHAcct }[hView] || vHDuty)();
}
function hImportCard(first) {
  return `<section class="card"><h2>${first ? '편성표 불러오기' : '편성표 바꾸기 · 백업'}</h2>
  <p class="muted">${first ? '받은 <b>한나회 편성표 파일(.json)</b>을 고르면 1년치 당번과 명단이 들어옵니다. 성도님 이름은 내 계정에만 저장되고 공개 저장소에는 올라가지 않습니다.' : '새 파일을 불러오면 지금 편성표와 명단이 바뀝니다. 바꾸기 전에 내보내기로 백업해 두세요.'}</p>
  <div class="row2"><label class="btn pri">파일 고르기<input type="file" id="hFile" accept=".json,application/json" hidden></label>${first ? '' : '<button class="btn" data-act="h_export">파일로 내보내기</button>'}</div></section>`;
}
function vHDuty() {
  const RO = Store.mode === 'member', sl = hSlots(), iss = RO ? [] : hCheck(sl), nx = hNext(), me = hMe();
  if (!sl.length) return '<section class="card"><p class="muted">아직 봉사 당번표가 올라오지 않았습니다.</p></section>';
  if (hMon == null) hMon = nx ? +nx.date.slice(5, 7) : 1;
  const myNext = sl.filter(s => s.date >= today() && hPpl(s).includes(me)).slice(0, 3);
  const roleTx = (s, p) => [s.ramen === p && '간단식', hu(s.ban).includes(p) && '식사조', hu(s.dish).includes(p) && '설거지', s.tidy === p && '뒷정리'].filter(Boolean).join('·');
  const chip = (s, role, ix, p) => {
    const bad = iss.filter(x => x.i === sl.indexOf(s) && x.p === p && !x.soft).length, on = hEd === `${s.date}|${role}|${ix}`;
    if (RO) return `<span class="hchip${p === me ? ' me' : ''}">${esc(p || '빈자리')}</span>`;
    return `<button class="hchip${p === me ? ' me' : ''}${bad ? ' bad' : ''}${on ? ' on' : ''}" data-act="h_ed" data-id="${s.date}|${role}|${ix}" title="눌러서 바꾸기">${esc(p || '빈자리')}</button>`;
  };
  const row = s => {
    const [n, ic, c, bg] = HK[s.kind], i = sl.indexOf(s), my = iss.filter(x => x.i === i);
    let body;
    if (hGrp(s)) body = `<div class="hr"><b class="hgl">${s.kind === 'youth' ? '청년회가 섬깁니다' : '바나바회가 섬깁니다'}</b> <span class="muted">${s.kind === 'youth' ? '식사 · 설거지 · 뒷정리' : esc(s.note || '')}</span></div>`;
    else body = (s.kind === 'ramen' ? `<div class="hr"><span class="hl">간단식</span>${chip(s, 'ramen', 0, s.ramen)}</div>` : `<div class="hr"><span class="hl">${s.kind === 'youth' ? '청년 식사조' : '식사조'}</span>${hu(s.ban).map((p, j) => chip(s, 'ban', j, p)).join('')}</div>`)
      + `<div class="hr"><span class="hl">설거지</span>${hu(s.dish).map((p, j) => chip(s, 'dish', j, p)).join('')}</div><div class="hr"><span class="hl">뒷정리</span>${chip(s, 'tidy', 0, s.tidy)}</div>`;
    const ed = hEd && hEd.startsWith(s.date + '|') ? hEditor(s, i) : '';
    return `<div class="hday${s.date < today() ? ' past' : ''}${nx && s.date === nx.date ? ' next' : ''}" style="--c:${c}"><div class="hdt"><b>${hMD(s.date)}</b><span>${hWk(s)}</span><i>${ic} ${n}</i></div><div class="hbody">${body}${my.length ? `<div class="hiss">${my.map(x => `<span class="${x.soft ? 'soft' : ''}">⚠ ${esc(x.p)}: ${esc(x.msg)}</span>`).join('')}</div>` : ''}${ed}</div></div>`;
  };
  const hard = iss.filter(x => !x.soft).length;
  const ms = sl.filter(s => +s.date.slice(5, 7) === hMon);
  const chg = Object.entries(S.hanna).filter(([k]) => k.startsWith('chg_')).map(([k, v]) => ({ k, ...v })).sort((a, b) => b.at - a.at).slice(0, 8);
  return `<div class="grid"><section class="card hnext">
    <div class="hd"><h2>${nx ? (nx.date === today() ? '오늘' : '다음') + ' 당번 · ' + hMD(nx.date) + ' ' + hWk(nx) : '남은 당번 없음'}</h2>${nx ? `<button class="btn sm" data-act="h_copyw">알림 글 복사</button>` : ''}</div>
    ${nx ? `<div class="hbig">${nx.kind === 'ramen' ? `<div><small>🍜 간단식</small><b>${esc(nx.ramen)}</b></div>` : `<div><small>${nx.kind === 'youth' ? '🙌 청년 식사조' : '🍚 식사조'}</small><b>${hu(nx.ban).map(esc).join(' · ')}</b></div>`}<div><small>🧽 설거지</small><b>${hu(nx.dish).map(esc).join(' · ')}</b></div><div><small>🧹 뒷정리</small><b>${esc(nx.tidy || '')}</b></div></div>` : ''}
    ${me ? `<p class="muted" style="margin:10px 0 0">내 다음 당번(${esc(me)}): ${myNext.length ? myNext.map(s => `<b>${hMD(s.date)} ${roleTx(s, me)}</b>`).join(' · ') : '없음'}</p>` : ''}
    ${RO ? '' : `<p class="${hard ? 'hwarn' : 'hok'}">${hard ? `⚠ 원칙에 어긋난 자리가 ${hard}곳 있습니다. 빨간 이름을 눌러 바꿔 주세요.` : '✅ 1년치 모두 원칙대로 되어 있습니다.'}</p>`}
  </section>${RO ? hReqCard(sl, me, roleTx) : ''}
  <section class="card"><div class="hmon"><button class="btn sm" data-act="h_mon" data-k="-1" ${hMon <= 1 ? 'disabled' : ''}>‹</button><h2>${hYear()}년 ${hMon}월</h2><button class="btn sm" data-act="h_mon" data-k="1" ${hMon >= 12 ? 'disabled' : ''}>›</button></div>
    <p class="muted hsmall">${RO ? '내 이름은 진하게 표시됩니다. 당번표는 회장님이 고치면 바로 바뀝니다.' : '이름을 누르면 다른 분으로 바꿀 수 있습니다. 원칙에 맞는 분이 위에 나옵니다.'}</p>
    ${ms.map(row).join('')}</section>
  ${chg.length ? `<section class="card"><h2>바꾼 기록</h2><ul class="hlog">${chg.map(c => `<li><span>${hMD(c.date)} ${HROLE[c.role] || ''}</span> <b>${esc(c.from || '빈자리')} → ${esc(c.to)}</b> <small class="muted">${new Date(c.at).toLocaleDateString('ko-KR')}</small>${RO ? '' : `<button class="btn sm" data-act="h_logdel" data-k="${c.k}" aria-label="기록 지우기">×</button>`}</li>`).join('')}</ul></section>` : ''}</div>`;
}
function hEditor(s, i) {
  const [, role, ix] = hEd.split('|'), cur = hGetRole(s, role, ix), sl = hSlots(), cnt = hCount(sl);
  const cands = hPool(s, role).filter(p => p !== cur).map(p => {
    const t = sl.slice(); t[i] = hSetRole(s, role, ix, p);
    const pb = hCheck(t).filter(x => x.p === p && (x.i === i || t[x.i].date.slice(0, 7) === s.date.slice(0, 7)));
    return { p, bad: pb.filter(x => !x.soft), soft: pb.filter(x => x.soft), n: (cnt[p] || {})[role] || 0, all: (cnt[p] || {}).all || 0 };
  }).sort((a, b) => a.bad.length - b.bad.length || a.soft.length - b.soft.length || a.n - b.n || a.all - b.all);
  return `<div class="hed"><div class="hd"><b>${hMD(s.date)} ${HROLE[role]} · ${esc(cur || '빈자리')} 대신</b><button class="btn sm" data-act="h_ed" data-id="">닫기</button></div>
  <div class="hcands">${cands.map(c => `<button class="hcand${c.bad.length ? ' bad' : c.soft.length ? ' soft' : ''}" data-act="h_rep" data-id="${s.date}|${role}|${ix}" data-k="${esc(c.p)}"><b>${esc(c.p)}</b><small>${HROLE[role]} ${c.n}번 · 전체 ${c.all}번${c.bad.length ? ' · ⚠ ' + esc(c.bad[0].msg) : c.soft.length ? ' · ' + esc(c.soft[0].msg) : ''}</small></button>`).join('')}</div>
  <div class="row2" style="margin-top:8px"><input type="text" id="hOther" placeholder="명단에 없는 분 이름" aria-label="다른 분 이름"><button class="btn sm" data-act="h_rep" data-id="${s.date}|${role}|${ix}" data-k="">넣기</button></div></div>`;
}
function vHText() {
  const nx = hNext(), q0 = nx ? Math.ceil(+nx.date.slice(5, 7) / 3) : 1, m0 = nx ? +nx.date.slice(5, 7) : 1;
  if (hSel == null || (hTxt === 'band' && hSel > 4)) hSel = hTxt === 'band' ? q0 : m0;
  const opts = hTxt === 'band' ? [1, 2, 3, 4].map(q => [q, q + '분기']) : hTxt === 'kakao' ? Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + '월']) : [];
  const txt = hTxt === 'band' ? hBandText(hSel) : hTxt === 'kakao' ? hKakaoText(hSel) : hWeekText(nx);
  const who = { band: '밴드 · 분기마다 · 전 성도', kakao: '카톡 · 매달 · 한나회 단톡방', week: '카톡 · 주일 전 · 당번에게' }[hTxt];
  return `<section class="card"><div class="pills">${[['band', '밴드 (분기)'], ['kakao', '카톡 (월)'], ['week', '이번 주 알림']].map(([k, n]) => `<button data-act="h_txt" data-k="${k}" aria-pressed="${hTxt === k}">${n}</button>`).join('')}</div>
  ${opts.length ? `<div class="pills">${opts.map(([v, n]) => `<button data-act="h_sel" data-k="${v}" aria-pressed="${hSel === v}">${n}</button>`).join('')}</div>` : ''}
  <p class="muted hsmall">${who}${hTxt === 'band' ? ' — 인쇄 메뉴의 분기 그림과 같이 올리세요.' : hTxt === 'kakao' ? ' — 인쇄 메뉴의 월 그림을 화면 캡처해 같이 보내면 좋습니다.' : ''} 당번을 바꾸면 이 글도 저절로 바뀝니다.</p>
  <textarea class="htxt" rows="14" readonly>${esc(txt)}</textarea>
  <div class="row2"><button class="btn pri" data-act="h_copy">복사하기</button>${navigator.share ? '<button class="btn" data-act="h_share">공유하기</button>' : ''}</div></section>`;
}
function vHPrint() {
  const nx = hNext(); if (hPq == null) hPq = nx ? (hPv === 'q' ? Math.ceil(+nx.date.slice(5, 7) / 3) : +nx.date.slice(5, 7)) : 1;
  const opts = hPv === 'q' ? [1, 2, 3, 4].map(q => [q, q + '분기']) : Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + '월']);
  return `<section class="card noprint"><div class="pills">${[['q', 'A4 분기 (게시판·밴드)'], ['m', '월 그림 (카톡)']].map(([k, n]) => `<button data-act="h_pv" data-k="${k}" aria-pressed="${hPv === k}">${n}</button>`).join('')}</div>
    <div class="pills">${opts.map(([v, n]) => `<button data-act="h_pq" data-k="${v}" aria-pressed="${hPq === v}">${n}</button>`).join('')}</div>
    <p class="muted hsmall">${hPv === 'q' ? '<b>인쇄</b>를 누르고 용지 <b>A4 · 가로</b>, <b>배경 그래픽 켜기</b>로 인쇄하세요. PDF로 저장해 밴드에 올려도 됩니다.' : '휴대폰에서 이 그림을 <b>화면 캡처</b>해 카톡에 보내거나, 인쇄를 눌러 PDF로 저장하세요.'} 당번을 바꾸면 그림도 바로 바뀝니다.</p>
    <button class="btn pri" data-act="h_print">인쇄 · PDF 저장</button></section>
  <div class="hpwrap" id="hpwrap">${hPv === 'q' ? hPosterQ(hPq) : hPosterM(hPq)}</div>`;
}
function hFit() { const w = $('hpwrap'); if (!w) return; const p = w.firstElementChild; if (!p) return; p.style.zoom = ''; const z = Math.min(1, (w.clientWidth - 2) / p.offsetWidth); p.style.zoom = z; }
window.addEventListener('resize', () => { if ($('hpwrap')) hFit(); });
function vHRule() {
  const P = hPE(), sl = hSlots(), cnt = hCount(sl), iss = hCheck(sl), L = a => esc(hu(a).join(', '));
  const people = [...new Set([...hu(P.ramen), ...hu(P.hanna), ...hu(P.bebe), ...hu(P.youth), ...hu(P.other)])].filter(p => cnt[p]);
  const vac = hVacR().map(([a, b]) => a + '~' + b).join('\n'), st = Object.entries(P.start || {}).map(([p, d]) => p + ' ' + d).join('\n');
  const fld = (id, lb, v, help) => `<label class="hfl"><span>${lb}</span><textarea id="${id}" rows="2">${v}</textarea>${help ? `<small class="muted">${help}</small>` : ''}</label>`;
  return `<div class="grid"><section class="card"><h2>편성 원칙</h2><ul class="hrules">
    <li>🍜 <b>1·3주 간단식(라면 포함)</b>: 간단식 순서대로 한 분씩 돌아갑니다.</li>
    <li>🍚 <b>2·4주 식사조</b>: 한나회·뵈뵈회 자매님 두 분이 짝을 이룹니다. 같은 짝이 겹치지 않게 했습니다.</li>
    <li>🙌 <b>5주</b>: 청년회가 식사·설거지·뒷정리를 모두 섬깁니다.</li>
    <li>🎁 <b>어린이주일·성탄절</b>: 바나바회가 섬깁니다.</li>
    <li>🧽 <b>설거지 2명 · 🧹 뒷정리 1명은 매주</b> 있습니다. 목사님·장로님·제직회·교사는 빼고, ${L(P.nodish)} 님도 설거지·뒷정리에서 뺍니다.</li>
    <li>🙋 청년은 설거지·뒷정리에 <b>한 주일에 한 명</b>(방학 때는 두 명까지), 몇 주씩 떨어뜨려 넣습니다.</li>
    <li>📅 같은 달에 <b>간단식과 식사조를 모두 맡지 않게</b>, 같은 날 두 가지를 맡지 않게 합니다.</li>
    <li>🏫 방학(${esc(hVacR().map(([a, b]) => hMD(a) + '~' + hMD(b)).join(', '))}): ${L(P.novac)} 님은 설거지·뒷정리를 쉬고 식사조를 방학 위주로 맡고, ${L(P.vacpref)} 님은 방학 위주로 섬깁니다.</li>
    <li>⚖️ 1년 맡는 횟수를 고르게 나눴습니다. 바꿀 때도 아래 횟수를 보고 적게 맡은 분께 부탁하세요.</li></ul>
    <p class="${iss.filter(x => !x.soft).length ? 'hwarn' : 'hok'}">${iss.filter(x => !x.soft).length ? '⚠ 어긋난 자리 ' + iss.filter(x => !x.soft).length + '곳 — 당번 화면에서 빨간 이름을 확인하세요.' : '✅ 지금 편성표는 원칙에 모두 맞습니다.'}</p></section>
  <section class="card"><h2>사람별 횟수 (${hYear()}년)</h2><div class="htbl"><table><thead><tr><th>이름</th><th>간단식</th><th>식사조</th><th>설거지</th><th>뒷정리</th><th>합계</th><th>방학</th></tr></thead><tbody>
    ${people.sort((a, b) => cnt[b].all - cnt[a].all).map(p => `<tr${p === hMe() ? ' class="me"' : ''}><td>${esc(p)}</td><td>${cnt[p].ramen || ''}</td><td>${cnt[p].ban || ''}</td><td>${cnt[p].dish || ''}</td><td>${cnt[p].tidy || ''}</td><td><b>${cnt[p].all}</b></td><td>${cnt[p].vac || ''}</td></tr>`).join('')}</tbody></table></div></section>
  <section class="card"><h2>명단</h2><p class="muted hsmall">쉼표로 나눠 적습니다. 고친 명단은 앞으로 <b>바꾸기 후보와 점검</b>에 쓰입니다(이미 짜인 자리는 그대로).</p>
    ${fld('hpMe', '나 (내 당번 표시)', esc(P.me || ''))}
    ${fld('hpRamen', '간단식 순서', L(P.ramen))}
    ${fld('hpHanna', '한나회', L(P.hanna))}
    ${fld('hpBebe', '뵈뵈회', L(P.bebe))}
    ${fld('hpYouth', '청년회', L(P.youth))}
    ${fld('hpTeach', '교사 (설거지 제외)', L(P.teach))}
    ${fld('hpOther', '그 밖의 설거지 (남자 성도 등)', L(P.other))}
    ${fld('hpExcl', '빼는 분 (목사님·장로님·제직회·산모 등)', L(P.excl))}
    ${fld('hpNodish', '설거지·뒷정리만 빼는 분', L(P.nodish))}
    ${fld('hpNovac', '방학 중 설거지·뒷정리 쉬는 분 (식사조는 방학 위주)', L(P.novac))}
    ${fld('hpVacp', '방학 위주로 섬기는 분', L(P.vacpref))}
    ${fld('hpVac', '방학 기간', esc(vac), '한 줄에 하나씩: 2027-07-18~2027-08-22')}
    ${fld('hpStart', '시작 날짜', esc(st), '한 줄에 하나씩: 홍길동 2027-04-01')}
    <button class="btn pri" data-act="h_psave">명단 저장</button></section>
  ${hImportCard(false)}</div>`;
}
function vHNote() {
  const notes = Object.entries(S.hanna).filter(([k]) => k.startsWith('note_')).map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.at - a.at);
  if (Store.mode === 'member') return `<div class="grid"><section class="card"><h2>회의록 · 행사 · 알림</h2>${notes.length ? `<ul class="hnotes">${notes.map(n => `<li><div class="hd"><b><span class="tag">${esc(n.kind)}</span> ${esc(n.title)}</b><span class="muted">${esc(n.date)}</span></div>${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}</li>`).join('')}</ul>` : '<p class="muted">아직 올라온 글이 없습니다.</p>'}</section></div>`;
  return `<div class="grid"><section class="card"><h2>회의록 · 행사 · 메모</h2>
    <div class="row2"><input type="date" id="hnD" value="${today()}" aria-label="날짜"><select id="hnK" aria-label="종류"><option>회의</option><option>행사</option><option>메모</option></select></div>
    <input type="text" id="hnT" placeholder="제목 (예: 1월 임원회의)" aria-label="제목" style="margin-top:6px"><textarea id="hnB" rows="4" placeholder="내용 · 결정한 것 · 할 일" aria-label="내용" style="margin-top:6px"></textarea>
    <button class="btn pri" data-act="h_nadd" style="margin-top:6px">기록하기</button>
    <p class="muted hsmall">회원방이 있으면 회원들도 공지 탭에서 봅니다. 회비는 💰 회계 탭에서 적습니다.</p>
    ${notes.length ? `<ul class="hnotes">${notes.map(n => `<li><div class="hd"><b><span class="tag">${esc(n.kind)}</span> ${esc(n.title)}</b><span class="muted">${esc(n.date)}</span></div>${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}<div class="row2"><button class="btn sm" data-act="h_ncopy" data-k="${n.k}">복사</button><button class="btn sm del" data-act="h_ndel" data-k="${n.k}">지우기</button></div></li>`).join('')}</ul>` : '<p class="muted">아직 기록이 없습니다.</p>'}</section></div>`;
}
const hList = id => val(id).split(/[,，\n]/).map(x => x.trim()).filter(Boolean);

/* ───────── 👭 한나회 회원방 (초대 링크) ─────────
   가족방과 같은 방식(families 문서, kind:'hanna')으로 만들고, 회원은 봉사 당번·숙제(성경구절만)·기도제목·공지를 봅니다.
   회원의 숙제 답은 서로 공유하지 않고 그 폰에만 저장합니다. 회원에게 개인 포털 공간은 열지 않습니다. */
const famLink = () => location.origin + location.pathname + (famIsH() ? '?hanna=' : '?fam=') + Fam.id;
const famReqs = () => Object.entries(Fam.prayers || {}).filter(([, p]) => p.kind === 'req').sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
const HWORDS = [['가족방', '한나회방'], ['가족 답이', '회원 답이'], ['가족 기도제목', '중보기도 제목'], ['<h2>기도제목 올리기</h2>', '<h2>중보기도 제목 올리기</h2>'], ['가족이 알아볼 이름', '회원들이 알아볼 성함(당번표와 같게)'], ['가족 초대 링크가 필요합니다', '한나회 초대 링크가 필요합니다'], ['<h2>가족 초대</h2>', '<h2>회원 초대</h2>'], ['<h2>가족</h2>', '<h2>회원</h2>'], ['가족 단톡방이나 밴드로', '한나회 단톡방으로'], ['가족이 구글', '회원이 구글'], ['가족에게는', '회원에게는'], ['가족마다 하나씩', '한 분씩'], ['정답(핵심 정리·구절)을 가족에게', '정답(핵심 정리·구절)을 회원에게'], ['API 키는 가족에게', 'API 키는 회원에게'], ['>이 기기에서 대신 적기<', '>계정 없이 추가<']];
const hWord = h => HWORDS.reduce((x, [a, b]) => x.split(a).join(b), h);
const hLA = w => { try { return JSON.parse(localStorage.getItem('myportal-hans-' + w) || 'null') || { a: {}, done: {} }; } catch (e) { return { a: {}, done: {} }; } };
const hLAset = (w, L) => { try { localStorage.setItem('myportal-hans-' + w, JSON.stringify(L)); } catch (e) {} };
function hRoomHw() {
  const w = famWeekId(); if (!w) return noWeek();
  const W = Fam.weeks[w], ds = famPickDay(w), D = W.days[famDay], L = hLA(w), sub = !!L.done[famDay];
  return `<div class="hd">${famWeekSel(w)}</div><div class="pills">${ds.map(d => `<button data-act="famday" data-k="${d}" aria-pressed="${d === famDay}">${L.done[d] ? '✓ ' : ''}${d.replace('요일', '')}</button>`).join('')}</div>
  <section class="card"><div class="hd"><div><h2>${famDay} · ${esc(D.range)}</h2><span class="muted">스스로 적어 보세요 · 막히면 <b>성경구절</b>을 눌러 보세요 · 내 답은 이 폰에만 저장되고 다른 분께 보이지 않습니다</span></div></div>
    ${D.qs.map((q, i) => { const k = famDay + '-' + i;
      return `<div class="phr"><div class="m" style="color:var(--ink);font-weight:600">${i + 1}. ${esc(q.q)}</div>
      ${(q.verses || []).length ? `<details style="margin-top:6px"><summary><b>성경구절 보기</b></summary>${q.verses.map(v => `<div class="note"><b>${esc(v.ref)}</b><br>${esc(v.text)}</div>`).join('')}<div class="row2" style="margin-top:6px">${copyBtn(vCopyText(q), '구절')}<button class="btn sm" data-act="say" data-t="${esc(q.verses.map(v => v.text).join(' '))}" data-l="ko-KR">구절 듣기</button></div></details>` : ''}
      <textarea id="fa-${k}" rows="2" style="margin-top:8px" placeholder="내 답" aria-label="${i + 1}번 내 답">${esc(L.a[k] || '')}</textarea></div>`; }).join('')}
    <div class="row2" style="margin-top:10px"><button class="btn${sub ? ' on' : ' pri'}" data-act="famhsave" data-k="${famDay}">${sub ? '다 했어요 ✓ (다시 고치기)' : '저장하고 ' + famDay + ' 숙제 마치기'}</button></div>
    ${W.memory ? `<h3>이번 주 암송구절</h3><p>${esc(W.memory)}</p>` : ''}
  </section>`;
}
function hReqCard(sl, me, roleTx) {
  const mine = sl.filter(s => s.date >= today() && me && hPpl(s).includes(me)).slice(0, 12);
  const reqs = famReqs().filter(([, p]) => p.mid === Fam.me);
  return `<section class="card"><h2>바꾸기 요청</h2><p class="muted hsmall">사정이 생기면 회장님께 요청을 남겨 주세요. 회장님이 바꾸면 당번표에 바로 반영됩니다. 급하면 단톡방에도 남겨 주세요.</p>
    <select id="hrqD" aria-label="날짜">${mine.map(s => `<option value="${s.date}">${hMD(s.date)} ${roleTx(s, me)}</option>`).join('')}<option value="">그 밖의 날</option></select>
    <textarea id="hrqT" rows="2" style="margin-top:6px" placeholder="예: 집안 행사로 못 해요. 다음 달 둘째 주와 바꾸고 싶어요" aria-label="요청 내용"></textarea>
    <button class="btn pri" data-act="famreq" style="margin-top:6px">요청 보내기</button>
    ${reqs.length ? `<ul class="hlog">${reqs.map(([id, p]) => `<li><span>${p.date ? hMD(p.date) : '날짜 없음'}</span> ${esc(p.text)} <small class="muted">${p.answered ? '✅ 회장님 확인' : '⏳ 기다리는 중'}</small><button class="btn sm" data-act="famreqdel" data-id="${esc(id)}" aria-label="요청 지우기">×</button></li>`).join('')}</ul>` : ''}</section>`;
}
function hReqAdmin() {
  const rs = famReqs(); if (!rs.length) return '';
  return `<section class="card"><h2>바꾸기 요청 ${rs.filter(([, p]) => !p.answered).length}</h2><p class="muted hsmall">한나회 → 📅 당번에서 이름을 눌러 바꾼 뒤 "처리함"을 누르세요.</p><ul>${rs.map(([id, p]) => `<li class="li"><span class="tx"><span class="t"><b>${esc(famM(p.mid).name)}</b> · ${p.date ? hMD(p.date) : '날짜 없음'}</span><small>${esc(p.text)}${p.answered ? ' · ✅ ' + md(p.answered) + ' 처리' : ''}</small></span>${p.answered ? '' : `<button class="btn sm pri" data-act="famreqok" data-id="${esc(id)}">처리함</button>`}<button class="x" data-act="famreqdel" data-id="${esc(id)}" aria-label="지우기">×</button></li>`).join('')}</ul></section>`;
}
/* 회원 폰: 방 문서(pub)의 당번표·공지를 화면용 S.hanna로 옮깁니다 */
function hRoomSync() {
  const P = (Fam.doc || {}).pub || {}, o = {};
  if (P.plan) o.plan = P.plan;
  const nm = (famM(Fam.me).name || Store.name || '').replace(/\s/g, ''), names = new Set();
  hu(P.plan && P.plan.slots).forEach(s => hPpl(s).forEach(x => names.add(x)));
  o.people = { me: [...names].sort((a, b) => b.length - a.length).find(n => nm.includes(n)) || nm };
  hu(P.notes).forEach((n, i) => { o['note_' + i] = n; }); hu(P.chg).forEach((n, i) => { o['chg_' + i] = n; });
  S.hanna = o;
}
/* 주인: 당번표·회의록·회비를 회원방에 올립니다 (명단·원칙 같은 내부 자료는 올리지 않음) */
let hPubT = null;
function hPub(now) {
  const hid = (S.settings.hroom || {}).id; if (!hid || Store.mode !== 'cloud' || Store.member) return;
  clearTimeout(hPubT); hPubT = setTimeout(() => {
    const ent = pre => Object.entries(S.hanna).filter(([k]) => k.startsWith(pre)).map(([, v]) => v);
    const pub = clean({ plan: S.hanna.plan || null, notes: ent('note_'), chg: ent('chg_').sort((a, b) => b.at - a.at).slice(0, 30), at: Date.now() });
    Store.fs.collection('families').doc(hid).update({ pub }).catch(e => console.warn('hpub', e.code));
  }, now ? 0 : 1500);
}
function famEnsure(id) {
  if (Store.mode !== 'cloud' || Store.member) return;
  if (id && Fam.id !== id) setTimeout(() => { if (Fam.id !== id) famListen(id, true); }, 0);
  else if (!id && Fam.id) { Fam.offs.forEach(f => f()); Fam.offs = []; Object.assign(Fam, { id: null, doc: null, state: 'none', admin: false, weeks: {}, answers: {}, prayers: {}, joins: {} }); }
}
function vHRoom() {
  if (Store.mode !== 'cloud') return '<section class="card"><p class="muted">회원방은 Firebase(클라우드 저장)에 로그인했을 때 쓸 수 있습니다.</p></section>';
  const hid = (S.settings.hroom || {}).id;
  if (!hid) return `<div class="grid"><section class="card"><h2>👭 한나회 회원방 만들기</h2>
    <p class="muted">초대 링크를 한나회 단톡방에 보내면, 회원들이 이름만 넣거나 구글로 들어와 요청하고 회장님이 승인합니다.</p>
    <ul style="margin:8px 0 12px;padding-left:18px;line-height:1.8"><li><b>봉사</b>: 1년 당번표와 내 차례, 바꾸기 요청</li><li><b>숙제</b>: 주보를 올리면 가정성경읽기 숙제가 자동으로 갑니다. 성경구절은 눌러서 봅니다. 답은 서로 보이지 않습니다</li><li><b>중보기도</b>: 회원끼리 기도제목을 올리고, 서로 기도한 표시를 남깁니다</li><li><b>공지</b>: 회의록과 회비 장부(보기만)</li><li>명단·원칙·인쇄, 회장님 개인 포털은 회원에게 보이지 않습니다</li></ul>
    <button class="btn pri" data-act="h_room">회원방 만들기</button></section></div>`;
  famEnsure(hid);
  if (Fam.id !== hid || Fam.state !== 'ready') return '<p class="loading">회원방을 여는 중…</p>';
  return vFam();
}
function hRoomCreate() {
  const me = Store.uid, myName = hMe() || (S.settings.profile || {}).name || '회장';
  const id = Store.fs.collection('families').doc().id;
  const doc = { name: '한나회', kind: 'hanna', admin: me, uids: [me], members: { [me]: { name: myName, acct: true, order: 0, color: FCOLORS[0] } }, reveal: 'verse', created: Date.now() };
  Store.fs.collection('families').doc(id).set(doc).then(() => { put('settings', 'hroom', { id }); famListen(id, true); famTab = 'admin'; hPub(true); famPublish(true); toast('회원방을 만들었습니다. 관리에서 초대 링크를 보내세요'); })
    .catch(e => toast('회원방을 만들지 못했습니다: ' + (e.code || e.message)));
}

/* ───────── 💰 한나회 회계 (장부 · 회계보고) ─────────
   회원방이 있으면 장부는 회원방(families/{hid}/dues)에 둡니다: 회원은 보기, 회장과 회계로 지정된 분만 적기.
   회원방이 없으면 내 계정(S.hanna due_*)에 둡니다. */
const HCAT = { in: ['회비', '심방 모금', '통장 이자', '기타 수입'], out: ['모임 간식비', '심방비', '장학지원금', '경조사비', '기타 지출'] };
const hRoomId = () => (S.settings.hroom || {}).id;
const hIsTreas = () => Store.member && Fam.doc && hu(Fam.doc.treasurers).includes(Fam.me);
const hCanAcct = () => Store.member ? hIsTreas() : (Store.mode === 'cloud' || Store.mode === 'local');
let HD = {}, HDid = null, HDoff = null, HDerr = false, hAF = null, hAT = null;
function hDuesListen() {
  const id = hRoomId(); if (Store.mode !== 'cloud' || Store.member || !id || HDid === id) return;
  HDid = id; HDerr = false; if (HDoff) HDoff();
  HDoff = Store.fs.collection('families').doc(id).collection('dues').onSnapshot(q => { const o = {}; q.forEach(d => { o[d.id] = d.data(); }); HD = o; HDerr = false; hDuesMigrate(); render(); },
    e => { console.warn('dues', e.code); HDerr = true; render(); });
}
/* 예전에 내 계정에 적어 둔 장부는 회원방으로 한 번 옮깁니다 */
function hDuesMigrate() {
  if (HDerr || !HDid) return;
  Object.entries(S.hanna).filter(([k]) => k.startsWith('due_') || k === 'duecfg').forEach(([k, v]) => {
    const kk = k === 'duecfg' ? '_cfg' : k;
    if (HD[kk]) { del('hanna', k); return; }
    Store.fs.collection('families').doc(HDid).collection('dues').doc(kk).set(clean(v)).then(() => del('hanna', k)).catch(e => console.warn('migrate', e.code));
  });
}
const hRoomDues = () => !Store.member && Store.mode === 'cloud' && hRoomId() && HDid === hRoomId() && !HDerr;
function dueSrc() {
  if (Store.member) return Fam.dues || {};
  if (hRoomDues()) return HD;
  const o = {}; Object.entries(S.hanna).forEach(([k, v]) => { if (k.startsWith('due_')) o[k] = v; if (k === 'duecfg') o._cfg = v; }); return o;
}
const dueList = () => Object.entries(dueSrc()).filter(([k]) => k !== '_cfg').map(([k, v]) => ({ k, ...v })).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.at || 0) - (b.at || 0));
const dueCfg = () => dueSrc()._cfg || {};
function duePut(k, v) {
  v = clean(v);
  if (Store.member) { famPut('dues', k, v); return; }
  if (hRoomDues()) { HD = { ...HD, [k]: v }; Store.fs.collection('families').doc(HDid).collection('dues').doc(k).set(v).catch(e => toast('저장 실패: ' + (e.code || e.message))); render(); return; }
  put('hanna', k === '_cfg' ? 'duecfg' : k, v);
}
function dueDel(k) {
  if (Store.member) { famDel('dues', k); return; }
  if (hRoomDues()) { const n = { ...HD }; delete n[k]; HD = n; Store.fs.collection('families').doc(HDid).collection('dues').doc(k).delete().catch(e => toast('삭제 실패: ' + (e.code || e.message))); render(); return; }
  del('hanna', k);
}
const hCat = e => e.cat || (e.io === 'out' ? '기타 지출' : '기타 수입');
const hSg = e => (e.io === 'out' ? -1 : 1) * (+e.amt || 0);
const hWon = n => (+n || 0).toLocaleString('ko-KR') + '원';
function hAcct(from, to) {
  const L = dueList(), C = dueCfg(), inP = L.filter(e => e.date >= from && e.date <= to);
  const carry = (+C.open || 0) + L.filter(e => e.date < from).reduce((n, e) => n + hSg(e), 0);
  const inc = {}, out = {}; HCAT.in.forEach(c => { inc[c] = 0; }); HCAT.out.forEach(c => { out[c] = 0; });
  const mem = {}, vis = {};
  inP.forEach(e => { const c = hCat(e), v = hSg(e);
    if (c in inc) inc[c] += v; else out[c] = (out[c] || 0) - v;
    if (e.who && (c === '회비' || c === '심방 모금')) { const m = mem[e.who] = mem[e.who] || { fee: 0, gift: 0 }; if (c === '회비') m.fee += v; else m.gift += v; }
    if (c === '심방 모금' || c === '심방비') { const t = e.tgt || '(대상 미기재)', x = vis[t] = vis[t] || { paid: 0, gift: 0 }; if (c === '심방비') x.paid -= v; else x.gift += v; } });
  const I = Object.values(inc).reduce((a, b) => a + b, 0), X = Object.values(out).reduce((a, b) => a + b, 0);
  return { from, to, L: inP, carry, inc, out, I, X, END: carry + I - X, mem, vis, C };
}
const hAcTitle = R => R.from.slice(0, 4) === R.to.slice(0, 4) ? R.from.slice(0, 4) + '년' : R.from.slice(0, 4) + '~' + R.to.slice(0, 4) + '년';
const hDot = d => d.slice(0, 4) + '. ' + (+d.slice(5, 7)) + '. ' + (+d.slice(8, 10)) + '.';
function hAcctHTML(R) {
  const tb = (D, tot) => Object.entries(D).filter(([, v]) => v).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.toLocaleString('ko-KR')}원</td></tr>`).join('') + `<tr class="tot"><td>합계</td><td class="n">${tot.toLocaleString('ko-KR')}원</td></tr>`;
  const ms = Object.entries(R.mem).sort((a, b) => (b[1].fee + b[1].gift) - (a[1].fee + a[1].gift));
  const vs = Object.entries(R.vis);
  const n = x => x.toLocaleString('ko-KR');
  return `<div class="hpo hacc"><h1>${hAcTitle(R)} 동래언약교회 한나회 회계보고</h1><div class="sub">기간: ${hDot(R.from)} ~ ${hDot(R.to)}</div>
  <div class="sum"><div><small>전년도 이월금</small><b>${n(R.carry)}원</b></div><div><small>수입</small><b>${n(R.I)}원</b></div><div><small>지출</small><b>${n(R.X)}원</b></div><div class="end"><small>잔액</small><b>${n(R.END)}원</b></div></div>
  <div class="eq">${n(R.carry)} + ${n(R.I)} − ${n(R.X)} = <b>${n(R.END)}원</b></div>
  <div class="three"><div><h2>수입</h2><table>${tb(R.inc, R.I)}</table></div><div><h2>지출</h2><table>${tb(R.out, R.X)}</table></div>
  <div><h2>회원별 (원)</h2><table><tr><th>이름</th><th class="n">회비</th><th class="n">심방 모금</th></tr>${ms.map(([p, m]) => `<tr><td>${esc(p)}</td><td class="n">${n(m.fee)}</td><td class="n">${n(m.gift)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">이름을 적은 기록이 없습니다</td></tr>'}${ms.length ? `<tr class="tot"><td>합계</td><td class="n">${n(ms.reduce((a, [, m]) => a + m.fee, 0))}</td><td class="n">${n(ms.reduce((a, [, m]) => a + m.gift, 0))}</td></tr>` : ''}</table></div></div>
  ${vs.length ? `<h2>심방비 (회원 모금 + 한나회 지원)</h2><table><tr><th>심방</th><th class="n">쓴 돈</th><th class="n">회원 모금</th><th class="n">한나회 지원</th></tr>${vs.map(([t, x]) => `<tr><td>${esc(t)}</td><td class="n">${n(x.paid)}</td><td class="n">${n(x.gift)}</td><td class="n">${n(x.paid - x.gift)}</td></tr>`).join('')}</table>` : ''}
  <h2>거래 내역 (${R.L.length}건)</h2><table class="det"><tr><th>날짜</th><th>항목</th><th>내용</th><th class="n">금액</th></tr>${R.L.map(e => `<tr><td>${esc((e.date || '').slice(5).replace('-', '/'))}</td><td>${esc(hCat(e))}</td><td>${esc([e.memo, e.tgt && !(e.memo || '').includes(e.tgt) ? e.tgt : '', e.who].filter(Boolean).join(' · '))}</td><td class="n ${e.io === 'out' ? 'neg' : 'pos'}">${e.io === 'out' ? '−' : '+'}${n(+e.amt || 0)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">기간 안에 기록이 없습니다</td></tr>'}</table>
  ${R.C.note ? `<p class="anote">※ ${esc(R.C.note).replace(/\n/g, '<br>※ ')}</p>` : ''}
  <div class="sign"><p>위와 같이 보고합니다.<br><br>${+R.to.slice(0, 4) + 1}년 &nbsp;&nbsp;&nbsp;월 &nbsp;&nbsp;&nbsp;일</p><div class="s"><p>회장 ${esc(R.C.chair || '')} ________ (인)</p><p>회계 ${esc(R.C.treas || '')} ________ (인)</p></div></div></div>`;
}
function hAcctText(R) {
  const L = [`📊 ${hAcTitle(R)} 한나회 회계보고`, '', `기간: ${hDot(R.from)} ~ ${hDot(R.to)}`, '', `▪ 전년도 이월금: ${hWon(R.carry)}`, `▪ 수입: ${hWon(R.I)}`];
  Object.entries(R.inc).filter(([, v]) => v).forEach(([k, v]) => L.push(`   - ${k}: ${hWon(v)}`));
  L.push(`▪ 지출: ${hWon(R.X)}`); Object.entries(R.out).filter(([, v]) => v).forEach(([k, v]) => L.push(`   - ${k}: ${hWon(v)}`));
  const vs = Object.values(R.vis); if (vs.length) { const g = vs.reduce((a, x) => a + x.gift, 0), pd = vs.reduce((a, x) => a + x.paid, 0); L.push(`   (심방비는 회원 모금 ${hWon(g)} + 한나회 지원 ${hWon(pd - g)})`); }
  return L.concat([`▪ 잔액: ${hWon(R.END)}`, '', '자세한 내역은 첨부한 보고서를 봐 주세요.', '한 해 동안 함께해 주셔서 감사합니다 🙏']).join('\n');
}
function vHAcct() {
  const ed = hCanAcct(), L = dueList(), C = dueCfg(), y = new Date().getFullYear();
  if (!hAF) { hAF = y + '-01-01'; hAT = y + '-12-31'; }
  const R = hAcct(hAF, hAT), years = [...new Set(L.map(e => +(e.date || '').slice(0, 4)).filter(Boolean).concat(y))].sort();
  let bal = +C.open || 0; const rows = L.map(e => { bal += hSg(e); return { ...e, bal }; }).reverse();
  const names = [...new Set([...hSlots().flatMap(hPpl), ...hu(hPE().hanna), ...hu(hPE().bebe)])].sort();
  const warn = !Store.member && Store.mode === 'cloud' && hRoomId() && HDerr ? '<p class="hwarn">회원방 장부를 열지 못해 내 계정에 적고 있습니다. Firebase 보안 규칙에 회계 장부 부분을 붙여 넣으면 회원방으로 옮겨집니다.</p>' : '';
  const where = Store.member ? (ed ? '회계로 지정되어 장부를 적을 수 있습니다.' : '회계 장부를 볼 수 있습니다. 적는 것은 회장님과 회계만 합니다.') : hRoomDues() ? '회원방 장부입니다. 회원은 보기만 하고, 회계로 지정한 분은 함께 적을 수 있습니다(회원방 → 관리).' : '내 계정에 적습니다. 회원방을 만들면 회원방 장부로 옮겨집니다.';
  return `<div class="grid">${ed ? `<section class="card"><h2>💰 장부에 적기</h2>${warn}
    <div class="row2"><input type="date" id="haD" value="${today()}" aria-label="날짜"><select id="haC" aria-label="항목"><optgroup label="들어옴">${HCAT.in.map(c => `<option>${c}</option>`).join('')}</optgroup><optgroup label="나감">${HCAT.out.map(c => `<option>${c}</option>`).join('')}</optgroup></select></div>
    <div class="row2" style="margin-top:6px"><input type="text" id="haW" list="haNames" placeholder="이름 (회비·모금 낸 분)" aria-label="이름"><input type="text" id="haT" placeholder="심방 대상 (심방만)" aria-label="심방 대상"></div>
    <datalist id="haNames">${names.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
    <div class="row2" style="margin-top:6px"><input type="text" id="haM" placeholder="내용 (예: 3월 모임 간식)" aria-label="내용"><input type="text" id="haA" inputmode="numeric" placeholder="금액" aria-label="금액" style="max-width:120px"></div>
    <label class="muted hsmall" style="display:block;margin-top:6px"><input type="checkbox" id="haRev"> 반대로 적기 (잘못 들어온 돈을 돌려줌 · 먼저 낸 돈을 돌려받음 등)</label>
    <button class="btn pri" data-act="h_aadd" style="margin-top:6px">적기</button></section>` : ''}
  <section class="card"><div class="hd"><h2>장부</h2><span class="hbal">잔액 <b>${hWon(bal)}</b></span></div><p class="muted hsmall">${where}</p>
    ${rows.length ? `<div class="htbl"><table><thead><tr><th>날짜</th><th>항목</th><th>내용</th><th>들어옴</th><th>나감</th><th>잔액</th>${ed ? '<th></th>' : ''}</tr></thead><tbody>${rows.map(d => `<tr><td>${esc((d.date || '').slice(2).replace(/-/g, '/'))}</td><td>${esc(hCat(d))}</td><td>${esc([d.memo, d.tgt, d.who].filter(Boolean).join(' · '))}</td><td>${d.io === 'out' ? '' : hWon(d.amt)}</td><td>${d.io === 'out' ? hWon(d.amt) : ''}</td><td>${hWon(d.bal)}</td>${ed ? `<td><button class="btn sm" data-act="h_adel" data-k="${esc(d.k)}" aria-label="지우기">×</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">아직 기록이 없습니다.</p>'}
    <p class="muted hsmall">시작 잔액 ${hWon(C.open)}${C.openDate ? ' (' + esc(C.openDate) + ')' : ''}</p></section>
  ${ed ? `<section class="card"><h2>보고서 설정</h2>
    <div class="row2"><label class="hfl" style="flex:1"><span>전년도 이월금 (장부 시작 잔액 · 처음 한 번만)</span><input type="text" id="hcO" inputmode="numeric" value="${+C.open || ''}" placeholder="0"></label><label class="hfl" style="flex:1"><span>시작 날짜</span><input type="date" id="hcD" value="${esc(C.openDate || '')}"></label></div>
    <div class="row2"><label class="hfl" style="flex:1"><span>회장</span><input type="text" id="hcC" value="${esc(C.chair || '')}"></label><label class="hfl" style="flex:1"><span>회계</span><input type="text" id="hcT" value="${esc(C.treas || '')}"></label></div>
    <p class="muted hsmall">시작 잔액은 장부를 처음 시작할 때의 돈입니다. 해마다 바꾸지 마세요. 다음 해 이월금은 장부로 자동 계산됩니다.</p>
    <label class="hfl"><span>보고서 아래 메모 (한 줄에 하나)</span><textarea id="hcN" rows="2">${esc(C.note || '')}</textarea></label>
    <button class="btn" data-act="h_acfg">설정 저장</button>
    <h3 style="margin-top:14px">장부 파일 불러오기</h3><p class="muted hsmall">받은 <b>한나회 장부 파일(.json)</b>을 고르면 거래 기록이 장부에 들어옵니다. 이미 있는 기록은 겹쳐 넣지 않습니다.</p>
    <label class="btn">파일 고르기<input type="file" id="haFile" accept=".json,application/json" hidden></label></section>` : ''}
  <section class="card"><h2>📊 회계보고</h2>
    <div class="pills">${years.map(v => `<button data-act="h_aper" data-k="${v}" aria-pressed="${hAF === v + '-01-01' && hAT === v + '-12-31'}">${v}년</button>`).join('')}</div>
    <div class="row2"><input type="date" id="haF" value="${hAF}" aria-label="시작"><input type="date" id="haTo" value="${hAT}" aria-label="끝"><button class="btn sm" data-act="h_aper" data-k="set">기간 적용</button></div>
    <p class="muted hsmall">이월 ${hWon(R.carry)} · 수입 ${hWon(R.I)} · 지출 ${hWon(R.X)} · 잔액 <b>${hWon(R.END)}</b></p>
    <div class="row2"><button class="btn pri" data-act="h_aprint">인쇄 · PDF 저장</button><button class="btn" data-act="h_acopy">밴드·카톡 요약 글 복사</button></div>
    <p class="muted hsmall">인쇄는 <b>A4 · 세로 · 배경 그래픽 켜기</b>로 하세요.</p></section></div>
  <div class="hpwrap" id="hpwrap">${hAcctHTML(R)}</div>`;
}
async function hAction(a, id, k, b) {
  switch (a) {
    case 'h_room': hRoomCreate(); return true;
    case 'h_view': hView = k; hEd = null; render(); if (k === 'print') setTimeout(hFit, 30); return true;
    case 'h_mon': hMon = Math.max(1, Math.min(12, hMon + +k)); hEd = null; render(); return true;
    case 'h_ed': hEd = id && hEd !== id ? id : null; render(); return true;
    case 'h_rep': {
      const [date, role, ix] = id.split('|'), who = k || val('hOther'); if (!who) { const o = $('hOther'); if (o) o.focus(); return true; }
      const sl = hSlots().slice(), i = sl.findIndex(s => s.date === date), from = hGetRole(sl[i], role, ix);
      sl[i] = hSetRole(sl[i], role, ix, who); const old = hP(); hEd = null; hSave(sl, { date, role, from, to: who });
      toast(`${hMD(date)} ${HROLE[role]}: ${from || '빈자리'} → ${who}`, () => put('hanna', 'plan', old)); return true;
    }
    case 'h_logdel': del('hanna', k); return true;
    case 'h_copyw': copy(hWeekText(hNext())); return true;
    case 'h_txt': hTxt = k; hSel = null; render(); return true;
    case 'h_sel': hSel = +k; render(); return true;
    case 'h_copy': copy(document.querySelector('.htxt').value); return true;
    case 'h_share': navigator.share({ text: document.querySelector('.htxt').value }).catch(() => {}); return true;
    case 'h_pv': hPv = k; hPq = null; render(); setTimeout(hFit, 30); return true;
    case 'h_pq': hPq = +k; render(); setTimeout(hFit, 30); return true;
    case 'h_print': {
      const st = document.createElement('style'); st.id = 'hpage'; st.textContent = `@page{size:A4 ${hPv === 'q' ? 'landscape' : 'portrait'};margin:0}`; document.head.appendChild(st);
      document.body.classList.add('hprint'); const p = document.querySelector('.hpo'); if (p) p.style.zoom = '';
      setTimeout(() => { window.print(); setTimeout(() => { document.body.classList.remove('hprint'); st.remove(); hFit(); }, 500); }, 100); return true;
    }
    case 'h_psave': {
      const vac = val('hpVac').split('\n').map(x => x.split('~').map(y => y.trim())).filter(x => x.length === 2 && /^\d{4}-\d\d-\d\d$/.test(x[0]) && /^\d{4}-\d\d-\d\d$/.test(x[1])).map(x => x.join('~'));
      const start = {}; val('hpStart').split('\n').forEach(x => { const m = x.trim().match(/^(.+?)\s+(\d{4}-\d\d-\d\d)$/); if (m) start[m[1].trim()] = m[2]; });
      put('hanna', 'people', { ...hPE(), me: val('hpMe'), ramen: hList('hpRamen'), hanna: hList('hpHanna'), bebe: hList('hpBebe'), youth: hList('hpYouth'), teach: hList('hpTeach'), other: hList('hpOther'), excl: hList('hpExcl'), nodish: hList('hpNodish'), novac: hList('hpNovac'), vacpref: hList('hpVacp'), vac, start });
      toast('명단을 저장했습니다'); return true;
    }
    case 'h_export': {
      const blob = new Blob([JSON.stringify({ kind: 'hanna-roster', plan: hP(), people: hPE() }, null, 1)], { type: 'application/json' });
      const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = `한나회_편성표_${hYear()}_${today()}.json`; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); return true;
    }
    case 'h_nadd': { const t = val('hnT'), bd = val('hnB'); if (!t && !bd) { $('hnT').focus(); return true; } put('hanna', 'note_' + uid(), { date: val('hnD') || today(), kind: val('hnK') || '메모', title: t || '(제목 없음)', body: bd, at: Date.now() }); toast('기록했습니다'); return true; }
    case 'h_ncopy': { const n = S.hanna[k]; copy(`[${n.kind}] ${n.title} (${n.date})\n${n.body || ''}`); return true; }
    case 'h_ndel': { const o = S.hanna[k]; if (confirm('이 기록을 지울까요?')) { del('hanna', k); toast('지웠습니다', () => put('hanna', k, o)); } return true; }
    case 'h_aadd': { if (!hCanAcct()) return true; const amt = Math.abs(+String(val('haA')).replace(/[^0-9]/g, '') || 0), memo = val('haM'), cat = val('haC'); if (!amt) { $('haA').focus(); return true; }
      const io = HCAT.out.includes(cat) ? 'out' : HCAT.in.includes(cat) ? 'in' : 'in', rev = $('haRev') && $('haRev').checked;
      duePut('due_' + uid(), { date: val('haD') || today(), io: rev ? (io === 'in' ? 'out' : 'in') : io, cat, who: val('haW'), tgt: val('haT'), memo, amt, at: Date.now(), by: Store.uid || '' });
      ['haA', 'haM', 'haW', 'haT'].forEach(x => { if ($(x)) $(x).value = ''; }); toast('적었습니다'); return true; }
    case 'h_adel': { if (!hCanAcct()) return true; const o = dueSrc()[k]; if (!o || !confirm('이 기록을 지울까요?')) return true; dueDel(k); toast('지웠습니다', () => duePut(k, o)); return true; }
    case 'h_acfg': { if (!hCanAcct()) return true; duePut('_cfg', { ...dueCfg(), open: +String(val('hcO')).replace(/[^0-9-]/g, '') || 0, openDate: val('hcD'), chair: val('hcC'), treas: val('hcT'), note: val('hcN'), at: Date.now() }); toast('저장했습니다'); return true; }
    case 'h_aper': { if (k === 'set') { hAF = val('haF') || hAF; hAT = val('haTo') || hAT; } else { const y = +k; hAF = y + '-01-01'; hAT = y + '-12-31'; } render(); return true; }
    case 'h_acopy': copy(hAcctText(hAcct(hAF, hAT))); return true;
    case 'h_aprint': {
      const st = document.createElement('style'); st.id = 'hpage'; st.textContent = '@page{size:A4 portrait;margin:0}'; document.head.appendChild(st);
      document.body.classList.add('hprint'); const p = document.querySelector('.hpo'); if (p) p.style.zoom = '';
      setTimeout(() => { window.print(); setTimeout(() => { document.body.classList.remove('hprint'); st.remove(); hFit(); }, 500); }, 100); return true;
    }
  }
  return false;
}
document.addEventListener('change', async e => {
  if (e.target.id !== 'haFile' || !e.target.files[0] || !hCanAcct()) return;
  try {
    const j = JSON.parse(await e.target.files[0].text());
    if (j.kind !== 'hanna-dues' || !j.items) throw new Error('형식');
    const have = dueSrc(), add = Object.entries(j.items).filter(([k]) => k !== '_cfg' && !have[k]);
    if (!confirm(`거래 ${add.length}건을 장부에 넣을까요?` + (Object.keys(j.items).length - add.length ? ` (이미 있는 ${Object.keys(j.items).length - add.length}건은 건너뜁니다)` : ''))) { e.target.value = ''; return; }
    add.forEach(([k, v]) => duePut(k, v));
    if (j.cfg) { const c0 = have._cfg || {}, c = { ...c0 }; Object.entries(j.cfg).forEach(([k, v]) => { if (!c0[k]) c[k] = v; }); if (JSON.stringify(c) !== JSON.stringify(c0)) duePut('_cfg', c); }
    const ds = add.map(([, v]) => v.date).sort(); if (ds.length) { hAF = ds[0]; hAT = ds[ds.length - 1]; }
    toast(`${add.length}건을 넣었습니다`); render();
  } catch (er) { toast('한나회 장부 파일이 아닙니다'); }
  e.target.value = '';
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'hFile' || !e.target.files[0]) return;
  try {
    const j = JSON.parse(await e.target.files[0].text());
    if (j.kind !== 'hanna-roster' || !j.plan || !Array.isArray(j.plan.slots)) throw new Error('형식');
    if (hP() && !confirm('지금 편성표를 새 파일로 바꿀까요?')) return;
    put('hanna', 'people', j.people || {}); put('hanna', 'plan', { ...j.plan, updated: Date.now() }); hMon = null; hView = 'duty';
    toast(`${j.plan.slots.length}번의 당번을 불러왔습니다`);
  } catch (er) { toast('한나회 편성표 파일이 아닙니다'); }
  e.target.value = '';
});


/* 👨‍👩‍👧 가족과 함께 돌보기: 가족방이 있으면 반려동물 기록은 가족방(families/{fid}/pets)에 둡니다.
   가족은 보고 · "했어요" · 기록·사진·몸무게 · 상담 부탁을 할 수 있고, 아이 정보 고치기·지우기와 AI 묻기는 주인만 합니다.
   Firebase 규칙을 아직 안 붙였으면(읽기 거절) 예전처럼 내 계정에만 둡니다. */
let PF = {}, PFid = null, PFok = false, PFerr = false, PFoff = null, PFmig = false;
const petRoomId = () => Store.member ? (Fam.doc && Fam.doc.kind !== 'hanna' && Fam.state === 'ready' ? Fam.id : null) : (S.settings.family || {}).id;
const petFam = () => (Store.mode === 'cloud' || Store.mode === 'member') && !!petRoomId() && PFid === petRoomId() && PFok && !PFerr;
const PS = () => petFam() ? PF : Store.member ? {} : (S.pets || {});
const petRef = () => Store.fs.collection('families').doc(PFid);
function petWho() { const d = Fam.doc && Fam.doc.kind !== 'hanna' ? Fam.doc : null, m = d && d.members && d.members[Store.uid]; return (m && m.name && m.name !== '나' ? m.name : '') || (Store.member ? Store.name || '' : ''); }
const petBy = () => ({ by: Store.uid || 'me', byn: petWho() });
function petListen() {
  const id = petRoomId(); if ((Store.mode !== 'cloud' && Store.mode !== 'member') || !id || PFid === id || !Store.fs) return;
  PFid = id; PFok = false; PFerr = false; if (PFoff) PFoff();
  PFoff = Store.fs.collection('families').doc(id).collection('pets').onSnapshot(q => { const o = {}; q.forEach(d => { o[d.id] = d.data(); }); PF = o; PFok = true; PFerr = false; petMigrate(); render(); },
    e => { console.warn('pets', e.code); PFerr = true; render(); });
}
/* 예전에 내 계정에만 적어 둔 반려동물 기록은 가족방으로 한 번 옮깁니다 (사진 포함) */
async function petMigrate() {
  if (Store.member || PFmig || !petFam() || Store.mode !== 'cloud') return;
  const loc = Object.entries(S.pets || {}); if (!loc.length) return; PFmig = true;
  try {
    for (const [k, v] of loc) {
      if (!PF[k]) {
        for (const ph of [v.photo, ...(v.photos || [])].filter(Boolean)) {
          try { const x = await Store.refs.photos.doc(ph).get(); if (x.exists && x.data().data) await petRef().collection('pphotos').doc(ph).set({ data: x.data().data, at: Date.now(), by: Store.uid }); } catch (e) { console.warn('pph', e.code); }
        }
        const dv = clean({ ...v, by: v.by || Store.uid }); await petRef().collection('pets').doc(k).set(dv); PF = { ...PF, [k]: dv };
      }
      del('pets', k);
    }
  } catch (e) { console.warn('pet migrate', e.code); }
  PFmig = false;
}
function pPut(id, data) { if (!petFam()) return put('pets', id, data); data = clean(data); PF = { ...PF, [id]: data }; petRef().collection('pets').doc(id).set(data).catch(e => toast('저장 실패: ' + (e.code || e.message))); render(); }
function pDel(id) { if (!petFam()) return del('pets', id); const n = { ...PF }; delete n[id]; PF = n; petRef().collection('pets').doc(id).delete().catch(e => toast('삭제 실패: ' + (e.code || e.message))); render(); }
async function petPhotoSave(dataUrl) {
  if (!petFam()) return photoSave(dataUrl, false);
  const id = uid(); PH[id] = dataUrl; await petRef().collection('pphotos').doc(id).set({ data: dataUrl, at: Date.now(), by: Store.uid }); return id;
}
async function petPhotoLoad(id) {
  if (!petFam()) return photoLoad(id);
  if (PH[id]) return; PH[id] = 'loading';
  try { const x = await petRef().collection('pphotos').doc(id).get(); if (x.exists) PH[id] = x.data().data; else if (!Store.member) { delete PH[id]; return photoLoad(id); } else PH[id] = 'err'; }
  catch (e) { if (!Store.member) { delete PH[id]; return photoLoad(id); } PH[id] = 'err'; }
  document.querySelectorAll(`img[data-ph="${id}"]`).forEach(i => { const v = PH[id]; if (/^data:/.test(v)) i.src = v; else i.alt = '사진을 열 수 없음'; });
}
function petPhotoDel(id) { if (!petFam()) return photoDel(id); delete PH[id]; petRef().collection('pphotos').doc(id).delete().catch(() => {}); if (!Store.member && Store.refs && Store.refs.photos) Store.refs.photos.doc(id).delete().catch(() => {}); }
const petMine = x => !Store.member || (x && x.by === Store.uid);
/* ───────── 🐾 반려동물: 기념일 · 나이 · 돌봄 주기 · 건강 기록 · 몸무게 · 앨범 ─────────
   PS(): p_* (동물), c_* (돌봄: every일마다, last 마지막 한 날), l_* (기록) */
const PSP = { cat: ['고양이', '🐱', 'kg'], dog: ['강아지', '🐶', 'kg'], turtle: ['거북', '🐢', 'g'], etc: ['기타', '🐾', 'g'] };
const PTYPE = { daily: ['📝', '일상'], vet: ['🩺', '병원'], vac: ['💉', '예방접종'], med: ['💊', '약·구충'], weight: ['⚖️', '몸무게'], groom: ['🛁', '목욕·미용'], food: ['🍽', '사료·먹이'], care: ['✅', '돌봄'] };
const PCARE = {
  cat: [['🧹', '모래 전체 갈기', 14], ['✂️', '발톱 깎기', 14], ['🦷', '양치', 2], ['🪮', '빗질', 3], ['💧', '물그릇·급수기 씻기', 2], ['🐛', '외부 기생충 약', 30], ['💊', '내부 구충', 90], ['💉', '종합백신', 365], ['🩺', '건강검진', 365], ['⚖️', '몸무게 재기', 30]],
  dog: [['🦮', '산책', 1], ['🦷', '양치', 2], ['🛁', '목욕', 30], ['✂️', '발톱 깎기', 30], ['❤️', '심장사상충 약', 30], ['💉', '종합백신', 365], ['🩺', '건강검진', 365], ['⚖️', '몸무게 재기', 30]],
  turtle: [['🍽', '먹이 주기', 2], ['☀️', '일광욕 (UVB)', 3], ['💧', '물 갈기', 7], ['🔧', '여과기 청소', 30], ['🧽', '수조 대청소', 30], ['🐚', '등껍질·피부 살펴보기', 7], ['💡', 'UVB 램프 교체', 180], ['⚖️', '몸무게 재기', 30], ['🩺', '동물병원 검진', 365]],
  etc: [['⚖️', '몸무게 재기', 30]]
};
const PTIPS = {
  cat: ['5~6살부터는 1년에 한 번 건강검진(피검사·치아)을 받으면 콩팥·치석 문제를 일찍 찾을 수 있어요.', '물을 많이 마시게 해 주세요. 흐르는 급수기나 물그릇을 여러 곳에 두면 좋아요.', '양치는 매일이 가장 좋고, 어렵다면 이틀에 한 번이라도 꾸준히 해 주세요.', '갑자기 밥을 안 먹거나 화장실에 자주 들락거리면(특히 소변이 안 나오면) 바로 병원에 가세요.'],
  munchkin: ['먼치킨은 다리가 짧아 <b>관절과 척추</b>에 부담이 갈 수 있어요. 높은 곳에는 계단이나 디딤대를 놓아 주세요.', '<b>몸무게 관리</b>가 특히 중요해요. 살이 찌면 짧은 다리와 허리에 무리가 가니 한 달에 한 번 몸무게를 재 보세요.', '걸음걸이가 이상하거나 뛰기를 꺼리면 관절 검사를 받아 보세요.'],
  cooter: ['페닌슐라쿠터는 다 자라면 <b>30cm 안팎</b>까지 크는 큰 거북이에요(암컷이 더 커요). 크는 만큼 수조를 넓혀 주세요(등껍질 길이의 4~5배 이상).', '어릴 때는 단백질(사료·새우)을 먹지만 <b>자랄수록 채식</b>이 중심이 돼요. 상추·청경채·케일·물풀 같은 잎채소를 자주 주세요. 시금치는 칼슘 흡수를 막아 조금만 주세요.', '<b>칼슘</b>이 중요해요. 갑오징어뼈를 넣어 두거나 칼슘제를 가끔 뿌려 주세요.', '<b>일광욕 자리는 30~35도</b>, 물은 24~27도로 맞춰 주세요. 몸 전체가 물 밖으로 나와 말릴 수 있는 육지가 필요해요.', '겁이 많고 잘 놀라는 편이라 수조 주변을 조용하게 해 주세요.', '30년 넘게 사는 거북이에요. 외래종이라 절대 자연에 놓아주면 안 돼요.'],
  dog: ['산책은 날마다, 심장사상충 약은 한 달에 한 번 잊지 마세요.', '양치와 귀 청소를 꾸준히 해 주세요.'],
  turtle: ['물 온도는 <b>24~28도</b>로 맞추고, <b>UVB 램프와 일광욕</b>은 등껍질과 뼈 건강에 꼭 필요해요. 램프는 빛이 나도 6개월쯤 지나면 효과가 줄어 바꿔 주세요.', '거북은 물을 쉽게 더럽혀요. 물은 자주 갈고 여과기를 써 주세요.', '등껍질이 물러지거나 흰 반점·벗겨짐이 보이면 병원에 가 보세요.', '겨울잠은 건강할 때만 안전해요. 실내에서 키우면 히터로 물 온도를 유지하는 집이 많아요.', '거북을 만진 뒤에는 꼭 손을 씻어 주세요(살모넬라 예방).']
};
let petAiPh = [], petAiQ = '', petSel = null, petTab = 'care', petPend = [], petLogF = 'all', petAdd = false, petEdit = false;
const petList = () => Object.entries(PS() || {}).filter(([k]) => k.startsWith('p_')).map(([k, v]) => ({ k, ...v })).sort((a, b) => (a.order || 0) - (b.order || 0) || (a.at || 0) - (b.at || 0));
const petCares = pk => Object.entries(PS() || {}).filter(([k, v]) => k.startsWith('c_') && v.pid === pk).map(([k, v]) => ({ k, ...v }));
const petLogs = pk => Object.entries(PS() || {}).filter(([k, v]) => k.startsWith('l_') && v.pid === pk).map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || 0) - (a.at || 0));
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
function petAge(from, to) {
  if (!from) return null; const a = parse(from), b = parse(to || today());
  let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--; if (m < 0) { y--; m += 12; }
  return { y, m, d: daysBetween(from, to || today()) };
}
const ageTx = A => !A ? '' : A.y ? `${A.y}살${A.m ? ' ' + A.m + '개월' : ''}` : `${A.m}개월`;
const durTx = A => !A ? '' : A.y ? `${A.y}년${A.m ? ' ' + A.m + '개월' : ''}` : `${A.m}개월`;
function humanAge(sp, A) {
  if (!A || (sp !== 'cat' && sp !== 'dog')) return null; const y = A.y + A.m / 12;
  return Math.round(y < 1 ? y * 15 : y < 2 ? 15 + (y - 1) * 9 : 24 + (y - 2) * 4);
}
/* 다가오는 기념일: 생일·입양 기념일 */
function petAnn(p) {
  const t = today(), out = [];
  [['birth', '🎂', '생일', n => n + '번째 생일'], ['adopt', '🏡', '입양 기념일', n => '함께한 지 ' + n + '년']].forEach(([f, ic, nm, lab]) => {
    const v = p[f]; if (!v) return; const y0 = +v.slice(0, 4); let y = +t.slice(0, 4), d = y + v.slice(4); if (d < t) { y++; d = y + v.slice(4); }
    out.push({ ic, nm, date: d, n: y - y0, label: lab(y - y0), dd: daysBetween(t, d) });
  });
  return out.sort((a, b) => a.dd - b.dd);
}
const petDue = c => c.last ? addDays(c.last, c.every || 1) : null;
const petDueDD = c => c.last ? daysBetween(today(), petDue(c)) : 9999;
const petDueAll = () => petList().flatMap(p => petCares(p.k).filter(c => !c.off && petDueDD(c) <= 0).map(c => ({ p, c })));
function petChips() {
  if (isMem() && !Store.personal) return '';
  const an = petList().flatMap(p => petAnn(p).filter(a => a.dd <= 30).map(a => ({ p, a }))).sort((x, y) => x.a.dd - y.a.dd).slice(0, 2);
  const dn = petDueAll().length, rq = Store.member ? 0 : Object.entries(PS()).filter(([x, v]) => x.startsWith('q_') && !v.a).length;
  return (rq ? `<button data-go="pets" class="hot">🩺 상담 부탁 ${rq}건</button>` : '') + an.map(({ p, a }) => `<button data-go="pets" class="${a.dd <= 7 ? 'hot' : ''}">${a.ic} ${esc(p.name)} ${a.dd === 0 ? '오늘 ' + a.label + '!' : a.label + ' D-' + a.dd}</button>`).join('')
    + (dn ? `<button data-go="pets" class="hot">🐾 돌봄 ${dn}가지</button>` : '');
}
const petImg = (id, cls) => { if (!id) return ''; if (!PH[id]) setTimeout(() => petPhotoLoad(id), 0); const v = PH[id]; return `<img class="${cls || ''}" data-ph="${esc(id)}"${/^data:/.test(v || '') ? ` src="${v}"` : ''} alt="사진" data-act="phview" data-id="${esc(id)}">`; };
function petSpark(pk, unit) {
  const ws = petLogs(pk).filter(l => +l.w > 0).reverse().slice(-12); if (ws.length < 2) return ws.length ? `<p class="muted">지금 ${ws[0].w}${unit} (${md(ws[0].date)})</p>` : '<p class="muted">몸무게를 기록하면 그래프가 그려집니다.</p>';
  const v = ws.map(l => +l.w), lo = Math.min(...v), hi = Math.max(...v), W = 300, H = 80, rg = hi - lo || 1;
  const pts = v.map((x, i) => [8 + i * (W - 16) / (v.length - 1), H - 10 - (x - lo) / rg * (H - 24)]);
  const diff = v[v.length - 1] - v[0];
  return `<svg viewBox="0 0 ${W} ${H}" class="pspark" role="img" aria-label="몸무게 변화"><polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="var(--c-routine)" stroke-width="2.5" stroke-linejoin="round"/>${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="var(--c-routine)"/>`).join('')}</svg>
    <p class="muted hsmall">${md(ws[0].date)} ${v[0]}${unit} → ${md(ws[ws.length - 1].date)} <b>${v[v.length - 1]}${unit}</b> (${diff > 0 ? '+' : ''}${Math.round(diff * 100) / 100}${unit}) · 가장 가벼울 때 ${lo}${unit}, 무거울 때 ${hi}${unit}</p>`;
}
function vPets() {
  petListen(); const L = petList(), mem = !!Store.member;
  const shareNote = petFam() ? `<p class="muted hsmall">👨‍👩‍👧 ${mem ? '가족과 함께 돌보는 중이에요. "했어요"·기록·사진·상담 부탁을 할 수 있어요.' : '가족방 가족과 함께 보고 기록해요.'}</p>` : '';
  if (mem && !L.length) return `<h1>반려동물</h1><p class="muted">${PFerr ? '아직 주인이 반려동물을 가족과 나누지 않았어요.' : petFam() ? '아직 등록된 반려동물이 없어요.' : '불러오는 중…'}</p>`;
  if (mem) petAdd = petEdit = false;
  if (!L.length || petAdd) return `<h1>반려동물</h1><p class="sub">함께 사는 친구들의 기념일, 돌봄, 건강 기록을 한곳에.</p>${petForm(null)}`;
  if (!petSel || !L.some(p => p.k === petSel)) petSel = L[0].k;
  const P = L.find(p => p.k === petSel), sp = PSP[P.sp] || PSP.etc, A = petAge(P.birth), W = petAge(P.adopt), H = humanAge(P.sp, A);
  const cards = L.map(p => { const sp2 = PSP[p.sp] || PSP.etc, a = petAnn(p)[0];
    return `<button class="pcard${p.k === petSel ? ' on' : ''}" data-act="pet_sel" data-k="${esc(p.k)}"><span class="pav">${p.photo ? petImg(p.photo) : sp2[1]}</span><span><b>${esc(p.name)}</b><small>${esc(p.breed || sp2[0])}${p.birth ? ' · ' + ageTx(petAge(p.birth)) : ''}</small>${a ? `<small>${a.ic} ${a.dd === 0 ? '오늘!' : 'D-' + a.dd}</small>` : ''}</span></button>`; }).join('') + (mem ? '' : `<button class="pcard add" data-act="pet_new">＋ 추가</button>`);
  const ann = petAnn(P);
  const head = `<section class="card phero"><div class="pbig">${P.photo ? petImg(P.photo) : `<span>${sp[1]}</span>`}${mem ? '' : `<label class="btn sm pphoto">사진${P.photo ? ' 바꾸기' : ' 넣기'}<input type="file" id="petPP" accept="image/*" hidden></label>`}</div>
    <div class="pinfo"><h2>${sp[1]} ${esc(P.name)}</h2><p class="muted">${esc([sp[0], P.breed, P.sex].filter(Boolean).join(' · '))}</p>
    <ul class="pfacts">${A ? `<li>🎂 ${md(P.birth).split(' ')[0].replace('.', '월 ') + '일'} 생 · <b>${ageTx(A)}</b>${H ? ` <small>(사람 나이로 약 ${H}살)</small>` : ''}</li>` : ''}${W ? `<li>🏡 ${P.adopt.slice(0, 4)}년 ${+P.adopt.slice(5, 7)}월 ${+P.adopt.slice(8)}일에 우리 집에 · 함께한 지 <b>${durTx(W)}</b> <small>(${W.d.toLocaleString('ko-KR')}일째)</small></li>` : ''}
    ${ann.map(a => `<li>${a.ic} 다음 ${a.nm}: ${+a.date.slice(5, 7)}월 ${+a.date.slice(8)}일 <b>${a.label}</b> · ${a.dd === 0 ? '<b>오늘!</b>' : 'D-' + a.dd}</li>`).join('')}</ul>
    ${P.note ? `<p class="hsmall">${esc(P.note)}</p>` : ''}${mem ? '' : '<div class="row2"><button class="btn sm" data-act="pet_edit">정보 고치기</button></div>'}</div></section>`;
  const tabs = [['care', '돌봄'], ['log', '기록'], ['health', '건강·몸무게'], ['album', '앨범'], ['tip', '나이별·돌봄 팁'], ['ai', '🩺 AI 상담']];
  const body = { care: petCareV, log: petLogV, health: petHealthV, album: petAlbumV, tip: petTipV, ai: petAiV }[petTab] || petCareV;
  return `<h1>반려동물</h1>${shareNote}<div class="pcards">${cards}</div>${petEdit ? petForm(P) : head}<div class="pills">${tabs.map(([k, n]) => `<button data-act="pet_tab" data-k="${k}" aria-pressed="${petTab === k}">${n}</button>`).join('')}</div>${body(P)}`;
}
function petForm(P) {
  const v = P || {}, sp = v.sp || 'cat';
  return `<section class="card"><h2>${P ? esc(P.name) + ' 정보 고치기' : '🐾 반려동물 추가'}</h2>
    <div class="row2"><input type="text" id="pfN" value="${esc(v.name || '')}" placeholder="이름" aria-label="이름"><select id="pfS" aria-label="종류">${Object.entries(PSP).map(([k, [n, e]]) => `<option value="${k}"${k === sp ? ' selected' : ''}>${e} ${n}</option>`).join('')}</select></div>
    <div class="row2" style="margin-top:6px"><input type="text" id="pfB" value="${esc(v.breed || '')}" placeholder="품종 (예: 먼치킨, 페닌슐라쿠터)" aria-label="품종"><select id="pfX" aria-label="성별"><option value="">성별</option>${['남아', '여아', '중성화 남아', '중성화 여아', '모름'].map(x => `<option${v.sex === x ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="row2" style="margin-top:6px"><label class="hfl" style="flex:1"><span>태어난 날 (모르면 비워 두기)</span><input type="date" id="pfD" value="${esc(v.birth || '')}"></label><label class="hfl" style="flex:1"><span>우리 집에 온 날</span><input type="date" id="pfA" value="${esc(v.adopt || '')}"></label></div>
    <textarea id="pfM" rows="2" placeholder="메모 (성격, 좋아하는 것, 다니는 병원, 사료 이름 등)" aria-label="메모" style="margin-top:6px">${esc(v.note || '')}</textarea>
    ${P ? '' : '<label class="muted hsmall" style="display:block;margin-top:6px"><input type="checkbox" id="pfC" checked> 종류에 맞는 돌봄 일정(발톱·백신·물갈이 등) 추천해서 넣기</label>'}
    <div class="row2" style="margin-top:8px"><button class="btn pri" data-act="pet_save" data-k="${P ? esc(P.k) : ''}">저장</button>${P || petList().length ? `<button class="btn" data-act="pet_cancel">취소</button>` : ''}${P ? `<button class="btn sm del" data-act="pet_del" data-k="${esc(P.k)}" style="margin-left:auto">이 친구 지우기</button>` : ''}</div></section>`;
}
function petCareV(P) {
  const cs = petCares(P.k).sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || petDueDD(a) - petDueDD(b));
  const st = c => { const dd = petDueDD(c); return c.off ? '<small class="muted">쉬는 중</small>' : !c.last ? '<small class="muted">처음 한 날 "했어요"를 누르면 시작됩니다</small>' : dd < 0 ? `<small class="pbad">${-dd}일 지남</small>` : dd === 0 ? '<small class="pbad">오늘</small>' : `<small class="muted">${dd}일 뒤 (${md(petDue(c))})</small>`; };
  return `<div class="grid"><section class="card"><h2>돌봄 일정</h2><p class="muted hsmall">"했어요"를 누르면 다음 날짜가 자동으로 정해지고, 때가 되면 홈 화면에 알려 드려요. 최근에 한 날을 알면 ⋯ 를 눌러 마지막 한 날을 적어 두세요.</p>
    ${cs.length ? `<ul class="pcare">${cs.map(c => `<li class="${!c.off && petDueDD(c) <= 0 ? 'due' : ''}"><span class="pci">${c.icon || '•'}</span><span class="tx"><b>${esc(c.title)}</b><small>${c.every}일마다${c.last ? ' · 마지막 ' + md(c.last) + (c.byn ? ' (' + esc(c.byn) + ')' : '') : ' · 아직 기록 없음'}</small>${st(c)}</span>${c.off ? '' : `<button class="btn sm${petDueDD(c) <= 0 ? ' pri' : ''}" data-act="pet_done" data-k="${esc(c.k)}">했어요</button>`}${Store.member ? '' : `<button class="btn sm" data-act="pet_cedit" data-k="${esc(c.k)}" aria-label="고치기">⋯</button>`}</li>`).join('')}</ul>` : Store.member ? '<p class="muted">아직 돌봄 일정이 없습니다.</p>' : `<p class="muted">아직 돌봄 일정이 없습니다.</p><button class="btn" data-act="pet_preset">${(PSP[P.sp] || PSP.etc)[0]} 추천 돌봄 넣기</button>`}
    ${Store.member ? '' : `<h3 style="margin-top:14px">돌봄 추가</h3><div class="row2"><input type="text" id="pcT" placeholder="예: 영양제, 귀 청소" aria-label="돌봄 이름"><input type="number" id="pcE" placeholder="며칠마다" inputmode="numeric" aria-label="며칠마다" style="max-width:110px"><button class="btn sm" data-act="pet_cadd">추가</button></div>
    ${cs.length ? `<button class="btn sm" data-act="pet_preset" style="margin-top:8px">빠진 추천 돌봄 더 넣기</button>` : ''}`}</section>
    ${petAddLog(P, true)}</div>`;
}
function petAddLog(P, short) {
  const u = (PSP[P.sp] || PSP.etc)[2];
  return `<section class="card"><h2>오늘 기록하기</h2>
    <div class="row2"><input type="date" id="plD" value="${today()}" aria-label="날짜"><select id="plT" aria-label="종류">${Object.entries(PTYPE).filter(([k]) => k !== 'care').map(([k, [e, n]]) => `<option value="${k}">${e} ${n}</option>`).join('')}</select></div>
    <div class="row2" style="margin-top:6px"><input type="text" id="plX" placeholder="내용 (예: 종합백신 3차, 사료 바꿈, 오늘 장난감에 푹 빠짐)" aria-label="내용"><input type="text" id="plW" inputmode="decimal" placeholder="몸무게 ${u}" aria-label="몸무게" style="max-width:110px"></div>
    <div class="row2" style="margin-top:6px;flex-wrap:wrap"><label class="btn sm">📷 사진<input type="file" id="petPh" accept="image/*" multiple hidden></label>${petPend.map(id => `<span class="ph">${petImg(id)}<button class="x" data-act="pet_unpend" data-k="${esc(id)}" aria-label="빼기">×</button></span>`).join('')}</div>
    <button class="btn pri" data-act="pet_log" style="margin-top:8px">기록하기</button>${short ? '' : ''}</section>`;
}
function petLogV(P) {
  const ls = petLogs(P.k).filter(l => petLogF === 'all' || l.type === petLogF), u = (PSP[P.sp] || PSP.etc)[2];
  return `<div class="grid">${petAddLog(P)}<section class="card"><h2>기록</h2><div class="pills">${[['all', '전체']].concat(Object.entries(PTYPE).map(([k, [e, n]]) => [k, e + ' ' + n])).map(([k, n]) => `<button data-act="pet_lf" data-k="${k}" aria-pressed="${petLogF === k}">${n}</button>`).join('')}</div>
    ${ls.length ? `<ul class="plog">${ls.slice(0, 60).map(l => `<li><span class="pld">${md(l.date)}</span><span class="tx"><b>${(PTYPE[l.type] || PTYPE.daily)[0]} ${esc(l.text || (PTYPE[l.type] || PTYPE.daily)[1])}</b>${+l.w || l.byn ? `<small>${+l.w ? `몸무게 ${l.w}${u}` : ''}${+l.w && l.byn ? ' · ' : ''}${l.byn ? '✍️ ' + esc(l.byn) : ''}</small>` : ''}${(l.photos || []).length ? `<span class="pgal">${l.photos.map(id => petImg(id)).join('')}</span>` : ''}</span>${petMine(l) ? `<button class="x" data-act="pet_ldel" data-k="${esc(l.k)}" aria-label="지우기">×</button>` : ''}</li>`).join('')}</ul>` : '<p class="muted">아직 기록이 없습니다.</p>'}</section></div>`;
}
function petHealthV(P) {
  const u = (PSP[P.sp] || PSP.etc)[2], ls = petLogs(P.k);
  const last = t => ls.find(l => l.type === t);
  const box = (t, n) => { const l = last(t); return `<li><span>${PTYPE[t][0]} ${n}</span><b>${l ? md(l.date) : '기록 없음'}</b><small>${l ? esc(l.text || '') : ''}</small></li>`; };
  return `<div class="grid"><section class="card"><h2>⚖️ 몸무게</h2>${petSpark(P.k, u)}
    <div class="row2" style="margin-top:6px"><input type="text" id="pwW" inputmode="decimal" placeholder="오늘 몸무게 (${u})" aria-label="몸무게"><button class="btn sm pri" data-act="pet_w">적기</button></div></section>
    <section class="card"><h2>🩺 최근 건강 기록</h2><ul class="phl">${box('vac', '예방접종')}${box('vet', '병원')}${box('med', '약·구충')}${box('groom', '목욕·미용')}</ul>
    <p class="muted hsmall">병원에 갈 때 이 화면을 보여 주면 좋아요. 기록 탭에서 종류별로 모아 볼 수 있습니다.</p></section></div>`;
}
function petAlbumV(P) {
  const ids = [P.photo, ...petLogs(P.k).flatMap(l => (l.photos || []))].filter(Boolean);
  return `<section class="card"><h2>📷 ${esc(P.name)} 앨범 (${ids.length})</h2>${ids.length ? `<div class="palbum">${ids.map(id => petImg(id)).join('')}</div>` : '<p class="muted">기록하기에서 사진을 넣으면 여기에 모입니다.</p>'}</section>`;
}

/* 나이별 돌봄: 먹이 · 관리 · 건강 (to: 이 나이(살) 전까지) */
const PSTAGE = {
  cat: [
    { to: 1, n: '아기 고양이 (1살 전)', food: ['키튼(아기 고양이) 사료를 하루 3~4번 나눠 주기', '6개월 뒤부터 하루 2~3번으로 줄이기', '물은 늘 깨끗하게'], care: ['장난감 놀이와 손길에 익숙해지게(사회화)', '발톱 깎기·양치·빗질을 어릴 때부터 연습', '5~6개월쯤 중성화 상담'], health: ['기초 예방접종 3번 + 광견병', '구충 시작', '몸무게가 꾸준히 느는지 매주 확인'] },
    { to: 7, n: '어른 고양이 (1~6살)', food: ['성묘 사료로 바꾸고 하루 정해진 양을 2번에 나눠 주기', '간식은 하루 먹는 양의 10% 안으로', '습식을 섞으면 물 섭취에 좋아요'], care: ['하루 10~15분씩 2번 놀아 주기(체중·스트레스 관리)', '양치 이틀에 한 번 이상', '먼치킨은 계단·디딤대로 점프 줄여 주기'], health: ['1년에 한 번 건강검진 + 추가 접종', '한 달에 한 번 몸무게 재기(늘거나 줄면 상담)', '외부·내부 기생충 예방 꾸준히'] },
    { to: 11, n: '중년 고양이 (7~10살)', food: ['7살 무렵 시니어 사료로 천천히 바꾸기 상담', '살이 찌기 쉬우니 양 조절', '물을 더 마시게 습식·급수기 활용'], care: ['놀이는 짧게 자주', '관절이 굳지 않게 가벼운 운동', '먼치킨은 관절 영양제 상담'], health: ['6개월~1년마다 검진 + <b>피검사(콩팥·갑상선)</b>', '치석·잇몸 검사', '물 많이 마심·소변 늘어남은 콩팥 신호일 수 있어요'] },
    { to: 15, n: '노령 고양이 (11~14살)', food: ['소화 잘되는 시니어·습식 위주', '조금씩 자주', '밥 양이 줄면 바로 상담'], care: ['낮은 화장실·푹신한 잠자리', '빗질을 자주(스스로 그루밍이 줄어요)', '추위 막아 주기'], health: ['<b>6개월마다 검진</b>(피검사·소변·혈압)', '몸무게를 2주에 한 번', '걸음걸이·점프 줄어듦은 관절 통증 신호'] },
    { to: 99, n: '초고령 고양이 (15살~)', food: ['좋아하는 습식으로 입맛 지키기', '물·영양 보충'], care: ['편하게 오갈 수 있게 집 꾸미기', '스트레스 줄이기'], health: ['3~6개월마다 검진', '작은 변화도 기록해 두고 상담'] }],
  dog: [
    { to: 1, n: '강아지 (1살 전)', food: ['퍼피 사료 하루 3~4번'], care: ['사회화·배변 훈련', '산책 연습'], health: ['기초 접종·광견병', '심장사상충 예방 시작'] },
    { to: 7, n: '어른 개 (1~6살)', food: ['성견 사료 하루 2번, 정해진 양'], care: ['날마다 산책', '양치'], health: ['1년에 한 번 검진·추가 접종', '심장사상충 매달'] },
    { to: 99, n: '노령견 (7살~)', food: ['시니어 사료 상담', '양 조절'], care: ['짧고 자주 산책', '미끄럼 방지'], health: ['6개월마다 검진·피검사', '관절·치아 살피기'] }],
  turtle: [
    { to: 1, n: '아기 거북 (1살 전)', food: ['<b>하루 한 번</b>, 5분 안에 먹을 만큼', '거북 사료 + 잎채소, 단백질 비중 높게', '칼슘(갑오징어뼈) 함께'], care: ['물 온도 26~28도로 따뜻하게', 'UVB와 일광욕 자리 꼭', '물이 금방 더러워지니 자주 갈기'], health: ['등껍질이 말랑하면 칼슘·UVB 부족 신호', '눈이 붓거나 안 먹으면 바로 상담'] },
    { to: 5, n: '어린 거북 (1~4살)', food: ['<b>이틀에 한 번</b> 사료', '잎채소·물풀은 날마다 넣어 두기(채식 비중을 점점 늘리기)'], care: ['크는 만큼 수조 넓히기', '여과기 성능 올리기', '일광욕 자리 30~35도'], health: ['한 달에 한 번 몸무게·등껍질 길이 재기', '등껍질 벗겨짐·흰 반점 살피기'] },
    { to: 999, n: '어른 거북 (5살~)', food: ['사료는 <b>일주일에 2~3번</b> 조금만', '<b>잎채소·물풀 위주(채식)</b>: 상추·청경채·케일·물배추 등', '칼슘은 늘 넣어 두기'], care: ['넓은 수조와 강한 여과기', 'UVB 램프 6개월마다 교체', '암컷은 무정란을 낳을 수 있어 흙·모래 산란 자리가 있으면 좋아요'], health: ['1년에 한 번 파충류 진료 병원 검진', '두 달에 한 번 몸무게 기록(줄면 상담)', '안 먹음·한쪽으로 기울어 뜸·콧물은 바로 상담'] }],
  etc: []
};
function petStage(P) {
  const st = PSTAGE[P.sp] || []; if (!st.length) return null;
  const A = petAge(P.birth) || petAge(P.adopt); if (!A) return null;
  const y = A.y + A.m / 12, i = st.findIndex(x => y < x.to);
  return { i, cur: st[i], next: st[i + 1], all: st, y, guess: !P.birth };
}
function petStageV(P) {
  const S0 = petStage(P); if (!S0) return '';
  const blk = (x, on) => `<div class="pstg${on ? ' on' : ''}"><h3>${on ? '📍 ' : ''}${x.n}</h3><div class="pstc"><div><b>🍽 먹이</b><ul>${x.food.map(t => `<li>${t}</li>`).join('')}</ul></div><div><b>🏠 관리</b><ul>${x.care.map(t => `<li>${t}</li>`).join('')}</ul></div><div><b>🩺 건강</b><ul>${x.health.map(t => `<li>${t}</li>`).join('')}</ul></div></div></div>`;
  const nx = S0.next, left = nx ? Math.max(0, Math.ceil((S0.cur.to - S0.y) * 12)) : 0;
  return `<section class="card" style="grid-column:1/-1"><h2>📅 나이별 돌봄 — 지금 ${esc(P.name)}는 <b>${S0.cur.n}</b></h2>
    ${S0.guess ? '<p class="muted hsmall">태어난 날을 몰라 우리 집에 온 날로 셈했어요. 실제 나이는 더 많을 수 있어요.</p>' : ''}
    ${blk(S0.cur, true)}
    ${nx ? `<p class="muted hsmall">약 ${left >= 12 ? Math.round(left / 12) + '년' : left + '개월'} 뒤부터는 <b>${nx.n}</b> 단계예요.</p><details><summary class="muted">다음 단계 미리 보기</summary>${blk(nx)}</details>` : ''}
    <details><summary class="muted">모든 나이 단계 보기</summary>${S0.all.map((x, i) => blk(x, i === S0.i)).join('')}</details></section>`;
}

/* 🩺 AI 상담: 증상(+사진)을 적으면 아이 정보와 최근 기록을 함께 Claude에게 묻기 */
const PEMG = {
  cat: ['소변을 못 보거나 화장실을 계속 들락거림 (특히 수컷)', '입을 벌리고 숨을 쉼·숨이 가쁨', '24시간 넘게 아무것도 안 먹음', '하루에 여러 번 토함·피가 섞인 토나 변', '뒷다리를 끌거나 갑자기 못 걸음', '경련·쓰러짐'],
  dog: ['숨이 가쁨·잇몸이 하얗거나 파람', '배가 부풀고 헛구역질', '경련·쓰러짐', '피가 섞인 토나 변'],
  turtle: ['입을 벌리고 숨을 쉼·코에서 거품', '물에서 한쪽으로 기울어 뜸', '눈이 부어 못 뜸', '등껍질이 말랑하거나 피·고름', '2주 넘게 전혀 안 먹음(겨울철 제외 상담)'],
  etc: ['숨쉬기 힘들어함', '전혀 먹지 않음', '피가 보임']
};
const petQs = pk => Object.entries(PS() || {}).filter(([k, v]) => k.startsWith('q_') && v.pid === pk).map(([k, v]) => ({ k, ...v })).sort((a, b) => (b.at || 0) - (a.at || 0));
function mdLite(t) {
  const inl = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const L = []; let cur = null;
  for (const raw of String(t || '').split('\n')) {
    const l = raw.trimEnd(), m = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/), h = l.match(/^#{1,4}\s+(.*)$/);
    const tag = m ? (/^\s*\d/.test(l) ? 'ol' : 'ul') : null;
    if (tag) { if (!cur || cur.t !== tag) { cur = { t: tag, it: [] }; L.push(cur); } cur.it.push(inl(m[1])); continue; }
    cur = null;
    if (h) L.push(`<h3>${inl(h[1])}</h3>`); else if (l.trim() && !/^-{3,}$/.test(l.trim())) L.push(`<p>${inl(l)}</p>`);
  }
  return L.map(x => typeof x === 'string' ? x : `<${x.t}>${x.it.map(i => `<li>${i}</li>`).join('')}</${x.t}>`).join('');
}
function petProfileTx(P) {
  const sp = (PSP[P.sp] || PSP.etc)[0], A = petAge(P.birth), G = petAge(P.adopt), u = (PSP[P.sp] || PSP.etc)[2];
  const ws = petLogs(P.k).filter(l => +l.w > 0).slice(0, 6).map(l => `${l.date} ${l.w}${u}`);
  const lg = petLogs(P.k).filter(l => l.text).slice(0, 12).map(l => `${l.date} [${(PTYPE[l.type] || PTYPE.daily)[1]}] ${l.text}`);
  const cs = petCares(P.k).filter(c => c.last).map(c => `${c.title}: 마지막 ${c.last}`);
  const st = petStage(P);
  return [`- 종류: ${sp}${P.breed ? ' / 품종: ' + P.breed : ''}`, `- 성별: ${P.sex || '모름'}`,
    `- 나이: ${A ? ageTx(A) + ` (생일 ${P.birth})` : '태어난 날 모름' + (G ? `, 우리 집에 온 지 ${durTx(G)} (${P.adopt})` : '')}`,
    st ? `- 나이 단계: ${st.cur.n}` : '', P.note ? `- 메모: ${P.note}` : '',
    ws.length ? `- 최근 몸무게: ${ws.join(', ')}` : '', cs.length ? `- 돌봄 기록: ${cs.join(' / ')}` : '',
    lg.length ? `- 최근 기록:\n${lg.map(x => '  ' + x).join('\n')}` : ''].filter(Boolean).join('\n');
}
async function petAsk(qk) {
  const RQ = qk ? PS()[qk] : null, pk = RQ ? RQ.pid : petSel;
  const P = PS()[pk] && { k: pk, ...PS()[pk] }, q = RQ ? (RQ.q || '') : val('paQ'), phs = RQ ? (RQ.photos || []) : petAiPh;
  if (!P) return; if (!RQ && !q && !petAiPh.length) { $('paQ') && $('paQ').focus(); return; }
  const key = localStorage.getItem('myportal-ak');
  if (!key) { toast('더보기 → Claude 연결에 API 키를 먼저 넣어 주세요'); return; }
  if (!RQ) petAiQ = q; const withLog = RQ || !$('paL') || $('paL').checked;
  const prof = withLog ? petProfileTx(P) : petProfileTx({ ...P, k: '__none__' });
  const sys = `너는 반려동물을 오래 진료해 본 수의사처럼, 초보 보호자를 따뜻하고 쉽게 돕는 상담사야. 한국어로, 어려운 의학 용어는 쉬운 말로 풀어서 답해.
진단을 내리는 것이 아니라 보호자가 무엇을 살피고 언제 병원에 가야 하는지 판단하도록 돕는 것이 목적이야. 사진이 있으면 사진에서 보이는 것을 먼저 짧게 말해 줘.
아래 형식으로 답해:
## 🚦 지금 판단
🔴 바로 병원(오늘 안) / 🟡 1~2일 지켜보며 병원 예약 / 🟢 집에서 돌보며 지켜보기 중 하나를 골라 첫 줄에 쓰고, 이유를 한두 문장으로.
## 🔍 생각해 볼 수 있는 원인
가능성이 높은 순서로 2~4가지, 각각 한 줄 설명.
## 🏠 집에서 해 줄 것
## ⚠️ 이러면 바로 병원에 가세요
## 🩺 병원에 갈 때 챙길 것·물어볼 것
## ❓ 더 알려 주시면 좋은 것
정보가 부족하면 보호자에게 확인할 질문을 2~3개 적어 줘.
이 동물의 종·품종·나이 특성(예: 먼치킨의 관절, 고양이 수컷의 요로 막힘, 수생 거북의 UVB·칼슘·수질)을 꼭 고려해.`;
  const content = [];
  for (const id of phs) { await petPhotoLoad(id); const d = PH[id]; if (/^data:image\/(\w+);base64,/.test(d || '')) content.push({ type: 'image', source: { type: 'base64', media_type: d.slice(5, d.indexOf(';')), data: d.slice(d.indexOf(',') + 1) } }); }
  content.push({ type: 'text', text: `[우리 아이 정보]\n이름: ${P.name}\n${prof}\n\n[오늘 날짜] ${today()}\n\n[${RQ && RQ.byn ? '가족(' + RQ.byn + ')이' : '보호자가'} 적은 증상·질문]\n${q || '(사진을 봐 주세요)'}` });
  pdfBusy = `Claude가 ${P.name}의 상태를 살펴보는 중… (30초~1분)`; render();
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-opus-5-5', max_tokens: 16000, fallbacks: 'default', system: sys, messages: [{ role: 'user', content }] })
    });
    const j = await r.json();
    if (!r.ok) throw new Error((j.error && j.error.message) || r.status);
    if (j.stop_reason === 'refusal') throw new Error('Claude가 이 질문에 답하지 않았습니다');
    const a = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    if (!a) throw new Error('답이 비어 있습니다');
    const lv = /🔴/.test(a.split('\n').slice(0, 4).join('')) ? 'r' : /🟡/.test(a.split('\n').slice(0, 4).join('')) ? 'y' : /🟢/.test(a.split('\n').slice(0, 4).join('')) ? 'g' : '';
    if (RQ) pPut(qk, { ...RQ, a, lv, pend: false, ans: Date.now() });
    else { pPut('q_' + uid(), { pid: P.k, date: today(), q, a, lv, photos: petAiPh.slice(), at: Date.now(), ...petBy() }); petAiPh = []; petAiQ = ''; }
    toast('답을 받았습니다');
  } catch (e) { toast('Claude 연결 실패: ' + e.message); }
  pdfBusy = ''; render();
}
function petAiV(P) {
  const hasKey = !!localStorage.getItem('myportal-ak'), qs = petQs(P.k), em = PEMG[P.sp] || PEMG.etc;
  const LV = { r: '🔴 바로 병원', y: '🟡 지켜보며 예약', g: '🟢 집에서 돌봄' };
  const mem = !!Store.member, wait = x => !x.a;
  const one = (x, open) => `<details class="pqa${wait(x) ? ' pend' : ''}"${open ? ' open' : ''}><summary><b>${md(x.date)}</b> ${wait(x) ? '<span class="plv y">⏳ 답 기다리는 중</span> ' : ''}${x.byn ? `<small class="muted">${esc(x.byn)}</small> ` : ''}${x.lv ? `<span class="plv ${x.lv}">${LV[x.lv]}</span> ` : ''}${esc((x.q || '사진 상담').slice(0, 40))}${(x.q || '').length > 40 ? '…' : ''}</summary>
    ${x.q ? `<p class="pqq">${md2(x.q)}</p>` : ''}${(x.photos || []).length ? `<span class="pgal">${x.photos.map(id => petImg(id)).join('')}</span>` : ''}
    ${wait(x) ? (mem ? '<p class="muted hsmall">주인이 Claude에게 물어보면 여기에 답이 나와요.</p>' : `<button class="btn pri sm" data-act="pet_qans" data-k="${esc(x.k)}"${hasKey ? '' : ' disabled'}>🩺 Claude에게 묻기</button>`)
      : `<div class="pans">${mdLite(x.a)}</div>`}<div class="row2">${wait(x) ? '' : `<button class="btn sm" data-act="pet_qcopy" data-k="${esc(x.k)}">📋 복사 (병원에 보여 주기)</button>${mem ? '' : `<button class="btn sm" data-act="pet_qlog" data-k="${esc(x.k)}">📝 건강 기록에 남기기</button>`}`}${petMine(x) ? `<button class="btn sm del" data-act="pet_qdel" data-k="${esc(x.k)}" style="margin-left:auto">지우기</button>` : ''}</div></details>`;
  return `<div class="grid"><section class="card"><h2>🩺 ${esc(P.name)} 증상 ${mem ? '상담 부탁하기' : 'AI에게 묻기'}</h2>
    ${mem ? '<p class="hsmall">증상과 사진을 올리면 주인이 Claude에게 물어보고, 답을 여기서 함께 볼 수 있어요.</p>' : hasKey ? '' : '<p class="pbad hsmall">먼저 <b>더보기 → Claude 연결</b>에 API 키를 넣어 주세요.</p>'}
    <p class="muted hsmall">언제부터, 얼마나 자주, 먹는 것·화장실·기운은 어떤지 적어 주면 더 정확해요.${mem ? '' : ` ${esc(P.name)}의 종류·품종·나이·성별·몸무게·최근 기록은 자동으로 함께 보냅니다.`}</p>
    <textarea id="paQ" rows="5" placeholder="예: 어제 저녁부터 밥을 반만 먹고, 오늘 아침에 노란 물을 한 번 토했어요. 화장실은 평소처럼 갔고 기운은 조금 없어 보여요." aria-label="증상">${esc(petAiQ)}</textarea>
    <div class="row2" style="margin-top:6px;flex-wrap:wrap"><label class="btn sm">📷 사진 붙이기 (4장까지)<input type="file" id="petAiF" accept="image/*" multiple hidden></label>${petAiPh.map(id => `<span class="ph">${petImg(id)}<button class="x" data-act="pet_aiun" data-k="${esc(id)}" aria-label="빼기">×</button></span>`).join('')}</div>
    ${mem ? `<button class="btn pri" data-act="pet_qreq" style="margin-top:8px">🙏 주인에게 상담 부탁하기</button>` : `<label class="muted hsmall" style="display:block;margin-top:6px"><input type="checkbox" id="paL" checked> 몸무게·최근 기록도 함께 보내기</label>
    <button class="btn pri" data-act="pet_ask" style="margin-top:8px"${hasKey ? '' : ' disabled'}>Claude에게 물어보기</button>`}
    <p class="muted hsmall" style="margin-top:8px">AI 답은 참고용이에요. 진단과 치료는 꼭 동물병원에서 받아 주세요.</p></section>
    <section class="card"><h2>🚨 이럴 땐 묻지 말고 바로 병원</h2><ul class="pemg">${em.map(x => `<li>${x}</li>`).join('')}</ul><p class="muted hsmall">밤이나 휴일에는 가까운 24시 동물병원을 미리 알아 두세요.${P.sp === 'turtle' ? ' 거북은 <b>파충류(특수동물) 진료</b>를 하는 병원이어야 해요.' : ''}</p></section>
    <section class="card" style="grid-column:1/-1"><h2>상담 기록 ${qs.filter(wait).length && !mem ? `<span class="plv y">부탁 ${qs.filter(wait).length}건</span> ` : ''}${qs.length ? `<small class="muted">${qs.length}건</small>` : ''}</h2>${qs.length ? qs.map((x, i) => one(x, i === 0)).join('') : '<p class="muted">아직 상담한 기록이 없습니다.</p>'}</section></div>`;
}
function petTipV(P) {
  const t = (PTIPS[P.sp] || []).slice(), mk = /먼치킨|munchkin/i.test(P.breed || ''), ck = /쿠터|슈터|cooter/i.test(P.breed || '');
  return `<div class="grid">${petStageV(P)}${ck ? `<section class="card"><h2>🐢 페닌슐라쿠터 돌봄</h2><ul class="hrules">${PTIPS.cooter.map(x => `<li>${x}</li>`).join('')}</ul></section>` : ''}${mk ? `<section class="card"><h2>🐾 먼치킨 돌봄</h2><ul class="hrules">${PTIPS.munchkin.map(x => `<li>${x}</li>`).join('')}</ul></section>` : ''}
    <section class="card"><h2>${(PSP[P.sp] || PSP.etc)[1]} ${(PSP[P.sp] || PSP.etc)[0]} 돌봄 팁</h2>${t.length ? `<ul class="hrules">${t.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="muted">메모에 돌봄 방법을 적어 두세요.</p>'}
    <p class="muted hsmall">일반적인 안내입니다. 아프거나 이상하면 동물병원 수의사와 상의하세요.</p></section></div>`;
}
const pnum = id => { const v = String(val(id)).replace(/[^0-9.]/g, ''); return v ? Math.round(parseFloat(v) * 100) / 100 : 0; };
async function petAction(a, id, k, b) {
  if (Store.member && /^pet_(new|edit|save|del|preset|cadd|cedit|ask|qans|qlog)$/.test(a)) { toast('이건 주인만 할 수 있어요'); return true; }
  switch (a) {
    case 'pet_sel': petSel = k; petEdit = false; petPend = []; render(); return true;
    case 'pet_tab': petTab = k; render(); return true;
    case 'pet_lf': petLogF = k; render(); return true;
    case 'pet_new': petAdd = true; petEdit = false; render(); return true;
    case 'pet_edit': petEdit = true; render(); return true;
    case 'pet_cancel': petAdd = false; petEdit = false; render(); return true;
    case 'pet_save': {
      const n = val('pfN'); if (!n) { $('pfN').focus(); return true; }
      const d = { name: n, sp: val('pfS') || 'cat', breed: val('pfB'), sex: val('pfX'), birth: val('pfD'), adopt: val('pfA'), note: val('pfM') };
      if (k) { pPut(k, { ...PS()[k], ...d }); petEdit = false; toast('저장했습니다'); return true; }
      const pk = 'p_' + uid(), pre = $('pfC') && $('pfC').checked;
      pPut(pk, { ...d, order: petList().length, at: Date.now() });
      if (pre) (PCARE[d.sp] || []).forEach(([ic, t, e]) => pPut('c_' + uid(), { pid: pk, icon: ic, title: t, every: e, last: '', at: Date.now() }));
      petSel = pk; petAdd = false; petTab = 'care'; toast(n + ' 추가했습니다 🐾'); render(); return true; }
    case 'pet_del': { const P = PS()[k]; if (!P || !confirm(P.name + '의 정보와 기록을 모두 지울까요?')) return true;
      Object.entries(PS()).filter(([x, v]) => x === k || v.pid === k).forEach(([x, v]) => { (v.photos || []).forEach(petPhotoDel); if (v.photo) petPhotoDel(v.photo); pDel(x); });
      petSel = null; petEdit = false; toast('지웠습니다'); return true; }
    case 'pet_preset': { const P = PS()[petSel], have = new Set(petCares(petSel).map(c => c.title)); let n = 0;
      (PCARE[P.sp] || []).forEach(([ic, t, e]) => { if (!have.has(t)) { pPut('c_' + uid(), { pid: petSel, icon: ic, title: t, every: e, last: '', at: Date.now() }); n++; } });
      toast(n ? n + '가지를 넣었습니다' : '추천 돌봄이 모두 들어 있습니다'); return true; }
    case 'pet_cadd': { const t = val('pcT'), e = Math.max(1, Math.round(pnum('pcE'))); if (!t) { $('pcT').focus(); return true; } if (!pnum('pcE')) { $('pcE').focus(); return true; }
      pPut('c_' + uid(), { pid: petSel, icon: '📌', title: t, every: e, last: '', at: Date.now() }); toast('돌봄을 추가했습니다'); return true; }
    case 'pet_done': { const c = PS()[k], W = petBy(); pPut(k, { ...c, last: today(), byn: W.byn, at: Date.now() }); const lk = 'l_' + uid();
      pPut(lk, { pid: c.pid, date: today(), type: 'care', text: c.title, at: Date.now(), ...W });
      toast(`${c.title} 했어요 · 다음은 ${md(addDays(today(), c.every))}`, () => { pPut(k, { ...c }); pDel(lk); }); return true; }
    case 'pet_cedit': { const c = PS()[k], e = prompt(`"${c.title}" 며칠마다 할까요?\n(0을 넣으면 잠시 쉬기, 비우면 지우기)`, c.off ? 0 : c.every); if (e === null) return true;
      if (e.trim() === '') { if (confirm('이 돌봄을 지울까요?')) pDel(k); return true; }
      const n = Math.round(+e); if (isNaN(n)) return true;
      const l = prompt('마지막으로 한 날 (예: 2026-12-01, 비우면 그대로)', c.last || ''); 
      pPut(k, { ...c, every: n > 0 ? n : c.every, off: n <= 0, last: l && /^\d{4}-\d{2}-\d{2}$/.test(l.trim()) ? l.trim() : c.last }); return true; }
    case 'pet_log': { const t = val('plT') || 'daily', x = val('plX'), w = pnum('plW'); if (!x && !w && !petPend.length) { $('plX').focus(); return true; }
      pPut('l_' + uid(), { pid: petSel, date: val('plD') || today(), type: w && t === 'daily' && !x ? 'weight' : t, text: x, w: w || 0, photos: petPend.slice(), at: Date.now(), ...petBy() });
      if (w && t !== 'weight' && t !== 'daily') {} petPend = []; toast('기록했습니다'); return true; }
    case 'pet_w': { const w = pnum('pwW'); if (!w) { $('pwW').focus(); return true; } pPut('l_' + uid(), { pid: petSel, date: today(), type: 'weight', text: '', w, at: Date.now(), ...petBy() }); toast('몸무게를 적었습니다'); return true; }
    case 'pet_ldel': { const l = PS()[k]; if (!petMine(l)) { toast('내가 쓴 기록만 지울 수 있어요'); return true; } if (!confirm('이 기록을 지울까요?')) return true; (l.photos || []).forEach(petPhotoDel); pDel(k); return true; }
    case 'pet_ask': petAsk(); return true;
    case 'pet_qans': petAsk(k); return true;
    case 'pet_qreq': { const q = val('paQ'); if (!q && !petAiPh.length) { $('paQ').focus(); return true; }
      pPut('q_' + uid(), { pid: petSel, date: today(), q, photos: petAiPh.slice(), pend: true, at: Date.now(), ...petBy() }); petAiPh = []; petAiQ = ''; toast('주인에게 상담을 부탁했어요'); return true; }
    case 'pet_aiun': petPhotoDel(k); petAiPh = petAiPh.filter(x => x !== k); petAiQ = val('paQ'); render(); return true;
    case 'pet_qcopy': { const x = PS()[k], P = PS()[x.pid] || {}; copy(`[${P.name || ''} 증상 상담 ${x.date}]\n${x.q || ''}\n\n${x.a || ''}`); return true; }
    case 'pet_qlog': { const x = PS()[k]; pPut('l_' + uid(), { pid: x.pid, date: x.date, type: 'vet', text: '증상: ' + (x.q || '사진 상담').slice(0, 80) + (x.lv ? ' → ' + { r: '바로 병원 권함', y: '지켜보며 병원 예약', g: '집에서 돌봄' }[x.lv] : ''), w: 0, photos: [], at: Date.now(), ...petBy() }); toast('기록 탭에 남겼습니다'); return true; }
    case 'pet_qdel': { const x = PS()[k]; if (!petMine(x)) return true; if (!confirm('이 상담 기록을 지울까요?')) return true; (x.photos || []).forEach(petPhotoDel); pDel(k); return true; }
    case 'pet_unpend': petPhotoDel(k); petPend = petPend.filter(x => x !== k); render(); return true;
  }
  return false;
}
document.addEventListener('change', e => { if (e.target.id === 'fWk') { faithWk = e.target.value === curWeekId() ? null : e.target.value; e.target.blur(); render(); } });
document.addEventListener('change', async e => {
  const id = e.target.id; if ((id !== 'petPh' && id !== 'petPP' && id !== 'petAiF') || !e.target.files.length) return;
  if (id === 'petAiF') petAiQ = val('paQ');
  try {
    toast('사진을 줄이는 중…');
    for (const f of [...e.target.files].slice(0, 6)) {
      const pid = await petPhotoSave(await shrink(f));
      if (id === 'petPP') { if (Store.member) break; const P = PS()[petSel], old = P.photo; pPut(petSel, { ...P, photo: pid }); if (old) petPhotoDel(old); break; }
      if (id === 'petAiF') { petAiPh.push(pid); if (petAiPh.length >= 4) break; continue; }
      petPend.push(pid);
    }
    toast('사진을 넣었습니다'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); render();
  } catch (er) { toast('사진을 넣지 못했습니다: ' + (er.message || er)); }
  e.target.value = '';
});

/* ───────── 동작 ───────── */
const val = id => ($(id) ? $(id).value.trim() : '');
document.addEventListener('click', async e => {
  const g = e.target.closest('[data-go]'); if (g) { location.hash = '#' + g.dataset.go; return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id, k = b.dataset.k;
  if (/^fam/.test(a) && await famAction(a, id, k, b)) return;
  if (/^wo/.test(a) && await woAction(a, k, b)) return;
  if (/^h_/.test(a) && await hAction(a, id, k, b)) return;
  if (/^pet_/.test(a) && await petAction(a, id, k, b)) return;
  switch (a) {
    case 'login': login(); break;
    case 'logout': { const u = firebase.auth().currentUser; if (u && u.isAnonymous && !confirm('이름으로 들어온 경우, 로그아웃하면 다시 들어가기 요청을 하고 승인을 받아야 합니다. 로그아웃할까요?')) break; firebase.auth().signOut(); break; }
    case 'anonlogin': anonLogin(); break;
    case 'routine': { const dm = { ...doneMap(today()) }; if (b.checked) dm[id] = true; else delete dm[id]; put('checks', today(), { done: dm }); break; }
    case 'todo': { const x = S.todos[id]; put('todos', id, { ...x, done: b.checked, doneAt: b.checked ? Date.now() : null }); break; }
    case 'star': { const x = S.todos[id]; put('todos', id, { ...x, star: !x.star }); break; }
    case 'deltodo': { const o = S.todos[id]; del('todos', id); toast('삭제했습니다', () => put('todos', id, o)); break; }
    case 'addtodo': addTodo('tTitle', val('tCat'), val('tDue')); break;
    case 'tcat': todoCat = k; render(); break;
    case 'tstate': todoState = k; render(); break;
    case 'rday': b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); break;
    case 'addroutine': { const t = val('rTitle'); if (!t) { $('rTitle').focus(); break; } const days = [...document.querySelectorAll('#rDays [aria-pressed=true]')].map(x => +x.dataset.k); if (!days.length) { toast('요일을 골라 주세요'); break; } put('routines', uid(), { time: val('rTime') || '00:00', title: t, days, created: Date.now() }); break; }
    case 'delroutine': { const o = S.routines[id]; del('routines', id); toast('루틴을 지웠습니다', () => put('routines', id, o)); break; }
    case 'preset': { const have = new Set(Object.values(S.routines).map(r => r.title)); let n = 0; PRESET.filter(p => !isMem() || !/중국어/.test(p[1])).forEach(([t, ti, d]) => { if (!have.has(ti)) { put('routines', uid(), { time: t, title: ti, days: d, created: Date.now() }); n++; } }); toast(n ? `추천 루틴 ${n}개를 넣었습니다` : '이미 들어 있습니다'); break; }
    case 'sub': studySub = k; studyLesson = null; render(); break;
    case 'lesson': studyLesson = id; render(); break;
    case 'rdone': put('checks', today(), { done: { ...doneMap(today()), [id]: true } }); toast('잘하셨습니다', () => { const dm = { ...doneMap(today()) }; delete dm[id]; put('checks', today(), { done: dm }); }); break;
    case 'tdone': { const x = S.todos[id]; put('todos', id, { ...x, done: true, doneAt: Date.now() }); toast('완료했습니다', () => put('todos', id, { ...x })); break; }
    case 'openlesson': studySub = b.dataset.sub; studyLesson = id; location.hash = '#study'; break;
    case 'done': { const on = !lessonDone(id); put('progress', id, { done: on, date: today() }); if (on) { logStudy(studySub); toast('완료! 다음 과로 넘어갑니다'); studyLesson = null; } break; }
    case 'say': Speech.say(b.dataset.t, b.dataset.l, 1); break;
    case 'slow': Speech.say(b.dataset.t, b.dataset.l, 0.6); break;
    case 'shadow': shadow(b.dataset.t, b.dataset.l, b.dataset.o); break;
    case 'rec': Speech.record(id, b); break;
    case 'play': Speech.play(id); break;
    case 'tocards': { const L = SUB[studySub].lessons.find(l => l.id === studyLesson); const n = addCards(studySub, (L.phrases || []).concat(L.words || [])); toast(n ? `복습 카드 ${n}장을 담았습니다` : '이미 담겨 있습니다'); break; }
    case 'tutor': copy(tutorPrompt()); break;
    case 'lask': case 'ltpl': { const L = SUB[studySub].lessons.find(l => l.id === studyLesson); copy(a === 'lask' ? L.ask : L.tpl); break; }
    case 'tutorset': copy(TUTOR_SUBJECT[b.dataset.sub] + '\n' + TUTOR_COMMON); break;
    case 'paste': {
      const r = parseResult($('paste').value); if (!r) { toast('#수업 으로 시작하는 결과를 붙여 넣어 주세요'); break; }
      const nid = uid(); put('notes', nid, { sub: r.sub, date: r.date, lesson: r.lesson, good: r.good, weak: r.weak, next: r.next, created: Date.now() });
      const n = addCards(r.sub, r.words); logStudy(r.sub); $('paste').value = ''; render();
      toast(`진도 저장${n ? ` · 새 단어 ${n}장 복습 카드로` : ''}`, () => del('notes', nid)); break;
    }
    case 'delnote': { const o = S.notes[id]; del('notes', id); toast('삭제했습니다', () => put('notes', id, o)); break; }
    case 'revsub': revSub = k; revShow = false; render(); break;
    case 'revlisten': revListen = !revListen; revShow = false; render(); autoListen(); break;
    case 'reveal': revShow = true; render(); break;
    case 'again': case 'know': grade(id, a === 'know'); break;
    case 'pwset': { const p1 = $('pw1').value, p2 = $('pw2').value; if (p1.length < 8) { toast('8자 이상으로 정해 주세요'); break; } if (p1 !== p2) { toast('두 번 입력한 비밀문구가 다릅니다'); break; } await Crypt.setup(p1, $('pwRem').checked); toast('비밀문구를 만들었습니다'); render(); break; }
    case 'unlock': { if (await Crypt.unlock($('pw').value, $('pwRem').checked)) { await decAll(); await decPrayer(); render(); } else toast('비밀문구가 맞지 않습니다'); break; }
    case 'lock': Crypt.forget(); toast('잠갔습니다'); render(); break;
    case 'dprev': await flushDiary(); sel = addDays(sel, -1); render(); break;
    case 'dnext': await flushDiary(); sel = addDays(sel, 1); render(); break;
    case 'dtoday': await flushDiary(); sel = today(); render(); break;
    case 'dgo': e.preventDefault(); await flushDiary(); sel = k; render(); window.scrollTo(0, 0); break;
    case 'mood': { const cur = dPend && dPend.date === sel ? dPend.mood : (S.diary[sel] || {}).mood; queueDiary({ mood: cur === +k ? 0 : +k, text: $('dText').value }); document.querySelectorAll('.moods button').forEach(x => x.setAttribute('aria-pressed', x === b && cur !== +k)); break; }
    case 'addbook': { const t = val('bTitle'); if (!t) { $('bTitle').focus(); break; } const nid = uid(); put('books', nid, { title: t, author: val('bAuthor'), pages: +val('bPages') || 0, status: 'reading', created: Date.now(), finished: '' }); bookSel = nid; render(); break; }
    case 'book': bookSel = id; render(); break;
    case 'bstar': bookReviewSave({ stars: (S.books[bookSel].review || {}).stars === +k ? 0 : +k }); break;
    case 'btpl': { const t = $('bReview'); if (t && !t.value.trim()) { t.value = BTPL; t.focus(); } break; }
    case 'brsave': bMode = { k: bookSel, read: true }; bookReviewSave({}); toast('독후감을 저장했습니다'); break;
    case 'phview': phView(id); break;
    case 'phdel': phRemove(id, k); break;
    case 'phins': phIns(id, k); break;
    case 'txhd': { if (k === 'dText' && document.activeElement !== $(k)) { await flushDiary(); await new Promise(r => setTimeout(r, 80)); }
      const ta = $(k); if (!ta) break; const v = ta.value, pos = document.activeElement === ta ? ta.selectionStart : phCaret[k] != null ? Math.min(phCaret[k], v.length) : v.length;
      const ls = v.lastIndexOf('\n', pos - 1) + 1, le = v.indexOf('\n', pos), lineEnd = le < 0 ? v.length : le, line = v.slice(ls, lineEnd);
      let nv, np;
      if (line.trim() && !/^■/.test(line) && pos === lineEnd) { nv = v.slice(0, pos) + '\n■ ' + v.slice(pos); np = pos + 3; }
      else if (!/^■/.test(line)) { nv = v.slice(0, ls) + '■ ' + v.slice(ls); np = pos + 2; }
      else { nv = v; np = pos; }
      ta.value = nv; ta.focus(); ta.setSelectionRange(np, np); phCaret[k] = np;
      if (k === 'dText') queueDiary({ text: nv }); else bookReviewSave({}, true); break; }
    case 'dtpl': { const ta = $('dText'); if (ta && !ta.value.trim()) { ta.value = '■ 오늘 있었던 일\n\n\n■ 감사한 일\n\n\n■ 내일 다짐\n'; ta.focus(); ta.setSelectionRange(11, 11); queueDiary({ text: ta.value }); } break; }
    case 'bread': if (!bMode.read) bookReviewSave({}, true); bMode = { k: bookSel, read: !bMode.read }; render(); break;
    case 'dread': await flushDiary(); dMode = { k: sel, read: !dReadOf() }; render(); break;
    case 'ddel': { await flushDiary(); const o = S.diary[sel] || {}, n = (o.photos || []).length;
      if (!confirm(md(sel) + ' 일기를 지울까요?' + (n ? '\n사진 ' + n + '장도 함께 지워집니다.' : '') + '\n지운 일기는 되돌릴 수 없습니다.')) break;
      clearTimeout(dTimer); dPend = null; (o.photos || []).forEach(photoDel); delete DEC[sel]; if (S.diary[sel]) del('diary', sel); dMode = { k: sel, read: false }; render(); toast('일기를 지웠습니다'); break; }
    case 'addread': { const to = +val('eTo') || 0, note = val('eNote'); if (!to && !note) { $('eNote').focus(); break; } const bk = S.books[bookSel]; put('reads', uid(), { book: bookSel, date: val('eDate') || today(), to, note, created: Date.now() }); if (bk.pages && to >= bk.pages && bk.status !== 'done') { put('books', bookSel, { ...bk, status: 'done', finished: today() }); toast('완독을 축하합니다'); } break; }
    case 'delread': { const o = S.reads[id]; del('reads', id); toast('삭제했습니다', () => put('reads', id, o)); break; }
    case 'delbook': { const bid = bookSel, o = S.books[bid], rs = Object.entries(S.reads).filter(([, r]) => r.book === bid), phs = o.photos || [];
      if (!confirm(`"${o.title}"을(를) 지울까요?\n읽은 기록 ${rs.length}개와 독후감${phs.length ? ', 사진 ' + phs.length + '장' : ''}도 함께 지워집니다.`)) break;
      del('books', bid); rs.forEach(([r]) => del('reads', r)); phs.forEach(photoDel); bookSel = null; render();
      if (phs.length) toast('책을 지웠습니다'); else toast('책을 지웠습니다', () => { put('books', bid, o); rs.forEach(([r, v]) => put('reads', r, v)); }); break; }
    case 'fgo': faithTab = k; if (k === 'hw') hwDay = todayHwDay(); location.hash = '#faith'; render(); break;
    case 'ftab': faithTab = k; render(); break;
    case 'fwknow': faithWk = null; render(); break;
    case 'hwday': hwDay = k; render(); break;
    case 'hwgo': faithTab = 'hw'; hwDay = k; render(); break;
    case 'hwshow': hwShow[k] = !hwShow[k]; render(); break;
    case 'hwmark': { const h = HW(), id = h.date, mk = { ...(h.mark || {}), [k]: b.dataset.v }; put('hw', id, { ...h, mark: mk });
      if (b.dataset.v === 'again') { const [d, i] = k.split('-'), q = h.days[d].qs[+i]; const n = addCards('bible', [[q.q, (q.verses || []).map(v => v.ref).join(', '), '', q.sum || '']]); if (n) toast('복습 카드에 담았습니다'); } break; }
    case 'hwdone': { const h = HW(), on = !hwDone(h, hwDay); document.querySelectorAll('textarea[id^="my-"]').forEach(t => { h.mine = { ...(h.mine || {}), [t.id.slice(3)]: t.value }; }); put('hw', h.date, { ...h, done: { ...(h.done || {}), [hwDay]: on } }); hwToFam(h.date, filled(h.mine), { [hwDay]: on }); if (on) toast(Fam.weeks[h.date] && famMineOk() ? '오늘 숙제를 마쳤습니다 · 가족방에도 제출했습니다' : '오늘 숙제를 마쳤습니다'); break; }
    case 'hwcopy': copy(hwPrompt(k)); break;
    case 'copyt': copy(b.dataset.t); break;
    case 'askc': askClaude(k); break;
    case 'anssave': { const a = parseAnswers($('ansPaste').value); if (!a) { toast('### 주일 (…) 처럼 요일이 있는 답을 붙여 넣어 주세요'); break; } if (!Object.values(a.days).some(d => d.qs.length)) { toast('요일은 찾았지만 질문을 못 찾았습니다. 제미나이 답 아래의 "복사" 버튼으로 복사해 넣어 주세요'); break; } const r = saveAnswers(a); $('ansPaste').value = ''; faithTab = 'hw'; toast(`답 ${r.n}개를 저장했습니다`); render(); break; }
    case 'memcard': { const h = HW(); const n = addCards('bible', [[h.memory, '', '', h.memoryAns || '성경을 펴서 확인']]); toast(n ? '암송 카드에 담았습니다' : '이미 담겨 있습니다'); break; }
    case 'jsave': saveDraft(); break;
    case 'jcancel': juboDraft = null; render(); break;
    case 'fread': { const f = FILES.find(x => x.id === id); if (f) importJuboFile(f.data || await f.blob.arrayBuffer(), f.name); break; }
    case 'schedtodo': { const it = JB().sched[+k]; put('todos', uid(), { title: it.title, cat: 'church', due: it.date, done: false, star: false, created: Date.now() }); toast('할 일(교회)에 담았습니다'); break; }
    case 'praydone': { const key = 'pray-' + today(); if (b.checked) put('checks', key, { done: true }); else del('checks', key); break; }
    case 'psave': { const o = {}; ['thanks', 'repent', 'ask', 'resolve'].forEach(x => o[x] = val('pn-' + x)); await putEnc('prayer', today(), o); toast('기도 노트를 저장했습니다'); break; }
    case 'tadd': { const t = val('tt-' + k); if (!t) { $('tt-' + k).focus(); break; } await putEnc('ptopics', uid(), { kind: k, who: val('tw-' + k), text: t, since: today(), answered: '' }); render(); break; }
    case 'tans': { const o = (PDEC['ptopics/' + id] || {}).o; if (o) { await putEnc('ptopics', id, { ...o, answered: today() }); toast('응답 기록으로 옮겼습니다. 감사합니다'); } break; }
    case 'tdel': { if (confirm('이 기도제목을 지울까요?')) { delete PDEC['ptopics/' + id]; del('ptopics', id); } break; }
    case 'famdone': { const j = JB(); put('jubo', j.date, { ...j, familyDone: !j.familyDone }); break; }
    case 'aksave': { const v = val('akIn'); if (!/^sk-ant-/.test(v)) { toast('sk-ant- 로 시작하는 키를 넣어 주세요'); break; } localStorage.setItem('myportal-ak', v); toast('이 기기에 저장했습니다'); render(); break; }
    case 'akdel': localStorage.removeItem('myportal-ak'); toast('키를 지웠습니다'); render(); break;
    case 'addbible': { const p = val('vPass'), n = val('vNote'), tx = val('vText'); if (!p && !n && !tx) { $('vText').focus(); break; } sharedText = ''; put('bible', uid(), { date: val('vDate') || today(), passage: p || guessPassage(tx), note: n, text: tx, created: Date.now() }); toast('묵상을 기록했습니다'); break; }
    case 'fopen': { const f = FILES.find(x => x.id === id); if (f) { const u = URL.createObjectURL(f.blob || new Blob([f.data], { type: f.type || 'application/pdf' })); window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 60000); } break; }
    case 'fdel': { const f = FILES.find(x => x.id === id); if (f && confirm(f.name + ' 파일을 지울까요?')) { await Inbox.del('files', id); await loadFiles(); toast('지웠습니다'); } break; }
    case 'delbible': { const o = S.bible[id]; del('bible', id); toast('삭제했습니다', () => put('bible', id, o)); break; }
    case 'addchurch': addTodo('cTitle', 'church', val('cDue')); break;
    case 'plan': { const s = b.dataset.sub, cur = planFor(s).slice(), i = +k, ix = cur.indexOf(i); if (ix >= 0) cur.splice(ix, 1); else cur.push(i); put('settings', 'plan', { ...(S.settings.plan || {}), [s]: cur }); break; }
    case 'ohmake': { const m = val('ohMail'); if (!/@/.test(m)) { toast('구글 메일을 넣어 주세요'); break; } const c = await ownerCode(m); $('ohOut').innerHTML = '<b>' + c + '</b><br><button class="btn sm" data-act="ohcopy" data-k="' + c + '" style="margin-top:6px">코드 복사</button>'; break; }
    case 'ohcopy': copy(k); break;
    case 'pname': put('settings', 'profile', { ...(S.settings.profile || {}), name: val('pName') }); toast('저장했습니다'); break;
    case 'theme': put('settings', 'ui', { ...(S.settings.ui || {}), theme: k }); applyTheme(); break;
    case 'pal': put('settings', 'ui', { ...(S.settings.ui || {}), pal: k }); applyTheme(); toast((PALS.find(p => p[0] === k) || PALS[0])[1] + ' 디자인으로 바꿨습니다'); break;
    case 'fs': put('settings', 'ui', { ...(S.settings.ui || {}), fs: k }); applyTheme(); break;
    case 'export': { const blob = new Blob([JSON.stringify({ app: 'myportal', v: 1, at: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = '나의포털_백업_' + today() + '.json'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); break; }
    case 'import': { try { const o = JSON.parse($('imp').value); const d = o.data || o; let n = 0; COLS.forEach(c => Object.entries(d[c] || {}).forEach(([i, v]) => { if (!S[c][i]) { put(c, i, v); n++; } })); toast(`${n}개 항목을 가져왔습니다`); } catch (_) { toast('백업 내용을 읽지 못했습니다'); } break; }
  }
});
function addTodo(inp, cat, due) { const t = val(inp); if (!t) { $(inp).focus(); return; } put('todos', uid(), { title: t, cat, due: due || '', done: false, star: false, created: Date.now() }); $(inp).value = ''; $(inp).focus(); }
function grade(id, ok) {
  const c = S.cards[id]; if (!c) return;
  const box = ok ? Math.min((c.box || 0) + 1, INTERVAL.length - 1) : 0;
  put('cards', id, { ...c, box, due: addDays(today(), ok ? INTERVAL[box] : 1), lapses: (c.lapses || 0) + (ok ? 0 : 1), seen: (c.seen || 0) + 1 });
  revShow = false; render(); autoListen();
  const t = today(), cnt = (+(sessionStorage.getItem('rev-' + t) || 0)) + 1; sessionStorage.setItem('rev-' + t, cnt);
  if (cnt >= 10) logStudy(c.sub);
}
function autoListen() { if (route !== 'review' || !revListen) return; const l = dueCards(revSub); if (l.length) { const c = l[0][1]; Speech.say(c.front, subOf(c.sub).lang); } }
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') {
    if (e.target.id === 'qTodo') addTodo('qTodo', val('qCat'), today());
    else if (e.target.id === 'tTitle') addTodo('tTitle', val('tCat'), val('tDue'));
    else if (e.target.id === 'cTitle') addTodo('cTitle', 'church', val('cDue'));
    else if (e.target.id === 'pw') document.querySelector('[data-act=unlock]').click();
    else if (e.target.id === 'rTitle') document.querySelector('[data-act=addroutine]').click();
  }
  if (route === 'review' && !/INPUT|TEXTAREA/.test(e.target.tagName)) {
    if (e.key === ' ' && !revShow) { e.preventDefault(); revShow = true; render(); }
    else if (revShow && (e.key === '1' || e.key === '2')) { const l = dueCards(revSub); if (l.length) grade(l[0][0], e.key === '2'); }
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'dText') queueDiary({ text: e.target.value });
  if (e.target.id === 'dSearch') { diaryQ = e.target.value; clearTimeout(window._sq); window._sq = setTimeout(() => { const p = e.target.selectionStart; pending = false; e.target.blur(); render(); const s = $('dSearch'); if (s) { s.focus(); s.setSelectionRange(p, p); } }, 300); }
});
document.addEventListener('change', e => {
  if (famChange(e)) return;
  if (route === 'workout' && woView === 'log' && tlChange(e)) return;
  if (e.target.dataset && e.target.dataset.phup) { phUpload(e.target); return; }
  if (['bLine', 'bReview', 'bShare'].includes(e.target.id) && bookSel) { bookReviewSave({}, true); return; }
  if (e.target.id && e.target.id.startsWith('my-')) { const h = HW(), k = e.target.id.slice(3); put('hw', h.date, { ...h, mine: { ...(h.mine || {}), [k]: e.target.value } }); hwToFam(h.date, { [k]: e.target.value }, {}); }
  if (e.target.id === 'jUp') { const f = e.target.files[0]; if (f) f.arrayBuffer().then(buf => { Inbox.put('files', { id: Date.now() + '-' + f.name, name: f.name, type: f.type, size: f.size, at: Date.now(), data: buf.slice(0) }).then(loadFiles); importJuboFile(buf, f.name); }); e.target.value = ''; }
  if (e.target.id === 'fUp') { (async () => { const at = Date.now(); let n = 0; for (const f of e.target.files) { await Inbox.put('files', { id: at + '-' + n + '-' + f.name, name: f.name, type: f.type, size: f.size, at, data: await f.arrayBuffer() }); n++; } e.target.value = ''; await loadFiles(); toast(n + '개 파일을 올렸습니다'); })().catch(err => toast('파일을 저장하지 못했습니다: ' + err.message)); }
  if (e.target.id === 'bSt') { const bk = S.books[bookSel], st = e.target.value; put('books', bookSel, { ...bk, status: st, finished: st === 'done' ? (bk.finished || today()) : '' }); }
});
document.addEventListener('focusout', e => { if (e.target.id === 'dText') flushDiary(); });

let lastDay = today();
setInterval(() => { if (today() !== lastDay) { lastDay = today(); if (sel !== lastDay && route !== 'diary') sel = lastDay; render(); } }, 60000);

go(); startStore(); loadFiles(); takeShared();
if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
