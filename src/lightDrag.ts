// 이 파일이 하는 일: 화면의 광원 핸들을 마우스로 집어서 옮기는 기능.
// 핸들 = 점광원·스포트 위치, 스포트가 비추는 지점(타깃), 방향광의 방향(가상의 구 위 한 점).
// 마우스 → 광선(picking.ts) → 핸들과 교차 판정 → 드래그 중에는 평면/구와의 교점으로 새 위치를 구한다.

import type { OrbitCamera } from './camera';
import { add, anglesToDir, dirToAngles, dot, invert, length, multiply, normalize, scale, sub, type Vec3 } from './math';
import { pointOnRay, rayPlane, raySphere, raySphereRoots, screenToRay, type Ray } from './picking';
import { LIGHT_DIRECTIONAL, LIGHT_POINT, LIGHT_SPOT, type Light } from './state';

export type HandleKind = 'position' | 'target' | 'direction';
export interface Handle {
  light: number;     // 광원 번호 (0~2)
  kind: HandleKind;
  pos: Vec3;         // 핸들이 그려지는 월드 위치
}

/** 방향광 핸들이 놓이는 "장면을 둘러싼 가상의 구"의 반지름 (중심 = 원점) */
export const DIR_SPHERE_RADIUS = 3.5;
/** 클릭 판정 반지름. 표시 구(0.08)보다 크게 잡아 클릭하기 쉽게 한다 */
const PICK_RADIUS = 0.22;
/** 드래그로 옮길 수 있는 범위 (슬라이더 범위 ±6과 같게, 바닥 아래로는 못 내려감) */
const MIN: Vec3 = [-6, -1.15, -6];
const MAX: Vec3 = [6, 6, 6];
const clampBox = (p: Vec3): Vec3 => [0, 1, 2].map((k) => Math.min(MAX[k], Math.max(MIN[k], p[k]))) as Vec3;

/** 스포트라이트가 비추는 지점 = 위치 + 방향 × 타깃 거리 */
export const spotTarget = (l: Light): Vec3 => add(l.position, scale(anglesToDir(l.azimuth, l.elevation), l.targetDistance));

/** 현재 켜진 광원들의 핸들 목록 (매 프레임 상태에서 새로 만든다 → 슬라이더로 바꿔도 바로 반영) */
export function lightHandles(lights: Light[]): Handle[] {
  const handles: Handle[] = [];
  lights.forEach((l, i) => {
    if (!l.enabled) return;
    if (l.type === LIGHT_POINT || l.type === LIGHT_SPOT) handles.push({ light: i, kind: 'position', pos: l.position });
    if (l.type === LIGHT_SPOT) handles.push({ light: i, kind: 'target', pos: spotTarget(l) });
    if (l.type === LIGHT_DIRECTIONAL) {
      // 빛은 direction 방향으로 나아가므로, 빛이 "오는 곳"은 그 반대쪽 구면 위의 점
      handles.push({ light: i, kind: 'direction', pos: scale(anglesToDir(l.azimuth, l.elevation), -DIR_SPHERE_RADIUS) });
    }
  });
  return handles;
}

const sameHandle = (a: Handle | null, b: Handle | null) => !!a && !!b && a.light === b.light && a.kind === b.kind;

interface DragState {
  handle: Handle;
  offset: Vec3;      // 잡은 점과 핸들 중심의 차이 (잡는 순간 핸들이 튀지 않도록)
  pointerId: number;
  lastX: number;
  lastY: number;
  shift: boolean;
}

export class LightDragController {
  hovered: Handle | null = null;
  private drag: DragState | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: OrbitCamera,
    private lights: Light[],
    private onChange: () => void, // 상태가 바뀌면 호출 (패널 슬라이더 갱신)
  ) {
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onUp(e));
    canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
  }

  get dragging(): Handle | null {
    return this.drag?.handle ?? null;
  }

  /** 이 광원을 지금 끌고 있는지 (궤도 회전을 멈추는 데 사용) */
  isDragging(light: number): boolean {
    return this.drag?.handle.light === light;
  }

  /** 마우스 위치의 광선 (현재 카메라 기준) */
  private ray(e: { clientX: number; clientY: number }): Ray {
    const rect = this.canvas.getBoundingClientRect();
    const viewProj = multiply(this.camera.projection(rect.width / rect.height), this.camera.view());
    return screenToRay(e.clientX, e.clientY, rect, invert(viewProj));
  }

  /** 광선이 맞히는 핸들 중 가장 가까운 것 (가려짐은 고려하지 않음: 핸들은 항상 위에 그려진다) */
  private pick(ray: Ray): Handle | null {
    let best: Handle | null = null;
    let bestT = Infinity;
    for (const h of lightHandles(this.lights)) {
      const t = raySphere(ray, h.pos, PICK_RADIUS);
      if (t !== null && t < bestT) {
        bestT = t;
        best = h;
      }
    }
    return best;
  }

  /** 카메라 정면 방향 (드래그 평면의 법선) */
  private forward(): Vec3 {
    return normalize(sub(this.camera.target, this.camera.eye()));
  }

  /**
   * 드래그 평면:
   *   기본  → 핸들을 지나고 카메라를 바라보는 평면 (법선 = 카메라 정면 방향).
   *           마우스를 움직인 만큼 화면에서 그대로 따라오는 느낌이 된다.
   *   Shift → 핸들 높이의 수평면 (법선 = +Y). 높이를 고정하고 바닥과 평행하게만 움직인다.
   */
  private planeHit(ray: Ray, through: Vec3, shift: boolean): Vec3 | null {
    const t = rayPlane(ray, through, shift ? [0, 1, 0] : this.forward());
    return t === null ? null : pointOnRay(ray, t);
  }

  /** 카메라의 pointerdown보다 먼저 불린다. 광원을 잡았으면 true → 카메라는 회전하지 않는다 */
  tryStart(e: PointerEvent): boolean {
    if (e.button !== 0) return false; // 오른쪽 버튼은 항상 카메라 이동
    const ray = this.ray(e);
    const handle = this.pick(ray);
    if (!handle) return false; // 빈 곳 → 기존처럼 카메라 조작

    const hit = this.planeHit(ray, handle.pos, e.shiftKey) ?? handle.pos;
    this.drag = {
      handle,
      offset: sub(handle.pos, hit),
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      shift: e.shiftKey,
    };
    // pointer capture: 드래그 중 마우스가 캔버스 밖으로 나가도 이벤트가 계속 이 캔버스로 온다
    this.canvas.setPointerCapture(e.pointerId);
    this.updateCursor();
    return true;
  }

  private onMove(e: PointerEvent): void {
    if (!this.drag) {
      // 드래그 중이 아니면 호버 판정만: 광원 위에 있으면 강조 + grab 커서
      this.hovered = this.pick(this.ray(e));
      this.updateCursor();
      return;
    }
    if (e.pointerId !== this.drag.pointerId) return;
    this.drag.lastX = e.clientX;
    this.drag.lastY = e.clientY;
    if (this.drag.shift !== e.shiftKey) {
      // Shift를 누르거나 뗀 순간 평면이 바뀌므로, 지금 위치 기준으로 잡은 점을 다시 계산
      this.drag.shift = e.shiftKey;
      const hit = this.planeHit(this.ray(e), this.drag.handle.pos, e.shiftKey);
      if (hit) this.drag.offset = sub(this.drag.handle.pos, hit);
    }
    this.dragTo(this.ray(e));
  }

  private dragTo(ray: Ray): void {
    const d = this.drag!;
    if (d.handle.kind === 'direction') {
      this.moveDirectionHandle(ray);
    } else {
      const hit = this.planeHit(ray, d.handle.pos, d.shift);
      if (!hit) return; // 평면과 평행 (예: Shift 드래그 중 수평 시선)
      this.applyPoint(clampBox(add(hit, d.offset)));
    }
    this.onChange();
  }

  /** 위치/타깃 핸들에 새 점을 적용 */
  private applyPoint(p: Vec3): void {
    const d = this.drag!;
    const l = this.lights[d.handle.light];
    if (d.handle.kind === 'position') {
      l.position = p;
    } else {
      // 타깃: 방향 = normalize(타깃 − 위치), 거리도 기억해 두어 핸들이 그 자리에 남게 한다
      const toTarget = sub(p, l.position);
      const dist = length(toTarget);
      if (dist < 0.2) return; // 위치와 거의 겹치면 방향이 정의되지 않음
      [l.azimuth, l.elevation] = dirToAngles(toTarget);
      l.targetDistance = dist;
    }
    d.handle = { ...d.handle, pos: p };
  }

  /**
   * 방향광 핸들: 반지름 R인 가상의 구 표면 위에서만 움직인다.
   * 광선과 구의 교점이 두 개면(앞면·뒷면) 직전 핸들 위치에 더 가까운 쪽을 골라 튀지 않게 하고,
   * 광선이 구를 빗나가면 광선 위에서 원점에 가장 가까운 점을 구면에 투영한다.
   */
  private moveDirectionHandle(ray: Ray): void {
    const d = this.drag!;
    const roots = raySphereRoots(ray, [0, 0, 0], DIR_SPHERE_RADIUS);
    let p: Vec3;
    if (roots) {
      const candidates = roots.filter((t) => t >= 0).map((t) => pointOnRay(ray, t));
      if (candidates.length === 0) return;
      p = candidates.reduce((a, b) => (length(sub(a, d.handle.pos)) <= length(sub(b, d.handle.pos)) ? a : b));
    } else {
      const closest = pointOnRay(ray, Math.max(0, -dot(ray.origin, ray.dir)));
      p = scale(normalize(closest), DIR_SPHERE_RADIUS);
    }
    const l = this.lights[d.handle.light];
    // 핸들은 빛이 오는 쪽에 있으므로 빛의 진행 방향은 그 반대 (핸들 → 원점)
    [l.azimuth, l.elevation] = dirToAngles(scale(p, -1));
    d.handle = { ...d.handle, pos: p };
  }

  /** 드래그 중 휠: 카메라 → 핸들 방향으로 앞뒤 이동 (같은 광선 위에서 움직여 화면 위치는 그대로) */
  private onWheel(e: WheelEvent): void {
    const d = this.drag;
    if (!d || d.handle.kind === 'direction') return;
    e.preventDefault();
    const eye = this.camera.eye();
    const away = normalize(sub(d.handle.pos, eye));
    const step = -e.deltaY * 0.004; // 휠을 앞으로 굴리면(deltaY < 0) 멀어짐
    this.applyPoint(clampBox(add(d.handle.pos, scale(away, step))));
    this.onChange();
  }

  private onUp(e: PointerEvent): void {
    if (!this.drag || e.pointerId !== this.drag.pointerId) return;
    this.canvas.releasePointerCapture(e.pointerId);
    this.drag = null;
    this.hovered = this.pick(this.ray(e));
    this.updateCursor();
  }

  /** 카메라가 휠 줌을 해도 되는지 (드래그 중에는 휠을 광원 깊이 이동에 쓴다) */
  blocksWheel(): boolean {
    return this.drag !== null && this.drag.handle.kind !== 'direction';
  }

  isHighlighted(h: Handle): boolean {
    return sameHandle(h, this.drag?.handle ?? null) || (!this.drag && sameHandle(h, this.hovered));
  }

  private updateCursor(): void {
    this.canvas.style.cursor = this.drag ? 'grabbing' : this.hovered ? 'grab' : '';
  }
}
