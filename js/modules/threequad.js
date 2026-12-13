/* ==========================================================================
   模块 05-A · 三个二次
   --------------------------------------------------------------------------
   y = a(x−h)² + k  ⇄  a(x−h)² + k = 0  ⇄  y > 0 / y < 0 等不等式的解集
   判别式：Δ = b² − 4ac = −4ak
   · Δ>0：两个交点；Δ=0：一个交点；Δ<0：无交点
   · 开口方向与不等式方向共同决定解集
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const raw = String.raw;
  const EPS = 1e-8;
  const X_HALF = 8.6;
  const SIGN_META = {
    gt: { tex: '>', plain: '>', wantsPositive: true, inclusive: false },
    lt: { tex: '<', plain: '<', wantsPositive: false, inclusive: false },
    ge: { tex: raw`\ge`, plain: '≥', wantsPositive: true, inclusive: true },
    le: { tex: raw`\le`, plain: '≤', wantsPositive: false, inclusive: true }
  };

  const state = {
    initialized: false,
    a: 1,
    h: 0,
    k: -2,
    sign: 'gt',
    ctx: null,
    width: 0,
    height: 0,
    dpr: 1,
    data: null,
    solution: null
  };

  const dom = {};
  let resizeTimer = 0;

  /* ============================ 数学核心 ============================ */

  function vertexFactor() {
    const h = state.h;
    if (Math.abs(h) < 0.05) return 'x^{2}';
    return h > 0
      ? `(x-${Q.fmt(h, 1)})^{2}`
      : `(x+${Q.fmt(-h, 1)})^{2}`;
  }

  function functionTex() {
    const a = Q.fmt(state.a, 1);
    const tail = state.k >= 0
      ? `+${Q.fmt(state.k, 1)}`
      : `-${Q.fmt(-state.k, 1)}`;
    return `y=${a}${vertexFactor()}${tail}`;
  }

  function computeData() {
    const a = state.a;
    const h = state.h;
    const k = state.k;
    const delta = -4 * a * k;
    const ratio = -k / a;
    let roots = [];
    let count = 0;

    if (ratio > EPS) {
      const r = Math.sqrt(ratio);
      roots = [h - r, h + r];
      count = 2;
    } else if (Math.abs(ratio) <= EPS) {
      roots = [h];
      count = 1;
    }

    return {
      a,
      h,
      k,
      delta,
      ratio,
      roots,
      count,
      caseKey: count === 2 ? 'two' : count === 1 ? 'one' : 'none',
      functionTex: functionTex()
    };
  }

  function buildSolution(data) {
    const meta = SIGN_META[state.sign];
    const inclusive = meta.inclusive;
    const wantsPositive = meta.wantsPositive;

    if (data.count === 2) {
      const r1 = data.roots[0];
      const r2 = data.roots[1];
      const outsideMatches = wantsPositive === (data.a > 0);
      if (outsideMatches) {
        return {
          type: 'union',
          intervals: [
            { a: -Infinity, b: r1, aOpen: true, bOpen: !inclusive },
            { a: r2, b: Infinity, aOpen: !inclusive, bOpen: true }
          ],
          roots: [r1, r2]
        };
      }
      return {
        type: 'interval',
        intervals: [{ a: r1, b: r2, aOpen: !inclusive, bOpen: !inclusive }],
        roots: [r1, r2]
      };
    }

    if (data.count === 1) {
      const r = data.roots[0];
      const positiveAway = data.a > 0;
      if (wantsPositive === positiveAway) {
        if (inclusive) {
          return { type: 'all', intervals: [], roots: [r] };
        }
        return { type: 'punctured', intervals: [], roots: [r], point: r };
      }
      if (inclusive) {
        return { type: 'singleton', intervals: [], roots: [r], point: r };
      }
      return { type: 'empty', intervals: [], roots: [r] };
    }

    if (wantsPositive === (data.a > 0)) {
      return { type: 'all', intervals: [], roots: [] };
    }
    return { type: 'empty', intervals: [], roots: [] };
  }

  function boundTex(value) {
    if (value === -Infinity) return raw`-\infty`;
    if (value === Infinity) return raw`+\infty`;
    return Q.fmt(value, 2);
  }

  function intervalTex(interval) {
    const left = interval.aOpen ? '(' : '[';
    const right = interval.bOpen ? ')' : ']';
    return `${left}${boundTex(interval.a)},${boundTex(interval.b)}${right}`;
  }

  function solutionSetTex(solution) {
    if (solution.type === 'all') return raw`\mathbb{R}`;
    if (solution.type === 'empty') return raw`\varnothing`;
    if (solution.type === 'singleton') return `\\{${Q.fmt(solution.point, 2)}\\}`;
    if (solution.type === 'punctured') {
      return `(-\\infty,${Q.fmt(solution.point, 2)})\\cup(${Q.fmt(solution.point, 2)},+\\infty)`;
    }
    return solution.intervals.map(intervalTex).join(raw`\cup`);
  }

  function solutionPlain(solution) {
    if (solution.type === 'all') return '全体实数 R';
    if (solution.type === 'empty') return '空集 ∅';
    if (solution.type === 'singleton') return `x = ${Q.fixed(solution.point, 2)}`;
    if (solution.type === 'punctured') return `x ≠ ${Q.fixed(solution.point, 2)}`;

    return solution.intervals.map(function (interval) {
      if (interval.a === -Infinity) {
        return `x ${interval.bOpen ? '<' : '≤'} ${Q.fixed(interval.b, 2)}`;
      }
      if (interval.b === Infinity) {
        return `x ${interval.aOpen ? '>' : '≥'} ${Q.fixed(interval.a, 2)}`;
      }
      const leftOp = interval.aOpen ? '<' : '≤';
      const rightOp = interval.bOpen ? '<' : '≤';
      return `${Q.fixed(interval.a, 2)} ${leftOp} x ${rightOp} ${Q.fixed(interval.b, 2)}`;
    }).join(' 或 ');
  }

  function rootsPlain(data) {
    if (data.count === 2) {
      return `x₁ = ${Q.fixed(data.roots[0], 2)}，x₂ = ${Q.fixed(data.roots[1], 2)}`;
    }
    if (data.count === 1) return `x₁ = x₂ = ${Q.fixed(data.roots[0], 2)}`;
    return '无实根';
  }

  /* ============================ 画布 ============================ */

  function resizeCanvas() {
    if (!dom.canvas) return;
    const fit = Q.fitCanvas(dom.canvas, 720, 520);
    state.ctx = fit.ctx;
    state.width = fit.width;
    state.height = fit.height;
    state.dpr = fit.dpr;
    drawCanvas();
  }

  function mapX(x, geom) {
    return geom.cx + x * geom.scale;
  }

  function mapY(y, geom) {
    return geom.cy - y * geom.scale;
  }

  function signSatisfied(y) {
    if (state.sign === 'gt') return y > EPS;
    if (state.sign === 'lt') return y < -EPS;
    if (state.sign === 'ge') return y >= -EPS;
    return y <= EPS;
  }

  function drawGrid(ctx, geom) {
    const width = state.width;
    const height = state.height;
    const xMin = Math.floor((-geom.cx) / geom.scale) - 1;
    const xMax = Math.ceil((width - geom.cx) / geom.scale) + 1;
    const yMax = Math.ceil(geom.cy / geom.scale) + 1;
    const yMin = -Math.ceil((height - geom.cy) / geom.scale) - 1;

    ctx.save();
    ctx.strokeStyle = 'rgba(144, 177, 192, 0.065)';
    ctx.lineWidth = 1;
    for (let x = xMin; x <= xMax; x += 1) {
      const px = mapX(x, geom);
      ctx.beginPath();
      ctx.moveTo(px, 8);
      ctx.lineTo(px, height - 8);
      ctx.stroke();
    }
    for (let y = yMin; y <= yMax; y += 1) {
      const py = mapY(y, geom);
      ctx.beginPath();
      ctx.moveTo(8, py);
      ctx.lineTo(width - 8, py);
      ctx.stroke();
    }
    ctx.restore();

    // 坐标轴
    ctx.strokeStyle = 'rgba(183, 214, 223, 0.32)';
    ctx.lineWidth = 1.2;
    const axisY = mapY(0, geom);
    const axisX = mapX(0, geom);
    ctx.beginPath();
    ctx.moveTo(12, axisY);
    ctx.lineTo(width - 10, axisY);
    ctx.moveTo(axisX, height - 10);
    ctx.lineTo(axisX, 12);
    ctx.stroke();

    // 箭头
    ctx.fillStyle = 'rgba(183, 214, 223, 0.5)';
    ctx.beginPath();
    ctx.moveTo(width - 10, axisY);
    ctx.lineTo(width - 20, axisY - 4);
    ctx.lineTo(width - 20, axisY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(axisX, 12);
    ctx.lineTo(axisX - 4, 22);
    ctx.lineTo(axisX + 4, 22);
    ctx.closePath();
    ctx.fill();

    // 刻度数字
    ctx.font = '9px "Cascadia Code", "Consolas", monospace';
    ctx.fillStyle = 'rgba(145, 176, 190, 0.62)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let x = Math.ceil(xMin / 2) * 2; x <= xMax; x += 2) {
      if (x === 0) continue;
      const px = mapX(x, geom);
      if (px < 22 || px > width - 18) continue;
      ctx.fillText(String(x), px, axisY + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let y = Math.ceil(yMin / 2) * 2; y <= yMax; y += 2) {
      if (y === 0) continue;
      const py = mapY(y, geom);
      if (py < 16 || py > height - 14) continue;
      ctx.fillText(String(y), axisX - 6, py);
    }

    ctx.fillStyle = 'rgba(174, 208, 216, 0.68)';
    ctx.font = 'italic 11px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('x', width - 20, axisY + 9);
    ctx.fillText('y', axisX + 8, 18);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = '9px "Cascadia Code", "Consolas", monospace';
    ctx.fillText('O', axisX - 6, axisY + 6);
  }

  function shadeSolutions(ctx, geom, solution) {
    if (solution.type === 'empty') return;
    const width = state.width;
    const height = state.height;
    const xMin = -geom.cx / geom.scale;
    const xMax = (width - geom.cx) / geom.scale;

    if (solution.type !== 'singleton') {
      ctx.save();
      ctx.fillStyle = 'rgba(62, 224, 198, 0.078)';
      if (solution.type === 'all' || solution.type === 'punctured') {
        ctx.fillRect(8, 8, width - 16, height - 16);
      } else {
        solution.intervals.forEach(function (interval) {
          const start = Math.max(xMin, interval.a === -Infinity ? xMin : interval.a);
          const end = Math.min(xMax, interval.b === Infinity ? xMax : interval.b);
          if (end <= start) return;
          const x1 = mapX(start, geom);
          const x2 = mapX(end, geom);
          ctx.fillRect(x1, 8, Math.max(1, x2 - x1), height - 16);
        });
      }
      ctx.restore();
    }

    // 在 x 轴上直接标出解集范围，避免只靠大面积底色判断
    const axisY = mapY(0, geom);
    ctx.save();
    ctx.strokeStyle = 'rgba(102, 245, 220, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    if (solution.type === 'all' || solution.type === 'punctured') {
      ctx.beginPath();
      ctx.moveTo(12, axisY);
      ctx.lineTo(width - 10, axisY);
      ctx.stroke();
    } else if (solution.type === 'interval' || solution.type === 'union') {
      solution.intervals.forEach(function (interval) {
        const start = interval.a === -Infinity ? xMin : Math.max(xMin, interval.a);
        const end = interval.b === Infinity ? xMax : Math.min(xMax, interval.b);
        if (end <= start) return;
        ctx.beginPath();
        ctx.moveTo(mapX(start, geom), axisY);
        ctx.lineTo(mapX(end, geom), axisY);
        ctx.stroke();
      });
    } else if (solution.type === 'singleton') {
      ctx.fillStyle = '#66f5dc';
      ctx.beginPath();
      ctx.arc(mapX(solution.point, geom), axisY, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParabola(ctx, geom, data) {
    const width = state.width;
    const height = state.height;
    const xMin = -geom.cx / geom.scale;
    const xMax = (width - geom.cx) / geom.scale;
    const steps = 360;

    ctx.save();
    ctx.beginPath();
    ctx.rect(6, 6, width - 12, height - 12);
    ctx.clip();

    // 基础曲线
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / steps;
      const y = data.a * (x - data.h) * (x - data.h) + data.k;
      const px = mapX(x, geom);
      const py = mapY(y, geom);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.strokeStyle = 'rgba(62, 224, 198, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // 满足当前不等式的曲线段
    ctx.beginPath();
    let active = false;
    for (let i = 0; i <= steps; i += 1) {
      const x = xMin + ((xMax - xMin) * i) / steps;
      const y = data.a * (x - data.h) * (x - data.h) + data.k;
      const px = mapX(x, geom);
      const py = mapY(y, geom);
      if (signSatisfied(y)) {
        if (!active) {
          ctx.moveTo(px, py);
          active = true;
        } else {
          ctx.lineTo(px, py);
        }
      } else {
        active = false;
      }
    }
    ctx.strokeStyle = '#5cf0d8';
    ctx.lineWidth = 3.2;
    ctx.shadowColor = 'rgba(62, 224, 198, 0.6)';
    ctx.shadowBlur = 9;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  function drawMarkers(ctx, geom, data, solution) {
    const axisY = mapY(0, geom);

    // 解集的边界（实根处）
    ctx.save();
    ctx.strokeStyle = 'rgba(62, 224, 198, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 6]);
    data.roots.forEach(function (root) {
      const px = mapX(root, geom);
      if (px < 8 || px > state.width - 8) return;
      ctx.beginPath();
      ctx.moveTo(px, 8);
      ctx.lineTo(px, state.height - 8);
      ctx.stroke();
    });
    ctx.restore();

    // 对称轴
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 200, 87, 0.22)';
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(mapX(data.h, geom), 8);
    ctx.lineTo(mapX(data.h, geom), state.height - 8);
    ctx.stroke();
    ctx.restore();

    // 顶点
    const vx = mapX(data.h, geom);
    const vy = mapY(data.k, geom);
    if (vx > 12 && vx < state.width - 12 && vy > 12 && vy < state.height - 12) {
      ctx.fillStyle = '#ffc857';
      ctx.beginPath();
      ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(7, 16, 24, 0.8)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.font = '9.5px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgba(255, 220, 147, 0.8)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`顶点 (${Q.fixed(data.h, 1)}, ${Q.fixed(data.k, 1)})`, vx + 8, vy - 5);
    }

    // 与 x 轴交点
    data.roots.forEach(function (root, index) {
      const px = mapX(root, geom);
      if (px < 8 || px > state.width - 8) return;
      ctx.fillStyle = '#ffc857';
      ctx.beginPath();
      ctx.arc(px, axisY, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(7,16,24,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const above = data.roots.length === 2 && index === 1;
      const labelY = above ? axisY - 10 : axisY + 17;
      ctx.fillStyle = 'rgba(255, 224, 158, 0.92)';
      ctx.font = '9.5px "Cascadia Code", "Consolas", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = above ? 'bottom' : 'top';
      ctx.fillText(`x${index === 0 ? '₁' : '₂'}=${Q.fixed(root, 2)}`, px, labelY);
    });

    // 指定点解（如 x = 3.16）
    if (solution.type === 'singleton' && data.roots.length) {
      const px = mapX(data.roots[0], geom);
      if (px > 8 && px < state.width - 8) {
        ctx.strokeStyle = 'rgba(255, 200, 87, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, axisY - 12);
        ctx.lineTo(px, axisY + 12);
        ctx.stroke();
      }
    }
  }

  function drawCanvas() {
    const ctx = state.ctx;
    if (!ctx || !state.data || !state.solution) return;
    const width = state.width;
    const height = state.height;
    ctx.clearRect(0, 0, width, height);

    const scale = (width - 28) / (2 * X_HALF);
    const geom = {
      cx: width / 2,
      cy: height / 2 + 10,
      scale
    };

    drawGrid(ctx, geom);
    shadeSolutions(ctx, geom, state.solution);
    drawParabola(ctx, geom, state.data);
    drawMarkers(ctx, geom, state.data, state.solution);
  }

  /* ============================ 数轴 ============================ */

  function renderNumberLine(solution) {
    if (!dom.numberLine) return;
    const width = 520;
    const height = 94;
    const left = 28;
    const right = 492;
    const axisY = 43;

    let min = -6;
    let max = 6;
    (solution.roots || []).forEach(function (root) {
      min = Math.min(min, root - 1.1);
      max = Math.max(max, root + 1.1);
    });
    if (min === max) {
      min -= 1;
      max += 1;
    }

    function map(value) {
      return left + ((value - min) / (max - min)) * (right - left);
    }

    let highlight = '';
    let circles = '';

    if (solution.type === 'all' || solution.type === 'punctured') {
      highlight = `<line x1="${left}" y1="${axisY}" x2="${right}" y2="${axisY}" stroke="#3ee0c6" stroke-width="4.5" stroke-linecap="round"/>`;
    } else if (solution.type !== 'empty' && solution.type !== 'singleton') {
      solution.intervals.forEach(function (interval) {
        const start = interval.a === -Infinity ? min : Math.max(min, interval.a);
        const end = interval.b === Infinity ? max : Math.min(max, interval.b);
        if (end < min || start > max || end < start) return;
        highlight += `<line x1="${map(start).toFixed(1)}" y1="${axisY}" x2="${map(end).toFixed(1)}" y2="${axisY}" stroke="#3ee0c6" stroke-width="4.5" stroke-linecap="round"/>`;
      });
      solution.intervals.forEach(function (interval) {
        [['a', interval.a, interval.aOpen], ['b', interval.b, interval.bOpen]].forEach(function (endpoint) {
          const value = endpoint[1];
          if (!Number.isFinite(value)) return;
          const x = map(value);
          const open = endpoint[2];
          circles += open
            ? `<circle cx="${x.toFixed(1)}" cy="${axisY}" r="4.5" fill="#07141b" stroke="#3ee0c6" stroke-width="2.2"/>`
            : `<circle cx="${x.toFixed(1)}" cy="${axisY}" r="4.6" fill="#3ee0c6" stroke="#07141b" stroke-width="1.4"/>`;
        });
      });
    }

    if (solution.type === 'singleton' || solution.type === 'punctured') {
      const x = map(solution.point);
      circles += solution.type === 'singleton'
        ? `<circle cx="${x.toFixed(1)}" cy="${axisY}" r="4.8" fill="#3ee0c6" stroke="#07141b" stroke-width="1.4"/>`
        : `<circle cx="${x.toFixed(1)}" cy="${axisY}" r="4.8" fill="#07141b" stroke="#3ee0c6" stroke-width="2.2"/>`;
    }

    const tickValues = [0].concat((solution.roots || []).slice());
    const seen = new Set();
    let ticks = '';
    let labels = '';
    tickValues.forEach(function (value) {
      const key = value.toFixed(3);
      if (seen.has(key)) return;
      seen.add(key);
      const x = map(value);
      if (x < left - 2 || x > right + 2) return;
      const isRoot = (solution.roots || []).some(function (root) { return Math.abs(root - value) < 1e-6; });
      ticks += `<line x1="${x.toFixed(1)}" y1="${axisY - 5}" x2="${x.toFixed(1)}" y2="${axisY + 5}" stroke="rgba(179,211,218,0.48)" stroke-width="1"/>`;
      labels += `<text x="${x.toFixed(1)}" y="${axisY + 23}" text-anchor="middle" fill="${isRoot ? 'rgba(255,215,135,0.86)' : 'rgba(160,191,204,0.6)'}" font-size="10.5" font-family="'Cascadia Code','Consolas',monospace">${isRoot ? Q.fixed(value, 2) : '0'}</text>`;
    });

    const emptyLabel = solution.type === 'empty'
      ? `<text x="${right}" y="17" text-anchor="end" fill="rgba(255,124,124,0.72)" font-size="10" font-family="'Segoe UI','Microsoft YaHei',sans-serif">空集 ∅</text>`
      : '';

    dom.numberLine.innerHTML = `
      <line x1="${left}" y1="${axisY}" x2="${right + 2}" y2="${axisY}" stroke="rgba(154,184,196,0.3)" stroke-width="1.5"/>
      ${highlight}
      <path d="M ${right + 2} ${axisY} l -8 -4 v 8 Z" fill="rgba(179,208,215,0.5)"/>
      ${ticks}
      ${labels}
      ${circles}
      ${emptyLabel}
    `;
  }

  /* ============================ 面板与公式 ============================ */

  function refreshUI() {
    const data = state.data;
    const solution = state.solution;
    const meta = SIGN_META[state.sign];
    const solutionTex = solutionSetTex(solution);
    const signTex = meta.tex;
    const signPlain = state.sign === 'gt' ? 'y > 0'
      : state.sign === 'lt' ? 'y < 0'
        : state.sign === 'ge' ? 'y ≥ 0' : 'y ≤ 0';

    dom.aVal.textContent = Q.fixed(state.a, 1);
    dom.hVal.textContent = Q.fixed(state.h, 1);
    dom.kVal.textContent = Q.fixed(state.k, 1);

    const caseText = data.count === 2 ? '两个交点' : data.count === 1 ? '一个交点' : '没有交点';
    const deltaText = data.delta > EPS ? 'Δ > 0' : Math.abs(data.delta) <= EPS ? 'Δ = 0' : 'Δ < 0';
    dom.caseChip.textContent = `${deltaText} · ${caseText}`;
    Q.setSceneFormulaState(dom.caseChip, data.count === 2 ? 'safe' : data.count === 1 ? 'amber' : 'danger');

    Q.setChip(dom.deltaBadge, data.count === 2 ? 'teal' : data.count === 1 ? 'amber' : 'coral', deltaText);
    dom.hudRoots.textContent = rootsPlain(data);
    dom.hudSign.textContent = signPlain;
    dom.hudSolution.textContent = solutionPlain(solution);

    const equationTex = `${data.functionTex.replace(/^y=/, '')}=0`;
    Q.setMath(dom.linkEquation, `$${data.functionTex}$`, 70);
    Q.setMath(dom.linkRoots, `$${equationTex}$`, 70);
    Q.setMath(dom.linkSolution, `$S=${solutionTex}$`, 70);

    const solutionBody = raw`\begin{aligned}
      ${data.functionTex.replace(/^y=/, '')} &${signTex} 0\\
      S &= ${solutionTex}
    \end{aligned}`;
    Q.setMath(dom.solutionBox, `$$${solutionBody}$$`, 90);

    dom.step.textContent = buildStep(data, solution);

    document.querySelectorAll('.tq-case').forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.case === data.caseKey);
    });

    drawCanvas();
    renderNumberLine(solution);
  }

  function buildStep(data, solution) {
    const meta = SIGN_META[state.sign];
    const direction = meta.wantsPositive ? '上方' : '下方';
    const inclusiveText = meta.inclusive ? '，包含函数值为 0 的端点' : '，不包含函数值为 0 的端点';

    if (data.count === 2) {
      return `Δ > 0，方程有两个实根 ${Q.fixed(data.roots[0], 2)} 与 ${Q.fixed(data.roots[1], 2)}。抛物线在两根之间、两根之外的符号不同；当前取图象位于 x 轴${direction}的部分${inclusiveText}。`;
    }
    if (data.count === 1) {
      return `Δ = 0，抛物线与 x 轴只有一个公共点 x = ${Q.fixed(data.roots[0], 2)}。除这个点外，函数值恒${data.a > 0 ? '为正' : '为负'}；结合不等式的严格性或取等条件，即可得到当前解集${inclusiveText}。`;
    }
    const signText = meta.inclusive
      ? (meta.wantsPositive ? 'y ≥ 0' : 'y ≤ 0')
      : (meta.wantsPositive ? 'y > 0' : 'y < 0');
    const holdsForAll = meta.wantsPositive === (data.a > 0);
    return `Δ < 0，抛物线与 x 轴没有公共点，函数值恒${data.a > 0 ? '为正' : '为负'}。因此 ${signText} ${holdsForAll ? '对一切实数成立，解集为 R。' : '无解，解集为空集。'}`;
  }

  function refreshAll() {
    state.data = computeData();
    state.solution = buildSolution(state.data);
    refreshUI();
  }

  /* ============================ 情景按钮 ============================ */

  function applyCase(caseKey) {
    const signA = state.a >= 0 ? 1 : -1;
    let k = 0;
    if (caseKey === 'two') k = -signA * 2;
    else if (caseKey === 'one') k = 0;
    else k = signA * 2;

    state.k = k;
    Q.setRangeValue(dom.k, k, true);
    refreshAll();
  }

  /* ============================ 事件绑定 ============================ */

  function bindEvents() {
    Q.bindRange(dom.a, function (value) {
      if (Math.abs(value) < 0.05) {
        const next = state.a >= 0 ? -0.1 : 0.1;
        state.a = next;
        Q.setRangeValue(dom.a, next, true);
      } else {
        state.a = value;
      }
      refreshAll();
    });

    Q.bindRange(dom.h, function (value) {
      state.h = value;
      refreshAll();
    });

    Q.bindRange(dom.k, function (value) {
      state.k = value;
      refreshAll();
    });

    Q.bindSegmented(dom.signGroup, '.seg-btn', function (button) {
      state.sign = button.dataset.sign;
      refreshAll();
    });

    dom.caseButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        applyCase(button.dataset.case);
      });
    });

    global.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (!dom.canvas || dom.canvas.offsetParent === null) return;
        resizeCanvas();
      }, 150);
    });
  }

  /* ============================ 初始化 ============================ */

  function init() {
    if (state.initialized) return;

    dom.canvas = document.getElementById('tq-canvas');
    dom.caseChip = document.getElementById('tq-case-chip');
    dom.hudRoots = document.getElementById('tq-hud-roots');
    dom.hudSign = document.getElementById('tq-hud-sign');
    dom.hudSolution = document.getElementById('tq-hud-solution');
    dom.a = document.getElementById('tq-a');
    dom.h = document.getElementById('tq-h');
    dom.k = document.getElementById('tq-k');
    dom.aVal = document.getElementById('tq-a-val');
    dom.hVal = document.getElementById('tq-h-val');
    dom.kVal = document.getElementById('tq-k-val');
    dom.signGroup = document.getElementById('tq-sign');
    dom.caseButtons = Array.from(document.querySelectorAll('.tq-case'));
    dom.deltaBadge = document.getElementById('tq-delta-badge');
    dom.linkEquation = document.getElementById('tq-link-equation');
    dom.linkRoots = document.getElementById('tq-link-roots');
    dom.linkSolution = document.getElementById('tq-link-solution');
    dom.solutionBox = document.getElementById('tq-solution');
    dom.numberLine = document.getElementById('tq-numberline');
    dom.step = document.getElementById('tq-step');

    state.a = Number(dom.a.value);
    state.h = Number(dom.h.value);
    state.k = Number(dom.k.value);

    state.data = computeData();
    state.solution = buildSolution(state.data);
    refreshUI();
    resizeCanvas();
    bindEvents();
    state.initialized = true;
  }

  Q.registerModule('threequad', {
    init,
    show() {
      if (!state.initialized) return;
      requestAnimationFrame(function () {
        resizeCanvas();
        refreshUI();
      });
    }
  });

})(window);
