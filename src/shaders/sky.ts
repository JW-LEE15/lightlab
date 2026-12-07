// 이 파일이 하는 일: 큐브맵을 배경(스카이박스)으로 그리는 셰이더.
// 정점 버퍼 없이 gl_VertexID로 화면을 덮는 큰 삼각형 1개를 만들고,
// 픽셀마다 "카메라에서 그 픽셀로 향하는 방향"으로 큐브맵을 샘플링한다.

import { SRGB_GLSL } from './srgb';

export const SKY_VS = /* glsl */ `#version 300 es
uniform mat4 uInvViewProj; // (투영 × 회전만 있는 뷰)의 역행렬
out vec3 vDir;
void main() {
  // 정점 0,1,2 → (-1,-1), (3,-1), (-1,3): 화면 전체를 덮는 삼각형
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)) * 2.0 - 1.0;
  // 화면 좌표를 거꾸로 변환하면 그 픽셀을 지나는 시선 방향을 얻는다 (뷰의 이동은 뺐으므로 원점 기준 방향)
  vec4 world = uInvViewProj * vec4(p, 1.0, 1.0);
  vDir = world.xyz / world.w;
  gl_Position = vec4(p, 1.0, 1.0);
}
`;

export const SKY_FS = /* glsl */ `#version 300 es
precision highp float;
uniform samplerCube uEnvMap;
uniform bool uGammaCorrect;
in vec3 vDir;
out vec4 outColor;
${SRGB_GLSL}
void main() {
  vec3 c = texture(uEnvMap, normalize(vDir)).rgb;
  // 감마 보정 시: sRGB 큐브맵 → (GPU가 선형으로 디코딩) → 다시 sRGB로 인코딩.
  // 결과적으로 하늘은 두 모드에서 거의 같게 보인다. 바뀌는 것은 반사·굴절처럼 조명과 섞이는 부분이다.
  if (uGammaCorrect) c = linearToSrgb(c);
  outColor = vec4(c, 1.0);
}
`;
