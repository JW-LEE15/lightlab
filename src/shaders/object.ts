// 이 파일이 하는 일: 물체·바닥을 그리는 메인 셰이더 (정점 + 프래그먼트).
// 셰이딩 모델은 uniform uShadingModel로 고르며, Gouraud일 때만 정점 셰이더에서 조명을 계산한다.

import { LIGHTING_GLSL } from './lighting';
import { SRGB_GLSL } from './srgb';

export const OBJECT_VS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aTangent;

uniform mat4 uModelMatrix;
uniform mat4 uViewProj;
uniform mat3 uNormalMatrix;   // 모델 행렬의 역전치 (math.ts normalMatrix 참고)
uniform vec3 uCameraPos;
uniform int uShadingModel;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vTangent;
out vec2 vUv;
// Gouraud: 정점에서 계산한 조명 결과를 래스터라이저가 삼각형 내부로 보간한다
out vec3 vAmbient;
out vec3 vDiffuse;
out vec3 vSpecular;

${LIGHTING_GLSL}

void main() {
  vec4 world = uModelMatrix * vec4(aPosition, 1.0);
  vWorldPos = world.xyz;
  vNormal = normalize(uNormalMatrix * aNormal);
  // 탄젠트는 표면 위의 방향이므로 법선과 달리 모델 행렬로 그대로 변환한다
  vTangent = vec4(normalize(mat3(uModelMatrix) * aTangent.xyz), aTangent.w);
  vUv = aUv;

  vAmbient = vec3(0.0);
  vDiffuse = vec3(0.0);
  vSpecular = vec3(0.0);
  if (uShadingModel == MODEL_GOURAUD) {
    vec3 V = normalize(uCameraPos - vWorldPos);
    computeLighting(MODEL_PHONG, vWorldPos, vNormal, V, vec3(1.0), vAmbient, vDiffuse, vSpecular);
  }
  gl_Position = uViewProj * world;
}
`;

export const OBJECT_FS = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vTangent;
in vec2 vUv;
in vec3 vAmbient;
in vec3 vDiffuse;
in vec3 vSpecular;

uniform vec3 uCameraPos;
uniform int uShadingModel;

uniform bool uUseTexture;
uniform sampler2D uTexture;   // 텍스처 유닛 0
uniform float uUvScale;       // UV 반복 배율

uniform bool uUseNormalMap;
uniform sampler2D uNormalMap; // 텍스처 유닛 1
uniform float uNormalStrength;

#define ENV_NONE 0
#define ENV_REFLECT 1
#define ENV_REFRACT 2
uniform int uEnvMode;
uniform samplerCube uEnvMap;  // 텍스처 유닛 2
uniform float uIor;           // 굴절률 (index of refraction)
uniform float uEnvMix;        // 조명 결과와 환경 색을 섞는 비율

// 디버그 보기 모드
#define VIEW_SHADED 0
#define VIEW_NORMAL 1
#define VIEW_UV 2
#define VIEW_DEPTH 3
#define VIEW_AMBIENT 4
#define VIEW_DIFFUSE 5
#define VIEW_SPECULAR 6
uniform int uViewMode;
uniform float uNear;
uniform float uFar;
uniform float uDepthRange;    // 이 거리(월드 단위)에서 검정이 되도록 표시

// 감마 보정: 켜져 있으면 모든 입력(텍스처·재질·광원 색)이 이미 선형 값으로 들어오고,
// 조명은 선형 공간에서 계산한 뒤 마지막에만 sRGB로 인코딩한다.
uniform bool uGammaCorrect;

out vec4 outColor;

${LIGHTING_GLSL}
${SRGB_GLSL}

// UV 반복: 중심 (0.5, 0.5)를 기준으로 확대한다.
// 배율이 1보다 크면 [0,1] 밖의 좌표가 생기고, 그 부분을 어떻게 채우는지가 랩 모드의 차이다.
vec2 repeatedUv() {
  return (vUv - 0.5) * uUvScale + 0.5;
}

// 노멀 매핑: 노멀 맵에 저장된 "접선 공간" 법선을 월드 공간으로 옮긴다.
//   TBN = [T B N]  (열 벡터: 접선, 종접선, 법선)
//   n_world = TBN · n_tangent
// 노멀 맵 값 (0,0,1)은 "원래 법선 그대로"를 뜻한다.
vec3 applyNormalMap(vec3 N, vec2 uv) {
  vec3 T = normalize(vTangent.xyz - N * dot(N, vTangent.xyz)); // 그람-슈미트: T를 N에 수직으로 보정
  vec3 B = cross(N, T) * vTangent.w;                           // w = 좌우 손잡이 부호 (±1)
  mat3 TBN = mat3(T, B, N);
  vec3 n = texture(uNormalMap, uv).xyz * 2.0 - 1.0;            // [0,1] → [-1,1]
  n.xy *= uNormalStrength;                                     // 기울기만 키우거나 줄여 세기 조절
  return normalize(TBN * n);
}

// 환경 매핑: 시선이 표면에서 반사·굴절된 방향으로 큐브맵을 읽는다.
vec3 environmentColor(vec3 N, vec3 V) {
  vec3 I = -V;                         // 카메라 → 표면 방향
  vec3 R = reflect(I, N);              // 반사:  R = I − 2(N·I)N
  vec3 reflected = texture(uEnvMap, R).rgb;
  if (uEnvMode == ENV_REFLECT) return reflected;

  // 굴절 (스넬 법칙 n1·sinθ1 = n2·sinθ2), eta = n1 / n2 = 1 / IOR  (공기 → 물체)
  vec3 T = refract(I, N, 1.0 / uIor);
  vec3 refracted = texture(uEnvMap, T).rgb;
  // Fresnel (Schlick):  F0 = ((n1 − n2) / (n1 + n2))²,  F = F0 + (1 − F0)(1 − cosθ)⁵
  // 정면에서는 대부분 굴절, 비스듬한 가장자리에서는 반사가 강해진다.
  float f0 = pow((1.0 - uIor) / (1.0 + uIor), 2.0);
  float F = f0 + (1.0 - f0) * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  return mix(refracted, reflected, F);
}

// 깊이 버퍼 값(0~1, 비선형)을 카메라로부터의 실제 거리로 되돌린다.
//   z_ndc = 2d − 1,   z_view = 2·n·f / (f + n − z_ndc·(f − n))
// 원근 투영의 깊이는 가까운 곳에 정밀도가 몰려 있어 그대로 보면 거의 흰색이기 때문.
float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}

void main() {
  vec3 N = normalize(vNormal);   // 보간된 법선은 길이가 1이 아니므로 다시 정규화
  if (uShadingModel == MODEL_FLAT) {
    // Flat: 삼각형 하나에 법선 하나. 화면 x·y 방향으로의 위치 변화량(편미분)은 둘 다
    // 삼각형 평면 위에 있으므로, 외적하면 면 법선이 된다:  N = normalize(∂P/∂x × ∂P/∂y)
    N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
  }
  vec2 uv = repeatedUv();
  // 노멀 맵은 픽셀 단위 조명에서만 의미가 있다 (Flat·Gouraud 제외)
  if (uUseNormalMap && uShadingModel != MODEL_FLAT && uShadingModel != MODEL_GOURAUD) {
    N = applyNormalMap(N, uv);
  }
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 albedo = uUseTexture ? texture(uTexture, uv).rgb : vec3(1.0);

  vec3 ambient, diffuse, specular;
  if (uShadingModel == MODEL_GOURAUD) {
    // Gouraud: 정점에서 계산한 조명을 보간해서 그대로 사용 (픽셀마다 조명 계산 안 함)
    ambient = vAmbient * albedo;
    diffuse = vDiffuse * albedo;
    specular = vSpecular;
  } else {
    computeLighting(uShadingModel, vWorldPos, N, V, albedo, ambient, diffuse, specular);
  }
  vec3 color = ambient + diffuse + specular;
  if (uEnvMode != ENV_NONE) color = mix(color, environmentColor(N, V), uEnvMix);

  // 디버그 보기: 중간 계산값을 색으로 직접 출력
  if (uViewMode == VIEW_NORMAL) color = N * 0.5 + 0.5;            // [-1,1] → [0,1]  (x=빨강, y=초록, z=파랑)
  else if (uViewMode == VIEW_UV) color = vec3(fract(uv), 0.0);     // u=빨강, v=초록
  else if (uViewMode == VIEW_DEPTH) color = vec3(1.0 - clamp(linearDepth(gl_FragCoord.z) / uDepthRange, 0.0, 1.0));
  else if (uViewMode == VIEW_AMBIENT) color = ambient;
  else if (uViewMode == VIEW_DIFFUSE) color = diffuse;
  else if (uViewMode == VIEW_SPECULAR) color = specular;

  // 출력 인코딩 (선형 → sRGB). 법선·UV·깊이 보기는 "빛의 양"이 아니라 데이터를 그대로 보여 주는
  // 화면이므로 인코딩하지 않는다 → 감마 설정과 관계없이 같은 값이 보인다.
  // (ambient만/diffuse만/specular만 보기는 빛의 양이므로 일반 화면과 같이 인코딩한다)
  bool isDataView = uViewMode == VIEW_NORMAL || uViewMode == VIEW_UV || uViewMode == VIEW_DEPTH;
  if (uGammaCorrect && !isDataView) color = linearToSrgb(color);
  outColor = vec4(color, 1.0);
}
`;
