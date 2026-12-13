/* ==========================================================================
   应用调度器
   --------------------------------------------------------------------------
   负责四件事：
   1. 顶层章节与二级实验面板的切换（支持 #view/panel 深链接）
   2. 模块懒加载：第一次进入实验台时才创建 Three.js 场景
   3. 中心 requestAnimationFrame：只驱动当前可见模块
   4. 全屏教学按钮、窗口尺寸与可见性处理
   ========================================================================== */

(function (global) {
  'use strict';

  const Q = global.QLab;

  const app = {
    activeView: null,
    activePanel: null,
    activeModule: null,
    selections: {},
    views: {},
    lastFrame: performance.now(),
    booted: false
  };

  const VIEW_ORDER = ['basics', 'roots', 'scenes', 'extension', 'highschool'];
  const DEFAULT_VIEW = 'basics';

  /* ============================ 视图信息 ============================ */

  function collectViews() {
    document.querySelectorAll('.view[id^="view-"]').forEach(function (view) {
      const name = view.id.replace(/^view-/, '');
      const panels = Array.from(view.querySelectorAll('.module-panel[data-module]')).map(function (panel) {
        return panel.dataset.module;
      });
      app.views[name] = { element: view, panels };
      if (panels.length) app.selections[name] = panels[0];
    });
  }

  function viewElement(name) {
    return app.views[name] ? app.views[name].element : null;
  }

  function validView(name) {
    return Boolean(app.views[name]);
  }

  function validPanel(viewName, panelName) {
    return Boolean(app.views[viewName] && app.views[viewName].panels.includes(panelName));
  }

  function defaultPanel(viewName) {
    return app.views[viewName] ? app.views[viewName].panels[0] : null;
  }

  /* ============================ 模块生命周期 ============================ */

  function deactivateModule() {
    if (!app.activeModule) return;
    const module = Q.getModule(app.activeModule);
    if (module && typeof module.hide === 'function' && !module.failed) {
      try {
        module.hide();
      } catch (error) {
        console.error(`[二次函数实验室] 模块 ${app.activeModule} 隐藏失败`, error);
      }
    }
    app.activeModule = null;
  }

  function activateModule(name) {
    if (!name) return;
    const module = Q.getModule(name);

    app.activeModule = name;
    app.activePanel = name;
    app.lastFrame = performance.now();

    if (!module) {
      console.warn(`[二次函数实验室] 未找到模块：${name}`);
      return;
    }

    if (!module.initialized) {
      try {
        module.init();
        module.initialized = true;
      } catch (error) {
        module.failed = true;
        module.lastError = String((error && error.stack) || error);
        console.error(`[二次函数实验室] 模块 ${name} 初始化失败`, error);
        return;
      }
    }

    if (typeof module.show === 'function') {
      try {
        module.show();
      } catch (error) {
        module.failed = true;
        console.error(`[二次函数实验室] 模块 ${name} 显示失败`, error);
      }
    }
  }

  /* ============================ 导航 ============================ */

  function updateViewClasses(viewName) {
    document.querySelectorAll('.view').forEach(function (view) {
      view.classList.toggle('is-active', view.id === `view-${viewName}`);
    });
    document.querySelectorAll('.nav-btn[data-view]').forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.view === viewName);
    });
  }

  function updatePanelClasses(viewName, panelName) {
    const view = viewElement(viewName);
    if (!view) return;

    view.querySelectorAll('.module-panel[data-module]').forEach(function (panel) {
      panel.classList.toggle('is-visible', panel.dataset.module === panelName);
    });

    const subButtons = view.querySelectorAll('.sub-btn[data-panel]');
    subButtons.forEach(function (button) {
      button.classList.toggle('is-active', button.dataset.panel === panelName);
    });
  }

  function parseHash() {
    const raw = global.location.hash.replace(/^#/, '').trim();
    if (!raw) return { view: DEFAULT_VIEW, panel: null };
    const parts = raw.split('/').filter(Boolean).map(decodeURIComponent);
    const view = validView(parts[0]) ? parts[0] : DEFAULT_VIEW;
    let panel = null;
    if (parts[1] && validPanel(view, parts[1])) panel = parts[1];
    return { view, panel };
  }

  function syncHash(viewName, panelName, replace) {
    if (!validView(viewName)) return;
    const defaultName = defaultPanel(viewName);
    const suffix = panelName && panelName !== defaultName ? `/${panelName}` : '';
    const nextHash = `#${viewName}${suffix}`;
    if (global.location.hash === nextHash) return;
    const url = `${global.location.pathname}${global.location.search}${nextHash}`;
    try {
      if (replace === false) global.history.pushState(null, '', url);
      else global.history.replaceState(null, '', url);
    } catch (error) {
      global.location.hash = nextHash.slice(1);
    }
  }

  function navigate(viewName, panelName, options) {
    const opts = options || {};
    if (!validView(viewName)) viewName = DEFAULT_VIEW;

    const viewChanged = app.activeView !== viewName;
    let targetPanel = null;
    if (panelName && validPanel(viewName, panelName)) targetPanel = panelName;
    if (!targetPanel) targetPanel = app.selections[viewName] || defaultPanel(viewName);
    if (!targetPanel) return;

    const previousPanel = app.activePanel;
    updateViewClasses(viewName);
    updatePanelClasses(viewName, targetPanel);

    app.activeView = viewName;
    app.selections[viewName] = targetPanel;

    if (previousPanel !== targetPanel || app.activePanel === null) {
      deactivateModule();
      activateModule(targetPanel);
    } else if (viewChanged) {
      // 理论上面板名全局唯一，这里保留保护，防止未来出现同名模块
      deactivateModule();
      activateModule(targetPanel);
    }

    syncHash(viewName, targetPanel, opts.push);
    if (opts.scroll !== false) {
      global.scrollTo({ top: 0, behavior: opts.instant ? 'auto' : 'smooth' });
    }
  }

  /* ============================ 帧循环 ============================ */

  function frame(now) {
    global.requestAnimationFrame(frame);

    const module = app.activeModule ? Q.getModule(app.activeModule) : null;
    const dt = Math.min(0.05, Math.max(0, (now - app.lastFrame) / 1000));
    app.lastFrame = now;
    if (!module || module.failed) return;

    if (typeof module.tick === 'function') {
      try {
        module.tick(dt);
      } catch (error) {
        module.failed = true;
        console.error(`[二次函数实验室] 模块 ${app.activeModule} 帧更新失败`, error);
      }
    }

    if (!module.failed && typeof module.render === 'function') {
      try {
        module.render();
      } catch (error) {
        module.failed = true;
        console.error(`[二次函数实验室] 模块 ${app.activeModule} 渲染失败`, error);
      }
    }
  }

  /* ============================ 全屏 ============================ */

  function setupFullscreen() {
    const button = document.getElementById('btn-fullscreen');
    if (!button) return;

    const label = button.querySelector('span');
    button.addEventListener('click', function () {
      if (!document.fullscreenElement) {
        const request = document.documentElement.requestFullscreen();
        if (request && typeof request.catch === 'function') {
          request.catch(function (error) {
            console.warn('[二次函数实验室] 浏览器拒绝进入全屏', error);
          });
        }
      } else if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    });

    document.addEventListener('fullscreenchange', function () {
      const active = Boolean(document.fullscreenElement);
      if (label) label.textContent = active ? '退出全屏' : '全屏';
      button.setAttribute('aria-label', active ? '退出全屏教学' : '全屏教学');
      global.dispatchEvent(new Event('resize'));
    });
  }

  /* ============================ 事件绑定 ============================ */

  function bindNavigation() {
    document.querySelectorAll('.nav-btn[data-view]').forEach(function (button) {
      button.addEventListener('click', function () {
        navigate(button.dataset.view, null, { scroll: true });
      });
    });

    document.querySelectorAll('.brand[data-go-view]').forEach(function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        navigate(link.dataset.goView || DEFAULT_VIEW, null, { scroll: true });
      });
    });

    document.querySelectorAll('.sub-btn[data-panel]').forEach(function (button) {
      button.addEventListener('click', function () {
        const view = button.closest('.view');
        if (!view) return;
        const viewName = view.id.replace(/^view-/, '');
        navigate(viewName, button.dataset.panel, { scroll: true });
      });
    });

    global.addEventListener('hashchange', function () {
      const route = parseHash();
      const target = route.panel || app.selections[route.view] || defaultPanel(route.view);
      if (app.activeView === route.view && app.activePanel === target) return;
      navigate(route.view, target, { scroll: false });
    });

    global.addEventListener('popstate', function () {
      const route = parseHash();
      const target = route.panel || app.selections[route.view] || defaultPanel(route.view);
      if (app.activeView === route.view && app.activePanel === target) return;
      navigate(route.view, target, { scroll: false });
    });

    document.addEventListener('visibilitychange', function () {
      app.lastFrame = performance.now();
    });

    global.addEventListener('resize', function () {
      app.lastFrame = performance.now();
    });
  }

  /* ============================ 启动 ============================ */

  function boot() {
    if (app.booted) return;
    app.booted = true;

    collectViews();
    bindNavigation();
    setupFullscreen();

    const route = parseHash();
    if (route.panel) app.selections[route.view] = route.panel;
    navigate(route.view, route.panel, { scroll: false, instant: true });
    syncHash(app.activeView, app.activePanel, true);

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  // 便于课堂调试：在控制台输入 QLabApp.navigate('scenes','bridge') 可直达场景
  global.QLabApp = {
    navigate,
    get activeView() { return app.activeView; },
    get activePanel() { return app.activePanel; }
  };

})(window);
