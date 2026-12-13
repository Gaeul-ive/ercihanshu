/* ==========================================================================
   QLab · 公共工具层
   --------------------------------------------------------------------------
   1. 数学格式化 / 插值 / 节流
   2. MathJax 动态公式队列（避免拖拽滑杆时反复重排）
   3. Three.js 实验台、坐标轴、曲线、标签等通用构件
   4. 模块注册与生命周期
   ========================================================================== */

(function (global) {
  'use strict';

  const THREE = global.THREE;
  const QLab = (global.QLab = global.QLab || {});

  const modules = new Map();

  /* ======================== 基础数学与格式化 ======================== */

  QLab.clamp = function (value, min, max) {
    return Math.min(max, Math.max(min, value));
  };

  QLab.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  QLab.invLerp = function (a, b, value) {
    if (a === b) return 0;
    return (value - a) / (b - a);
  };

  QLab.easeInOutCubic = function (t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  QLab.degToRad = function (deg) {
    return (deg * Math.PI) / 180;
  };

  QLab.radToDeg = function (rad) {
    return (rad * 180) / Math.PI;
  };

  /**
   * 数字格式化：默认去掉末尾无意义的 0。
   * QLab.fmt(3.14159, 2) -> "3.14"
   * QLab.fmt(10, 1)       -> "10"
   * QLab.fmt(-0.0001, 2)  -> "0"
   */
  QLab.fmt = function (value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    let text = Number(value).toFixed(digits);
    if (Number(text) === 0) text = (0).toFixed(0);
    if (text.indexOf('.') !== -1) text = text.replace(/0+$/, '').replace(/\.$/, '');
    return text;
  };

  /** 固定小数位，保留末尾 0 */
  QLab.fixed = function (value, digits = 2) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
    return Number(value).toFixed(digits);
  };

  /** 给正数加 + 号 */
  QLab.signed = function (value, digits = 2) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return (n >= 0 ? '+' : '') + QLab.fmt(n, digits);
  };

  /** 把数值转为可直接嵌入 LaTeX 的字符串（负号用数学减号） */
  QLab.texNum = function (value, digits = 2) {
    const text = QLab.fmt(value, digits);
    return text.replace('-', '-');
  };

  /** 把 HTML 中的特殊字符转义（只用于标签文本） */
  QLab.escapeHTML = function (text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  QLab.debounce = function (fn, delay = 120) {
    let timer = null;
    const wrapped = function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
    wrapped.cancel = () => clearTimeout(timer);
    wrapped.flush = function (...args) {
      clearTimeout(timer);
      fn.apply(this, args);
    };
    return wrapped;
  };

  /* ======================== MathJax 动态公式 ======================== */

  let mathChain = Promise.resolve();
  const mathTimers = new WeakMap();

  /**
   * 串行执行 typeset，防止连续调用相互覆盖。
   * 第一个参数可以是 DOM 节点或节点数组。
   */
  QLab.typeset = function (target) {
    const run = async function () {
      if (!global.MathJax || typeof global.MathJax.typesetPromise !== 'function') return;
      try {
        if (global.MathJax.startup && global.MathJax.startup.promise) {
          await global.MathJax.startup.promise;
        }
        const nodes = target ? (Array.isArray(target) ? target : [target]) : undefined;
        await global.MathJax.typesetPromise(nodes);
      } catch (error) {
        // 单个公式排版失败不应影响交互
        console.warn('[MathJax] 公式排版失败：', error);
      }
    };
    mathChain = mathChain.then(run, run);
    return mathChain;
  };

  /**
   * 更新动态公式。
   * @param {HTMLElement} element
   * @param {string} markup 含 \( \) 或 \[ \] 的 HTML
   * @param {number} delay 拖拽滑杆时的防抖时间
   */
  QLab.setMath = function (element, markup, delay = 90) {
    if (!element) return;
    if (element.dataset.mathMarkup === markup) return;
    element.dataset.mathMarkup = markup;
    element.innerHTML = markup;

    const previous = mathTimers.get(element);
    if (previous) clearTimeout(previous);

    if (!delay) {
      QLab.typeset(element);
      return;
    }

    const timer = setTimeout(function () {
      mathTimers.delete(element);
      QLab.typeset(element);
    }, delay);
    mathTimers.set(element, timer);
  };

  /* ======================== 滑杆 / 按钮 / 输出 ======================== */

  QLab.updateRangeFill = function (input) {
    if (!input) return;
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const value = Number(input.value);
    const percent = max === min ? 0 : ((value - min) / (max - min)) * 100;
    input.style.setProperty('--fill', `${QLab.clamp(percent, 0, 100)}%`);
  };

  /**
   * 统一绑定 range。
   * 返回 setValue，可供动画或按钮同步滑杆。
   */
  QLab.bindRange = function (input, onChange) {
    if (!input) return { setValue() {} };
    const handle = function () {
      QLab.updateRangeFill(input);
      if (typeof onChange === 'function') onChange(Number(input.value), input);
    };
    input.addEventListener('input', handle);
    QLab.updateRangeFill(input);
    return {
      setValue(value, silent = false) {
        input.value = String(value);
        QLab.updateRangeFill(input);
        if (!silent && typeof onChange === 'function') onChange(Number(input.value), input);
      }
    };
  };

  QLab.setRangeValue = function (input, value, silent = false) {
    if (!input) return;
    input.value = String(value);
    QLab.updateRangeFill(input);
    if (!silent) input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  QLab.out = function (element, text) {
    if (element) element.textContent = text;
  };

  /** 按钮组：点击后切换 is-active */
  QLab.bindSegmented = function (container, buttonSelector, onChange) {
    if (!container) return;
    const buttons = Array.from(container.querySelectorAll(buttonSelector));
    buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        buttons.forEach(function (b) { b.classList.toggle('is-active', b === button); });
        if (typeof onChange === 'function') onChange(button, buttons);
      });
    });
  };

  QLab.activateButton = function (container, selector, matcher) {
    if (!container) return;
    container.querySelectorAll(selector).forEach(function (button) {
      button.classList.toggle('is-active', matcher(button));
    });
  };

  /** 设置带语义色的状态胶囊 */
  QLab.setChip = function (element, tone, text) {
    if (!element) return;
    element.classList.remove('tone-teal', 'tone-amber', 'tone-coral', 'tone-muted');
    element.classList.add(`tone-${tone || 'muted'}`);
    element.textContent = text;
  };

  /** 场景公式条状态 */
  QLab.setSceneFormulaState = function (element, state) {
    if (!element) return;
    element.classList.remove('is-safe', 'is-danger', 'is-amber');
    if (state) element.classList.add(`is-${state}`);
  };

  /* ======================== Canvas 2D 工具 ======================== */

  /** 按 CSS 尺寸设置高清 canvas，返回逻辑宽高与已缩放的 context */
  QLab.fitCanvas = function (canvas, fallbackWidth = 640, fallbackHeight = 240) {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(20, rect.width || fallbackWidth);
    const height = Math.max(20, rect.height || fallbackHeight);
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width, height, dpr };
  };

  QLab.clearCanvas = function (ctx, width, height) {
    ctx.clearRect(0, 0, width, height);
  };

  QLab.roundRectPath = function (ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  };

  /* ======================== Three.js 基础实验台 ======================== */

  const COLOR = {
    teal: '#3ee0c6',
    amber: '#ffc857',
    coral: '#ff7c7c',
    blue: '#6cc9ff',
    text: '#edf6f7',
    muted: '#829bac',
    axis: '#577486'
  };
  QLab.colors = COLOR;

  /**
   * 创建一个带轨道控制的 3D 实验台。
   * 所有场景共用一个中心渲染循环（由 main.js 调度），这里只负责尺寸与基础环境。
   */
  QLab.createThreeStage = function (container, options = {}) {
    if (!container) throw new Error('3D container 不存在');
    if (!THREE) throw new Error('Three.js 未成功加载');

    const scene = new THREE.Scene();
    const useShadows = options.shadows !== false;
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    // r128 的材质颜色按线性值处理；关闭色调映射避免高饱和主题色被压成灰白。
    renderer.toneMapping = THREE.NoToneMapping;
    if (useShadows) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.domElement.setAttribute('aria-label', options.label || '可旋转的三维互动场景');
    container.appendChild(renderer.domElement);

    const baseFov = options.fov || 42;
    const camera = new THREE.PerspectiveCamera(baseFov, 1, 0.1, 400);
    camera.position.fromArray(options.camera || [8, 7, 14]);

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.target.fromArray(options.target || [0, 0, 0]);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.62;
    controls.zoomSpeed = 0.8;
    controls.panSpeed = 0.65;
    controls.screenSpacePanning = true;
    controls.minDistance = options.minDistance || 4;
    controls.maxDistance = options.maxDistance || 42;
    controls.minPolarAngle = options.minPolarAngle || 0.12;
    controls.maxPolarAngle = options.maxPolarAngle || Math.PI * 0.49;
    controls.update();

    // 三点布光：冷色环境 + 暖色主光 + 青色轮廓光
    const hemi = new THREE.HemisphereLight(0xa9dfff, 0x071018, 0.5);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d4, 0.88);
    keyLight.position.set(9, 15, 10);
    scene.add(keyLight);

    // 只有主光投影，避免多盏灯重复计算阴影；移动端降低贴图尺寸。
    if (useShadows) {
      keyLight.castShadow = true;
      const preferred = (global.innerWidth || 1440) < 760 ? 512 : 1024;
      const shadowSize = Math.min(
        options.shadowMapSize || preferred,
        renderer.capabilities.maxTextureSize || preferred
      );
      keyLight.shadow.mapSize.set(shadowSize, shadowSize);
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.035;
      const shadowCam = keyLight.shadow.camera;
      shadowCam.near = 0.5;
      shadowCam.far = 80;
      shadowCam.left = -16;
      shadowCam.right = 16;
      shadowCam.top = 16;
      shadowCam.bottom = -16;
      shadowCam.updateProjectionMatrix();
      scene.add(keyLight.target);
    }

    const rimLight = new THREE.DirectionalLight(0x5ae7d0, 0.4);
    rimLight.position.set(-10, 6, -8);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0x5295ba, 0.22, 34, 2);
    fillLight.position.set(-3, 4, 8);
    scene.add(fillLight);

    /**
     * 让阴影相机跟随当前场景主体，避免大场景用一张过大的阴影贴图。
     * @param {number[]} center 阴影覆盖中心
     * @param {number} radius 阴影覆盖半径
     */
    function setShadowFocus(center, radius) {
      if (!useShadows) return;
      const cx = center ? Number(center[0]) || 0 : 0;
      const cy = center ? Number(center[1]) || 0 : 0;
      const cz = center ? Number(center[2]) || 0 : 0;
      const r = Math.max(6, Number(radius) || 16);

      keyLight.position.set(cx + 9, cy + 15, cz + 10);
      keyLight.target.position.set(cx, cy, cz);
      keyLight.target.updateMatrixWorld();

      const shadowCam = keyLight.shadow.camera;
      shadowCam.left = -r;
      shadowCam.right = r;
      shadowCam.top = r;
      shadowCam.bottom = -r;
      shadowCam.updateProjectionMatrix();
    }

    const initialFocus = options.shadowFocus || { center: [0, 0, 0], radius: 18 };
    setShadowFocus(initialFocus.center, initialFocus.radius);

    const initialPosition = camera.position.clone();
    const initialTarget = controls.target.clone();

    function resetView() {
      camera.position.copy(initialPosition);
      controls.target.copy(initialTarget);
      controls.update();
    }

    function resize() {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // 窄屏时适度增大视场角，避免桌面构图在手机竖屏被横向裁掉
      if (camera.aspect < 1.15) {
        camera.fov = Math.min(68, baseFov * Math.pow(1.15 / camera.aspect, 0.65));
      } else {
        camera.fov = baseFov;
      }
      camera.updateProjectionMatrix();
    }

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(resize);
      observer.observe(container);
    }
    resize();
    global.requestAnimationFrame(resize);

    return {
      scene,
      camera,
      renderer,
      controls,
      lights: {
        hemi,
        key: keyLight,
        rim: rimLight,
        fill: fillLight
      },
      setShadowFocus,
      resetView,
      resize,
      container,
      observer
    };
  };

  let contactShadowTexture = null;

  function contactShadowMap() {
    if (contactShadowTexture) return contactShadowTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 5, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.5)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    contactShadowTexture = new THREE.CanvasTexture(canvas);
    contactShadowTexture.minFilter = THREE.LinearFilter;
    contactShadowTexture.magFilter = THREE.LinearFilter;
    return contactShadowTexture;
  }

  /**
   * 物体底部的柔和接触阴影，增强暗色地面上的落地感。
   */
  QLab.makeContactShadow = function (width, depth, opacity = 0.32) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        alphaMap: contactShadowMap(),
        transparent: true,
        opacity,
        depthWrite: false
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };

  /**
   * 给分组内的不透明网格批量开启阴影。
   * 透明度较低的篮板、光晕和线条会被自动跳过，避免投出整块黑影。
   */
  QLab.setShadows = function (root, options = {}) {
    if (!root) return;
    const cast = options.cast !== false;
    const receive = options.receive === true;
    const minY = typeof options.minY === 'number' ? options.minY : null;

    root.traverse(function (object) {
      if (!object.isMesh) return;
      if (minY !== null && object.position.y < minY) return;
      const material = object.material;
      if (!material) return;
      const isBasic = material.isMeshBasicMaterial || material.type === 'MeshBasicMaterial';
      const isTransparent = material.transparent && material.opacity < 0.65;
      if (cast && !isBasic && !isTransparent) object.castShadow = true;
      if (receive) object.receiveShadow = true;
    });
  };

  QLab.renderStage = function (stage) {
    if (!stage) return;
    stage.controls.update();
    stage.renderer.render(stage.scene, stage.camera);
  };

  /* ---------- 坐标轴与网格 ---------- */

  /**
   * 在 XY 平面（z=0）绘制带箭头的直角坐标轴与单位刻度。
   * 适合函数图象场景。
   */
  QLab.addGraphAxes = function (scene, options = {}) {
    const xMin = options.xMin ?? -9;
    const xMax = options.xMax ?? 9;
    const yMin = options.yMin ?? -6;
    const yMax = options.yMax ?? 6;
    const z = options.z ?? 0;
    const group = new THREE.Group();

    // 淡淡的纵向网格
    const grid = new THREE.GridHelper(
      Math.max(xMax - xMin, yMax - yMin) * 2,
      Math.max(xMax - xMin, yMax - yMin) * 2,
      options.gridMajor || 0x2e4f62,
      options.gridMinor || 0x1b3141
    );
    grid.rotation.x = Math.PI / 2;
    grid.position.z = z - 0.03;
    grid.position.y = 0;
    grid.material.transparent = true;
    grid.material.opacity = options.gridOpacity ?? 0.34;
    grid.material.depthWrite = false;
    group.add(grid);

    const axisMat = new THREE.LineBasicMaterial({
      color: options.axisColor || 0x678698,
      transparent: true,
      opacity: 0.82,
      depthWrite: false
    });

    const xAxis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(xMin, 0, z),
        new THREE.Vector3(xMax, 0, z)
      ]),
      axisMat
    );
    const yAxis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, yMin, z),
        new THREE.Vector3(0, yMax, z)
      ]),
      axisMat.clone()
    );
    group.add(xAxis, yAxis);

    // 刻度线
    const ticks = [];
    for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x += 1) {
      if (x === 0) continue;
      ticks.push(new THREE.Vector3(x, -0.07, z), new THREE.Vector3(x, 0.07, z));
    }
    for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y += 1) {
      if (y === 0) continue;
      ticks.push(new THREE.Vector3(-0.07, y, z), new THREE.Vector3(0.07, y, z));
    }
    const tickMat = new THREE.LineBasicMaterial({
      color: options.axisColor || 0x678698,
      transparent: true,
      opacity: 0.32,
      depthWrite: false
    });
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks), tickMat));

    // 箭头
    const arrowColor = options.arrowColor || 0x7e9eae;
    const arrowMat = new THREE.MeshBasicMaterial({ color: arrowColor, transparent: true, opacity: 0.75 });
    const arrowGeo = new THREE.ConeGeometry(0.075, 0.26, 10);
    const xCone = new THREE.Mesh(arrowGeo, arrowMat);
    xCone.position.set(xMax, 0, z);
    xCone.rotation.z = -Math.PI / 2;
    const yCone = new THREE.Mesh(arrowGeo, arrowMat.clone());
    yCone.position.set(0, yMax, z);
    group.add(xCone, yCone);

    // 原点
    const origin = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshBasicMaterial({ color: arrowColor })
    );
    origin.position.set(0, 0, z + 0.01);
    group.add(origin);

    // x / y 标签
    if (options.labels !== false) {
      const xLabel = QLab.makeLabelSprite('x', { worldHeight: 0.48, color: '#9fb7c5', plain: true, font: 'italic 500 54px Georgia' });
      xLabel.position.set(xMax + 0.32, 0.1, z);
      const yLabel = QLab.makeLabelSprite('y', { worldHeight: 0.48, color: '#9fb7c5', plain: true, font: 'italic 500 54px Georgia' });
      yLabel.position.set(0.1, yMax + 0.32, z);
      group.add(xLabel, yLabel);
    }

    scene.add(group);
    return group;
  };

  /**
   * 平铺在 XZ 平面的地面网格，适合投篮、拱桥、物理场景。
   */
  QLab.addFloorGrid = function (scene, options = {}) {
    const size = options.size || 30;
    const divisions = options.divisions || size;
    const grid = new THREE.GridHelper(
      size,
      divisions,
      options.majorColor || 0x30566a,
      options.minorColor || 0x1a3140
    );
    grid.position.set(options.x || 0, options.y || 0, options.z || 0);
    grid.material.transparent = true;
    grid.material.opacity = options.opacity ?? 0.34;
    grid.material.depthWrite = false;
    scene.add(grid);
    return grid;
  };

  /* ---------- 曲线与线 ---------- */

  QLab.makeTube = function (points, color, radius = 0.045, options = {}) {
    if (!points || points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const tubularSegments = Math.min(options.segments || Math.max(32, points.length * 2), 360);
    const geometry = new THREE.TubeGeometry(curve, tubularSegments, radius, options.radialSegments || 8, false);
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: options.emissive ?? 0.36,
      roughness: options.roughness ?? 0.34,
      metalness: options.metalness ?? 0.08,
      transparent: options.opacity !== undefined,
      opacity: options.opacity ?? 1
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 3;
    return mesh;
  };

  QLab.makeLine = function (points, color, opacity = 1, options = {}) {
    if (!points || points.length < 2) return null;
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthWrite: options.depthWrite ?? false
    });
    return new THREE.Line(geometry, material);
  };

  QLab.makeDashedLine = function (points, color, opacity = 0.6, dashSize = 0.2, gapSize = 0.16) {
    if (!points || points.length < 2) return null;
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineDashedMaterial({
      color,
      transparent: true,
      opacity,
      dashSize,
      gapSize,
      depthWrite: false
    });
    const line = new THREE.Line(geometry, material);
    line.computeLineDistances();
    return line;
  };

  /** 更新两点虚线，避免频繁 new 材质 */
  QLab.updateDashedLine = function (line, start, end) {
    if (!line) return;
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
    line.computeLineDistances();
  };

  /**
   * 从函数采样出可绘制的点。
   * 自动把超出纵轴可视范围的部分裁掉，并按连续段分组。
   */
  QLab.sampleFunctionSegments = function (fn, xMin, xMax, steps, yMin, yMax, z = 0, xScale = 1, yScale = 1) {
    const segments = [];
    let current = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / steps;
      const y = fn(x);
      if (Number.isFinite(y) && y >= yMin && y <= yMax) {
        current.push(new THREE.Vector3(x * xScale, y * yScale, z));
      } else if (current.length) {
        if (current.length > 1) segments.push(current);
        current = [];
      }
    }
    if (current.length > 1) segments.push(current);
    return segments;
  };

  QLab.clearGroup = function (group) {
    if (!group) return;
    const materials = new Set();
    const textures = new Set();
    group.traverse(function (child) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const list = Array.isArray(child.material) ? child.material : [child.material];
        list.forEach(function (material) {
          if (material.map) textures.add(material.map);
          materials.add(material);
        });
      }
    });
    materials.forEach(function (material) { material.dispose(); });
    textures.forEach(function (texture) {
      // glowTexture 是全场景共用的，一旦释放，其他光点会变成黑块
      if (texture !== glowTexture) texture.dispose();
    });
    while (group.children.length) group.remove(group.children[0]);
  };

  /* ---------- 发光点与文字标签 ---------- */

  let glowTexture = null;

  function getGlowTexture() {
    if (glowTexture) return glowTexture;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.65)');
    gradient.addColorStop(0.48, 'rgba(255,255,255,0.16)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    glowTexture = new THREE.CanvasTexture(canvas);
    glowTexture.needsUpdate = true;
    return glowTexture;
  }

  QLab.makeGlowSprite = function (color, size = 0.9, opacity = 0.85) {
    const material = new THREE.SpriteMaterial({
      map: getGlowTexture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = 20;
    return sprite;
  };

  QLab.makeMarker = function (color, radius = 0.1, glowSize = 0.8) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 14),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.7,
        roughness: 0.25,
        metalness: 0.1
      })
    );
    const glow = QLab.makeGlowSprite(color, glowSize, 0.72);
    group.add(core, glow);
    group.userData.core = core;
    group.userData.glow = glow;
    return group;
  };

  /**
   * Canvas 贴图文字标签。
   * 返回的 Sprite 自带 setText 方法。
   */
  QLab.makeLabelSprite = function (text, options = {}) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const font = options.font || '500 40px "Segoe UI", "Microsoft YaHei", sans-serif';
    const color = options.color || '#e9f4f5';
    const paddingX = options.paddingX ?? 22;
    const paddingY = options.paddingY ?? 14;
    const bg = options.bg || null;
    const border = options.border || null;

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      depthTest: options.depthTest !== undefined ? options.depthTest : false,
      toneMapped: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 30;

    function draw(value) {
      ctx.font = font;
      const textWidth = Math.ceil(ctx.measureText(value).width);
      const width = Math.max(options.minWidth || 48, textWidth + paddingX * 2);
      const height = options.height || 72;
      canvas.width = QLab.clamp(width, 64, 1024);
      canvas.height = height;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (bg) {
        QLab.roundRectPath(ctx, 2, 2, canvas.width - 4, canvas.height - 4, options.radius ?? 18);
        ctx.fillStyle = bg;
        ctx.fill();
        if (border) {
          ctx.strokeStyle = border;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(value, canvas.width / 2, canvas.height / 2 + 1);

      texture.needsUpdate = true;
      const worldHeight = options.worldHeight || 0.42;
      const aspect = canvas.width / canvas.height;
      sprite.scale.set(worldHeight * aspect, worldHeight, 1);
    }

    function updateTexture() {
      texture.needsUpdate = true;
    }

    const initialValue = String(text ?? '');
    draw(initialValue);

    sprite.userData.setText = function (value) {
      draw(String(value));
      updateTexture();
    };
    sprite.userData.canvas = canvas;
    return sprite;
  };

  /** 用于轴线端点的箭头（固定方向） */
  QLab.makeArrow = function (origin, direction, length, color, opacity = 0.9, headLength) {
    const arrow = new THREE.ArrowHelper(
      direction.clone().normalize(),
      origin,
      length,
      new THREE.Color(color),
      headLength || Math.min(0.32, length * 0.18),
      headLength ? headLength * 0.48 : Math.min(0.16, length * 0.075)
    );
    arrow.line.material.transparent = true;
    arrow.line.material.opacity = opacity;
    arrow.cone.material.transparent = true;
    arrow.cone.material.opacity = opacity;
    return arrow;
  };

  /* ======================== 模块注册 ======================== */

  QLab.registerModule = function (name, definition) {
    modules.set(name, Object.assign({ name, initialized: false }, definition));
  };

  QLab.getModule = function (name) {
    return modules.get(name);
  };

  QLab.listModules = function () {
    return Array.from(modules.keys());
  };

  QLab.clampModule = QLab.clamp;

})(window);
