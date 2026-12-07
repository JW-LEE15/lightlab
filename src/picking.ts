// 이 파일이 하는 일: 마우스로 3D 물체를 고르는 "레이캐스팅 피킹"의 수학.
// 화면의 한 픽셀은 3D 공간에서 카메라로부터 뻗어 나가는 반직선(광선) 하나에 해당한다.
// 그 광선을 월드 좌표로 만든 뒤, 구·평면과의 교점을 계산한다. 모두 CPU에서 한다.

import { add, cross, dot, length, normalize, scale, sub, transformPoint, transformVec4, type Mat4, type Vec3 } from './math';

/** 광선: P(t) = origin + t · dir  (t ≥ 0, dir은 단위 벡터) */
export interface Ray {
  origin: Vec3;
  dir: Vec3;
}

export const pointOnRay = (ray: Ray, t: number): Vec3 => add(ray.origin, scale(ray.dir, t));

/**
 * 화면 좌표(마우스) → 월드 공간 광선.  렌더링 파이프라인을 거꾸로 따라간다.
 *
 *  [1] 픽셀 → NDC(정규화 장치 좌표, −1~1)
 *      x_ndc = (px / 너비)·2 − 1
 *      y_ndc = 1 − (py / 높이)·2        (화면 y는 아래로, NDC y는 위로 증가하므로 뒤집음)
 *  [2] NDC의 같은 (x, y)에서 가까운 면(z = −1)과 먼 면(z = +1)의 두 점을 잡는다.
 *      이 두 점은 화면에서 같은 픽셀에 찍히는, 깊이만 다른 점이다.
 *  [3] 두 점에 (투영 × 뷰)의 역행렬을 곱하고 w로 나누면 월드 좌표가 된다.
 *      (정방향: 월드 → 뷰 → 투영(클립) → ÷w → NDC.  역방향은 이를 거꾸로)
 *  [4] 광선 = 가까운 점에서 먼 점으로 향하는 방향.
 *
 * 분할 비교 모드에서도 양쪽 화면은 같은 카메라·같은 전체 뷰포트를 쓰고 scissor로 잘라만 내므로,
 * 마우스가 어느 쪽에 있든 이 함수 하나로 똑같이 계산하면 된다.
 */
export function screenToRay(clientX: number, clientY: number, rect: DOMRect, invViewProj: Mat4): Ray {
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;  // [1]
  const y = 1 - ((clientY - rect.top) / rect.height) * 2;
  const near = transformPoint(invViewProj, [x, y, -1]);     // [2]+[3]
  const far = transformPoint(invViewProj, [x, y, 1]);
  return { origin: near, dir: normalize(sub(far, near)) };  // [4]
}

/** 정방향 투영 (월드 → 화면 픽셀). 카메라 뒤에 있으면 null. 피킹 검증·테스트용 */
export function worldToScreen(p: Vec3, viewProj: Mat4, rect: DOMRect): [number, number] | null {
  const [x, y, , w] = transformVec4(viewProj, [p[0], p[1], p[2], 1]);
  if (w <= 0) return null;
  return [rect.left + ((x / w + 1) / 2) * rect.width, rect.top + ((1 - y / w) / 2) * rect.height];
}

/** 점과 광선(직선) 사이 거리 = |(P − O) × d|  (d가 단위 벡터일 때) */
export function distanceToRay(p: Vec3, ray: Ray): number {
  return length(cross(sub(p, ray.origin), ray.dir));
}

/**
 * 광선-구 교차. |O + t·d − C|² = r² 를 t에 대해 풀면 (d는 단위 벡터)
 *   t² + 2b·t + c = 0,   b = (O − C)·d,   c = |O − C|² − r²
 *   t = −b ± √(b² − c)
 * 판별식 b² − c < 0 이면 빗나감. 반환값: 교점의 t들 (작은 것부터, 음수 포함)
 */
export function raySphereRoots(ray: Ray, center: Vec3, radius: number): [number, number] | null {
  const oc = sub(ray.origin, center);
  const b = dot(oc, ray.dir);
  const c = dot(oc, oc) - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  return [-b - s, -b + s];
}

/** 카메라 앞쪽(t ≥ 0)에서 처음 만나는 교점의 t, 없으면 null */
export function raySphere(ray: Ray, center: Vec3, radius: number): number | null {
  const roots = raySphereRoots(ray, center, radius);
  if (!roots) return null;
  if (roots[0] >= 0) return roots[0];
  return roots[1] >= 0 ? roots[1] : null; // 광선 시작점이 구 안에 있는 경우
}

/**
 * 광선-평면 교차. 평면: (X − P0)·n = 0
 *   t = (P0 − O)·n / (d·n)
 * d·n ≈ 0 이면 광선이 평면과 평행 → 교점 없음.
 */
export function rayPlane(ray: Ray, point: Vec3, normal: Vec3): number | null {
  const denom = dot(ray.dir, normal);
  if (Math.abs(denom) < 1e-6) return null;
  const t = dot(sub(point, ray.origin), normal) / denom;
  return t >= 0 ? t : null;
}
