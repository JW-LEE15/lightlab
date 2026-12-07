// 이 파일이 하는 일: Phong 반사 모델의 정반사(specular) 항 GLSL.
// 확산(diffuse) 항은 모든 고전 모델이 공유하는 Lambert 식이라 lighting.ts에 있다.

export const PHONG_GLSL = /* glsl */ `
// Phong 정반사:
//   R = reflect(−L, N) = 2(N·L)N − L     (빛이 표면에서 거울처럼 반사되는 방향)
//   I_s = k_s · max(R·V, 0)^n            (n = shininess, 클수록 하이라이트가 작고 날카로움)
float phongSpecular(vec3 N, vec3 L, vec3 V, float shininess) {
  vec3 R = reflect(-L, N);
  return pow(max(dot(R, V), 0.0), shininess);
}
`;
