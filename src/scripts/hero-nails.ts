import type { NearestSlot, SlotBoard } from './slot-board';

/**
 * 首頁主視覺的甲片，用原生 WebGL2 即時渲染。
 * 相機、位置與配色和 src/assets/renders/hero*.jpg 是同一個場景，所以能直接疊在靜態圖上；
 * 不支援 WebGL、省流量或使用者偏好減少動態時，畫面就停在靜態圖。
 */
type Vec3 = [number, number, number];
type Shade = keyof typeof SHADES;

interface Nail {
  x: number;
  y: number;
  rot: Vec3;
  shade: Shade;
  /** 重新上色時，被蓋掉的前一個顏色 */
  from: Shade | null;
  paint: number;
  target: number;
  delay: number;
  tilt: [number, number];
  lift: number;
  /** 投影到畫布後的位置（CSS px） */
  sx: number;
  sy: number;
}

const SHADES = {
  cherry: '#8f0a22',
  oxblood: '#33060d',
  rouge: '#c4132c',
  rose: '#c9828a',
  nude: '#d9b3a6',
  mauve: '#8b5f6d',
  pearl: '#efe3e2',
} as const;
const CYCLE: Shade[] = ['rouge', 'nude', 'cherry', 'rose', 'oxblood', 'pearl', 'mauve'];
const MIXED: Shade[] = ['cherry', 'rose', 'oxblood', 'pearl', 'rouge', 'nude', 'mauve', 'cherry', 'pearl', 'rouge', 'oxblood'];
const DARK: Shade[] = ['oxblood', 'cherry', 'oxblood', 'rouge', 'cherry'];

/** 甲片半寬、半長 */
const W = 0.92;
const L = 1.75;
const PAINT_MS = 950;
const STAGGER_MS = 60;
/** 外框畫完要多久 */
const OUTLINE_MS = 800;
/** 進場後多久寫上空時段：外框畫完再過 1 秒，不等其他甲片上完色 */
const LABEL_MS = OUTLINE_MS + 1000;

const SCENES = {
  landscape: { width: 2560, height: 1440, fov: 26, eye: [-3.4, -7, 23], at: [1.6, 0.1, 0], up: [0.32, 1, 0], slot: [0, 3] },
  portrait: { width: 1000, height: 1700, fov: 38, eye: [-2.4, -5.9, 19], at: [0.3, -2, 0], up: [0.22, 1, 0], slot: [0, 1] },
} as const;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const linear = (hex: string): Vec3 => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((c) => (c / 255 <= 0.04045 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4)) as Vec3;
};

// ---------------------------------------------------------------- 幾何

/** 杏仁形甲片在高度 y 的半寬 */
function halfWidth(y: number): number {
  const bh = 0.6 * W;
  const y0 = L - 0.62 * W;
  const base = y < -L + bh ? Math.sqrt(Math.max(0, 1 - ((-L + bh - y) / bh) ** 2.4)) : 1;
  const tip = y > y0 ? Math.sqrt(Math.max(0, 1 - ((y - y0) / (L - y0)) ** 2.2)) : 1;
  const t = (y + L) / (2 * L);
  const k = Math.max(0, (t - 0.36) / 0.64);
  return W * (0.93 + 0.07 * Math.sin(Math.min(1, t / 0.72) * Math.PI)) * (1 - 0.5 * k ** 1.7) * base * tip;
}

/** 外框上等距的 n 個點 */
function outline(n: number): [number, number][] {
  const right: [number, number][] = [];
  for (let i = 0; i <= 600; i++) {
    const y = -L * Math.cos((i / 600) * Math.PI);
    right.push([halfWidth(y), y]);
  }
  const raw = [...right, ...right.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  const length = [0];
  raw.forEach((p, i) => {
    const q = raw[(i + 1) % raw.length];
    length.push(length[i] + Math.hypot(p[0] - q[0], p[1] - q[1]));
  });
  const total = length.at(-1)!;
  let k = 0;
  return Array.from({ length: n }, (_, j) => {
    const d = (j / n) * total;
    while (length[k + 1] < d) k++;
    const f = (d - length[k]) / (length[k + 1] - length[k] || 1);
    const p = raw[k];
    const q = raw[(k + 1) % raw.length];
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  });
}

function nailMesh() {
  const rings = 30;
  const around = 128;
  const edge = outline(around);
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const r = Math.sin(((i / rings) * Math.PI) / 2);
    for (const [ex, ey] of edge) {
      const x = ex * r;
      const y = ey * r;
      pos.push(x, y, -0.56 * (x / W) ** 2 - 0.24 * (y / L) ** 2 + 0.09 * Math.sqrt(Math.max(0, 1 - r ** 8)));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * around + j;
      const b = i * around + ((j + 1) % around);
      index.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const normal = new Float32Array(pos.length);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]);
    const v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const o of [a, b, c]) n.forEach((value, k) => (normal[o + k] += value));
  }
  for (let i = 0; i < normal.length; i += 3) {
    // 中心點的三角形是退化的，法線直接朝前；其他正規化，內插才會平滑
    const length = i < around * 3 ? 0 : Math.hypot(normal[i], normal[i + 1], normal[i + 2]);
    normal.set(length ? [normal[i] / length, normal[i + 1] / length, normal[i + 2] / length] : [0, 0, 1], i);
  }
  return { pos: new Float32Array(pos), normal, index: new Uint16Array(index) };
}

/** 外框線：沿著輪廓的細帶。z 存沿線的進度，用來做「畫出來」的效果 */
function lineMesh() {
  const n = 220;
  const points = outline(n);
  const out: number[] = [];
  for (let j = 0; j <= n; j++) {
    const [x, y] = points[j % n];
    const [ax, ay] = points[(j - 1 + n) % n];
    const [bx, by] = points[(j + 1) % n];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (by - ay) / len;
    const ny = (ax - bx) / len;
    out.push(x, y, j / n, nx, ny, 1, x, y, j / n, nx, ny, -1);
  }
  return { data: new Float32Array(out), count: (n + 1) * 2 };
}

// ---------------------------------------------------------------- 著色器

const HALF_GLSL = `
const float W=.92; const float L=1.75;
float halfW(float y){
  float bh=.6*W,y0=L-.62*W;
  float b=y<-L+bh?sqrt(max(0.,1.-pow(max(0.,(-L+bh-y)/bh),2.4))):1.;
  float e=y>y0?sqrt(max(0.,1.-pow(max(0.,(y-y0)/(L-y0)),2.2))):1.;
  float t=(y+L)/(2.*L),k=max(0.,(t-.36)/.64);
  return W*(.93+.07*sin(min(1.,t/.72)*3.14159))*(1.-.5*pow(k,1.7))*b*e;
}`;

const CAMERA_GLSL = `
uniform mat4 uView; uniform vec4 uCrop;
vec4 project(vec3 p){vec4 c=uView*vec4(p,1.);c.xy=c.xy*uCrop.xy+uCrop.zw*c.w;return c;}`;

const WALL = [
  `#version 300 es
  out vec2 vUv; void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,0.,1.);}`,
  `#version 300 es
  precision highp float; in vec2 vUv; uniform vec3 uGlow; uniform float uAspect; out vec4 o;
  float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){
    vec3 c=mix(vec3(80.,18.,26.),vec3(82.,21.,29.),vUv.y)/255.;
    vec2 d=(vUv-uGlow.xy)*vec2(uAspect,1.);
    c+=vec3(.05,.012,.017)*exp(-dot(d,d)*1.9)*uGlow.z;
    c+=(hash(gl_FragCoord.xy)-.5)/170.;
    o=vec4(c,1.);
  }`,
] as const;

const SHADOW = [
  `#version 300 es
  precision highp float; in vec2 aQuad; uniform vec4 uNail; uniform float uRoll; ${CAMERA_GLSL} out vec2 vP;
  void main(){vP=aQuad*vec2(W2,L2);float c=cos(uRoll),s=sin(uRoll);project(vec3(0));
    gl_Position=project(vec3(uNail.xy+mat2(c,s,-s,c)*vP,-.74));}`.replace('W2', '2.4').replace('L2', '3.3'),
  `#version 300 es
  precision highp float; in vec2 vP; uniform vec4 uNail; uniform vec2 uLight; out vec4 o; ${HALF_GLSL}
  float cover(vec2 p,float soft){float y=clamp(p.y,-L,L);return smoothstep(soft,-soft*.45,max(abs(p.x)-halfW(clamp(y,-L*.93,L*.93)),abs(p.y)-L));}
  void main(){
    vec2 far=vec2(-.34,-.42)*(1.+uNail.w*1.6)-uLight*vec2(2.2,2.);
    float a=cover(vP-far,1.15+uNail.w)*.42+cover(vP-far*.22,.3+uNail.w*.4)*.5;
    a*=uNail.z; o=vec4(vec3(.055,.004,.012)*a,a*.94);
  }`,
] as const;

const LINE = [
  `#version 300 es
  precision highp float; layout(location=0) in vec3 aPos; layout(location=1) in vec3 aSide;
  uniform vec4 uNail; uniform float uRoll; ${CAMERA_GLSL} out float vAlong; out float vSide;
  void main(){vAlong=aPos.z;vSide=aSide.z;float c=cos(uRoll),s=sin(uRoll);
    vec2 p=aPos.xy+aSide.xy*aSide.z*.028;gl_Position=project(vec3(uNail.xy+mat2(c,s,-s,c)*p,-.62));}`,
  `#version 300 es
  precision highp float; in float vAlong; in float vSide; uniform vec4 uNail; out vec4 o;
  void main(){float a=smoothstep(1.,.35,abs(vSide))*uNail.z*step(vAlong,uNail.w+.001);o=vec4(vec3(.96,.86,.84)*a,a);}`,
] as const;

const NAIL = [
  `#version 300 es
  precision highp float; layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
  uniform mat3 uRot; uniform vec3 uPos; ${CAMERA_GLSL} out vec3 vN; out vec3 vP; out vec2 vXY;
  void main(){vXY=aPos.xy;vN=uRot*aNormal;vP=uRot*aPos+uPos;gl_Position=project(vP);}`,
  `#version 300 es
  precision highp float; in vec3 vN; in vec3 vP; in vec2 vXY; out vec4 o;
  uniform vec3 uEye,uColor,uFrom; uniform vec2 uLight,uPearl; uniform float uPaint,uHasFrom;
  const float PI=3.14159265; const float W=.92; const float L=1.75;
  float box(vec2 uv,vec4 b,float f){
    float du=abs(fract(uv.x-uLight.x-b.x+.5)-.5),dv=abs(uv.y-uLight.y-b.y);
    return (1.-smoothstep(b.z*.5-f,b.z*.5+f,du))*(1.-smoothstep(b.w*.5-f,b.w*.5+f,dv));}
  /* 攝影棚環境：上亮下暗，加三片柔光箱 */
  float studio(vec3 d,float f){
    vec2 uv=vec2(atan(d.z,d.x)/(2.*PI)+.5,asin(clamp(d.y,-1.,1.))/PI+.5);
    return mix(.22,.6,smoothstep(.3,1.,uv.y))+box(uv,vec4(.62,.66,.05,.42),f)*8.+box(uv,vec4(.7,.62,.012,.4),f*.7)*4.+box(uv,vec4(.92,.62,.08,.4),f)*1.6;}
  vec3 dir(vec2 uv){float a=(uv.x+uLight.x-.5)*2.*PI,b=(uv.y+uLight.y-.5)*PI;return vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));}
  float irradiance(vec3 n){return mix(.27,.5,n.y*.5+.5)+.98*max(dot(n,dir(vec2(.62,.66))),0.)+.11*max(dot(n,dir(vec2(.7,.62))),0.)+.3*max(dot(n,dir(vec2(.92,.62))),0.);}
  vec3 aces(vec3 c){
    c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*(c/.6);
    c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);
    return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
  void main(){
    float t=(vXY.y+L)/(2.*L),x=vXY.x/W;
    /* 刷子由甲根往甲尖走，中間走在前面，邊緣帶一點筆觸 */
    float e=uPaint*1.3-.1-.07*x*x+.012*sin(vXY.x*6.+1.3)+.005*sin(vXY.x*17.);
    float aa=fwidth(t-e)*.75+.0015,on=smoothstep(aa,-aa,t-e);
    if(on<.004&&uHasFrom<.5)discard;
    vec3 n=normalize(vN),v=normalize(uEye-vP);
    float wet=exp(-pow((e-t)/.035,2.))*step(t,e)*(1.-smoothstep(.93,1.,uPaint));
    n=normalize(n+vec3(0.,wet*.55,0.));
    vec3 albedo=mix(uFrom,uColor,on); float pearl=mix(uPearl.y,uPearl.x,on);
    float nv=clamp(dot(n,v),0.,1.),f0=.0465;
    float fresnel=f0+(1.-f0)*pow(1.-nv,5.);
    float gloss=studio(reflect(-v,n),mix(.012,.05,pearl));
    vec3 film=.5+.5*cos(2.*PI*(vec3(.46,.16,.3)+nv*1.7+t*.3));
    vec3 spec=mix(vec3(fresnel*1.35),mix(vec3(.3),film*vec3(.34,.46,.42),.62),pearl);
    vec3 c=albedo*irradiance(n)*(1.-.35*pearl)*(1.-fresnel)+spec*gloss;
    c*=mix(.55,1.,smoothstep(0.,.42,nv));
    c=aces(c);
    c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
    float a=mix(on,1.,uHasFrom);
    o=vec4(c*a,a);
  }`,
] as const;

// ---------------------------------------------------------------- 矩陣

const sub = (a: readonly number[], b: readonly number[]): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: readonly number[], b: readonly number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: readonly number[]): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** 透視投影 × 視角（欄優先） */
function viewProjection(scene: (typeof SCENES)[keyof typeof SCENES]): Float32Array {
  const z = unit(sub(scene.eye, scene.at));
  const x = unit(cross(scene.up, z));
  const y = cross(z, x);
  const f = 1 / Math.tan((scene.fov * Math.PI) / 360);
  const [near, far] = [1, 100];
  const row = (axis: Vec3, scale: number) => [axis[0] * scale, axis[1] * scale, axis[2] * scale, -dot(axis, scene.eye) * scale];
  const r0 = row(x, f / (scene.width / scene.height));
  const r1 = row(y, f);
  const depth = row(z, (far + near) / (near - far));
  depth[3] += (2 * far * near) / (near - far);
  const w = row(z, -1);
  return new Float32Array([0, 1, 2, 3].flatMap((i) => [r0[i], r1[i], depth[i], w[i]]));
}

function rotation(rx: number, ry: number, rz: number): Float32Array {
  const [a, b] = [Math.cos(rx), Math.sin(rx)];
  const [c, d] = [Math.cos(ry), Math.sin(ry)];
  const [e, f] = [Math.cos(rz), Math.sin(rz)];
  return new Float32Array([c * e, a * f + b * e * d, b * f - a * e * d, -c * f, a * e - b * f * d, b * e + a * f * d, d, -b * c, a * c]);
}

// ---------------------------------------------------------------- 元件

class HeroNails extends HTMLElement {
  #gl!: WebGL2RenderingContext;
  #canvas!: HTMLCanvasElement;
  #slotLink!: HTMLAnchorElement;
  #programs: Record<string, { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }> = {};
  #vao: Record<string, WebGLVertexArrayObject> = {};
  #count = { nail: 0, line: 0 };
  #nails: Nail[] = [];
  #slot!: Nail;
  #scene: (typeof SCENES)[keyof typeof SCENES] = SCENES.landscape;
  #view: Float32Array = new Float32Array(16);
  #crop: [number, number, number, number] = [1, 1, 0, 0];
  #size = [1, 1];
  #pointer = { x: 0, y: 0, px: -1e4, py: -1e4, active: false };
  #light = [0, 0];
  #glow = [0.7, 0.5, 0];
  #clock = 0;
  #last = 0;
  #frame = 0;
  #visible = true;
  #intro = false;

  connectedCallback() {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    this.#canvas = this.querySelector('canvas')!;
    this.#slotLink = this.querySelector('[data-slot]')!;
    const gl = this.#canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
    if (!gl || connection?.saveData || matchMedia('(prefers-reduced-motion: reduce)').matches) return this.#giveUp();
    this.#gl = gl;
    try {
      this.#setup();
    } catch {
      return this.#giveUp();
    }

    this.#intro = 'intro' in this.dataset;
    new ResizeObserver(() => this.#layout()).observe(this);
    new IntersectionObserver(([entry]) => {
      this.#visible = entry.isIntersecting;
      this.#play();
    }).observe(this);
    document.addEventListener('visibilitychange', () => this.#play());
    this.#canvas.addEventListener('webglcontextlost', () => {
      cancelAnimationFrame(this.#frame);
      this.#giveUp();
    });
    this.#listen();
    this.#offerSlot().catch(() => {}); // 查不到空檔時就只留輪廓
  }

  /** 空的那一片寫上最近的空時段，點下去在時段表選好同一格 */
  async #offerSlot() {
    await customElements.whenDefined('slot-board');
    const board = document.querySelector<SlotBoard>('slot-board');
    const slot: NearestSlot | null = (await board?.nearest()) ?? null;
    if (!board || !slot) return;
    this.querySelector('[data-day-label]')!.textContent = slot.when;
    this.querySelector('[data-time-label]')!.textContent = slot.start;
    this.querySelector('[data-slot-hint]')!.textContent = `，${slot.spaceName}，選這個時段`;
    this.dataset.offer = '';
    this.#slotLink.addEventListener('click', () => board.pick(slot));
  }

  #giveUp() {
    delete this.dataset.intro;
    delete this.dataset.live;
  }

  #setup() {
    const gl = this.#gl;
    const compile = (name: string, [vertex, fragment]: readonly [string, string]) => {
      const id = gl.createProgram();
      [vertex, fragment].forEach((source, i) => {
        const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
        gl.shaderSource(shader, source.trim());
        gl.compileShader(shader);
        gl.attachShader(id, shader);
      });
      gl.linkProgram(id);
      if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
        const logs = gl.getAttachedShaders(id)!.map((s) => gl.getShaderInfoLog(s));
        throw new Error(`${name}: ${gl.getProgramInfoLog(id)} ${logs.join(' ')}`);
      }
      const cache = new Map<string, WebGLUniformLocation | null>();
      const at = (uniform: string) => {
        if (!cache.has(uniform)) cache.set(uniform, gl.getUniformLocation(id, uniform));
        return cache.get(uniform)!;
      };
      this.#programs[name] = { id, at };
    };
    compile('wall', WALL);
    compile('shadow', SHADOW);
    compile('line', LINE);
    compile('nail', NAIL);

    const vao = (name: string, buffers: [Float32Array, number, number, number, number][]) => {
      this.#vao[name] = gl.createVertexArray();
      gl.bindVertexArray(this.#vao[name]);
      for (const [data, location, size, stride, offset] of buffers) {
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
      }
    };
    vao('wall', []);
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    vao('shadow', [[quad, gl.getAttribLocation(this.#programs.shadow.id, 'aQuad'), 2, 0, 0]]);
    const line = lineMesh();
    vao('line', [[line.data, 0, 3, 24, 0], [line.data, 1, 3, 24, 12]]);
    const mesh = nailMesh();
    vao('nail', [[mesh.pos, 0, 3, 0, 0], [mesh.normal, 1, 3, 0, 0]]);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.#count = { nail: mesh.index.length, line: line.count };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** 依畫面比例選橫式或直式場景，裁切方式和 ArtPicture 的 object-fit: cover 一致 */
  #layout() {
    const { clientWidth: w, clientHeight: h } = this;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.#canvas.width = Math.round(w * ratio);
    this.#canvas.height = Math.round(h * ratio);
    this.#size = [w, h];

    const viewport = innerWidth / innerHeight;
    const scene = viewport <= 1 ? SCENES.portrait : SCENES.landscape;
    const scale = Math.max(w / scene.width, h / scene.height);
    const [iw, ih] = [scene.width * scale, scene.height * scale];
    const position = viewport <= 1.5 ? 0.74 : 1;
    this.#crop = [iw / w, ih / h, (2 * ((w - iw) * position + iw / 2)) / w - 1, 0];
    if (scene !== this.#scene || this.#nails.length === 0) {
      this.#scene = scene;
      this.#view = viewProjection(scene);
      this.#build();
    }
    for (const nail of [...this.#nails, this.#slot]) [nail.sx, nail.sy] = this.#project(nail.x, nail.y, 0);
    if (this.#clock === 0) this.#schedule();

    const [x0, y0] = this.#project(this.#slot.x, this.#slot.y - L, -0.6);
    const [x1, y1] = this.#project(this.#slot.x, this.#slot.y + L, -0.6);
    const [a0, b0] = this.#project(this.#slot.x - W, this.#slot.y, -0.6);
    const [a1, b1] = this.#project(this.#slot.x + W, this.#slot.y, -0.6);
    Object.assign(this.#slotLink.style, {
      left: `${(x0 + x1) / 2}px`,
      top: `${(y0 + y1) / 2}px`,
      width: `${Math.hypot(a1 - a0, b1 - b0)}px`,
      height: `${Math.hypot(x1 - x0, y1 - y0)}px`,
      rotate: `${Math.atan2(b1 - b0, a1 - a0)}rad`,
    });
    this.#slotLink.style.setProperty('--tilt', this.#slotLink.style.rotate);
    this.#play();
  }

  #build() {
    const portrait = this.#scene === SCENES.portrait;
    const [slotRow, slotColumn] = this.#scene.slot;
    const done = !this.#intro || this.#clock > 0 ? 1 : 0;
    const make = (r: number, c: number, shade: Shade, paint: number): Nail => ({
      x: c * 2.35 + (r % 2 ? 1.17 : 0),
      y: r * 4.15,
      rot: [-0.06, 0.05 * Math.sin(c * 2.1 + r), 0.04 * Math.sin(c * 1.7 + r * 2.3)],
      shade,
      from: null,
      paint,
      target: paint,
      delay: 0,
      tilt: [0, 0],
      lift: 0,
      sx: 0,
      sy: 0,
    });
    this.#nails = [];
    for (let r = -4; r <= 4; r++) {
      for (let c = -8; c <= 9; c++) {
        const x = c * 2.35 + (r % 2 ? 1.17 : 0);
        if (portrait ? r < 0 : x < (r >= 1 ? 5.2 : 2.9 - r * 1.15)) continue; // 留給標題
        if (r === slotRow && c === slotColumn) continue;
        const shade = r >= 1 ? DARK[(c + r * 2 + 20) % 5] : MIXED[(((c * 4 + r * 7) % 11) + 11) % 11];
        const nail = make(r, c, shade, done);
        const [sx, sy] = this.#project(nail.x, nail.y, 0);
        const margin = 0.3 * Math.max(...this.#size);
        if (sx > -margin && sx < this.#size[0] + margin && sy > -margin && sy < this.#size[1] + margin) this.#nails.push(nail);
      }
    }
    this.#slot = make(slotRow, slotColumn, 'rouge', 0);
    this.#slot.rot = [-0.06, 0, 0];
  }

  /** 進場順序：從空的那一片往外擴散 */
  #schedule() {
    const inView = this.#nails.slice().sort((a, b) => this.#distance(a) - this.#distance(b));
    inView.forEach((nail, i) => {
      nail.delay = 380 + i * STAGGER_MS;
      nail.target = 1;
    });
  }

  #distance(nail: Nail) {
    return Math.hypot(nail.sx - this.#slot.sx, nail.sy - this.#slot.sy);
  }

  #project(x: number, y: number, z: number): [number, number] {
    const m = this.#view;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * this.#crop[0] + this.#crop[2];
    const cy = ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * this.#crop[1] + this.#crop[3];
    return [((cx + 1) / 2) * this.#size[0], ((1 - cy) / 2) * this.#size[1]];
  }

  #listen() {
    const area = this.parentElement!;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const box = this.getBoundingClientRect();
      const px = e.clientX - box.left;
      const py = e.clientY - box.top;
      Object.assign(this.#pointer, { px, py, x: (px / box.width) * 2 - 1, y: 1 - (py / box.height) * 2, active: true });
    };
    area.addEventListener('pointermove', move, { passive: true });
    area.addEventListener('pointerleave', () => Object.assign(this.#pointer, { active: false, px: -1e4, py: -1e4 }));

    const paintSlot = (on: boolean) => () => (this.#slot.target = on ? 1 : 0);
    this.#slotLink.addEventListener('pointerenter', paintSlot(true));
    this.#slotLink.addEventListener('pointerleave', paintSlot(false));
    this.#slotLink.addEventListener('focus', paintSlot(true));
    this.#slotLink.addEventListener('blur', paintSlot(false));
    this.#slotLink.addEventListener('click', paintSlot(true));

    // 點任何一片都會換色
    area.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('a, button')) return;
      const box = this.getBoundingClientRect();
      const [x, y] = [e.clientX - box.left, e.clientY - box.top];
      const reach = Math.hypot(this.#slotLink.offsetWidth, this.#slotLink.offsetHeight) * 0.42;
      const hit = this.#nails
        .map((nail) => ({ nail, d: Math.hypot(nail.sx - x, nail.sy - y) }))
        .sort((a, b) => a.d - b.d)[0];
      if (!hit || hit.d > reach || hit.nail.paint < 1) return;
      hit.nail.from = hit.nail.shade;
      hit.nail.shade = CYCLE[(CYCLE.indexOf(hit.nail.shade) + 1) % CYCLE.length];
      hit.nail.paint = 0;
    });
  }

  #play() {
    cancelAnimationFrame(this.#frame);
    if (!this.#visible || document.hidden || this.#nails.length === 0) return;
    this.#last = 0;
    this.#frame = requestAnimationFrame(this.#tick);
  }

  #tick = (now: number) => {
    this.#frame = requestAnimationFrame(this.#tick);
    // 頁面還在等字體時先不開始，才不會錯過開頭
    if (document.documentElement.classList.contains('page-loading')) return;
    const dt = this.#last ? Math.min(now - this.#last, 50) : 16;
    this.#last = now;
    this.#clock += dt;
    this.#update(dt);
    this.#draw();
    if (!('live' in this.dataset)) this.dataset.live = '';
  };

  #update(dt: number) {
    const t = this.#clock;
    const { x, y, active, px, py } = this.#pointer;
    const follow = 1 - Math.exp(-dt / 190);
    // 進場時光從旁邊掃過；之後跟著滑鼠，沒有滑鼠時緩慢流動
    const sweep = this.#intro ? 0.2 * (1 - ease(clamp((t - 200) / 2300))) : 0;
    const scroll = clamp(scrollY / this.#size[1]);
    const goal = active ? [x * -0.14, y * 0.085] : [Math.sin(t / 2600) * 0.055, Math.cos(t / 3700) * 0.03];
    this.#light[0] += (goal[0] + sweep - this.#light[0]) * follow;
    this.#light[1] += (goal[1] - scroll * 0.12 - this.#light[1]) * follow;
    const glow = active ? [(x + 1) / 2, (y + 1) / 2, 1] : [0.72, 0.55, 0.45];
    glow.forEach((value, i) => (this.#glow[i] += (value - this.#glow[i]) * follow));

    const sigma = Math.min(...this.#size) * 0.26;
    const spring = 1 - Math.exp(-dt / 130);
    for (const nail of [...this.#nails, this.#slot]) {
      const dx = (px - nail.sx) / sigma;
      const dy = (py - nail.sy) / sigma;
      const near = active ? Math.exp(-(dx * dx + dy * dy) / 1.4) : 0;
      nail.tilt[0] += (near * clamp(dy, -1, 1) * 0.3 - nail.tilt[0]) * spring;
      nail.tilt[1] += (near * clamp(dx, -1, 1) * 0.34 - nail.tilt[1]) * spring;
      nail.lift += (near * (nail === this.#slot ? 0.16 : 0.42) - nail.lift) * spring;
      if (t < nail.delay) continue;
      const step = dt / (nail === this.#slot ? 620 : PAINT_MS);
      nail.paint = nail.target > nail.paint ? Math.min(nail.target, nail.paint + step) : Math.max(nail.target, nail.paint - step * 1.5);
      if (nail.paint === 1) nail.from = null;
    }
    if (!('labelled' in this.dataset) && (!this.#intro || t >= LABEL_MS)) this.dataset.labelled = '';
    const finished = this.#nails.every((nail) => nail.paint > 0.6 || nail.from);
    if (finished && !('ready' in this.dataset)) {
      this.dataset.ready = '';
      try {
        sessionStorage.nails = '1';
      } catch {}
    }
  }

  #draw() {
    const gl = this.#gl;
    const [w, h] = this.#size;
    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);

    const use = (name: string) => {
      const program = this.#programs[name];
      gl.useProgram(program.id);
      gl.bindVertexArray(this.#vao[name]);
      gl.uniformMatrix4fv(program.at('uView'), false, this.#view);
      gl.uniform4fv(program.at('uCrop'), this.#crop);
      gl.uniform2fv(program.at('uLight'), this.#light);
      return program.at;
    };

    const wall = use('wall');
    gl.uniform3fv(wall('uGlow'), this.#glow);
    gl.uniform1f(wall('uAspect'), w / h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const all = [...this.#nails, this.#slot];
    const shadow = use('shadow');
    for (const nail of all) {
      const strength = nail.from ? 1 : ease(clamp(nail.paint * 1.2));
      if (strength <= 0) continue;
      gl.uniform4f(shadow('uNail'), nail.x, nail.y, strength, nail.lift);
      gl.uniform1f(shadow('uRoll'), nail.rot[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    const line = use('line');
    for (const nail of all) {
      const isSlot = nail === this.#slot;
      const alpha = isSlot ? 1 : nail.from ? 0 : 0.62 * (1 - clamp(nail.paint * 1.6));
      if (alpha <= 0) continue;
      const drawn = this.#intro ? ease(clamp((this.#clock - (isSlot ? 0 : nail.delay * 0.35)) / OUTLINE_MS)) : 1;
      gl.uniform4f(line('uNail'), nail.x, nail.y, alpha, drawn);
      gl.uniform1f(line('uRoll'), nail.rot[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.#count.line);
    }

    gl.enable(gl.CULL_FACE); // 邊緣往後彎的那一面不畫
    const at = use('nail');
    gl.uniform3fv(at('uEye'), this.#scene.eye);
    for (const nail of all) {
      if (nail.paint <= 0 && !nail.from) continue;
      gl.uniformMatrix3fv(at('uRot'), false, rotation(nail.rot[0] + nail.tilt[0], nail.rot[1] + nail.tilt[1], nail.rot[2]));
      gl.uniform3f(at('uPos'), nail.x, nail.y, nail.lift);
      gl.uniform3fv(at('uColor'), linear(SHADES[nail.shade]));
      gl.uniform3fv(at('uFrom'), linear(SHADES[nail.from ?? nail.shade]));
      gl.uniform1f(at('uHasFrom'), nail.from ? 1 : 0);
      gl.uniform2f(at('uPearl'), nail.shade === 'pearl' ? 1 : 0, nail.from === 'pearl' ? 1 : 0);
      gl.uniform1f(at('uPaint'), ease(nail.paint));
      gl.drawElements(gl.TRIANGLES, this.#count.nail, gl.UNSIGNED_SHORT, 0);
    }
    gl.disable(gl.CULL_FACE);
  }
}

customElements.define('hero-nails', HeroNails);
