/* ==========================================================================
   模块 05-B · 斜抛运动
   --------------------------------------------------------------------------
   初速度分解：
   vx = v0 cosθ（水平匀速）
   vy = v0 sinθ − gt（竖直匀变速）
   x = vx t，y = v0 sinθ t − ½gt²
   频闪间隔 0.2 s，用轨迹上的光点显示水平等距、竖直间距变化。
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const THREE = global.THREE;

  const G = 9.8;
  const STROBE_DT = 0.2;
  const VECTOR_SCALE = 0.16;

  const state = {
    initialized: false,
    angle: 50,
    speed: 12,
    time: 0,
    playing: false,
    showStrobe: true,
    showVectors: true,
    data: null,
    clock: 0
  };

  const dom = {};
  let stage;
  let ball;
  let ballGlow;
  let trail;
  let previewGroup;
  let measureGroup;
  let strobeGroup;
  let landingRing;
  let barrelGroup;
  let vectorsGroup;
  let arrowVx;
  let arrowVy;
  let arrowV;
  let strobeMarkers = [];
  const MAX_TRAIL = 160;

  /* ============================ 物理计算 ============================ */

  function computeData() {
    const theta = Q.degToRad(state.angle);
    const vx = state.speed * Math.cos(theta);
    const vy0 = state.speed * Math.sin(theta);
    const duration = (2 * vy0) / G;
    const apexTime = vy0 / G;
    const range = vx * duration;
    const apex = (vy0 * vy0) / (2 * G);
    const strobeCount = Math.floor(duration / STROBE_DT + 1e-7) + 1;
    return { theta, vx, vy0, duration, apexTime, range, apex, strobeCount };
  }

  function positionAt(t) {
    const d = state.data;
    return new THREE.Vector3(
      d.vx * t,
      d.vy0 * t - 0.5 * G * t * t,
      0
    );
  }

  function velocityAt(t) {
    const d = state.data;
    return new THREE.Vector3(d.vx, d.vy0 - G * t, 0);
  }

  /* ============================ 场景搭建 ============================ */

  function createTrail() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_TRAIL * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setDrawRange(0, 0);
    const material = new THREE.LineBasicMaterial({
      color: 0xffc857,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    return { line, geometry, positions };
  }

  function buildScene() {
    stage = Q.createThreeStage(dom.stage, {
      camera: [13.5, 7.5, 14.5],
      target: [6, 2.2, 0],
      minDistance: 7,
      maxDistance: 85,
      maxPolarAngle: Math.PI * 0.49,
      label: '斜抛运动三维场景'
    });

    // 地面
    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(70, 0.16, 26),
      new THREE.MeshStandardMaterial({ color: 0x0a2229, roughness: 0.94, metalness: 0.04 })
    );
    ground.position.set(20, -0.09, 0);
    ground.receiveShadow = true;
    stage.scene.add(ground);

    Q.addFloorGrid(stage.scene, {
      size: 64,
      divisions: 64,
      x: 20,
      z: 0,
      y: 0.005,
      majorColor: 0x305868,
      minorColor: 0x17323d,
      opacity: 0.28
    });

    // 发射台
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.78, 0.16, 24),
      new THREE.MeshStandardMaterial({ color: 0x294a52, roughness: 0.58, metalness: 0.35 })
    );
    pad.position.y = 0.08;
    pad.castShadow = true;
    pad.receiveShadow = true;
    stage.scene.add(pad);

    const padContact = Q.makeContactShadow(1.6, 1.6, 0.3);
    padContact.position.set(0, 0.006, 0);
    stage.scene.add(padContact);

    const padRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.7, 0.018, 6, 42),
      new THREE.MeshBasicMaterial({ color: 0x3ee0c6, transparent: true, opacity: 0.55 })
    );
    padRing.rotation.x = Math.PI / 2;
    padRing.position.y = 0.17;
    stage.scene.add(padRing);

    // 炮管随抛射角旋转
    barrelGroup = new THREE.Group();
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x5e8489,
      roughness: 0.38,
      metalness: 0.55
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.15, 16), barrelMat);
    barrel.position.y = 0.575;
    barrelGroup.add(barrel);
    const muzzle = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.025, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0x3ee0c6,
        emissive: 0x1b8a7a,
        emissiveIntensity: 0.55,
        roughness: 0.3
      })
    );
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.y = 1.17;
    barrelGroup.add(muzzle);
    const breech = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), barrelMat);
    barrelGroup.add(breech);
    barrelGroup.position.y = 0.17;
    Q.setShadows(barrelGroup, { cast: true, receive: true });
    stage.scene.add(barrelGroup);

    // 炮弹
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 24, 18),
      new THREE.MeshStandardMaterial({
        color: 0xffd68d,
        emissive: 0xff9f2e,
        emissiveIntensity: 0.7,
        roughness: 0.3,
        metalness: 0.18
      })
    );
    ball.castShadow = true;
    stage.scene.add(ball);

    ballGlow = Q.makeGlowSprite(0xffb64a, 0.95, 0.35);
    stage.scene.add(ballGlow);

    // 实际轨迹
    const trailRig = createTrail();
    trail = trailRig;
    stage.scene.add(trail.line);

    previewGroup = new THREE.Group();
    measureGroup = new THREE.Group();
    strobeGroup = new THREE.Group();
    stage.scene.add(previewGroup, measureGroup, strobeGroup);

    // 落地涟漪
    landingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.34, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffd284,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    landingRing.rotation.x = -Math.PI / 2;
    landingRing.visible = false;
    stage.scene.add(landingRing);

    // 速度分解箭头
    vectorsGroup = new THREE.Group();
    arrowVx = Q.makeArrow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), 1, 0x3ee0c6, 0.95);
    arrowVy = Q.makeArrow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 1, 0xffc857, 0.95);
    arrowV = Q.makeArrow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 0), 1, 0xf2fbfa, 0.9);
    vectorsGroup.add(arrowVx, arrowVy, arrowV);
    stage.scene.add(vectorsGroup);

    // 发射点标记
    const launchMark = Q.makeGlowSprite(0x3ee0c6, 1.2, 0.18);
    launchMark.position.set(0, 0.35, 0);
    stage.scene.add(launchMark);
  }

  /* ============================ 轨迹与标注 ============================ */

  function rebuildPreviewAndMeasures() {
    const d = state.data;
    Q.clearGroup(previewGroup);
    Q.clearGroup(measureGroup);

    const previewPoints = [];
    for (let i = 0; i <= 90; i += 1) {
      previewPoints.push(positionAt((d.duration * i) / 90));
    }
    const dashed = Q.makeDashedLine(previewPoints, 0xffc857, 0.3, 0.12, 0.12);
    if (dashed) previewGroup.add(dashed);

    // 落地目标点
    const landingDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.65 })
    );
    landingDot.position.copy(positionAt(d.duration));
    previewGroup.add(landingDot);

    // 射程标尺
    const rangeY = 0.035;
    const rangeZ = 2.3;
    const rangeLine = Q.makeDashedLine(
      [new THREE.Vector3(0, rangeY, rangeZ), new THREE.Vector3(d.range, rangeY, rangeZ)],
      0x6cc9ff,
      0.38,
      0.16,
      0.12
    );
    if (rangeLine) measureGroup.add(rangeLine);

    const tickPoints = [
      new THREE.Vector3(0, rangeY, rangeZ - 0.22), new THREE.Vector3(0, rangeY, rangeZ + 0.22),
      new THREE.Vector3(d.range, rangeY, rangeZ - 0.22), new THREE.Vector3(d.range, rangeY, rangeZ + 0.22)
    ];
    measureGroup.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(tickPoints),
      new THREE.LineBasicMaterial({ color: 0x6cc9ff, transparent: true, opacity: 0.5 })
    ));

    const rangeLabel = Q.makeLabelSprite(`射程 ${Q.fixed(d.range, 2)} m`, {
      worldHeight: 0.42,
      color: '#cbeefe',
      bg: 'rgba(6,16,23,0.6)',
      border: 'rgba(108,201,255,0.16)',
      font: '500 36px "Segoe UI", "Microsoft YaHei", sans-serif',
      paddingX: 15,
      paddingY: 8,
      height: 58
    });
    rangeLabel.position.set(d.range / 2, 0.33, 2.85);
    measureGroup.add(rangeLabel);

    // 最高点竖向标尺
    const apexX = d.range / 2;
    if (d.apex > 0.25) {
      const apexLine = Q.makeDashedLine(
        [new THREE.Vector3(apexX, 0, 0), new THREE.Vector3(apexX, d.apex, 0)],
        0xffc857,
        0.28,
        0.13,
        0.12
      );
      if (apexLine) measureGroup.add(apexLine);
      const apexMark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.1, 0),
        new THREE.MeshStandardMaterial({
          color: 0xffc857,
          emissive: 0xffc857,
          emissiveIntensity: 0.8,
          roughness: 0.3
        })
      );
      apexMark.position.set(apexX, d.apex, 0);
      measureGroup.add(apexMark);
      const apexLabel = Q.makeLabelSprite(`最高 ${Q.fixed(d.apex, 2)} m`, {
        worldHeight: 0.38,
        color: '#ffe4ad',
        bg: 'rgba(6,16,23,0.56)',
        border: 'rgba(255,200,87,0.14)',
        font: '500 34px "Segoe UI", "Microsoft YaHei", sans-serif',
        paddingX: 14,
        paddingY: 8,
        height: 54
      });
      apexLabel.position.set(apexX + Math.max(1.4, d.range * 0.1), d.apex * 0.66, 0.45);
      measureGroup.add(apexLabel);
    }
  }

  function rebuildStrobePoints() {
    Q.clearGroup(strobeGroup);
    strobeMarkers = [];
    const d = state.data;
    for (let i = 0; i < d.strobeCount; i += 1) {
      const t = i * STROBE_DT;
      if (t > d.duration + 1e-6) break;
      const p = positionAt(t);
      const material = new THREE.MeshBasicMaterial({
        color: i % 5 === 0 ? 0xffc857 : 0x7cf0da,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      });
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), material);
      marker.position.copy(p);
      marker.userData.strobeTime = t;
      strobeGroup.add(marker);
      strobeMarkers.push(marker);
    }
    strobeGroup.visible = state.showStrobe;
  }

  function updateStrobeVisuals(t) {
    strobeMarkers.forEach(function (marker) {
      const passed = t >= marker.userData.strobeTime - 0.001;
      marker.material.opacity = passed ? 0.95 : 0.3;
      marker.scale.setScalar(passed ? 1.35 : 1);
    });
  }

  /* ============================ 相机取景 ============================ */

  function fitCamera() {
    const d = state.data;
    const target = new THREE.Vector3(
      Math.max(1.8, d.range * 0.48),
      Math.max(1.2, d.apex * 0.5),
      0
    );
    const distance = Math.max(14, d.range * 1.5, d.apex * 2.8);
    const position = target.clone().add(new THREE.Vector3(
      distance * 0.42,
      distance * 0.3,
      distance * 0.84
    ));
    stage.camera.position.copy(position);
    stage.controls.target.copy(target);
    stage.controls.update();

    stage.setShadowFocus(
      [Math.max(1.8, d.range * 0.48), Math.max(1, d.apex * 0.5), 0],
      Math.max(16, d.range * 0.7, d.apex * 0.8)
    );
  }

  function updateBarrel() {
    if (!barrelGroup) return;
    const theta = state.data.theta;
    barrelGroup.rotation.z = theta - Math.PI / 2;
    barrelGroup.position.set(0, 0.28, 0);
  }

  /* ============================ 轨迹拖尾 ============================ */

  function updateTrail(t) {
    const positions = trail.positions;
    const limit = Math.min(MAX_TRAIL, Math.ceil((t / state.data.duration) * MAX_TRAIL) + 1);
    let count = 0;
    if (t <= 0.0001) {
      trail.geometry.setDrawRange(0, 0);
      trail.line.visible = false;
      return;
    }
    for (let i = 0; i < limit; i += 1) {
      const st = (t * i) / Math.max(1, limit - 1);
      const p = positionAt(st);
      positions[count * 3] = p.x;
      positions[count * 3 + 1] = p.y;
      positions[count * 3 + 2] = p.z;
      count += 1;
    }
    trail.geometry.attributes.position.needsUpdate = true;
    trail.geometry.setDrawRange(0, count);
    trail.line.visible = count > 1;
  }

  /* ============================ 箭头更新 ============================ */

  function updateArrow(arrow, origin, direction, length, visible) {
    if (!visible || length < 0.04) {
      arrow.visible = false;
      return;
    }
    arrow.visible = true;
    arrow.position.copy(origin);
    arrow.setDirection(direction.clone().normalize());
    const headLength = Q.clamp(length * 0.22, 0.12, 0.45);
    const headWidth = headLength * 0.52;
    arrow.setLength(length, headLength, headWidth);
  }

  function updateVectors(position, velocity) {
    const show = state.showVectors;
    vectorsGroup.visible = show;
    if (!show) return;
    const vx = new THREE.Vector3(velocity.x, 0, 0);
    const vy = new THREE.Vector3(0, velocity.y, 0);
    const v = velocity.clone();
    const origin = position.clone();

    updateArrow(arrowVx, origin, new THREE.Vector3(1, 0, 0), Math.abs(velocity.x) * VECTOR_SCALE, true);
    updateArrow(arrowVy, origin, new THREE.Vector3(0, Math.sign(velocity.y) || 1, 0), Math.abs(velocity.y) * VECTOR_SCALE, Math.abs(velocity.y) > 0.02);
    updateArrow(arrowV, origin, v, v.length() * VECTOR_SCALE, v.length() > 0.02);
  }

  /* ============================ 界面同步 ============================ */

  function refreshLive() {
    const d = state.data;
    const t = state.time;
    const p = positionAt(t);
    const v = velocityAt(t);
    const speed = v.length();

    dom.hudT.textContent = Q.fixed(t, 2);
    dom.hudVx.textContent = `${Q.fixed(d.vx, 2)} m/s`;
    dom.hudVy.textContent = `${Q.fixed(v.y, 2)} m/s`;
    dom.hudV.textContent = `${Q.fixed(speed, 2)} m/s`;
    dom.timeVal.textContent = `${Q.fixed(t, 2)} s`;
    dom.timeInput.value = String(t);
    Q.updateRangeFill(dom.timeInput);

    ball.position.copy(p);
    ballGlow.position.copy(p);
    ball.visible = true;
    ballGlow.visible = true;
    updateTrail(t);
    updateVectors(p, v);
    updateStrobeVisuals(t);

    const atEnd = t >= d.duration - 0.008;
    landingRing.visible = atEnd;
    landingRing.position.set(d.range, 0.03, 0);
    if (atEnd) {
      const pulse = 1 + 0.16 * Math.sin(state.clock * 5.2);
      landingRing.scale.set(pulse, pulse, 1);
      landingRing.material.opacity = 0.42 + 0.12 * Math.sin(state.clock * 4.1);
    }

    if (t <= 0.02) {
      dom.note.textContent = '点击播放，观察水平速度保持不变，而竖直速度随重力不断改变。频闪点的水平间距相等，竖直间距先变小后变大。';
    } else if (t < d.apexTime - 0.03) {
      dom.note.textContent = '上升阶段：vₓ 保持不变，vᵧ 逐渐减小。频闪点的竖直间距越来越小，接近最高点时几乎只水平移动。';
    } else if (t < d.apexTime + 0.06) {
      dom.note.textContent = '最高点附近：vᵧ = 0，合速度只剩水平分量 vₓ。此刻频闪点在这里最密集。';
    } else {
      dom.note.textContent = '下落阶段：vₓ 仍保持不变，vᵧ 变为负值并逐渐增大。竖直方向相邻频闪点的间距重新变大。';
    }
  }

  function refreshStatic() {
    const d = state.data;
    dom.angleVal.textContent = `${Q.fixed(state.angle, 0)}°`;
    dom.speedVal.textContent = `${Q.fixed(state.speed, 1)} m/s`;
    dom.range.textContent = `${Q.fixed(d.range, 2)} m`;
    dom.apex.textContent = `${Q.fixed(d.apex, 2)} m`;
    dom.duration.textContent = `${Q.fixed(d.duration, 2)} s`;
    dom.strobeCount.textContent = String(d.strobeCount);
    dom.timeInput.max = d.duration.toFixed(2);
  }

  function refreshAll(resetTime) {
    state.data = computeData();
    if (resetTime) state.time = 0;
    state.time = Q.clamp(state.time, 0, state.data.duration);
    rebuildPreviewAndMeasures();
    rebuildStrobePoints();
    updateBarrel();
    refreshStatic();
    fitCamera();
    refreshLive();
  }

  /* ============================ 播放控制 ============================ */

  function setPlaying(playing) {
    state.playing = playing;
    dom.playBtn.classList.toggle('is-playing', playing);
    dom.playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
  }

  function togglePlay() {
    if (state.playing) {
      setPlaying(false);
      return;
    }
    if (state.time >= state.data.duration - 0.005) {
      state.time = 0;
      refreshLive();
    }
    setPlaying(true);
  }

  function setTime(value) {
    state.time = Q.clamp(value, 0, state.data.duration);
    refreshLive();
  }

  /* ============================ 事件绑定 ============================ */

  function bindEvents() {
    Q.bindRange(dom.angle, function (value) {
      setPlaying(false);
      state.angle = value;
      refreshAll(true);
    });

    Q.bindRange(dom.speed, function (value) {
      setPlaying(false);
      state.speed = value;
      refreshAll(true);
    });

    dom.timeInput.addEventListener('input', function () {
      setPlaying(false);
      setTime(Number(dom.timeInput.value));
    });

    dom.playBtn.addEventListener('click', togglePlay);

    dom.resetBtn.addEventListener('click', function () {
      setPlaying(false);
      setTime(0);
    });

    dom.viewBtn.addEventListener('click', function () {
      fitCamera();
    });

    dom.strobeToggle.addEventListener('change', function () {
      state.showStrobe = dom.strobeToggle.checked;
      strobeGroup.visible = state.showStrobe;
    });

    dom.vectorsToggle.addEventListener('change', function () {
      state.showVectors = dom.vectorsToggle.checked;
      vectorsGroup.visible = state.showVectors;
    });
  }

  /* ============================ 帧循环 ============================ */

  function tick(dt) {
    state.clock += dt;
    if (state.playing) {
      const next = state.time + dt;
      if (next >= state.data.duration) {
        setTime(state.data.duration);
        setPlaying(false);
      } else {
        setTime(next);
      }
    } else {
      // 静止时仍让落地涟漪轻微呼吸
      if (landingRing.visible) {
        const pulse = 1 + 0.16 * Math.sin(state.clock * 5.2);
        landingRing.scale.set(pulse, pulse, 1);
        landingRing.material.opacity = 0.42 + 0.12 * Math.sin(state.clock * 4.1);
      }
      ball.rotation.y += dt * 0.4;
    }
  }

  /* ============================ 初始化 ============================ */

  function init() {
    if (state.initialized) return;

    dom.stage = document.getElementById('stage-oblique');
    dom.hudT = document.getElementById('ob-hud-t');
    dom.hudVx = document.getElementById('ob-hud-vx');
    dom.hudVy = document.getElementById('ob-hud-vy');
    dom.hudV = document.getElementById('ob-hud-v');
    dom.angle = document.getElementById('ob-angle');
    dom.speed = document.getElementById('ob-speed');
    dom.angleVal = document.getElementById('ob-angle-val');
    dom.speedVal = document.getElementById('ob-speed-val');
    dom.playBtn = document.getElementById('ob-play');
    dom.timeInput = document.getElementById('ob-time');
    dom.timeVal = document.getElementById('ob-time-val');
    dom.resetBtn = document.getElementById('ob-reset');
    dom.viewBtn = document.getElementById('ob-view');
    dom.strobeToggle = document.getElementById('ob-strobe');
    dom.vectorsToggle = document.getElementById('ob-vectors');
    dom.range = document.getElementById('ob-range');
    dom.apex = document.getElementById('ob-apex');
    dom.duration = document.getElementById('ob-duration');
    dom.strobeCount = document.getElementById('ob-strobe-count');
    dom.note = document.getElementById('ob-note');

    state.angle = Number(dom.angle.value);
    state.speed = Number(dom.speed.value);
    state.showStrobe = dom.strobeToggle.checked;
    state.showVectors = dom.vectorsToggle.checked;

    state.data = computeData();
    buildScene();
    refreshAll(true);
    bindEvents();

    setPlaying(false);
    state.initialized = true;
  }

  Q.registerModule('oblique', {
    init,
    show() {
      if (!state.initialized) return;
      setPlaying(false);
      requestAnimationFrame(function () {
        if (stage) stage.resize();
      });
    },
    hide() {
      setPlaying(false);
    },
    tick(dt) {
      tick(dt);
    },
    render() {
      if (stage) Q.renderStage(stage);
    }
  });

})(window);
