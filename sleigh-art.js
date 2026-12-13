// 移植自 yanami-sec/christmas-snow-globe（MIT 未标注，原作者 yanami-sec）

  const TAU = Math.PI * 2;
  const goldenAngle = 2.399963229728653;
  const ivory = [0xfffbef, 0xffeed7, 0xdff7ff];
  const honey = [0xffebbb, 0xffcb82, 0xee9c52];
  const copper = [0xffd6a8, 0xdf9b64, 0xba724a, 0x9d5640];
  const ruby = [0xffa49a, 0xff677b, 0xee4868, 0xb63858];
  const velvet = [0xf6878c, 0xdc4b67, 0xa73653, 0x783b55];
  const skin = [0xffdfbf, 0xffc79e, 0xe9a080];
  const legs = [
    {hip:[-.146,.235], knee:[-.158,.124], hoof:[-.162,0], fore:false, phase:0},
    {hip:[-.146,.235], knee:[-.150,.124], hoof:[-.152,0], fore:false, phase:.06},
    {hip:[.086,.246], knee:[.090,.128], hoof:[.098,0], fore:true, phase:0},
    {hip:[.086,.246], knee:[.103,.128], hoof:[.103,0], fore:true, phase:.06}
  ];

  function createModels() {
    let seed = 67121;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    function grain(model, x, y, z, palette, size, alpha = .87, swing = 0, phase = 0, leg) {
      const color = palette[Math.floor(random() * palette.length)];
      const particle = {x, y, z, size: size * (.85 + .30 * random()),
        color, alpha: alpha * (.72 + .28 * random()), swing, phase};
      if (leg !== undefined) particle.leg = leg;
      model.push(particle);
    }

    // A Fibonacci shell covers every side; the slight inward jitter keeps the
    // grain visible within the form as well as on its silhouette.
    function shell(model, center, radii, count, palette, size, swing = 0, phase = 0, leg) {
      const [cx, cy, cz] = center;
      const [rx, ry, rz] = radii;
      const offset = random() * TAU;
      for (let i = 0; i < count; i++) {
        const vertical = 1 - 2 * (i + .5) / count;
        const turn = offset + i * goldenAngle;
        const depth = Math.sqrt(1 - vertical * vertical) * (.83 + .17 * random());
        grain(model, cx + Math.cos(turn) * depth * rx, cy + vertical * ry,
          cz + Math.sin(turn) * depth * rz, palette, size, .91, swing, phase, leg);
      }
    }

    function filament(model, points, palette, size, spacing) {
      let walked = 0;
      let next = 0;
      for (let i = 1; i < points.length; i++) {
        const [x, y, z] = points[i - 1];
        const [u, v, w] = points[i];
        const span = Math.hypot(u - x, v - y, w - z);
        if (span < .0001) continue;
        while (next <= walked + span) {
          const t = (next - walked) / span;
          grain(model, x + (u - x) * t, y + (v - y) * t, z + (w - z) * t,
            palette, size);
          next += spacing;
        }
        walked += span;
      }
    }

    // A ring basis perpendicular to the limb gives each tapered segment
    // actual thickness from the side, front and back.
    function tube(model, start, end, radius, tipRadius, rows, around, palette, size, phase = 0, leg) {
      const [ax, ay, az, beginSwing = 0] = start;
      const [bx, by, bz, endSwing = 0] = end;
      const dx = bx - ax, dy = by - ay, dz = bz - az;
      const length = Math.hypot(dx, dy, dz);
      const horizontal = Math.hypot(dx, dz);
      const ux = horizontal > .0001 ? dz / horizontal : 1;
      const uz = horizontal > .0001 ? -dx / horizontal : 0;
      const vx = dy * uz / length, vy = (dz * ux - dx * uz) / length, vz = -dy * ux / length;
      for (let row = 0; row < rows; row++) {
        const t = row / (rows - 1), r = radius + (tipRadius - radius) * t;
        const swing = beginSwing + (endSwing - beginSwing) * t;
        for (let i = 0; i < around; i++) {
          const a = (i + .5 * (row % 2)) * TAU / around;
          const c = Math.cos(a) * r, s = Math.sin(a) * r;
          const y = ay + dy * t + vy * s;
          grain(model, ax + dx * t + ux * c + vx * s, leg === undefined ? y : Math.max(0, y),
            az + dz * t + uz * c + vz * s, palette, size, .90, swing, phase, leg);
        }
      }
    }

    function makeSleigh() {
      const model = [];
      const rimHeight = x => .197 + .104 * Math.pow(Math.abs(x) / .36, 2.9);
      const halfWidth = x => .158 * Math.sqrt(Math.max(.21, 1 - Math.pow(x / .369, 4)));
      for (let row = 0; row < 13; row++) {
        const x = -.344 + row * (.676 / 12);
        const width = halfWidth(x);
        for (let i = 0; i < 10; i++) {
          const a = (i + (row % 2) * .24) * Math.PI / 9.25;
          grain(model, x + (random() - .5) * .016,
            rimHeight(x) - .091 * Math.sin(a), Math.cos(a) * width,
            velvet, .028, .89);
        }
      }

      for (const side of [-1, 1]) {
        const edge = [];
        for (let i = 0; i <= 18; i++) {
          const x = -.354 + .714 * i / 18;
          edge.push([x, rimHeight(x), side * halfWidth(x)]);
        }
        filament(model, edge, honey, .028, .026);
        const flourish = [[-.290,.041],[-.224,.054],[-.150,.040],[-.074,.030],
          [0,.052],[.074,.030],[.150,.040],[.224,.054],[.290,.041]];
        const sideTrim = flourish.map(([x, depth]) => [
          x, rimHeight(x)-depth, side*halfWidth(x)*Math.sqrt(1-(depth/.091)**2)
        ]);
        filament(model,sideTrim,[0xffe9b2,0xe19a5c],.020,.024);
        const [studX,studY,studZ] = sideTrim[4];
        grain(model,studX,studY,studZ,ivory,.030,.95);

        const z = side * .135;
        filament(model, [[-.356,.029,z],[-.315,.008,z],[-.233,0,z],[-.042,0,z],
          [.207,0,z],[.300,.009,z],[.361,.034,z],[.372,.072,z],[.346,.100,z],[.317,.085,z]],
          honey, .029, .025);
        filament(model, [[-.214,.119,side*.112],[-.185,.067,z],[-.156,.003,z]],
          honey, .023, .023);
        filament(model, [[.132,.113,side*.112],[.099,.062,z],[.092,.003,z]],
          honey, .023, .023);
        grain(model,.356,.074,z,ivory,.030,.95);
      }
      for (const x of [-.156,.092]) {
        filament(model,[[x,.034,-.130],[x,.057,0],[x,.034,.130]],
          [0xd98752,0xfbc586],.021,.027);
      }

      // The parcel sack, coat, head and whiskers overlap as separate volumes.
      shell(model, [-.235,.298,-.041], [.095,.115,.105], 57, [0xd289b3,0xb66d97,0x96557e], .024);
      const parcelCenter = [-.247,.325,.082];
      const parcelRadii = [.053,.055,.052];
      const paper = [0x95c9dc,0x8ba8ca,0xd0dce9];
      for (let axis = 0; axis < 3; axis++) {
        for (const side of [-1, 1]) {
          for (const row of [-.68,0,.68]) {
            for (const col of [-.58,.58]) {
              const facePoint = parcelCenter.slice();
              facePoint[axis] += parcelRadii[axis]*side;
              facePoint[(axis+1)%3] += parcelRadii[(axis+1)%3]*row;
              facePoint[(axis+2)%3] += parcelRadii[(axis+2)%3]*col;
              grain(model,...facePoint,paper,.021);
            }
          }
        }
      }
      const [giftX,giftY,giftZ] = parcelCenter;
      const giftTop = giftY+parcelRadii[1]+.002;
      filament(model,[[giftX,giftY,giftZ-.054],[giftX,giftTop,giftZ-.054],[giftX,giftTop,giftZ+.054],
        [giftX,giftY,giftZ+.054]],honey,.022,.025);
      filament(model,[[giftX-.049,giftTop,giftZ],[giftX+.049,giftTop,giftZ]],ivory,.021,.023);

      shell(model, [-.095,.323,0], [.122,.110,.112], 70, ruby, .028);
      shell(model, [-.058,.454,0], [.074,.062,.062], 49, skin, .025);
      shell(model, [-.009,.418,0], [.052,.061,.066], 53, ivory, .025);
      for (const side of [-1, 1]) {
        tube(model, [-.024,.366,side*.074],[.120,.338,side*.097],.038,.026,4,5,ruby,.025);
        shell(model, [.125,.341,side*.101], [.030,.028,.029], 10, ivory, .023);
        filament(model,[[.125,.341,side*.101],[.170,.324,side*.111],[.225,.306,side*.109],
          [.281,.309,side*.096],[.325,.318,side*.083]],honey,.019,.020);
        filament(model,[[.015,.443,side*.050],[.031,.426,side*.044],[.029,.400,side*.026],
          [.008,.374,side*.013]],ivory,.023,.024);
        grain(model, .001,.471,side*.049,[0x754959],.030,.87);
      }
      shell(model, [.017,.455,0], [.020,.017,.018], 8, skin, .022);

      const brim = [];
      for (let i = 0; i <= 25; i++) {
        const a = i * TAU / 25;
        brim.push([-.070 + Math.cos(a) * .080, .507 + Math.cos(a) * .011, Math.sin(a) * .071]);
      }
      filament(model, brim, ivory, .027, .020);
      tube(model, [-.072,.508,0],[-.138,.594,0],.076,.030,6,10,ruby,.026);
      tube(model, [-.138,.594,0],[-.219,.579,0],.032,.007,4,7,ruby,.025);
      shell(model, [-.222,.579,0], [.023,.024,.025], 11, ivory, .023);
      return model;
    }

    function makeDeer(lead) {
      const model = [];
      shell(model, [-.048,.280,0], [.179,.083,.086], 93, copper, .025);
      shell(model, [.082,.294,0], [.077,.096,.073], 42, copper, .026);
      tube(model, [.089,.304,0],[.151,.412,0],.059,.040,6,6,copper,.025);
      shell(model, [.170,.426,0], [.061,.047,.049], 42, honey, .023);
      shell(model, [.225,.415,0], [.065,.030,.032], 32, copper, .022);
      tube(model, [-.211,.302,0],[-.271,.359,0],.029,.006,4,5,honey,.022);
      shell(model, [.283,.417,0], [.018,.021,.025], lead ? 10 : 7,
        lead ? [0xff667e,0xff997e,0xffe0ad] : [0xb16f57,0xd59a79], lead ? .026 : .021);

      for (const [index, {hip, knee, hoof, phase}] of legs.entries()) {
        const near = index % 2 === 1;
        const z = near ? .056 : -.056;
        const palette = near ? honey : copper;
        const radians = phase * TAU;
        tube(model, [...hip,z,0],[...knee,z,.5],.029,.017,4,4,palette,.021,radians,index);
        tube(model, [...knee,z,.5],[...hoof,z,1],.017,.011,3,4,palette,.020,radians,index);
        shell(model, [hoof[0]+.008,.014,z],[.018,.014,.016],6,near?ivory:honey,.022,1,radians,index);
        grain(model,hoof[0],0,z,ivory,.026,.98,1,radians,index);
      }

      for (const side of [-1, 1]) {
        tube(model, [.153,.456,side*.028],[.106,.472,side*.081],.027,.006,4,4,honey,.022);
        const antler = [0xfff4d4,0xffdf9c,0xeeb671];
        const root = [.151,.461,side*.033];
        const elbow = [.130,.506,side*.061];
        const shoulder = [.106,.553,side*.085];
        const tip = [.091,.581,side*.110];
        filament(model,[root,elbow,shoulder,tip],antler,.022,.016);
        const backTip = [.081,.555,side*.124];
        const forwardTip = [.136,.589,side*.103];
        filament(model,[elbow,[.113,.529,side*.106],backTip],antler,.021,.015);
        filament(model,[shoulder,[.135,.570,side*.096],forwardTip],antler,.021,.015);
        grain(model,...backTip,honey,.027,.95);
        grain(model,...forwardTip,ivory,.027,.95);
        grain(model, tip[0],tip[1],tip[2],ivory,.030,.94);
        grain(model,.195,.440,side*.044,[0x89513c],.027,.90);
        filament(model,[[.159,.442,side*.051],[.182,.414,side*.049],[.222,.398,side*.036],
          [.258,.407,side*.025]],velvet,.020,.018);
        grain(model,.185,.414,side*.052,honey,.028,.96);
        grain(model,.248,.432,side*.029,ivory,.021,.92);
      }
      const harness = [];
      for (let i = 0; i <= 18; i++) {
        const a = i * TAU / 18;
        harness.push([.110 + Math.cos(a) * .024,.353 + Math.cos(a) * .055,Math.sin(a) * .063]);
      }
      filament(model,harness,ruby,.026,.019);
      shell(model,[.070,.310,0],[.020,.024,.047],9,honey,.023);
      return model;
    }

    return {sleigh:makeSleigh(), deer:makeDeer(false), 'lead-deer':makeDeer(true)};
  }

  export const particleSleighLegs = legs;
export const createParticleSleighModels = createModels;
