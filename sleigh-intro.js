// ============================================================
// 开场：圣诞老人驾雪橇绕树一圈爬到顶，炸成雪花，树随后亮起
// 雪橇模型与渲染移植自 yanami-sec/christmas-snow-globe
// ============================================================
import { createParticleSleighModels, particleSleighLegs } from "./sleigh-art.js";
import { createSleighRenderer } from "./sleigh-render.js";

const TREE_H = 9.6;
const TREE_BOTTOM = -4.8;
const FLIGHT = 7.4;      // 爬升秒数
const BURST = 1.9;       // 炸开时长
const TRAIL_CAP = 420;
const BURST_CAP = 460;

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
  const radius = 4.35 * Math.pow(1 - t, 0.92) + 0.22;
  return [
    Math.cos(angle) * radius,
    TREE_BOTTOM - 0.15 + t * (TREE_H + 0.3),
    Math.sin(angle) * radius,
  ];
}

/* ---------- 四条腿的奔跑解算（移植自参考实现） ---------- */
const hindStride = [
  [0, .068, .069], [.12, .094, .028], [.17, .075, 0], [.27, -.002, 0], [.39, -.096, 0],
  [.49, -.111, .042], [.66, -.046, .106], [.85, .053, .089], [1, .068, .069],
];
const foreStride = [
  [0, -.066, .069], [.18, -.053, .107], [.36, .061, .096], [.46, .106, .043], [.52, .089, 0],
  [.64, .003, 0], [.79, -.089, 0], [.90, -.104, .041], [1, -.066, .069],
];
const bodyLift = [
  [0, .015], [.14, -.026], [.26, -.031], [.38, -.025], [.447, .020], [.54, -.028],
  [.68, -.033], [.79, -.022], [.90, .026], [1, .015],
];

function segment(keys, cycle) {
  let i = 0;
  while (cycle > keys[i + 1][0]) i++;
  return i;
}
function ease(from, to, cycle) {
  return smooth((cycle - from[0]) / (to[0] - from[0]));
}
const mix = (a, b, t) => a + (b - a) * t;

function createGallop() {
  const legs = particleSleighLegs.map((leg) => ({
    ...leg,
    upper: Math.hypot(leg.knee[0] - leg.hip[0], leg.knee[1] - leg.hip[1]),
    lower: Math.hypot(leg.hoof[0] - leg.knee[0], leg.hoof[1] - leg.knee[1]),
  }));
  const pose = { lift: 0, offsets: legs.map(() => [0, 0, 0, 0]) };
  return (cycles, moving) => {
    if (!moving) {
      pose.lift = 0;
      pose.offsets.forEach((o) => o.fill(0));
      return pose;
    }
    const cycle = cycles - Math.floor(cycles);
    const rise = segment(bodyLift, cycle);
    pose.lift = mix(bodyLift[rise][1], bodyLift[rise + 1][1], ease(bodyLift[rise], bodyLift[rise + 1], cycle));

    legs.forEach(({ hip, knee, hoof, fore, phase, upper, lower }, index) => {
      const progress = (cycle + phase) % 1;
      const stride = fore ? foreStride : hindStride;
      const i = segment(stride, progress);
      const from = stride[i];
      const to = stride[i + 1];
      const e = ease(from, to, progress);
      const dx = hoof[0] + mix(from[1], to[1], e) - hip[0];
      const dy = mix(from[2], to[2], e) - hip[1] - pose.lift;
      const goal = Math.hypot(dx, dy) || 1e-6;
      const reach = clamp(goal, Math.abs(upper - lower) + 0.003, upper + lower - 0.001);
      const ux = dx / goal;
      const uy = dy / goal;
      const axis = (upper * upper - lower * lower + reach * reach) / (2 * reach);
      const bend = Math.sqrt(Math.max(0, upper * upper - axis * axis)) * (fore ? 1 : -1);
      const o = pose.offsets[index];
      o[0] = hip[0] + ux * axis - uy * bend - knee[0];
      o[1] = hip[1] + uy * axis + ux * bend - knee[1];
      o[2] = hip[0] + ux * reach - hoof[0];
      o[3] = hip[1] + uy * reach - hoof[1];
    });
    return pose;
  };
}

/* ---------- 主控 ---------- */
export function createSleighIntro(THREE, scene, options = {}) {
  const pointScale = options.pointScale || 90;
  const modelSize = options.modelSize || 1.55;

  const group = new THREE.Group();
  group.renderOrder = 3;
  scene.add(group);

  // 雪橇自带一圈暖光，太小的时候靠这点光认出它在飞
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 128;
  {
    const g = glowCanvas.getContext("2d");
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,236,190,0.85)");
    grad.addColorStop(0.35, "rgba(255,200,120,0.35)");
    grad.addColorStop(1, "rgba(255,180,90,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: 0.42,
  }));
  glow.scale.setScalar(1.5);
  group.add(glow);
  const models = createParticleSleighModels();
  const draw = createSleighRenderer(THREE, group, models, pointScale, modelSize);

  const team = [
    { part: "lead-deer", lead: 0.055, lane: -1, step: 0.0, gallop: createGallop() },
    { part: "deer", lead: -0.032, lane: 1, step: 0.082, gallop: createGallop() },
    { part: "sleigh", lead: -0.105, lane: 0, step: 0 },
  ];

  const trail = [];
  const burst = [];
  let t = 0;
  let phase = 0;        // 0 飞行 1 炸开 2 结束
  let fade = 0;         // 树与场景的入场透明度
  let lastPos = pathAt(0);

  function spawnTrail(x, y, z, power) {
    trail.push({
      x, y, z,
      vx: (Math.random() - 0.5) * 0.5,
      vy: 0.15 + Math.random() * 0.35,
      vz: (Math.random() - 0.5) * 0.5,
      life: 1,
      decay: 0.9 + Math.random() * 0.8,
      size: 0.02 + Math.random() * 0.02,
      color: Math.random() < 0.55 ? 0xffffff : 0xffe6b0,
      alpha: 0.55 * power,
      spark: Math.random() < 0.3 ? 1 : 0,
      kind: 0,
    });
    if (trail.length > TRAIL_CAP) trail.shift();
  }

  function explode(x, y, z) {
    for (let i = 0; i < BURST_CAP; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 3.4;
      const kind = Math.random() < 0.18 ? 3 : Math.random() < 0.3 ? 1 : 0;
      burst.push({
        x, y, z,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.cos(phi) * speed * 0.85 + 0.4,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        life: 1,
        decay: 0.35 + Math.random() * 0.5,
        size: 0.03 + Math.random() * 0.05,
        color: kind === 3 ? 0xffe2a8 : Math.random() < 0.5 ? 0xffffff : 0xcfe8ff,
        alpha: 0.85,
        spark: Math.random() < 0.55 ? 1 : 0,
        kind,
      });
    }
  }

  function updateSnow(dt) {
    for (let i = trail.length - 1; i >= 0; i--) {
      const s = trail[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.alpha *= Math.exp(-dt * s.decay);
      if (s.alpha < 0.02) trail.splice(i, 1);
    }
    for (let i = burst.length - 1; i >= 0; i--) {
      const s = burst[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= Math.exp(-dt * 1.1);
      s.vy = s.vy * Math.exp(-dt * 1.1) - dt * 0.5;
      s.vz *= Math.exp(-dt * 1.1);
      s.alpha *= Math.exp(-dt * s.decay);
      if (s.alpha < 0.02) burst.splice(i, 1);
    }
  }

  function update(dt) {
    if (phase === 2) return fade;
    t += dt;

    if (phase === 0) {
      const p = clamp(t / FLIGHT);
      const peak = 1 - Math.pow(1 - p, 3);
      for (const member of team) {
        const mp = clamp(peak + member.lead);
        const [x, y, z] = pathAt(mp);
        const ahead = pathAt(clamp(mp + 0.012));
        const behind = pathAt(clamp(mp - 0.012));
        let dx = ahead[0] - behind[0];
        const dy = ahead[1] - behind[1];
        let dz = ahead[2] - behind[2];
        const heading = Math.atan2(dz, dx);
        const lateral = member.lane * Math.min(0.42, Math.hypot(x, z) * 0.16);
        member.x = x - Math.sin(heading) * lateral;
        member.y = y;
        member.z = z + Math.cos(heading) * lateral;
        member.heading = heading;
        member.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.14, 0.2);
        member.scale = 1 - 0.24 * mp;
        member.opacity = smooth(t / 0.6) * (1 - smooth((p - 0.965) / 0.035));
        if (member.gallop) member.run = member.gallop(t * 1.9 + member.step, true);
      }

      const lead = team[2];
      glow.position.set(lead.x, lead.y + 0.15, lead.z);
      glow.material.opacity = 0.42 * lead.opacity;
      const moved = Math.hypot(lead.x - lastPos[0], lead.y - lastPos[1], lead.z - lastPos[2]);
      if (moved > 0.02) {
        spawnTrail(lead.x, lead.y + 0.1, lead.z, 1);
        spawnTrail(lead.x, lead.y + 0.1, lead.z, 1);
        lastPos = [lead.x, lead.y, lead.z];
      }

      if (p >= 1) {
        phase = 1;
        t = 0;
        explode(0, TREE_BOTTOM + TREE_H + 0.1, 0);
        team.forEach((m) => { m.opacity = 0; });
      }
    } else if (phase === 1) {
      fade = smooth(t / BURST);
      if (t >= BURST) { phase = 2; fade = 1; }
    }

    updateSnow(dt);
    const snowAll = trail.concat(burst);
    draw(team.map((m) => ({ ...m, opacity: m.opacity || 0 })), t, snowAll);
    return fade;
  }

  return {
    update,
    get fade() { return fade; },
    get done() { return phase === 2; },
  };
}
