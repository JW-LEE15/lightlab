// 이 파일이 하는 일: 앱 전체가 공유하는 상태(state) 객체와 각종 선택지 목록을 정의한다.
// UI(ui.ts)는 이 값을 바꾸기만 하고, 렌더 루프(main.ts)는 매 프레임 이 값을 읽어 그린다.

import { dirToAngles, rotateYVec, type Vec3 } from './math';
import type { FilterName, WrapName } from './gl';

// 셰이딩 모델 번호 — 셰이더의 #define MODEL_* 값과 같아야 한다.
export const SHADING_MODELS = ['Flat', 'Gouraud', 'Phong', 'Blinn-Phong', 'Toon', 'Cook-Torrance (PBR)'];

export const LIGHT_TYPES = ['방향광', '점광원', '스포트라이트'];
export const LIGHT_DIRECTIONAL = 0;
export const LIGHT_POINT = 1;
export const LIGHT_SPOT = 2;

export type ObjectKind = 'sphere' | 'cube' | 'torus' | 'cylinder';
export type TextureKind = 'none' | 'checker' | 'brick';

export const FILTER_NAMES: FilterName[] = [
  'NEAREST', 'LINEAR',
  'NEAREST_MIPMAP_NEAREST', 'LINEAR_MIPMAP_NEAREST', 'NEAREST_MIPMAP_LINEAR', 'LINEAR_MIPMAP_LINEAR',
];
export const WRAP_NAMES: WrapName[] = ['REPEAT', 'CLAMP_TO_EDGE', 'MIRRORED_REPEAT'];

export interface Light {
  enabled: boolean;
  type: number;
  color: Vec3;
  intensity: number;
  position: Vec3;      // 점광원·스포트라이트
  azimuth: number;     // 방향(방향광·스포트): 방위각 (도)
  elevation: number;   // 방향: 고도각 (도, 음수 = 아래쪽)
  attenuation: Vec3;   // (constant, linear, quadratic)
  innerDeg: number;    // 스포트 내부 원뿔 반각
  outerDeg: number;    // 스포트 외부 원뿔 반각
  targetDistance: number; // 스포트: 위치에서 "비추는 지점(타깃)" 핸들까지 거리
}

export interface Material {
  ambient: Vec3;
  diffuse: Vec3;
  specular: Vec3;
  shininess: number;
}

/**
 * 재질 프리셋. 값 출처: OpenGL teapots.c 데모 (© 1994 Silicon Graphics, Mark J. Kilgard),
 * 정리본 http://devernay.free.fr/cours/opengl/materials.html (2026-11-02 확인).
 * 표의 shininess는 0~1 값이라 OpenGL 관례대로 ×128 해서 지수로 쓴다.
 */
const preset = (name: string, a: Vec3, d: Vec3, s: Vec3, shine: number): [string, Material] =>
  [name, { ambient: a, diffuse: d, specular: s, shininess: shine * 128 }];

export const MATERIAL_PRESETS = new Map<string, Material>([
  preset('금', [0.24725, 0.1995, 0.0745], [0.75164, 0.60648, 0.22648], [0.628281, 0.555802, 0.366065], 0.4),
  preset('은', [0.19225, 0.19225, 0.19225], [0.50754, 0.50754, 0.50754], [0.508273, 0.508273, 0.508273], 0.4),
  preset('구리', [0.19125, 0.0735, 0.0225], [0.7038, 0.27048, 0.0828], [0.256777, 0.137622, 0.086014], 0.1),
  preset('황동', [0.329412, 0.223529, 0.027451], [0.780392, 0.568627, 0.113725], [0.992157, 0.941176, 0.807843], 0.21794872),
  preset('청동', [0.2125, 0.1275, 0.054], [0.714, 0.4284, 0.18144], [0.393548, 0.271906, 0.166721], 0.2),
  preset('크롬', [0.25, 0.25, 0.25], [0.4, 0.4, 0.4], [0.774597, 0.774597, 0.774597], 0.6),
  preset('에메랄드', [0.0215, 0.1745, 0.0215], [0.07568, 0.61424, 0.07568], [0.633, 0.727811, 0.633], 0.6),
  preset('진주', [0.25, 0.20725, 0.20725], [1, 0.829, 0.829], [0.296648, 0.296648, 0.296648], 0.088),
  preset('루비', [0.1745, 0.01175, 0.01175], [0.61424, 0.04136, 0.04136], [0.727811, 0.626959, 0.626959], 0.6),
  preset('플라스틱 (빨강)', [0, 0, 0], [0.5, 0, 0], [0.7, 0.6, 0.6], 0.25),
  preset('플라스틱 (흰색)', [0, 0, 0], [0.55, 0.55, 0.55], [0.7, 0.7, 0.7], 0.25),
  preset('플라스틱 (검정)', [0, 0, 0], [0.01, 0.01, 0.01], [0.5, 0.5, 0.5], 0.25),
  preset('고무 (빨강)', [0.05, 0, 0], [0.5, 0.4, 0.4], [0.7, 0.04, 0.04], 0.078125),
  preset('고무 (검정)', [0.02, 0.02, 0.02], [0.01, 0.01, 0.01], [0.4, 0.4, 0.4], 0.078125),
  preset('고무 (초록)', [0, 0.05, 0], [0.4, 0.5, 0.4], [0.04, 0.7, 0.04], 0.078125),
]);

function makeLight(type: number, color: Vec3, intensity: number, position: Vec3, enabled = true): Light {
  // 기본 방향: 광원 위치에서 원점을 향하도록
  const [azimuth, elevation] = dirToAngles([-position[0], -position[1], -position[2]]);
  return {
    enabled, type, color, intensity, position, azimuth, elevation,
    attenuation: [1, 0.09, 0.032],
    innerDeg: 12,
    outerDeg: 20,
    targetDistance: Math.hypot(...position), // 처음에는 타깃이 원점에 놓이도록
  };
}

/**
 * 광원 궤도 회전: Y축 기준으로 angle(라디안)만큼 위치와 방향을 함께 돌린다.
 * 상태 값 자체를 바꾸므로 패널 슬라이더에 실제 위치가 보이고, 광원마다 따로 멈출 수 있다.
 * (Y축 회전은 방위각에 angle을 더하는 것과 같다: rotateYVec 참고)
 */
export function orbitLight(l: Light, angle: number): void {
  l.position = rotateYVec(l.position, angle);
  const az = l.azimuth + (angle * 180) / Math.PI;
  l.azimuth = ((az + 540) % 360) - 180; // −180 ~ 180으로 감기
}

export const state = {
  // 1. 물체
  objectKind: 'sphere' as ObjectKind,
  autoRotate: true,
  showFloor: true,

  // 2. 셰이딩
  shading: 2, // Phong
  // 분할 비교 종류: 'model' = 왼쪽/오른쪽 셰이딩 모델 비교, 'gamma' = 같은 모델로 감마 보정 끔 | 켬 비교
  split: { enabled: false, mode: 'model' as 'model' | 'gamma', left: 1, right: 2, x: 0.5 },
  gammaCorrect: false, // 선형 공간 조명 + sRGB 출력 (기본값은 끔: 기존 화면·재질 표와 같은 조건)

  // 3. 광원
  ambient: 0.4,
  orbitLights: false,
  lights: [
    makeLight(LIGHT_DIRECTIONAL, [1, 1, 1], 0.6, [3, 4, 3]),
    makeLight(LIGHT_POINT, [1, 0.8, 0.55], 0.9, [-2.2, 1.2, 1.8]),
    makeLight(LIGHT_SPOT, [0.55, 0.75, 1], 1.0, [1.8, 3.2, 1.2]),
  ] as Light[],

  // 4. 재질
  materialPreset: '기본 (사용자 정의)',
  material: {
    ambient: [0.25, 0.25, 0.3],
    diffuse: [0.7, 0.72, 0.8],
    specular: [0.6, 0.6, 0.6],
    shininess: 48,
  } as Material,

  // 5. 텍스처
  texture: {
    kind: 'checker' as TextureKind,
    onObject: false,     // 바닥에는 항상, 물체에는 이 옵션이 켜졌을 때만 적용
    filter: 'LINEAR_MIPMAP_LINEAR' as FilterName,
    wrap: 'REPEAT' as WrapName,
    repeat: 1,           // UV 반복 배율 (바닥은 여기에 15를 더 곱함)
  },

  // 6. 노멀 맵
  normalMap: {
    enabled: false,
    pattern: 'brick' as 'brick' | 'dots',
    strength: 1,
  },

  // 7. 환경 매핑
  showSky: true,
  env: {
    mode: 0,   // 0 없음, 1 반사, 2 굴절 (셰이더 ENV_* 와 같음)
    ior: 1.5,  // 유리 ≈ 1.5, 물 ≈ 1.33, 다이아몬드 ≈ 2.42
    mix: 0.85,
  },

  // 8. 디버그
  viewMode: 0,                // VIEW_MODES의 번호 (셰이더 VIEW_* 와 같음)
  wireframe: false,
  nonUniformScale: false,     // 물체를 x 1.6배, y 0.6배로 늘림 → 법선 행렬이 필요한 이유 시연
  wrongNormalMatrix: false,   // 법선을 역전치 대신 모델 행렬로 변환 (틀린 방법)
};

export const VIEW_MODES = ['일반', '법선', 'UV', '깊이', 'Ambient만', 'Diffuse만', 'Specular만'];

export type AppState = typeof state;
