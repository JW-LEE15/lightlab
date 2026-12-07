// 이 파일이 하는 일: 조명 없이 단색으로 그리는 셰이더.
// 광원 위치 표시용 작은 구와 와이어프레임 선을 그릴 때 쓴다.

export const UNLIT_VS = /* glsl */ `#version 300 es
layout(location = 0) in vec3 aPosition;
uniform mat4 uModelMatrix;
uniform mat4 uViewProj;
void main() {
  gl_Position = uViewProj * uModelMatrix * vec4(aPosition, 1.0);
}
`;

export const UNLIT_FS = /* glsl */ `#version 300 es
precision mediump float;
uniform vec3 uColor;
out vec4 outColor;
void main() {
  outColor = vec4(uColor, 1.0);
}
`;
