// 이 파일이 하는 일: WebGL2 초기화, 메시·셰이더 준비, 매 프레임 장면을 그리는 렌더 루프.
// 상태(state.ts)를 읽어 uniform을 설정하고, 하늘 → 바닥 → 물체 → 와이어프레임 → 광원 표시 순서로 그린다.

import { OrbitCamera } from './camera';
import {
  createCubemap, createMesh, createTexture2D, drawMesh, drawMeshLines, LineDrawer, setSampling, ShaderProgram,
  type Mesh,
} from './gl';
import { DIR_SPHERE_RADIUS, LightDragController, lightHandles } from './lightDrag';
import { distanceToRay, screenToRay, worldToScreen } from './picking';
import {
  brickHeight, dotsHeight, heightToNormalMap, makeBrick, makeChecker, makeSkyCubemap, TEX_SIZE,
} from './textures';
import { makeCube, makeCylinder, makePlane, makeSphere, makeTorus } from './geometry';
import {
  anglesToDir, invert, mat3FromMat4, multiply, normalMatrix, rotationX, rotationY, scale, scaling, translation,
  type Mat4, type Vec3,
} from './math';
import { orbitLight, state, type Material, type ObjectKind } from './state';
import { OBJECT_FS, OBJECT_VS } from './shaders/object';
import { SKY_FS, SKY_VS } from './shaders/sky';
import { UNLIT_FS, UNLIT_VS } from './shaders/unlit';
import { buildUI, initOverlay, refreshUI, updateOverlay } from './ui';
import { srgbToLinear } from './color';

// ───────────── 초기화 ─────────────
const canvas = document.getElementById('gl') as HTMLCanvasElement;

function getContext(): WebGL2RenderingContext {
  const ctx = canvas.getContext('webgl2', { antialias: true });
  if (!ctx) {
    document.body.innerHTML = '<p class="fatal">이 브라우저는 WebGL2를 지원하지 않습니다.</p>';
    throw new Error('WebGL2 미지원');
  }
  return ctx;
}
const gl = getContext();

const objectProgram = new ShaderProgram(gl, OBJECT_VS, OBJECT_FS);
const unlitProgram = new ShaderProgram(gl, UNLIT_VS, UNLIT_FS);
const skyProgram = new ShaderProgram(gl, SKY_VS, SKY_FS);

// 샘플러가 읽을 텍스처 유닛 번호는 한 번만 정해 두면 된다.
// (sampler2D와 samplerCube가 같은 유닛을 가리키면 그리기 오류가 나므로 반드시 다르게)
objectProgram.use();
objectProgram.setInt('uTexture', 0);
objectProgram.setInt('uNormalMap', 1);
objectProgram.setInt('uEnvMap', 2);
skyProgram.use();
skyProgram.setInt('uEnvMap', 2);
const emptyVao = gl.createVertexArray(); // 스카이박스: 정점 속성 없이 gl_VertexID만 사용

const meshes: Record<ObjectKind, Mesh> = {
  sphere: createMesh(gl, makeSphere()),
  cube: createMesh(gl, makeCube()),
  torus: createMesh(gl, makeTorus()),
  cylinder: createMesh(gl, makeCylinder()),
};
const floorMesh = createMesh(gl, makePlane(25, 40));
const lightBulbMesh = createMesh(gl, makeSphere(0.08, 16, 8)); // 광원 핸들(위치 표시)용 작은 구
const unitSphereMesh = createMesh(gl, makeSphere(1, 24, 12));   // 방향광 드래그 중 보여 주는 가상의 구 (와이어)
const lineDrawer = new LineDrawer(gl);

// 색 텍스처는 같은 픽셀 데이터로 두 벌을 만든다 (텍스처 유닛 0).
//   plain: RGBA8        → 감마 보정 끔 (기존 방식: 바이트 값을 그대로 0~1로 읽음)
//   srgb : SRGB8_ALPHA8 → 감마 보정 켬 (읽을 때 GPU가 sRGB → 선형으로 디코딩)
// 텍스처의 내부 포맷은 만든 뒤 바꿀 수 없고, 분할 비교(감마 끔 | 켬)에서는 한 프레임에 둘 다 필요하기 때문.
const checkerData = makeChecker();
const brickData = makeBrick();
const colorTextures = {
  checker: { plain: createTexture2D(gl, TEX_SIZE, checkerData), srgb: createTexture2D(gl, TEX_SIZE, checkerData, true) },
  brick: { plain: createTexture2D(gl, TEX_SIZE, brickData), srgb: createTexture2D(gl, TEX_SIZE, brickData, true) },
};
// 높이 데이터로 만든 노멀 맵 (텍스처 유닛 1). 감마 설정과 관계없이 항상 RGBA8(선형).
// 노멀 맵은 색이 아니라 벡터를 [0,1]에 담은 "데이터"다. sRGB로 저장하면 GPU가 읽을 때
// 곡선 변환을 걸어 값이 바뀐다. 예: 평평한 면의 0.5 → 약 0.214 → 법선 성분이 0이 아니라 −0.57이 되어 표면이 기울어 보인다.
// 높이 맵·거칠기 맵 같은 다른 데이터 텍스처도 같은 이유로 선형 포맷을 쓴다.
const normalMaps = {
  brick: createTexture2D(gl, TEX_SIZE, heightToNormalMap(brickHeight())),
  dots: createTexture2D(gl, TEX_SIZE, heightToNormalMap(dotsHeight())),
};
// 하늘 큐브맵 (텍스처 유닛 2) — 배경과 반사·굴절에 함께 사용. 색이므로 역시 두 벌.
const SKY_SIZE = 256;
const skyFaces = makeSkyCubemap(SKY_SIZE);
const envMaps = {
  plain: createCubemap(gl, SKY_SIZE, skyFaces),
  srgb: createCubemap(gl, SKY_SIZE, skyFaces, true),
};

const FLOOR_Y = -1.25;
const FLOOR_UV_SCALE = 15; // 바닥은 넓으므로 텍스처를 더 많이 반복 → 먼 곳에서 필터링 차이가 잘 보임
const FLOOR_MATRIX = translation(0, FLOOR_Y, 0);
const FLOOR_MATERIAL: Material = {
  ambient: [0.3, 0.3, 0.3],
  diffuse: [0.75, 0.75, 0.75],
  specular: [0.25, 0.25, 0.25],
  shininess: 16,
};

const camera = new OrbitCamera();
// 광원 드래그가 카메라보다 먼저 클릭을 확인한다 (광원을 잡으면 카메라는 회전하지 않음)
const lightDrag = new LightDragController(canvas, camera, state.lights, () => refreshUI());
camera.attach(canvas, {
  onPointerDown: (e) => lightDrag.tryStart(e),
  blocksWheel: () => lightDrag.blocksWheel(),
});

gl.enable(gl.DEPTH_TEST);
gl.enable(gl.CULL_FACE); // 뒷면 삼각형은 그리지 않음 (반시계 = 앞면)

// ───────────── 프레임마다 바뀌는 값 ─────────────
let objectAngle = 0; // 물체 자동 회전 각

/** 물체의 모델 행렬 = 회전 · (선택) 비균등 스케일.  곱하는 순서상 스케일이 먼저 적용된다 */
function objectMatrix(): Mat4 {
  const rotation = multiply(rotationY(objectAngle), rotationX(0.35));
  return state.nonUniformScale ? multiply(rotation, scaling(1.6, 0.6, 1)) : rotation;
}

// ───────────── uniform 설정 ─────────────
// gamma = 이번에 그리는 화면(또는 분할 화면의 한쪽)에 감마 보정을 적용하는지.
// 켜져 있으면 UI의 색(sRGB)을 CPU에서 선형으로 바꿔 보낸다 (이유는 color.ts 참고).
// 세기(intensity)·주변광 세기 같은 배율은 이미 선형 값이라 변환하지 않는다.
const toShaderColor = (c: Vec3, gamma: boolean): Vec3 => (gamma ? srgbToLinear(c) : c);

function setLightUniforms(p: ShaderProgram, gamma: boolean): void {
  p.setFloat('uAmbient', state.ambient);
  state.lights.forEach((l, i) => {
    const pre = `uLights[${i}].`;
    p.setBool(pre + 'enabled', l.enabled);
    p.setInt(pre + 'type', l.type);
    p.setVec3(pre + 'color', scale(toShaderColor(l.color, gamma), l.intensity));
    p.setVec3(pre + 'position', l.position);
    p.setVec3(pre + 'direction', anglesToDir(l.azimuth, l.elevation));
    p.setVec3(pre + 'attenuation', l.attenuation);
    p.setFloat(pre + 'cosInner', Math.cos((l.innerDeg * Math.PI) / 180));
    p.setFloat(pre + 'cosOuter', Math.cos((Math.max(l.outerDeg, l.innerDeg) * Math.PI) / 180));
  });
}

function setMaterial(p: ShaderProgram, m: Material, gamma: boolean): void {
  p.setVec3('uMatAmbient', toShaderColor(m.ambient, gamma));
  p.setVec3('uMatDiffuse', toShaderColor(m.diffuse, gamma));
  p.setVec3('uMatSpecular', toShaderColor(m.specular, gamma));
  p.setFloat('uShininess', m.shininess);
}

/** 조명을 받는 메시 하나 그리기 (물체 또는 바닥) */
function drawLit(mesh: Mesh, model: Mat4, material: Material, isFloor: boolean, gamma: boolean): void {
  const p = objectProgram;
  const t = state.texture;
  p.setMat4('uModelMatrix', model);
  // 올바른 방법: 역전치 행렬.  "오류 시연"이 켜지면 모델 행렬의 3x3을 그대로 쓴다 (비균등 스케일에서 틀어짐)
  p.setMat3('uNormalMatrix', state.wrongNormalMatrix && !isFloor ? mat3FromMat4(model) : normalMatrix(model));
  setMaterial(p, material, gamma);
  p.setBool('uUseTexture', t.kind !== 'none' && (isFloor || t.onObject));
  p.setFloat('uUvScale', t.repeat * (isFloor ? FLOOR_UV_SCALE : 1));
  p.setInt('uEnvMode', isFloor ? 0 : state.env.mode); // 환경 매핑은 물체에만
  drawMesh(gl, mesh);
}

function bindTextures(p: ShaderProgram, gamma: boolean): void {
  const variants = colorTextures[state.texture.kind === 'brick' ? 'brick' : 'checker'];
  const tex = gamma ? variants.srgb : variants.plain;
  setSampling(gl, tex, state.texture.filter, state.texture.wrap);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);

  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, gamma ? envMaps.srgb : envMaps.plain);
  p.setBool('uGammaCorrect', gamma);

  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, normalMaps[state.normalMap.pattern]);
  p.setBool('uUseNormalMap', state.normalMap.enabled);
  p.setFloat('uNormalStrength', state.normalMap.strength);

  p.setFloat('uIor', state.env.ior);
  p.setFloat('uEnvMix', state.env.mix);
}

// ───────────── 장면 그리기 ─────────────
interface FrameInfo { viewProj: Mat4; eye: Vec3; skyInvViewProj: Mat4 }

function drawSky(f: FrameInfo, gamma: boolean): void {
  // 배경이므로 깊이 버퍼를 건드리지 않고 가장 먼저 그린다
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  skyProgram.use();
  skyProgram.setMat4('uInvViewProj', f.skyInvViewProj);
  skyProgram.setBool('uGammaCorrect', gamma);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, gamma ? envMaps.srgb : envMaps.plain);
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
}

/** 장면 한 벌 그리기. 분할 비교에서는 scissor 영역을 바꿔 가며 두 번 호출된다 */
function drawScene(shadingModel: number, gamma: boolean, f: FrameInfo): void {
  // 디버그 보기 모드에서는 배경이 헷갈리지 않도록 하늘을 그리지 않는다
  if (state.showSky && state.viewMode === 0) drawSky(f, gamma);

  const p = objectProgram;
  p.use();
  p.setMat4('uViewProj', f.viewProj);
  p.setVec3('uCameraPos', f.eye);
  p.setInt('uShadingModel', shadingModel);
  p.setInt('uViewMode', state.viewMode);
  p.setFloat('uNear', camera.near);
  p.setFloat('uFar', camera.far);
  p.setFloat('uDepthRange', camera.distance + 8);
  setLightUniforms(p, gamma);
  bindTextures(p, gamma);

  if (state.showFloor) drawLit(floorMesh, FLOOR_MATRIX, FLOOR_MATERIAL, true, gamma);

  const objMesh = meshes[state.objectKind];
  const objMat = objectMatrix();
  // 와이어프레임을 겹쳐 그릴 때: 면을 깊이상 살짝 뒤로 밀어(polygon offset) 선이 면에 묻히지 않게 한다
  if (state.wireframe) gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1, 1);
  drawLit(objMesh, objMat, state.material, false, gamma);
  gl.disable(gl.POLYGON_OFFSET_FILL);

  unlitProgram.use();
  unlitProgram.setMat4('uViewProj', f.viewProj);

  // 와이어프레임: 삼각형 인덱스에서 뽑은 "선 인덱스 버퍼"로 gl.LINES 그리기
  if (state.wireframe) {
    unlitProgram.setMat4('uModelMatrix', objMat);
    unlitProgram.setVec3('uColor', [0.15, 1, 0.55]);
    drawMeshLines(gl, objMesh);
  }

  drawLightHandles();
}

/**
 * 광원 핸들 그리기: 점광원·스포트 위치, 스포트 타깃, 방향광 방향 + 방향선.
 * 핸들은 편집 도구라서 깊이 테스트를 끄고 항상 맨 위에 그린다 (피킹도 가려짐을 따지지 않음).
 * 색은 화면에 보이는 표시용 색이라 감마 보정과 관계없이 변환도 인코딩도 하지 않는다 (두 모드에서 같게 보임).
 */
function drawLightHandles(): void {
  gl.disable(gl.DEPTH_TEST);
  const identity = translation(0, 0, 0);
  for (const h of lightHandles(state.lights)) {
    const l = state.lights[h.light];
    const base = scale(l.color, 1 / Math.max(...l.color, 1e-3)); // 가장 밝은 채널을 1로
    const highlight = lightDrag.isHighlighted(h);

    // 방향선: 스포트는 위치 → 타깃, 방향광은 핸들 → 원점 (빛이 나아가는 방향)
    if (h.kind === 'target' || h.kind === 'direction') {
      unlitProgram.setMat4('uModelMatrix', identity);
      unlitProgram.setVec3('uColor', scale(base, 0.7));
      lineDrawer.draw(h.kind === 'target' ? l.position : h.pos, h.kind === 'target' ? h.pos : [0, 0, 0]);
    }
    // 방향광을 끄는 동안에는 핸들이 움직이는 가상의 구를 흐리게 보여 준다
    if (h.kind === 'direction' && lightDrag.dragging?.light === h.light) {
      unlitProgram.setMat4('uModelMatrix', scaling(DIR_SPHERE_RADIUS, DIR_SPHERE_RADIUS, DIR_SPHERE_RADIUS));
      unlitProgram.setVec3('uColor', [0.3, 0.33, 0.4]);
      drawMeshLines(gl, unitSphereMesh);
    }

    const size = (h.kind === 'target' ? 0.7 : 1) * (highlight ? 1.6 : 1);
    unlitProgram.setMat4('uModelMatrix', multiply(translation(h.pos[0], h.pos[1], h.pos[2]), scaling(size, size, size)));
    unlitProgram.setVec3('uColor', highlight ? [1, 1, 1] : h.kind === 'target' ? scale(base, 0.6) : base);
    drawMesh(gl, lightBulbMesh);
  }
  gl.enable(gl.DEPTH_TEST);
}

// ───────────── 렌더 루프 ─────────────
function resizeCanvas(): void {
  // 고해상도 화면에서도 가볍도록 devicePixelRatio를 최대 1.5로 제한
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

/** 실제 사용 중인 GPU 이름 (확장이 없으면 브라우저가 알려 주는 일반 이름) */
function gpuName(): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** 장면 전체에서 이번 프레임에 그리는 정점·삼각형 수 (분할 모드면 두 번 그리지만 장면 기준으로 한 번만 셈) */
function sceneCounts(): { vertices: number; triangles: number } {
  const parts: Mesh[] = [meshes[state.objectKind]];
  if (state.showFloor) parts.push(floorMesh);
  for (let i = lightHandles(state.lights).length; i > 0; i--) parts.push(lightBulbMesh);
  return {
    vertices: parts.reduce((s, m) => s + m.vertexCount, 0),
    triangles: parts.reduce((s, m) => s + m.triangleCount, 0),
  };
}

let screenshotRequested = false;

/** 그리기 직후(같은 프레임 안)에 읽어야 내용이 남아 있다 (preserveDrawingBuffer 없이도 동작) */
function saveScreenshot(): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lightlab-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/png');
}

let lastTime = performance.now();
let fpsFrames = 0;
let fpsStart = lastTime;
let cpuMsSum = 0;
let lastOrbitRefresh = 0;

function frame(now: number): void {
  const cpuStart = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  if (state.autoRotate) objectAngle += dt * 0.5;
  if (state.orbitLights) {
    // 궤도 회전: 지금 마우스로 끌고 있는 광원만 건너뛴다.
    // 놓으면 놓은 위치에서 다시 회전을 이어 간다 (상태 값 자체를 돌리기 때문).
    state.lights.forEach((l, i) => { if (!lightDrag.isDragging(i)) orbitLight(l, dt * 0.8); });
    if (now - lastOrbitRefresh > 100) { // 슬라이더 표시는 초당 10번만 갱신 (DOM 갱신 비용 절약)
      lastOrbitRefresh = now;
      refreshUI();
    }
  }

  resizeCanvas();
  const w = canvas.width;
  const h = canvas.height;
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.08, 0.09, 0.11, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const proj = camera.projection(w / h);
  const view = camera.view();
  const viewRotOnly = view.slice() as Mat4; // 스카이박스: 카메라가 움직여도 하늘은 무한히 멀리 있으므로 이동 제거
  viewRotOnly[12] = viewRotOnly[13] = viewRotOnly[14] = 0;
  const f: FrameInfo = {
    viewProj: multiply(proj, view),
    eye: camera.eye(),
    skyInvViewProj: invert(multiply(proj, viewRotOnly)),
  };
  if (state.split.enabled) {
    // 분할 비교: scissor 사각형 밖의 픽셀은 그려지지 않는다.
    // 같은 카메라·같은 뷰포트로 장면을 두 번 그리되, 왼쪽/오른쪽 영역에 다른 설정을 쓴다.
    //   'model' 모드: 왼쪽/오른쪽 셰이딩 모델이 다름 (감마는 공통 토글을 따름)
    //   'gamma' 모드: 같은 셰이딩 모델로 왼쪽 = 감마 보정 끔, 오른쪽 = 켬
    const gammaMode = state.split.mode === 'gamma';
    const sx = Math.round(state.split.x * w);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, sx, h);
    drawScene(gammaMode ? state.shading : state.split.left, gammaMode ? false : state.gammaCorrect, f);
    gl.scissor(sx, 0, w - sx, h);
    drawScene(gammaMode ? state.shading : state.split.right, gammaMode ? true : state.gammaCorrect, f);
    gl.disable(gl.SCISSOR_TEST);
  } else {
    drawScene(state.shading, state.gammaCorrect, f);
  }

  if (screenshotRequested) {
    screenshotRequested = false;
    saveScreenshot();
  }

  // 0.5초마다 평균을 내서 오버레이 갱신
  cpuMsSum += performance.now() - cpuStart;
  fpsFrames++;
  if (now - fpsStart >= 500) {
    const fps = (fpsFrames * 1000) / (now - fpsStart);
    const counts = sceneCounts();
    const obj = meshes[state.objectKind];
    updateOverlay({
      fps,
      frameMs: 1000 / fps,
      cpuMs: cpuMsSum / fpsFrames,
      width: canvas.width,
      height: canvas.height,
      dpr: Math.min(window.devicePixelRatio || 1, 1.5),
      objectVertices: obj.vertexCount,
      objectTriangles: obj.triangleCount,
      sceneVertices: counts.vertices,
      sceneTriangles: counts.triangles,
    });
    fpsFrames = 0;
    cpuMsSum = 0;
    fpsStart = now;
    const err = gl.getError(); // 0.5초마다 한 번만 확인 (getError는 GPU 동기화를 일으켜 느림)
    if (err !== gl.NO_ERROR) console.error('WebGL 오류 코드:', err);
  }
  requestAnimationFrame(frame);
}

initOverlay(gpuName());
buildUI({
  resetCamera: () => camera.reset(),
  screenshot: () => { screenshotRequested = true; },
});
requestAnimationFrame(frame);

// 발표 중 브라우저 콘솔에서 값을 바꿔 볼 수 있도록 노출 (예: lightlab.state.shading = 3)
// 값을 바꾼 뒤 lightlab.refreshUI()를 부르면 패널 표시도 갱신된다.
// picking·lightHandles·viewProj는 피킹 검증(월드 → 화면 → 광선)을 콘솔에서 해 볼 수 있도록 노출한 것.
(window as unknown as { lightlab: unknown }).lightlab = {
  state, camera, refreshUI,
  picking: { screenToRay, worldToScreen, distanceToRay },
  lightHandles: () => lightHandles(state.lights),
  viewProj: () => multiply(camera.projection(canvas.width / canvas.height), camera.view()),
  invert,
};
