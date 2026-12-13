/* ==========================================================================
   模块 03-A · 课本 P54 投篮问题
   --------------------------------------------------------------------------
   坐标约定：x 轴沿水平方向，y 轴竖直向上，出手点位于 (0, y0, 0)
   篮筐中心：(5.2, 3.05, 0)，重力加速度 g = 9.8 m/s²
   模型忽略空气阻力与篮板反弹，用真实抛物线检验“能否穿筐”。
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const THREE = global.THREE;
  const raw = String.raw;

  const HOOP_X = 5.2;
  const HOOP_Y = 3.05;
  const G = 9.8;
  const HIT_TOLERANCE = 0.15;

  const state = {
    initialized: false,
    angle: 52,
    speed: 7.9,
    releaseY: 2.0,
    metrics: null,
    playing: false,
    elapsed: 0,
    reported: false,
    flash: 0,
    ballRotation: 0
  };

  const dom = {};
  let stage;
  let previewGroup;
  let ball;
  let ballGlow;
  let trailLine;
  let trailGeometry;
  let rimMaterial;
  let rimGlow;
  let hoopGroup;
  let playerGroup;

  const MAX_TRAIL_POINTS = 180;

  /* ============================ 物理计算 ============================ */

  function computeMetrics() {
    const theta = Q.degToRad(state.angle);
    const vx = state.speed * Math.cos(theta);
    const vy0 = state.speed * Math.sin(theta);
    const tHit = vx > 0 ? HOOP_X / vx : 0;
    const yHit = state.releaseY + vy0 * tHit - 0.5 * G * tHit * tHit;
    const vyHit = vy0 - G * tHit;
    const maxHeight = state.releaseY + (vy0 > 0 ? (vy0 * vy0) / (2 * G) : 0);
    const tLand = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * state.releaseY)) / G;

    return {
      theta,
      vx,
      vy0,
      tHit,
      yHit,
      vyHit,
      maxHeight,
      tLand,
      alpha: Math.tan(theta),
      beta: -G / (2 * state.speed * state.speed * Math.cos(theta) * Math.cos(theta))
    };
  }

  function classify(metrics) {
    const m = metrics || computeMetrics();
    if (m.yHit < -0.2) {
      return {
        code: 'short',
        label: '未到篮筐',
        tone: 'coral',
        short: '力量不足',
        note: '按当前参数，篮球在抵达 5.2 m 之前就会落地。尝试增大出手速度，或调整出手角度。'
      };
    }
    if (Math.abs(m.yHit - HOOP_Y) <= HIT_TOLERANCE) {
      if (m.vyHit < 0) {
        return {
          code: 'score',
          label: '命中',
          tone: 'teal',
          short: '空心入筐',
          note: '球心到达筐口时高度约 3.05 m，并且正在下落，满足穿筐条件。调整参数，找出更多命中组合。'
        };
      }
      return {
        code: 'rising',
        label: '上升穿过',
        tone: 'amber',
        short: '仍在上升',
        note: '球在筐口高度处仍向上运动，穿过篮圈时无法完成正常入筐。让抛物线在筐口处转为下降再试。'
      };
    }
    if (m.yHit > HOOP_Y) {
      return {
        code: 'high',
        label: '偏高',
        tone: 'amber',
        short: '球从筐上方飞过',
        note: '到达筐口所在的水平位置时，球心高于 3.05 m。可适当降低出手角或减小出手速度。'
      };
    }
    return {
      code: 'low',
      label: '偏低',
      tone: 'coral',
      short: '高度不足',
      note: '到达筐口所在的水平位置时，球心低于 3.05 m。可适当抬高出手角或增大出手速度。'
    };
  }

  /* ============================ 3D 场景 ============================ */

  function makeBallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 256, 256);
    gradient.addColorStop(0, '#ff9b4a');
    gradient.addColorStop(1, '#d76321');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(74, 29, 8, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 78);
    ctx.bezierCurveTo(70, 65, 185, 65, 256, 78);
    ctx.moveTo(0, 178);
    ctx.bezierCurveTo(70, 191, 185, 191, 256, 178);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-15, 128, 118, -Math.PI / 2.2, Math.PI / 2.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(271, 128, 118, Math.PI - Math.PI / 2.2, Math.PI + Math.PI / 2.2);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 4;
    return texture;
  }

  function buildCourt() {
    Q.addFloorGrid(stage.scene, {
      size: 26,
      divisions: 26,
      y: -0.12,
      majorColor: 0x30576a,
      minorColor: 0x183240,
      opacity: 0.22
    });

    const courtMat = new THREE.MeshStandardMaterial({
      color: 0x0b3036,
      roughness: 0.82,
      metalness: 0.08
    });
    const court = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.12, 8), courtMat);
    court.position.set(4.4, -0.07, 0);
    court.receiveShadow = true;
    stage.scene.add(court);

    // 球场边线
    const y = 0.005;
    const boundary = [
      new THREE.Vector3(-1.4, y, -3.5),
      new THREE.Vector3(9.7, y, -3.5),
      new THREE.Vector3(9.7, y, 3.5),
      new THREE.Vector3(-1.4, y, 3.5),
      new THREE.Vector3(-1.4, y, -3.5)
    ];
    const linesMat = new THREE.LineBasicMaterial({
      color: 0x6ee6d6,
      transparent: true,
      opacity: 0.25,
      depthWrite: false
    });
    stage.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(boundary), linesMat));

    // 三分弧线（装饰性，帮助建立空间感）
    const arcPoints = [];
    const radius = 4.55;
    for (let i = 0; i <= 44; i += 1) {
      const t = -Math.PI * 0.4 + (i / 44) * Math.PI * 0.8;
      arcPoints.push(new THREE.Vector3(
        HOOP_X + radius * Math.cos(t),
        y,
        radius * Math.sin(t)
      ));
    }
    stage.scene.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(arcPoints),
      new THREE.LineBasicMaterial({ color: 0x8baea9, transparent: true, opacity: 0.2, depthWrite: false })
    ));

    // 罚球线
    const freeThrow = Q.makeLine(
      [new THREE.Vector3(1.2, y, -1.8), new THREE.Vector3(1.2, y, 1.8)],
      0x9adfd7,
      0.2
    );
    if (freeThrow) stage.scene.add(freeThrow);

    // 距离标注（地面虚线 + 3D 文字）
    const dimLine = Q.makeDashedLine(
      [new THREE.Vector3(0, 0.02, -2.6), new THREE.Vector3(HOOP_X, 0.02, -2.6)],
      0xffc857,
      0.36,
      0.15,
      0.12
    );
    if (dimLine) stage.scene.add(dimLine);

    const endTicks = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.02, -2.75), new THREE.Vector3(0, 0.02, -2.45),
      new THREE.Vector3(HOOP_X, 0.02, -2.75), new THREE.Vector3(HOOP_X, 0.02, -2.45)
    ]);
    stage.scene.add(new THREE.LineSegments(endTicks, new THREE.LineBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    })));

    const distanceLabel = Q.makeLabelSprite('5.2 m', {
      worldHeight: 0.3,
      color: '#ffe2a0',
      bg: 'rgba(7,16,24,0.58)',
      border: 'rgba(255,200,87,0.18)',
      font: '500 38px "Segoe UI", "Microsoft YaHei", sans-serif',
      paddingX: 16,
      paddingY: 9,
      height: 60
    });
    distanceLabel.position.set(2.6, 0.3, -2.85);
    stage.scene.add(distanceLabel);

    const hoopLabel = Q.makeLabelSprite('3.05 m', {
      worldHeight: 0.32,
      color: '#aef6ec',
      bg: 'rgba(7,16,24,0.58)',
      border: 'rgba(62,224,198,0.18)',
      font: '500 38px "Segoe UI", "Microsoft YaHei", sans-serif',
      paddingX: 16,
      paddingY: 9,
      height: 60
    });
    hoopLabel.position.set(6.28, 3.62, 0.9);
    stage.scene.add(hoopLabel);
  }

  function buildHoop() {
    hoopGroup = new THREE.Group();

    const boardMat = new THREE.MeshStandardMaterial({
      color: 0xb9ecff,
      transparent: true,
      opacity: 0.14,
      roughness: 0.12,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.15, 1.82), boardMat);
    board.position.set(5.63, 3.43, 0);
    hoopGroup.add(board);

    const framePoints = [
      new THREE.Vector3(5.585, 2.855, -0.91), new THREE.Vector3(5.585, 4.005, -0.91),
      new THREE.Vector3(5.585, 4.005, 0.91), new THREE.Vector3(5.585, 2.855, 0.91),
      new THREE.Vector3(5.585, 2.855, -0.91)
    ];
    const frame = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(framePoints),
      new THREE.LineBasicMaterial({ color: 0xb7f4f0, transparent: true, opacity: 0.42 })
    );
    hoopGroup.add(frame);

    // 篮板上的小方框
    const targetSquare = [
      new THREE.Vector3(5.578, 2.82, -0.3),
      new THREE.Vector3(5.578, 3.48, -0.3),
      new THREE.Vector3(5.578, 3.48, 0.3),
      new THREE.Vector3(5.578, 2.82, 0.3),
      new THREE.Vector3(5.578, 2.82, -0.3)
    ];
    hoopGroup.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(targetSquare),
      new THREE.LineBasicMaterial({ color: 0xe4ffff, transparent: true, opacity: 0.36 })
    ));

    // 篮圈
    rimMaterial = new THREE.MeshStandardMaterial({
      color: 0xff8a3d,
      emissive: 0xff5f00,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.62
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.024, 10, 52), rimMaterial);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(HOOP_X, HOOP_Y, 0);
    hoopGroup.add(rim);

    const neck = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.045, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.42, metalness: 0.5 })
    );
    neck.position.set(5.42, 3.05, 0);
    hoopGroup.add(neck);

    // 球网几何线
    const netPoints = [];
    const segments = 12;
    const topY = 3.04;
    const bottomY = 2.58;
    for (let i = 0; i < segments; i += 1) {
      const a1 = (i / segments) * Math.PI * 2;
      const a2 = (((i + 1) / segments) * Math.PI * 2);
      const top1 = new THREE.Vector3(HOOP_X + Math.cos(a1) * 0.225, topY, Math.sin(a1) * 0.225);
      const top2 = new THREE.Vector3(HOOP_X + Math.cos(a2) * 0.225, topY, Math.sin(a2) * 0.225);
      const mid1 = new THREE.Vector3(HOOP_X + Math.cos(a1 + 0.26) * 0.15, 2.82, Math.sin(a1 + 0.26) * 0.15);
      const bot1 = new THREE.Vector3(HOOP_X + Math.cos(a1) * 0.085, bottomY, Math.sin(a1) * 0.085);
      netPoints.push(top1, mid1, mid1, bot1);
      const mid2 = new THREE.Vector3(HOOP_X + Math.cos(a2 + 0.26) * 0.15, 2.82, Math.sin(a2 + 0.26) * 0.15);
      netPoints.push(mid1, mid2, top2, mid2);
    }
    const net = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(netPoints),
      new THREE.LineBasicMaterial({ color: 0xe3fbf8, transparent: true, opacity: 0.38, depthWrite: false })
    );
    hoopGroup.add(net);

    // 支柱
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x183a46, roughness: 0.55, metalness: 0.4 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.065, 3.55, 14), poleMat);
    pole.position.set(6.03, 1.78, 0);
    hoopGroup.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.06), poleMat);
    arm.position.set(5.82, 3.86, 0);
    hoopGroup.add(arm);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.72), poleMat);
    base.position.set(6.03, 0.03, 0);
    hoopGroup.add(base);

    const hoopContact = Q.makeContactShadow(1.5, 1.2, 0.3);
    hoopContact.position.set(6.03, 0.008, 0);
    hoopGroup.add(hoopContact);

    // 篮圈下方柔光
    rimGlow = Q.makeGlowSprite(0xff9a44, 1.15, 0.32);
    rimGlow.position.set(HOOP_X, HOOP_Y - 0.03, 0);
    hoopGroup.add(rimGlow);

    const hoopLight = new THREE.PointLight(0xff8d3a, 0.55, 6, 2);
    hoopLight.position.set(HOOP_X, 3.3, 0.8);
    hoopGroup.add(hoopLight);

    stage.scene.add(hoopGroup);
    Q.setShadows(hoopGroup, { cast: true });
  }

  function buildPlayer() {
    playerGroup = new THREE.Group();
    const jerseyMat = new THREE.MeshStandardMaterial({
      color: 0x123e47,
      roughness: 0.62,
      metalness: 0.08
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x3ee0c6,
      emissive: 0x0f6b5e,
      emissiveIntensity: 0.3,
      roughness: 0.5
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc58f62, roughness: 0.7 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xecf7f6, roughness: 0.55 });

    // 两条腿
    [-0.13, 0.13].forEach(function (x, index) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 10), jerseyMat);
      leg.position.set(x, 0.43, 0);
      leg.rotation.z = index === 0 ? 0.08 : -0.08;
      playerGroup.add(leg);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.3), shoeMat);
      shoe.position.set(x + 0.01, 0.06, 0.05);
      playerGroup.add(shoe);
    });

    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.26, 12), trimMat);
    shorts.position.y = 0.86;
    playerGroup.add(shorts);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.58, 12), jerseyMat);
    torso.position.y = 1.25;
    playerGroup.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.011, 6, 24), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.52;
    playerGroup.add(collar);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), skinMat);
    head.position.y = 1.72;
    playerGroup.add(head);

    // 举起的右臂
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.5, 10), skinMat);
    arm.position.set(0.14, 1.67, 0);
    arm.rotation.z = -0.18;
    playerGroup.add(arm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), skinMat);
    hand.position.set(0.18, 1.91, 0);
    playerGroup.add(hand);

    // 左臂自然下垂
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 10), skinMat);
    armL.position.set(-0.19, 1.42, 0);
    armL.rotation.z = 0.2;
    playerGroup.add(armL);

    // 脚下光环和出手点标记
    const footRing = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.4, 40),
      new THREE.MeshBasicMaterial({
        color: 0x3ee0c6,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    footRing.rotation.x = -Math.PI / 2;
    footRing.position.y = 0.012;
    playerGroup.add(footRing);

    const releaseHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.21, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffc857,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    releaseHalo.rotation.x = -Math.PI / 2;
    releaseHalo.position.set(0, 0.02, 0);
    playerGroup.add(releaseHalo);

    playerGroup.position.x = -0.12;
    const playerContact = Q.makeContactShadow(1.35, 0.85, 0.34);
    playerContact.position.set(0, 0.006, 0);
    playerGroup.add(playerContact);
    stage.scene.add(playerGroup);
    Q.setShadows(playerGroup, { cast: true });
  }

  function buildBallAndTrajectory() {
    const ballMat = new THREE.MeshStandardMaterial({
      map: makeBallTexture(),
      roughness: 0.55,
      metalness: 0.04,
      emissive: 0x5c1b00,
      emissiveIntensity: 0.12
    });
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 28, 20), ballMat);
    ball.renderOrder = 4;
    ball.position.set(0, state.releaseY, 0);
    ball.castShadow = true;
    stage.scene.add(ball);

    ballGlow = Q.makeGlowSprite(0xffa24a, 0.55, 0.34);
    ballGlow.position.copy(ball.position);
    stage.scene.add(ballGlow);

    previewGroup = new THREE.Group();
    stage.scene.add(previewGroup);

    // 实际飞行拖尾：预分配缓冲区，避免每帧重建几何体
    trailGeometry = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_TRAIL_POINTS * 3);
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    trailGeometry.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    trailLine = new THREE.Line(trailGeometry, trailMat);
    trailLine.frustumCulled = false;
    trailLine.visible = false;
    stage.scene.add(trailLine);
  }

  function buildScene() {
    stage = Q.createThreeStage(dom.stage, {
      camera: [9.7, 5.4, 11.2],
      target: [2.75, 2.15, 0],
      minDistance: 7,
      maxDistance: 32,
      maxPolarAngle: Math.PI * 0.48,
      label: '投篮抛物线三维场景'
    });

    buildCourt();
    buildHoop();
    buildPlayer();
    buildBallAndTrajectory();
    stage.setShadowFocus([4.2, 1.8, 0], 12);
  }

  /* ============================ 轨迹绘制 ============================ */

  function trajectoryPoint(t) {
    const m = state.metrics;
    return new THREE.Vector3(
      Math.min(m.vx * t, 10.5),
      state.releaseY + m.vy0 * t - 0.5 * G * t * t,
      0
    );
  }

  function updatePreviewLine() {
    Q.clearGroup(previewGroup);
    const m = state.metrics;
    const prediction = classify(m);
    const color = prediction.code === 'score' ? 0x3ee0c6 : 0xffc857;

    const points = [];
    const steps = 120;
    for (let i = 0; i <= steps; i += 1) {
      const t = (m.tLand * i) / steps;
      const x = m.vx * t;
      const y = state.releaseY + m.vy0 * t - 0.5 * G * t * t;
      if (x > 10.1 || y < -0.08) break;
      points.push(new THREE.Vector3(x, y, 0));
    }
    if (points.length > 1) {
      const dashed = Q.makeDashedLine(points, color, 0.42, 0.16, 0.14);
      if (dashed) previewGroup.add(dashed);
    }

    // 筐口预测点：一个低调的落点指示
    if (Math.abs(m.yHit - HOOP_Y) <= 0.65 && m.yHit > 0) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 12, 10),
        new THREE.MeshBasicMaterial({
          color: prediction.code === 'score' ? 0x8cffe9 : 0xffc857,
          transparent: true,
          opacity: 0.55
        })
      );
      marker.position.set(HOOP_X, m.yHit, 0);
      previewGroup.add(marker);
    }
  }

  function setBallAt(t) {
    if (!state.metrics) return;
    const m = state.metrics;
    const x = m.vx * t;
    const y = state.releaseY + m.vy0 * t - 0.5 * G * t * t;
    ball.position.set(x, y, 0);
    ballGlow.position.set(x, y, 0);
    ball.visible = y > -0.15 && t < m.tLand + 0.05;
    ballGlow.visible = ball.visible;
  }

  function setTrailTo(t) {
    const m = state.metrics;
    if (!m) return;
    const positions = trailGeometry.attributes.position.array;
    let count = 0;
    const limit = Math.min(Math.floor(t / m.tLand * MAX_TRAIL_POINTS) + 1, MAX_TRAIL_POINTS);
    for (let i = 0; i < limit; i += 1) {
      const sampleT = (t * i) / Math.max(1, limit - 1);
      const x = m.vx * sampleT;
      const y = state.releaseY + m.vy0 * sampleT - 0.5 * G * sampleT * sampleT;
      if (y < -0.15) break;
      positions[count * 3] = x;
      positions[count * 3 + 1] = y;
      positions[count * 3 + 2] = 0;
      count += 1;
    }
    trailGeometry.attributes.position.needsUpdate = true;
    trailGeometry.setDrawRange(0, count);
    trailLine.visible = count > 1;
  }

  /* ============================ 界面同步 ============================ */

  function refreshReadouts() {
    const metrics = state.metrics;
    const prediction = classify(metrics);

    dom.angleVal.textContent = `${Q.fixed(state.angle, 0)}°`;
    dom.speedVal.textContent = `${Q.fixed(state.speed, 1)} m/s`;
    dom.heightVal.textContent = `${Q.fixed(state.releaseY, 2)} m`;

    dom.hudAngle.textContent = `${Q.fixed(state.angle, 0)}°`;
    dom.hudSpeed.textContent = `${Q.fixed(state.speed, 1)} m/s`;
    dom.hudY.textContent = `${Q.fixed(metrics.yHit, 2)} m`;

    dom.predY.textContent = `${Q.fixed(metrics.yHit, 2)} m`;
    dom.flightTime.textContent = `${Q.fixed(metrics.tHit, 2)} s`;
    dom.maxHeight.textContent = `${Q.fixed(metrics.maxHeight, 2)} m`;
    dom.entryVy.textContent = `${metrics.vyHit >= 0 ? '+' : '−'}${Q.fixed(Math.abs(metrics.vyHit), 2)} m/s`;

    dom.predY.classList.remove('is-good', 'is-warn', 'is-bad');
    if (prediction.code === 'score') dom.predY.classList.add('is-good');
    else if (prediction.tone === 'amber') dom.predY.classList.add('is-warn');
    else dom.predY.classList.add('is-bad');

    let badgeText = `预计${prediction.label}`;
    if (state.playing) badgeText = '飞行中';
    if (state.reported) badgeText = prediction.code === 'score' ? '命中' : prediction.label;
    Q.setChip(dom.statusBadge, state.playing ? 'amber' : prediction.tone, badgeText);

    dom.shotNote.textContent = prediction.note;
  }

  function refreshStageStatus() {
    const prediction = classify();
    let text;
    let stateClass;
    if (state.playing && !state.reported) {
      text = '篮球飞行中 · 观察抛物线是否穿过筐口';
      stateClass = 'amber';
    } else if (state.reported) {
      if (prediction.code === 'score') {
        text = '命中！球心穿过筐口，抛物线在筐口处正在下降';
        stateClass = 'safe';
      } else {
        text = `偏出：到达 5.2 m 处时 y = ${Q.fixed(state.metrics.yHit, 2)} m`;
        stateClass = prediction.code === 'high' || prediction.code === 'rising' || prediction.code === 'short' ? 'danger' : 'danger';
      }
    } else if (prediction.code === 'score') {
      text = '预计命中 · 点击“出手投篮”验证';
      stateClass = 'safe';
    } else {
      text = `预计${prediction.label} · 到达筐口高度 ${Q.fixed(state.metrics.yHit, 2)} m`;
      stateClass = prediction.tone === 'amber' ? 'amber' : 'danger';
    }
    dom.stageStatus.textContent = text;
    Q.setSceneFormulaState(dom.stageStatus, stateClass);
  }

  function refreshMath() {
    const m = state.metrics;
    const linear = m.alpha;
    const quad = m.beta;
    const linearText = `${linear >= 0 ? '+' : '-'}${Q.fmt(Math.abs(linear), 3)}x`;
    const quadText = `${quad >= 0 ? '+' : '-'}${Q.fmt(Math.abs(quad), 3)}x^{2}`;
    const body = raw`\begin{aligned}
      y &= ${Q.fmt(state.releaseY, 2)}${linearText}${quadText}\\
      &= y_0+x\tan\theta-\frac{gx^{2}}{2v_0^{2}\cos^{2}\theta}\\
      y(5.2) &= ${Q.fmt(m.yHit, 3)}
    \end{aligned}`;
    Q.setMath(dom.liveFormula, `$$${body}$$`, 100);
  }

  function refreshAll() {
    state.metrics = computeMetrics();
    updatePreviewLine();
    if (!state.playing) {
      setBallAt(0);
      trailLine.visible = false;
    }
    refreshReadouts();
    refreshStageStatus();
    refreshMath();
  }

  /* ============================ 投篮动画 ============================ */

  function resetShot() {
    state.playing = false;
    state.elapsed = 0;
    state.reported = false;
    state.flash = 0;
    trailLine.visible = false;
    trailGeometry.setDrawRange(0, 0);
    ball.visible = true;
    ballGlow.visible = true;
    rimMaterial.emissiveIntensity = 0.35;
    rimGlow.material.opacity = 0.32;
    setBallAt(0);
  }

  function shoot() {
    resetShot();
    state.playing = true;
    state.reported = false;
    state.elapsed = 0;
    trailGeometry.setDrawRange(0, 0);
    trailLine.visible = false;
    dom.stageStatus.textContent = '篮球飞行中 · 观察抛物线是否穿过筐口';
    Q.setSceneFormulaState(dom.stageStatus, 'amber');
    Q.setChip(dom.statusBadge, 'amber', '飞行中');
  }

  function markResult() {
    state.reported = true;
    const prediction = classify();
    if (prediction.code === 'score') {
      state.flash = 1.1;
      refreshStageStatus();
    } else {
      refreshStageStatus();
    }
    refreshReadouts();
  }

  function tick(dt) {
    // 篮筐命中闪光衰减
    if (state.flash > 0) {
      state.flash = Math.max(0, state.flash - dt);
      const strength = state.flash / 1.1;
      rimMaterial.emissiveIntensity = 0.35 + 1.7 * strength;
      rimGlow.material.opacity = 0.32 + 0.6 * strength;
      const glowScale = 1.15 + 0.35 * strength;
      rimGlow.scale.set(glowScale, glowScale, 1);
    }

    if (!state.playing) return;

    state.elapsed += dt * 0.88;
    const m = state.metrics;
    const t = state.elapsed;
    const effectiveT = Math.min(t, m.tLand);
    setBallAt(effectiveT);
    setTrailTo(effectiveT);

    // 球在空中自转，让贴图动起来
    state.ballRotation += dt * 7.5;
    ball.rotation.z = -state.ballRotation;
    ball.rotation.x = state.ballRotation * 0.45;

    if (!state.reported && t >= m.tHit) {
      markResult();
    }

    if (t >= m.tLand) {
      state.playing = false;
      ball.visible = false;
      ballGlow.visible = false;
      trailLine.visible = true;
      refreshStageStatus();
      refreshReadouts();
    }
  }

  /* ============================ 自动瞄准 ============================ */

  function autoAim() {
    const D = HOOP_X;
    const H = HOOP_Y - state.releaseY;
    let v = state.speed;
    const minSpeed = Math.sqrt(G * (H + Math.sqrt(D * D + H * H)));

    if (v < minSpeed) {
      v = Math.min(12, Math.ceil((minSpeed + 0.02) * 10) / 10);
    }

    const q = (G * D * D) / (2 * v * v);
    const disc = D * D - 4 * q * (H + q);
    const candidates = [];

    if (disc >= 0) {
      const sqrtDisc = Math.sqrt(disc);
      [(D + sqrtDisc) / (2 * q), (D - sqrtDisc) / (2 * q)].forEach(function (tanValue) {
        const angle = (Math.atan(tanValue) * 180) / Math.PI;
        if (angle >= 10 && angle <= 80) candidates.push(angle);
      });
    }

    if (!candidates.length) {
      const angle = (Math.atan((H + Math.sqrt(D * D + H * H)) / D) * 180) / Math.PI;
      candidates.push(Q.clamp(angle, 10, 80));
    }

    // 选择最接近“教科书舒适出手角”52°的解，视觉效果更好
    const chosen = candidates.reduce(function (best, angle) {
      return Math.abs(angle - 52) < Math.abs(best - 52) ? angle : best;
    }, candidates[0]);

    state.speed = v;
    state.angle = Math.round(chosen);
    dom.speed.value = String(v);
    dom.angle.value = String(state.angle);
    Q.updateRangeFill(dom.speed);
    Q.updateRangeFill(dom.angle);
    resetShot();
    refreshAll();
    dom.autoBtn.textContent = '已瞄准 · 可出手';
    window.setTimeout(function () {
      dom.autoBtn.textContent = '自动瞄准';
    }, 1600);
  }

  /* ============================ 事件与初始化 ============================ */

  function bindEvents() {
    Q.bindRange(dom.angle, function (value) {
      state.angle = value;
      resetShot();
      refreshAll();
    });

    Q.bindRange(dom.speed, function (value) {
      state.speed = value;
      resetShot();
      refreshAll();
    });

    Q.bindRange(dom.height, function (value) {
      state.releaseY = value;
      resetShot();
      refreshAll();
    });

    dom.shootBtn.addEventListener('click', shoot);
    dom.autoBtn.addEventListener('click', autoAim);

    dom.resetView.addEventListener('click', function () {
      stage.resetView();
    });
  }

  function init() {
    if (state.initialized) return;

    dom.stage = document.getElementById('stage-basketball');
    dom.angle = document.getElementById('bball-angle');
    dom.speed = document.getElementById('bball-speed');
    dom.height = document.getElementById('bball-height');
    dom.angleVal = document.getElementById('bball-angle-val');
    dom.speedVal = document.getElementById('bball-speed-val');
    dom.heightVal = document.getElementById('bball-height-val');
    dom.hudAngle = document.getElementById('bball-hud-angle');
    dom.hudSpeed = document.getElementById('bball-hud-speed');
    dom.hudY = document.getElementById('bball-hud-y');
    dom.stageStatus = document.getElementById('bball-stage-status');
    dom.shootBtn = document.getElementById('bball-shoot');
    dom.autoBtn = document.getElementById('bball-auto');
    dom.resetView = document.getElementById('bball-view');
    dom.statusBadge = document.getElementById('bball-status-badge');
    dom.liveFormula = document.getElementById('bball-live-formula');
    dom.predY = document.getElementById('bball-pred-y');
    dom.flightTime = document.getElementById('bball-flight-time');
    dom.maxHeight = document.getElementById('bball-max-height');
    dom.entryVy = document.getElementById('bball-entry-vy');
    dom.shotNote = document.getElementById('bball-shot-note');

    state.angle = Number(dom.angle.value);
    state.speed = Number(dom.speed.value);
    state.releaseY = Number(dom.height.value);

    buildScene();
    state.metrics = computeMetrics();
    refreshAll();
    bindEvents();
    state.initialized = true;
  }

  Q.registerModule('basketball', {
    init,
    show() {
      if (stage) requestAnimationFrame(function () { stage.resize(); });
    },
    hide() {
      if (state.playing) {
        state.playing = false;
        resetShot();
        refreshReadouts();
        refreshStageStatus();
      }
    },
    tick(dt) {
      tick(dt);
    },
    render() {
      if (stage) Q.renderStage(stage);
    }
  });

})(window);
