/* ==========================================================================
   模块 04-A · 时间轴实验室
   --------------------------------------------------------------------------
   三个情景共用一条“时间轴 ⇄ 3D 运动 ⇄ h-t 图象”的联动链路：
   1. 10 m 跳水：h = 10 − ½gt²
   2. 烟花升空：h = v₀t − ½gt²（在顶点绽放）
   3. 汽车刹车：s = v₀t − ½at²（速度降为 0 时停止）
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const THREE = global.THREE;

  const G = 9.8;
  const DIVE_HEIGHT = 10;
  const FIREWORK_V0 = 18;
  const BRAKE_V0 = 20;
  const BRAKE_A = 6;
  const BRAKE_X_SCALE = 0.55;

  const FIREWORK_PEAK = (FIREWORK_V0 * FIREWORK_V0) / (2 * G);
  const BRAKE_DISTANCE = (BRAKE_V0 * BRAKE_V0) / (2 * BRAKE_A);

  const SCENARIOS = {
    dive: {
      key: 'dive',
      title: '10 m 跳台',
      hudLabel: '离水面高度 h',
      unitChip: 'g = 9.8 m/s²',
      chartTitle: '高度—时间图像 h-t',
      yAxisLabel: 'h / m',
      desc: '运动员从 10 m 跳台自由下落，h-t 图像是一条开口向下的抛物线。',
      problem: '<p>运动员从 10 m 跳台由静止下落，忽略空气阻力，重力加速度取 9.8 m/s²。设下落时间为 $t$ s，离水面高度为 $h$ m，写出 $h$ 关于 $t$ 的函数关系，并求入水时间。</p><p class="problem-task">实验：拖动时间轴，把 $h-t$ 图像上的点与 3D 运动员位置对应起来。</p>',
      total: Math.sqrt((2 * DIVE_HEIGHT) / G),
      peak: DIVE_HEIGHT,
      totalLabel: '总时长',
      peakLabel: '最大高度',
      height(t) {
        return DIVE_HEIGHT - 0.5 * G * t * t;
      },
      speed(t) {
        return G * t;
      },
      state(t) {
        if (t <= 0.02) return '准备起跳';
        if (t >= this.total - 0.02) return '入水';
        return '自由下落';
      },
      formula: String.raw`h=10-\frac{1}{2}gt^{2}=10-4.9t^{2}`,
      camera: [13.8, 10.2, 19.4],
      target: [1.4, 5.9, 0]
    },
    firework: {
      key: 'firework',
      title: '烟花升空',
      hudLabel: '离地高度 h',
      unitChip: 'g = 9.8 m/s²',
      chartTitle: '高度—时间图像 h-t',
      yAxisLabel: 'h / m',
      desc: '烟花以 18 m/s 竖直升空，h-t 图象的最高点就是绽放时刻。',
      problem: '<p>烟花以 18 m/s 的初速度从地面竖直上升，忽略空气阻力，重力加速度取 9.8 m/s²。设上升时间为 $t$ s，离地高度为 $h$ m，写出 $h$ 关于 $t$ 的函数关系，并求最大高度和滞空时间。</p><p class="problem-task">实验：拖动时间轴，把 $h-t$ 图像的最高点与 3D 烟花绽放时刻对应起来。</p>',
      total: FIREWORK_V0 / G,
      peak: FIREWORK_PEAK,
      totalLabel: '上升时长',
      peakLabel: '绽放高度',
      height(t) {
        return FIREWORK_V0 * t - 0.5 * G * t * t;
      },
      speed(t) {
        return Math.max(0, FIREWORK_V0 - G * t);
      },
      state(t) {
        if (t <= 0.02) return '待发射';
        if (t >= this.total - 0.02) return '顶点绽放';
        return t < this.total * 0.55 ? '加速升空' : '接近顶点';
      },
      formula: String.raw`h=v_0t-\frac{1}{2}gt^{2}=18t-4.9t^{2}`,
      camera: [16.5, 13.4, 24.5],
      target: [0, 11.2, 0]
    },
    brake: {
      key: 'brake',
      title: '汽车刹车',
      hudLabel: '刹车位移 s',
      unitChip: 'a = 6.0 m/s²',
      chartTitle: '位移—时间图像 s-t',
      yAxisLabel: 's / m',
      desc: '汽车以 20 m/s 行驶，以 6 m/s² 匀减速刹车；s-t 图象的顶点对应车辆停止。',
      problem: '<p>汽车以 20 m/s 的速度行驶，刹车后以 6 m/s² 的加速度匀减速。设刹车时间为 $t$ s，位移为 $s$ m，写出 $s$ 关于 $t$ 的函数关系，并求停车时间和刹车距离。</p><p class="problem-task">实验：拖动时间轴，把 $s-t$ 图像与 3D 汽车的停止位置对应起来。</p>',
      total: BRAKE_V0 / BRAKE_A,
      peak: BRAKE_DISTANCE,
      totalLabel: '刹车总时长',
      peakLabel: '刹车距离',
      height(t) {
        return BRAKE_V0 * t - 0.5 * BRAKE_A * t * t;
      },
      speed(t) {
        return Math.max(0, BRAKE_V0 - BRAKE_A * t);
      },
      state(t) {
        if (t <= 0.02) return '开始制动';
        if (t >= this.total - 0.02) return '车辆停止';
        return '匀减速中';
      },
      formula: String.raw`s=v_0t-\frac{1}{2}at^{2}=20t-3t^{2}`,
      camera: [12.6, 7.2, 19.6],
      target: [9.0, 1.4, 0]
    }
  };

  const state = {
    initialized: false,
    scenario: 'dive',
    config: SCENARIOS.dive,
    time: 0,
    playing: false,
    chartCtx: null,
    chartWidth: 0,
    chartHeight: 0,
    burstFired: false,
    burstLife: 0,
    burstVelocities: null,
    clock: 0
  };

  const dom = {};
  let stage;
  let groups = {};
  const rigs = {};

  /* ============================ 小工具 ============================ */

  function createDynamicLine(maxPoints, color, opacity) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(maxPoints * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false
    });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    return {
      line,
      geometry,
      positions,
      maxPoints,
      setPoints(points) {
        const count = Math.min(points.length, this.maxPoints);
        for (let i = 0; i < count; i += 1) {
          this.positions[i * 3] = points[i].x;
          this.positions[i * 3 + 1] = points[i].y;
          this.positions[i * 3 + 2] = points[i].z;
        }
        this.geometry.attributes.position.needsUpdate = true;
        this.geometry.setDrawRange(0, count);
        this.line.visible = count > 1;
      }
    };
  }

  function label(text, worldHeight, color) {
    return Q.makeLabelSprite(text, {
      worldHeight,
      color: color || '#cde9e6',
      bg: 'rgba(6,16,23,0.55)',
      border: 'rgba(155,187,207,0.1)',
      font: '500 38px "Segoe UI", "Microsoft YaHei", sans-serif',
      paddingX: 15,
      paddingY: 8,
      height: 58
    });
  }

  /* ============================ 跳水场景 ============================ */

  function buildDiveScene() {
    const group = new THREE.Group();

    // 泳池水体和池底
    const poolBase = new THREE.Mesh(
      new THREE.BoxGeometry(13.5, 0.4, 11.5),
      new THREE.MeshStandardMaterial({ color: 0x051820, roughness: 0.9, metalness: 0.05 })
    );
    poolBase.position.set(1.2, -0.22, 0);
    poolBase.receiveShadow = true;
    group.add(poolBase);

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(13.1, 11.1),
      new THREE.MeshStandardMaterial({
        color: 0x0c6274,
        emissive: 0x05262e,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.78,
        roughness: 0.18,
        metalness: 0.5,
        side: THREE.DoubleSide
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(1.2, 0, 0);
    water.receiveShadow = true;
    group.add(water);

    // 泳道线
    [-3.2, -1.05, 1.05, 3.2].forEach(function (z) {
      const lane = new THREE.Mesh(
        new THREE.BoxGeometry(12.5, 0.018, 0.045),
        new THREE.MeshBasicMaterial({ color: 0x53d9d0, transparent: true, opacity: 0.18 })
      );
      lane.position.set(1.2, 0.015, z);
      group.add(lane);
    });

    // 跳台支柱
    const concrete = new THREE.MeshStandardMaterial({ color: 0x324b54, roughness: 0.82, metalness: 0.06 });
    [-0.9, 1.1].forEach(function (x) {
      [-0.72, 0.72].forEach(function (z) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.23, 10, 0.23), concrete);
        pillar.position.set(x - 0.55, 5, z);
        group.add(pillar);
      });
    });

    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.24, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x6c8e93, roughness: 0.56, metalness: 0.18 })
    );
    platform.position.set(-0.32, 10.02, 0);
    platform.receiveShadow = true;
    group.add(platform);

    const platformEdge = new THREE.Mesh(
      new THREE.BoxGeometry(3.28, 0.05, 2.22),
      new THREE.MeshStandardMaterial({
        color: 0x3ee0c6,
        emissive: 0x1a796c,
        emissiveIntensity: 0.3,
        roughness: 0.45
      })
    );
    platformEdge.position.set(-0.32, 10.17, 0);
    group.add(platformEdge);

    // 后方护栏
    const railMat = new THREE.MeshStandardMaterial({ color: 0x7d9ca2, roughness: 0.45, metalness: 0.4 });
    [-1.8, -1.1, -0.4].forEach(function (x) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8), railMat);
      post.position.set(x, 10.6, -1.02);
      group.add(post);
    });
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.45, 8), railMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-1.1, 11, -1.02);
    group.add(rail);
    const railLow = rail.clone();
    railLow.position.y = 10.7;
    group.add(railLow);

    // 10 m 高度标尺
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 10.2, 8),
      new THREE.MeshBasicMaterial({ color: 0x7c9ba4, transparent: true, opacity: 0.55 })
    );
    pole.position.set(-2.25, 5.1, -1.5);
    group.add(pole);
    const tickPoints = [];
    for (let y = 0; y <= 10; y += 2) {
      tickPoints.push(new THREE.Vector3(-2.38, y, -1.5), new THREE.Vector3(-2.12, y, -1.5));
    }
    group.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(tickPoints),
      new THREE.LineBasicMaterial({ color: 0x8fb5b6, transparent: true, opacity: 0.4 })
    ));
    const heightLabel = label('10 m', 0.56, '#d5fffa');
    heightLabel.position.set(-2.25, 10.55, -1.5);
    group.add(heightLabel);

    // 运动路径（幽灵虚线）
    const ghostPoints = [];
    for (let i = 0; i <= 42; i += 1) {
      const t = (SCENARIOS.dive.total * i) / 42;
      ghostPoints.push(new THREE.Vector3(
        0.6 + 0.95 * t,
        SCENARIOS.dive.height(t),
        0
      ));
    }
    group.add(Q.makeDashedLine(ghostPoints, 0xffc857, 0.28, 0.09, 0.1));

    const trail = createDynamicLine(70, 0xffc857, 0.86);
    group.add(trail.line);

    // 入水涟漪
    const splash = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.42, 40),
      new THREE.MeshBasicMaterial({
        color: 0x9bfff0,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    splash.rotation.x = -Math.PI / 2;
    splash.position.set(0.6 + 0.95 * SCENARIOS.dive.total, 0.025, 0);
    splash.visible = false;
    group.add(splash);

    // 运动员
    const diver = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc78d63, roughness: 0.7 });
    const suitMat = new THREE.MeshStandardMaterial({
      color: 0x2fd4c0,
      emissive: 0x0f6f63,
      emissiveIntensity: 0.35,
      roughness: 0.45
    });
    [-0.08, 0.08].forEach(function (x) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.46, 8), skinMat);
      leg.position.set(x, 0.24, 0);
      diver.add(leg);
    });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.14, 0.46, 10), suitMat);
    torso.position.y = 0.68;
    diver.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skinMat);
    head.position.y = 1.02;
    diver.add(head);
    [-0.17, 0.17].forEach(function (x) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.4, 8), skinMat);
      arm.position.set(x, 0.7, 0);
      arm.rotation.z = x > 0 ? -0.5 : 0.5;
      diver.add(arm);
    });
    const diverGlow = Q.makeGlowSprite(0x53ffe4, 1.05, 0.34);
    diverGlow.position.y = 0.7;
    diver.add(diverGlow);
    diver.scale.setScalar(1.35);
    diver.position.set(0.6, DIVE_HEIGHT, 0);
    group.add(diver);

    Q.setShadows(group, { cast: true, minY: 0.06 });
    stage.scene.add(group);
    groups.dive = group;
    rigs.dive = { diver, trail, splash };
  }

  /* ============================ 烟花场景 ============================ */

  function buildFireworkScene() {
    const group = new THREE.Group();

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 48),
      new THREE.MeshStandardMaterial({ color: 0x0a2730, roughness: 0.9, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.03;
    ground.receiveShadow = true;
    group.add(ground);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.68, 0.16, 18),
      new THREE.MeshStandardMaterial({ color: 0x28454d, roughness: 0.6, metalness: 0.35 })
    );
    pad.position.y = 0.08;
    pad.receiveShadow = true;
    group.add(pad);

    const padContact = Q.makeContactShadow(1.5, 1.5, 0.32);
    padContact.position.set(0, 0.006, 0);
    group.add(padContact);

    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.018, 6, 36),
      new THREE.MeshBasicMaterial({
        color: 0xffc857,
        transparent: true,
        opacity: 0.6
      })
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.17;
    group.add(padRing);

    // 星点背景
    const starCount = 220;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const radius = 18 + Math.random() * 22;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.55;
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = 3 + radius * Math.cos(phi) * 0.55;
      starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xbfe7f2,
      size: 0.09,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })));

    // 高度参考线
    const guide = Q.makeDashedLine(
      [new THREE.Vector3(0, 0.2, -0.8), new THREE.Vector3(0, FIREWORK_PEAK, -0.8)],
      0x7adbd0,
      0.24,
      0.15,
      0.14
    );
    group.add(guide);
    [5, 10, 15].forEach(function (y) {
      const tick = Q.makeLine(
        [new THREE.Vector3(-0.18, y, -0.8), new THREE.Vector3(0.18, y, -0.8)],
        0x8db8b8,
        0.42
      );
      group.add(tick);
      const tickLabel = label(`${y} m`, 0.4, '#9fc7c6');
      tickLabel.position.set(0.72, y, -0.8);
      group.add(tickLabel);
    });

    // 火箭
    const rocket = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.09, 0.62, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffd48c,
        emissive: 0xa85b14,
        emissiveIntensity: 0.42,
        roughness: 0.4,
        metalness: 0.28
      })
    );
    body.position.y = 0.38;
    rocket.add(body);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.077, 0.2, 12),
      new THREE.MeshStandardMaterial({
        color: 0x3ee0c6,
        emissive: 0x1a7e70,
        emissiveIntensity: 0.55,
        roughness: 0.35
      })
    );
    nose.position.y = 0.79;
    rocket.add(nose);

    for (let i = 0; i < 3; i += 1) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.02, 0.22, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x2a575e, roughness: 0.5, metalness: 0.4 })
      );
      fin.position.set(
        Math.cos((i / 3) * Math.PI * 2) * 0.1,
        0.17,
        Math.sin((i / 3) * Math.PI * 2) * 0.1
      );
      fin.rotation.y = -(i / 3) * Math.PI * 2;
      rocket.add(fin);
    }

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.5, 10),
      new THREE.MeshBasicMaterial({
        color: 0xffb45e,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    flame.position.y = -0.16;
    flame.rotation.z = Math.PI;
    rocket.add(flame);

    const rocketGlow = Q.makeGlowSprite(0xffb34d, 0.9, 0.35);
    rocketGlow.position.y = 0.35;
    rocket.add(rocketGlow);
    rocket.scale.setScalar(1.25);
    rocket.position.y = 0;
    group.add(rocket);

    const trail = createDynamicLine(80, 0xffc857, 0.85);
    group.add(trail.line);

    // 绽放粒子
    const burstCount = 180;
    const burstPositions = new Float32Array(burstCount * 3);
    const burstColors = new Float32Array(burstCount * 3);
    const palette = [
      new THREE.Color(0x3ee0c6),
      new THREE.Color(0xffc857),
      new THREE.Color(0xff7c7c),
      new THREE.Color(0x6cc9ff)
    ];
    for (let i = 0; i < burstCount; i += 1) {
      const color = palette[i % palette.length];
      burstColors[i * 3] = color.r;
      burstColors[i * 3 + 1] = color.g;
      burstColors[i * 3 + 2] = color.b;
    }
    const burstGeometry = new THREE.BufferGeometry();
    burstGeometry.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
    burstGeometry.setAttribute('color', new THREE.BufferAttribute(burstColors, 3));
    const burstMaterial = new THREE.PointsMaterial({
      size: 0.2,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    const burstPoints = new THREE.Points(burstGeometry, burstMaterial);
    burstPoints.frustumCulled = false;
    const burstGroup = new THREE.Group();
    burstGroup.position.y = FIREWORK_PEAK;
    burstGroup.add(burstPoints);
    const burstGlow = Q.makeGlowSprite(0xffe0a1, 2.8, 0.8);
    burstGroup.add(burstGlow);
    burstGroup.visible = false;
    group.add(burstGroup);

    Q.setShadows(group, { cast: true, minY: 0.02 });
    stage.scene.add(group);
    groups.firework = group;
    rigs.firework = {
      rocket,
      flame,
      trail,
      burstGroup,
      burstPoints,
      burstGeometry,
      burstMaterial,
      burstGlow,
      burstPositions
    };
  }

  /* ============================ 刹车场景 ============================ */

  function buildBrakeScene() {
    const group = new THREE.Group();
    const worldEnd = BRAKE_DISTANCE * BRAKE_X_SCALE;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 20),
      new THREE.MeshStandardMaterial({ color: 0x0a1c22, roughness: 0.98, metalness: 0.02 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(7.5, -0.12, 0);
    ground.receiveShadow = true;
    group.add(ground);

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.1, 6.6),
      new THREE.MeshStandardMaterial({ color: 0x22343a, roughness: 0.94, metalness: 0.03 })
    );
    road.position.set(worldEnd / 2 - 0.5, -0.03, 0);
    road.receiveShadow = true;
    group.add(road);

    // 车道边线
    [-3.18, 3.18].forEach(function (z) {
      const line = Q.makeLine(
        [new THREE.Vector3(-2.2, 0.025, z), new THREE.Vector3(worldEnd + 4, 0.025, z)],
        0x7eaaa9,
        0.32
      );
      group.add(line);
    });

    // 中央虚线
    const dashPoints = [];
    for (let x = -2.2; x < worldEnd + 4; x += 1.4) {
      dashPoints.push(new THREE.Vector3(x, 0.028, 0));
      dashPoints.push(new THREE.Vector3(x + 0.68, 0.028, 0));
    }
    group.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(dashPoints),
      new THREE.LineBasicMaterial({ color: 0xd6e9e5, transparent: true, opacity: 0.2, depthWrite: false })
    ));

    // 路侧灯柱，补充纵深与速度感
    const postMat = new THREE.MeshStandardMaterial({ color: 0x3d565b, roughness: 0.55, metalness: 0.4 });
    for (let x = 1.4; x < worldEnd + 2; x += 4.2) {
      [-3.9, 3.9].forEach(function (z) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.82, 8), postMat);
        post.position.set(x, 0.4, z);
        group.add(post);
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.045, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xffd697, transparent: true, opacity: 0.82 })
        );
        lamp.position.set(x, 0.86, z);
        group.add(lamp);
      });
    }

    // 起点、终点横线
    const startLine = Q.makeLine(
      [new THREE.Vector3(0, 0.035, -3.1), new THREE.Vector3(0, 0.035, 3.1)],
      0x3ee0c6,
      0.72
    );
    group.add(startLine);
    const stopLine = Q.makeLine(
      [new THREE.Vector3(worldEnd, 0.035, -3.1), new THREE.Vector3(worldEnd, 0.035, 3.1)],
      0xff7c7c,
      0.74
    );
    group.add(stopLine);

    const startLabel = label('开始刹车', 0.46, '#b9fff4');
    startLabel.position.set(0, 0.74, -3.85);
    group.add(startLabel);
    const stopLabel = label('停止点', 0.46, '#ffd5d5');
    stopLabel.position.set(worldEnd, 0.74, -3.85);
    group.add(stopLabel);

    const distanceLabel = label(`${Q.fixed(BRAKE_DISTANCE, 1)} m`, 0.54, '#ffe1a4');
    distanceLabel.position.set(worldEnd / 2, 0.65, 3.9);
    group.add(distanceLabel);

    const distanceGuide = Q.makeDashedLine(
      [new THREE.Vector3(0, 0.05, 3.55), new THREE.Vector3(worldEnd, 0.05, 3.55)],
      0xffc857,
      0.34,
      0.2,
      0.14
    );
    group.add(distanceGuide);

    // 汽车
    const car = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({
      color: 0x2a7a86,
      emissive: 0x0b3038,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.42
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.46, 1.68), paint);
    body.position.y = 0.42;
    car.add(body);

    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(4.04, 0.18, 1.54),
      new THREE.MeshStandardMaterial({ color: 0x13272d, roughness: 0.62, metalness: 0.3 })
    );
    lower.position.y = 0.22;
    car.add(lower);

    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.58, 1.42),
      new THREE.MeshStandardMaterial({
        color: 0x17454f,
        roughness: 0.18,
        metalness: 0.32,
        transparent: true,
        opacity: 0.88
      })
    );
    cabin.position.set(-0.18, 0.92, 0);
    car.add(cabin);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.08, 1.36),
      new THREE.MeshStandardMaterial({ color: 0x39828a, roughness: 0.4, metalness: 0.35 })
    );
    roof.position.set(-0.18, 1.25, 0);
    car.add(roof);

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.9 });
    const hubMat = new THREE.MeshStandardMaterial({ color: 0x839fa3, roughness: 0.42, metalness: 0.6 });
    [-1.27, 1.27].forEach(function (x) {
      [-0.86, 0.86].forEach(function (z) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 18), wheelMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x, 0.28, z);
        car.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.205, 12), hubMat);
        hub.rotation.x = Math.PI / 2;
        hub.position.set(x, 0.28, z);
        car.add(hub);
      });
    });

    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff3cf,
      emissive: 0xffd68a,
      emissiveIntensity: 1.1
    });
    [-0.52, 0.52].forEach(function (z) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.15, 0.32), headlightMat);
      lamp.position.set(1.98, 0.49, z);
      car.add(lamp);
    });

    const brakeLights = [];
    [-0.55, 0.55].forEach(function (z) {
      const brakeMat = new THREE.MeshStandardMaterial({
        color: 0xff5d5d,
        emissive: 0xff2c2c,
        emissiveIntensity: 0.35
      });
      const brake = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.15, 0.34), brakeMat);
      brake.position.set(-1.99, 0.5, z);
      car.add(brake);
      brakeLights.push(brakeMat);
    });

    const carGlow = Q.makeGlowSprite(0x3ee0c6, 1.25, 0.15);
    carGlow.position.y = 0.2;
    car.add(carGlow);
    const carContact = Q.makeContactShadow(4.5, 1.9, 0.36);
    carContact.position.set(0, 0.004, 0);
    car.add(carContact);
    car.position.set(0, 0.02, 0);
    group.add(car);

    Q.setShadows(group, { cast: true, minY: 0.02 });
    stage.scene.add(group);
    groups.brake = group;
    rigs.brake = { car, brakeLights, worldEnd };
  }

  /* ============================ 场景状态更新 ============================ */

  function updateDiveFrame(t) {
    const rig = rigs.dive;
    const config = SCENARIOS.dive;
    const h = config.height(t);
    const x = 0.6 + 0.95 * t;
    rig.diver.position.set(x, Math.max(0, h), 0);
    rig.diver.rotation.z = 0.08 + t * 0.62;

    const points = [];
    const samples = Math.max(2, Math.ceil((t / config.total) * 60));
    for (let i = 0; i <= samples; i += 1) {
      const st = (t * i) / samples;
      points.push(new THREE.Vector3(0.6 + 0.95 * st, Math.max(0, config.height(st)), 0));
    }
    rig.trail.setPoints(t > 0.005 ? points : []);

    const atEnd = t >= config.total - 0.012;
    rig.splash.visible = atEnd;
    if (atEnd) {
      const pulse = 1 + 0.16 * Math.sin(state.clock * 5.5);
      rig.splash.scale.set(pulse, pulse, 1);
      rig.splash.material.opacity = 0.42 + 0.12 * Math.sin(state.clock * 4.2);
    }
  }

  function updateFireworkFrame(t) {
    const rig = rigs.firework;
    const config = SCENARIOS.firework;
    const h = Math.max(0, config.height(t));
    const atApex = t >= config.total - 0.004;

    rig.rocket.visible = !atApex;
    rig.rocket.position.y = h;
    rig.flame.scale.y = 0.8 + Math.random() * 0.45;

    const points = [];
    const samples = Math.max(2, Math.ceil((t / config.total) * 70));
    for (let i = 0; i <= samples; i += 1) {
      const st = (t * i) / samples;
      points.push(new THREE.Vector3(0, Math.max(0, config.height(st)), 0));
    }
    rig.trail.setPoints(t > 0.005 ? points : []);

    if (atApex) {
      if (!state.burstFired) triggerFireworkBurst();
    } else if (state.burstFired) {
      resetFireworkBurst();
    }
  }

  function updateBrakeFrame(t) {
    const rig = rigs.brake;
    const config = SCENARIOS.brake;
    const s = config.height(t);
    rig.car.position.x = s * BRAKE_X_SCALE;
    const speed = config.speed(t);
    const braking = t > 0.02 && speed > 0.05;
    rig.brakeLights.forEach(function (material) {
      material.emissiveIntensity = braking ? 1.65 : 0.38;
    });
  }

  function updateScene() {
    if (state.scenario === 'dive') updateDiveFrame(state.time);
    else if (state.scenario === 'firework') updateFireworkFrame(state.time);
    else updateBrakeFrame(state.time);
  }

  /* ============================ 烟花爆炸 ============================ */

  function triggerFireworkBurst() {
    const rig = rigs.firework;
    if (!state.burstVelocities) {
      state.burstVelocities = new Float32Array(rig.burstPositions.length);
    }
    const positions = rig.burstPositions;
    const velocities = state.burstVelocities;
    for (let i = 0; i < positions.length / 3; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 0.2;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 0.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.2;

      const theta = Math.random() * Math.PI * 2;
      const cosPhi = Math.random() * 2 - 1;
      const sinPhi = Math.sqrt(1 - cosPhi * cosPhi);
      const speed = 1.4 + Math.random() * 4.6;
      velocities[i * 3] = Math.cos(theta) * sinPhi * speed;
      velocities[i * 3 + 1] = cosPhi * speed * 0.82 + 0.8;
      velocities[i * 3 + 2] = Math.sin(theta) * sinPhi * speed;
    }
    rig.burstGeometry.attributes.position.needsUpdate = true;
    rig.burstGroup.visible = true;
    rig.burstMaterial.opacity = 1;
    rig.burstGlow.material.opacity = 0.9;
    rig.burstGlow.scale.set(2.4, 2.4, 1);
    state.burstFired = true;
    state.burstLife = 1.75;
  }

  function resetFireworkBurst() {
    const rig = rigs.firework;
    if (!rig) return;
    rig.burstGroup.visible = false;
    state.burstFired = false;
    state.burstLife = 0;
  }

  function tickFireworkBurst(dt) {
    if (state.burstLife <= 0) return;
    const rig = rigs.firework;
    state.burstLife = Math.max(0, state.burstLife - dt);
    const positions = rig.burstPositions;
    const velocities = state.burstVelocities;
    for (let i = 0; i < positions.length / 3; i += 1) {
      positions[i * 3] += velocities[i * 3] * dt;
      positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
      positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
      velocities[i * 3 + 1] -= 3.5 * dt;
      velocities[i * 3] *= 1 - dt * 0.16;
      velocities[i * 3 + 2] *= 1 - dt * 0.16;
    }
    rig.burstGeometry.attributes.position.needsUpdate = true;
    const ratio = state.burstLife / 1.75;
    rig.burstMaterial.opacity = Math.pow(ratio, 0.68);
    rig.burstGlow.material.opacity = Math.pow(ratio, 1.4) * 0.9;
    const glowScale = 2.4 + (1 - ratio) * 7;
    rig.burstGlow.scale.set(glowScale, glowScale, 1);
    if (state.burstLife <= 0) rig.burstGroup.visible = false;
  }

  /* ============================ h-t 图表 ============================ */

  function resizeChart() {
    if (!dom.chart) return;
    const fit = Q.fitCanvas(dom.chart, 620, 196);
    state.chartCtx = fit.ctx;
    state.chartWidth = fit.width;
    state.chartHeight = fit.height;
    drawChart();
  }

  function drawChart() {
    const ctx = state.chartCtx;
    if (!ctx) return;
    const config = state.config;
    const width = state.chartWidth;
    const height = state.chartHeight;
    const pad = { left: 40, right: 16, top: 18, bottom: 27 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const yMax = config.peak * 1.12;
    const total = config.total;
    const t = state.time;

    ctx.clearRect(0, 0, width, height);

    function mapX(value) {
      return pad.left + (value / total) * plotW;
    }
    function mapY(value) {
      return pad.top + plotH - (value / yMax) * plotH;
    }

    // 网格
    ctx.strokeStyle = 'rgba(148, 178, 195, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = pad.top + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(width - pad.right, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i += 1) {
      const x = pad.left + (plotW * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
    }

    // 坐标轴
    ctx.strokeStyle = 'rgba(183, 214, 223, 0.28)';
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top - 4);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(width - pad.right + 4, pad.top + plotH);
    ctx.stroke();

    ctx.fillStyle = 'rgba(153, 181, 194, 0.68)';
    ctx.font = '9px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, config.peak / 2, config.peak].forEach(function (value) {
      ctx.fillText(value >= 10 ? value.toFixed(0) : value.toFixed(1), pad.left - 7, mapY(value));
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('0', pad.left, pad.top + plotH + 7);
    ctx.fillText((total / 2).toFixed(2), mapX(total / 2), pad.top + plotH + 7);
    ctx.fillText(total.toFixed(2), width - pad.right, pad.top + plotH + 7);

    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(174, 211, 218, 0.7)';
    ctx.fillText(config.yAxisLabel, pad.left + 4, 2);
    ctx.textAlign = 'right';
    ctx.fillText('t / s', width - pad.right, height - 7);

    // 完整曲线
    ctx.strokeStyle = 'rgba(62, 224, 198, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= 120; i += 1) {
      const ct = (total * i) / 120;
      const cx = mapX(ct);
      const cy = mapY(config.height(ct));
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();

    // 已发生部分
    ctx.strokeStyle = '#3ee0c6';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(62, 224, 198, 0.55)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    const activeCount = Math.max(1, Math.ceil((t / total) * 120));
    for (let i = 0; i <= activeCount; i += 1) {
      const ct = Math.min(total, (t * i) / activeCount);
      const cx = mapX(ct);
      const cy = mapY(config.height(ct));
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 频闪采样点
    const step = state.scenario === 'brake' ? 0.4 : 0.2;
    ctx.fillStyle = 'rgba(157, 235, 224, 0.45)';
    for (let ct = step; ct < total - 1e-4; ct += step) {
      ctx.beginPath();
      ctx.arc(mapX(ct), mapY(config.height(ct)), 1.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前时间虚线
    const cx = mapX(t);
    ctx.strokeStyle = 'rgba(255, 200, 87, 0.42)';
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(cx, pad.top);
    ctx.lineTo(cx, pad.top + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    // 当前点
    const cy = mapY(config.height(t));
    ctx.fillStyle = 'rgba(255, 200, 87, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffc857';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(7, 16, 24, 0.85)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 最大高度参考
    const peakX = state.scenario === 'dive' ? 0 : total;
    const peakY = mapY(config.peak);
    ctx.fillStyle = 'rgba(255, 200, 87, 0.62)';
    ctx.beginPath();
    ctx.moveTo(mapX(peakX), peakY - 4);
    ctx.lineTo(mapX(peakX) + 4, peakY);
    ctx.lineTo(mapX(peakX), peakY + 4);
    ctx.lineTo(mapX(peakX) - 4, peakY);
    ctx.closePath();
    ctx.fill();
  }

  /* ============================ 界面状态 ============================ */

  function setPlayButton(playing) {
    state.playing = playing;
    dom.playBtn.classList.toggle('is-playing', playing);
    dom.playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
  }

  function refreshScenarioLabels() {
    const config = state.config;
    dom.title.textContent = config.title;
    dom.hudLabel.textContent = config.hudLabel;
    dom.desc.textContent = config.desc;
    Q.setMath(dom.problemBody, config.problem, 0);
    dom.chartTitle.textContent = config.chartTitle;
    dom.unitChip.textContent = config.unitChip;
    dom.total.textContent = `${Q.fixed(config.total, 2)} s`;
    dom.peak.textContent = `${Q.fixed(config.peak, 2)} m`;
    dom.totalLabel.textContent = config.totalLabel;
    dom.peakLabel.textContent = config.peakLabel;

    Q.setMath(dom.formula, `$$${config.formula}$$`, 40);
  }

  function refreshReadouts() {
    const config = state.config;
    const height = config.height(state.time);
    const velocity = config.speed(state.time);
    dom.hudTime.textContent = Q.fixed(state.time, 2);
    dom.hudValue.textContent = `${Q.fixed(height, 2)} m`;
    dom.hudVelocity.textContent = `${Q.fixed(velocity, 2)} m/s`;
    dom.hudState.textContent = config.state(state.time);
    dom.timeVal.textContent = `${Q.fixed(state.time, 2)} s`;
    dom.timeInput.value = String(state.time);
    Q.updateRangeFill(dom.timeInput);
  }

  function setTime(value) {
    const total = state.config.total;
    let clamped = Q.clamp(value, 0, total);
    if (Math.abs(clamped - total) <= 0.006) clamped = total;
    const previous = state.time;
    state.time = clamped;

    if (state.scenario === 'firework') {
      if (clamped >= total - 0.004) {
        if (!state.burstFired) triggerFireworkBurst();
      } else if (previous >= total - 0.004 || clamped < previous) {
        if (state.burstFired && clamped < total - 0.01) resetFireworkBurst();
      }
    }

    refreshReadouts();
    updateScene();
    drawChart();
  }

  function applyScenario(key, initial) {
    if (!SCENARIOS[key]) return;
    if (!initial && state.scenario === key) return;

    setPlayButton(false);
    state.scenario = key;
    state.config = SCENARIOS[key];
    state.time = 0;
    resetFireworkBurst();

    Object.keys(groups).forEach(function (name) {
      groups[name].visible = name === key;
    });

    const config = state.config;
    dom.timeInput.max = (Math.ceil(config.total * 100) / 100).toFixed(2);
    dom.timeInput.value = '0';
    Q.updateRangeFill(dom.timeInput);

    refreshScenarioLabels();
    setTime(0);

    stage.camera.position.fromArray(config.camera);
    stage.controls.target.fromArray(config.target);
    stage.controls.update();

    const focus = {
      dive: { center: [1.0, 4.6, 0], radius: 12 },
      firework: { center: [0, 8.0, 0], radius: 16 },
      brake: { center: [9.0, 1.0, 0], radius: 17 }
    }[key];
    if (focus) stage.setShadowFocus(focus.center, focus.radius);

    dom.scenePills.forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.scenario === key);
    });
  }

  /* ============================ 帧循环 ============================ */

  function tick(dt) {
    state.clock += dt;
    if (state.playing) {
      const total = state.config.total;
      let next = state.time + dt;
      if (next >= total) {
        next = total;
        setTime(next);
        setPlayButton(false);
      } else {
        setTime(next);
      }
    }

    if (state.scenario === 'dive') {
      const rig = rigs.dive;
      if (rig.splash.visible) {
        const pulse = 1 + 0.16 * Math.sin(state.clock * 5.5);
        rig.splash.scale.set(pulse, pulse, 1);
        rig.splash.material.opacity = 0.42 + 0.12 * Math.sin(state.clock * 4.2);
      }
    }

    if (state.scenario === 'firework') {
      tickFireworkBurst(dt);
      const rig = rigs.firework;
      if (rig.rocket.visible) {
        rig.flame.scale.y = 0.8 + Math.random() * 0.45;
      }
    }
  }

  /* ============================ 事件绑定 ============================ */

  function togglePlay() {
    if (state.playing) {
      setPlayButton(false);
      return;
    }
    if (state.time >= state.config.total - 0.005) {
      setTime(0);
      if (state.scenario === 'firework') resetFireworkBurst();
    }
    setPlayButton(true);
  }

  function bindEvents() {
    dom.playBtn.addEventListener('click', togglePlay);
    dom.resetBtn.addEventListener('click', function () {
      setPlayButton(false);
      if (state.scenario === 'firework') resetFireworkBurst();
      setTime(0);
    });

    dom.timeInput.addEventListener('input', function () {
      setPlayButton(false);
      const raw = Number(dom.timeInput.value);
      setTime(raw);
    });

    dom.scenePills.forEach(function (button) {
      button.addEventListener('click', function () {
        applyScenario(button.dataset.scenario, false);
      });
    });

    dom.resetView.addEventListener('click', function () {
      stage.camera.position.fromArray(state.config.camera);
      stage.controls.target.fromArray(state.config.target);
      stage.controls.update();
    });

    global.addEventListener('resize', Q.debounce(function () {
      if (!dom.chart || dom.chart.offsetParent === null) return;
      resizeChart();
    }, 160));
  }

  /* ============================ 初始化 ============================ */

  function init() {
    if (state.initialized) return;

    dom.stage = document.getElementById('stage-timeline');
    dom.scenePills = Array.from(document.querySelectorAll('.scene-pill[data-scenario]'));
    dom.hudTime = document.getElementById('timeline-hud-time');
    dom.hudLabel = document.getElementById('timeline-hud-label');
    dom.hudValue = document.getElementById('timeline-hud-value');
    dom.hudVelocity = document.getElementById('timeline-hud-velocity');
    dom.hudState = document.getElementById('timeline-hud-state');
    dom.title = document.getElementById('timeline-title');
    dom.playBtn = document.getElementById('timeline-play');
    dom.timeInput = document.getElementById('timeline-time');
    dom.timeVal = document.getElementById('timeline-time-val');
    dom.resetBtn = document.getElementById('timeline-reset');
    dom.resetView = document.getElementById('timeline-view');
    dom.desc = document.getElementById('timeline-desc');
    dom.problemBody = document.getElementById('timeline-problem-body');
    dom.chartTitle = document.getElementById('timeline-chart-title');
    dom.chart = document.getElementById('timeline-chart');
    dom.formula = document.getElementById('timeline-formula');
    dom.total = document.getElementById('timeline-total');
    dom.peak = document.getElementById('timeline-peak');
    dom.unitChip = document.querySelector('#view-extension .module-panel[data-module="timeline"] .teach-intro .unit-chip');

    const miniStatSpans = document.querySelectorAll('#view-extension .module-panel[data-module="timeline"] .mini-stats span');
    dom.totalLabel = miniStatSpans[0];
    dom.peakLabel = miniStatSpans[1];

    stage = Q.createThreeStage(dom.stage, {
      camera: SCENARIOS.dive.camera,
      target: SCENARIOS.dive.target,
      minDistance: 7,
      maxDistance: 48,
      maxPolarAngle: Math.PI * 0.495,
      label: '时间轴运动三维场景'
    });

    buildDiveScene();
    buildFireworkScene();
    buildBrakeScene();
    applyScenario('dive', true);

    bindEvents();
    state.initialized = true;
  }

  function refreshChart() {
    if (state.chartCtx) drawChart();
  }

  Q.registerModule('timeline', {
    init,
    show() {
      if (!state.initialized) return;
      setPlayButton(false);
      requestAnimationFrame(function () {
        if (stage) stage.resize();
        resizeChart();
      });
    },
    hide() {
      setPlayButton(false);
    },
    tick(dt) {
      tick(dt);
    },
    render() {
      if (stage) Q.renderStage(stage);
    }
  });

})(window);
