// 이 파일이 하는 일: 모든 셰이딩 모델의 GLSL 조각을 합치고, 광원 3개를 돌며
// ambient / diffuse / specular 를 따로 누적하는 computeLighting()을 정의한다.
// 따로 누적하는 이유: 디버그 모드에서 각 조명 항만 떼어 보기 위해서.

import { LIGHTS_GLSL } from './lights';
import { PHONG_GLSL } from './phong';
import { BLINN_GLSL } from './blinnPhong';
import { TOON_GLSL } from './toon';
import { PBR_GLSL } from './pbr';

export const LIGHTING_GLSL = /* glsl */ `
#define MODEL_FLAT 0
#define MODEL_GOURAUD 1
#define MODEL_PHONG 2
#define MODEL_BLINN 3
#define MODEL_TOON 4
#define MODEL_PBR 5

${LIGHTS_GLSL}
${PHONG_GLSL}
${BLINN_GLSL}
${TOON_GLSL}
${PBR_GLSL}

uniform float uAmbient;      // 주변광 세기 I_a
uniform vec3 uMatAmbient;    // k_a
uniform vec3 uMatDiffuse;    // k_d
uniform vec3 uMatSpecular;   // k_s
uniform float uShininess;    // n

// albedo: 텍스처 색 (텍스처가 없으면 흰색). 주변광·확산 색에 곱한다.
void computeLighting(int model, vec3 P, vec3 N, vec3 V, vec3 albedo,
                     out vec3 ambient, out vec3 diffuse, out vec3 specular) {
  // 주변광: I_ambient = I_a · k_a  (간접광을 상수로 근사)
  ambient = uAmbient * uMatAmbient * albedo;
  diffuse = vec3(0.0);
  specular = vec3(0.0);
  vec3 kd = uMatDiffuse * albedo;

  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (!uLights[i].enabled) continue;
    vec3 L, radiance;
    evalLight(uLights[i], P, L, radiance);
    float NdotL = dot(N, L);
    if (NdotL <= 0.0) continue; // 표면 뒤에서 오는 빛은 기여 없음

    if (model == MODEL_TOON) {
      diffuse += kd * toonDiffuse(NdotL) * radiance;
      specular += uMatSpecular * toonSpecular(N, L, V, uShininess) * radiance;
    } else if (model == MODEL_PBR) {
      vec3 d, s;
      cookTorrance(N, V, L, kd, uMatSpecular, uShininess, d, s);
      diffuse += d * NdotL * radiance;
      specular += s * NdotL * radiance;
    } else {
      // Lambert 확산:  I_d = k_d · max(N·L, 0) · I_light
      diffuse += kd * NdotL * radiance;
      float s = (model == MODEL_BLINN) ? blinnSpecular(N, L, V, uShininess)
                                       : phongSpecular(N, L, V, uShininess); // Flat, Gouraud, Phong
      specular += uMatSpecular * s * radiance;
    }
  }
}
`;
