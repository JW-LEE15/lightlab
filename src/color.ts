// 이 파일이 하는 일: CPU 쪽 색 공간 변환 (sRGB → 선형).
// UI의 색 선택기·재질 표의 값은 "모니터에 보이는 색"(sRGB)이므로, 조명 계산 전에 선형 값으로 바꾼다.

import type { Vec3 } from './math';

/**
 * sRGB 표준(IEC 61966-2-1)의 정확한 디코딩 식:
 *   c ≤ 0.04045 → c / 12.92            (어두운 쪽은 직선 구간)
 *   그 외       → ((c + 0.055) / 1.055)^2.4
 */
export function srgbToLinear1(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * 색(Vec3) 변환. 셰이더가 아니라 CPU에서 하는 이유:
 *  - 재질·광원 색은 프레임마다 uniform 몇 개뿐이라 CPU에서 한 번 바꾸면 끝난다.
 *    셰이더에서 하면 같은 계산을 정점·픽셀마다 수백만 번 반복하게 된다.
 *  - 셰이더는 "들어오는 값은 항상 선형"이라는 한 가지 규칙만 지키면 되어 단순해진다.
 *    (텍스처는 GPU가 SRGB8_ALPHA8 포맷을 샘플링할 때 하드웨어로 자동 변환한다)
 */
export function srgbToLinear(c: Vec3): Vec3 {
  return [srgbToLinear1(c[0]), srgbToLinear1(c[1]), srgbToLinear1(c[2])];
}
