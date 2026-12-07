// 이 파일이 하는 일: 간단한 Cook-Torrance(GGX) 물리 기반 셰이딩(PBR) GLSL.
// 별도 슬라이더 없이 고전 재질 값을 그대로 쓴다:
//   albedo = 확산 색(k_d),  F0(정면 반사율) = 정반사 색(k_s),  거칠기 α = sqrt(2 / (n + 2))

export const PBR_GLSL = /* glsl */ `
const float PI = 3.14159265;

// GGX 법선 분포 함수 (미세면 중 H 방향을 향한 비율):
//   D = α² / ( π · ((N·H)²(α² − 1) + 1)² )
float distributionGGX(float NdotH, float a) {
  float a2 = a * a;
  float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}

// Smith-Schlick 기하 함수 (미세면끼리 가려지는 정도):
//   G1(x) = (N·x) / ((N·x)(1 − k) + k),  k = α / 2,   G = G1(L) · G1(V)
float geometrySmith(float NdotL, float NdotV, float a) {
  float k = a * 0.5;
  float gL = NdotL / (NdotL * (1.0 - k) + k);
  float gV = NdotV / (NdotV * (1.0 - k) + k);
  return gL * gV;
}

// Fresnel-Schlick 근사 (비스듬히 볼수록 반사가 강해짐):
//   F = F0 + (1 − F0)(1 − H·V)⁵
vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(1.0 - cosTheta, 5.0);
}

// Cook-Torrance BRDF:
//   f = k_d · albedo / π  +  D·G·F / (4 (N·L)(N·V)),   k_d = 1 − F (에너지 보존)
// 반환값에 N·L·radiance를 곱하는 것은 호출하는 쪽(lighting.ts)에서 한다.
// 다른 모델과 밝기를 맞추려고 광원 세기를 π배로 정의하는 관례를 써서 1/π를 상쇄했다.
void cookTorrance(vec3 N, vec3 V, vec3 L, vec3 albedo, vec3 F0, float shininess,
                  out vec3 diffuse, out vec3 specular) {
  float a = sqrt(2.0 / (shininess + 2.0)); // Blinn-Phong 지수 → GGX 거칠기 근사
  vec3 H = normalize(L + V);
  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 1e-4);
  float NdotH = max(dot(N, H), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  float D = distributionGGX(NdotH, a);
  float G = geometrySmith(NdotL, NdotV, a);
  vec3 F = fresnelSchlick(HdotV, F0);

  diffuse = (vec3(1.0) - F) * albedo;
  specular = PI * D * G * F / max(4.0 * NdotL * NdotV, 1e-4);
}
`;
