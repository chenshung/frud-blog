/* 首页 macOS 风格桌面：菜单栏时钟、窗口红黄绿按钮、Dock 放大动效 */
(function () {
  'use strict';

  const root = document.getElementById('macDesktop');
  const dock = document.getElementById('macDock');
  const reopenBtn = document.getElementById('macReopen');
  const minItem = document.getElementById('macMinItem');
  const barClock = document.getElementById('macBarClock');
  const dateEl = document.getElementById('macDate');
  const heroExplore = document.getElementById('heroExplore');
  if (!root) return;

  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- 菜单栏 / 小组件时间 ---------- */
  const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const pad = n => String(n).padStart(2, '0');
  function tick() {
    const d = new Date();
    const day = (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + WD[d.getDay()];
    if (barClock) barClock.textContent = day + '  ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    if (dateEl) dateEl.textContent = day;
  }
  tick();
  window.setInterval(tick, 10000);

  /* ---------- 窗口控制（红：关闭 / 黄：最小化 / 绿：放大） ---------- */
  function restoreWindow() {
    const win = root.querySelector('.mac-window');
    const wasHidden = root.classList.contains('win-min') || root.classList.contains('win-closed');
    root.classList.remove('win-closed', 'win-min', 'win-zoom');
    if (wasHidden && win) {
      win.classList.remove('is-restoring');
      void win.offsetWidth; // 强制重排，让动画能连续重播
      win.classList.add('is-restoring');
      window.setTimeout(() => win.classList.remove('is-restoring'), 360);
    }
  }
  function syncReopenLabel() {
    if (!reopenBtn) return;
    const mini = root.classList.contains('win-min');
    const b = reopenBtn.querySelector('b');
    const s = reopenBtn.querySelector('small');
    if (b) b.textContent = '最近写下的东西';
    if (s) s.textContent = mini ? '已最小化 · 点按恢复窗口' : '窗口已关闭 · 点按重新打开';
  }
  document.querySelectorAll('[data-win]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const act = btn.dataset.win;
      if (act === 'zoom') {
        root.classList.remove('win-closed', 'win-min');
        root.classList.toggle('win-zoom');
      } else if (act === 'min') {
        root.classList.remove('win-closed', 'win-zoom');
        root.classList.add('win-min');
      } else if (act === 'close') {
        root.classList.remove('win-min', 'win-zoom');
        root.classList.add('win-closed');
      }
      syncReopenLabel();
    });
  });
  if (reopenBtn) reopenBtn.addEventListener('click', restoreWindow);
  // 最小化到 Dock 的窗口缩略图：点一下恢复窗口
  if (minItem) minItem.addEventListener('click', e => {
    e.stopPropagation();
    restoreWindow();
  });

  // 首屏「读读最近的文章」：窗口若被关掉先恢复
  if (heroExplore) heroExplore.addEventListener('click', () => {
    if (root.classList.contains('win-closed') || root.classList.contains('win-min')) restoreWindow();
  });

  // Dock 里的「主页」：窗口被关掉 / 缩小时点它恢复窗口，不再触发页面跳转
  const homeDock = dock && dock.querySelector('.mac-dock-item[data-page="home"]');
  if (homeDock) {
    homeDock.addEventListener('click', e => {
      if (root.classList.contains('win-closed') || root.classList.contains('win-min')) {
        e.stopPropagation();
        restoreWindow();
      } else if (root.classList.contains('win-zoom')) {
        e.stopPropagation();
        root.classList.remove('win-zoom');
      }
    });
  }

  /* ---------- 桌面顶部独立搜索栏：点按任意处聚焦，/ 或 ⌘/Ctrl+K 快捷聚焦 ---------- */
  const spotlight = document.getElementById('macSpotlight');
  const searchInput = document.getElementById('homeSearch');
  if (spotlight && searchInput) {
    const focusSearch = () => {
      try { searchInput.focus({ preventScroll: true }); } catch (err) { searchInput.focus(); }
      try { searchInput.select(); } catch (err) {}
    };
    spotlight.addEventListener('click', e => {
      if (e.target === searchInput) return;
      e.preventDefault();
      focusSearch();
    });
    document.addEventListener('keydown', e => {
      const pageHome = document.getElementById('page-home');
      if (!pageHome || !pageHome.classList.contains('active')) return;
      if (window.scrollY <= 30) return; // 仍在首屏画布上时不抢占按键
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      const isSlash = e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
      const isCmdK = (e.metaKey || e.ctrlKey) && !e.altKey && (e.key === 'k' || e.key === 'K');
      if (!isSlash && !isCmdK) return;
      e.preventDefault();
      focusSearch();
    });
  }

  /* ---------- Dock 放大（指针越靠近图标，图标放得越大） ---------- */
  if (dock && !reduceMotion) {
    const items = () => Array.from(dock.querySelectorAll('.mac-dock-item'));
    const reset = () => items().forEach(it => { it.style.transform = ''; });
    dock.addEventListener('pointerenter', e => {
      if (e.pointerType === 'touch') return;
      dock.classList.add('is-mag');
    });
    dock.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || window.innerWidth < 1180) return;
      items().forEach(it => {
        const r = it.getBoundingClientRect();
        // 用未缩放的锚点（图标底部中心）估算距离，避免放大后左右抖动
        const center = r.left + r.width / 2;
        const dist = Math.abs(e.clientX - center);
        const k = Math.max(0, 1 - dist / 150);
        const scale = 1 + k * k * 0.42;
        it.style.transform = 'translateY(' + (-(scale - 1) * 20).toFixed(2) + 'px) scale(' + scale.toFixed(3) + ')';
      });
    });
    dock.addEventListener('pointerleave', () => {
      dock.classList.remove('is-mag');
      reset();
    });
  }
})();
