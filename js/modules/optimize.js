/* ==========================================================================
   模块 04-B · 最值工坊
   --------------------------------------------------------------------------
   三个真实问题共享“参数 → 二次函数 → 顶点最值”的教学结构：
   1. 菜园围栏：L = 2x + 长，S = x(L − 2x)
   2. 窗框采光：L = 2h + x + πx/2，A = xh + πx²/8
   3. 商品定价：售价 60+n 元，销量 300−10n 件，W=(60+n−c)(300−10n)
   橙色控制点支持直接拖动，滑杆与图示双向同步。
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;
  const raw = String.raw;

  const COLORS = {
    teal: '#3ee0c6',
    amber: '#ffc857',
    coral: '#ff7c7c',
    text: '#edf6f7',
    muted: '#8eafba',
    dim: 'rgba(150, 185, 199, 0.42)',
    line: 'rgba(155, 187, 207, 0.13)',
    bg: 'rgba(7, 17, 24, 0.5)'
  };

  const state = {
    initialized: false,
    opt: 'garden',
    garden: { L: 20, x: 5 },
    window: { L: 8, x: 2.2 },
    pricing: { cost: 40, n: 5 },
    dragGardenScale: 1,
    dragWindowScale: 1,
    dragPricingScale: 30,
    renderQueued: 0
  };

  const dom = {};
  const drag = {
    active: false,
    kind: null,
    svg: null,
    pointerId: null,
    startX: 0,
    startY: 0,
    startValue: 0,
    axis: 'x',
    scale: 1
  };

  /* ============================ 数值工具 ============================ */

  function clampValue(value, min, max, step) {
    const clamped = Q.clamp(value, min, max);
    return Math.round(clamped / step) * step;
  }

  function gardenModel() {
    const L = state.garden.L;
    const x = state.garden.x;
    const length = Math.max(0, L - 2 * x);
    return {
      L,
      x,
      length,
      area: x * length,
      optX: L / 4,
      optLength: L / 2,
      optArea: (L * L) / 8
    };
  }

  function windowModel() {
    const L = state.window.L;
    const x = state.window.x;
    const h = Math.max(0, (L - x * (1 + Math.PI / 2)) / 2);
    const area = x * h + (Math.PI * x * x) / 8;
    const optX = (2 * L) / (4 + Math.PI);
    const optH = Math.max(0, (L - optX * (1 + Math.PI / 2)) / 2);
    const optArea = optX * optH + (Math.PI * optX * optX) / 8;
    return { L, x, h, area, optX, optH, optArea };
  }

  function pricingModel() {
    const cost = state.pricing.cost;
    const n = state.pricing.n;
    const price = 60 + n;
    const demand = Math.max(0, 300 - 10 * n);
    const unitProfit = price - cost;
    const profit = unitProfit * demand;
    const optN = Q.clamp(cost / 2 - 15, 0, 20);
    const optPrice = 60 + optN;
    const optDemand = Math.max(0, 300 - 10 * optN);
    const optProfit = (optPrice - cost) * optDemand;
    return { cost, n, price, demand, unitProfit, profit, optN, optProfit };
  }

  /* ============================ 界面同步 ============================ */

  function updateGardenUI() {
    const data = gardenModel();
    dom.gardenLVal.textContent = `${Q.fixed(data.L, 1)} m`;
    dom.gardenXVal.textContent = `${Q.fixed(data.x, 1)} m`;
    dom.gardenArea.textContent = `${Q.fixed(data.area, 2)} m²`;
    dom.gardenOptX.textContent = `${Q.fixed(data.optX, 2)} m`;
    dom.gardenOptArea.textContent = `${Q.fixed(data.optArea, 2)} m²`;
    dom.gardenOptLength.textContent = `${Q.fixed(data.optLength, 2)} m`;

    const near = Math.abs(data.x - data.optX) <= 0.051;
    Q.setChip(dom.gardenBadge, near ? 'teal' : 'amber', near ? '达到最优' : '可继续优化');
    dom.gardenNote.textContent = near
      ? '当前宽度正好取到抛物线顶点：x = L/4。此时菜园面积最大，配方结果中的常数项就是最大面积。'
      : `当前面积 ${Q.fixed(data.area, 2)} m²。把宽度调到 x = L/4 = ${Q.fixed(data.optX, 2)} m 时，可取得最大面积 ${Q.fixed(data.optArea, 2)} m²。`;

    const a = -2;
    const vertexK = (data.L * data.L) / 8;
    const formula = raw`\begin{aligned}
      S &= x(L-2x)=x(${Q.fmt(data.L, 1)}-2x)\\
      &= ${Q.fmt(a, 1)}\left(x-${Q.fmt(data.optX, 2)}\right)^{2}+${Q.fmt(vertexK, 2)}
    \end{aligned}`;
    Q.setMath(dom.gardenFormula, `$$${formula}$$`, 80);
  }

  function updateWindowUI() {
    const data = windowModel();
    dom.windowLVal.textContent = `${Q.fixed(data.L, 1)} m`;
    dom.windowXVal.textContent = `${Q.fixed(data.x, 2)} m`;
    dom.windowArea.textContent = `${Q.fixed(data.area, 2)} m²`;
    dom.windowOptX.textContent = `${Q.fixed(data.optX, 2)} m`;
    dom.windowHeight.textContent = `${Q.fixed(data.h, 2)} m`;
    dom.windowOptArea.textContent = `${Q.fixed(data.optArea, 2)} m²`;

    const near = Math.abs(data.x - data.optX) <= 0.06;
    Q.setChip(dom.windowBadge, near ? 'teal' : 'amber', near ? '达到最优' : '可继续优化');
    const b = data.L / 2;
    const a = -(4 + Math.PI) / 8;
    const formula = raw`\begin{aligned}
      h &= \frac{${Q.fmt(data.L, 1)}-(1+\frac{\pi}{2})x}{2}\\
      A &= xh+\frac{\pi}{8}x^{2}=${Q.fmt(b, 2)}x${a < 0 ? '-' : '+'}${Q.fmt(Math.abs(a), 3)}x^{2}
    \end{aligned}`;
    Q.setMath(dom.windowFormula, `$$${formula}$$`, 80);
  }

  function updatePricingUI() {
    const data = pricingModel();
    dom.pricingCostVal.textContent = `${Q.fixed(data.cost, 2)} 元`;
    dom.pricingNVal.textContent = `${Q.fixed(data.n, 2)} 元`;
    dom.pricingPrice.textContent = `${Q.fixed(data.price, 2)} 元`;
    dom.pricingDemand.textContent = `${Math.round(data.demand)} 件`;
    dom.pricingProfit.textContent = `${Q.fixed(data.profit, 0)} 元`;
    dom.pricingOptN.textContent = `${Q.fixed(data.optN, 2)} 元`;

    const near = Math.abs(data.n - data.optN) <= 0.26;
    Q.setChip(dom.pricingBadge, near ? 'teal' : 'amber', near ? '最大利润' : '可继续优化');
    const base = 60 - data.cost;
    const formula = raw`\begin{aligned}
      W &= (60+n-${Q.fmt(data.cost, 0)})(300-10n)\\
      &= -10n^{2}+${Q.fmt(300 - 10 * base, 0)}n+${Q.fmt(300 * base, 0)}
    \end{aligned}`;
    Q.setMath(dom.pricingFormula, `$$${formula}$$`, 80);
  }

  /* ============================ 菜园 SVG ============================ */

  function renderGarden() {
    const data = gardenModel();
    const svg = dom.gardenSvg;
    if (!svg) return;

    const top = 158;
    const maxW = 430;
    const maxH = 242;
    const scale = Math.min(maxW / Math.max(data.length, 0.1), maxH / Math.max(data.x, 0.1));
    const width = data.length * scale;
    const height = data.x * scale;
    const center = 380;
    const left = center - width / 2;
    const right = center + width / 2;
    const bottom = top + height;
    state.dragGardenScale = scale;

    const areaY = Math.min(bottom - 16, top + height / 2 + 6);
    const dimY = Math.min(bottom + 34, 434);
    const plantScale = Math.max(0.4, Math.min(1.25, scale / 34));

    const fencePosts = [];
    for (let px = left; px <= right + 0.1; px += 34) {
      fencePosts.push(`<circle cx="${px.toFixed(1)}" cy="${bottom}" r="3.4" fill="#ffe1a1"/>`);
    }

    const html = `
      <defs>
        <linearGradient id="gardenBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#0b2229"/>
          <stop offset="1" stop-color="#08171e"/>
        </linearGradient>
        <linearGradient id="gardenFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#255c4b" stop-opacity="0.7"/>
          <stop offset="1" stop-color="#113c36" stop-opacity="0.8"/>
        </linearGradient>
        <pattern id="gardenPlants" width="54" height="54" patternUnits="userSpaceOnUse">
          <circle cx="14" cy="17" r="${4 * plantScale}" fill="#5ce3b7" fill-opacity="0.28"/>
          <circle cx="38" cy="36" r="${3.2 * plantScale}" fill="#9ae88d" fill-opacity="0.2"/>
          <path d="M14 17 q${7 * plantScale} ${-8 * plantScale} ${12 * plantScale} 0" fill="none" stroke="#7ce2ad" stroke-opacity="0.2" stroke-width="1"/>
        </pattern>
        <pattern id="gardenGrid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="rgba(120,165,180,0.08)" stroke-width="1"/>
        </pattern>
        <clipPath id="gardenClip">
          <rect x="${left.toFixed(1)}" y="${top}" width="${width.toFixed(1)}" height="${height.toFixed(1)}" rx="3"/>
        </clipPath>
        <filter id="gardenGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5"/>
        </filter>
      </defs>

      <rect x="34" y="34" width="692" height="400" rx="26" fill="url(#gardenBg)" stroke="rgba(155,187,207,0.1)"/>
      <rect x="34" y="34" width="692" height="400" rx="26" fill="url(#gardenGrid)" opacity="0.45"/>

      <text x="66" y="73" fill="${COLORS.muted}" font-size="12" letter-spacing="1.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">靠墙围三边 · 周长固定</text>
      <text x="694" y="73" text-anchor="end" fill="${COLORS.amber}" font-size="14" font-weight="600" font-family="'Cascadia Code','Consolas',monospace">L = ${Q.fixed(data.L, 1)} m</text>
      <text x="66" y="94" fill="rgba(142,175,186,0.58)" font-size="10.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">上方墙体不消耗栅栏，左右与下边共三条栅栏</text>

      <!-- 墙体 -->
      <rect x="126" y="124" width="508" height="25" rx="7" fill="#49656c" stroke="rgba(174,218,218,0.18)"/>
      <g stroke="rgba(11,28,34,0.42)" stroke-width="1">
        <line x1="184" y1="124" x2="184" y2="149"/><line x1="246" y1="124" x2="246" y2="149"/>
        <line x1="310" y1="124" x2="310" y2="149"/><line x1="374" y1="124" x2="374" y2="149"/>
        <line x1="438" y1="124" x2="438" y2="149"/><line x1="502" y1="124" x2="502" y2="149"/>
        <line x1="566" y1="124" x2="566" y2="149"/>
      </g>
      <text x="610" y="141" fill="rgba(223,246,244,0.44)" font-size="9" font-family="'Segoe UI','Microsoft YaHei',sans-serif">墙</text>

      <!-- 菜园 -->
      <rect x="${left.toFixed(1)}" y="${top}" width="${width.toFixed(1)}" height="${height.toFixed(1)}"
            fill="url(#gardenFill)" stroke="rgba(139,244,199,0.13)"/>
      <rect x="${left.toFixed(1)}" y="${top}" width="${width.toFixed(1)}" height="${height.toFixed(1)}"
            fill="url(#gardenPlants)" clip-path="url(#gardenClip)"/>

      <!-- 三边栅栏 -->
      <path d="M ${left.toFixed(1)} ${top} L ${left.toFixed(1)} ${bottom.toFixed(1)} L ${right.toFixed(1)} ${bottom.toFixed(1)} L ${right.toFixed(1)} ${top}"
            fill="none" stroke="${COLORS.amber}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M ${left.toFixed(1)} ${top} L ${left.toFixed(1)} ${bottom.toFixed(1)} L ${right.toFixed(1)} ${bottom.toFixed(1)} L ${right.toFixed(1)} ${top}"
            fill="none" stroke="${COLORS.amber}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"
            opacity="0.09" filter="url(#gardenGlow)"/>
      ${fencePosts.join('')}

      <!-- 面积 -->
      <text x="${center}" y="${areaY}" text-anchor="middle" fill="#effffa" font-size="22" font-weight="600"
            font-family="'Cascadia Code','Consolas',monospace"
            style="paint-order:stroke" stroke="rgba(4,16,20,0.68)" stroke-width="5">S = ${Q.fixed(data.area, 2)} m²</text>

      <!-- 高度尺寸 x -->
      <g stroke="rgba(255,200,87,0.48)" stroke-width="1">
        <line x1="${(left - 34).toFixed(1)}" y1="${top}" x2="${(left - 20).toFixed(1)}" y2="${top}"/>
        <line x1="${(left - 34).toFixed(1)}" y1="${bottom.toFixed(1)}" x2="${(left - 20).toFixed(1)}" y2="${bottom.toFixed(1)}"/>
        <line x1="${(left - 27).toFixed(1)}" y1="${top}" x2="${(left - 27).toFixed(1)}" y2="${bottom.toFixed(1)}"/>
      </g>
      <text x="${(left - 43).toFixed(1)}" y="${(top + height / 2).toFixed(1)}" fill="${COLORS.amber}" font-size="12" font-weight="600"
            text-anchor="middle" transform="rotate(-90 ${(left - 43).toFixed(1)} ${(top + height / 2).toFixed(1)})"
            font-family="'Cascadia Code','Consolas',monospace">x = ${Q.fixed(data.x, 1)} m</text>

      <!-- 长度尺寸 -->
      <g stroke="rgba(142,175,186,0.34)" stroke-width="1">
        <line x1="${left.toFixed(1)}" y1="${(bottom + 19).toFixed(1)}" x2="${left.toFixed(1)}" y2="${(bottom + 33).toFixed(1)}"/>
        <line x1="${right.toFixed(1)}" y1="${(bottom + 19).toFixed(1)}" x2="${right.toFixed(1)}" y2="${(bottom + 33).toFixed(1)}"/>
        <line x1="${left.toFixed(1)}" y1="${(bottom + 27).toFixed(1)}" x2="${right.toFixed(1)}" y2="${(bottom + 27).toFixed(1)}"/>
      </g>
      <text x="${center}" y="${dimY}" text-anchor="middle" fill="rgba(172,205,212,0.76)" font-size="11.5"
            font-family="'Segoe UI','Microsoft YaHei',sans-serif">长 = L − 2x = ${Q.fixed(data.length, 1)} m</text>

      <!-- 拖动控制点 -->
      <g data-drag="garden" style="cursor:ns-resize">
        <circle cx="${center}" cy="${bottom.toFixed(1)}" r="27" fill="transparent"/>
        <circle cx="${center}" cy="${bottom.toFixed(1)}" r="10" fill="${COLORS.amber}" stroke="#07171d" stroke-width="2.5"/>
        <path d="M ${center} ${(bottom - 4).toFixed(1)} l -3.4 -4 m 3.4 4 l 3.4 -4 M ${center} ${(bottom + 4).toFixed(1)} l -3.4 4 m 3.4 -4 l 3.4 4"
              stroke="#3a2a07" stroke-width="1.4" fill="none" stroke-linecap="round"/>
      </g>
    `;

    svg.innerHTML = html;
    svg.style.touchAction = 'none';
    svg.style.userSelect = 'none';
  }

  /* ============================ 窗框 SVG ============================ */

  function windowPath(cx, bottom, width, height) {
    const left = cx - width / 2;
    const right = cx + width / 2;
    const rectTop = bottom - height;
    const radius = width / 2;
    return {
      d: `M ${left.toFixed(2)} ${bottom.toFixed(2)} L ${left.toFixed(2)} ${rectTop.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 1 ${right.toFixed(2)} ${rectTop.toFixed(2)} L ${right.toFixed(2)} ${bottom.toFixed(2)} Z`,
      left,
      right,
      rectTop,
      radius
    };
  }

  function renderWindow() {
    const data = windowModel();
    const svg = dom.windowSvg;
    if (!svg) return;

    const cx = 380;
    const bottom = 402;
    const totalHeight = data.h + data.x / 2;
    const scale = Math.min(340 / Math.max(data.x, 0.1), 312 / Math.max(totalHeight, 0.1), 108);
    const width = data.x * scale;
    const height = data.h * scale;
    state.dragWindowScale = scale / 2;

    const shape = windowPath(cx, bottom, width, height);
    const optWidth = data.optX * scale;
    const optHeight = data.optH * scale;
    const optShape = windowPath(cx, bottom, optWidth, optHeight);
    const handleY = bottom - Math.max(18, height * 0.46);

    const handleArrowsX = cx + width / 2;
    const totalTop = shape.rectTop - shape.radius;

    const html = `
      <defs>
        <linearGradient id="wallBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#10232a"/>
          <stop offset="1" stop-color="#08171d"/>
        </linearGradient>
        <pattern id="wallBricks" width="96" height="46" patternUnits="userSpaceOnUse">
          <rect width="96" height="46" fill="none" stroke="rgba(142,174,182,0.08)" stroke-width="1"/>
          <line x1="48" y1="0" x2="48" y2="46" stroke="rgba(142,174,182,0.06)"/>
          <line x1="0" y1="23" x2="96" y2="23" stroke="rgba(142,174,182,0.05)"/>
        </pattern>
        <linearGradient id="glassGrad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stop-color="#176b73" stop-opacity="0.48"/>
          <stop offset="0.7" stop-color="#287f84" stop-opacity="0.24"/>
          <stop offset="1" stop-color="#c8fff4" stop-opacity="0.2"/>
        </linearGradient>
        <radialGradient id="sunGlow" cx="0.18" cy="0.14" r="0.7">
          <stop offset="0" stop-color="#ffdda0" stop-opacity="0.16"/>
          <stop offset="1" stop-color="#ffdda0" stop-opacity="0"/>
        </radialGradient>
        <filter id="windowGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="5"/>
        </filter>
      </defs>

      <rect x="34" y="34" width="692" height="400" rx="26" fill="url(#wallBg)" stroke="rgba(155,187,207,0.1)"/>
      <rect x="34" y="34" width="692" height="400" rx="26" fill="url(#wallBricks)"/>
      <rect x="34" y="34" width="692" height="400" rx="26" fill="url(#sunGlow)"/>

      <text x="66" y="73" fill="${COLORS.muted}" font-size="12" letter-spacing="1.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">矩形 + 半圆 · 采光最大化</text>
      <text x="694" y="73" text-anchor="end" fill="${COLORS.amber}" font-size="14" font-weight="600" font-family="'Cascadia Code','Consolas',monospace">L = ${Q.fixed(data.L, 1)} m</text>
      <text x="66" y="94" fill="rgba(142,175,186,0.58)" font-size="10.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">窗框总长包含：两边高、底边与上方半圆弧</text>

      <!-- 最优比例幽灵 -->
      <path d="${optShape.d}" fill="none" stroke="${COLORS.teal}" stroke-width="1.5" stroke-dasharray="5 7" opacity="0.24"/>
      <text x="694" y="114" text-anchor="end" fill="rgba(62,224,198,0.44)" font-size="9.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">虚线：最优比例</text>

      <!-- 窗影与窗体 -->
      <path d="${shape.d}" fill="rgba(2,10,13,0.55)" transform="translate(9 10)"/>
      <path d="${shape.d}" fill="url(#glassGrad)" stroke="${COLORS.amber}" stroke-width="6" stroke-linejoin="round"/>
      <path d="${shape.d}" fill="none" stroke="${COLORS.amber}" stroke-width="14" stroke-linejoin="round"
            opacity="0.1" filter="url(#windowGlow)"/>

      <!-- 窗棂 -->
      <line x1="${cx}" y1="${shape.rectTop}" x2="${cx}" y2="${bottom}"
            stroke="rgba(255,216,147,0.6)" stroke-width="2.5"/>
      ${height > 34 ? `<line x1="${shape.left}" y1="${bottom - height / 2}" x2="${shape.right}" y2="${bottom - height / 2}" stroke="rgba(255,216,147,0.28)" stroke-width="1.5"/>` : ''}
      <line x1="${shape.left}" y1="${shape.rectTop}" x2="${shape.right}" y2="${shape.rectTop}"
            stroke="rgba(255,216,147,0.36)" stroke-width="1.5"/>

      <!-- 采光面积 -->
      <text x="${cx}" y="${bottom - Math.max(18, height * 0.55)}" text-anchor="middle" fill="#ecfff9" font-size="19" font-weight="600"
            font-family="'Cascadia Code','Consolas',monospace"
            style="paint-order:stroke" stroke="rgba(4,16,20,0.66)" stroke-width="5">A = ${Q.fixed(data.area, 2)} m²</text>

      <!-- 窗台 -->
      <rect x="${(shape.left - 22).toFixed(1)}" y="${bottom}" width="${(width + 44).toFixed(1)}" height="10" rx="4"
            fill="#5f7c7d" stroke="rgba(217,243,239,0.15)"/>

      <!-- 宽度尺寸 -->
      <g stroke="rgba(255,200,87,0.45)" stroke-width="1">
        <line x1="${shape.left}" y1="${bottom + 26}" x2="${shape.left}" y2="${bottom + 40}"/>
        <line x1="${shape.right}" y1="${bottom + 26}" x2="${shape.right}" y2="${bottom + 40}"/>
        <line x1="${shape.left}" y1="${bottom + 33}" x2="${shape.right}" y2="${bottom + 33}"/>
      </g>
      <text x="${cx}" y="${bottom + 52}" text-anchor="middle" fill="${COLORS.amber}" font-size="11.5"
            font-family="'Cascadia Code','Consolas',monospace">x = ${Q.fixed(data.x, 2)} m</text>

      <!-- 高度尺寸 -->
      <g stroke="rgba(142,175,186,0.32)" stroke-width="1">
        <line x1="${(shape.left - 34).toFixed(1)}" y1="${shape.rectTop}" x2="${(shape.left - 20).toFixed(1)}" y2="${shape.rectTop}"/>
        <line x1="${(shape.left - 34).toFixed(1)}" y1="${bottom}" x2="${(shape.left - 20).toFixed(1)}" y2="${bottom}"/>
        <line x1="${(shape.left - 27).toFixed(1)}" y1="${shape.rectTop}" x2="${(shape.left - 27).toFixed(1)}" y2="${bottom}"/>
      </g>
      <text x="${(shape.left - 43).toFixed(1)}" y="${(bottom - height / 2).toFixed(1)}" fill="rgba(177,208,214,0.74)" font-size="10.5"
            text-anchor="middle" transform="rotate(-90 ${(shape.left - 43).toFixed(1)} ${(bottom - height / 2).toFixed(1)})"
            font-family="'Cascadia Code','Consolas',monospace">h = ${Q.fixed(data.h, 2)} m</text>

      <!-- 拖动控制点 -->
      <g data-drag="window" style="cursor:ew-resize">
        <circle cx="${handleArrowsX.toFixed(1)}" cy="${handleY.toFixed(1)}" r="27" fill="transparent"/>
        <circle cx="${handleArrowsX.toFixed(1)}" cy="${handleY.toFixed(1)}" r="10" fill="${COLORS.amber}" stroke="#07171d" stroke-width="2.5"/>
        <path d="M ${handleArrowsX - 4} ${handleY} h 8 M ${handleArrowsX - 4} ${handleY} l 4 -3.5 m -4 3.5 l 4 3.5 M ${handleArrowsX + 4} ${handleY} l -4 -3.5 m 4 3.5 l -4 3.5"
              stroke="#3a2a07" stroke-width="1.35" fill="none" stroke-linecap="round"/>
      </g>
      <text x="${(handleArrowsX + 22).toFixed(1)}" y="${(handleY - 14).toFixed(1)}" fill="rgba(255,200,87,0.58)" font-size="9.5"
            font-family="'Segoe UI','Microsoft YaHei',sans-serif">左右拖动</text>

      <text x="380" y="${Math.max(54, totalTop - 24).toFixed(1)}" text-anchor="middle" fill="rgba(213,239,236,0.5)" font-size="9.5"
            font-family="'Segoe UI','Microsoft YaHei',sans-serif">半圆直径 = 窗框宽 x</text>
    `;

    svg.innerHTML = html;
    svg.style.touchAction = 'none';
    svg.style.userSelect = 'none';
  }

  /* ============================ 定价 SVG ============================ */

  function renderPricing() {
    const data = pricingModel();
    const svg = dom.pricingSvg;
    if (!svg) return;

    const pad = { left: 76, right: 36, top: 72, bottom: 72 };
    const width = 760;
    const height = 470;
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const nMax = 20;
    const base = 60 - data.cost;

    function profitAt(n) {
      return (base + n) * (300 - 10 * n);
    }

    const p0 = profitAt(0);
    const p20 = profitAt(nMax);
    let yMax = Math.ceil((Math.max(p0, p20, data.optProfit) * 1.12) / 500) * 500;
    let yMin = Math.max(0, Math.floor((Math.min(p0, p20) * 0.82) / 500) * 500);
    if (yMax - yMin < 1000) yMax = yMin + 1000;

    function mapX(n) {
      return pad.left + (n / nMax) * plotW;
    }
    function mapY(w) {
      return pad.top + plotH - ((w - yMin) / (yMax - yMin)) * plotH;
    }
    state.dragPricingScale = plotW / nMax;

    const curvePoints = [];
    for (let n = 0; n <= nMax; n += 0.25) {
      curvePoints.push(`${mapX(n).toFixed(2)},${mapY(profitAt(n)).toFixed(2)}`);
    }
    const curve = `M ${curvePoints.join(' L ')}`;
    const area = `${curve} L ${mapX(nMax)} ${pad.top + plotH} L ${mapX(0)} ${pad.top + plotH} Z`;

    const currentX = mapX(data.n);
    const currentY = mapY(data.profit);
    const optX = mapX(data.optN);
    const optY = mapY(profitAt(data.optN));

    const yTicks = [];
    for (let i = 0; i <= 4; i += 1) {
      const value = yMin + ((yMax - yMin) * i) / 4;
      const y = mapY(value);
      yTicks.push({ value, y });
    }

    const xTicks = [0, 5, 10, 15, 20];

    const grid = yTicks.map(function (tick) {
      return `<line x1="${pad.left}" y1="${tick.y.toFixed(1)}" x2="${width - pad.right}" y2="${tick.y.toFixed(1)}" stroke="rgba(148,178,195,0.08)"/>`;
    }).join('');

    const xGrid = xTicks.map(function (tick) {
      const x = mapX(tick);
      return `<line x1="${x.toFixed(1)}" y1="${pad.top}" x2="${x.toFixed(1)}" y2="${pad.top + plotH}" stroke="rgba(148,178,195,0.06)"/>`;
    }).join('');

    const yLabels = yTicks.map(function (tick) {
      return `<text x="${pad.left - 10}" y="${(tick.y + 3).toFixed(1)}" text-anchor="end" fill="rgba(153,181,194,0.66)" font-size="9" font-family="'Cascadia Code','Consolas',monospace">${Math.round(tick.value)}</text>`;
    }).join('');

    const xLabels = xTicks.map(function (tick) {
      return `<text x="${mapX(tick).toFixed(1)}" y="${pad.top + plotH + 20}" text-anchor="middle" fill="rgba(153,181,194,0.66)" font-size="9" font-family="'Cascadia Code','Consolas',monospace">${tick}</text>`;
    }).join('');

    const labelY = Q.clamp(currentY - 24, pad.top + 16, pad.top + plotH - 20);
    let bubbleX = currentX + 14;
    let bubbleAnchor = 'start';
    if (bubbleX > width - pad.right - 110) {
      bubbleX = currentX - 14;
      bubbleAnchor = 'end';
    }

    const html = `
      <defs>
        <linearGradient id="profitBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#0b2229"/>
          <stop offset="1" stop-color="#08171e"/>
        </linearGradient>
        <linearGradient id="profitArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3ee0c6" stop-opacity="0.16"/>
          <stop offset="1" stop-color="#3ee0c6" stop-opacity="0"/>
        </linearGradient>
        <filter id="profitGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4"/>
        </filter>
      </defs>

      <rect x="24" y="24" width="712" height="422" rx="26" fill="url(#profitBg)" stroke="rgba(155,187,207,0.1)"/>
      ${grid}${xGrid}

      <path d="${area}" fill="url(#profitArea)"/>
      <path d="${curve}" fill="none" stroke="${COLORS.teal}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="${curve}" fill="none" stroke="${COLORS.teal}" stroke-width="9" opacity="0.13" filter="url(#profitGlow)"/>

      <!-- 坐标轴 -->
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="rgba(183,214,223,0.26)"/>
      <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="rgba(183,214,223,0.26)"/>
      ${yLabels}${xLabels}

      <text x="${pad.left + 4}" y="${pad.top - 8}" fill="rgba(174,211,218,0.72)" font-size="9.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">利润 W / 元</text>
      <text x="${width - pad.right}" y="${height - 9}" text-anchor="end" fill="rgba(174,211,218,0.72)" font-size="9.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">涨价 n / 元</text>

      <text x="48" y="50" fill="${COLORS.muted}" font-size="12" letter-spacing="1.5" font-family="'Segoe UI','Microsoft YaHei',sans-serif">利润函数 · 顶点即最优涨价</text>
      <text x="712" y="50" text-anchor="end" fill="${COLORS.amber}" font-size="13" font-weight="600" font-family="'Cascadia Code','Consolas',monospace">当前 W = ${Q.fixed(data.profit, 0)} 元</text>

      <!-- 最优位置 -->
      <line x1="${optX.toFixed(1)}" y1="${optY.toFixed(1)}" x2="${optX.toFixed(1)}" y2="${pad.top + plotH}" stroke="rgba(62,224,198,0.3)" stroke-dasharray="4 5"/>
      <path d="M ${optX.toFixed(1)} ${(optY - 5).toFixed(1)} L ${(optX + 5).toFixed(1)} ${optY.toFixed(1)} L ${optX.toFixed(1)} ${(optY + 5).toFixed(1)} L ${(optX - 5).toFixed(1)} ${optY.toFixed(1)} Z"
            fill="${COLORS.teal}" stroke="#06211e" stroke-width="1"/>
      <text x="${optX.toFixed(1)}" y="${(pad.top + plotH + 36).toFixed(1)}" text-anchor="middle" fill="rgba(62,224,198,0.72)" font-size="10"
            font-family="'Segoe UI','Microsoft YaHei',sans-serif">n* = ${Q.fixed(data.optN, 2)}</text>

      <!-- 当前点引导线 -->
      <line x1="${currentX.toFixed(1)}" y1="${currentY.toFixed(1)}" x2="${currentX.toFixed(1)}" y2="${pad.top + plotH}" stroke="rgba(255,200,87,0.36)" stroke-dasharray="4 5"/>
      <line x1="${pad.left}" y1="${currentY.toFixed(1)}" x2="${currentX.toFixed(1)}" y2="${currentY.toFixed(1)}" stroke="rgba(255,200,87,0.16)" stroke-dasharray="3 6"/>

      <!-- 当前利润气泡 -->
      <text x="${bubbleX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${bubbleAnchor}" fill="${COLORS.amber}" font-size="11" font-weight="600"
            font-family="'Cascadia Code','Consolas',monospace"
            style="paint-order:stroke" stroke="rgba(4,15,20,0.78)" stroke-width="4">W = ${Q.fixed(data.profit, 0)}</text>

      <!-- 拖动点 -->
      <g data-drag="pricing" style="cursor:ew-resize">
        <circle cx="${currentX.toFixed(1)}" cy="${currentY.toFixed(1)}" r="28" fill="transparent"/>
        <circle cx="${currentX.toFixed(1)}" cy="${currentY.toFixed(1)}" r="9.5" fill="${COLORS.amber}" stroke="#07171d" stroke-width="2.5"/>
        <circle cx="${currentX.toFixed(1)}" cy="${currentY.toFixed(1)}" r="16" fill="none" stroke="rgba(255,200,87,0.26)"/>
        <path d="M ${(currentX - 4).toFixed(1)} ${currentY.toFixed(1)} h 8 M ${(currentX - 4).toFixed(1)} ${currentY.toFixed(1)} l 4 -3 m -4 3 l 4 3 M ${(currentX + 4).toFixed(1)} ${currentY.toFixed(1)} l -4 -3 m 4 3 l -4 3"
              stroke="#3a2a07" stroke-width="1.25" fill="none" stroke-linecap="round"/>
      </g>

      <text x="${pad.left}" y="${pad.top + plotH + 36}" fill="rgba(142,175,186,0.5)" font-size="9.5"
            font-family="'Segoe UI','Microsoft YaHei',sans-serif">左右拖动橙色点改变涨价 n</text>

      <g font-family="'Segoe UI','Microsoft YaHei',sans-serif" font-size="10">
        <rect x="${pad.left + 12}" y="${pad.top + 12}" width="176" height="24" rx="7" fill="rgba(5,15,21,0.62)" stroke="rgba(155,187,207,0.08)"/>
        <text x="${pad.left + 23}" y="${pad.top + 28}" fill="rgba(191,221,222,0.7)">售价 ${Q.fixed(data.price, 1)} 元 · 销量 ${Math.round(data.demand)} 件</text>
      </g>
    `;

    svg.innerHTML = html;
    svg.style.touchAction = 'none';
    svg.style.userSelect = 'none';
  }

  /* ============================ 渲染调度 ============================ */

  function renderActive() {
    if (state.opt === 'garden') renderGarden();
    else if (state.opt === 'window') renderWindow();
    else renderPricing();
  }

  function scheduleRender() {
    if (state.renderQueued) return;
    state.renderQueued = requestAnimationFrame(function () {
      state.renderQueued = 0;
      renderActive();
    });
  }

  function refreshActiveUI() {
    if (state.opt === 'garden') updateGardenUI();
    else if (state.opt === 'window') updateWindowUI();
    else updatePricingUI();
    scheduleRender();
  }

  /* ============================ 参数设置 ============================ */

  function syncGardenRange() {
    const maxX = Math.max(1.2, state.garden.L / 2 - 0.25);
    dom.gardenX.max = maxX.toFixed(1);
    if (state.garden.x > maxX) {
      state.garden.x = maxX;
      Q.setRangeValue(dom.gardenX, maxX, true);
    }
    Q.updateRangeFill(dom.gardenX);
  }

  function setGardenX(value) {
    const max = Number(dom.gardenX.max);
    const min = Number(dom.gardenX.min);
    state.garden.x = clampValue(value, min, max, Number(dom.gardenX.step) || 0.1);
    Q.setRangeValue(dom.gardenX, state.garden.x, true);
    updateGardenUI();
    scheduleRender();
  }

  function syncWindowRange() {
    const domainMax = state.window.L / (1 + Math.PI / 2) - 0.05;
    const maxX = Math.min(4.4, Math.max(0.9, domainMax));
    dom.windowX.max = maxX.toFixed(2);
    if (state.window.x > maxX) {
      state.window.x = maxX;
      Q.setRangeValue(dom.windowX, maxX, true);
    }
    Q.updateRangeFill(dom.windowX);
  }

  function setWindowX(value) {
    const max = Number(dom.windowX.max);
    const min = Number(dom.windowX.min);
    state.window.x = clampValue(value, min, max, Number(dom.windowX.step) || 0.05);
    Q.setRangeValue(dom.windowX, state.window.x, true);
    updateWindowUI();
    scheduleRender();
  }

  function setPricingN(value) {
    const min = Number(dom.pricingN.min);
    const max = Number(dom.pricingN.max);
    state.pricing.n = clampValue(value, min, max, Number(dom.pricingN.step) || 0.5);
    Q.setRangeValue(dom.pricingN, state.pricing.n, true);
    updatePricingUI();
    scheduleRender();
  }

  /* ============================ 拖拽交互 ============================ */

  function svgPoint(svg, event) {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const matrix = svg.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    return point.matrixTransform(matrix.inverse());
  }

  function currentDragValue(kind) {
    if (kind === 'garden') return state.garden.x;
    if (kind === 'window') return state.window.x;
    return state.pricing.n;
  }

  function attachDrag(svg) {
    if (!svg) return;
    svg.addEventListener('pointerdown', function (event) {
      const handle = event.target.closest('[data-drag]');
      if (!handle) return;
      const kind = handle.getAttribute('data-drag');
      if (kind !== state.opt) return;

      event.preventDefault();
      const point = svgPoint(svg, event);
      drag.active = true;
      drag.kind = kind;
      drag.svg = svg;
      drag.pointerId = event.pointerId;
      drag.startX = point.x;
      drag.startY = point.y;
      drag.startValue = currentDragValue(kind);
      drag.axis = kind === 'garden' ? 'y' : 'x';
      drag.scale = kind === 'garden' ? state.dragGardenScale
        : kind === 'window' ? state.dragWindowScale
          : state.dragPricingScale;

      try {
        svg.setPointerCapture(event.pointerId);
      } catch (err) {
        // 部分旧浏览器不支持指针捕获，仍可依靠 document 上的拖动事件
      }
    });

    svg.addEventListener('pointermove', function (event) {
      if (!drag.active || drag.svg !== svg) return;
      event.preventDefault();
      const point = svgPoint(svg, event);
      const delta = drag.axis === 'y'
        ? (point.y - drag.startY) / Math.max(0.0001, drag.scale)
        : (point.x - drag.startX) / Math.max(0.0001, drag.scale);

      if (drag.kind === 'garden') setGardenX(drag.startValue + delta);
      else if (drag.kind === 'window') setWindowX(drag.startValue + delta);
      else if (drag.kind === 'pricing') setPricingN(drag.startValue + delta);
    });

    function endDrag(event) {
      if (!drag.active) return;
      drag.active = false;
      try {
        svg.releasePointerCapture(event.pointerId);
      } catch (err) {
        // 忽略：指针可能已经失效
      }
    }

    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);
  }

  /* ============================ 情景切换 ============================ */

  function switchScenario(key) {
    if (!['garden', 'window', 'pricing'].includes(key)) return;
    state.opt = key;
    drag.active = false;

    dom.optButtons.forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.opt === key);
    });
    dom.optVisuals.forEach(function (visual) {
      visual.classList.toggle('is-active', visual.dataset.opt === key);
    });
    dom.optPanels.forEach(function (panel) {
      panel.classList.toggle('is-active', panel.dataset.opt === key);
    });
    dom.optProblems.forEach(function (band) {
      band.classList.toggle('is-active', band.dataset.opt === key);
    });

    renderActive();
  }

  /* ============================ 事件绑定 ============================ */

  function bindEvents() {
    Q.bindRange(dom.gardenL, function (value) {
      state.garden.L = value;
      syncGardenRange();
      updateGardenUI();
      scheduleRender();
    });

    Q.bindRange(dom.gardenX, function (value) {
      state.garden.x = value;
      updateGardenUI();
      scheduleRender();
    });

    Q.bindRange(dom.windowL, function (value) {
      state.window.L = value;
      syncWindowRange();
      updateWindowUI();
      scheduleRender();
    });

    Q.bindRange(dom.windowX, function (value) {
      state.window.x = value;
      updateWindowUI();
      scheduleRender();
    });

    Q.bindRange(dom.pricingCost, function (value) {
      state.pricing.cost = value;
      updatePricingUI();
      scheduleRender();
    });

    Q.bindRange(dom.pricingN, function (value) {
      state.pricing.n = value;
      updatePricingUI();
      scheduleRender();
    });

    dom.optButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        switchScenario(button.dataset.opt);
      });
    });

    attachDrag(dom.gardenSvg);
    attachDrag(dom.windowSvg);
    attachDrag(dom.pricingSvg);
  }

  /* ============================ 初始化 ============================ */

  function init() {
    if (state.initialized) return;

    dom.gardenSvg = document.getElementById('garden-svg');
    dom.windowSvg = document.getElementById('window-svg');
    dom.pricingSvg = document.getElementById('pricing-svg');

    dom.gardenL = document.getElementById('garden-l');
    dom.gardenX = document.getElementById('garden-x');
    dom.gardenLVal = document.getElementById('garden-l-val');
    dom.gardenXVal = document.getElementById('garden-x-val');
    dom.gardenBadge = document.getElementById('garden-badge');
    dom.gardenFormula = document.getElementById('garden-formula');
    dom.gardenArea = document.getElementById('garden-area');
    dom.gardenOptX = document.getElementById('garden-opt-x');
    dom.gardenOptArea = document.getElementById('garden-opt-area');
    dom.gardenOptLength = document.getElementById('garden-opt-length');
    dom.gardenNote = document.getElementById('garden-note');

    dom.windowL = document.getElementById('window-l');
    dom.windowX = document.getElementById('window-x');
    dom.windowLVal = document.getElementById('window-l-val');
    dom.windowXVal = document.getElementById('window-x-val');
    dom.windowBadge = document.getElementById('window-badge');
    dom.windowFormula = document.getElementById('window-formula');
    dom.windowArea = document.getElementById('window-area');
    dom.windowOptX = document.getElementById('window-opt-x');
    dom.windowHeight = document.getElementById('window-height');
    dom.windowOptArea = document.getElementById('window-opt-area');

    dom.pricingCost = document.getElementById('pricing-cost');
    dom.pricingN = document.getElementById('pricing-n');
    dom.pricingCostVal = document.getElementById('pricing-cost-val');
    dom.pricingNVal = document.getElementById('pricing-n-val');
    dom.pricingBadge = document.getElementById('pricing-badge');
    dom.pricingFormula = document.getElementById('pricing-formula');
    dom.pricingPrice = document.getElementById('pricing-price');
    dom.pricingDemand = document.getElementById('pricing-demand');
    dom.pricingProfit = document.getElementById('pricing-profit');
    dom.pricingOptN = document.getElementById('pricing-opt-n');

    dom.optButtons = Array.from(document.querySelectorAll('.scene-pill[data-opt]'));
    dom.optVisuals = Array.from(document.querySelectorAll('.opt-visual[data-opt]'));
    dom.optPanels = Array.from(document.querySelectorAll('.opt-panel[data-opt]'));
    dom.optProblems = Array.from(document.querySelectorAll('.problem-band[data-opt]'));

    state.garden.L = Number(dom.gardenL.value);
    state.garden.x = Number(dom.gardenX.value);
    state.window.L = Number(dom.windowL.value);
    state.window.x = Number(dom.windowX.value);
    state.pricing.cost = Number(dom.pricingCost.value);
    state.pricing.n = Number(dom.pricingN.value);

    syncGardenRange();
    syncWindowRange();

    updateGardenUI();
    updateWindowUI();
    updatePricingUI();

    renderGarden();
    renderWindow();
    renderPricing();

    bindEvents();
    switchScenario(state.opt);
    state.initialized = true;
  }

  Q.registerModule('optimize', {
    init,
    show() {
      if (!state.initialized) return;
      renderActive();
    },
    hide() {
      drag.active = false;
    }
  });

})(window);
