/* ==========================================================================
   模块 01 · 二次函数基础
   --------------------------------------------------------------------------
   - y = a(x - h)^2 + k
   - 拖动 a / h / k 实时重建 3D 抛物线
   - 同时展示一般式，并生成“配方法”逐步推导
   - 预设参数 + 平移动画 + 基准抛物线对比
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const THREE = global.THREE;
  const raw = String.raw;

  const state = {
    initialized: false,
    a: 1,
    h: 0,
    k: 0,
    ghost: false,
    derivationOpen: false,
    tween: null,
    lastMathAt: 0
  };

  const dom = {};
  let stage;
  let curveGroup;
  let ghostGroup;
  let markerGroup;
  let symmetryLine;
  let shiftLineX;
  let shiftLineY;
  let vertexLabel;

  /* ---------------------------- 数学表达 ---------------------------- */

  function xShiftTex() {
    const h = state.h;
    if (Math.abs(h) < 0.0001) return 'x';
    if (h > 0) return `(x-${Q.fmt(h, 1)})`;
    return `(x+${Q.fmt(Math.abs(h), 1)})`;
  }

  function kTailTex() {
    const k = state.k;
    if (Math.abs(k) < 0.0001) return '';
    return k > 0 ? `+${Q.fmt(k, 1)}` : `-${Q.fmt(Math.abs(k), 1)}`;
  }

  function vertexExpr() {
    return `y=${Q.fmt(state.a, 1)}${xShiftTex()}^{2}${kTailTex()}`;
  }

  function generalCoefficients() {
    const a = state.a;
    const h = state.h;
    const k = state.k;
    return {
      a,
      b: -2 * a * h,
      c: a * h * h + k
    };
  }

  function generalExpr(coef = generalCoefficients()) {
    let text = `${Q.fmt(coef.a, 2)}x^{2}`;
    if (Math.abs(coef.b) > 0.0001) {
      text += `${coef.b > 0 ? '+' : '-'}${Q.fmt(Math.abs(coef.b), 2)}x`;
    }
    if (Math.abs(coef.c) > 0.0001) {
      text += `${coef.c > 0 ? '+' : '-'}${Q.fmt(Math.abs(coef.c), 2)}`;
    }
    return `y=${text}`;
  }

  function makeDerivationHTML() {
    const coef = generalCoefficients();
    const a = state.a;
    const b = coef.b;
    const c = coef.c;
    const half = b / (2 * a);
    const extra = c - (b * b) / (4 * a);
    const general = generalExpr(coef);

    const square = `\\left(x${half >= 0 ? '+' : '-'}${Q.fmt(Math.abs(half), 2)}\\right)`;
    const cTerm = Math.abs(c) < 0.005 ? '' : `${c >= 0 ? '+' : '-'}${Q.fmt(Math.abs(c), 2)}`;
    const step1 = `$$${general}$$`;
    let step2;
    let stepNote2;
    if (Math.abs(b) < 0.005) {
      step2 = raw`$$y=${Q.fmt(a, 2)}x^{2}${cTerm}$$`;
      stepNote2 = '一次项为 0，可以直接读出顶点位置。';
    } else {
      const linearInner = `x^{2}${b >= 0 ? '+' : '-'}${Q.fmt(Math.abs(b / a), 2)}x`;
      step2 = raw`$$y=${Q.fmt(a, 2)}\left(${linearInner}\right)${cTerm}$$`;
      stepNote2 = '把前两项提取公因式 a，准备配方。';
    }

    let step3;
    let stepNote3;
    if (Math.abs(half) < 0.005) {
      step3 = raw`$$y=${Q.fmt(a, 2)}x^{2}${cTerm}$$`;
      stepNote3 = '一次项系数为 0，已经无需配方。';
    } else {
      step3 = raw`$$\begin{aligned}
        y&=${Q.fmt(a, 2)}\left[${square}^{2}-${Q.fmt(half * half, 2)}\right]${cTerm}\\
        &=${Q.fmt(a, 2)}${square}^{2}${extra >= 0 ? '+' : '-'}${Q.fmt(Math.abs(extra), 2)}
      \end{aligned}$$`;
      stepNote3 = '加上并减去一次项系数一半的平方，凑成完全平方。';
    }

    const step4 = raw`$$h=-\frac{b}{2a}=${Q.fmt(state.h, 2)},\qquad k=c-\frac{b^{2}}{4a}=${Q.fmt(state.k, 2)}$$`;
    const step5 = `$$${vertexExpr()}$$`;

    return `
      <div class="step-item">
        <span class="step-no">01</span>
        <div class="step-math">${step1}<p class="step-note">写出一般式，二次项系数仍为 a。</p></div>
      </div>
      <div class="step-item">
        <span class="step-no">02</span>
        <div class="step-math">${step2}<p class="step-note">${stepNote2}</p></div>
      </div>
      <div class="step-item">
        <span class="step-no">03</span>
        <div class="step-math">${step3}<p class="step-note">${stepNote3}</p></div>
      </div>
      <div class="step-item">
        <span class="step-no">04</span>
        <div class="step-math">${step4}<p class="step-note">读出顶点横、纵坐标，它们正是配方后的常数项。</p></div>
      </div>
      <div class="step-item">
        <span class="step-no">05</span>
        <div class="step-math">${step5}<p class="step-note">回到顶点式。两种形式表示同一条抛物线。</p></div>
      </div>
    `;
  }

  /* ---------------------------- 3D 场景 ---------------------------- */

  function buildScene() {
    stage = Q.createThreeStage(dom.stage, {
      camera: [8.4, 6.4, 15.8],
      target: [0, 0, 0],
      minDistance: 7,
      maxDistance: 30,
      maxPolarAngle: Math.PI * 0.485,
      label: '二次函数三维坐标系',
      shadows: false
    });

    Q.addGraphAxes(stage.scene, {
      xMin: -9,
      xMax: 9,
      yMin: -6.5,
      yMax: 6.5,
      z: 0,
      gridOpacity: 0.28
    });

    curveGroup = new THREE.Group();
    ghostGroup = new THREE.Group();
    ghostGroup.visible = false;

    // 平移辅助折线：先向右 h，再向上 k
    shiftLineX = Q.makeDashedLine(
      [new THREE.Vector3(0, 0, -0.015), new THREE.Vector3(0.001, 0, -0.015)],
      0x6cc9ff,
      0.34,
      0.18,
      0.14
    );
    shiftLineY = Q.makeDashedLine(
      [new THREE.Vector3(0, 0, -0.015), new THREE.Vector3(0, 0.001, -0.015)],
      0xffc857,
      0.34,
      0.18,
      0.14
    );

    symmetryLine = Q.makeDashedLine(
      [new THREE.Vector3(0, -6.2, 0.01), new THREE.Vector3(0, 6.2, 0.01)],
      0x5d7e8f,
      0.4,
      0.16,
      0.15
    );

    markerGroup = Q.makeMarker(0xffc857, 0.095, 0.95);
    vertexLabel = Q.makeLabelSprite('V', {
      worldHeight: 0.4,
      color: '#ffe4a5',
      bg: 'rgba(7,16,24,0.6)',
      border: 'rgba(255,200,87,0.3)',
      font: '600 42px "Segoe UI", sans-serif',
      paddingX: 16
    });
    markerGroup.add(vertexLabel);
    vertexLabel.position.set(0.28, 0.34, 0.05);

    stage.scene.add(curveGroup, ghostGroup, shiftLineX, shiftLineY, symmetryLine, markerGroup);

    updateCurve();
    updateAuxiliary();
    refreshReadouts();
    refreshMath();
  }

  function updateCurve() {
    Q.clearGroup(curveGroup);

    const segments = Q.sampleFunctionSegments(
      function (x) { return state.a * Math.pow(x - state.h, 2) + state.k; },
      -8.6,
      8.6,
      190,
      -6.4,
      6.4,
      0.05
    );

    segments.forEach(function (points) {
      const tube = Q.makeTube(points, 0x3ee0c6, 0.055, {
        emissive: 0.4,
        roughness: 0.3,
        segments: Math.max(48, points.length * 2)
      });
      if (tube) curveGroup.add(tube);
    });

    // 虚线基准图象 y = ax²（仅在开关开启时可见）
    Q.clearGroup(ghostGroup);
    const ghostSegments = Q.sampleFunctionSegments(
      function (x) { return state.a * x * x; },
      -8.6,
      8.6,
      120,
      -6.4,
      6.4,
      0.015
    );
    ghostSegments.forEach(function (points) {
      const line = Q.makeDashedLine(points, 0x819bad, 0.42, 0.2, 0.16);
      if (line) ghostGroup.add(line);
    });
    ghostGroup.visible = state.ghost;
  }

  function updateAuxiliary() {
    const z = 0.01;
    Q.updateDashedLine(
      symmetryLine,
      new THREE.Vector3(state.h, -6.1, z),
      new THREE.Vector3(state.h, 6.1, z)
    );

    Q.updateDashedLine(
      shiftLineX,
      new THREE.Vector3(0, 0, -0.015),
      new THREE.Vector3(state.h, 0, -0.015)
    );
    Q.updateDashedLine(
      shiftLineY,
      new THREE.Vector3(state.h, 0, -0.015),
      new THREE.Vector3(state.h, state.k, -0.015)
    );
    shiftLineX.visible = Math.abs(state.h) > 0.03;
    shiftLineY.visible = Math.abs(state.k) > 0.03;

    markerGroup.position.set(state.h, state.k, 0.08);
  }

  /* ---------------------------- 文案与公式 ---------------------------- */

  function refreshReadouts() {
    const direction = state.a > 0 ? '向上' : '向下';
    const absA = Math.abs(state.a);
    const widthWord = absA > 1.02 ? '变窄' : absA < 0.98 ? '变宽' : '不变';
    const hWord = Math.abs(state.h) < 0.01
      ? '没有左右平移'
      : `向右平移 ${Q.fmt(Math.abs(state.h), 1)} 个单位`;
    const kWord = Math.abs(state.k) < 0.01
      ? '没有上下平移'
      : `${state.k > 0 ? '向上' : '向下'}平移 ${Q.fmt(Math.abs(state.k), 1)} 个单位`;

    Q.out(dom.aVal, Q.fixed(state.a, 1).replace('-', '−'));
    Q.out(dom.hVal, Q.fixed(state.h, 1).replace('-', '−'));
    Q.out(dom.kVal, Q.fixed(state.k, 1).replace('-', '−'));
    Q.out(dom.opening, `${direction} ${state.a > 0 ? '↗' : '↘'}`);
    Q.out(dom.axis, `x = ${Q.fmt(state.h, 1).replace('-', '−')}`);
    Q.out(dom.vertex, `(${Q.fmt(state.h, 1).replace('-', '−')}, ${Q.fmt(state.k, 1).replace('-', '−')})`);

    dom.note.innerHTML = `当前 <strong>a = ${Q.fixed(state.a, 1)}</strong>，开口${direction}，` +
      `与 y = x² 相比${widthWord}；相对基准图象${state.h < 0 ? '向左' : '向右'}平移 ${Q.fmt(Math.abs(state.h), 1)} 个单位，` +
      `${state.k < 0 ? '向下' : '向上'}平移 ${Q.fmt(Math.abs(state.k), 1)} 个单位。` +
      `<br>对称轴与顶点同步移动：先调 a 看形状，再调 h、k 看位置。`;

    // 根据数值自动标记对应预设
    const presets = dom.presets || [];
    presets.forEach(function (button) {
      const active =
        Math.abs(Number(button.dataset.a) - state.a) < 0.001 &&
        Math.abs(Number(button.dataset.h) - state.h) < 0.001 &&
        Math.abs(Number(button.dataset.k) - state.k) < 0.001;
      button.classList.toggle('is-active', active);
    });
  }

  function refreshMath() {
    const coef = generalCoefficients();

    Q.setMath(dom.liveEq, `$${vertexExpr()}$`, 90);
    Q.setMath(dom.vertexEq, `$$${vertexExpr()}$$`, 120);
    Q.setMath(dom.generalEq, `$$${generalExpr(coef)}$$`, 120);

    if (state.derivationOpen) {
      Q.setMath(dom.steps, makeDerivationHTML(), 160);
    }
  }

  /* ---------------------------- 控件同步 ---------------------------- */

  function syncInputs() {
    if (document.activeElement !== dom.a) dom.a.value = String(state.a);
    if (document.activeElement !== dom.h) dom.h.value = String(state.h);
    if (document.activeElement !== dom.k) dom.k.value = String(state.k);
    Q.updateRangeFill(dom.a);
    Q.updateRangeFill(dom.h);
    Q.updateRangeFill(dom.k);
  }

  function normalizeA(rawValue, previous) {
    if (Math.abs(rawValue) >= 0.05) return rawValue;
    // 抛物线要求 a ≠ 0，滑杆经过 0 时贴着很小的正负值
    if (previous > 0) return 0.1;
    if (previous < 0) return -0.1;
    return rawValue < 0 ? -0.1 : 0.1;
  }

  function setParameters(a, h, k, options = {}) {
    state.a = a;
    state.h = h;
    state.k = k;
    syncInputs();
    updateCurve();
    updateAuxiliary();
    refreshReadouts();
    if (options.math !== false) refreshMath();
  }

  function cancelTween() {
    state.tween = null;
  }

  function startTween(target, duration = 850) {
    state.tween = {
      from: { a: state.a, h: state.h, k: state.k },
      to: Object.assign({ a: state.a, h: state.h, k: state.k }, target),
      start: performance.now(),
      duration,
      lastMath: 0
    };
  }

  function tick() {
    if (!state.tween) return;
    const tw = state.tween;
    const progress = Q.clamp((performance.now() - tw.start) / tw.duration, 0, 1);
    const eased = Q.easeInOutCubic(progress);

    const a = Q.lerp(tw.from.a, tw.to.a, eased);
    const h = Q.lerp(tw.from.h, tw.to.h, eased);
    const k = Q.lerp(tw.from.k, tw.to.k, eased);

    state.a = a;
    state.h = h;
    state.k = k;
    syncInputs();
    updateCurve();
    updateAuxiliary();
    refreshReadouts();

    const now = performance.now();
    if (now - tw.lastMath > 170) {
      tw.lastMath = now;
      refreshMath();
    }

    if (progress >= 1) {
      state.tween = null;
      state.a = Math.round(tw.to.a * 10) / 10;
      state.h = Math.round(tw.to.h * 10) / 10;
      state.k = Math.round(tw.to.k * 10) / 10;
      syncInputs();
      updateCurve();
      updateAuxiliary();
      refreshReadouts();
      refreshMath();
    }
  }

  /* ---------------------------- 事件绑定 ---------------------------- */

  function bindEvents() {
    function markCustom() {
      dom.presets.forEach(function (button) { button.classList.remove('is-active'); });
    }

    Q.bindRange(dom.a, function (value) {
      cancelTween();
      markCustom();
      const normalized = normalizeA(value, state.a);
      if (normalized !== value) {
        dom.a.value = String(normalized);
        Q.updateRangeFill(dom.a);
      }
      setParameters(normalized, state.h, state.k);
    });

    Q.bindRange(dom.h, function (value) {
      cancelTween();
      markCustom();
      setParameters(state.a, value, state.k);
    });

    Q.bindRange(dom.k, function (value) {
      cancelTween();
      markCustom();
      setParameters(state.a, state.h, value);
    });

    dom.presets.forEach(function (button) {
      button.addEventListener('click', function () {
        dom.presets.forEach(function (item) {
          item.classList.toggle('is-active', item === button);
        });
        startTween({
          a: Number(button.dataset.a),
          h: Number(button.dataset.h),
          k: Number(button.dataset.k)
        }, 780);
      });
    });

    dom.play.addEventListener('click', function () {
      dom.ghost.checked = true;
      state.ghost = true;
      ghostGroup.visible = true;
      dom.presets.forEach(function (button) { button.classList.remove('is-active'); });
      const alreadyThere = Math.abs(state.h - 2.2) < 0.15 && Math.abs(state.k - 1.8) < 0.15;
      startTween(alreadyThere ? { h: -2.2, k: -1.4 } : { h: 2.2, k: 1.8 }, 950);
    });

    dom.ghost.addEventListener('change', function () {
      state.ghost = dom.ghost.checked;
      ghostGroup.visible = state.ghost;
    });

    dom.deriveToggle.addEventListener('click', function () {
      state.derivationOpen = !state.derivationOpen;
      dom.deriveToggle.setAttribute('aria-expanded', String(state.derivationOpen));
      dom.deriveToggle.firstChild.textContent = state.derivationOpen ? '收起配方过程' : '展开配方过程';
      dom.steps.classList.toggle('is-open', state.derivationOpen);
      if (state.derivationOpen) {
        Q.setMath(dom.steps, makeDerivationHTML(), 0);
      }
    });

    dom.resetView.addEventListener('click', function () {
      stage.resetView();
    });
  }

  function init() {
    if (state.initialized) return;

    dom.stage = document.getElementById('stage-basics');
    dom.liveEq = document.getElementById('basics-live-eq');
    dom.a = document.getElementById('basics-a');
    dom.h = document.getElementById('basics-h');
    dom.k = document.getElementById('basics-k');
    dom.aVal = document.getElementById('basics-a-val');
    dom.hVal = document.getElementById('basics-h-val');
    dom.kVal = document.getElementById('basics-k-val');
    dom.opening = document.getElementById('basics-opening');
    dom.axis = document.getElementById('basics-axis');
    dom.vertex = document.getElementById('basics-vertex');
    dom.note = document.getElementById('basics-note');
    dom.vertexEq = document.getElementById('basics-vertex-eq');
    dom.generalEq = document.getElementById('basics-general-eq');
    dom.steps = document.getElementById('basics-steps');
    dom.deriveToggle = document.getElementById('basics-derive-toggle');
    dom.presets = Array.from(document.querySelectorAll('.basics-preset'));
    dom.ghost = document.getElementById('basics-ghost');
    dom.play = document.getElementById('basics-play');
    dom.resetView = document.getElementById('basics-reset');

    state.a = Number(dom.a.value);
    state.h = Number(dom.h.value);
    state.k = Number(dom.k.value);

    buildScene();
    bindEvents();
    state.initialized = true;
  }

  Q.registerModule('basics', {
    init,
    show() {
      if (!stage) return;
      requestAnimationFrame(function () {
        stage.resize();
      });
    },
    hide() {
      cancelTween();
    },
    tick() {
      tick();
    },
    render() {
      if (stage) Q.renderStage(stage);
    }
  });

})(window);
