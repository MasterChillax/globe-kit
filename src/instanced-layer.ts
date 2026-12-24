/** The part of a MapLibre map these layers need. The kit has no renderer of its own and imports none. */
export interface GlMap { triggerRepaint(): void; getPixelRatio(): number }
/** What MapLibre 5 hands to a custom layer's render(). */
export interface GlRenderInput {
  shaderData: { variantName: string; vertexShaderPrelude: string; define: string };
  defaultProjectionData: { mainMatrix: Iterable<number>; fallbackMatrix: Iterable<number>; tileMercatorCoords: ArrayLike<number>; clippingPlane: ArrayLike<number>; projectionTransition: number };
}

/**
 * A map layer that draws one small quad for each of many things, with a shader that knows the time. The things are handed to
 * the graphics card once, so that thousands of moving marks cost no more than one.
 *
 * In the vertex shader `projectTile(vec2)` takes a place in Web Mercator, 0..1, on the globe and on the flat map alike, and
 * `a_corner` runs from (0, -1) to (1, 1). `u_screen` is the size in device pixels and `u_scale` device pixels per pixel.
 */
export interface InstancedLayer {
  id: string;
  type: 'custom';
  renderingMode: '2d';
  onAdd(map: GlMap, gl: WebGLRenderingContext | WebGL2RenderingContext): void;
  onRemove(): void;
  render(gl: WebGLRenderingContext | WebGL2RenderingContext, input: GlRenderInput): void;
  /** Numbers of all things one after another, in the order of `attributes`. */
  load: (values: Float32Array<ArrayBuffer>) => void;
}

export interface InstancedSpec {
  id: string;
  /** Name and size, at most 4, of what each thing brings. */
  attributes: readonly (readonly [name: string, size: number])[];
  vertex: string;
  fragment: string;
  uniforms: (set: (name: string, value: number) => void, map: GlMap) => void;
  /** After each picture with something in it. */
  drawn?: (map: GlMap) => void;
  removed?: () => void;
}

const four = (v: ArrayLike<number>): [number, number, number, number] => [v[0]!, v[1]!, v[2]!, v[3]!];
const HEADER = 'in vec2 a_corner;\nuniform vec2 u_screen;\nuniform float u_scale;\n';

export function instancedLayer({ id, attributes, vertex, fragment, uniforms, drawn, removed }: InstancedSpec): InstancedLayer {
  const floats = attributes.reduce((sum, [, size]) => sum + size, 0);
  let map: GlMap | null = null;
  let values = new Float32Array(0);
  let hasNew = false;
  let gpu: { gl: WebGL2RenderingContext; vao: WebGLVertexArrayObject; buffers: WebGLBuffer[] } | null = null;
  /** MapLibre's projection differs between the globe and the flat map, and is compiled into the shader. */
  const programs = new Map<string, WebGLProgram>();

  function programFor(gl: WebGL2RenderingContext, { shaderData }: GlRenderInput): WebGLProgram {
    const known = programs.get(shaderData.variantName);
    if (known) return known;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `#version 300 es\n${shaderData.vertexShaderPrelude}\n${shaderData.define}\n${HEADER}${vertex}`],
      [gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;\n${fragment}`],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('그래픽 장치를 쓸 수 없다');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    ['a_corner', ...attributes.map(([name]) => name)].forEach((name, i) => gl.bindAttribLocation(program, i, name));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`${id}: ${gl.getProgramInfoLog(program) ?? ''}`);
    programs.set(shaderData.variantName, program);
    return program;
  }

  return {
    id,
    type: 'custom',
    renderingMode: '2d',
    load(next) {
      values = next;
      hasNew = true;
      map?.triggerRepaint();
    },
    onAdd(m, context) {
      map = m;
      const gl = context as WebGL2RenderingContext;
      const [vao, corners, things] = [gl.createVertexArray(), gl.createBuffer(), gl.createBuffer()];
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, things);
      attributes.reduce((offset, [, size], i) => {
        gl.enableVertexAttribArray(i + 1);
        gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, floats * 4, offset * 4);
        gl.vertexAttribDivisor(i + 1, 1);
        return offset + size;
      }, 0);
      gl.bindVertexArray(null);
      gpu = { gl, vao, buffers: [corners, things] };
      hasNew = values.length > 0;
    },
    onRemove() {
      removed?.();
      if (gpu) {
        gpu.gl.deleteVertexArray(gpu.vao);
        for (const buffer of gpu.buffers) gpu.gl.deleteBuffer(buffer);
        for (const program of programs.values()) gpu.gl.deleteProgram(program);
      }
      programs.clear();
      gpu = null;
      map = null;
    },
    render(_, args) {
      if (!gpu || !map || values.length === 0) return;
      const { gl, vao, buffers } = gpu;
      const program = programFor(gl, args);
      const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
      const { mainMatrix, fallbackMatrix, tileMercatorCoords, clippingPlane, projectionTransition } = args.defaultProjectionData;
      gl.useProgram(program);
      gl.uniformMatrix4fv(at('u_projection_matrix'), false, [...mainMatrix]);
      gl.uniformMatrix4fv(at('u_projection_fallback_matrix'), false, [...fallbackMatrix]);
      gl.uniform4f(at('u_projection_tile_mercator_coords'), ...four(tileMercatorCoords));
      gl.uniform4f(at('u_projection_clipping_plane'), ...four(clippingPlane));
      gl.uniform1f(at('u_projection_transition'), projectionTransition);
      gl.uniform2f(at('u_screen'), gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniform1f(at('u_scale'), map.getPixelRatio());
      uniforms((name, value) => gl.uniform1f(at(name), value), map);
      gl.bindVertexArray(vao);
      if (hasNew) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]!);
        gl.bufferData(gl.ARRAY_BUFFER, values, gl.DYNAMIC_DRAW);
        hasNew = false;
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, values.length / floats);
      gl.bindVertexArray(null);
      drawn?.(map);
    },
  };
}

export const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
