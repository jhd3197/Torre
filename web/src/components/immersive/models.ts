// Original turned profiles. One unit is a square. X runs along the files, Y toward
// the player, and Z up from the wood. Each entry is height, radius, optional X
// offset and optional front-to-back radius. The offsets sculpt the knight.
const tau = 2 * Math.PI;
// Rounded fillets separate the weighted foot, the reveal and the spool.
const base = [
  [0, 0],
  [0, 0.276],
  [0.006, 0.303],
  [0.022, 0.317],
  [0.046, 0.32],
  [0.062, 0.317],
  [0.079, 0.301],
  [0.084, 0.281],
  [0.094, 0.279],
  [0.104, 0.298],
  [0.119, 0.296],
  [0.132, 0.279],
  [0.161, 0.24],
  [0.177, 0.221],
  [0.187, 0.227],
  [0.2, 0.227],
  [0.208, 0.202],
];
const spindle = [
  [0.238, 0.17],
  [0.28, 0.142],
  [0.347, 0.121],
  [0.44, 0.103],
  [0.528, 0.101],
  [0.566, 0.113],
  [0.581, 0.144],
  [0.586, 0.186],
  [0.598, 0.203],
  [0.616, 0.202],
  [0.628, 0.183],
  [0.634, 0.131],
  [0.649, 0.128],
  [0.659, 0.15],
  [0.676, 0.15],
  [0.684, 0.116],
];
const royal = [
  [0.708, 0.11],
  [0.742, 0.155],
  [0.746, 0.184],
  [0.756, 0.195],
  [0.771, 0.19],
  [0.778, 0.144],
];
const sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
const cross = ([a, b, c]: number[], [x, y, z]: number[]) => [b * z - c * y, c * x - a * z, a * y - b * x];
function unit(a: number[]) {
  const n = Math.hypot(...a) || 1;
  return a.map((v) => v / n);
}

function mesh(type: string) {
  const data: number[] = [];
  function ring(
    profile: number[][], steps = 36, origin = [0, 0, 0], accent = 0,
    sculpt?: (position: number[], phi: number, row: number) => number[],
  ) {
    function point(i: number, j: number) {
      const [z, x, offset = 0, y = x] = profile[i];
      const phi = (j * tau) / steps;
      const pos = [offset + x * Math.cos(phi), y * Math.sin(phi), z];
      return (sculpt ? sculpt(pos, phi, i) : pos).map((v, k) => v + origin[k]);
    }
    const rows = profile.map((p, i) =>
      Array.from({ length: steps }, (_, j) => {
        const tangent = sub(point(Math.min(i + 1, profile.length - 1), j), point(Math.max(i - 1, 0), j));
        const angle = (j * tau) / steps;
        const around =
          p[1] > 0 ? sub(point(i, j + 1), point(i, j - 1)) : [-Math.sin(angle), Math.cos(angle), 0];
        const normal = unit(cross(around, tangent));
        return [...point(i, j), ...normal, accent];
      }),
    );
    for (let i = 1; i < rows.length; i++)
      for (let j = 0; j < steps; j++) {
        const a = rows[i - 1],
          b = rows[i],
          k = (j + 1) % steps;
        data.push(...a[j], ...a[k], ...b[j], ...b[j], ...a[k], ...b[k]);
      }
  }
  function orb(x: number, y: number, z: number, r: number, accent = 0) {
    ring(
      Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12 - 0.5) * Math.PI;
        return [r * Math.sin(a), r * Math.cos(a)];
      }),
      20,
      [x, y, z],
      accent,
    );
  }
  function box(x: number, y: number, z: number, w: number, d: number, h: number, a = 0, accent = 0) {
    const dots = Array.from({ length: 8 }, (_, k) => {
      const u = w * ((k & 1) - 0.5),
        v = d * (((k >> 1) & 1) - 0.5);
      return [
        x + u * Math.cos(a) - v * Math.sin(a),
        y + u * Math.sin(a) + v * Math.cos(a),
        z + h * ((k >> 2) - 0.5),
      ];
    });
    for (const [i, j, k, l] of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 1, 5, 4],
      [3, 2, 6, 7],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
    ]) {
      const n = unit(cross(sub(dots[j], dots[i]), sub(dots[k], dots[i])));
      for (const index of [i, j, k, i, k, l]) data.push(...dots[index], ...n, accent);
    }
  }

  if (type === 'p') {
    ring([
      ...base.map(([z, r]) => [z * 0.81, r * 0.805]),
      [0.212, 0.137],
      [0.25, 0.106],
      [0.308, 0.086],
      [0.345, 0.092],
      [0.367, 0.12],
      [0.379, 0.164],
      [0.391, 0.169],
      [0.407, 0.157],
      [0.412, 0.11],
      [0.428, 0.092],
      [0.43, 0],
    ]);
    orb(0, 0, 0.55, 0.165);
  }
  if (type === 'r') {
    ring(
      [
        ...base,
        [0.218, 0.216],
        [0.243, 0.205],
        [0.335, 0.188],
        [0.47, 0.185],
        [0.515, 0.203],
        [0.529, 0.235],
        [0.546, 0.236],
        [0.56, 0.22],
        [0.572, 0.223],
        [0.59, 0.269],
        [0.624, 0.277],
        [0.709, 0.277],
        [0.72, 0.27],
        [0.72, 0.158],
        [0.654, 0.157],
        [0.645, 0],
      ],
      48,
    );
    // Wedge-shaped parapets follow the outside curve of the turret.
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6 + Math.PI / 6;
      for (let j = -2; j <= 2; j++) {
        const angle = a + j * 0.126;
        box(0.216 * Math.cos(angle), 0.216 * Math.sin(angle), 0.763, 0.116, 0.036, 0.115, angle);
      }
    }
  }
  if (type === 'b') {
    ring(
      [
        ...base,
        ...spindle.map(([z, r]) => [z * 0.88, r]),
        [0.62, 0.105],
        [0.655, 0.148],
        [0.713, 0.18],
        [0.763, 0.182],
        [0.8, 0.175],
        [0.845, 0.148],
        [0.908, 0.091],
        [0.953, 0.046],
        [0.97, 0.027],
        [0.974, 0],
      ],
      48,
      [0, 0, 0],
      3,
    );
    orb(0, 0, 0.997, 0.052);
  }
  if (type === 'k') {
    ring(
      [
        ...base,
        ...spindle,
        ...royal,
        [0.8, 0.135],
        [0.836, 0.155],
        [0.902, 0.202],
        [0.934, 0.216],
        [0.967, 0.221],
        [0.99, 0.213],
        [1.004, 0.191],
        [1.026, 0.118],
        [1.033, 0.064],
        [1.035, 0],
      ],
      48,
    );
    // A broad cross on a narrow finial reads even when seen from above.
    ring([
      [1.025, 0.06],
      [1.043, 0.08],
      [1.06, 0.077],
      [1.079, 0.055],
      [1.08, 0],
    ]);
    box(0, 0, 1.206, 0.086, 0.086, 0.3);
    box(0, 0, 1.256, 0.302, 0.088, 0.086);
  }
  if (type === 'q') {
    // Carve a continuous eight-point flared coronet around a rounded cap.
    ring(
      [
        ...base,
        ...spindle,
        ...royal,
        [0.795, 0.138],
        [0.842, 0.155],
        [0.896, 0.189],
        [0.926, 0.215],
        [0.932, 0.207],
        [0.91, 0.182],
        [0.857, 0.128],
        [0.856, 0],
      ],
      80,
      [0, 0, 0],
      0,
      ([x, y, z], angle) => {
        const height = Math.max(0, (z - 0.842) / 0.09);
        const tooth = height * height * Math.pow((1 + Math.cos(angle * 8)) * 0.5, 1.45);
        return [x * (1 + 0.18 * tooth), y * (1 + 0.18 * tooth), z + 0.107 * tooth];
      },
    );
    for (let j = 0; j < 8; j++)
      orb(0.245 * Math.cos((j * tau) / 8), 0.245 * Math.sin((j * tau) / 8), 1.036, 0.034);
    orb(0, 0, 0.928, 0.125);
    orb(0, 0, 1.087, 0.057);
  }
  if (type === 'n') {
    ring([...base, [0.221, 0.238], [0.239, 0.248], [0.257, 0.234], [0.268, 0.184], [0.27, 0]]);
    // Offset elliptical sections along the arched neck. Separate brow, muzzle,
    // cheeks and swept-back mane retain the silhouette when seen from either side.
    ring(
      [
        [0.236, 0.199, 0, 0.163],
        [0.295, 0.224, 0.009, 0.18],
        [0.386, 0.197, 0.053, 0.161],
        [0.492, 0.157, 0.084, 0.135],
        [0.609, 0.139, 0.104, 0.109],
        [0.73, 0.156, 0.075, 0.112],
        [0.827, 0.172, 0.014, 0.128],
        [0.902, 0.159, -0.037, 0.143],
        [0.962, 0.118, -0.046, 0.115],
        [1.003, 0.06, -0.044, 0.072],
        [1.009, 0, -0.053, 0],
      ],
      32,
    );
    ring(
      [
        [0.554, 0.028, -0.259, 0.03],
        [0.57, 0.069, -0.258, 0.065],
        [0.613, 0.089, -0.265, 0.083],
        [0.657, 0.087, -0.261, 0.083],
        [0.706, 0.087, -0.222, 0.076],
        [0.776, 0.112, -0.179, 0.098],
        [0.849, 0.133, -0.128, 0.121],
        [0.917, 0.106, -0.091, 0.117],
        [0.968, 0.063, -0.082, 0.089],
        [0.982, 0, -0.065, 0],
      ],
      32,
    );
    for (const s of [-1, 1]) {
      ring(
        [
          [0.922, 0.066, 0, 0.036],
          [0.97, 0.063, -0.006, 0.043],
          [1.039, 0.041, 0.007, 0.027],
          [1.107, 0, 0.041, 0],
        ],
        16,
        [-0.058, s * 0.072, 0],
      );
      orb(-0.093, s * 0.083, 0.806, 0.08);
      orb(-0.181, s * 0.117, 0.86, 0.024, 2);
      orb(-0.302, s * 0.075, 0.644, 0.018, 2);
    }
    ring(
      [
        [0.274, 0.034, 0.186, 0.035],
        [0.39, 0.053, 0.239, 0.071],
        [0.563, 0.054, 0.26, 0.073],
        [0.723, 0.067, 0.228, 0.071],
        [0.861, 0.071, 0.157, 0.073],
        [0.944, 0.06, 0.09, 0.069],
        [1.009, 0.051, 0.046, 0.05],
        [1.026, 0, 0.015, 0],
      ],
      20,
    );
    for (let i = 0; i < 7; i++) {
      const t = i / 7;
      const angle = 0.16 + t * 1.31;
      const x = 0.035 + 0.242 * Math.sin(angle),
        z = 0.558 + 0.42 * Math.cos(angle);
      ring(
        [
          [-0.094, 0.04, -0.022, 0.054],
          [0, 0.058, 0, 0.068],
          [0.037, 0.038, -0.013, 0.047],
          [0.062, 0, -0.035, 0],
        ],
        12,
        [x, 0, z],
      );
    }
  }
  if (type === 'shadow') {
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ])
      data.push(x * 0.64, y * 0.49, 0, x, y, 0, 0);
  }
  return new Float32Array(data);
}

const vertex = `
attribute vec3 vertex, normal;
attribute float detail;
uniform vec3 base;
uniform float perspective, side, rise, vertical, footprint;
uniform vec2 depthAxis;
varying vec3 N,P,local;
varying float inset;
void main(){
  local=vertex;
  vec3 p=vertex*vec3(.849,.849,.745);
  p.x*=side;
  p.y*=footprint;
  P=base+p;
  N=normal*vec3(side,1.,.849/.745);
  inset=detail;
  // At z=0 this is the same plane as the CSS board. The extra canvas
  // margins (160% wide by 140% high) leave room for tall pieces and lifts.
  float w=1.+perspective*(1.-P.y/8.)-vertical*P.z;
  float depth=dot(vec2(4.-P.y,-P.z),depthAxis);
  gl_Position=vec4((P.x-4.)/6.4,(w-.25*P.y+rise*P.z)/1.4,depth*.135,w);
}`;
const fragment = `
precision highp float;
uniform float white,shadow,foot,polish;
uniform vec3 eye,tint,ring;
varying vec3 N,P,local;
varying float inset;
float band(float z, float height, float halfWidth){
  return 1.-smoothstep(halfWidth,halfWidth+.003,abs(z-height));
}
void main(){
  if(shadow>0.){
    vec2 s=N.xy/foot;
    float ao=.72*(1.-smoothstep(.38,.69,length(s*vec2(1.,.81))));
    float softShadow=.36*(1.-smoothstep(.19,.70,length((s-vec2(.31,.27))*vec2(.90,1.))));
    gl_FragColor=vec4(.095,.033,.011,clamp(ao+softShadow,0.,.97)*shadow);
    return;
  }
  vec3 n=normalize(N);
  vec3 v=normalize(eye-P);
  vec3 key=normalize(vec3(-.8,-.36,.91));
  vec3 fill=normalize(vec3(.46,.68,.84));
  vec3 window=normalize(vec3(-.89,.49,.38));
  float light=max(0.,dot(n,key)), bounce=max(0.,dot(n,fill));
  float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
  vec3 reflectDir=reflect(-v,n);
  float strip=pow(max(0.,dot(normalize(vec3(-.79,.46,.47)),n)),19.);
  float gloss=pow(max(dot(normalize(key+v),n),0.),52.);
  float cool=pow(max(dot(normalize(vec3(.78,.35,.48)),n),0.),24.);
  float z=local.z;
  // The set's colour, with a recessed ring around the foot.
  float grain=sin(141.*z+7.*sin(6.*local.x+4.*local.y)+2.*sin(17.*z));
  vec3 body=tint*(1.+grain*mix(.034,.009,max(white,polish)));
  float metal=band(z,.09*foot,.009*foot);
  body=mix(body,ring,metal);
  float lower=mix(.76,1.,smoothstep(-.52,.12,n.z));
  vec3 illumination=vec3(.456,.418,.396)+vec3(.512,.47,.413)*light+
       vec3(.31,.331,.373)*bounce+vec3(.14,.112,.082)*max(dot(window,n),0.);
  vec3 color=body*illumination*lower;
  // A polished set shows the room in its own colour: dark wood below, a bright band at the horizon, light above.
  float up=reflectDir.z;
  float room=.12+.66*smoothstep(-.58,-.02,up)-.50*smoothstep(.0,.26,up)+.62*smoothstep(.34,.92,up);
  room+=.5*pow(max(dot(reflectDir,window),0.),5.)+.3*pow(max(dot(reflectDir,fill),0.),14.);
  color=mix(color,body*mix(body,vec3(1.),clamp(room*.85,0.,1.))*(.30+1.05*room)*lower,polish*(1.-metal));
  float rim=pow(max(dot(normalize(vec3(.83,-.48,.25)),n),0.),10.);
  color+=(1.22-.54*white)*(vec3(.48,.422,.366)*gloss+vec3(.205,.185,.16)*strip+
    vec3(.155,.178,.206)*cool+vec3(.23,.169,.086)*rim);
  color+=vec3(.46,.358,.213)*edge*(.37+.63*light)*(1.-white*.49);
  color+=vec3(.084,.081,.077)*smoothstep(.1,.96,reflectDir.z);
  color+=metal*vec3(.38,.206,.048)*(.28+.72*n.z);
  if(inset>2.5){
    // The split in the bishop's mitre runs diagonally across its curved cap.
    float cut=local.x+.72*(z-.742);
    float notch=1.-smoothstep(.018,.028,abs(cut));
    color=mix(color,body*.12,notch*smoothstep(.718,.753,z));
  }else if(inset>1.5)color=vec3(.079,.048,.025);
  color*=.65+.35*smoothstep(0.,.13,P.z);
  gl_FragColor=vec4(color,1.);
}`;

// The lens is shared with the transformed DOM board and the inverse pointer map.
export type Lens = {
  c: number;
  s: number;
  distance: number;
  ratio: number;
  depth: number;
  footprint: number;
  vertical: number;
  rise: number;
};

type Figure = { type: string; x: number; y: number; z: number; white: boolean };

// The seven immutable geometries can be reused across camera changes, remounts and context recovery.
const geometry = new Map<string, ReturnType<typeof mesh>>();

function makeRenderer(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) throw Error('Unable to create a WebGL program');
  const buffers = new Map<string, { buffer: WebGLBuffer; count: number }>();

  function release() {
    gl.useProgram(null);
    for (const { buffer } of buffers.values()) gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
  }

  try {
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (!shader) throw Error('Unable to create a WebGL shader');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader); // Retained by the program until release.
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw Error(gl.getProgramInfoLog(program) || 'Unable to link the chess piece shaders');
    }
    gl.useProgram(program);
    for (const kind of [...'prnbqk', 'shadow']) {
      const vertices = geometry.get(kind) ?? mesh(kind);
      geometry.set(kind, vertices);
      const buffer = gl.createBuffer();
      if (!buffer) throw Error('Unable to allocate the chess piece mesh');
      buffers.set(kind, { buffer, count: vertices.length / 7 });
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    }
    if (gl.getError() !== gl.NO_ERROR) throw Error('Unable to upload the chess piece meshes');
  } catch (error) {
    release();
    throw error;
  }

  const names = ['base', 'perspective', 'white', 'side', 'shadow', 'foot', 'rise', 'vertical', 'footprint', 'depthAxis', 'eye',
    'tint', 'ring', 'polish'];
  const uniform = Object.fromEntries(names.map(key => [key, gl.getUniformLocation(program, key)]));
  const attributes = ['vertex', 'normal', 'detail'].map(key => gl.getAttribLocation(program, key));
  for (const id of attributes) gl.enableVertexAttribArray(id);
  gl.clearColor(0, 0, 0, 0);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function paint(lens: Lens, figures: Figure[], flipped: boolean, colours: Colours) {
    const { ratio, c, s, distance, rise, vertical } = lens;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(uniform.perspective, 1 / ratio - 1);
    gl.uniform1f(uniform.rise, rise);
    gl.uniform1f(uniform.vertical, vertical);
    gl.uniform1f(uniform.footprint, lens.footprint);
    gl.uniform2f(uniform.depthAxis, c, s);
    gl.uniform3f(uniform.eye, 4, 4 + distance * c, distance * s);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Render all contact shadows first, then the solid pieces with depth testing.
    for (const shadows of [true, false]) {
      if (shadows) {
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
      } else {
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
      }
      let bound: WebGLBuffer | undefined;
      for (const { type, x, y, z, white } of figures) {
        const part = buffers.get(shadows ? 'shadow' : type);
        if (!part) continue;
        if (bound !== part.buffer) {
          bound = part.buffer;
          gl.bindBuffer(gl.ARRAY_BUFFER, bound);
          attributes.forEach((id, i) => gl.vertexAttribPointer(id, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12));
        }
        if (shadows) gl.uniform3f(uniform.base, x + 0.25 * z, y + 0.19 * z, 0);
        else gl.uniform3f(uniform.base, x, y, z);
        gl.uniform1f(uniform.white, white ? 1 : 0);
        const [body, ring, polish] = colours[white ? 0 : 1];
        gl.uniform3fv(uniform.tint, body);
        gl.uniform3fv(uniform.ring, ring);
        gl.uniform1f(uniform.polish, polish);
        gl.uniform1f(uniform.side, white !== flipped ? 1 : -1);
        gl.uniform1f(uniform.shadow, shadows ? 1 - z * 1.8 : 0);
        gl.uniform1f(uniform.foot, type === 'p' ? 0.82 : 1);
        gl.drawArrays(gl.TRIANGLES, 0, part.count);
      }
    }
  }
  return { paint, release };
}

// Body, foot ring and polish (0 satin, 1 metal) for each side. Turned ivory and walnut with a brass ring,
// unless the piece set brings its own: seven numbers from 0 to 1 in --solid-white and --solid-black.
type Look = readonly [body: number[], ring: number[], polish: number];
type Colours = readonly [white: Look, black: Look];
const BRASS = [0.68, 0.405, 0.15];
const TURNED: Colours = [[[0.927, 0.832, 0.67], BRASS, 0], [[0.156, 0.145, 0.145], BRASS, 0]];
export function coloursOf(board: HTMLElement): Colours {
  const style = getComputedStyle(board);
  const [white, black] = ['--solid-white', '--solid-black'].map((name, side): Look => {
    const v = style.getPropertyValue(name).trim().split(/\s+/).map(Number);
    return v.length === 7 && v.every(n => n >= 0 && n <= 1) ? [v.slice(0, 3), v.slice(3, 6), v[6]] : TURNED[side];
  });
  return [white, black];
}

// The display order already includes flip, blindfold and any pending move.
// Read only visible pieces from the same buttons that receive the player's input.
function placedFigures(board: HTMLElement, schedule: () => void) {
  const figures: Figure[] = [];
  const unit = board.offsetWidth / 8 || 1;
  board.querySelectorAll<HTMLElement>('.square').forEach((cell, index) => {
    const symbol = cell.dataset.piece;
    if (!symbol) return;
    const type = symbol.toLowerCase();
    let x = index % 8 + 0.5;
    let y = Math.floor(index / 8) + (type === 'p' ? 0.465 : 0.635);
    let z = cell.classList.contains('selected') ? 0.09 : 0;
    const image = cell.querySelector<HTMLImageElement>('img:not(.grade-mark)');
    const animation = image?.getAnimations?.().find(a => a.playState === 'running');
    if (image && (cell.hasAttribute('data-lifted') || animation)) {
      const transform = getComputedStyle(image).transform;
      if (transform && transform !== 'none') {
        const matrix = new DOMMatrixReadOnly(transform);
        x += matrix.m41 / unit;
        y += matrix.m42 / unit;
      }
      const progress = animation?.effect?.getComputedTiming().progress;
      z = progress != null ? 0.32 * Math.sin(Math.PI * progress) : 0.25;
      if (animation) schedule();
    }
    figures.push({ type, x, y, z, white: symbol !== type });
  });
  return figures;
}

/** Display-only WebGL layer. The original images remain available if WebGL becomes unavailable. */
export function mountModels(surface: HTMLElement, lens: Lens) {
  const board = surface.querySelector<HTMLElement>('#board');
  if (!board) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'torre-solids';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) return;

  let renderer: ReturnType<typeof makeRenderer> | undefined;
  let frame = 0;
  let disposed = false;
  function schedule() {
    if (!frame && renderer && !disposed) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    if (!renderer || !gl || !board || gl.isContextLost() || !canvas.offsetWidth || !canvas.offsetHeight) return;
    const dpr = Math.min(2.25, Math.max(1.55, devicePixelRatio), 2600 / canvas.offsetWidth);
    const width = Math.round(canvas.offsetWidth * dpr);
    const height = Math.round(canvas.offsetHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const flipped = board.querySelector<HTMLElement>('.square')?.dataset.square === 'h1';
    renderer.paint(lens, placedFigures(board, schedule), flipped, coloursOf(board));
  }

  function lost(event: Event) {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    renderer = undefined;
    surface.classList.remove('solid');
  }
  function restore() {
    if (disposed || !gl || gl.isContextLost()) return;
    try {
      renderer = makeRenderer(gl);
      surface.classList.add('solid');
      schedule();
    } catch {
      dispose();
    }
  }
  const resize = new ResizeObserver(schedule);
  const changes = new MutationObserver(schedule);
  function dispose() {
    if (disposed) return;
    disposed = true;
    resize.disconnect();
    changes.disconnect();
    cancelAnimationFrame(frame);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restore);
    renderer?.release();
    renderer = undefined;
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    surface.classList.remove('solid');
    canvas.remove();
  }

  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restore);
  surface.append(canvas);
  resize.observe(canvas);
  changes.observe(board, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['class', 'style', 'data-lifted', 'data-piece', 'data-square'],
  });
  restore();
  if (disposed) return;
  return {
    update(next: Lens) {
      lens = next;
      schedule();
    },
    dispose,
  };
}
