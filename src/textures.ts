// 이 파일이 하는 일: 외부 이미지 없이 텍스처를 코드로 만든다.
// 체커보드·벽돌 색 텍스처, 높이 데이터 → 노멀 맵 변환, 하늘 큐브맵 6면을 픽셀 배열(RGBA)로 생성한다.
// 배열의 0번째 행이 텍스처 좌표 v = 0 쪽이다 (UNPACK_FLIP_Y를 쓰지 않음).

import type { Vec3 } from './math';

export const TEX_SIZE = 512;

/** 픽셀마다 fn(x, y) → RGB(0~1)를 계산해 RGBA 바이트 배열로 만든다 */
function makeImage(size: number, fn: (x: number, y: number) => Vec3): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = fn(x, y);
      const i = (y * size + x) * 4;
      data[i] = Math.round(Math.min(1, Math.max(0, c[0])) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, c[1])) * 255);
      data[i + 2] = Math.round(Math.min(1, Math.max(0, c[2])) * 255);
      data[i + 3] = 255;
    }
  }
  return data;
}

const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 정수 → [0,1) 의사 난수 (벽돌마다 색을 조금씩 다르게) */
const hash = (n: number): number => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

// ───────────── 체커보드 ─────────────
/** 8×8 체커보드. 왼쪽 위 한 칸만 주황색 → MIRRORED_REPEAT에서 뒤집히는 모습이 잘 보인다 */
export function makeChecker(size = TEX_SIZE, cells = 8): Uint8Array {
  const cell = size / cells;
  return makeImage(size, (x, y) => {
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    if (cx === 0 && cy === 0) return [0.95, 0.55, 0.15];
    return (cx + cy) % 2 === 0 ? [0.9, 0.9, 0.9] : [0.15, 0.16, 0.2];
  });
}

// ───────────── 벽돌 ─────────────
const BRICK_W = 128;
const BRICK_H = 64;
const MORTAR = 8;  // 줄눈 두께 (픽셀)
const BEVEL = 10;  // 벽돌 가장자리가 둥글게 내려가는 폭

/** 벽돌 배치: 줄눈까지의 거리(edge)와 벽돌 번호. 홀수 줄은 반 칸 밀어서 엇갈리게 쌓는다 */
function brickAt(size: number, x: number, y: number): { edge: number; id: number } {
  const row = Math.floor(y / BRICK_H);
  const xs = (x + (row % 2) * (BRICK_W / 2)) % size;
  const lx = xs % BRICK_W;
  const ly = y % BRICK_H;
  const edge = Math.min(lx, BRICK_W - lx, ly, BRICK_H - ly) - MORTAR / 2;
  return { edge, id: row * 16 + Math.floor(xs / BRICK_W) };
}

// ───────────── 하늘 큐브맵 ─────────────
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const PILLAR_COLORS: Vec3[] = [[0.9, 0.2, 0.2], [0.95, 0.6, 0.1], [0.95, 0.9, 0.2], [0.2, 0.8, 0.3], [0.2, 0.75, 0.9], [0.8, 0.3, 0.85]];
const SUN: Vec3 = (() => { const s: Vec3 = [0.4, 0.5, -0.75]; const l = Math.hypot(...s); return [s[0] / l, s[1] / l, s[2] / l]; })();

/** 방향 d(단위 벡터)로 바라본 하늘의 색: 그라데이션 + 태양 + 색 기둥 6개 + 체커 바닥 */
function skyColor(d: Vec3): Vec3 {
  if (d[1] >= 0) {
    let c = mix3([0.85, 0.88, 0.95], [0.18, 0.38, 0.78], Math.sqrt(d[1])); // 지평선 → 천정
    // 지평선 위의 색 기둥: 반사·굴절된 모습을 알아보기 쉽게
    const sector = ((Math.atan2(d[0], d[2]) / (2 * Math.PI) + 1) * 6) % 6;
    const frac = sector - Math.floor(sector);
    if (d[1] < 0.3 && frac > 0.46 && frac < 0.54) c = PILLAR_COLORS[Math.floor(sector)];
    const s = Math.max(0, d[0] * SUN[0] + d[1] * SUN[1] + d[2] * SUN[2]);
    const glow = Math.pow(s, 64) * 0.6 + (s > 0.997 ? 1 : 0);
    return [c[0] + glow, c[1] + glow * 0.95, c[2] + glow * 0.8];
  }
  // 땅: 아래로 향한 시선이 y = -1 평면과 만나는 점 (x, z) = d.xz / -d.y 의 체커 무늬
  const t = -1 / d[1];
  const check = (Math.floor(d[0] * t) + Math.floor(d[2] * t)) & 1;
  const ground: Vec3 = check ? [0.45, 0.42, 0.38] : [0.22, 0.21, 0.2];
  // 지평선 근처는 칸이 텍셀보다 작아져 깨지므로(앨리어싱) 회색으로 흐리게 섞는다
  return mix3([0.6, 0.6, 0.62], ground, smoothstep(0.05, 0.4, -d[1]));
}

/**
 * 큐브맵 6면 (+X, −X, +Y, −Y, +Z, −Z 순서).
 * 각 면의 텍셀 (s, t) ∈ [−1, 1]² 이 가리키는 3D 방향은 OpenGL 명세의 큐브맵 좌표 표를 따른다.
 */
export function makeSkyCubemap(size = 256): Uint8Array[] {
  const faceDir: ((s: number, t: number) => Vec3)[] = [
    (s, t) => [1, -t, -s],  // +X
    (s, t) => [-1, -t, s],  // −X
    (s, t) => [s, 1, t],    // +Y
    (s, t) => [s, -1, -t],  // −Y
    (s, t) => [s, -t, 1],   // +Z
    (s, t) => [-s, -t, -1], // −Z
  ];
  return faceDir.map((dirOf) =>
    makeImage(size, (x, y) => {
      const d = dirOf(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1);
      const l = Math.hypot(d[0], d[1], d[2]);
      return skyColor([d[0] / l, d[1] / l, d[2] / l]);
    }),
  );
}

// ───────────── 높이 맵 → 노멀 맵 ─────────────
/** 벽돌 높이: 줄눈 0, 벽돌 면 1, 가장자리는 부드럽게 경사 */
export function brickHeight(size = TEX_SIZE): Float32Array {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) h[y * size + x] = smoothstep(0, BEVEL, brickAt(size, x, y).edge);
  }
  return h;
}

/** 원형 돌기: 64px 칸마다 반구 하나.  h = sqrt(1 − (d / r)²) */
export function dotsHeight(size = TEX_SIZE, cell = 64, radius = 24): Float32Array {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x % cell) - cell / 2 + 0.5;
      const dy = (y % cell) - cell / 2 + 0.5;
      const t = 1 - (dx * dx + dy * dy) / (radius * radius);
      h[y * size + x] = t > 0 ? Math.sqrt(t) : 0;
    }
  }
  return h;
}

/**
 * 높이 맵 → 접선 공간 노멀 맵.
 * 중앙 차분으로 기울기를 구하면 표면 법선은 n = normalize(−∂h/∂u·k, −∂h/∂v·k, 1).
 * (접선 공간: x = T(u 방향), y = B(v 방향), z = N(표면 바깥))
 * [-1,1] 범위를 RGB [0,255]에 저장: rgb = (n·0.5 + 0.5)·255  → 평평한 곳은 (128,128,255) 보라색.
 */
export function heightToNormalMap(h: Float32Array, size = TEX_SIZE, k = 6): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]; // 가장자리는 반대편과 이어짐
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dhdu = (at(x + 1, y) - at(x - 1, y)) / 2;
      const dhdv = (at(x, y + 1) - at(x, y - 1)) / 2;
      let nx = -dhdu * k;
      let ny = -dhdv * k;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  return data;
}

export function makeBrick(size = TEX_SIZE): Uint8Array {
  return makeImage(size, (x, y) => {
    const { edge, id } = brickAt(size, x, y);
    if (edge < 0) return [0.7, 0.68, 0.63]; // 줄눈(모르타르)
    const v = 0.8 + 0.4 * hash(id);
    const shade = 0.8 + 0.2 * smoothstep(0, BEVEL, edge);
    return [0.62 * v * shade, 0.26 * v * shade, 0.17 * v * shade];
  });
}
