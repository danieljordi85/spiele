'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- the settlement: pan, zoom, time line ---------- */
const VW = 2560, VH = 1440;
const state = { stage: 4, view: 'seite', s: 1, x: 0, y: 0, touched: false, playing: null, load: 0 };
const wrap = $('#stagewrap'), pan = $('#pan'), viewImg = $('#view'), newImg = $('#viewnew'), spots = $('#spots');
const src = () => `img/v_${state.stage}_${state.view}.webp`;

const cover = () => Math.max(wrap.clientWidth / VW, wrap.clientHeight / VH);
const minScale = () => Math.min(wrap.clientWidth / VW, wrap.clientHeight / VH);
const maxScale = () => Math.max(cover() * 3.2, 1.4);

function apply() {
  const W = wrap.clientWidth, H = wrap.clientHeight;
  state.s = clamp(state.s, minScale(), maxScale());
  const w = VW * state.s, h = VH * state.s;
  state.x = w <= W ? (W - w) / 2 : clamp(state.x, W - w, 0);
  state.y = h <= H ? (H - h) * (H > W ? .34 : .5) : clamp(state.y, H - h, 0);
  // lay out in real pixels so the browser resamples from the full image
  pan.style.width = w + 'px'; pan.style.height = h + 'px';
  pan.style.transform = `translate(${state.x}px,${state.y}px)`;
}
function home() {
  // on a tall screen show more of the width; a soft blurred copy fills the rest
  state.s = cover() * (wrap.clientHeight > wrap.clientWidth ? .68 : 1); state.touched = false;
  state.x = (wrap.clientWidth - VW * state.s) / 2; state.y = (wrap.clientHeight - VH * state.s) / 2;
  apply();
}
function zoomAt(f, cx, cy) {
  const s0 = state.s, s1 = clamp(s0 * f, minScale(), maxScale());
  state.x = cx - (cx - state.x) * s1 / s0; state.y = cy - (cy - state.y) * s1 / s0; state.s = s1; touched(); apply(); declutter();
}

// once the child explores the picture, the text card steps aside
function touched() { state.touched = true; $('#card').classList.add('min'); }
const pts = new Map(); let gesture = null;
wrap.addEventListener('pointerdown', e => {
  if (e.target.closest('.spot')) return;
  wrap.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); gesture = null;
});
wrap.addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return;
  const old = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  const p = [...pts.values()];
  if (p.length === 1) { state.x += e.clientX - old[0]; state.y += e.clientY - old[1]; if (Math.hypot(e.clientX - old[0], e.clientY - old[1]) > 1) touched(); apply(); }
  else {
    const c = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2], d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1;
    if (gesture) { state.x += c[0] - gesture.c[0]; state.y += c[1] - gesture.c[1]; zoomAt(d / gesture.d, c[0], c[1]); }
    gesture = { c, d };
  }
});
['pointerup', 'pointercancel'].forEach(t => wrap.addEventListener(t, e => { pts.delete(e.pointerId); gesture = null; }));
wrap.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); }, { passive: false });
let lastTap = 0;
wrap.addEventListener('pointerup', e => {
  if (e.target.closest('.spot')) return;
  const now = performance.now();
  if (now - lastTap < 300) { zoomAt(state.s > cover() * 1.5 ? cover() / state.s : 2.2, e.clientX, e.clientY); lastTap = 0; }
  else lastTap = now;
});
$('#zin').onclick = () => zoomAt(1.45, wrap.clientWidth / 2, wrap.clientHeight / 2);
$('#zout').onclick = () => zoomAt(1 / 1.45, wrap.clientWidth / 2, wrap.clientHeight / 2);
addEventListener('resize', () => { if (state.touched) apply(); else home(); fitInside(); });

function drawSpots() {
  spots.innerHTML = '';
  for (const h of SPOTS[`${state.stage}_${state.view}`] || []) {
    const o = OBJECTS[HOT[h.id]]; if (!o) continue;
    const d = el('div', 'spot', `<span>${o.name}</span><b></b>`);
    d.style.left = h.x * 100 + '%'; d.style.top = h.y * 100 + '%';
    d.querySelector('b').onclick = () => openSheet(HOT[h.id]);
    d.querySelector('b').setAttribute('role', 'button');
    d.querySelector('b').setAttribute('aria-label', o.name);
    spots.appendChild(d);
  }
  declutter();
}
// place name tags so they cover neither each other nor another dot; hide one only if there is no room
function declutter() {
  const list = [...spots.children];
  const dots = list.map(d => { const r = d.getBoundingClientRect(); return { left: r.left - 13, right: r.left + 13, top: r.top - 13, bottom: r.top + 13 }; });
  const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const placed = [];
  list.forEach((d, i) => {
    const s = d.querySelector('span'); s.style.visibility = '';
    for (const side of ['', 'below']) {
      s.className = side; const r = s.getBoundingClientRect();
      if (!placed.some(b => hit(r, b)) && !dots.some((b, k) => k !== i && hit(r, b))) { placed.push(r); return; }
    }
    s.style.visibility = 'hidden';
  });
}

function show(fresh) {
  const url = src(), n = ++state.load, im = new Image();
  $('#loading').classList.add('on'); spots.style.opacity = 0;
  im.onload = () => {
    if (n !== state.load) return;
    $('#loading').classList.remove('on');
    const done = () => { viewImg.src = url; newImg.classList.remove('fade'); $('#blur').src = url; drawSpots(); spots.style.opacity = 1; };
    if (fresh || !viewImg.getAttribute('src')) { done(); return; }
    newImg.src = url; void newImg.offsetWidth; newImg.classList.add('fade');
    setTimeout(() => { if (n === state.load) done(); }, 950);
  };
  im.onerror = () => { $('#loading').textContent = 'Bild fehlt. Bist du online?'; };
  im.src = url;
}

function setStage(i) {
  state.stage = i; $('#card').classList.toggle('min', innerWidth < 500 || innerHeight < 520);
  const st = STAGES[i];
  $('#stageyear').textContent = st.year; $('#stagetitle').textContent = st.title; $('#stagetext').textContent = st.text;
  $('#needs').innerHTML = NEEDS.map(([, name, v]) => `<span class="n${v[i]}">${v[i] === 2 ? '✓ ' : v[i] === 1 ? '◐ ' : ''}${name}</span>`).join('');
  $$('#stops button').forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('past', k < i); });
  show(false);
}
STAGES.forEach((s, i) => {
  const b = el('button', '', `<i></i>${s.short}`); b.onclick = () => { stop(); setStage(i); }; $('#stops').appendChild(b);
});
function stop() { clearInterval(state.playing); state.playing = null; $('#play').textContent = '▶'; }
$('#play').onclick = () => {
  if (state.playing) return stop();
  $('#play').textContent = '❚❚'; setStage(state.stage === 4 ? 0 : state.stage + 1);
  state.playing = setInterval(() => { if (state.stage === 4) stop(); else setStage(state.stage + 1); }, 5200);
};
$$('#views button').forEach(b => b.onclick = () => {
  state.view = b.dataset.v; $$('#views button').forEach(x => x.classList.toggle('on', x === b)); home(); show(true); spots.innerHTML = '';
});
$('#cardtoggle').onclick = () => $('#card').classList.toggle('min');

$('#go').onclick = () => {
  $('#world').hidden = false; home(); setStage(state.stage); $('#start').classList.add('gone');
  setTimeout(() => $('#start').hidden = true, 800);
  // warm the cache so the time line runs without waiting
  setTimeout(() => [0, 1, 2, 3].forEach(i => { new Image().src = `img/v_${i}_seite.webp`; }), 1200);
};
$('#home').onclick = () => { stop(); const s = $('#start'); s.hidden = false; void s.offsetWidth; s.classList.remove('gone'); };

/* ---------- one thing: turn it, open it, read about it ---------- */
const IDS = Object.keys(OBJECTS), NT = 20;
let cur = null, mode = 'turn', frame = 0, part = null;
const frameUrl = (id, k) => `img/t_${id}_${String(k).padStart(2, '0')}.webp`;

function openSheet(id) {
  stop(); cur = id; part = null; frame = 0;
  const o = OBJECTS[id];
  $('#sheet').hidden = false;
  $('#modes [data-m=inside]').textContent = o.inside;
  const turns = TURNS.includes(id);
  $('#modes [data-m=turn]').hidden = !turns;
  setMode(turns ? 'turn' : 'inside');
  if (turns) {
    $('#turnimg').src = frameUrl(id, 0); $('#turnimg').alt = o.name;
    $('#turnhint').style.opacity = 1;
    for (let k = 1; k < NT; k++) new Image().src = frameUrl(id, k);
  }
  $('#insideimg').onload = fitInside;
  $('#insideimg').src = `img/i_${id}.webp`;
  const [label, col] = STATUS[o.status];
  const parts = (LABELS[id] || []).map((l, i) => `<button data-k="${l.k}"><i>${i + 1}</i>${o.parts[l.k][0]}</button>`).join('');
  const info = $('#info');
  info.innerHTML = `<h2>${o.name}</h2><div class="sub">${o.sub}</div><span class="badge" style="background:${col}">${label}</span>
    <h3>Wozu braucht man das?</h3><p>${o.why}</p>
    <h3>So funktioniert es</h3><p>${o.how}</p>
    <div class="wow"><h3>Schon gewusst?</h3><p>${o.wow}</p></div>
    <h3>Das gibt es schon</h3><p>${o.real}</p>
    <h3>Das muss noch gelöst werden</h3><p>${o.open}</p>
    <h3>Die Teile</h3><div class="parts">${parts}</div>
    <div class="src">Woher wissen wir das?${o.src.map(k => `<a href="${SOURCES[k][1]}" target="_blank" rel="noopener">${SOURCES[k][0]}</a>`).join('')}</div>`;
  info.scrollTop = 0;
  info.querySelectorAll('.parts button').forEach(b => b.onclick = () => { setMode('inside'); pick(b.dataset.k); });
  const dots = $('#dots'); dots.innerHTML = '';
  (LABELS[id] || []).forEach((l, i) => {
    const d = el('button', 'dot', `<b>${i + 1}</b>`); d.dataset.k = l.k; d.style.left = l.x * 100 + '%'; d.style.top = l.y * 100 + '%';
    d.setAttribute('aria-label', o.parts[l.k][0]); d.onclick = () => pick(l.k); dots.appendChild(d);
  });
  pick(null);
}
function pick(k) {
  part = k;
  $$('.dot').forEach(d => d.classList.toggle('on', d.dataset.k === k));
  const p = k && OBJECTS[cur].parts[k];
  $('#partinfo').innerHTML = p ? `<strong>${p[0]}</strong>${p[1]}` : 'Tippe auf eine Zahl, um zu erfahren, was das ist.';
}
function setMode(m) {
  mode = m;
  $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
  $('#turn').hidden = m !== 'turn'; $('#inside').hidden = m !== 'inside';
  if (m === 'inside') fitInside();
}
function fitInside() {
  const box = $('#insidefit'), im = $('#insideimg');
  if (!im.naturalWidth || !box.clientWidth) return;
  const s = Math.min(box.clientWidth / im.naturalWidth, box.clientHeight / im.naturalHeight);
  const w = im.naturalWidth * s, h = im.naturalHeight * s;
  for (const e of [im, $('#dots')]) Object.assign(e.style, { left: (box.clientWidth - w) / 2 + 'px', top: (box.clientHeight - h) / 2 + 'px', width: w + 'px', height: h + 'px' });
}
$$('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.m));
const step = d => openSheet(IDS[(IDS.indexOf(cur) + d + IDS.length) % IDS.length]);
$('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);

let drag = null;
const turn = $('#turn');
turn.addEventListener('pointerdown', e => { turn.setPointerCapture(e.pointerId); drag = { x: e.clientX, f: frame }; });
turn.addEventListener('pointermove', e => {
  if (!drag) return;
  const k = ((drag.f - Math.round((e.clientX - drag.x) / Math.max(14, turn.clientWidth / 34))) % NT + NT) % NT;
  if (k !== frame) { frame = k; $('#turnimg').src = frameUrl(cur, k); $('#turnhint').style.opacity = 0; }
});
['pointerup', 'pointercancel'].forEach(t => turn.addEventListener(t, () => drag = null));

$$('.close').forEach(b => b.onclick = () => { b.closest('.overlay').hidden = true; stopWidgets(); });

/* ---------- all things ---------- */
$('#btnall').onclick = () => { stop(); $('#all').hidden = false; };
IDS.forEach(id => {
  const o = OBJECTS[id];
  const b = el('button', '', `<img loading="lazy" src="${TURNS.includes(id) ? frameUrl(id, 0) : `img/i_${id}.webp`}" alt=""><span>${o.name}<small>${o.sub}</small></span>`);
  b.onclick = () => openSheet(id); $('#grid').appendChild(b);
});

/* ---------- big questions ---------- */
let timers = [];
function stopWidgets() { timers.forEach(cancelAnimationFrame); timers = []; }
function openTopic(id) {
  stopWidgets();
  const t = TOPICS.find(t => t.id === id) || { name: 'Was ist echt?', html: ABOUT, src: [] };
  const a = $('#topic');
  a.innerHTML = `<div class="inner"><h2>${t.name}</h2>${t.html}${t.src.length ? `<div class="src">Woher wissen wir das?${t.src.map(k => `<a href="${SOURCES[k][1]}" target="_blank" rel="noopener">${SOURCES[k][0]}</a>`).join('')}</div>` : ''}</div>`;
  a.scrollTop = 0;
  a.querySelectorAll('.widget').forEach(w => WIDGETS[w.dataset.w](w));
  $$('#topiclist button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
}
[...TOPICS, { id: 'echt', name: 'Was ist echt?' }].forEach(t => {
  const b = el('button', '', t.name); b.dataset.id = t.id; b.onclick = () => openTopic(t.id); $('#topiclist').appendChild(b);
});
$('#btnq').onclick = () => { stop(); $('#topics').hidden = false; openTopic('mars'); };

const WIDGETS = {
  orbit(box) {
    box.innerHTML = `<canvas width="900" height="620"></canvas><div class="row"><button class="pill accent" data-a="go">Schiff losschicken</button><button class="pill" data-a="wait">Bis zum Startfenster warten</button></div><div class="say"></div>`;
    const c = box.querySelector('canvas'), g = c.getContext('2d'), say = box.querySelector('.say');
    const TE = 365.25, TM = 686.98, R = 1.524, TRIP = 259, LEAD = 180 - 360 * TRIP / TM;  // lead angle of Mars at launch
    let day = 0, ship = null, waiting = false, last = null, result = '';
    const ang = (d, T, a0) => a0 + 2 * Math.PI * d / T;
    const earth = d => ang(d, TE, 0), mars = d => ang(d, TM, 2.3);
    const lead = d => (((mars(d) - earth(d)) * 180 / Math.PI) % 360 + 360) % 360;
    const off = d => { let v = lead(d) - LEAD; return ((v + 540) % 360) - 180; };
    const stars = Array.from({ length: 160 }, (_, i) => [(i * 7919) % 900, (i * 104729) % 620, (i % 5) / 5 + .3]);
    box.querySelector('[data-a=go]').onclick = () => { if (ship) return; waiting = false; ship = { t0: day, a0: earth(day) }; result = ''; };
    box.querySelector('[data-a=wait]').onclick = () => { if (!ship) { waiting = true; result = ''; } };
    const cx = 450, cy = 310, U = 190;
    const P = (r, a) => [cx + r * U * Math.cos(a), cy - r * U * Math.sin(a)];
    const dot = (p, r, col, name) => { g.fillStyle = col; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '600 22px sans-serif'; g.textAlign = 'center'; if (name) g.fillText(name, p[0], p[1] - r - 9); };
    function tick(now) {
      const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
      const before = off(day);
      day += dt * (ship ? 52 : waiting ? 110 : 16);
      if (waiting && (before > 0 && off(day) <= 0 || Math.abs(off(day)) < 1.5)) waiting = false;
      g.fillStyle = '#08060a'; g.fillRect(0, 0, 900, 620);
      for (const s of stars) { g.fillStyle = `rgba(255,255,255,${s[2] * .6})`; g.fillRect(s[0], s[1], 2, 2); }
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2;
      for (const r of [1, R]) { g.beginPath(); g.arc(cx, cy, r * U, 0, 7); g.stroke(); }
      const glow = g.createRadialGradient(cx, cy, 2, cx, cy, 52); glow.addColorStop(0, '#fff6c8'); glow.addColorStop(.35, '#ffc53a'); glow.addColorStop(1, 'rgba(255,150,0,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, 52, 0, 7); g.fill();
      const open = Math.abs(off(day)) < 8;
      if (ship) {
        const f = clamp((day - ship.t0) / TRIP, 0, 1);
        const a = (1 + R) / 2, e = (R - 1) / (R + 1);
        const pt = u => { const E = solve(u * Math.PI, e); const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)); return P(a * (1 - e * Math.cos(E)), ship.a0 + nu); };
        g.setLineDash([7, 8]); g.strokeStyle = '#7fd0ff'; g.beginPath();
        for (let i = 0; i <= 60; i++) { const p = pt(i / 60 * f); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }
        g.stroke(); g.setLineDash([]);
        dot(pt(f), 8, '#bfe8ff', 'Schiff');
        say.textContent = `Unterwegs seit ${Math.round(day - ship.t0 > TRIP ? TRIP : day - ship.t0)} Tagen …`;
        if (f >= 1) {
          let miss = ((mars(day) - (ship.a0 + Math.PI)) * 180 / Math.PI % 360 + 540) % 360 - 180;
          result = Math.abs(miss) < 9 ? `Angekommen! Nach ${TRIP} Tagen, also gut 8 Monaten, ist das Schiff beim Mars.` : 'Oje: Das Schiff ist an der Mars-Bahn angekommen, aber der Mars ist ganz woanders. Man muss im richtigen Moment starten!';
          ship = null;
        }
      } else {
        say.textContent = result || (open ? 'Startfenster offen! Jetzt losschicken.' : waiting ? 'Die Zeit vergeht …' : 'Noch kein guter Moment. Der Mars muss ein Stück vor der Erde sein.');
      }
      dot(P(1, earth(day)), 13, '#4f9dff', 'Erde');
      dot(P(R, mars(day)), 11, '#e2622a', 'Mars');
      g.fillStyle = open ? '#62d68c' : '#6b5a50'; g.fillRect(20, 20, 18, 18);
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '600 22px sans-serif'; g.fillText(open ? 'Startfenster offen' : 'Startfenster zu', 48, 37);
      timers[0] = requestAnimationFrame(tick);
    }
    function solve(M, e) { let E = M; for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E; }
    timers[0] = requestAnimationFrame(tick);
  },
  needs(box) {
    box.innerHTML = `<label>Menschen: <b data-o="n"></b><input type="range" data-i="n" min="1" max="100" value="6"></label>
      <label>Wie lange: <b data-o="m"></b><input type="range" data-i="m" min="1" max="36" value="18"></label><div class="nums" data-o="r"></div>`;
    const q = s => box.querySelector(s), f = v => v >= 10 ? Math.round(v).toLocaleString('de-CH') : (Math.round(v * 10) / 10).toLocaleString('de-CH');
    const up = () => {
      const n = +q('[data-i=n]').value, m = +q('[data-i=m]').value, days = m * 30.4 * n;
      q('[data-o=n]').textContent = n; q('[data-o=m]').textContent = m === 1 ? '1 Monat' : m + ' Monate';
      const o2 = days * .89 / 1000, w = days * 2.8 / 1000, e = days * 1.8 / 1000;
      q('[data-o=r]').innerHTML = `<div><b>${f(o2)} t</b>Sauerstoff zum Atmen</div><div><b>${f(w)} t</b>Trinkwasser ohne Wiederverwenden</div><div><b>${f(e)} t</b>Essen</div><div><b>${f((o2 + w + e) / 5)}</b>so viele Elefanten wiegt das zusammen (je 5 t)</div>`;
    };
    box.querySelectorAll('input').forEach(i => i.oninput = up); up();
  },
  weight(box) {
    box.innerHTML = `<label>Auf der Erde wiege ich <b data-o="e"></b><input type="range" min="15" max="100" value="32"></label>
      <div class="say"></div><div class="jump"><figure><i></i>Sprung auf der Erde</figure><figure><i></i>Sprung auf dem Mars</figure></div>
      <div class="row"><button class="pill accent">Spring!</button><span>Gleich viel Kraft: auf dem Mars springst du fast dreimal so hoch.</span></div>`;
    const i = box.querySelector('input'), j = box.querySelector('.jump');
    const up = () => { box.querySelector('[data-o=e]').textContent = i.value + ' kg'; box.querySelector('.say').textContent = `Auf dem Mars fühlt sich das an wie ${Math.round(i.value * .379)} kg.`; };
    i.oninput = up; up();
    box.querySelector('button').onclick = () => { j.classList.remove('go'); void j.offsetWidth; j.classList.add('go'); };
  },
  radio(box) {
    box.innerHTML = `<label>Abstand zum Mars gerade: <b data-o="d"></b><input type="range" min="55" max="401" value="225"></label>
      <canvas width="900" height="220"></canvas><div class="row"><button class="pill accent">«Hallo Erde!» senden</button></div><div class="say"></div>`;
    const i = box.querySelector('input'), c = box.querySelector('canvas'), g = c.getContext('2d'), say = box.querySelector('.say');
    let t0 = null;
    const mins = () => i.value * 1e6 / 299792 / 60;
    const fm = m => `${Math.floor(m)} Min. ${String(Math.floor(m % 1 * 60)).padStart(2, '0')} Sek.`;
    const planet = (x, r, col, name) => { const gr = g.createRadialGradient(x - r / 3, 100 - r / 3, 2, x, 100, r); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]); g.fillStyle = gr; g.beginPath(); g.arc(x, 100, r, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '600 24px sans-serif'; g.textAlign = 'center'; g.fillText(name, x, 190); };
    function draw(now) {
      g.fillStyle = '#08060a'; g.fillRect(0, 0, 900, 220);
      planet(90, 46, ['#e9a071', '#8a3416'], 'Mars'); planet(810, 56, ['#9ed0ff', '#1c4f9c'], 'Erde');
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.setLineDash([4, 8]); g.beginPath(); g.moveTo(145, 100); g.lineTo(745, 100); g.stroke(); g.setLineDash([]);
      if (t0 != null) {
        const m = mins(), el_ = (now - t0) / 1000, f = el_ / m;   // one real second = one minute
        const back = f > 1, u = clamp(back ? f - 1 : f, 0, 1), x = back ? 745 - 600 * u : 145 + 600 * u;
        g.fillStyle = back ? '#7fd0ff' : '#ffb26b'; g.beginPath(); g.arc(x, 100, 11, 0, 7); g.fill();
        g.font = '600 22px sans-serif'; g.fillText(back ? '«Hallo Mars!»' : '«Hallo Erde!»', x, 66);
        say.textContent = f < 1 ? `Unterwegs: ${fm(el_)}` : f < 2 ? `Angekommen nach ${fm(m)}. Die Antwort ist unterwegs: ${fm(el_ - m)}` : `Antwort da! Du hast ${fm(2 * m)} gewartet. (Hier lief die Zeit 60-mal schneller.)`;
        if (f >= 2) t0 = null;
      }
      timers[0] = requestAnimationFrame(draw);
    }
    const up = () => { box.querySelector('[data-o=d]').textContent = `${i.value} Millionen km, eine Richtung dauert ${fm(mins())}`; };
    i.oninput = () => { up(); t0 = null; say.textContent = ''; }; up();
    box.querySelector('button').onclick = () => t0 = performance.now();
    timers[0] = requestAnimationFrame(draw);
  }
};
addEventListener('keydown', e => { if (e.key === 'Escape') $$('.overlay').forEach(o => { o.hidden = true; stopWidgets(); }); });
document.addEventListener('gesturestart', e => e.preventDefault());
