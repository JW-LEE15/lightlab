// 이 파일이 하는 일: Toon(셀) 셰이딩 GLSL.
// 연속적인 밝기 N·L을 몇 개의 단계로 끊어서(양자화) 만화 같은 느낌을 낸다.

export const TOON_GLSL = /* glsl */ `
const float TOON_STEPS = 4.0;

// 단계 셰이딩: d = ceil(N·L × 단계수) / 단계수   → 밝기가 1/4, 2/4, 3/4, 1 중 하나
float toonDiffuse(float NdotL) {
  return ceil(NdotL * TOON_STEPS) / TOON_STEPS;
}

// 하이라이트도 경계가 딱 떨어지게: Blinn 값이 0.5를 넘으면 1, 아니면 0
float toonSpecular(vec3 N, vec3 L, vec3 V, float shininess) {
  return step(0.5, blinnSpecular(N, L, V, shininess));
}
`;
