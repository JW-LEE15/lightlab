// 이 파일이 하는 일: 그래픽스에 필요한 벡터·행렬 연산을 직접 구현한다 (외부 라이브러리 없음).
// 행렬은 WebGL 관례대로 "열 우선(column-major)" Float32Array(16)로 저장한다.
//   m[열 * 4 + 행]  →  m[12], m[13], m[14] 가 이동(translation) 성분.

export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;
export type Mat3 = Float32Array;

// ───────────── 벡터 ─────────────
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a: Vec3): number => Math.sqrt(dot(a, a));

/** 외적 a × b : 두 벡터에 모두 수직인 벡터 (오른손 법칙) */
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function normalize(a: Vec3): Vec3 {
  const len = length(a);
  return len > 1e-12 ? scale(a, 1 / len) : [0, 0, 0];
}

const DEG = Math.PI / 180;

/** 방위각(azimuth, Y축 기준, +Z에서 +X 쪽으로)과 고도각(elevation)을 단위 방향 벡터로 변환 */
export function anglesToDir(azimuthDeg: number, elevationDeg: number): Vec3 {
  const az = azimuthDeg * DEG;
  const el = elevationDeg * DEG;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}

/** anglesToDir의 역변환: 방향 벡터 → [방위각, 고도각] (도) */
export function dirToAngles(d: Vec3): [number, number] {
  const n = normalize(d);
  return [Math.atan2(n[0], n[2]) / DEG, Math.asin(Math.max(-1, Math.min(1, n[1]))) / DEG];
}

/** Y축 기준으로 벡터를 angle(라디안)만큼 회전 (광원 궤도 애니메이션용) */
export function rotateYVec(v: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]];
}

// ───────────── 4x4 행렬 ─────────────
export function identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

/** 행렬 곱 out = a · b  (b를 먼저 적용하고 a를 나중에 적용하는 변환) */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

export function translation(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}

export function scaling(x: number, y: number, z: number): Mat4 {
  const m = identity();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
}

export function rotationX(a: number): Mat4 {
  const m = identity();
  const c = Math.cos(a);
  const s = Math.sin(a);
  m[5] = c; m[6] = s;
  m[9] = -s; m[10] = c;
  return m;
}

export function rotationY(a: number): Mat4 {
  const m = identity();
  const c = Math.cos(a);
  const s = Math.sin(a);
  m[0] = c; m[2] = -s;
  m[8] = s; m[10] = c;
  return m;
}

/**
 * 원근 투영 행렬 (OpenGL 관례: 카메라는 -Z를 바라보고, 결과 NDC의 z는 [-1, 1]).
 *   f = 1 / tan(fovY / 2)
 *   x' = (f / aspect)·x,  y' = f·y
 *   z' = (far+near)/(near-far)·z + 2·far·near/(near-far),  w' = -z  (원근 나눗셈용)
 */
export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

/**
 * 뷰 행렬: 월드 좌표를 카메라 좌표로 바꾼다.
 *   z축 = normalize(eye - target)  (카메라 뒤쪽)
 *   x축 = normalize(up × z),  y축 = z × x
 * 회전 부분은 카메라 축을 "행"으로 놓은 것(= 회전의 역)이고, 이동은 -eye를 그 축에 투영한 값.
 */
export function lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4 {
  const z = normalize(sub(eye, target));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0]; m[4] = x[1]; m[8] = x[2];
  m[1] = y[0]; m[5] = y[1]; m[9] = y[2];
  m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
  m[12] = -dot(x, eye);
  m[13] = -dot(y, eye);
  m[14] = -dot(z, eye);
  m[15] = 1;
  return m;
}

export function transpose(m: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = m[r * 4 + c];
  return out;
}

/**
 * 역행렬: 가우스-조던 소거법.
 * [ M | I ] 를 행 연산으로 [ I | M⁻¹ ] 로 바꾼다. 수치 안정성을 위해 피벗(절댓값이 가장 큰 값)을 고른다.
 */
export function invert(m: Mat4): Mat4 {
  // a[r][c] 형태의 4x8 확장 행렬
  const a: number[][] = [];
  for (let r = 0; r < 4; r++) {
    a.push([m[r], m[4 + r], m[8 + r], m[12 + r], r === 0 ? 1 : 0, r === 1 ? 1 : 0, r === 2 ? 1 : 0, r === 3 ? 1 : 0]);
  }
  for (let col = 0; col < 4; col++) {
    let pivot = col;
    for (let r = col + 1; r < 4; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < 1e-12) return identity(); // 역행렬 없음 (특이 행렬)
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const p = a[col][col];
    for (let c = 0; c < 8; c++) a[col][c] /= p;
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const f = a[r][col];
      for (let c = 0; c < 8; c++) a[r][c] -= f * a[col][c];
    }
  }
  const out = new Float32Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[c * 4 + r] = a[r][4 + c];
  return out;
}

/** 동차 좌표 변환: [x, y, z, w]' = M · [x, y, z, w] */
export function transformVec4(m: Mat4, v: [number, number, number, number]): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let r = 0; r < 4; r++) out[r] = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * v[3];
  return out;
}

/** 점 변환 + 원근 나눗셈:  (x, y, z, 1) → M → (x/w, y/w, z/w) */
export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  const [x, y, z, w] = transformVec4(m, [p[0], p[1], p[2], 1]);
  return [x / w, y / w, z / w];
}

/** 4x4 행렬의 왼쪽 위 3x3 (회전·스케일 부분) */
export function mat3FromMat4(m: Mat4): Mat3 {
  return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
}

/**
 * 법선 행렬 = (모델 행렬의 왼쪽 위 3x3)의 역전치 (M⁻¹)ᵀ
 *
 * 왜 필요한가?
 *  - 접선 벡터 t는 모델 행렬 M으로 그대로 변환된다: t' = M·t
 *  - 법선 n은 항상 접선과 수직이어야 한다: nᵀ·t = 0
 *  - 변환 후에도 n'ᵀ·t' = 0 이 되려면 n' = (M⁻¹)ᵀ·n 이어야 한다.
 *    (n'ᵀ·t' = nᵀ·M⁻¹·M·t = nᵀ·t = 0)
 *  - 회전·균등 스케일만 있으면 M과 결과 방향이 같지만, 비균등 스케일(예: x만 2배)이 있으면
 *    M으로 법선을 변환할 경우 법선이 표면에 수직이 아니게 되어 조명이 틀어진다.
 * 이동 성분은 방향 벡터에 영향이 없으므로 3x3만 사용한다.
 */
export function normalMatrix(model: Mat4): Mat3 {
  return mat3FromMat4(transpose(invert(model)));
}
