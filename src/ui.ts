// 이 파일이 하는 일: 오른쪽 조작 패널(섹션별로 접기 가능)을 만들고 각 컨트롤을 state에 연결한다.
// 분할 비교선 드래그도 여기서 처리한다.
// 컨트롤은 "값 읽기(get) / 값 쓰기(set)" 함수 쌍으로 만들고, 값이 바뀌면 refreshUI()로 전체를 다시 표시한다.

import type { FilterName, WrapName } from './gl';
import { dirToAngles, type Vec3 } from './math';
import {
  FILTER_NAMES, LIGHT_DIRECTIONAL, LIGHT_POINT, LIGHT_SPOT, LIGHT_TYPES, MATERIAL_PRESETS, SHADING_MODELS, state,
  VIEW_MODES, WRAP_NAMES, type Light, type ObjectKind, type TextureKind,
} from './state';

export interface UIActions {
  resetCamera(): void;
  screenshot(): void;
}

// ───────────── 작은 DOM 헬퍼 ─────────────
const refreshers: (() => void)[] = [];

/** 모든 컨트롤의 표시값·보이기 여부를 state에 맞게 갱신 (프리셋 적용처럼 여러 값이 한꺼번에 바뀔 때) */
export function refreshUI(): void {
  for (const r of refreshers) r();
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  parent?.appendChild(e);
  return e;
}

type Visible = () => boolean;

function section(parent: HTMLElement, title: string, open = false): HTMLElement {
  const d = el('details', { open }, parent);
  el('summary', { textContent: title }, d);
  return el('div', { className: 'section-body' }, d);
}

function row(parent: HTMLElement, label: string, control: HTMLElement, visible?: Visible, value?: HTMLElement): void {
  const r = el('div', { className: 'row' }, parent);
  el('label', { textContent: label }, r);
  r.append(control, value ?? el('span'));
  if (visible) refreshers.push(() => { r.hidden = !visible(); });
}

function slider(parent: HTMLElement, label: string, min: number, max: number, step: number,
  get: () => number, set: (v: number) => void, visible?: Visible): void {
  const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step) });
  const value = el('span', { className: 'value' });
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
  input.addEventListener('input', () => { set(Number(input.value)); refreshUI(); });
  refreshers.push(() => { input.value = String(get()); value.textContent = get().toFixed(digits); });
  row(parent, label, input, visible, value);
}

function select<T extends string | number>(parent: HTMLElement, label: string, options: [T, string][],
  get: () => T, set: (v: T) => void, visible?: Visible): void {
  const s = el('select');
  for (const [v, text] of options) el('option', { value: String(v), textContent: text }, s);
  s.addEventListener('change', () => {
    const found = options.find(([v]) => String(v) === s.value);
    if (found) set(found[0]);
    refreshUI();
  });
  refreshers.push(() => { s.value = String(get()); });
  row(parent, label, s, visible);
}

function checkbox(parent: HTMLElement, label: string, get: () => boolean, set: (v: boolean) => void, visible?: Visible): void {
  const c = el('input', { type: 'checkbox' });
  c.addEventListener('change', () => { set(c.checked); refreshUI(); });
  refreshers.push(() => { c.checked = get(); });
  row(parent, label, c, visible);
}

const toHex = (c: Vec3): string =>
  '#' + c.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')).join('');
const fromHex = (h: string): Vec3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Vec3;

function color(parent: HTMLElement, label: string, get: () => Vec3, set: (v: Vec3) => void, visible?: Visible): void {
  const input = el('input', { type: 'color' });
  input.addEventListener('input', () => { set(fromHex(input.value)); refreshUI(); });
  refreshers.push(() => { input.value = toHex(get()); });
  row(parent, label, input, visible);
}

function buttons(parent: HTMLElement, items: [string, () => void][]): void {
  const box = el('div', { className: 'buttons' }, parent);
  for (const [text, onClick] of items) {
    el('button', { textContent: text }, box).addEventListener('click', () => { onClick(); refreshUI(); });
  }
}

const modelOptions = SHADING_MODELS.map((name, i): [number, string] => [i, name]);

// ───────────── 패널 구성 ─────────────
export function buildUI(actions: UIActions): void {
  const panel = document.getElementById('panel')!;
  const header = el('div', { className: 'panel-header' }, panel);
  const toggle = el('button', { textContent: '▶', title: '패널 접기/펴기' }, header);
  el('span', { textContent: 'LightLab 조작 패널' }, header);
  toggle.addEventListener('click', () => {
    panel.classList.toggle('collapsed');
    toggle.textContent = panel.classList.contains('collapsed') ? '◀' : '▶';
  });

  // 1. 물체
  const obj = section(panel, '물체', true);
  select<ObjectKind>(obj, '물체', [['sphere', '구'], ['cube', '정육면체'], ['torus', '토러스'], ['cylinder', '원기둥']],
    () => state.objectKind, (v) => { state.objectKind = v; });
  checkbox(obj, '자동 회전', () => state.autoRotate, (v) => { state.autoRotate = v; });
  checkbox(obj, '바닥 표시', () => state.showFloor, (v) => { state.showFloor = v; });

  // 2. 셰이딩
  const sh = section(panel, '셰이딩 모델', true);
  const modelSplit = () => state.split.enabled && state.split.mode === 'model';
  select(sh, '모델', modelOptions, () => state.shading, (v) => { state.shading = v; }, () => !modelSplit());
  checkbox(sh, '감마 보정 (sRGB)', () => state.gammaCorrect, (v) => { state.gammaCorrect = v; },
    () => !(state.split.enabled && state.split.mode === 'gamma'));
  checkbox(sh, '분할 비교', () => state.split.enabled, (v) => { state.split.enabled = v; });
  select<'model' | 'gamma'>(sh, '비교 종류', [['model', '셰이딩 모델 비교'], ['gamma', '감마 보정 끔 | 켬']],
    () => state.split.mode, (v) => { state.split.mode = v; }, () => state.split.enabled);
  select(sh, '왼쪽 모델', modelOptions, () => state.split.left, (v) => { state.split.left = v; }, modelSplit);
  select(sh, '오른쪽 모델', modelOptions, () => state.split.right, (v) => { state.split.right = v; }, modelSplit);
  el('p', { className: 'hint', textContent: '분할 비교: 화면의 흰 선을 드래그해 경계를 옮길 수 있습니다. 감마 보정을 켜면 조명은 선형 공간에서 계산하고 마지막에만 sRGB로 바꿉니다.' }, sh);

  // 3. 광원
  const lt = section(panel, '광원');
  slider(lt, '주변광 세기', 0, 1.5, 0.01, () => state.ambient, (v) => { state.ambient = v; });
  checkbox(lt, '궤도 회전', () => state.orbitLights, (v) => { state.orbitLights = v; });
  el('p', { className: 'hint', textContent: '화면의 광원 구를 마우스로 끌어 옮길 수 있습니다. Shift+드래그: 높이 고정(수평 이동), 드래그 중 휠: 앞뒤 이동. 스포트는 작은 타깃 구로 방향을, 방향광은 큰 구면 위 핸들로 방향을 바꿉니다.' }, lt);
  state.lights.forEach((l, i) => buildLightControls(lt, l, i));

  // 4. 재질
  const mt = section(panel, '재질');
  const custom = '기본 (사용자 정의)';
  select(mt, '프리셋', [[custom, custom], ...[...MATERIAL_PRESETS.keys()].map((k): [string, string] => [k, k])],
    () => state.materialPreset,
    (v) => {
      state.materialPreset = v;
      const m = MATERIAL_PRESETS.get(v);
      if (m) state.material = { ambient: [...m.ambient], diffuse: [...m.diffuse], specular: [...m.specular], shininess: m.shininess };
    });
  // 슬라이더로 값을 직접 바꾸면 프리셋 표시를 "사용자 정의"로 되돌린다
  const edit = (f: () => void) => { f(); state.materialPreset = custom; };
  color(mt, 'Ambient (k_a)', () => state.material.ambient, (v) => edit(() => { state.material.ambient = v; }));
  color(mt, 'Diffuse (k_d)', () => state.material.diffuse, (v) => edit(() => { state.material.diffuse = v; }));
  color(mt, 'Specular (k_s)', () => state.material.specular, (v) => edit(() => { state.material.specular = v; }));
  slider(mt, 'Shininess (n)', 1, 256, 1, () => state.material.shininess, (v) => edit(() => { state.material.shininess = v; }));
  el('p', { className: 'hint', textContent: 'PBR 모드에서는 k_d를 albedo, k_s를 F0(정면 반사율)로, n을 거칠기로 바꿔 사용합니다.' }, mt);

  // 5. 텍스처
  const tx = section(panel, '텍스처');
  const t = state.texture;
  select<TextureKind>(tx, '종류', [['none', '없음'], ['checker', '체커보드'], ['brick', '벽돌']],
    () => t.kind, (v) => { t.kind = v; });
  checkbox(tx, '물체에도 적용', () => t.onObject, (v) => { t.onObject = v; });
  select(tx, '필터', FILTER_NAMES.map((f): [FilterName, string] => [f, f]), () => t.filter, (v) => { t.filter = v; });
  select(tx, '랩 모드', WRAP_NAMES.map((w): [WrapName, string] => [w, w]), () => t.wrap, (v) => { t.wrap = v; });
  slider(tx, 'UV 반복 배율', 0.25, 8, 0.05, () => t.repeat, (v) => { t.repeat = v; });
  el('p', { className: 'hint', textContent: '바닥을 비스듬히 보면 NEAREST/LINEAR(밉맵 없음)에서 먼 곳이 지글거리는 앨리어싱이 보입니다. 랩 모드 차이는 배율을 2 이상으로 올려 물체에서 확인하세요.' }, tx);

  // 6. 노멀 맵
  const nm = section(panel, '노멀 맵');
  const n = state.normalMap;
  checkbox(nm, '사용', () => n.enabled, (v) => { n.enabled = v; });
  select<'brick' | 'dots'>(nm, '패턴', [['brick', '벽돌 줄눈'], ['dots', '원형 돌기']], () => n.pattern, (v) => { n.pattern = v; });
  slider(nm, '세기', 0, 3, 0.05, () => n.strength, (v) => { n.strength = v; });
  el('p', { className: 'hint', textContent: '픽셀 단위 조명 모델(Phong, Blinn-Phong, Toon, PBR)에서만 적용됩니다. 텍스처의 UV 반복 배율을 함께 따릅니다.' }, nm);

  // 7. 환경 매핑
  const env = section(panel, '환경 매핑');
  checkbox(env, '스카이박스 표시', () => state.showSky, (v) => { state.showSky = v; });
  select(env, '모드', [[0, '없음'], [1, '반사 (reflect)'], [2, '굴절 (refract)']], () => state.env.mode, (v) => { state.env.mode = v; });
  slider(env, '굴절률 (IOR)', 1, 2.5, 0.01, () => state.env.ior, (v) => { state.env.ior = v; }, () => state.env.mode === 2);
  slider(env, '섞는 비율', 0, 1, 0.01, () => state.env.mix, (v) => { state.env.mix = v; }, () => state.env.mode !== 0);
  el('p', { className: 'hint', textContent: '굴절 모드는 Fresnel(Schlick) 비율로 반사와 굴절을 섞습니다. 물 1.33, 유리 1.5, 다이아몬드 2.42.' }, env);

  // 8. 디버그
  const dbg = section(panel, '디버그 보기');
  select(dbg, '보기 모드', VIEW_MODES.map((m, i): [number, string] => [i, m]), () => state.viewMode, (v) => { state.viewMode = v; });
  checkbox(dbg, '와이어프레임', () => state.wireframe, (v) => { state.wireframe = v; });
  checkbox(dbg, '비균등 스케일', () => state.nonUniformScale, (v) => { state.nonUniformScale = v; });
  checkbox(dbg, '법선 행렬 끄기 (오류 시연)', () => state.wrongNormalMatrix, (v) => { state.wrongNormalMatrix = v; });
  el('p', { className: 'hint', textContent: '"비균등 스케일"을 켠 상태에서 "법선 행렬 끄기"를 켜면, 법선을 모델 행렬로 잘못 변환했을 때 조명이 틀어지는 모습을 볼 수 있습니다 (법선 보기 모드와 함께 비교).' }, dbg);

  // 9. 기타
  const etc = section(panel, '기타 · 도움말', true);
  buttons(etc, [['스크린샷 저장 (PNG)', actions.screenshot], ['카메라 초기화', actions.resetCamera]]);
  el('p', {
    className: 'hint',
    innerHTML: '빈 곳 왼쪽 드래그: 회전 · 휠: 줌 · 오른쪽 드래그(또는 Shift+드래그): 이동<br>'
      + '광원 구 드래그: 광원 이동 (Shift: 수평만, 휠: 앞뒤)<br><b>H</b> 키: UI 숨기기/보이기 (발표용)',
  }, etc);

  initSplitHandle();
  initKeyboard();
  refreshUI();
}

// ───────────── 단축키 ─────────────
function initKeyboard(): void {
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
    if (e.key === 'h' || e.key === 'H' || e.key === 'ㅗ') document.body.classList.toggle('ui-hidden'); // ㅗ: 한글 자판의 H 자리
  });
}

// ───────────── 왼쪽 위 오버레이 ─────────────
export interface FrameStats {
  fps: number;
  frameMs: number;   // 프레임 간격 (모니터 주사율에 묶임)
  cpuMs: number;     // 한 프레임을 그리는 데 쓴 CPU 시간 (draw 호출 제출까지)
  width: number;     // 실제 렌더링 해상도 (캔버스 픽셀)
  height: number;
  dpr: number;       // 적용된 devicePixelRatio (최대 1.5)
  objectVertices: number;
  objectTriangles: number;
  sceneVertices: number;
  sceneTriangles: number;
}

type OverlayKey = 'perf' | 'res' | 'object' | 'scene' | 'model' | 'gpu' | 'warn';
const overlayLines = {} as Record<OverlayKey, HTMLDivElement>;

/** 실제 사용 중인 GPU 이름을 표시하고, 소프트웨어 렌더러면 경고를 띄운다 */
export function initOverlay(gpuName: string): void {
  const overlay = document.getElementById('overlay')!;
  for (const key of ['perf', 'res', 'object', 'scene', 'model', 'gpu', 'warn'] as const) {
    overlayLines[key] = el('div', { className: key }, overlay);
  }
  overlayLines.perf.textContent = 'FPS 측정 중…';
  overlayLines.gpu.textContent = `GPU: ${gpuName}`;
  // 이 이름들은 GPU 대신 CPU로 그리는 소프트웨어 렌더러 → 매우 느림
  const software = /swiftshader|llvmpipe|basic render/i.test(gpuName);
  overlayLines.warn.textContent = software ? '⚠ 하드웨어 가속이 꺼져 있음 (브라우저 설정에서 그래픽 가속을 켜세요)' : '';
  overlayLines.warn.hidden = !software;
}

const fmt = (n: number) => n.toLocaleString('ko-KR');

export function updateOverlay(s: FrameStats): void {
  overlayLines.perf.textContent = `FPS ${s.fps.toFixed(1)} · 프레임 ${s.frameMs.toFixed(2)} ms · CPU ${s.cpuMs.toFixed(2)} ms`;
  overlayLines.res.textContent = `해상도 ${s.width}×${s.height} (DPR ${s.dpr.toFixed(2)})`;
  overlayLines.object.textContent = `물체: 정점 ${fmt(s.objectVertices)} · 삼각형 ${fmt(s.objectTriangles)}`;
  overlayLines.scene.textContent = `장면 전체: 정점 ${fmt(s.sceneVertices)} · 삼각형 ${fmt(s.sceneTriangles)}`;
  const [left, right] = splitLabels();
  overlayLines.model.textContent = state.split.enabled
    ? `셰이딩: ${left} | ${right}`
    : `셰이딩: ${SHADING_MODELS[state.shading]} · 감마 보정 ${state.gammaCorrect ? '켬' : '끔'}`;
}

/** 분할 비교의 왼쪽/오른쪽 이름 */
function splitLabels(): [string, string] {
  if (state.split.mode === 'gamma') {
    const m = SHADING_MODELS[state.shading];
    return [`${m} · 감마 끔`, `${m} · 감마 켬`];
  }
  const g = state.gammaCorrect ? ' · 감마 켬' : '';
  return [SHADING_MODELS[state.split.left] + g, SHADING_MODELS[state.split.right] + g];
}

function buildLightControls(parent: HTMLElement, l: Light, i: number): void {
  const d = el('details', { open: i === 0 }, parent);
  el('summary', { textContent: `광원 ${i + 1}` }, d);
  const body = el('div', { className: 'section-body' }, d);
  const hasPos = () => l.type !== LIGHT_DIRECTIONAL;
  const hasDir = () => l.type !== LIGHT_POINT;
  const isSpot = () => l.type === LIGHT_SPOT;

  checkbox(body, '켜기', () => l.enabled, (v) => { l.enabled = v; });
  select(body, '종류', LIGHT_TYPES.map((t, k): [number, string] => [k, t]), () => l.type, (v) => { l.type = v; });
  color(body, '색', () => l.color, (v) => { l.color = v; });
  slider(body, '세기', 0, 3, 0.01, () => l.intensity, (v) => { l.intensity = v; });
  (['X', 'Y', 'Z'] as const).forEach((axis, k) =>
    slider(body, `위치 ${axis}`, -6, 6, 0.1, () => l.position[k], (v) => { l.position[k] = v; }, hasPos));
  slider(body, '방향 방위각', -180, 180, 1, () => l.azimuth, (v) => { l.azimuth = v; }, hasDir);
  slider(body, '방향 고도각', -90, 90, 1, () => l.elevation, (v) => { l.elevation = v; }, hasDir);
  slider(body, '감쇠 constant', 0, 2, 0.01, () => l.attenuation[0], (v) => { l.attenuation[0] = v; }, hasPos);
  slider(body, '감쇠 linear', 0, 1, 0.005, () => l.attenuation[1], (v) => { l.attenuation[1] = v; }, hasPos);
  slider(body, '감쇠 quadratic', 0, 1, 0.001, () => l.attenuation[2], (v) => { l.attenuation[2] = v; }, hasPos);
  slider(body, '내부 원뿔 각', 1, 60, 1, () => l.innerDeg, (v) => { l.innerDeg = v; l.outerDeg = Math.max(l.outerDeg, v); }, isSpot);
  slider(body, '외부 원뿔 각', 1, 80, 1, () => l.outerDeg, (v) => { l.outerDeg = v; l.innerDeg = Math.min(l.innerDeg, v); }, isSpot);
  const aimRow = el('div', { className: 'buttons' }, body);
  el('button', { textContent: '원점을 향하게' }, aimRow).addEventListener('click', () => {
    [l.azimuth, l.elevation] = dirToAngles([-l.position[0], -l.position[1], -l.position[2]]);
    l.targetDistance = Math.hypot(...l.position); // 타깃 핸들이 원점에 오도록
    refreshUI();
  });
  refreshers.push(() => { aimRow.hidden = !isSpot(); });
}

// ───────────── 분할 비교선 ─────────────
function initSplitHandle(): void {
  const handle = document.getElementById('split-handle')!;
  const left = document.getElementById('split-left-label')!;
  const right = document.getElementById('split-right-label')!;
  refreshers.push(() => {
    handle.hidden = !state.split.enabled;
    handle.style.left = `${state.split.x * 100}%`;
    [left.textContent, right.textContent] = splitLabels();
  });
  let dragging = false;
  handle.addEventListener('pointerdown', (e) => { dragging = true; handle.setPointerCapture(e.pointerId); });
  handle.addEventListener('pointerup', (e) => { dragging = false; handle.releasePointerCapture(e.pointerId); });
  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    state.split.x = Math.min(0.95, Math.max(0.05, e.clientX / window.innerWidth));
    refreshUI();
  });
}
