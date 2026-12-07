// 이 파일이 하는 일: 구·정육면체·토러스·원기둥·평면 메시를 코드로 생성한다.
// 모든 곡면을 "(u, v) ∈ [0,1]² → 위치, 법선" 함수로 정의하고 격자(grid)로 샘플링한다.
// 탄젠트는 UV로부터 일반적인 방법으로 계산하고, 와이어프레임용 선 인덱스도 만든다.

import { cross, normalize, type Vec3 } from './math';

export interface MeshData {
  positions: Float32Array; // xyz
  normals: Float32Array;   // xyz
  uvs: Float32Array;       // uv
  tangents: Float32Array;  // xyz + w(손잡이 부호 ±1)
  indices: Uint32Array;    // 삼각형 인덱스
  lineIndices: Uint32Array; // 와이어프레임용 선 인덱스 (중복 없는 모서리)
}

interface Builder { positions: number[]; normals: number[]; uvs: number[]; indices: number[] }
type Surface = (u: number, v: number) => { p: Vec3; n: Vec3; uv?: [number, number] };

/**
 * 매개변수 곡면을 cols × rows 격자로 쪼갠다.
 * 삼각형 (a, b, c)는 ∂P/∂u × ∂P/∂v 방향이 앞면(반시계 방향)이 되도록 감는다.
 * flip = true면 감는 방향을 뒤집는다.
 */
function grid(cols: number, rows: number, surface: Surface, flip = false): Builder {
  const b: Builder = { positions: [], normals: [], uvs: [], indices: [] };
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const v = j / rows;
      const s = surface(u, v);
      b.positions.push(...s.p);
      b.normals.push(...s.n);
      b.uvs.push(...(s.uv ?? [u, v]));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const right = a + 1;
      const up = a + cols + 1;
      const upRight = up + 1;
      if (flip) b.indices.push(a, up, right, right, up, upRight);
      else b.indices.push(a, right, up, right, upRight, up);
    }
  }
  return b;
}

/** 여러 조각을 하나의 메시로 합친다 (인덱스는 앞 조각의 정점 수만큼 밀어 줌) */
function merge(parts: Builder[]): Builder {
  const out: Builder = { positions: [], normals: [], uvs: [], indices: [] };
  for (const p of parts) {
    const offset = out.positions.length / 3;
    out.positions.push(...p.positions);
    out.normals.push(...p.normals);
    out.uvs.push(...p.uvs);
    out.indices.push(...p.indices.map((i) => i + offset));
  }
  return out;
}

/**
 * 정점별 탄젠트 계산 (노멀 매핑용).
 * 삼각형의 두 변 e1, e2와 UV 차이 (du, dv)는 다음 관계를 만족한다:
 *   e1 = du1·T + dv1·B
 *   e2 = du2·T + dv2·B
 * 이 2x2 연립방정식을 풀면 T(u가 증가하는 방향), B(v가 증가하는 방향)가 나온다.
 * 정점마다 주변 삼각형의 T를 더한 뒤 법선과 직교화(그람-슈미트)하고,
 * w = sign((N × T) · B) 로 좌우 손잡이를 저장한다 (셰이더에서 B = (N × T)·w).
 */
function computeTangents(pos: number[], nor: number[], uv: number[], idx: number[]): Float32Array {
  const count = pos.length / 3;
  const tan = new Float32Array(count * 3);
  const bit = new Float32Array(count * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [i0, i1, i2] = [idx[t], idx[t + 1], idx[t + 2]];
    const e1 = [0, 1, 2].map((k) => pos[i1 * 3 + k] - pos[i0 * 3 + k]);
    const e2 = [0, 1, 2].map((k) => pos[i2 * 3 + k] - pos[i0 * 3 + k]);
    const du1 = uv[i1 * 2] - uv[i0 * 2], dv1 = uv[i1 * 2 + 1] - uv[i0 * 2 + 1];
    const du2 = uv[i2 * 2] - uv[i0 * 2], dv2 = uv[i2 * 2 + 1] - uv[i0 * 2 + 1];
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-12) continue; // UV가 퇴화된 삼각형은 건너뜀
    const r = 1 / det;
    for (const i of [i0, i1, i2]) {
      for (let k = 0; k < 3; k++) {
        tan[i * 3 + k] += (e1[k] * dv2 - e2[k] * dv1) * r;
        bit[i * 3 + k] += (e2[k] * du1 - e1[k] * du2) * r;
      }
    }
  }
  const out = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const n: Vec3 = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
    const t0: Vec3 = [tan[i * 3], tan[i * 3 + 1], tan[i * 3 + 2]];
    const d = n[0] * t0[0] + n[1] * t0[1] + n[2] * t0[2];
    let t = normalize([t0[0] - n[0] * d, t0[1] - n[1] * d, t0[2] - n[2] * d]);
    if (t[0] === 0 && t[1] === 0 && t[2] === 0) {
      // 극점처럼 탄젠트를 정할 수 없는 곳: 법선에 수직인 아무 벡터
      t = normalize(cross(Math.abs(n[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0], n));
    }
    const nb = cross(n, t);
    const w = nb[0] * bit[i * 3] + nb[1] * bit[i * 3 + 1] + nb[2] * bit[i * 3 + 2] < 0 ? -1 : 1;
    out.set([t[0], t[1], t[2], w], i * 4);
  }
  return out;
}

/** 삼각형 인덱스 → 중복 없는 모서리 목록 (gl.LINES용) */
function buildLineIndices(indices: number[], vertexCount: number): Uint32Array {
  const seen = new Set<number>();
  const lines: number[] = [];
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t + e];
      const b = indices[t + ((e + 1) % 3)];
      const key = Math.min(a, b) * vertexCount + Math.max(a, b);
      if (!seen.has(key)) {
        seen.add(key);
        lines.push(a, b);
      }
    }
  }
  return new Uint32Array(lines);
}

function finalize(b: Builder): MeshData {
  return {
    positions: new Float32Array(b.positions),
    normals: new Float32Array(b.normals),
    uvs: new Float32Array(b.uvs),
    tangents: computeTangents(b.positions, b.normals, b.uvs, b.indices),
    indices: new Uint32Array(b.indices),
    lineIndices: buildLineIndices(b.indices, b.positions.length / 3),
  };
}

// ───────────── 도형들 ─────────────
const TAU = Math.PI * 2;

/** 구: θ = 2πu (경도), φ = πv (위도, 아래→위). 법선 = 위치 / 반지름 */
export function makeSphere(radius = 1, segments = 64, rings = 32): MeshData {
  return finalize(
    grid(segments, rings, (u, v) => {
      const theta = u * TAU;
      const phi = v * Math.PI;
      const n: Vec3 = [Math.sin(phi) * Math.sin(theta), -Math.cos(phi), Math.sin(phi) * Math.cos(theta)];
      return { p: [n[0] * radius, n[1] * radius, n[2] * radius], n };
    }),
  );
}

/** 평면 한 장: center에서 axisU, axisV 방향으로 ±half. 법선 = axisU × axisV */
function face(center: Vec3, axisU: Vec3, axisV: Vec3, half: number, div: number): Builder {
  const n = cross(axisU, axisV);
  return grid(div, div, (u, v) => {
    const a = (u * 2 - 1) * half;
    const b = (v * 2 - 1) * half;
    return {
      p: [center[0] + axisU[0] * a + axisV[0] * b, center[1] + axisU[1] * a + axisV[1] * b, center[2] + axisU[2] * a + axisV[2] * b],
      n,
    };
  });
}

/** 정육면체: 면마다 정점을 따로 둬야 모서리에서 법선이 꺾인다 (6면 × 격자) */
export function makeCube(half = 0.8, div = 8): MeshData {
  const s = half;
  return finalize(
    merge([
      face([0, 0, s], [1, 0, 0], [0, 1, 0], s, div),   // +Z
      face([0, 0, -s], [-1, 0, 0], [0, 1, 0], s, div), // -Z
      face([s, 0, 0], [0, 0, -1], [0, 1, 0], s, div),  // +X
      face([-s, 0, 0], [0, 0, 1], [0, 1, 0], s, div),  // -X
      face([0, s, 0], [1, 0, 0], [0, 0, -1], s, div),  // +Y
      face([0, -s, 0], [1, 0, 0], [0, 0, 1], s, div),  // -Y
    ]),
  );
}

/** 토러스: 큰 원(반지름 R) 위의 점을 중심으로 작은 원(반지름 r)을 돌린다. 법선 = 작은 원의 바깥 방향 */
export function makeTorus(R = 0.8, r = 0.35, segments = 96, sides = 48): MeshData {
  return finalize(
    grid(segments, sides, (u, v) => {
      const theta = u * TAU;
      const phi = v * TAU;
      const n: Vec3 = [Math.cos(phi) * Math.sin(theta), Math.sin(phi), Math.cos(phi) * Math.cos(theta)];
      const c: Vec3 = [R * Math.sin(theta), 0, R * Math.cos(theta)];
      return { p: [c[0] + r * n[0], c[1] + r * n[1], c[2] + r * n[2]], n };
    }),
  );
}

/** 원기둥: 옆면(법선 = 수평 바깥 방향) + 위·아래 뚜껑(법선 = ±Y, 평면 UV) */
export function makeCylinder(radius = 0.7, height = 1.6, segments = 64, rows = 16): MeshData {
  const h = height / 2;
  const side = grid(segments, rows, (u, v) => {
    const theta = u * TAU;
    const n: Vec3 = [Math.sin(theta), 0, Math.cos(theta)];
    return { p: [radius * n[0], v * height - h, radius * n[2]], n };
  });
  const cap = (y: number, up: boolean): Builder =>
    grid(
      segments,
      8,
      (u, v) => {
        const theta = u * TAU;
        const x = v * radius * Math.sin(theta);
        const z = v * radius * Math.cos(theta);
        return { p: [x, y, z], n: [0, up ? 1 : -1, 0], uv: [0.5 + x / (2 * radius), 0.5 + (up ? -z : z) / (2 * radius)] };
      },
      up, // 위 뚜껑은 ∂P/∂u × ∂P/∂v 가 아래를 향하므로 감는 방향을 뒤집는다
    );
  return finalize(merge([side, cap(h, true), cap(-h, false)]));
}

/** 바닥 평면 (+Y를 향함) */
export function makePlane(half = 10, div = 32): MeshData {
  return finalize(face([0, 0, 0], [1, 0, 0], [0, 0, -1], half, div));
}
