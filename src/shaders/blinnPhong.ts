// 이 파일이 하는 일: Blinn-Phong 모델의 정반사 항 GLSL.
// 반사 벡터 R 대신 하프 벡터 H를 쓰므로 계산이 싸고, 넓은 각도에서도 하이라이트가 자연스럽다.

export const BLINN_GLSL = /* glsl */ `
// Blinn-Phong 정반사:
//   H = normalize(L + V)                 (빛 방향과 시선 방향의 "중간" 벡터)
//   I_s = k_s · max(N·H, 0)^n
// 같은 n이면 Phong보다 하이라이트가 넓다 (비슷하게 맞추려면 n을 약 4배로).
float blinnSpecular(vec3 N, vec3 L, vec3 V, float shininess) {
  vec3 H = normalize(L + V);
  return pow(max(dot(N, H), 0.0), shininess);
}
`;
