/* ==========================================================================
   模块 03-B · 暴雨中的拱桥通航
   --------------------------------------------------------------------------
   桥拱截面：y = 5.6 − 0.22x²（−4.6 ≤ x ≤ 4.6）
   x 为航道中心横向偏移，w 为水位，H 为船体总高。
   净空 d 取船体外侧上缘处：d = 桥拱高度 − 水位；当 d ≥ H 时可安全通过。
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const THREE = global.THREE;

  const ARCH_A = 0.22;
  const ARCH_TOP = 5.6;
  const ARCH_HALF = 4.6;
  const BRIDGE_DEPTH = 5.4;
  const BOAT_START = 6.6;
  const BOAT_STOP = 4.55;
  const BOAT_END = -8.8;
  const BOAT_WIDTH = 1.24;
  const BOAT_LENGTH = 3.1;
  const BOAT_HALF = BOAT_WIDTH / 2;

  const state = {
    initialized: false,
    water: 0.9,
    renderWater: 0.9,
    boatH: 3.4,
    lane: 0,
    sailing: false,
    result: 'idle',
    boatZ: BOAT_START,
    rainOn: false,
    storming: false,
    stormTimer: 0,
    stormSailStarted: false,
    time: 0,
    builtBoatH: null,
    data: null
  };

  const dom = {};
  let stage;
  let waterMesh;
  let waterTexture;
  let boatGroup;
  let rain;
  let rainPositions;
  let rainSpeeds;
  let rainLengths;
  let measureGroup;
  let bridgeGroup;
  let axesGroup;
  let axesYTube;
  let axesYArrow;
  let axesYLabel;
  let axesYTicks = [];

  /* ============================ 判定计算 ============================ */

  function archHeightAt(x) {
    return ARCH_TOP - ARCH_A * x * x;
  }

  function computeData() {
    const edgeX = Math.abs(state.lane) + BOAT_HALF;
    const arch = archHeightAt(edgeX);
    const clearance = arch - state.water;
    const margin = clearance - state.boatH;
    return {
      edgeX,
      arch,
      clearance,
      margin,
      safe: margin >= -1e-6,
      criticalWater: arch - state.boatH
    };
  }

  /* ============================ 程序化贴图 ============================ */

  function makeStoneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#384a51';
    ctx.fillRect(0, 0, 512, 512);

    const rows = 9;
    const rowH = 512 / rows;
    for (let row = 0; row < rows; row += 1) {
      const offset = row % 2 === 0 ? 0 : -58;
      for (let col = -1; col < 6; col += 1) {
        const x = col * 116 + offset;
        const shade = 48 + Math.floor(Math.random() * 20);
        ctx.fillStyle = `rgb(${shade}, ${shade + 19}, ${shade + 25})`;
        ctx.fillRect(x + 3, row * rowH + 3, 110, rowH - 6);

        ctx.fillStyle = 'rgba(196, 227, 227, 0.045)';
        ctx.fillRect(x + 8, row * rowH + 7, 100, 2);
      }
    }

    // 湿润的深色水痕
    for (let i = 0; i < 26; i += 1) {
      ctx.fillStyle = `rgba(6, 20, 24, ${0.02 + Math.random() * 0.06})`;
      ctx.fillRect(Math.random() * 512, 0, 2 + Math.random() * 8, 512);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2.1, 1.5);
    texture.anisotropy = 4;
    return texture;
  }

  function makeWaterTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 512, 512);
    gradient.addColorStop(0, '#0b3a49');
    gradient.addColorStop(0.5, '#0e5364');
    gradient.addColorStop(1, '#082e3b');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 512);

    ctx.lineCap = 'round';
    for (let i = 0; i < 95; i += 1) {
      const y = Math.random() * 512;
      const x = Math.random() * 512;
      const width = 30 + Math.random() * 110;
      ctx.strokeStyle = `rgba(140, 238, 227, ${0.025 + Math.random() * 0.075})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + width * 0.3, y - 4, x + width * 0.7, y + 5, x + width, y);
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 5);
    return texture;
  }

  /* ============================ 3D 场景 ============================ */

  function buildBridge() {
    bridgeGroup = new THREE.Group();

    const shape = new THREE.Shape();
    shape.moveTo(-5.45, -1.25);
    shape.lineTo(5.45, -1.25);
    shape.lineTo(5.45, 6.2);
    shape.lineTo(-5.45, 6.2);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-ARCH_HALF, -1.02);
    hole.lineTo(-ARCH_HALF, archHeightAt(-ARCH_HALF));
    const archSamples = 72;
    for (let i = 1; i <= archSamples; i += 1) {
      const x = -ARCH_HALF + (i / archSamples) * ARCH_HALF * 2;
      hole.lineTo(x, archHeightAt(x));
    }
    hole.lineTo(ARCH_HALF, -1.02);
    hole.closePath();
    shape.holes.push(hole);

    const stoneMaterial = new THREE.MeshStandardMaterial({
      map: makeStoneTexture(),
      color: 0xc5d2d2,
      roughness: 0.88,
      metalness: 0.03
    });

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: BRIDGE_DEPTH,
      bevelEnabled: false,
      steps: 1,
      curveSegments: 72
    });
    geometry.translate(0, 0, -BRIDGE_DEPTH / 2);
    const bridgeBody = new THREE.Mesh(geometry, stoneMaterial);
    bridgeGroup.add(bridgeBody);

    // 桥面
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(10.9, 0.1, 5.02),
      new THREE.MeshStandardMaterial({ color: 0x1c343b, roughness: 0.92, metalness: 0.03 })
    );
    road.position.set(0, 6.25, 0);
    bridgeGroup.add(road);

    const dashPoints = [];
    for (let x = -4.6; x < 4.6; x += 0.75) {
      dashPoints.push(new THREE.Vector3(x, 6.31, 0));
      dashPoints.push(new THREE.Vector3(x + 0.38, 6.31, 0));
    }
    bridgeGroup.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(dashPoints),
      new THREE.LineBasicMaterial({ color: 0xd9f5f0, transparent: true, opacity: 0.2, depthWrite: false })
    ));

    // 两侧护栏
    const parapetMat = new THREE.MeshStandardMaterial({ color: 0x53666a, roughness: 0.8, metalness: 0.05 });
    [-2.62, 2.62].forEach(function (z) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.42, 0.17), parapetMat);
      parapet.position.set(0, 6.48, z);
      bridgeGroup.add(parapet);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(10.98, 0.08, 0.25),
        new THREE.MeshStandardMaterial({ color: 0x738487, roughness: 0.7 })
      );
      cap.position.set(0, 6.72, z);
      bridgeGroup.add(cap);
    });

    // 桥拱发光描边（前后两面）
    const archFront = [];
    const archBack = [];
    for (let i = 0; i <= 90; i += 1) {
      const x = -ARCH_HALF + (i / 90) * ARCH_HALF * 2;
      const y = archHeightAt(x);
      archFront.push(new THREE.Vector3(x, y, BRIDGE_DEPTH / 2 + 0.012));
      archBack.push(new THREE.Vector3(x, y, -BRIDGE_DEPTH / 2 - 0.012));
    }
    bridgeGroup.add(Q.makeTube(archFront, 0x3ee0c6, 0.019, {
      emissive: 0.46,
      opacity: 0.76,
      segments: 110
    }));
    bridgeGroup.add(Q.makeTube(archBack, 0x3ee0c6, 0.015, {
      emissive: 0.25,
      opacity: 0.32,
      segments: 110
    }));

    // 拱脚竖线
    [-ARCH_HALF, ARCH_HALF].forEach(function (x) {
      [BRIDGE_DEPTH / 2 + 0.014, -BRIDGE_DEPTH / 2 - 0.014].forEach(function (z) {
        const endLine = Q.makeLine(
          [new THREE.Vector3(x, archHeightAt(x), z), new THREE.Vector3(x, -0.2, z)],
          0x3ee0c6,
          z > 0 ? 0.42 : 0.18
        );
        if (endLine) bridgeGroup.add(endLine);
      });
    });

    // 拱顶宝石标记
    const keystone = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffc857,
        emissive: 0xffc857,
        emissiveIntensity: 0.9,
        roughness: 0.25
      })
    );
    keystone.position.set(0, ARCH_TOP + 0.08, BRIDGE_DEPTH / 2 + 0.05);
    bridgeGroup.add(keystone);

    // 桥灯
    [-4.15, 0, 4.15].forEach(function (x) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.024, 0.62, 8),
        new THREE.MeshStandardMaterial({ color: 0x253c42, roughness: 0.55, metalness: 0.5 })
      );
      post.position.set(x, 7.05, 2.72);
      bridgeGroup.add(post);

      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffdda0 })
      );
      lamp.position.set(x, 7.39, 2.72);
      bridgeGroup.add(lamp);

      const glow = Q.makeGlowSprite(0xffc857, 0.55, 0.3);
      glow.position.copy(lamp.position);
      bridgeGroup.add(glow);
    });

    // 桥洞里的淡青色补光
    const archLight = new THREE.PointLight(0x4bd9d4, 0.8, 12, 2);
    archLight.position.set(0, 3.8, 2.8);
    bridgeGroup.add(archLight);

    stage.scene.add(bridgeGroup);
    Q.setShadows(bridgeGroup, { cast: true, receive: true });
  }

  function buildWater() {
    const riverbed = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 40),
      new THREE.MeshStandardMaterial({ color: 0x04171e, roughness: 1, metalness: 0 })
    );
    riverbed.rotation.x = -Math.PI / 2;
    riverbed.position.y = -1.05;
    riverbed.receiveShadow = true;
    stage.scene.add(riverbed);

    waterTexture = makeWaterTexture();
    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTexture,
      color: 0x1a8392,
      emissive: 0x06252f,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.86,
      roughness: 0.24,
      metalness: 0.52,
      side: THREE.DoubleSide
    });

    waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(28, 34), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = state.renderWater;
    waterMesh.receiveShadow = true;
    stage.scene.add(waterMesh);

    // 水面细碎高光
    const sheen = new THREE.Mesh(
      new THREE.PlaneGeometry(27.7, 33.7),
      new THREE.MeshBasicMaterial({
        color: 0x78e4dd,
        transparent: true,
        opacity: 0.035,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.y = 0.012;
    waterMesh.add(sheen);
  }

  function buildRain() {
    const count = 760;
    rainPositions = new Float32Array(count * 2 * 3);
    rainSpeeds = new Float32Array(count);
    rainLengths = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const x = (Math.random() - 0.5) * 28;
      const y = Math.random() * 15;
      const z = (Math.random() - 0.5) * 34;
      const length = 0.28 + Math.random() * 0.48;
      const idx = i * 6;
      rainPositions[idx] = x;
      rainPositions[idx + 1] = y;
      rainPositions[idx + 2] = z;
      rainPositions[idx + 3] = x + 0.06;
      rainPositions[idx + 4] = y - length;
      rainPositions[idx + 5] = z;
      rainSpeeds[i] = 8 + Math.random() * 8;
      rainLengths[i] = length;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const material = new THREE.LineBasicMaterial({
      color: 0xa9eaff,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    rain = new THREE.LineSegments(geometry, material);
    rain.frustumCulled = false;
    rain.visible = false;
    stage.scene.add(rain);
  }

  function buildBoat() {
    Q.clearGroup(boatGroup);
    const H = state.boatH;
    const draft = 0.14;

    // 船只抽象为立方体：顶面恰好位于 H 处，底部微微没入水面
    const boxGeo = new THREE.BoxGeometry(BOAT_WIDTH, H + draft, BOAT_LENGTH);
    const box = new THREE.Mesh(
      boxGeo,
      new THREE.MeshStandardMaterial({ color: 0xd3e0da, roughness: 0.5, metalness: 0.1 })
    );
    box.position.y = H / 2 - draft / 2;
    boatGroup.add(box);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: 0x24464e, transparent: true, opacity: 0.5, depthWrite: false })
    );
    edges.position.copy(box.position);
    boatGroup.add(edges);

    const boatContact = Q.makeContactShadow(1.65, 3.45, 0.3);
    boatContact.position.set(0, 0.006, 0);
    boatGroup.add(boatContact);

    Q.setShadows(boatGroup, { cast: true, receive: true });
    state.builtBoatH = H;
    setBoatPose(true);
  }

  function setBoatPose(noBob) {
    if (!boatGroup) return;
    const bob = noBob ? 0 : Math.sin(state.time * 2.05) * 0.028;
    boatGroup.position.set(state.lane, state.renderWater + bob, state.boatZ);
    boatGroup.rotation.z = noBob ? 0 : Math.sin(state.time * 1.6) * 0.008;
    boatGroup.rotation.x = 0;
  }

  /* ============================ 桥下坐标轴 ============================ */

  function buildAxes() {
    axesGroup = new THREE.Group();
    axesGroup.position.z = BRIDGE_DEPTH / 2 + 0.07;

    const xColor = 0x7fd8e2;
    const hColor = 0xffc857;
    const xMat = new THREE.MeshBasicMaterial({ color: xColor, transparent: true, opacity: 0.8, depthWrite: false });
    const hMat = new THREE.MeshBasicMaterial({ color: hColor, transparent: true, opacity: 0.86, depthWrite: false });
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x9fbdc6, transparent: true, opacity: 0.55, depthWrite: false });

    // x 轴：横向偏移
    const xAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 10.1, 8), xMat);
    xAxis.rotation.z = Math.PI / 2;
    axesGroup.add(xAxis);

    const xTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 12), xMat.clone());
    xTip.position.set(5.13, 0, 0);
    xTip.rotation.z = -Math.PI / 2;
    axesGroup.add(xTip);

    // h 轴：离水面高度（长度随水位自动调整）
    axesYTube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 1, 8), hMat);
    axesGroup.add(axesYTube);

    axesYArrow = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.24, 12), hMat.clone());
    axesGroup.add(axesYArrow);

    const origin = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xe8f6f6, depthWrite: false })
    );
    origin.position.z = 0.01;
    axesGroup.add(origin);

    // x 轴刻度与数字
    for (let x = -4; x <= 4; x += 1) {
      if (x === 0) continue;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.15, 0.016), tickMat);
      tick.position.set(x, 0, 0.004);
      axesGroup.add(tick);
      if (x % 2 === 0) {
        const label = Q.makeLabelSprite(String(x).replace('-', '−'), {
          worldHeight: 0.38,
          color: '#b8d6e0',
          font: '500 34px "Segoe UI", "Microsoft YaHei", sans-serif',
          paddingX: 10,
          paddingY: 8,
          height: 46,
          depthTest: true
        });
        label.position.set(x, 0.3, 0.02);
        axesGroup.add(label);
      }
    }

    // h 轴刻度与数字
    axesYTicks = [];
    for (let h = 1; h <= 5; h += 1) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.016, 0.016), tickMat);
      tick.position.set(0, h, 0.004);
      axesGroup.add(tick);

      const label = Q.makeLabelSprite(String(h), {
        worldHeight: 0.38,
        color: '#d0e4ea',
        font: '500 34px "Segoe UI", "Microsoft YaHei", sans-serif',
        paddingX: 10,
        paddingY: 8,
        height: 46,
        depthTest: true
      });
      label.position.set(-0.34, h, 0.02);
      axesGroup.add(label);
      axesYTicks.push({ tick, label, h });
    }

    // 轴名与原点
    const xName = Q.makeLabelSprite('x', {
      worldHeight: 0.58,
      color: '#c6f2f4',
      font: 'italic 500 54px Georgia',
      paddingX: 8,
      paddingY: 6,
      height: 64,
      depthTest: true
    });
    xName.position.set(5.48, 0.06, 0.02);
    axesGroup.add(xName);

    axesYLabel = Q.makeLabelSprite('h', {
      worldHeight: 0.58,
      color: '#ffe2a3',
      font: 'italic 500 54px Georgia',
      paddingX: 8,
      paddingY: 6,
      height: 64,
      depthTest: true
    });
    axesGroup.add(axesYLabel);

    const originLabel = Q.makeLabelSprite('O', {
      worldHeight: 0.36,
      color: '#dfeef2',
      font: 'italic 500 44px Georgia',
      paddingX: 8,
      paddingY: 6,
      height: 58,
      depthTest: true
    });
    originLabel.position.set(-0.3, 0.2, 0.02);
    axesGroup.add(originLabel);

    stage.scene.add(axesGroup);
    updateAxes();
  }

  function updateAxes() {
    if (!axesGroup) return;
    const waterY = state.renderWater + 0.03;
    axesGroup.position.y = waterY;

    // 纵轴顶端始终略高于拱顶
    const top = Math.max(0.9, ARCH_TOP + 0.36 - waterY);
    axesYTube.scale.y = top;
    axesYTube.position.y = top / 2;
    axesYArrow.position.y = top + 0.01;
    axesYLabel.position.set(0.29, top + 0.38, 0.02);

    axesYTicks.forEach(function (entry) {
      const visible = entry.h <= top - 0.06;
      entry.tick.visible = visible;
      entry.label.visible = visible;
    });
  }

  function buildScene() {
    stage = Q.createThreeStage(dom.stage, {
      camera: [7.2, 7.1, 16.4],
      target: [0, 2.7, 0],
      minDistance: 8,
      maxDistance: 38,
      maxPolarAngle: Math.PI * 0.49,
      label: '暴雨拱桥通航三维场景'
    });

    buildWater();
    buildRain();
    buildBridge();
    buildAxes();

    measureGroup = new THREE.Group();
    stage.scene.add(measureGroup);

    boatGroup = new THREE.Group();
    stage.scene.add(boatGroup);
    buildBoat();

    Q.addFloorGrid(stage.scene, {
      size: 34,
      divisions: 34,
      y: -1.12,
      majorColor: 0x274a57,
      minorColor: 0x122b34,
      opacity: 0.12
    });
    stage.setShadowFocus([0, 3.0, 0], 17);
  }

  /* ============================ 净空标尺 ============================ */

  function updateMeasure(data) {
    Q.clearGroup(measureGroup);
    const color = data.safe ? 0x3ee0c6 : 0xff7c7c;
    const topY = data.arch;
    const bottomY = state.water;
    if (topY - bottomY < 0.02) return;

    // 净空取船体外侧上缘（靠近拱壁的一侧），而不是航道中心
    const measureX = state.lane >= 0 ? data.edgeX : -data.edgeX;
    const measureZ = BRIDGE_DEPTH / 2 + 0.36;

    const line = Q.makeDashedLine(
      [
        new THREE.Vector3(measureX, bottomY, measureZ),
        new THREE.Vector3(measureX, topY, measureZ)
      ],
      color,
      0.72,
      0.13,
      0.1
    );
    if (line) {
      line.renderOrder = 6;
      measureGroup.add(line);
    }

    const capMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    [bottomY, topY].forEach(function (y) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), capMat);
      cap.position.set(measureX, y, measureZ);
      cap.renderOrder = 5;
      measureGroup.add(cap);
    });

    const label = Q.makeLabelSprite(`d = ${Q.fixed(data.clearance, 2)} m`, {
      worldHeight: 0.28,
      color: data.safe ? '#aafff1' : '#ffd3d3',
      bg: 'rgba(6,18,24,0.68)',
      border: data.safe ? 'rgba(62,224,198,0.22)' : 'rgba(255,124,124,0.24)',
      font: '600 38px "Segoe UI", "Microsoft YaHei", sans-serif',
      paddingX: 16,
      paddingY: 9,
      height: 60
    });
    label.position.set(
      Q.clamp(measureX + (measureX >= 0 ? 0.96 : -0.96), -4.4, 4.4),
      (topY + bottomY) / 2,
      measureZ + 0.08
    );
    measureGroup.add(label);
  }

  /* ============================ 界面同步 ============================ */

  function statusCopy(data) {
    if (state.sailing) {
      if (data.safe) {
        return {
          stage: '通航中 · 正在穿过桥洞',
          badge: '通航中',
          tone: 'amber',
          state: 'amber'
        };
      }
      return {
        stage: '通航中 · 净空不足，船只将在桥外停航',
        badge: '通航中',
        tone: 'amber',
        state: 'danger'
      };
    }
    if (state.result === 'success') {
      return {
        stage: '通航成功 · 船体安全穿过桥洞',
        badge: '通行成功',
        tone: 'teal',
        state: 'safe'
      };
    }
    if (state.result === 'fail') {
      return {
        stage: '通航失败 · 船只在桥外停航',
        badge: '通行失败',
        tone: 'coral',
        state: 'danger'
      };
    }
    if (state.storming) {
      return {
        stage: '暴雨来袭 · 水位上涨，桥下净空正在减小',
        badge: '暴雨预警',
        tone: 'amber',
        state: 'amber'
      };
    }
    if (!data.safe) {
      return {
        stage: `禁止通行 · 净空 ${Q.fixed(data.clearance, 2)} m 小于船高 ${Q.fixed(state.boatH, 2)} m`,
        badge: '禁止通行',
        tone: 'coral',
        state: 'danger'
      };
    }
    return {
      stage: `等待出航 · 净空余量 ${Q.fixed(data.margin, 2)} m`,
      badge: '可以通行',
      tone: 'teal',
      state: 'safe'
    };
  }

  function refreshReadouts() {
    const data = state.data;
    const status = statusCopy(data);

    dom.waterVal.textContent = `${Q.fixed(state.water, 2)} m`;
    dom.boatVal.textContent = `${Q.fixed(state.boatH, 2)} m`;
    dom.laneVal.textContent = `${state.lane >= 0 ? '+' : '−'}${Q.fixed(Math.abs(state.lane), 2)} m`;

    dom.hudWater.textContent = `${Q.fixed(state.water, 2)} m`;
    dom.hudClearance.textContent = `${Q.fixed(data.clearance, 2)} m`;
    dom.hudBoat.textContent = `${Q.fixed(state.boatH, 2)} m`;

    dom.archY.textContent = `${Q.fixed(data.arch, 2)} m`;
    dom.clearance.textContent = `${Q.fixed(data.clearance, 2)} m`;
    dom.boatHeight.textContent = `${Q.fixed(state.boatH, 2)} m`;
    dom.margin.textContent = `${data.margin >= 0 ? '+' : '−'}${Q.fixed(Math.abs(data.margin), 2)} m`;
    dom.margin.classList.remove('is-good', 'is-warn', 'is-bad');
    dom.margin.classList.add(data.margin > 0.3 ? 'is-good' : data.margin >= 0 ? 'is-warn' : 'is-bad');

    Q.setChip(dom.result, status.tone, status.badge);
    dom.stageStatus.textContent = status.stage;
    Q.setSceneFormulaState(dom.stageStatus, status.state);
    dom.note.textContent = buildNote(data);
  }

  function buildNote(data) {
    if (state.sailing) {
      return data.safe
        ? '船体总高小于拱下净空，船只正在通过桥洞。观察船顶与拱顶之间的剩余距离。'
        : '净空不足，船只会在桥洞外停航。可降低水位、减小船高，或把航道移向拱顶正中。';
    }
    if (state.result === 'success') {
      return `本次通航净空 ${Q.fixed(data.clearance, 2)} m > 船高 ${Q.fixed(state.boatH, 2)} m，安全通过。继续提高水位，寻找使 d = H 的临界值。`;
    }
    if (state.result === 'fail') {
      if (data.criticalWater >= 0.2 - 1e-6) {
        return `船在桥外停航：净空 ${Q.fixed(data.clearance, 2)} m，船高 ${Q.fixed(state.boatH, 2)} m，还差 ${Q.fixed(Math.max(0, -data.margin), 2)} m。使水位低于 ${Q.fixed(data.criticalWater, 2)} m 才能从这里通过。`;
      }
      return `船在桥外停航：净空 ${Q.fixed(data.clearance, 2)} m，船高 ${Q.fixed(state.boatH, 2)} m，还差 ${Q.fixed(Math.max(0, -data.margin), 2)} m。请把航道移向桥洞中央，或减小船高。`;
    }
    if (state.storming) {
      return '暴雨演示会把水位推到 3.20 m，并自动发出一次通航请求。观察水位、净空和船高之间的大小关系。';
    }
    if (!data.safe) {
      if (data.criticalWater >= 0.2 - 1e-6) {
        return `当前净空 ${Q.fixed(data.clearance, 2)} m，小于船高 ${Q.fixed(state.boatH, 2)} m。把水位降到 ${Q.fixed(data.criticalWater, 2)} m 以下，或重新选择航道。`;
      }
      return `当前净空 ${Q.fixed(data.clearance, 2)} m，小于船高 ${Q.fixed(state.boatH, 2)} m。这条航道已无法通过，请把航道移向桥洞中央，或减小船高。`;
    }
    return `船体总高 ${Q.fixed(state.boatH, 2)} m，拱下净空 ${Q.fixed(data.clearance, 2)} m，安全余量 ${Q.fixed(data.margin, 2)} m。可以单次通航，或开启暴雨演示。`;
  }

  function refreshMath() {
    const data = state.data;
    const sign = data.margin >= 0 ? '>' : '<';
    const marginText = (data.margin >= 0 ? '+' : '') + Q.fmt(data.margin, 2);
    const body = String.raw`\begin{aligned}
      x_{\text{边}} &= |x|+${Q.fmt(BOAT_HALF, 2)}=${Q.fmt(data.edgeX, 2)}\\
      y &= 5.6-0.22\times(${Q.fmt(data.edgeX, 2)})^{2}=${Q.fmt(data.arch, 2)}\\
      d-H &= (y-w)-H=(${Q.fmt(data.arch, 2)}-${Q.fmt(state.water, 2)})-${Q.fmt(state.boatH, 2)}=${marginText}\;${sign}\;0
    \end{aligned}`;
    Q.setMath(dom.formula, `$$${body}$$`, 100);
  }

  function refreshAll() {
    state.data = computeData();
    if (!boatGroup) return;
    if (state.builtBoatH === null || Math.abs(state.builtBoatH - state.boatH) > 1e-4) {
      buildBoat();
    }
    setBoatPose(true);
    updateMeasure(state.data);
    refreshReadouts();
    refreshMath();
  }

  /* ============================ 通航流程 ============================ */

  function resetVoyage() {
    state.sailing = false;
    state.result = 'idle';
    state.boatZ = BOAT_START;
    state.stormSailStarted = false;
    setBoatPose(true);
  }

  function startSail(auto) {
    state.storming = false;
    state.stormSailStarted = true;
    state.sailing = true;
    state.result = 'sailing';
    state.boatZ = BOAT_START;
    state.data = computeData();
    refreshReadouts();
    dom.stageStatus.textContent = state.data.safe
      ? '通航中 · 船只正驶向桥洞'
      : '通航中 · 净空不足，准备在桥外停航';
    Q.setSceneFormulaState(dom.stageStatus, state.data.safe ? 'amber' : 'danger');
    Q.setChip(dom.result, 'amber', auto ? '暴雨通航' : '通航中');
  }

  function cancelAnimationState() {
    state.rainOn = false;
    state.storming = false;
    state.stormTimer = 0;
    state.stormSailStarted = false;
    if (rain) rain.visible = false;
  }

  function startStorm() {
    cancelAnimationState();
    state.water = 3.2;
    dom.water.value = '3.2';
    Q.updateRangeFill(dom.water);
    state.sailing = false;
    state.result = 'idle';
    state.boatZ = BOAT_START;
    state.renderWater = Math.min(state.renderWater, 2.7);
    state.rainOn = true;
    state.storming = true;
    state.stormTimer = 0;
    state.stormSailStarted = false;
    if (rain) rain.visible = true;
    refreshAll();
    dom.stageStatus.textContent = '暴雨来袭 · 水位上涨，桥下净空正在减小';
    Q.setSceneFormulaState(dom.stageStatus, 'danger');
    Q.setChip(dom.result, 'amber', '暴雨预警');
  }

  function resetAll() {
    cancelAnimationState();
    state.water = 0.9;
    state.renderWater = 0.9;
    state.boatH = 3.4;
    state.lane = 0;
    state.sailing = false;
    state.result = 'idle';
    state.boatZ = BOAT_START;

    dom.water.value = '0.9';
    dom.boat.value = '3.4';
    dom.lane.value = '0';
    Q.updateRangeFill(dom.water);
    Q.updateRangeFill(dom.boat);
    Q.updateRangeFill(dom.lane);
    if (waterMesh) waterMesh.position.y = state.renderWater;

    state.builtBoatH = null;
    refreshAll();
  }

  /* ============================ 帧循环 ============================ */

  function updateRain(dt) {
    if (!rain || !rain.visible) return;
    for (let i = 0; i < rainSpeeds.length; i += 1) {
      const idx = i * 6;
      let x = rainPositions[idx] + dt * 0.55;
      let y = rainPositions[idx + 1] - rainSpeeds[i] * dt;
      const z = rainPositions[idx + 2];
      if (x > 14) x = -14;
      if (y < state.renderWater - 0.1) {
        y = 12 + Math.random() * 4;
        x = (Math.random() - 0.5) * 28;
      }
      rainPositions[idx] = x;
      rainPositions[idx + 1] = y;
      rainPositions[idx + 2] = z;
      rainPositions[idx + 3] = x + 0.06;
      rainPositions[idx + 4] = y - rainLengths[i];
      rainPositions[idx + 5] = z;
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }

  function tick(dt) {
    state.time += dt;

    // 水面平滑逼近目标水位
    const diff = state.water - state.renderWater;
    if (Math.abs(diff) > 0.002) {
      state.renderWater += diff * Math.min(1, dt * 4.2);
      if (waterMesh) waterMesh.position.y = state.renderWater;
    } else if (state.renderWater !== state.water) {
      state.renderWater = state.water;
      if (waterMesh) waterMesh.position.y = state.renderWater;
    }

    if (waterTexture) {
      waterTexture.offset.x += dt * 0.012;
      waterTexture.offset.y += dt * 0.036;
    }

    updateAxes();
    updateRain(dt);

    // 暴雨上涨完成后自动请求通航
    if (state.storming) {
      state.stormTimer += dt;
      if (
        !state.stormSailStarted &&
        state.stormTimer > 2.2 &&
        Math.abs(state.renderWater - state.water) < 0.06
      ) {
        startSail(true);
      }
    }

    if (state.sailing) {
      state.boatZ -= dt * 3.15;
      const data = state.data || computeData();
      if (!data.safe && state.boatZ <= BOAT_STOP) {
        state.boatZ = BOAT_STOP;
        state.sailing = false;
        state.result = 'fail';
        refreshAll();
      } else if (data.safe && state.boatZ <= BOAT_END) {
        state.boatZ = BOAT_END;
        state.sailing = false;
        state.result = 'success';
        refreshAll();
      }
    }

    setBoatPose(false);
  }

  /* ============================ 事件绑定 ============================ */

  function bindEvents() {
    Q.bindRange(dom.water, function (value) {
      cancelAnimationState();
      state.water = value;
      state.renderWater = Math.min(state.renderWater, value + 0.6);
      resetVoyage();
      refreshAll();
    });

    Q.bindRange(dom.boat, function (value) {
      cancelAnimationState();
      state.boatH = value;
      state.builtBoatH = null;
      resetVoyage();
      refreshAll();
    });

    Q.bindRange(dom.lane, function (value) {
      cancelAnimationState();
      state.lane = value;
      resetVoyage();
      refreshAll();
    });

    dom.stormBtn.addEventListener('click', startStorm);

    dom.sailBtn.addEventListener('click', function () {
      if (state.sailing) {
        state.sailing = false;
        state.result = 'idle';
        state.boatZ = BOAT_START;
        refreshAll();
        return;
      }
      cancelAnimationState();
      resetVoyage();
      startSail(false);
    });

    dom.resetBtn.addEventListener('click', resetAll);
    dom.resetView.addEventListener('click', function () {
      stage.resetView();
    });
  }

  function init() {
    if (state.initialized) return;

    dom.stage = document.getElementById('stage-bridge');
    dom.water = document.getElementById('bridge-water');
    dom.boat = document.getElementById('bridge-boat');
    dom.lane = document.getElementById('bridge-lane');
    dom.waterVal = document.getElementById('bridge-water-val');
    dom.boatVal = document.getElementById('bridge-boat-val');
    dom.laneVal = document.getElementById('bridge-lane-val');
    dom.hudWater = document.getElementById('bridge-hud-water');
    dom.hudClearance = document.getElementById('bridge-hud-clearance');
    dom.hudBoat = document.getElementById('bridge-hud-boat');
    dom.stageStatus = document.getElementById('bridge-status');
    dom.stormBtn = document.getElementById('bridge-storm');
    dom.sailBtn = document.getElementById('bridge-sail');
    dom.resetBtn = document.getElementById('bridge-reset');
    dom.resetView = document.getElementById('bridge-view');
    dom.result = document.getElementById('bridge-result');
    dom.formula = document.getElementById('bridge-formula');
    dom.archY = document.getElementById('bridge-arch-y');
    dom.clearance = document.getElementById('bridge-clearance');
    dom.boatHeight = document.getElementById('bridge-boat-height');
    dom.margin = document.getElementById('bridge-margin');
    dom.note = document.getElementById('bridge-note');

    state.water = Number(dom.water.value);
    state.renderWater = state.water;
    state.boatH = Number(dom.boat.value);
    state.lane = Number(dom.lane.value);

    buildScene();
    state.data = computeData();
    refreshAll();
    bindEvents();
    state.initialized = true;
  }

  Q.registerModule('bridge', {
    init,
    show() {
      if (stage) requestAnimationFrame(function () { stage.resize(); });
    },
    hide() {
      if (state.sailing) {
        state.sailing = false;
        state.result = 'idle';
        state.boatZ = BOAT_START;
        refreshAll();
      }
      if (rain) rain.visible = state.rainOn;
    },
    tick(dt) {
      tick(dt);
    },
    render() {
      if (stage) Q.renderStage(stage);
    }
  });

})(window);
