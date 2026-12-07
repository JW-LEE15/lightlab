// 이 파일이 하는 일: 광원(방향광·점광원·스포트라이트) 구조체와 공통 계산(거리 감쇠, 스포트 경계)을 담은 GLSL.
// 정점 셰이더(Gouraud)와 프래그먼트 셰이더가 같은 코드를 공유한다.

export const LIGHTS_GLSL = /* glsl */ `
#define LIGHT_DIRECTIONAL 0
#define LIGHT_POINT 1
#define LIGHT_SPOT 2
#define MAX_LIGHTS 3

struct Light {
  bool enabled;
  int type;
  vec3 color;        // 빛의 색 × 세기 (CPU에서 미리 곱해서 보냄)
  vec3 position;     // 월드 좌표 위치 (점광원·스포트)
  vec3 direction;    // 빛이 나아가는 방향, 단위 벡터 (방향광·스포트)
  vec3 attenuation;  // (Kc, Kl, Kq) = (constant, linear, quadratic)
  float cosInner;    // cos(내부 원뿔 각)
  float cosOuter;    // cos(외부 원뿔 각)
};
uniform Light uLights[MAX_LIGHTS];

// 거리 감쇠:  att(d) = 1 / (Kc + Kl·d + Kq·d²)
float distanceAttenuation(vec3 k, float d) {
  return 1.0 / (k.x + k.y * d + k.z * d * d);
}

// 스포트라이트 경계 (부드러운 가장자리):
//   cosθ = dot(-L, D)   (θ: 스포트 축 D와 "광원→표면" 방향 사이 각)
//   s = clamp((cosθ − cosOuter) / (cosInner − cosOuter), 0, 1)
//   → 내부 원뿔 안은 1, 외부 원뿔 밖은 0, 그 사이는 선형으로 줄어든다.
float spotFactor(vec3 L, vec3 D, float cosInner, float cosOuter) {
  float cosTheta = dot(-L, D);
  return clamp((cosTheta - cosOuter) / max(cosInner - cosOuter, 1e-4), 0.0, 1.0);
}

// 표면의 점 P에서 본 광원:
//   L        = 표면 → 광원 방향 (단위 벡터)
//   radiance = 표면에 도달하는 빛의 양 (색 × 감쇠 × 스포트 계수)
void evalLight(Light light, vec3 P, out vec3 L, out vec3 radiance) {
  if (light.type == LIGHT_DIRECTIONAL) {
    L = -light.direction;          // 태양처럼 무한히 먼 빛: 모든 점에서 방향이 같고 감쇠 없음
    radiance = light.color;
    return;
  }
  vec3 toLight = light.position - P;
  float d = length(toLight);
  L = toLight / d;
  radiance = light.color * distanceAttenuation(light.attenuation, d);
  if (light.type == LIGHT_SPOT) {
    radiance *= spotFactor(L, light.direction, light.cosInner, light.cosOuter);
  }
}
`;
