// A perspective camera tracks the three raised tiles. The board extends past
// the playable area so the squares can become the pixels of the closing rook.
export function stage({ W, H, shots, update, mark, ease, ramp, mix, out, chessmen }) {
  const screen = document.createElement('canvas');
  screen.width = W * 2;
  screen.height = H * 2;
  const gl = screen.getContext('webgl2', { alpha: false, antialias: true });
  if (!gl) throw Error('Torre hero requires a WebGL 2 browser.');
  const program = gl.createProgram();
  function shader(type, body) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + body);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  shader(gl.VERTEX_SHADER, `
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in float band;
    uniform vec3 origin, angles;
    uniform float eye, size, spin;
    out vec3 N, local, view;
    out float metal;
    mat2 rot(float a) {return mat2(cos(a),sin(a),-sin(a),cos(a));}
    vec3 model(vec3 p) {
      p.yz = rot(spin) * p.yz;
      return p;
    }
    vec3 camera(vec3 p) {
      p.xz = rot(angles.x) * p.xz;
      p.yz = rot(angles.y) * p.yz;
      p.xy = rot(angles.z) * p.xy;
      return p;
    }
    void main() {
      local = pos * size;
      metal = band;
      N = camera(model(normal));
      vec3 p = camera(model(local) + origin);
      float z = eye - p.z;
      view = vec3(-p.xy,z);
      gl_Position = vec4(p.xy * vec2(1240./480.,-1240./252.), .95*z-650., z);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    in vec3 N, local, view;
    in float metal;
    uniform int mode;
    uniform sampler2D tex;
    uniform vec2 travel;
    uniform float t, shine, ivory, power;
    out vec4 pixel;
    const vec3 night = vec3(.012,.098,.075);
    const vec3 honey = vec3(1.,.72,.25);
    const vec3 sun = vec3(1.,.96,.75);
    float square(vec2 d, float r) {
      return length(max(d,0.))+min(max(d.x,d.y),0.)-r;
    }
    vec3 board() {
      vec2 q = (local.xy + travel) / 180.;
      vec2 id = floor(q);
      vec2 uv = fract(q)-.5;
      float h = fract(sin(dot(id,vec2(3.71,73.11)))*17251.09);
      float a = mod(id.x + id.y,2.);
      float d = square(abs(uv)-.455,.041);
      float aa = clamp(fwidth(q.x)*.53,.002,.18);
      float tile = 1.-smoothstep(-aa,aa,d);
      vec3 base = mix(vec3(.031,.15,.115),vec3(.18,.365,.272),a);
      float strip = .5+.5*sin(uv.x*7. + uv.y*4. + 1.5*h);
      float m = length(local.xy/vec2(760.,510.));
      vec3 c = base * (.82 + .18*strip + .22*h) * (1.24 - .82*smoothstep(.1,1.2,m));
      float rim = 1.-smoothstep(.0,.014+aa,abs(d+.012));
      c = mix(vec3(.007,.045,.029),c,tile);
      c += rim * (.35-uv.y*.48-uv.x*.13) * vec3(.35,.41,.30);
      // A pulse propagates through the same physical squares as the camera retreats.
      vec2 p = (id + .5 - vec2(10.,0.)) * 5.;
      float r = length(p);
      float age = t-9.76 - r*.00149 - h*.08;
      float wave = smoothstep(0.,.25,age)*(1.-smoothstep(.32,.73,age));
      float build = smoothstep(10.10,10.81,t);
      vec3 light = mix(vec3(.21,.88,.54),honey,smoothstep(.37,.95,h));
      float line = sin(q.x*1.7-q.y*1.2-t*3.);
      c += vec3(.05,.067,.045) * smoothstep(.88,1.,line) * tile;
      c += light * wave * (.35+tile*.75);
      vec2 st = p / 320. + .5;
      vec4 logo = textureLod(tex,clamp(st,0.,1.),0.);
      float present = step(max(abs(st.x-.5),abs(st.y-.5)),.5) * logo.a;
      vec3 lit = logo.rgb * (.8 + .24*h) * (.42 + tile*.60);
      float resolve = smoothstep(10.15,10.70,t-.00053*r);
      return mix(mix(c,night,build),lit,present * resolve);
    }
    vec3 ceramic(vec3 n, vec3 v) {
      vec3 l = normalize(vec3(-.47,-.61,.77));
      float diff = max(0., dot(n,l));
      float edge = pow(1.-max(0.,dot(v,n)),3.);
      vec3 r = reflect(-v,n);
      float key = max(dot(r,l),0.);
      float back = max(dot(r,normalize(vec3(.72,.32,.5))),0.);
      vec3 body = mix(vec3(.024,.094,.077),vec3(1.,.90,.73),ivory);
      body = mix(body,honey,metal);
      vec3 result = body*(.43+.60*diff) + sun*(.25*pow(key,9.)+.5*pow(key,47.));
      result += (.15+.55*metal)*honey*pow(back,9.) + vec3(.5,.72,.58)*edge*.53;
      return result;
    }
    void main() {
      vec3 n = normalize(N), v = normalize(view);
      vec3 rgb;
      if (mode==0) {
        rgb = board();
      } else if (mode==1) {
        vec2 uv = local.xy/vec2(720.,352.) + .5;
        if (local.z < 0.) uv.y = 1.-uv.y;
        rgb = texture(tex,uv).rgb;
        float s = max(0.,1.-abs(uv.x+uv.y*.34-shine)*2.6);
        rgb = rgb*(.58+.42*abs(n.z)) + sun*(.09*s*s + .04*pow(s,15.));
      } else if (mode==2) {
        rgb = ceramic(n,v);
      } else if (mode==3) {
        float r = length(local.xy/160.);
        pixel = vec4(.0,.02,.01,(1.-smoothstep(.23,.89,r))*.72*power);
        return;
      } else {
        float r = square(abs(local.xy) - vec2(335.,150.),25.);
        pixel = vec4(.0,.02,.011,(1.-smoothstep(-24.,85.,r))*.88*power);
        return;
      }
      vec2 screen = gl_FragCoord.xy / vec2(1920.,1008.)-.5;
      float vignette = smoothstep(.28,.74,length(screen*vec2(1.17,.82)));
      pixel = vec4(rgb*(1.-.61*vignette),power);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = Object.fromEntries(['origin', 'angles', 'eye', 'size', 'spin', 'mode', 't',
    'travel', 'shine', 'ivory', 'power'].map(k => [k, gl.getUniformLocation(program, k)]));
  const scalar = (key, value) => gl.uniform1f(loc[key], value);
  function texture(image, tex = gl.createTexture()) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  function geometry(vertices) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(vertices), gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
    }
    return { vao, length: vertices.length / 7 };
  }
  function draw(mesh, mode, x, y, z, size = 1, spin = 0) {
    gl.bindVertexArray(mesh.vao);
    gl.uniform1i(loc.mode, mode);
    gl.uniform3f(loc.origin, x, y, z);
    scalar('size', size);
    scalar('spin', spin);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length);
  }
  const plane = geometry([[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]
    .flatMap(([x,y]) => [x,y,0,0,0,1,0]));
  const { sin, cos, abs, PI } = Math;
  const markTex = texture(mark);
  const men = Object.fromEntries(Object.entries(chessmen()).map(([key, v]) => [key, geometry(v)]));
  for (const s of shots) {
    s.a = texture(s.front.canvas);
    s.b = texture(s.reverse.canvas);
  }
  // Extrude the rounded perimeter with a narrow polished lip on both sides.
  const front = [], rear = [], sides = [];
  const ring = Array.from({ length: 44 }, (_, i) => {
    const corner = Math.floor(i / 11);
    const a = (corner + (i % 11) / 10) * PI / 2;
    const x = [332, -332, -332, 332][corner], y = corner < 2 ? 148 : -148;
    return (radius, z, normal, gold) => [x + radius * cos(a), y + radius * sin(a), z,
      cos(a) * cos(normal), sin(a) * cos(normal), sin(normal), gold];
  });
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    for (const sign of [-1, 1]) {
      const z = 18 * sign, n = PI / 2 * sign;
      const face = sign === 1 ? front : rear;
      face.push(0, 0, z, 0, 0, sign, 0, ...a(25, z, n, 0), ...b(25, z, n, 0));
      const profile = [[25,18,1.5,1],[30,17,1,1],[33,13,.5,1],[33,9,0,0],[32,7,-.5,0],
        [32,2,0,1],[32,0,0,1]];
      for (let k = 1; k < profile.length; k++) {
        const [r0,h0,n0,metal] = profile[k - 1], [r,h,s] = profile[k];
        const lo = p => p(r0, h0 * sign, n0 * sign, metal);
        const hi = p => p(r, h * sign, s * sign, metal);
        sides.push(...lo(a), ...lo(b), ...hi(b), ...lo(a), ...hi(b), ...hi(a));
      }
    }
  }
  const top = geometry(front), bottom = geometry(rear), trim = geometry(sides);
  const centers = [[0,0], [900,-540], [1800,0]];
  const pieces = [
    ['rook',-2.5,-.5,1], ['pawn',-2.5,.5,0], ['king',2.5,.5,0], ['pawn',2.5,-.5,1],
    ['queen',-1.5,1.5,1], ['pawn',1.5,1.5,0], ['pawn',-.5,-1.5,0], ['rook',1.5,-1.5,1],
    ['pawn',2.5,-2.5,1], ['queen',2.5,-3.5,0], ['king',7.5,-3.5,1], ['pawn',7.5,-2.5,0],
    ['rook',4.5,-1.5,1], ['pawn',5.5,-4.5,1], ['pawn',6.5,-1.5,0], ['queen',3.5,-4.5,0],
    ['pawn',7.5,-.5,0], ['queen',7.5,.5,1], ['rook',12.5,-.5,1], ['pawn',12.5,.5,0],
    ['pawn',9.5,-1.5,1], ['king',11.5,1.5,0], ['pawn',8.5,1.5,0], ['rook',11.5,-1.5,0],
  ];
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  return t => {
    const enter = 1 - out(ramp(1.33, 1.99, t));
    const one = ease(3.96, 4.57, t), two = ease(6.78, 7.39, t);
    const fly = sin(one * PI) + sin(two * PI);
    const pull = ease(9.57, 10.90, t), turn = 1 - ease(9.58, 10.67, t);
    const yaw = 1 - 2 * one + 2 * two;
    const tx = 900 * (one + two), ty = -540 * (one - two);
    const eye = mix(1265 + 280 * fly + 1240 * enter + 20 * sin(3*t), 1240, pull) * 36 ** pull;
    const z0 = (150 - 106 * fly) * (1 - pull);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(loc.angles, (.19 * yaw + .09 * sin(3.1*t)) * turn,
      (.245 + .076 * cos(2.6*t) + .14 * fly) * turn,
      (.055*yaw + .035*sin(3.4*t) - .16*fly + .27*enter) * turn - .32*sin(PI*pull));
    gl.uniform2f(loc.travel, tx, ty);
    scalar('eye', eye);
    scalar('t', t);
    scalar('power', 1);
    gl.bindTexture(gl.TEXTURE_2D, markTex);
    draw(plane, 0, 0, 0, -z0, 2 * eye);
    if (t > 10.29) return screen;
    const opacity = 1 - ease(9.90, 10.29, t);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    scalar('power', opacity);
    const visible = pieces.filter(([,x,y]) => abs(180*x - tx) < eye*.69 && abs(180*y - ty) < eye*.48);
    for (const [, x, y] of visible) draw(plane, 3, x*180+12-tx, y*180+17-ty, 1-z0, 155);
    for (const [x,y] of centers) draw(plane, 4, x+21-tx, y+43-ty, 1-z0, 480);
    gl.depthMask(true);
    if (opacity === 1) gl.disable(gl.BLEND);
    for (const [key, x, y, white] of visible) {
      scalar('ivory', white);
      draw(men[key], 2, x*180-tx, y*180-ty, -z0, 180);
    }
    for (const [i, s] of shots.entries()) {
      const x = centers[i][0] - tx, y = centers[i][1] - ty;
      if (abs(x) > eye*.77 || abs(y) > eye*.59) continue;
      const age = t - s.flip;
      const lift = ease(-1.22,-.66,age) * (1-ease(1.42,1.98,age));
      const spin = PI * ease(-.23,.23,age);
      const z = 24 + 126 * lift + 68 * sin(spin) - z0;
      scalar('ivory', 0);
      draw(trim, 2, x, y, z, 1, spin);
      const live = Math.min(1.7, Math.max(0, age));
      if (age > -.2 && live !== s.last) {
        texture(update(i, live), s.b);
        s.last = live;
      }
      scalar('shine', mix(-.6, 1.97, ramp(-1.01,1.62,age)));
      gl.bindTexture(gl.TEXTURE_2D, s.a);
      draw(top, 1, x, y, z, 1, spin);
      gl.bindTexture(gl.TEXTURE_2D, s.b);
      draw(bottom, 1, x, y, z, 1, spin);
    }
    gl.disable(gl.BLEND);
    return screen;
  };
}
