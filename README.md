# LightLab — WebGL2 조명·재질 실험실

같은 3D 물체에 여러 **셰이딩 모델 · 광원 · 재질 · 텍스처 기법**을 바꿔 적용하면서 결과를 실시간으로 비교하는 웹 애플리케이션입니다.
컴퓨터 그래픽스 수업 개인 과제로 만들었습니다.

- 순수 **WebGL2 + GLSL ES 3.00**만 사용 (Three.js, gl-matrix 같은 그래픽스·수학 라이브러리 없음)
- 행렬·벡터 연산, 메시, 텍스처, 노멀 맵, 큐브맵을 모두 **코드로 직접 생성** (외부 이미지·모델 파일 없음)
- TypeScript + Vite, 셰이더는 `.ts` 파일의 템플릿 문자열로 관리

---

## 1. 실행 방법

### 가장 쉬운 방법 (설치 필요 없음)
**▶ [바로 실행하기](https://jw-lee15.github.io/lightlab/lightlab-standalone.html)**: 링크를 한 번 누르면 브라우저에서 바로 실행됩니다 (GitHub Pages로 배포).

또는 저장소를 내려받은 뒤 `lightlab-standalone.html`을 더블클릭해도 됩니다. 크롬·엣지·파이어폭스 최신 버전에서 동작합니다.

### 개발 환경
Node.js 18 이상이 필요합니다.

```bash
npm install          # 처음 한 번
npm run dev          # 개발 서버 → 터미널에 나온 주소(보통 http://localhost:5173)를 브라우저로 열기
npm run typecheck    # 타입 검사만
npm run build        # 타입 검사 + dist/ 빌드 + lightlab-standalone.html 생성
npm run preview      # 빌드 결과(dist/)를 로컬 서버로 확인
```

`npm run build`의 마지막 단계(`scripts/build-standalone.mjs`)가 `dist/`의 JS·CSS를 HTML 안에 넣어 단일 파일을 만듭니다.

## 2. 조작법

| 입력 | 동작 |
|---|---|
| 빈 곳 왼쪽 드래그 | 카메라 회전 (오빗) |
| 마우스 휠 | 줌 |
| 오른쪽 드래그 (또는 빈 곳에서 Shift + 드래그) | 카메라 이동 (pan) |
| **광원 구 위에 마우스** | 핸들이 흰색으로 커지고 커서가 grab으로 바뀜 |
| **광원 구 드래그** | 광원 이동 (화면에서 마우스를 따라옴) |
| 광원 구 **Shift + 드래그** | 높이를 고정하고 바닥과 평행하게만 이동 |
| 광원을 끄는 중 **휠** | 카메라 쪽으로 앞뒤(깊이) 이동 |
| 스포트의 작은 타깃 구 드래그 | 스포트가 비추는 지점 = 방향 변경 |
| 방향광의 구면 핸들 드래그 | 가상의 구 표면을 따라 방향 변경 |
| 분할선 드래그 | 분할 비교 경계 이동 |
| **H** 키 | 패널·오버레이 숨기기/보이기 (발표용, 한글 자판 상태의 `ㅗ`도 동작) |
| 패널 왼쪽 위 ▶ 버튼 | 패널 전체 접기 |
| 각 섹션 제목 클릭 | 섹션 접기/펴기 |

브라우저 개발자 도구 콘솔에서 `lightlab.state`를 직접 바꿀 수도 있습니다. 예: `lightlab.state.shading = 3; lightlab.refreshUI()`

## 3. 기능 목록

| 분류 | 기능 |
|---|---|
| 물체 | 구·정육면체·토러스·원기둥 (위치·법선·UV·탄젠트 모두 생성), 바닥 평면, 자동 회전 |
| 셰이딩 모델 | Flat, Gouraud(정점 조명), Phong, Blinn-Phong, Toon(4단계), Cook-Torrance GGX (PBR) |
| **감마 보정** | 선형 공간 조명 + 마지막에만 sRGB 인코딩 (켜기/끄기). 색 텍스처·큐브맵은 `SRGB8_ALPHA8`, 노멀 맵은 `RGBA8` 유지, 재질·광원 색은 CPU에서 선형 변환 |
| 분할 비교 | scissor로 화면을 둘로 나눠 비교 — ① 셰이딩 모델 비교 ② **같은 모델로 감마 보정 끔 │ 켬** 비교. 분할선 드래그 |
| 광원 (3개) | 각각 켜기/끄기, 종류(방향광/점광원/스포트라이트), 색, 세기, 위치, 방향, 감쇠(c/l/q), 스포트 내부/외부 원뿔 각, 궤도 회전, 주변광 세기 |
| **광원 직접 조작** | CPU 레이캐스팅 피킹, 호버 강조, 카메라 정면 평면/수평면(Shift)/깊이(휠) 드래그, 스포트 위치·타깃 핸들, 방향광 구면 핸들과 방향선, 패널 슬라이더와 양방향 동기화 |
| 재질 | ambient/diffuse/specular 색, shininess, 프리셋 15종 (금·은·구리·황동·청동·크롬·에메랄드·진주·루비·플라스틱 3종·고무 3종) |
| 텍스처 | 체커보드·벽돌 (코드 생성), 필터 6종 (NEAREST, LINEAR, 밉맵 4종), 랩 3종, UV 반복 배율 |
| 노멀 매핑 | 높이 데이터 → 노멀 맵 생성, TBN 행렬 적용, 패턴 2종, 켜기/끄기, 세기 |
| 환경 매핑 | 코드로 만든 큐브맵 스카이박스, 반사, 굴절(IOR 슬라이더, Fresnel 혼합), 섞는 비율 |
| 디버그 | 법선/UV/깊이 보기, ambient만/diffuse만/specular만, 와이어프레임(선 인덱스 버퍼), 비균등 스케일 + "법선 행렬 끄기" 오류 시연 |
| UI | 섹션형 접이식 패널(한국어), 오버레이(FPS·프레임 시간·CPU 시간·해상도·정점/삼각형 수·셰이딩 모델·감마·GPU 이름), 소프트웨어 렌더러 경고, PNG 스크린샷, H 키 |

## 4. 파일 구조

```
├─ index.html                  캔버스·패널·오버레이 자리
├─ lightlab-standalone.html    빌드로 생성되는 단일 실행 파일
├─ scripts/build-standalone.mjs  dist의 JS·CSS를 HTML 하나로 합침
└─ src/
   ├─ main.ts       초기화, 텍스처·메시 준비, 렌더 루프(장면 그리기, 분할 비교, 광원 핸들, 스크린샷, 통계)
   ├─ state.ts      공유 상태, 선택지 목록, 재질 프리셋 표, 광원 궤도 회전
   ├─ math.ts       vec3, mat4: 곱셈·perspective·lookAt·전치·역행렬(가우스-조던)·법선 행렬·점 변환
   ├─ color.ts      sRGB → 선형 변환 (CPU, 재질·광원 색용)
   ├─ gl.ts         셰이더 컴파일(줄 번호 에러), VAO/버퍼, 2D 텍스처·큐브맵(RGBA8/SRGB8_ALPHA8), 동적 선분
   ├─ camera.ts     오빗 카메라 (구면 좌표 + 마우스 입력, 광원 드래그용 입력 훅)
   ├─ picking.ts    마우스 → 월드 광선(역투영), 광선-구·광선-평면 교차
   ├─ lightDrag.ts  광원 핸들 목록, 호버·드래그·Shift·휠, 이동 범위 제한
   ├─ geometry.ts   매개변수 곡면 격자, 각 도형, 탄젠트 계산, 와이어프레임 선 인덱스
   ├─ textures.ts   체커·벽돌 텍스처, 높이 맵 → 노멀 맵, 하늘 큐브맵 6면
   ├─ ui.ts         패널 컨트롤 헬퍼, 섹션 구성, 분할선, H 키, 오버레이
   ├─ style.css     레이아웃과 패널 모양
   └─ shaders/
      ├─ lights.ts      광원 구조체, 거리 감쇠, 스포트 경계, evalLight
      ├─ phong.ts       Phong 정반사
      ├─ blinnPhong.ts  Blinn-Phong 정반사
      ├─ toon.ts        단계 셰이딩
      ├─ pbr.ts         GGX D, Smith G, Fresnel-Schlick F, Cook-Torrance
      ├─ lighting.ts    위 조각들을 합치고 광원 루프로 ambient/diffuse/specular 누적
      ├─ srgb.ts        선형 → sRGB 출력 인코딩 (정확한 식)
      ├─ object.ts      물체·바닥 셰이더 (Gouraud, Flat, 텍스처, 노멀 맵, 환경 매핑, 디버그 보기, 출력 인코딩)
      ├─ sky.ts         스카이박스 (정점 버퍼 없는 전체 화면 삼각형)
      └─ unlit.ts       단색 셰이더 (광원 핸들, 방향선, 와이어프레임)
```

모든 파일 맨 위에 "이 파일이 하는 일" 주석이 있습니다.

## 5. 그래픽스 개념 ↔ 코드 위치 (발표 준비용)

| 개념 | 핵심 식 / 아이디어 | 위치 |
|---|---|---|
| 행렬 곱 (열 우선) | `out[c·4+r] = Σ a[k·4+r]·b[c·4+k]` | [math.ts:58](src/math.ts#L58) `multiply` |
| 원근 투영 | `f = 1/tan(fov/2)`, `w' = −z` | [math.ts:110](src/math.ts#L110) `perspective` |
| 뷰 행렬 | 카메라 축 x,y,z를 행으로, 이동 `−dot(axis, eye)` | [math.ts:128](src/math.ts#L128) `lookAt` |
| 역행렬 | 가우스-조던 소거 `[M | I] → [I | M⁻¹]` | [math.ts:153](src/math.ts#L153) `invert` |
| **법선 행렬** | `N = (M⁻¹)ᵀ` — 비균등 스케일에서도 법선이 표면에 수직 | [math.ts:207](src/math.ts#L207) `normalMatrix`, 오류 시연 [main.ts:149](src/main.ts#L149) `drawLit` |
| 오빗 카메라 | 구면 좌표 → `eye = target + d(cos p sin y, sin p, cos p cos y)` | [camera.ts:8](src/camera.ts#L8) |
| 매개변수 곡면 메시 | `(u,v) → 위치, 법선`, 격자 삼각형 감기 방향 | [geometry.ts:24](src/geometry.ts#L24) `grid`, [geometry.ts:141](src/geometry.ts#L141)~ 도형들 |
| 탄젠트 계산 | `e1 = du1·T + dv1·B, e2 = du2·T + dv2·B` 풀기, 그람-슈미트, 손잡이 w | [geometry.ts:71](src/geometry.ts#L71) `computeTangents` |
| 와이어프레임 | 삼각형 → 중복 없는 모서리 → `gl.LINES` | [geometry.ts:109](src/geometry.ts#L109) `buildLineIndices`, [main.ts:201](src/main.ts#L201) `drawScene` |
| VAO / 정점 속성 | location 0~3 = 위치·법선·UV·탄젠트 | [gl.ts:79](src/gl.ts#L79) `createMesh` |
| 주변광 + Lambert 확산 | `I = I_a·k_a + k_d·max(N·L,0)·I_light` | [lighting.ts:32](src/shaders/lighting.ts#L32) `computeLighting` (Lambert는 [56행](src/shaders/lighting.ts#L56)) |
| Phong 반사 벡터 | `R = 2(N·L)N − L`, `k_s·max(R·V,0)ⁿ` | [phong.ts:8](src/shaders/phong.ts#L8) |
| Blinn 하프 벡터 | `H = normalize(L+V)`, `k_s·max(N·H,0)ⁿ` | [blinnPhong.ts:9](src/shaders/blinnPhong.ts#L9) |
| Toon | `ceil(N·L × 4) / 4`, 하이라이트 `step(0.5, ·)` | [toon.ts:8](src/shaders/toon.ts#L8) |
| GGX / Smith / Fresnel | `D = α²/(π((N·H)²(α²−1)+1)²)`, `G1 = N·x/((N·x)(1−k)+k)`, `F = F0+(1−F0)(1−H·V)⁵` | [pbr.ts:10](src/shaders/pbr.ts#L10), [18](src/shaders/pbr.ts#L18), [27](src/shaders/pbr.ts#L27) |
| Cook-Torrance | `f = (1−F)·albedo/π + DGF/(4(N·L)(N·V))` | [pbr.ts:35](src/shaders/pbr.ts#L35) |
| Gouraud | 정점 셰이더에서 조명 → 보간 | [object.ts:44](src/shaders/object.ts#L44) (정점), [165행](src/shaders/object.ts#L165) (프래그먼트) |
| Flat | `N = normalize(dFdx(P) × dFdy(P))` | [object.ts:154](src/shaders/object.ts#L154) |
| 거리 감쇠 | `1 / (Kc + Kl·d + Kq·d²)` | [lights.ts:23](src/shaders/lights.ts#L23) |
| 스포트라이트 경계 | `clamp((cosθ − cosOuter)/(cosInner − cosOuter), 0, 1)` | [lights.ts:31](src/shaders/lights.ts#L31) |
| 광원 종류 처리 | 방향광 `L = −dir`, 점·스포트 `L = normalize(pos − P)` | [lights.ts:39](src/shaders/lights.ts#L39) `evalLight` |
| 텍스처 필터·랩 | MIN/MAG 필터, 밉맵 단계 선택, REPEAT/CLAMP/MIRRORED | [gl.ts:147](src/gl.ts#L147) `setSampling`, 밉맵 생성 [gl.ts:130](src/gl.ts#L130) |
| UV 반복 | `uv' = (uv − 0.5)·배율 + 0.5` | [object.ts:107](src/shaders/object.ts#L107) |
| 절차적 텍스처 | 체커, 엇갈린 벽돌 + 해시 색 변화 | [textures.ts:37](src/textures.ts#L37), [textures.ts:162](src/textures.ts#L162) |
| 높이 → 노멀 맵 | `n = normalize(−∂h/∂u·k, −∂h/∂v·k, 1)`, `rgb = n·0.5+0.5` | [textures.ts:140](src/textures.ts#L140) |
| **TBN 노멀 매핑** | `n_world = [T B N]·n_tangent`, `B = (N×T)·w` | [object.ts:115](src/shaders/object.ts#L115) `applyNormalMap` |
| 큐브맵 생성 | 면별 `(s,t) → 방향` 표, 하늘 함수 | [textures.ts:92](src/textures.ts#L92), [textures.ts:69](src/textures.ts#L69) |
| 스카이박스 | 이동 없는 뷰의 역행렬로 픽셀 → 시선 방향 | [sky.ts:10](src/shaders/sky.ts#L10), [main.ts:185](src/main.ts#L185) |
| 반사·굴절·Fresnel | `R = I − 2(N·I)N`, `refract(I, N, 1/IOR)`, Schlick `F0 = ((1−n)/(1+n))²` | [object.ts:125](src/shaders/object.ts#L125) `environmentColor` |
| 깊이 선형화 | `z_view = 2nf / (f + n − z_ndc(f − n))` | [object.ts:144](src/shaders/object.ts#L144) `linearDepth` |
| **감마 보정 (출력 인코딩)** | 선형에서 조명 → 마지막에 `c ≤ 0.0031308 ? 12.92c : 1.055c^(1/2.4) − 0.055` (pow 1/2.2 근사와 비교 주석) | [srgb.ts:16](src/shaders/srgb.ts#L16) `linearToSrgb`, 데이터 보기 제외 [object.ts:187](src/shaders/object.ts#L187) |
| **sRGB 텍스처** | 색은 `SRGB8_ALPHA8`(GPU가 읽을 때 선형으로 디코딩), 노멀 맵은 `RGBA8` (이유 주석) | [gl.ts:130](src/gl.ts#L130), [main.ts:70](src/main.ts#L70) 색 텍스처 두 벌, [main.ts:78](src/main.ts#L78) 노멀 맵 |
| 재질·광원 색 선형화 | CPU에서 `((c+0.055)/1.055)^2.4` (이유 주석) | [color.ts:22](src/color.ts#L22), 적용 [main.ts:124](src/main.ts#L124) |
| 감마 분할 비교 | 같은 모델을 scissor 영역 2개에 감마 끔/켬으로 | [main.ts:359](src/main.ts#L359) |
| **역투영 (화면 → 광선)** | 픽셀 → NDC → `(P·V)⁻¹`로 가까운/먼 면의 점 → 방향 | [picking.ts:30](src/picking.ts#L30) `screenToRay`, 정방향 [picking.ts:39](src/picking.ts#L39) `worldToScreen` |
| **레이캐스팅 피킹** | 광선-구 `t = −b ± √(b² − c)`, 판정 반지름 > 표시 반지름 | [picking.ts:56](src/picking.ts#L56), [lightDrag.ts:88](src/lightDrag.ts#L88) `pick` |
| 드래그 평면 | 광선-평면 `t = (P0 − O)·n / (d·n)`, 법선 = 카메라 정면 또는 +Y(Shift) | [picking.ts:79](src/picking.ts#L79), [lightDrag.ts:112](src/lightDrag.ts#L112) `planeHit` |
| 방향광 구면 드래그 / 깊이 이동 | 광선-구 교점 중 가까운 쪽, 휠은 카메라→핸들 방향 | [lightDrag.ts:192](src/lightDrag.ts#L192), [lightDrag.ts:211](src/lightDrag.ts#L211) |
| 카메라와 입력 분리 | pointerdown을 광원이 먼저 확인, pointer capture | [lightDrag.ts:118](src/lightDrag.ts#L118) `tryStart`, [main.ts:104](src/main.ts#L104) |
| 분할 비교 (scissor) | 같은 장면을 scissor 영역 2개에 다른 설정으로 | [main.ts:362](src/main.ts#L362) |
| 폴리곤 오프셋 | 와이어프레임이 면에 묻히지 않도록 면을 뒤로 | [main.ts:222](src/main.ts#L222) |
| 성능 (DPR 제한) | `min(devicePixelRatio, 1.5)` | [main.ts:275](src/main.ts#L275) `resizeCanvas` |
| GPU 이름 / 경고 | `WEBGL_debug_renderer_info`, SwiftShader·llvmpipe·Basic Render 검사 | [main.ts:287](src/main.ts#L287), [ui.ts:229](src/ui.ts#L229) |

## 6. 설계상 선택과 의도적 단순화 (질문 대비)

- **셰이딩 모델 전환 방식**: 모델마다 셰이더 프로그램을 따로 만들지 않고, 프로그램 1개에서 `uShadingModel` uniform으로 분기합니다. 프레임 전체에서 값이 같은 uniform 분기라 GPU 비용이 거의 없고, 분할 비교 때 uniform 값만 바꿔 두 번 그리면 됩니다.
- **PBR 입력값**: 별도 슬라이더 없이 고전 재질을 변환해 씁니다. albedo = k_d, F0 = k_s, 거칠기 α = √(2/(n+2)) (Blinn-Phong 지수 ↔ 미세면 거칠기 근사, Walter et al. 2007). 다른 모델과 밝기를 맞추려고 광원 세기를 π배로 정의하는 관례를 써서 1/π를 상쇄했습니다.
- **감마 보정은 선택 사항이고 기본값은 끔**입니다. 고전 OpenGL 재질 표는 감마 보정이 없던 시절의 값이라, 끈 상태가 표의 원래 의도와 같습니다. 켜면 아래가 한꺼번에 바뀌고, 일부만 적용되는 경우는 없습니다.
  - 색 텍스처·큐브맵이 `SRGB8_ALPHA8` 텍스처로 바뀝니다 (같은 데이터로 미리 두 벌을 만들어 둠).
  - 재질·광원 색이 CPU에서 선형으로 변환됩니다.
  - 셰이더 마지막에 sRGB 인코딩을 합니다.
- **감마를 켜도 바꾸지 않은 것**:
  - 노멀 맵: 데이터라서 `RGBA8`을 유지합니다.
  - 법선·UV·깊이 보기: 데이터를 그대로 보여 주는 화면이라 인코딩하지 않습니다.
  - 광원 핸들·와이어프레임: 표시용 색이라 변환도 인코딩도 하지 않습니다.
  - "ambient만/diffuse만/specular만" 보기: 빛의 양이므로 일반 화면처럼 인코딩합니다.
- **밝기 기본값**: 감마를 켜고 끈 화면의 평균 밝기가 거의 같아서(측정값 56.5 / 56.0, 0~255) 주변광 등 기본값은 바꾸지 않았습니다. 감마를 켜면 그림자 쪽 경계가 더 부드럽게 넘어가고, 점광원·스포트의 빛 웅덩이가 넓고 자연스럽게 퍼집니다.
- **톤 매핑 없음**: 1을 넘는 빛은 sRGB 인코딩 전에 잘라 냅니다(clamp). 그래서 여러 광원이 겹친 하이라이트는 하얗게 포화됩니다. 이번 범위에서 의도적으로 뺐습니다.
- **굴절은 표면 1번만**: 물체에 들어가는 굴절만 계산하고, 반대편으로 나오는 두 번째 굴절은 생략한 근사입니다.
- **환경 매핑은 항상 픽셀 단위**: Gouraud 모드에서도 반사·굴절 색은 픽셀마다 계산합니다.
- **노멀 맵은 픽셀 단위 모델에서만**: Flat·Gouraud에서는 적용하지 않습니다.
- **광원 핸들은 항상 맨 위에 그립니다** (편집 도구 관례). 물체 뒤에 있어도 보이고, 피킹도 물체에 가려지는지 따지지 않습니다.
- **피킹 판정 반지름**: 표시 구 반지름(0.08)보다 큰 0.22로 잡아 클릭하기 쉽게 했습니다.
- **드래그 범위**: x·z는 −6~6, y는 바닥 바로 위(−1.15)~6입니다. 패널 슬라이더 범위와 같습니다.
- **방향광 핸들**: 원점을 중심으로 한 반지름 3.5인 가상의 구 위에 있습니다. 드래그하는 동안만 그 구를 와이어로 보여 줍니다.
- **궤도 회전과 드래그**: 궤도 회전은 광원 상태 값(위치·방위각) 자체를 매 프레임 돌립니다. 그래서 패널 슬라이더에도 실제 위치가 보입니다(초당 10번 갱신).
  - 드래그하는 동안에는 그 광원만 멈춥니다.
  - **놓으면 놓은 위치에서 다시 회전합니다** (궤도 회전 토글은 켜진 채 유지).
- **분할 비교에서의 피킹**: 양쪽 화면이 같은 카메라와 같은 전체 뷰포트를 쓰고 scissor로 잘라만 냅니다. 그래서 마우스 좌표 → 광선 계산을 양쪽에서 똑같이 하면 됩니다.
- **그림자 없음**: 과제 요구사항 밖이라 구현하지 않았습니다.
- **성능**:
  - 메시는 물체당 약 2천~5천 정점, 장면 전체 1만 3천 삼각형 이하입니다.
  - 픽셀 셰이더에 노이즈 같은 반복 계산이 없습니다. 텍스처는 시작할 때 한 번만 CPU에서 생성합니다.
  - 해상도는 DPR 1.5로 제한합니다.
  - 색 텍스처를 두 벌 두어서 GPU 메모리를 약 3 MB 더 씁니다.

## 7. 내 노트북에서 FPS 측정하는 방법

1. **하드웨어 가속 확인**: 앱 왼쪽 위 오버레이의 `GPU:` 줄에 실제 GPU 이름(예: `Intel(R) Iris(R) Xe Graphics`)이 나와야 합니다. 주황색 "하드웨어 가속이 꺼져 있음" 경고가 보이면 크롬 `설정 → 시스템 → 가능한 경우 그래픽 가속 사용`을 켜고 브라우저를 다시 시작하세요. `chrome://gpu`에서도 확인할 수 있습니다.
2. **조건 맞추기**: 전원 어댑터를 연결하고 Windows 전원 모드를 "최고 성능"으로 설정합니다. 다른 탭과 프로그램은 닫습니다.
3. **배포 상태로 실행**: `lightlab-standalone.html`을 열거나 `npm run build && npm run preview`로 실행합니다 (개발 서버보다 측정값이 정확합니다).
4. **1080p로 맞추기**: 브라우저 창을 F11로 전체 화면으로 만들고, 오버레이의 `해상도` 줄이 `1920×1080` 근처인지 확인합니다. (Windows 배율이 150%면 DPR 1.5가 적용되어도 1920×1080이 됩니다.) 측정 중에는 패널만 ▶ 버튼으로 접어 두세요. H 키는 오버레이까지 숨기므로 FPS를 볼 수 없습니다.
5. **가장 무거운 설정으로 측정**: 토러스, 광원 3개 모두 켜기, Cook-Torrance, 노멀 맵, 반사, 감마 보정 켜기, 분할 비교 켜기, 텍스처 `LINEAR_MIPMAP_LINEAR`. 30초 동안 오버레이의 FPS와 `프레임 ms`를 봅니다.
   - FPS는 모니터 주사율(60/120/144Hz)에서 멈춥니다. 60Hz 화면에서 60이 계속 나오면 목표 달성입니다.
   - `CPU ms`는 자바스크립트가 한 프레임을 준비하는 시간입니다. 1~2ms 이하면 병목이 GPU 쪽이라는 뜻입니다.
6. **더 자세히 보려면**: 개발자 도구(F12) → `Performance` 탭에서 5초간 녹화하면 프레임별 시간이 나옵니다. `⋮ → More tools → Rendering → Frame Rendering Stats`를 켜면 화면에 GPU 메모리와 FPS 그래프가 표시됩니다.
7. 결과를 표로 기록합니다: 노트북 모델 / GPU 이름 / 해상도 / 설정 / 평균 FPS / 프레임 ms / CPU ms.

> 개발 중 확인은 헤드리스 크롬의 **소프트웨어 렌더러(SwiftShader)**로만 했습니다. 이 환경에서는 CPU로 그리기 때문에 1280×760에서 약 15~45 FPS가 나왔고, 실제 GPU 성능과는 관계없습니다. 노트북의 실제 FPS는 위 방법으로 직접 측정해야 합니다.

## 8. 발표 시연 순서 추천 (5분)

새 기능 두 개를 넣으면서 텍스처·환경 매핑 구간을 조금 줄였습니다.

| 시간 | 시연 | 화면 조작 | 설명할 코드 |
|---|---|---|---|
| 0:00–0:20 | 소개 | 오버레이의 GPU 이름·FPS 보여 주기 | "라이브러리 없이 WebGL2만" — [math.ts](src/math.ts) 파일 구성 |
| 0:20–1:10 | 셰이딩 모델 | 정육면체 + 분할 비교 **Gouraud │ Phong** → 하이라이트가 Gouraud에서 사라짐. 구로 바꿔 **Flat │ Blinn-Phong**, 이어서 Toon | [lighting.ts](src/shaders/lighting.ts) `computeLighting`, Phong `R` vs Blinn `H`, Flat의 `dFdx × dFdy` |
| 1:10–2:10 | **광원 + 마우스 드래그** | 광원 1·2를 끄고 스포트만 남김 → **스포트 구를 직접 끌어 옮기고, 타깃 구를 끌어 방향 바꾸기**, 패널 슬라이더가 따라 움직이는 것 보여 주기. 내부/외부 각으로 경계 부드럽게. 점광원을 켜고 Shift 드래그로 바닥 가까이 → 감쇠 효과 | [lights.ts](src/shaders/lights.ts) `spotFactor`, [picking.ts](src/picking.ts) `screenToRay` 4단계 주석 (피킹 = 렌더링 파이프라인의 역순) |
| 2:10–3:00 | 재질 · PBR · **감마 보정** | 프리셋 "금" → 분할 비교 **Phong │ Cook-Torrance** → 비교 종류를 **감마 보정 끔 │ 켬**으로 바꿔 그림자 경계와 빛 웅덩이 차이 보여 주기 | [pbr.ts](src/shaders/pbr.ts) D·G·F, [srgb.ts](src/shaders/srgb.ts) 인코딩 식, [main.ts](src/main.ts) 노멀 맵이 sRGB가 아닌 이유 주석 |
| 3:00–3:35 | 텍스처 | 카메라를 낮춰 바닥을 비스듬히, 필터 **NEAREST ↔ LINEAR_MIPMAP_LINEAR** (먼 곳 지글거림), 랩 모드는 하나만(MIRRORED) | [gl.ts](src/gl.ts) `setSampling` |
| 3:35–4:05 | 노멀 매핑 | 벽돌 텍스처 + 노멀 맵 켜기/끄기 → 디버그 "법선" 보기 | [object.ts](src/shaders/object.ts) `applyNormalMap` (TBN) |
| 4:05–4:30 | 환경 매핑 | 반사 → 굴절, IOR 1.0 → 2.4 | `environmentColor` (reflect, refract, Fresnel) |
| 4:30–5:00 | 법선 행렬 · 마무리 | 비균등 스케일 켜기 → "법선 행렬 끄기" 토글 (법선 보기 모드로 비교), H 키로 화면 정리 | [math.ts](src/math.ts) `normalMatrix` 주석 (nᵀ·t = 0 증명) |

준비 팁:
- 시연 전에 `lightlab-standalone.html`을 열어 두고, 각 단계 설정을 미리 연습하세요.
- 광원 드래그는 카메라를 조금 멀리(휠 한두 번) 두면 핸들이 모두 화면에 들어와 잡기 쉽습니다.
- 실수했을 때는 새로 고침(F5)하면 기본값으로 돌아갑니다.

## 9. 참고 자료

- Khronos, *WebGL 2.0 Specification*, *OpenGL ES 3.0 / GLSL ES 3.00 Specification* (큐브맵 면 선택 표, 텍스처 필터링, sRGB 텍스처 포맷 정의)
- MDN Web Docs, *WebGL API* · `WEBGL_debug_renderer_info`
- IEC 61966-2-1:1999, *Default RGB colour space — sRGB* (sRGB 인코딩·디코딩 식)
- L. Gritz, E. d'Eon, "The Importance of Being Linear", *GPU Gems 3*, Ch. 24, 2007 (선형 공간 조명, 감마 보정)
- B. T. Phong, "Illumination for Computer Generated Pictures", *Communications of the ACM*, 1975
- J. F. Blinn, "Models of Light Reflection for Computer Synthesized Pictures", *SIGGRAPH*, 1977
- H. Gouraud, "Continuous Shading of Curved Surfaces", *IEEE Transactions on Computers*, 1971
- R. L. Cook, K. E. Torrance, "A Reflectance Model for Computer Graphics", *ACM TOG*, 1982
- B. Walter et al., "Microfacet Models for Refraction through Rough Surfaces", *EGSR*, 2007 (GGX, 지수 ↔ 거칠기 변환)
- C. Schlick, "An Inexpensive BRDF Model for Physically-based Rendering", *Computer Graphics Forum*, 1994 (Fresnel 근사, Smith G 근사)
- B. Karis, "Real Shading in Unreal Engine 4", *SIGGRAPH Course Notes*, 2013
- E. Lengyel, *Mathematics for 3D Game Programming and Computer Graphics* (UV 기반 탄젠트 계산)
- J. de Vries, *LearnOpenGL* (점광원 감쇠 계수 1, 0.09, 0.032 예시값)
- **재질 프리셋 값**: Mark J. Kilgard, OpenGL `teapots.c` 데모 (© 1994 Silicon Graphics, Inc.), 정리본 <http://devernay.free.fr/cours/opengl/materials.html> (2026-11-02 원문과 대조 확인). 표의 shininess(0~1)에 128을 곱해 사용. "기본 (사용자 정의)" 재질과 바닥 재질은 임의로 정한 값입니다.

## 10. 라이선스

- 이 프로젝트의 코드: MIT License (과제 제출 규정에 다른 요구가 있으면 그에 따르세요).
- 개발 의존성: Vite (MIT), TypeScript (Apache-2.0). 실행 파일(`lightlab-standalone.html`)에는 외부 라이브러리 코드가 들어 있지 않습니다.
- 재질 표의 수치는 위 출처의 공개 데모에서 가져왔습니다.
