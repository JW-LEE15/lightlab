// 이 파일이 하는 일: WebGL2 API를 짧게 쓰기 위한 헬퍼 모음.
// 셰이더 컴파일·링크(에러 시 줄 번호 표시), 메시를 VAO로 올리기, 2D 텍스처·큐브맵 만들기를 담당한다.

import type { Mat3, Mat4, Vec3 } from './math';
import type { MeshData } from './geometry';

// ───────────── 셰이더 프로그램 ─────────────
function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    // 에러 위치를 찾기 쉽도록 소스에 줄 번호를 붙여 출력
    const numbered = source.split('\n').map((line, i) => `${String(i + 1).padStart(4)}: ${line}`).join('\n');
    const kind = type === gl.VERTEX_SHADER ? '정점' : '프래그먼트';
    throw new Error(`${kind} 셰이더 컴파일 실패:\n${gl.getShaderInfoLog(shader)}\n${numbered}`);
  }
  return shader;
}

/** 셰이더 프로그램 + uniform 위치 캐시. set* 함수는 셰이더에 없는 이름이면 조용히 무시한다. */
export class ShaderProgram {
  readonly program: WebGLProgram;
  private locations = new Map<string, WebGLUniformLocation | null>();

  constructor(private gl: WebGL2RenderingContext, vsSource: string, fsSource: string) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    this.program = gl.createProgram()!;
    gl.attachShader(this.program, vs);
    gl.attachShader(this.program, fs);
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error('셰이더 링크 실패:\n' + gl.getProgramInfoLog(this.program));
    }
  }

  use(): void {
    this.gl.useProgram(this.program);
  }

  private loc(name: string): WebGLUniformLocation | null {
    let l = this.locations.get(name);
    if (l === undefined) {
      l = this.gl.getUniformLocation(this.program, name);
      this.locations.set(name, l);
    }
    return l;
  }

  setInt(name: string, v: number): void { this.gl.uniform1i(this.loc(name), v); }
  setBool(name: string, v: boolean): void { this.gl.uniform1i(this.loc(name), v ? 1 : 0); }
  setFloat(name: string, v: number): void { this.gl.uniform1f(this.loc(name), v); }
  setVec3(name: string, v: Vec3): void { this.gl.uniform3f(this.loc(name), v[0], v[1], v[2]); }
  setMat3(name: string, m: Mat3): void { this.gl.uniformMatrix3fv(this.loc(name), false, m); }
  setMat4(name: string, m: Mat4): void { this.gl.uniformMatrix4fv(this.loc(name), false, m); }
}

// ───────────── 메시 (VAO) ─────────────
// 정점 속성 위치는 셰이더의 layout(location = N)과 일치해야 한다.
export const ATTR = { position: 0, normal: 1, uv: 2, tangent: 3 } as const;

export interface Mesh {
  vao: WebGLVertexArrayObject;      // 삼각형용 (TRIANGLES)
  lineVao: WebGLVertexArrayObject;  // 와이어프레임용 (LINES) — 같은 정점 버퍼, 다른 인덱스 버퍼
  indexCount: number;
  lineIndexCount: number;
  vertexCount: number;
  triangleCount: number;
}

function makeBuffer(gl: WebGL2RenderingContext, target: number, data: ArrayBufferView): WebGLBuffer {
  const buf = gl.createBuffer()!;
  gl.bindBuffer(target, buf);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buf;
}

export function createMesh(gl: WebGL2RenderingContext, data: MeshData): Mesh {
  const attribs: [number, Float32Array, number][] = [
    [ATTR.position, data.positions, 3],
    [ATTR.normal, data.normals, 3],
    [ATTR.uv, data.uvs, 2],
    [ATTR.tangent, data.tangents, 4],
  ];
  const buffers = attribs.map(([, arr]) => makeBuffer(gl, gl.ARRAY_BUFFER, arr));

  // VAO는 "어떤 버퍼를 어떤 속성으로 읽는지 + 인덱스 버퍼"를 기억하는 상태 묶음
  const makeVao = (indices: Uint32Array): WebGLVertexArrayObject => {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    attribs.forEach(([location, , size], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
    });
    makeBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bindVertexArray(null);
    return vao;
  };

  return {
    vao: makeVao(data.indices),
    lineVao: makeVao(data.lineIndices),
    indexCount: data.indices.length,
    lineIndexCount: data.lineIndices.length,
    vertexCount: data.positions.length / 3,
    triangleCount: data.indices.length / 3,
  };
}

export function drawMesh(gl: WebGL2RenderingContext, mesh: Mesh): void {
  gl.bindVertexArray(mesh.vao);
  gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
}

// ───────────── 텍스처 ─────────────
export type FilterName =
  | 'NEAREST' | 'LINEAR'
  | 'NEAREST_MIPMAP_NEAREST' | 'LINEAR_MIPMAP_NEAREST' | 'NEAREST_MIPMAP_LINEAR' | 'LINEAR_MIPMAP_LINEAR';
export type WrapName = 'REPEAT' | 'CLAMP_TO_EDGE' | 'MIRRORED_REPEAT';

/**
 * 정사각형 RGBA 픽셀 배열로 2D 텍스처를 만들고 밉맵(1/2, 1/4, ... 크기의 축소본)도 생성.
 * srgb = true면 내부 포맷을 SRGB8_ALPHA8로 한다:
 *   저장된 바이트는 sRGB로 인코딩된 색으로 해석되고, 셰이더에서 texture()로 읽을 때
 *   GPU가 자동으로 선형 값으로 바꿔 준다 (필터링도 선형 값으로 이루어짐).
 *   SRGB8_ALPHA8은 WebGL2에서 "색 렌더링 가능 + 필터링 가능" 포맷이라 generateMipmap을 쓸 수 있다.
 */
export function createTexture2D(gl: WebGL2RenderingContext, size: number, data: Uint8Array, srgb = false): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D);
  setSampling(gl, tex, 'LINEAR_MIPMAP_LINEAR', 'REPEAT');
  return tex;
}

/**
 * 샘플링 방식 설정.
 *  - 축소(MIN) 필터: 텍스처가 화면에서 작게 보일 때. *_MIPMAP_* 는 밉맵 단계를 고르는 방법까지 지정
 *      앞 단어 = 한 밉맵 안에서 (NEAREST: 가장 가까운 텍셀 / LINEAR: 주변 4텍셀 보간)
 *      뒤 단어 = 밉맵 단계 사이에서 (NEAREST: 가까운 한 단계 / LINEAR: 두 단계를 섞음 = 삼선형 필터링)
 *  - 확대(MAG) 필터: 밉맵이 없으므로 NEAREST 또는 LINEAR만 가능 → 이름 앞 단어를 따른다
 *  - 랩(WRAP): UV가 [0,1] 밖일 때 반복 / 가장자리 늘이기 / 거울 반복
 */
export function setSampling(gl: WebGL2RenderingContext, tex: WebGLTexture, filter: FilterName, wrap: WrapName): void {
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl[filter]);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter.startsWith('LINEAR') ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[wrap]);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[wrap]);
}

/** 큐브맵: 6장의 정사각형 이미지를 정육면체 면으로. 3D 방향 벡터로 샘플링한다 (srgb는 createTexture2D와 같은 의미) */
export function createCubemap(gl: WebGL2RenderingContext, size: number, faces: Uint8Array[], srgb = false): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
  const format = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
  faces.forEach((data, i) => {
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, format, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  });
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

/** 매 프레임 바뀌는 선분 하나를 그리는 도구 (스포트 방향선, 방향광 방향선). 정점 2개짜리 버퍼를 덮어쓴다 */
export class LineDrawer {
  private vao: WebGLVertexArrayObject;
  private buffer: WebGLBuffer;

  constructor(private gl: WebGL2RenderingContext) {
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    this.buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, 6 * 4, gl.DYNAMIC_DRAW); // 자주 바뀌는 데이터라는 힌트
    gl.enableVertexAttribArray(ATTR.position);
    gl.vertexAttribPointer(ATTR.position, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  draw(a: Vec3, b: Vec3): void {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array([...a, ...b]));
    gl.drawArrays(gl.LINES, 0, 2);
  }
}

export function drawMeshLines(gl: WebGL2RenderingContext, mesh: Mesh): void {
  gl.bindVertexArray(mesh.lineVao);
  gl.drawElements(gl.LINES, mesh.lineIndexCount, gl.UNSIGNED_INT, 0);
}
