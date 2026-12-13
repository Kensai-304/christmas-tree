// ============================================================
// 开场：圣诞老人驾雪橇绕树爬升到顶，炸成雪花，树随后亮起
// 雪橇造型取自 yanami-sec/christmas-snow-globe 的粒子模型，
// 这里把它烘成一张发光贴图来飞，小尺寸下更认得出是什么。
// ============================================================
import { createParticleSleighModels } from "./sleigh-art.js";

const TREE_H = 9.6;
const TREE_BOTTOM = -4.8;
const FLIGHT = 7.6;
const FORM = 3.8;
const PX_PER_UNIT = 640;      // 烘图分辨率
const LAYOUT = [
  ["lead-deer", 0.62],
  ["deer", 0.26],
  ["sleigh", 0.0],
];                             // 前进方向 = +x

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/* ---------- 绕树螺旋路线 ---------- */
function pathAt(p) {
  const t = clamp(p);
  const turns = 3.15;
  const angle = -Math.PI * 0.5 + t * turns * Math.PI * 2;
  const radius = 4.6 * Math.pow(1 - t, 0.92) + 0.24;
  return [
    Math.cos(angle) * radius,
    TREE_BOTTOM - 0.2 + t * (TREE_H + 0.5),
    Math.sin(angle) * radius,
  ];
}

/* ---------- 把粒子模型烘成一张贴图 ---------- */
function bakeTeamTexture(THREE) {
  const models = createParticleSleighModels();
  const minX = -0.45, maxX = 1.02, minY = -0.02, maxY = 0.72;
  const w = Math.round((maxX - minX) * PX_PER_UNIT);
  const h = Math.round((maxY - minY) * PX_PER_UNIT);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.globalCompositeOperation = "lighter";

  for (const [role, offset] of LAYOUT) {
    const points = models[role];
    if (!points) continue;
    for (const pt of points) {
      const cx = (pt.x + offset - minX) * PX_PER_UNIT;
      const cy = (maxY - pt.y) * PX_PER_UNIT;
      if (cx < -20 || cx > w + 20 || cy < -20 || cy > h + 20) continue;
      const r = Math.max(1.1, pt.size * PX_PER_UNIT * 0.62);
      const color = pt.color;
      const cr = (color >> 16) & 255;
      const cg = (color >> 8) & 255;
      const cb = color & 255;
      const a = clamp(pt.alpha) * 0.95;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
      grad.addColorStop(0.45, `rgba(${cr},${cg},${cb},${a * 0.5})`);
      grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { texture: tex, worldWidth: (maxX - minX), worldHeight: (maxY - minY) };
}

function softDot(THREE) {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,240,210,0.55)");
  g.addColorStop(1, "rgba(255,220,160,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- 主控 ---------- */
export function createSleighIntro(THREE, scene, options = {}) {
  const worldScale = options.worldScale || 2.6;
  const baked = bakeTeamTexture(THREE);

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: baked.texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  }));
  sprite.scale.set(baked.worldWidth * worldScale, baked.worldHeight * worldScale, 1);
  sprite.renderOrder = 4;
  scene.add(sprite);

  // 光点：尾迹与炸开的雪花共用一套
  const CAP = 900;
  const pos = new Float32Array(CAP * 3);
  const col = new Float32Array(CAP * 3);
  const siz = new Float32Array(CAP);
  const alp = new Float32Array(CAP);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aColor", new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aSize", new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alp, 1).setUsage(THREE.DynamicDrawUsage));
  const dot = softDot(THREE);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: dot }, uScale: { value: 1500 } },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      uniform float uScale;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 42.0);
        vColor = aColor;
        vAlpha = aAlpha;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
        if (a < 0.012) discard;
        gl_FragColor = vec4(vColor * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);

  const flakes = [];
  let t = 0;
  let phase = 0;
  let fade = 0;
  let spread = 1;
  let lifted = false;
  let last = pathAt(0);

  function addFlake(x, y, z, vx, vy, vz, size, life, color, alpha) {
    if (flakes.length >= CAP) flakes.shift();
    flakes.push({ x, y, z, vx, vy, vz, size, alpha, color, decay: 1 / Math.max(0.2, life) });
  }

  // 起飞那一刻脚下迸出的星尘
  function liftoffDust(x, y, z) {
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.2;
      addFlake(
        Math.cos(a) * r, y + Math.random() * 0.25, Math.sin(a) * r,
        Math.cos(a) * (0.6 + Math.random()), 0.5 + Math.random() * 0.9, Math.sin(a) * (0.6 + Math.random()),
        0.05 + Math.random() * 0.1,
        1.2 + Math.random() * 1.2,
        Math.random() < 0.4 ? [1.0, 0.94, 0.8] : [0.88, 0.95, 1.0],
        0.8
      );
    }
  }

  // 把光带里的每一粒都指派到一个沿螺旋线的落点，最后收成树
  function assignTargets() {
    for (const f of flakes) {
      const p = clamp((f.y - TREE_BOTTOM) / (TREE_H + 0.6) + (Math.random() - 0.5) * 0.12);
      const t = pathAt(p);
      const shrink = 0.16 + Math.random() * 0.22;
      f.tx = t[0] * shrink;
      f.ty = t[1];
      f.tz = t[2] * shrink;
    }
  }

  function updateFlakes(dt) {
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      const drag = Math.exp(-dt * 1.2);
      f.vx *= drag;
      f.vz *= drag;
      f.vy = f.vy * drag - dt * 0.35;
      f.alpha -= dt * f.decay;
      if (f.alpha <= 0.01) flakes.splice(i, 1);
    }
    const n = Math.min(flakes.length, CAP);
    for (let i = 0; i < n; i++) {
      const f = flakes[i];
      pos[i * 3] = f.x;
      pos[i * 3 + 1] = f.y;
      pos[i * 3 + 2] = f.z;
      col[i * 3] = f.color[0];
      col[i * 3 + 1] = f.color[1];
      col[i * 3 + 2] = f.color[2];
      siz[i] = f.size;
      alp[i] = clamp(f.alpha);
    }
    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
  }

  function update(dt) {
    if (phase === 2) {
      updateFlakes(dt);
      return fade;
    }
    t += dt;

    if (phase === 0) {
      if (!lifted) {
        lifted = true;
        liftoffDust(0, TREE_BOTTOM - 0.1, 0);
      }
      const p = clamp(t / FLIGHT);
      const eased = 1 - Math.pow(1 - p, 2.4);
      const [x, y, z] = pathAt(eased);
      const ahead = pathAt(clamp(eased + 0.01));
      const behind = pathAt(clamp(eased - 0.01));
      const dx = ahead[0] - behind[0];
      const dz = ahead[2] - behind[2];
      const heading = Math.atan2(dz, dx);

      sprite.position.set(x, y, z);
      const shrink = 1 - 0.22 * p;
      sprite.scale.set(baked.worldWidth * worldScale * shrink, baked.worldHeight * worldScale * shrink, 1);
      sprite.material.rotation = -Math.sin(heading) * 0.2;
      sprite.material.opacity = smooth(t / 0.5) * (1 - smooth((p - 0.958) / 0.042));

      const moved = Math.hypot(x - last[0], y - last[1], z - last[2]);
      if (moved > 0.02) {
        const spawn = 1 + Math.floor(p * 3);
        for (let k = 0; k < spawn; k++) {
          addFlake(
            x - Math.cos(heading) * 0.55, y + 0.1, z - Math.sin(heading) * 0.55,
            (Math.random() - 0.5) * 0.5, 0.1 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5,
            0.07 + Math.random() * 0.12, 0.9 + Math.random() * 0.7,
            Math.random() < 0.5 ? [1.0, 0.92, 0.72] : [0.85, 0.93, 1.0],
            0.9
          );
        }
        last = [x, y, z];
      }

      if (p >= 1) {
        phase = 1;
        t = 0;
        sprite.material.opacity = 0;
        assignTargets();
      }
    } else if (phase === 1) {
      const k = clamp(t / FORM);
      fade = smooth(k);
      spread = 1 - smooth(k);
      const pull = 1 - Math.pow(1 - k, 2.2);
      for (const f of flakes) {
        if (f.tx === undefined) continue;
        f.vx = f.vy = f.vz = 0;
        const ease = Math.min(1, (0.9 + pull * 4.2) * dt);
        f.x += (f.tx - f.x) * ease;
        f.y += (f.ty - f.y) * ease;
        f.z += (f.tz - f.z) * ease;
        f.alpha = Math.max(0.05, clamp(f.alpha) * (1 - 0.55 * k));
      }
      updateFlakes(dt);
      if (t >= FORM) {
        phase = 2;
        fade = 1;
        spread = 0;
      }
      return fade;
    }

    updateFlakes(dt);
    return fade;
  }

  window.__sleighDebug = () => ({
    phase,
    flakes: flakes.length,
    drawRange: geo.drawRange.count,
    sample: flakes[0] ? { x: +flakes[0].x.toFixed(2), y: +flakes[0].y.toFixed(2), size: +flakes[0].size.toFixed(3), alpha: +flakes[0].alpha.toFixed(2) } : null,
    uScale: mat.uniforms.uScale.value,
    pointsVisible: points.visible,
  });

  return {
    update,
    get fade() { return fade; },
    get spread() { return spread; },
    get done() { return phase === 2; },
  };
}
