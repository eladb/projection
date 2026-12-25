/** /control — operator UI on the Mac screen: surface list, 4-corner editor, live preview. */
import { Renderer } from './renderer';
import { CAST, buildPath } from './creatures/world';
import { deletePreset, listPresets, loadPreset, savePreset, slug, type PresetInfo } from './presets';
import { effects, scenes, type SceneContext } from './scenes';
import {
  addLocal, forgetLocal, kindOf, loadSavedFiles, mediaName, onLocalsChanged, restartAll, sourcesOf, type MediaKind,
} from './media';
import {
  CORNER_COLORS, CORNER_NAMES, SURFACE_COLORS, defaultCreatures, defaultQuad, loadState, newSurface, onMessage, saveState, send,
  uid, type AppState, type Fit, type PathMode, type Surface, type TextStyle,
} from './state';

let state: AppState = loadState();
let stage = { w: 1920, h: 1080, dpr: 1, fullscreen: false, lastSeen: 0 };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const preview = $('preview');
const renderer = new Renderer(preview, { maxEdge: 1024 });

// ---------- state plumbing ----------
function commit(opts: { ui?: boolean } = { ui: true }) {
  saveState(state);
  send({ type: 'state', state });
  renderer.setState(state);
  drawHandles();
  if (opts.ui !== false) renderUI();
  else if (current) renderPresetsSoon();
}

let presetsTimer = 0;
function renderPresetsSoon() {
  clearTimeout(presetsTimer);
  presetsTimer = window.setTimeout(() => renderPresets(), 150);
}

const selected = (): Surface | undefined => state.surfaces.find((s) => s.id === state.selectedSurface);

onMessage((m) => {
  if (m.type === 'hello') {
    send({ type: 'state', state });
  }
  if (m.type === 'stage-info') {
    const changed = m.w !== stage.w || m.h !== stage.h;
    stage = { ...m, lastSeen: Date.now() };
    if (changed) layoutPreview();
    renderStatus();
  }
  if (m.type === 'stage-fullscreen-failed' && restoreFs) {
    fsHint.textContent = 'The stage left fullscreen while the file dialog was open. Click anywhere in this window to put it back.';
  } else if (m.type === 'stage-fullscreen-failed') {
    fsHint.textContent = "This browser wouldn't let the stage go fullscreen from here. Move the mouse onto the " +
      'projector and click once anywhere on the image (the cursor is hidden there), or focus it and press F.';
  }
  if (m.type === 'stage-bye') {
    stage.lastSeen = 0;
    renderStatus();
  }
});
send({ type: 'hello' });
setInterval(renderStatus, 1000);

function renderStatus() {
  const el = $('stage-status');
  const online = Date.now() - stage.lastSeen < 5000;
  el.textContent = online ? `stage: ${stage.fullscreen ? 'fullscreen' : 'windowed'}` : 'stage: offline';
  el.className = `pill ${online ? (stage.fullscreen ? 'ok' : 'warn') : ''}`;
  $('stage-size').textContent = `Stage viewport ${stage.w}×${stage.h} @${stage.dpr}x — preview matches this aspect`;
}

// ---------- preview layout (keeps stage aspect ratio) ----------
const handleLayer = document.createElement('div');
handleLayer.className = 'handles';
preview.appendChild(handleLayer);
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
svg.classList.add('outlines');
handleLayer.appendChild(svg);

function layoutPreview() {
  const main = $('stage-wrap');
  const pad = 32;
  const availW = main.clientWidth - pad, availH = main.clientHeight - pad - 24;
  const aspect = stage.w / stage.h;
  let w = availW, h = w / aspect;
  if (h > availH) { h = availH; w = h * aspect; }
  preview.style.width = `${w}px`;
  preview.style.height = `${h}px`;
  drawHandles();
}
new ResizeObserver(layoutPreview).observe($('stage-wrap'));

// ---------- handles ----------
function drawHandles() {
  const W = preview.clientWidth, H = preview.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = state.surfaces
    .filter((s) => s.visible)
    .map((s) => {
      const i = state.surfaces.indexOf(s);
      const pts = s.corners.map((p) => `${p.x * W},${p.y * H}`).join(' ');
      const sel = s.id === state.selectedSurface;
      return `<polygon data-id="${s.id}" points="${pts}" fill="${sel ? 'rgba(255,255,255,0.04)' : 'transparent'}"
        stroke="${SURFACE_COLORS[i % SURFACE_COLORS.length]}" stroke-width="${sel ? 2 : 1}" stroke-dasharray="${sel ? '' : '4 4'}" />`;
    })
    .join('');
  if (state.creatures.enabled) {
    svg.innerHTML += buildPath(state, W, H)
      .map((sp, i) => `<circle class="path-dot" cx="${sp.c.x}" cy="${sp.c.y}" r="10" />
        <text class="path-num" x="${sp.c.x}" y="${sp.c.y + 4}" text-anchor="middle">${i + 1}</text>`)
      .join('');
  }

  handleLayer.querySelectorAll('.handle').forEach((h) => h.remove());
  const s = selected();
  if (!s) return;
  s.corners.forEach((p, i) => {
    const h = document.createElement('div');
    h.className = `handle${state.selectedCorner === i ? ' sel' : ''}`;
    h.style.left = `${p.x * W}px`;
    h.style.top = `${p.y * H}px`;
    h.style.borderColor = CORNER_COLORS[i];
    h.dataset.corner = String(i);
    h.title = CORNER_NAMES[i];
    handleLayer.appendChild(h);
  });
}

type Drag =
  | { kind: 'corner'; i: number; dx: number; dy: number }
  | { kind: 'move'; start: { x: number; y: number }; orig: Surface['corners'] };
let drag: Drag | null = null;

const norm = (e: PointerEvent) => {
  const r = preview.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
};

handleLayer.addEventListener('pointerdown', (e) => {
  const t = e.target as Element;
  const s = selected();
  if (t instanceof HTMLElement && t.dataset.corner && s) {
    const i = +t.dataset.corner;
    const p = norm(e);
    drag = { kind: 'corner', i, dx: s.corners[i].x - p.x, dy: s.corners[i].y - p.y };
    state.selectedCorner = i;
  } else if (t instanceof SVGPolygonElement) {
    state.selectedSurface = t.dataset.id!;
    const surf = selected()!;
    if (e.shiftKey) drag = { kind: 'move', start: norm(e), orig: structuredClone(surf.corners) };
    state.selectedCorner = null;
  } else {
    return;
  }
  handleLayer.setPointerCapture(e.pointerId);
  commit();
});

handleLayer.addEventListener('pointermove', (e) => {
  const s = selected();
  if (!drag || !s) return;
  const p = norm(e);
  if (drag.kind === 'corner') {
    s.corners[drag.i] = { x: p.x + drag.dx, y: p.y + drag.dy };
  } else {
    const dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    s.corners = drag.orig.map((c) => ({ x: c.x + dx, y: c.y + dy })) as Surface['corners'];
  }
  commit({ ui: false });
});

const endDrag = () => { if (drag) { drag = null; commit(); } };
handleLayer.addEventListener('pointerup', endDrag);
handleLayer.addEventListener('pointercancel', endDrag);

// ---------- keyboard ----------
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  const s = selected();
  if (e.key >= '1' && e.key <= '4' && s) {
    state.selectedCorner = +e.key - 1;
    return commit();
  }
  if (e.key === 'Escape') { state.selectedCorner = null; return commit(); }
  if (e.key === 'Tab' && state.surfaces.length) {
    e.preventDefault();
    const i = state.surfaces.findIndex((x) => x.id === state.selectedSurface);
    const n = (i + (e.shiftKey ? -1 : 1) + state.surfaces.length) % state.surfaces.length;
    state.selectedSurface = state.surfaces[n].id;
    return commit();
  }
  if (e.key === 'h' || e.key === 'H') { state.showHandles = !state.showHandles; return commit(); }
  if (e.key === 'g' || e.key === 'G') { state.forceGrid = !state.forceGrid; return commit(); }
  if (e.key === 'c' || e.key === 'C') { state.creatures.enabled = !state.creatures.enabled; return commit(); }
  if (e.key === 'n' || e.key === 'N') return addSurface();
  const arrows: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  };
  if (arrows[e.key] && s) {
    e.preventDefault();
    const stepPx = e.shiftKey ? 10 : e.altKey ? 0.25 : 1; // in stage pixels
    const [ax, ay] = arrows[e.key];
    const dx = (ax * stepPx) / stage.w, dy = (ay * stepPx) / stage.h;
    const idx = state.selectedCorner === null ? [0, 1, 2, 3] : [state.selectedCorner];
    for (const i of idx) s.corners[i] = { x: s.corners[i].x + dx, y: s.corners[i].y + dy };
    commit({ ui: false });
  }
});

// ---------- sidebar UI ----------
function addSurface() {
  const s = newSurface(state.surfaces.length);
  state.surfaces.push(s);
  state.selectedSurface = s.id;
  state.selectedCorner = null;
  commit();
}

// ---------- creatures ----------
function renderCreaturesPanel() {
  const cs = state.creatures;
  $<HTMLInputElement>('cr-on').checked = cs.enabled;
  $<HTMLSelectElement>('cr-path').value = cs.path;
  const cast = $('cr-cast');
  if (!cast.childElementCount) {
    for (const c of CAST) {
      const l = document.createElement('label');
      l.className = 'check';
      l.innerHTML = `<input type="checkbox" data-id="${c.id}" /> <span class="cr-dot" style="background:${c.color}"></span> ${c.name}`;
      l.querySelector('input')!.onchange = (e) => {
        const on = (e.target as HTMLInputElement).checked;
        cs.cast = on ? [...new Set([...cs.cast, c.id])] : cs.cast.filter((x) => x !== c.id);
        commit();
      };
      cast.appendChild(l);
    }
  }
  cast.querySelectorAll<HTMLInputElement>('input').forEach((i) => { i.checked = cs.cast.includes(i.dataset.id!); });
  for (const key of ['size', 'speed'] as const) {
    const el = $<HTMLInputElement>(`cr-${key}`);
    el.value = String(cs[key]);
    $(`cr-${key}-out`).textContent = `${cs[key].toFixed(2)}×`;
  }
}
$<HTMLInputElement>('cr-on').onchange = (e) => { state.creatures.enabled = (e.target as HTMLInputElement).checked; commit(); };
$<HTMLSelectElement>('cr-path').onchange = (e) => { state.creatures.path = (e.target as HTMLSelectElement).value as PathMode; commit(); };
$('cr-restart').onclick = () => { state.creatures.epoch = Date.now(); commit(); };
for (const key of ['size', 'speed'] as const) {
  const el = $<HTMLInputElement>(`cr-${key}`);
  el.oninput = () => {
    const cs = state.creatures, v = +el.value;
    if (key === 'speed') {
      // keep the story where it is: re-anchor the clock so story time doesn't jump
      const now = Date.now(), t = ((now - cs.epoch) / 1000) * cs.speed;
      cs.epoch = now - (t / v) * 1000;
    }
    cs[key] = v;
    $(`cr-${key}-out`).textContent = `${v.toFixed(2)}×`;
    commit({ ui: false });
  };
}

// ---------- presets ----------
let presets: PresetInfo[] = [];
let current: { file: string; name: string; snapshot: string } | null =
  JSON.parse(localStorage.getItem('projection.currentPreset') ?? 'null');
const snapshot = () => JSON.stringify({ surfaces: state.surfaces, forceGrid: state.forceGrid, creatures: { ...state.creatures, epoch: 0 } });
const presetHint = $('preset-hint');

function setCurrent(c: typeof current) {
  current = c;
  localStorage.setItem('projection.currentPreset', JSON.stringify(c));
}

async function refreshPresets() {
  try {
    presets = await listPresets();
  } catch (e) {
    presetHint.textContent = `Presets need the dev server (npm run dev): ${(e as Error).message}`;
  }
  renderPresets();
}

function renderPresets() {
  const cur = $('preset-current');
  const dirty = !!current && current.snapshot !== snapshot();
  cur.textContent = current ? `${current.name}${dirty ? ' • unsaved' : ''}` : '';
  cur.className = `hint${dirty ? ' dirty' : ''}`;
  const list = $('preset-list');
  list.innerHTML = '';
  for (const p of presets) {
    const li = document.createElement('li');
    li.className = current?.file === p.file ? 'current' : '';
    const when = p.savedAt ? new Date(p.savedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '';
    li.innerHTML = `<span class="name"></span><span class="when">${when}</span>
      <button data-a="load">Load</button><button data-a="save" title="Overwrite with the current setup">Save</button>
      <button data-a="del" class="danger" title="Delete preset">✕</button>`;
    li.querySelector('.name')!.textContent = p.name;
    li.querySelector<HTMLButtonElement>('[data-a=load]')!.onclick = (e) => { e.stopPropagation(); applyPreset(p.file); };
    li.querySelector<HTMLButtonElement>('[data-a=save]')!.onclick = (e) => { e.stopPropagation(); saveAs(p.name, p.file); };
    const del = li.querySelector<HTMLButtonElement>('[data-a=del]')!;
    let armed = false;
    del.onclick = async (e) => {
      e.stopPropagation();
      if (!armed) {
        armed = true;
        del.textContent = 'Delete?';
        setTimeout(() => { armed = false; del.textContent = '✕'; }, 3000);
        return;
      }
      await deletePreset(p.file);
      if (current?.file === p.file) setCurrent(null);
      refreshPresets();
    };
    list.appendChild(li);
  }
}

async function saveAs(name: string, file?: string) {
  name = name.trim();
  if (!name) { $<HTMLInputElement>('preset-name').focus(); return; }
  file ??= current?.name === name ? current.file : slug(name);
  try {
    await savePreset({ name, savedAt: new Date().toISOString(), surfaces: structuredClone(state.surfaces), forceGrid: state.forceGrid, creatures: structuredClone(state.creatures) }, file);
    setCurrent({ file, name, snapshot: snapshot() });
    $<HTMLInputElement>('preset-name').value = '';
    presetHint.textContent = `Saved "${name}" to presets/${file}.json`;
    refreshPresets();
  } catch (e) {
    presetHint.textContent = `Could not save: ${(e as Error).message}`;
  }
}

async function applyPreset(file: string) {
  try {
    const p = await loadPreset(file);
    state.surfaces = p.surfaces;
    state.forceGrid = !!p.forceGrid;
    if (p.creatures) state.creatures = { ...defaultCreatures(), ...p.creatures, epoch: Date.now() };
    state.selectedSurface = p.surfaces[0]?.id ?? null;
    state.selectedCorner = null;
    setCurrent({ file, name: p.name, snapshot: snapshot() });
    commit();
    const missing = p.surfaces.filter((s) => s.media?.startsWith('local:') && mediaName(s.media).startsWith('missing'));
    presetHint.textContent = missing.length
      ? `Loaded "${p.name}". ${missing.length} surface(s) use a file this browser doesn't have; pick it again or put it in media/.`
      : `Loaded "${p.name}".`;
  } catch (e) {
    presetHint.textContent = `Could not load: ${(e as Error).message}`;
  }
}

$('preset-save').onclick = () => saveAs($<HTMLInputElement>('preset-name').value || current?.name || '');
$<HTMLInputElement>('preset-name').onkeydown = (e) => {
  if (e.key === 'Enter') saveAs((e.target as HTMLInputElement).value);
};

function renderUI() {
  renderPresets();
  renderCreaturesPanel();
  const list = $('surface-list');
  list.innerHTML = '';
  state.surfaces.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = s.id === state.selectedSurface ? 'sel' : '';
    li.innerHTML = `<span class="swatch" style="background:${SURFACE_COLORS[i % SURFACE_COLORS.length]}"></span>
      <span class="name"></span><span class="scene"></span>`;
    li.querySelector('.name')!.textContent = s.name + (s.visible ? '' : ' (hidden)');
    li.querySelector('.scene')!.textContent = scenes.find((x) => x.id === s.scene)?.name.split(' (')[0] ?? s.scene;
    li.onclick = () => { state.selectedSurface = s.id; state.selectedCorner = null; commit(); };
    list.appendChild(li);
  });

  const ed = $('surface-editor');
  const s = selected();
  if (!s) { ed.innerHTML = ''; return; }
  ed.innerHTML = `
    <h2>Selected</h2>
    <label>Name <input id="f-name" /></label>
    <label>Scene <select id="f-scene">
      <optgroup label="Tools">${scenes.filter((x) => x.category !== 'effect').map((x) => `<option value="${x.id}">${x.name}</option>`).join('')}</optgroup>
      <optgroup label="Effects">${effects.map((x) => `<option value="${x.id}">${x.name}</option>`).join('')}</optgroup>
    </select></label>
    ${slider('speed', 'Speed', 0, 3, 0.05, s.speed ?? 1, (v) => `${v.toFixed(2)}×`)}
    ${slider('hue', 'Hue', 0, 360, 1, s.hue ?? 0, (v) => `${Math.round(v)}°`)}
    ${slider('brightness', 'Brightness', 0, 1, 0.01, s.brightness ?? 1, (v) => `${Math.round(v * 100)}%`)}
    ${s.scene === 'video' || s.scene === 'image' ? mediaFields(s, s.scene) : ''}
    ${s.scene === 'text' ? textFields() : ''}
    <label class="check"><input type="checkbox" id="f-visible" /> Visible</label>
    <label class="check"><input type="checkbox" id="f-creatures" /> Creatures visit this surface</label>
    <div class="corners">${s.corners
      .map((p, i) => `<span class="${state.selectedCorner === i ? 'sel' : ''}" style="color:${CORNER_COLORS[i]}">${CORNER_NAMES[i]}
        ${Math.round(p.x * stage.w)}, ${Math.round(p.y * stage.h)}</span>`)
      .join('')}</div>
    <div class="row">
      <button id="f-reset">Reset corners</button>
      <button id="f-dup">Duplicate</button>
      <button id="f-del" class="danger">Delete</button>
    </div>`;
  const name = $<HTMLInputElement>('f-name');
  name.value = s.name;
  name.oninput = () => { s.name = name.value; commit({ ui: false }); };
  name.onchange = () => commit();
  const scene = $<HTMLSelectElement>('f-scene');
  scene.value = s.scene;
  scene.onchange = () => { s.scene = scene.value; commit(); scene.blur(); };
  if (s.scene === 'video' || s.scene === 'image') bindMediaFields(s, s.scene);
  if (s.scene === 'text') bindTextFields(s);
  bindSlider(s, 'speed', (v) => `${v.toFixed(2)}×`);
  bindSlider(s, 'hue', (v) => `${Math.round(v)}°`);
  bindSlider(s, 'brightness', (v) => `${Math.round(v * 100)}%`);
  const crv = $<HTMLInputElement>('f-creatures');
  crv.checked = s.creatures !== false;
  crv.onchange = () => { s.creatures = crv.checked; commit(); };
  const vis = $<HTMLInputElement>('f-visible');
  vis.checked = s.visible;
  vis.onchange = () => { s.visible = vis.checked; commit(); };
  $('f-reset').onclick = () => { s.corners = defaultQuad(state.surfaces.indexOf(s)); commit(); };
  $('f-dup').onclick = () => {
    const c: Surface = { ...structuredClone(s), id: newSurface(0).id, name: `${s.name} copy` };
    c.corners = c.corners.map((p) => ({ x: p.x + 0.03, y: p.y + 0.03 })) as Surface['corners'];
    state.surfaces.push(c);
    state.selectedSurface = c.id;
    commit();
  };
  $('f-del').onclick = () => {
    state.surfaces = state.surfaces.filter((x) => x.id !== s.id);
    state.selectedSurface = state.surfaces[0]?.id ?? null;
    state.selectedCorner = null;
    commit();
  };

  $<HTMLInputElement>('show-handles').checked = state.showHandles;
  $<HTMLInputElement>('all-grid').checked = state.forceGrid;
}

// ---------- effect sliders ----------
type SliderKey = 'speed' | 'hue' | 'brightness';
function slider(key: SliderKey, label: string, min: number, max: number, step: number, v: number, fmt: (v: number) => string) {
  return `<div class="slider"><span>${label}</span>
    <input type="range" id="f-${key}" min="${min}" max="${max}" step="${step}" value="${v}" />
    <output id="f-${key}-out">${fmt(v)}</output></div>`;
}
function bindSlider(s: Surface, key: SliderKey, fmt: (v: number) => string) {
  const el = $<HTMLInputElement>(`f-${key}`), out = $(`f-${key}-out`);
  el.oninput = () => { s[key] = +el.value; out.textContent = fmt(+el.value); commit({ ui: false }); };
  el.ondblclick = () => { delete s[key]; commit(); }; // double-click resets
}

// ---------- effects gallery (live thumbnails) ----------
const fxGrid = $('fx-grid');
const tiles = effects.map((fx) => {
  const btn = document.createElement('button');
  btn.className = 'fx';
  btn.dataset.id = fx.id;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 144;
  const label = document.createElement('span');
  label.textContent = fx.name;
  btn.append(canvas, label);
  btn.onclick = (e) => {
    const targets = e.shiftKey ? state.surfaces : [selected()].filter(Boolean) as Surface[];
    targets.forEach((t) => { t.scene = fx.id; });
    commit();
  };
  fxGrid.appendChild(btn);
  return { fx, btn, ctx: canvas.getContext('2d')!, mem: {} as SceneContext['mem'] };
});

$('fx-random').onclick = () => {
  for (const s of state.surfaces) s.scene = effects[(Math.random() * effects.length) | 0].id;
  commit();
};

let thumbT = 0, thumbLast = performance.now();
setInterval(() => {
  const now = performance.now();
  const s = selected();
  const speed = s?.speed ?? 1;
  const dt = Math.min(0.1, (now - thumbLast) / 1000) * speed;
  thumbLast = now;
  thumbT += dt;
  const dummy = s ?? state.surfaces[0];
  for (const tile of tiles) {
    tile.btn.classList.toggle('on', s?.scene === tile.fx.id);
    if (!dummy) continue;
    tile.ctx.save();
    tile.fx.draw({ ctx: tile.ctx, w: 256, h: 144, t: thumbT, dt, hue: s?.hue ?? 0, mem: tile.mem,
      surface: dummy, index: 0, color: SURFACE_COLORS[0], audio: false });
    tile.ctx.restore();
  }
}, 1000 / 24);

// ---------- text ----------
function textFields() {
  return `
    <label>Text <input id="f-text" dir="auto" placeholder="e.g. הפועל תל אביב" /></label>
    <label>Style <select id="f-tstyle">
      <option value="pulse">Pulse</option><option value="flash">Flash (swap colors)</option>
      <option value="glow">Neon glow</option><option value="ticker">Scrolling ticker</option>
      <option value="scarf">Scarf (stripes + scrolling text)</option></select></label>
    <div class="row colors">
      <label>Text color <input type="color" id="f-ca" /></label>
      <label>Background <input type="color" id="f-cb" /></label>
    </div>`;
}

function bindTextFields(s: Surface) {
  const txt = $<HTMLInputElement>('f-text');
  txt.value = s.text ?? '';
  txt.oninput = () => { s.text = txt.value; commit({ ui: false }); };
  txt.onchange = () => commit();
  const st = $<HTMLSelectElement>('f-tstyle');
  st.value = s.textStyle ?? 'pulse';
  st.onchange = () => { s.textStyle = st.value as TextStyle; commit(); };
  const ca = $<HTMLInputElement>('f-ca'), cb = $<HTMLInputElement>('f-cb');
  ca.value = s.colorA ?? '#ffffff';
  cb.value = s.colorB ?? '#e30613';
  ca.oninput = () => { s.colorA = ca.value; commit({ ui: false }); };
  cb.oninput = () => { s.colorB = cb.value; commit({ ui: false }); };
}

// ---------- image / video ----------
function mediaFields(s: Surface, kind: MediaKind) {
  const opts = sourcesOf(kind);
  if (s.media && kindOf(s.media) === kind && !opts.some(([src]) => src === s.media)) opts.push([s.media, mediaName(s.media)]);
  const label = kind === 'image' ? 'Image' : 'Video';
  return `
    <label>${label}
      <select id="f-media"><option value="">— choose —</option>${opts
        .map(([v, n]) => `<option value="${v}">${n.replace(/</g, '&lt;')}</option>`).join('')}</select>
    </label>
    <div class="row">
      <button id="f-pick">Choose file…</button>
      ${kind === 'video' ? '<button id="f-restart" title="Restart all videos from the start">⟲ Restart</button>' : ''}
      ${s.media?.startsWith('local:') ? '<button id="f-forget" class="danger" title="Delete this saved file from the browser">Forget file</button>' : ''}
    </div>
    <p class="hint">Files in the project's <code>media/</code> folder are kept across reloads. Files you choose or drop
      onto the preview are saved in this browser (address ${location.host}).</p>
    <label>Fit
      <select id="f-fit"><option value="stretch">Stretch to surface</option><option value="cover">Cover (crop)</option>
      <option value="contain">Contain (letterbox)</option></select>
    </label>
    ${kind === 'video' ? '<label class="check"><input type="checkbox" id="f-sound" /> Sound on stage (click the stage once to allow it)</label>' : ''}`;
}

function bindMediaFields(s: Surface, kind: MediaKind) {
  const media = $<HTMLSelectElement>('f-media');
  media.value = kindOf(s.media) === kind ? s.media ?? '' : '';
  media.onchange = () => { s.media = media.value || undefined; commit(); };
  $('f-pick').onclick = () => {
    restoreFs = stage.fullscreen && Date.now() - stage.lastSeen < 5000;
    filePicker.accept = `${kind}/*`;
    filePicker.click();
  };
  const fit = $<HTMLSelectElement>('f-fit');
  fit.value = s.fit ?? 'stretch';
  fit.onchange = () => { s.fit = fit.value as Fit; commit(); };
  const forget = document.getElementById('f-forget');
  if (forget && s.media?.startsWith('local:')) {
    const id = s.media.slice(6);
    let armed = false;
    forget.onclick = () => {
      // Two clicks instead of confirm(): a native dialog would also knock the stage out of fullscreen.
      if (!armed) {
        armed = true;
        forget.textContent = 'Click again to delete';
        setTimeout(() => { armed = false; forget.textContent = 'Forget file'; }, 3000);
        return;
      }
      forgetLocal(id);
      send({ type: 'media-forget', id });
      for (const x of state.surfaces) if (x.media === `local:${id}`) x.media = undefined;
      commit();
    };
  }
  if (kind === 'video') {
    $('f-restart').onclick = () => restartAll();
    const sound = $<HTMLInputElement>('f-sound');
    sound.checked = !!s.sound;
    sound.onchange = () => { s.sound = sound.checked; commit(); };
  }
}

function useLocalFile(file: File) {
  const s = selected();
  const kind: MediaKind | null = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : null;
  if (!s || !kind) return;
  const id = uid();
  addLocal(id, file.name, file, true);
  send({ type: 'media-blob', id, name: file.name, blob: file });
  s.scene = kind;
  s.media = `local:${id}`;
  commit();
}

const filePicker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,video/*' });
filePicker.onchange = () => {
  if (filePicker.files?.[0]) useLocalFile(filePicker.files[0]);
  filePicker.value = '';
  armFullscreenRestore();
};
filePicker.addEventListener('cancel', armFullscreenRestore);
preview.addEventListener('dragover', (e) => { e.preventDefault(); preview.classList.add('drop'); });
preview.addEventListener('dragleave', () => preview.classList.remove('drop'));
preview.addEventListener('drop', (e) => {
  e.preventDefault();
  preview.classList.remove('drop');
  const f = e.dataTransfer?.files[0];
  if (f) useLocalFile(f);
});
onLocalsChanged(() => renderUI());
loadSavedFiles();

$('add-surface').onclick = addSurface;
$<HTMLInputElement>('show-handles').onchange = (e) => {
  state.showHandles = (e.target as HTMLInputElement).checked;
  commit();
};
$<HTMLInputElement>('all-grid').onchange = (e) => {
  state.forceGrid = (e.target as HTMLInputElement).checked;
  commit();
};

// ---------- open stage on the projector ----------
type ScreenDetailed = Screen & { isPrimary: boolean; availLeft: number; availTop: number; label?: string };
let stageWin: Window | null = null;
const fsHint = $('fs-hint');

$('open-stage').onclick = async () => {
  let features = 'popup,width=1280,height=720';
  try {
    const w = window as unknown as { getScreenDetails?: () => Promise<{ screens: ScreenDetailed[] }> };
    if (w.getScreenDetails) {
      const { screens } = await w.getScreenDetails();
      const ext = screens.find((s) => !s.isPrimary);
      if (ext) features = `popup,left=${ext.availLeft},top=${ext.availTop},width=${ext.availWidth},height=${ext.availHeight}`;
    }
  } catch {
    /* permission denied or unsupported — fall back to a normal popup */
  }
  stageWin = window.open('/stage.html', 'projection-stage', features);
};

/**
 * Fullscreen needs a click inside the window that goes fullscreen. Chrome lets this click
 * be handed to the stage window with postMessage({ delegate: 'fullscreen' }).
 */
/** Hand this window's click to the stage so it may enter fullscreen. Needs a recent click/keypress here. */
function delegateFullscreen(): boolean {
  if (!stageWin || stageWin.closed) return false;
  const msg = { type: 'go-fullscreen' };
  try {
    stageWin.postMessage(msg, { targetOrigin: location.origin, delegate: 'fullscreen' } as WindowPostMessageOptions);
  } catch {
    stageWin.postMessage(msg, location.origin); // browser without capability delegation
  }
  return true;
}

$('fs-stage').onclick = () => {
  if (!delegateFullscreen()) {
    fsHint.textContent = 'No stage window from this page yet. Press "Open stage window" first, then this button again. ' +
      'Or click once anywhere on the projector image.';
  }
};

/**
 * Chrome drops the stage out of fullscreen while a native file dialog is open in this window.
 * Remember that, and put it back with the next click or key press here (that gesture is what
 * Chrome needs to allow fullscreen again).
 */
let restoreFs = false;
function armFullscreenRestore() {
  if (!restoreFs) return;
  delegateFullscreen(); // works if the browser still counts the dialog as a fresh gesture
  const again = () => {
    window.removeEventListener('pointerdown', again, true);
    window.removeEventListener('keydown', again, true);
    if (restoreFs && !stage.fullscreen) delegateFullscreen();
    restoreFs = false;
  };
  window.addEventListener('pointerdown', again, true);
  window.addEventListener('keydown', again, true);
}

layoutPreview();
commit();
renderStatus();
refreshPresets();
