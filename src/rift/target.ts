// Une texture où une passe dessine. Elle ne change de taille que si on lui en demande une autre.
export class Target {
  height = 0;
  readonly texture: WebGLTexture;
  width = 0;
  readonly #frame: WebGLFramebuffer;
  readonly #gl: WebGL2RenderingContext;

  constructor(gl: WebGL2RenderingContext, texture: WebGLTexture) {
    this.#gl = gl;
    this.#frame = gl.createFramebuffer();
    this.texture = texture;
  }

  aim(width: number, height: number): void {
    const gl = this.#gl;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#frame);
    gl.viewport(0, 0, width, height);

    if (this.width === width && this.height === height) {
      return;
    }

    this.width = width;
    this.height = height;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
  }
}
