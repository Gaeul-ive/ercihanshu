/* ==========================================================================
   模块 02 · 二次函数与一元二次方程
   --------------------------------------------------------------------------
   - 水平割线 y = m 扫描抛物线
   - 2 / 1 / 0 个交点 ⇄ 两个不相等实根 / 两个相等实根 / 无实根
   - 二分法逐步缩小区间，演示“逼近根”的过程
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const THREE = global.THREE;
  const raw = String.raw;
  const EPS = 0.001;

  const state = {
    initialized: false,
    a: 1,
    h: 0,
    k: -2,
    m: 0,
    data: null,
    targetSide: 'left',
    bisect: {
      l: 0,
      r: 0,
      mid: 0,
      step: 0,
      history: [],
      converged: false,
      auto: false,
      accum: 0,
      lastMove: ''
    }
  };

  const dom = {};
  let stage;
  let curveGroup;
  let rootGroup;
  let bracketGroup;
  let cutGroup;

  /* ============================ 数学计算 ============================ */

  function computeData() {
    const ratio = (state.m - state.k) / state.a;
    let count = 0;
    let x1 = null;
    let x2 = null;

    if (ratio > EPS) {
      count = 2;
      const R = Math.sqrt(ratio);
      x1 = state.h - R;
      x2 = state.h + R;
    } else if (ratio >= -EPS) {
      count = 1;
      x1 = x2 = state.h;
    }

    return {
      count,
      x1,
      x2,
      delta: 4 * state.a * (state.m - state.k),
      vertexY: state.k
    };
  }

  function evalDiff(x) {
    return state.a * Math.pow(x - state.h, 2) + state.k - state.m;
  }

  function xBaseTex() {
    if (Math.abs(state.h) < 0.0001) return 'x';
    if (state.h > 0) return `(x-${Q.fmt(state.h, 2)})`;
    return `(x+${Q.fmt(Math.abs(state.h), 2)})`;
  }

  function constantTailTex() {
    const constant = state.k - state.m;
    if (Math.abs(constant) < 0.0001) return '';
    return constant > 0 ? `+${Q.fmt(constant, 2)}` : `-${Q.fmt(Math.abs(constant), 2)}`;
  }

  function displayNumber(value, digits = 2) {
    return Q.fixed(value, digits).replace('-', '−');
  }

  /* ============================ 3D 场景 ============================ */

  function buildScene() {
    stage = Q.createThreeStage(dom.stage, {
      camera: [8.2, 6.2, 15.8],
      target: [0, 0, 0],
      minDistance: 7,
      maxDistance: 30,
      maxPolarAngle: Math.PI * 0.485,
      label: '割线与二次函数交点三维场景',
      shadows: false
    });

    Q.addGraphAxes(stage.scene, {
      xMin: -9,
      xMax: 9,
      yMin: -6.4,
      yMax: 6.4,
      z: 0,
      gridOpacity: 0.27,
      arrowColor: 0x7795a4
    });

    curveGroup = new THREE.Group();
    rootGroup = new THREE.Group();
    bracketGroup = new THREE.Group();
    cutGroup = new THREE.Group();

    // 割线由一条亮线和一条极薄的发光带组成，像一束激光水平扫过
    const cutLine = Q.makeLine(
      [new THREE.Vector3(-8.7, 0, 0.06), new THREE.Vector3(8.7, 0, 0.06)],
      0xffc857,
      0.95
    );
    const cutHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(17.4, 0.18),
      new THREE.MeshBasicMaterial({
        color: 0xffc857,
        transparent: true,
        opacity: 0.09,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    );
    cutHalo.position.z = 0.055;
    cutGroup.add(cutHalo, cutLine);

    stage.scene.add(curveGroup, rootGroup, bracketGroup, cutGroup);
  }

  function updateCurve() {
    Q.clearGroup(curveGroup);
    const segments = Q.sampleFunctionSegments(
      function (x) { return state.a * Math.pow(x - state.h, 2) + state.k; },
      -8.6,
      8.6,
      190,
      -6.35,
      6.35,
      0.05
    );
    segments.forEach(function (points) {
      const tube = Q.makeTube(points, 0x3ee0c6, 0.055, {
        emissive: 0.38,
        segments: Math.max(40, points.length * 2)
      });
      if (tube) curveGroup.add(tube);
    });
  }

  function updateCuttingLine() {
    cutGroup.position.y = state.m;
  }

  function updateIntersections() {
    Q.clearGroup(rootGroup);
    if (!state.data) return;

    if (state.data.count === 0) return;

    const points = state.data.count === 2 ? [state.data.x1, state.data.x2] : [state.data.x1];
    points.forEach(function (x) {
      if (!Number.isFinite(x) || Math.abs(x) > 9.4) return;
      const marker = Q.makeMarker(0xffc857, 0.1, 0.85);
      marker.position.set(x, state.m, 0.13);
      rootGroup.add(marker);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.012, 8, 48),
        new THREE.MeshBasicMaterial({
          color: 0xffc857,
          transparent: true,
          opacity: 0.36,
          depthWrite: false
        })
      );
      ring.position.set(x, state.m, 0.11);
      rootGroup.add(ring);

      const guide = Q.makeDashedLine(
        [new THREE.Vector3(x, state.m, 0.02), new THREE.Vector3(x, 0, 0.02)],
        0xffc857,
        0.18,
        0.14,
        0.13
      );
      if (guide) rootGroup.add(guide);
    });
  }

  function updateBracket() {
    Q.clearGroup(bracketGroup);
    const d = state.data;
    const b = state.bisect;

    if (!d || d.count !== 2 || !Number.isFinite(b.l) || !Number.isFinite(b.r)) {
      return;
    }

    // 区间括号：沿割线的一段琥珀色亮条
    const bracketLine = Q.makeTube(
      [
        new THREE.Vector3(b.l, state.m, 0.16),
        new THREE.Vector3(b.r, state.m, 0.16)
      ],
      0xffc857,
      0.028,
      { emissive: 0.8, roughness: 0.25 }
    );
    if (bracketLine) bracketGroup.add(bracketLine);

    const tickGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(b.l, state.m - 0.15, 0.16),
      new THREE.Vector3(b.l, state.m + 0.15, 0.16),
      new THREE.Vector3(b.r, state.m - 0.15, 0.16),
      new THREE.Vector3(b.r, state.m + 0.15, 0.16)
    ]);
    const ticks = new THREE.LineSegments(
      tickGeometry,
      new THREE.LineBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.8, depthWrite: false })
    );
    bracketGroup.add(ticks);

    const midLine = Q.makeDashedLine(
      [new THREE.Vector3(b.mid, 0, 0.1), new THREE.Vector3(b.mid, state.m, 0.1)],
      0xff9b55,
      0.7,
      0.12,
      0.1
    );
    if (midLine) bracketGroup.add(midLine);

    const midMarker = Q.makeMarker(0xff9b55, 0.083, 0.7);
    midMarker.position.set(b.mid, state.m, 0.18);
    bracketGroup.add(midMarker);
  }

  /* ============================ 界面与公式 ============================ */

  function refreshCaseUI() {
    const d = state.data;
    const countLabel = d.count === 2 ? '2 个交点' : d.count === 1 ? '1 个交点（相切）' : '0 个交点';
    const chipText = d.count === 2
      ? '两个交点 · 两个不相等实根'
      : d.count === 1
        ? '一个交点 · 两个相等实根'
        : '没有交点 · 没有实数根';

    dom.caseChip.textContent = chipText;
    Q.setSceneFormulaState(dom.caseChip, d.count === 2 ? 'safe' : d.count === 1 ? 'amber' : 'danger');
    Q.setChip(dom.countChip, d.count === 2 ? 'teal' : d.count === 1 ? 'amber' : 'coral', countLabel);

    dom.delta.textContent = displayNumber(d.delta, 2);
    dom.hudCount.textContent = String(d.count);

    if (d.count === 0) {
      dom.rootsValue.textContent = '没有实数根';
      dom.hudX1.textContent = '—';
      dom.hudX2.textContent = '—';
      dom.caseText.textContent = '割线与抛物线没有公共点，因此对应的一元二次方程没有实数根。把 m 向顶点靠近，就能让它“重新长出”实根。';
    } else if (d.count === 1) {
      const value = `x₁ = x₂ ≈ ${Q.fixed(d.x1, 3)}`.replace('-', '−');
      dom.rootsValue.textContent = value;
      dom.hudX1.textContent = displayNumber(d.x1, 3);
      dom.hudX2.textContent = displayNumber(d.x2, 3);
      dom.caseText.textContent = '割线恰好经过顶点，与抛物线只有一个公共点。方程有两个相等的实根，判别式 Δ = 0。';
    } else {
      dom.rootsValue.textContent = `x₁ ≈ ${Q.fixed(d.x1, 3)}，x₂ ≈ ${Q.fixed(d.x2, 3)}`.replace(/-/g, '−');
      dom.hudX1.textContent = displayNumber(d.x1, 3);
      dom.hudX2.textContent = displayNumber(d.x2, 3);
      dom.caseText.textContent = '割线与抛物线有两个交点，交点的横坐标就是方程的两个不相等的实根。上下移动割线，交点会随之靠近或分开。';
    }

    dom.aVal.textContent = Q.fixed(state.a, 1).replace('-', '−');
    dom.hVal.textContent = Q.fixed(state.h, 1).replace('-', '−');
    dom.kVal.textContent = Q.fixed(state.k, 1).replace('-', '−');
    dom.mVal.textContent = Q.fixed(state.m, 1).replace('-', '−');

    dom.casePresets.forEach(function (button) {
      const target = button.dataset.case;
      const active = (target === 'two' && d.count === 2) ||
        (target === 'one' && d.count === 1) ||
        (target === 'none' && d.count === 0);
      button.classList.toggle('is-active', active);
    });
  }

  function refreshMath() {
    const equation = raw`${Q.fmt(state.a, 2)}${xBaseTex()}^{2}${constantTailTex()}=0`;
    const delta = Q.fmt(state.data.delta, 2);
    const markup = `$$${raw`\begin{aligned}
      ${equation}\\
      \Delta &= 4a(m-k)=${delta}
    \end{aligned}`}$$`;
    Q.setMath(dom.equation, markup, 100);
  }

  /* ============================ 二分法 ============================ */

  function setAuto(on) {
    const d = state.data;
    const b = state.bisect;
    if (on && (!d || d.count !== 2 || b.converged)) return;
    b.auto = !!on;
    b.accum = 0;
    dom.autoBtn.textContent = on ? '暂停自动' : '自动逼近';
    dom.autoBtn.setAttribute('aria-pressed', String(!!on));
  }

  function recordCurrentStep(notePrefix) {
    const b = state.bisect;
    const width = b.r - b.l;
    const fmid = evalDiff(b.mid);
    b.step += 1;
    b.history.push({
      step: b.step,
      l: b.l,
      r: b.r,
      mid: b.mid,
      fmid,
      width
    });
    if (b.history.length > 24) b.history.shift();
    b.lastMove = notePrefix || '';
    b.converged = width <= 0.004 || Math.abs(fmid) < 1e-7;
    if (b.converged) {
      b.auto = false;
      dom.autoBtn.textContent = '自动逼近';
      dom.autoBtn.setAttribute('aria-pressed', 'false');
    }
    renderTable();
    updateBisectReadouts();
    updateBracket();
  }

  function resetBisection(note) {
    const d = state.data;
    const b = state.bisect;

    b.auto = false;
    b.accum = 0;
    b.history = [];
    b.step = 0;
    b.converged = false;
    b.lastMove = '';
    dom.autoBtn.textContent = '自动逼近';
    dom.autoBtn.setAttribute('aria-pressed', 'false');

    if (!d || d.count !== 2) {
      b.l = b.r = b.mid = NaN;
      Q.clearGroup(bracketGroup);
      dom.nextBtn.disabled = true;
      dom.autoBtn.disabled = true;
      dom.resetBtn.disabled = true;
      dom.targetWrap.querySelectorAll('button').forEach(function (btn) { btn.disabled = true; });
      dom.estimate.textContent = '—';
      dom.error.textContent = '—';
      dom.intervalLen.textContent = '区间宽度 —';
      dom.tableBody.innerHTML = '<tr><td colspan="4" style="color:#829bac;padding:12px 8px;">当前不是“两个不同实根”的情形，二分法暂不适用。把割线移动到与抛物线相交两个点的位置再试。</td></tr>';
      dom.bisectStatus.textContent = note || '需要两个不同实根，才能确定异号区间。';
      return;
    }

    const exact = state.targetSide === 'left' ? d.x1 : d.x2;
    const R = Math.abs((d.x2 - d.x1) / 2);
    const pad = Math.max(0.45, R * 0.35);
    if (state.targetSide === 'left') {
      b.l = state.h - R - pad;
      b.r = state.h;
    } else {
      b.l = state.h;
      b.r = state.h + R + pad;
    }
    b.mid = (b.l + b.r) / 2;
    b.exact = exact;

    dom.nextBtn.disabled = false;
    dom.autoBtn.disabled = false;
    dom.resetBtn.disabled = false;
    dom.targetWrap.querySelectorAll('button').forEach(function (btn) { btn.disabled = false; });

    recordCurrentStep('');
    dom.bisectStatus.textContent = note ||
      `初始区间 [${Q.fixed(b.l, 3)}, ${Q.fixed(b.r, 3)}]，函数值 f(l) 与 f(r) 异号，区间内必有一个根。`;
  }

  function nextBisectionStep() {
    const d = state.data;
    const b = state.bisect;
    if (!d || d.count !== 2 || b.converged) {
      setAuto(false);
      return;
    }

    const fmid = evalDiff(b.mid);
    let note = '';
    if (Math.abs(fmid) < 1e-8) {
      b.converged = true;
      note = '中点恰好落在根上，逼近完成。';
    } else {
      const fl = evalDiff(b.l);
      if (Math.sign(fmid) === Math.sign(fl)) {
        b.l = b.mid;
        note = 'f(c) 与左端点同号，把左端点移到中点。';
      } else {
        b.r = b.mid;
        note = 'f(c) 与右端点同号，把右端点移到中点。';
      }
      b.mid = (b.l + b.r) / 2;
    }

    recordCurrentStep(note);
    dom.bisectStatus.textContent = `${note} 第 ${b.step} 次压缩后，区间宽度为 ${Q.fixed(b.r - b.l, 4)}。`;

    if (b.converged) {
      setAuto(false);
      dom.bisectStatus.textContent = `达到精度：当前近似根 c ≈ ${Q.fixed(b.mid, 5)}。`;
    }
  }

  function updateBisectReadouts() {
    const b = state.bisect;
    const d = state.data;
    if (!d || d.count !== 2) return;

    dom.estimate.textContent = Q.fixed(b.mid, 5).replace('-', '−');
    const error = Math.abs(b.mid - b.exact);
    dom.error.textContent = error.toFixed(5).replace('-', '−');
    dom.intervalLen.textContent = `区间宽度 ${Q.fixed(b.r - b.l, 4)}`;
  }

  function renderTable() {
    const b = state.bisect;
    if (!b.history.length) {
      dom.tableBody.innerHTML = '';
      return;
    }
    dom.tableBody.innerHTML = b.history.map(function (row, index) {
      const isLast = index === b.history.length - 1;
      const signClass = row.fmid > 0 ? 'pos' : row.fmid < 0 ? 'neg' : '';
      const fText = (row.fmid >= 0 ? '+' : '−') + Math.abs(row.fmid).toFixed(4);
      return `<tr class="${isLast ? 'is-latest' : ''}">
        <td>${row.step}</td>
        <td>[${row.l.toFixed(3).replace('-', '−')}, ${row.r.toFixed(3).replace('-', '−')}]</td>
        <td>${row.mid.toFixed(4).replace('-', '−')}</td>
        <td class="${signClass}">${fText}</td>
      </tr>`;
    }).join('');

    dom.tableWrap.scrollTop = dom.tableWrap.scrollHeight;
  }

  /* ============================ 刷新入口 ============================ */

  function recalculate() {
    state.data = computeData();
    updateCurve();
    updateCuttingLine();
    updateIntersections();
    refreshCaseUI();
    resetBisection();
    refreshMath();
  }

  /* ============================ 事件 ============================ */

  function bindEvents() {
    Q.bindRange(dom.a, function (value) {
      const previous = state.a;
      if (Math.abs(value) < 0.05) {
        const snapped = previous < 0 ? -0.1 : 0.1;
        dom.a.value = String(snapped);
        Q.updateRangeFill(dom.a);
        state.a = snapped;
      } else {
        state.a = value;
      }
      recalculate();
    });

    Q.bindRange(dom.h, function (value) {
      state.h = value;
      recalculate();
    });

    Q.bindRange(dom.k, function (value) {
      state.k = value;
      recalculate();
    });

    Q.bindRange(dom.m, function (value) {
      state.m = value;
      recalculate();
    });

    Q.bindSegmented(dom.targetWrap, 'button', function (button) {
      state.targetSide = button.dataset.side;
      resetBisection(`已选择${state.targetSide === 'left' ? '左' : '右'}根，区间重新初始化。`);
    });

    dom.nextBtn.addEventListener('click', function () {
      setAuto(false);
      nextBisectionStep();
    });

    dom.autoBtn.addEventListener('click', function () {
      if (state.bisect.auto) {
        setAuto(false);
        dom.bisectStatus.textContent = '自动逼近已暂停，可以手动点击“下一步”。';
        return;
      }
      if (state.bisect.converged) {
        resetBisection('重新开始：区间已重置。');
      }
      setAuto(true);
      dom.bisectStatus.textContent = '自动逼近中：每 0.55 秒压缩一次区间。';
    });

    dom.resetBtn.addEventListener('click', function () {
      setAuto(false);
      resetBisection('区间已重置。');
    });

    dom.casePresets.forEach(function (button) {
      button.addEventListener('click', function () {
        const caseName = button.dataset.case;
        const sign = state.a > 0 ? 1 : -1;
        const targetK = 0;
        let targetM = 0;
        if (caseName === 'two') targetM = targetK + sign * 2;
        if (caseName === 'none') targetM = targetK - sign * 2;

        state.k = targetK;
        state.m = targetM;
        dom.k.value = String(targetK);
        dom.m.value = String(targetM);
        Q.updateRangeFill(dom.k);
        Q.updateRangeFill(dom.m);
        recalculate();
      });
    });

    dom.resetView.addEventListener('click', function () {
      stage.resetView();
    });
  }

  function init() {
    if (state.initialized) return;

    dom.stage = document.getElementById('stage-roots');
    dom.a = document.getElementById('roots-a');
    dom.h = document.getElementById('roots-h');
    dom.k = document.getElementById('roots-k');
    dom.m = document.getElementById('roots-m');
    dom.aVal = document.getElementById('roots-a-val');
    dom.hVal = document.getElementById('roots-h-val');
    dom.kVal = document.getElementById('roots-k-val');
    dom.mVal = document.getElementById('roots-m-val');
    dom.caseChip = document.getElementById('roots-case-chip');
    dom.caseText = document.getElementById('roots-case-text');
    dom.equation = document.getElementById('roots-equation');
    dom.delta = document.getElementById('roots-delta');
    dom.rootsValue = document.getElementById('roots-roots');
    dom.countChip = document.getElementById('roots-count');
    dom.hudX1 = document.getElementById('roots-hud-x1');
    dom.hudX2 = document.getElementById('roots-hud-x2');
    dom.hudCount = document.getElementById('roots-hud-count');
    dom.intervalLen = document.getElementById('roots-interval-len');
    dom.targetWrap = document.getElementById('roots-target');
    dom.nextBtn = document.getElementById('roots-bisect-next');
    dom.autoBtn = document.getElementById('roots-bisect-auto');
    dom.resetBtn = document.getElementById('roots-bisect-reset');
    dom.estimate = document.getElementById('roots-bisect-estimate');
    dom.error = document.getElementById('roots-bisect-error');
    dom.bisectStatus = document.getElementById('roots-bisect-status');
    dom.tableBody = document.getElementById('roots-table-body');
    dom.tableWrap = dom.tableBody.closest('.table-wrap');
    dom.casePresets = Array.from(document.querySelectorAll('.roots-case-preset'));
    dom.resetView = document.getElementById('roots-reset');

    state.a = Number(dom.a.value);
    state.h = Number(dom.h.value);
    state.k = Number(dom.k.value);
    state.m = Number(dom.m.value);

    buildScene();
    bindEvents();
    recalculate();
    state.initialized = true;
  }

  Q.registerModule('roots', {
    init,
    show() {
      if (stage) requestAnimationFrame(function () { stage.resize(); });
    },
    hide() {
      setAuto(false);
    },
    tick(dt) {
      const b = state.bisect;
      if (!b.auto) return;
      b.accum += dt;
      if (b.accum >= 0.55) {
        b.accum = 0;
        nextBisectionStep();
      }
    },
    render() {
      if (stage) Q.renderStage(stage);
    }
  });

})(window);
