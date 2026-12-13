# 二次函数实验室 · 3D 交互课件

> **人教版九年级上册 · 第 22 章** | 参数驱动 · 方程关联 · 真实场景 · 最值工坊 · 高中衔接

一个完全在浏览器里运行的 **二次函数** 交互式教学课件，用 Three.js 把抛物线、割线、拱桥、投篮、跳台、烟花…… 全部搬到 3D 空间里。拖动滑块，曲线、方程、判别式、实根、飞行时间全部实时响应——数学不再是纸上的答案，而是正在发生的现场。

✨ **在线体验**：[https://gaeul-ive.github.io/ercihanshu/](https://gaeul-ive.github.io/ercihanshu/)

---

## 🎯 五个章节 · 十个实验

| # | 章节 | 实验 | 亮点 |
|---|------|------|------|
| 01 | **函数基础** | 参数实验台 | 拖动 *a, h, k*，顶点式与一般式实时联动，配方法可展开查看 |
| 02 | **方程关联** | 割线扫面 | 水平线扫描抛物线 → 交点 ↔ 实根；二分法逐步逼近 |
| 03 | **真实场景** | 投篮挑战 / 拱桥通航 | 改变出手角与速度让篮球入筐；调节水位判断船能否通过 |
| 04 | **拓展工坊** | 时间轴 / 最值工坊 | h-t 图像与 3D 运动同步；菜园围栏 / 窗框采光 / 商品定价三个最值模型 |
| 05 | **高中衔接** | 三个二次 / 斜抛运动 | 不等式解集与图象同屏联动；频闪分解斜抛速度与轨迹 |

## 🏗️ 项目结构

```
dist/
├── index.html              # 主入口（包含全部 5 个章节的 DOM）
├── css/styles.css          # 全部样式（深色玻璃态主题）
├── js/
│   ├── main.js             # 应用调度器：路由 / 模块懒加载 / 帧循环
│   ├── utils.js            # 共享工具函数
│   └── modules/
│       ├── basics.js       # 01 · 参数实验台
│       ├── roots.js        # 02 · 割线与实根
│       ├── basketball.js   # 03 · 投篮挑战
│       ├── bridge.js      # 03 · 拱桥通航
│       ├── timeline.js     # 04 · 时间轴实验室
│       ├── optimize.js    # 04 · 最值工坊
│       ├── threequad.js   # 05 · 三个二次
│       └── oblique.js     # 05 · 斜抛运动
└── vendor/
    ├── three/              # Three.js r128 + OrbitControls
    └── mathjax/            # MathJax tex-svg（公式渲染）
```

## ▶️ 本地运行

这是一个纯静态网站，不需要打包或构建。任选一种：

```bash
# 方式一：Python
python -m http.server 8080

# 方式二：Node (npx)
npx serve .

# 方式三：VS Code Live Server 插件
```

然后浏览器打开 `http://localhost:8080` 即可。

## 🛠️ 技术栈

- **Three.js** · 实时 3D 抛物线与场景渲染
- **原生 Canvas 2D** · 时间轴图像、最值工坊 SVG
- **MathJax (tex-svg)** · 公式渲染
- **无框架** · 纯 HTML / CSS / 原生 ES5+ JavaScript，单文件无依赖注入
- **深链接** · URL hash 支持 `#views/scenes` 直达任意章节

## 📱 教学提示

- 顶部「全屏」按钮适合课堂投影
- 控制台输入 `QLabApp.navigate('scenes', 'bridge')` 可跳转到任意实验
- 每个实验都有「重置视角」按钮，方便快速回到初始状态

## 📄 开源协议

[MIT License](./LICENSE) © 2026 Gaeul-ive

## 🌟 致谢

- [Three.js](https://threejs.org/) · 3D 引擎
- [MathJax](https://www.mathjax.org/) · 公式渲染
