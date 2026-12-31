// Les gestes WebGL 2 dont la faille a besoin : un programme et une texture.

const HEAD = "#version 300 es\nprecision highp float;precision highp int;\n",
  // Un seul triangle couvre l'écran.
  TRIANGLE =
    "void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }";

export class Pass {
  readonly #gl: WebGL2RenderingContext;
  readonly #places = new Map<string, WebGLUniformLocation | null>();
  readonly #program: WebGLProgram;

  constructor(gl: WebGL2RenderingContext, body: string) {
    this.#gl = gl;
    this.#program = gl.createProgram();
    this.#add(gl.VERTEX_SHADER, TRIANGLE);
    this.#add(gl.FRAGMENT_SHADER, body);
    gl.linkProgram(this.#program);

    if (gl.getProgramParameter(this.#program, gl.LINK_STATUS) !== true) {
      throw new Error(gl.getProgramInfoLog(this.#program) ?? "La faille ne se compile pas.");
    }
  }

  use(): void {
    this.#gl.useProgram(this.#program);
  }

  place(name: string): WebGLUniformLocation | null {
    const known = this.#places.get(name),
      place = known === undefined ? this.#gl.getUniformLocation(this.#program, name) : known;

    this.#places.set(name, place);

    return place;
  }

  set(values: Readonly<Record<string, number | ReadonlyArray<number>>>): void {
    for (const [name, value] of Object.entries(values)) {
      const [x = 0, y, z] = typeof value === "number" ? [value] : value;

      if (y === undefined) {
        this.#gl.uniform1f(this.place(name), x);
      } else if (z === undefined) {
        this.#gl.uniform2f(this.place(name), x, y);
      } else {
        this.#gl.uniform3f(this.place(name), x, y, z);
      }
    }
  }

  read(textures: Readonly<Record<string, WebGLTexture>>): void {
    const gl = this.#gl;

    for (const [slot, [name, texture]] of Object.entries(textures).entries()) {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(this.place(name), slot);
    }
  }

  #add(type: GLenum, text: string): void {
    const gl = this.#gl,
      shader = gl.createShader(type);

    if (shader) {
      gl.shaderSource(shader, `${HEAD}${text}`);
      gl.compileShader(shader);
      gl.attachShader(this.#program, shader);
    }
  }
}

export const makeTexture = (
    gl: WebGL2RenderingContext,
    filter: { near: GLenum; far: GLenum },
  ): WebGLTexture => {
    const texture = gl.createTexture();

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter.far);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter.near);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    return texture;
  },
  fillTexture = (
    gl: WebGL2RenderingContext,
    texture: WebGLTexture,
    source: TexImageSource,
  ): void => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  };
