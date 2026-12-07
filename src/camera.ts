// 이 파일이 하는 일: 물체 주위를 도는 오빗(orbit) 카메라.
// 구면 좌표(yaw, pitch, distance)로 카메라 위치를 정하고 lookAt으로 뷰 행렬을 만든다.
// 왼쪽 드래그 = 회전, 휠 = 줌, 오른쪽 드래그(또는 Shift+드래그) = 이동(pan).
// 단, 광원 핸들을 누른 경우에는 광원 드래그(lightDrag.ts)가 먼저 가져간다.

import { lookAt, perspective, type Mat4, type Vec3 } from './math';

export class OrbitCamera {
  yaw = 0.6;        // 수평 회전 (라디안)
  pitch = 0.3;      // 수직 회전 (라디안)
  distance = 5;     // 바라보는 점까지 거리
  target: Vec3 = [0, 0, 0];
  readonly fovY = (45 * Math.PI) / 180;
  readonly near = 0.1;
  readonly far = 100;

  reset(): void {
    this.yaw = 0.6;
    this.pitch = 0.3;
    this.distance = 5;
    this.target = [0, 0, 0];
  }

  /** 구면 좌표 → 직교 좌표: eye = target + d·(cos p·sin y, sin p, cos p·cos y) */
  eye(): Vec3 {
    const cp = Math.cos(this.pitch);
    return [
      this.target[0] + this.distance * cp * Math.sin(this.yaw),
      this.target[1] + this.distance * Math.sin(this.pitch),
      this.target[2] + this.distance * cp * Math.cos(this.yaw),
    ];
  }

  view(): Mat4 {
    return lookAt(this.eye(), this.target, [0, 1, 0]);
  }

  projection(aspect: number): Mat4 {
    return perspective(this.fovY, aspect, this.near, this.far);
  }

  /**
   * hooks.onPointerDown: 카메라보다 먼저 클릭을 가져갈 기회 (광원 드래그). true를 돌려주면 카메라는 움직이지 않는다.
   * hooks.blocksWheel:   true면 휠 줌을 하지 않는다 (광원을 끄는 중에는 휠이 광원 깊이 이동).
   */
  attach(el: HTMLElement, hooks: { onPointerDown?: (e: PointerEvent) => boolean; blocksWheel?: () => boolean } = {}): void {
    let mode: 'rotate' | 'pan' | null = null;
    let lastX = 0;
    let lastY = 0;

    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (hooks.onPointerDown?.(e)) return;
      mode = e.button === 2 || e.shiftKey ? 'pan' : 'rotate';
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointerup', (e) => {
      if (!mode) return;
      mode = null;
      el.releasePointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!mode) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (mode === 'rotate') {
        this.yaw -= dx * 0.006;
        this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + dy * 0.006));
      } else {
        // 뷰 행렬의 첫 행 = 카메라 오른쪽(x축), 둘째 행 = 카메라 위쪽(y축)
        const v = this.view();
        const k = this.distance * 0.0015;
        for (let i = 0; i < 3; i++) this.target[i] += (-v[i * 4] * dx + v[i * 4 + 1] * dy) * k;
      }
    });
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (hooks.blocksWheel?.()) return;
        this.distance = Math.max(1.5, Math.min(30, this.distance * Math.exp(e.deltaY * 0.001)));
      },
      { passive: false },
    );
  }
}
