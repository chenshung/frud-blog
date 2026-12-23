(function () {
  'use strict';
  const frame = document.getElementById('marathonFrame');
  const status = document.getElementById('marathonStatus');
  const nav = document.querySelector('.nav');
  const page = document.getElementById('page-marathon');
  if (!frame || !page) return;

  const visible = () => page.classList.contains('active');
  const send = data => frame.contentWindow?.postMessage(data, location.origin);
  let timeout;
  function measure() {
    send({ type: 'marathon-radar:measure' });
  }
  function show() {
    if (!frame.hasAttribute('src')) {
      frame.src = frame.dataset.src;
      timeout = setTimeout(() => {
        status.textContent = '加载时间较长，';
        const link = document.createElement('a');
        link.href = frame.dataset.src;
        link.textContent = '单独打开跑马雷达';
        status.append(link);
      }, 12000);
    }
    const active = nav.querySelector('[data-page="workbench"]');
    if (active) nav.querySelector('.nav-links').scrollLeft = active.offsetLeft - 110;
    measure();
  }
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow || !visible()) return;
    const data = event.data || {};
    if (data.type === 'marathon-radar:resize' && Number.isFinite(data.height) && data.height > 0) {
      clearTimeout(timeout);
      status.hidden = true;
    } else if (data.type === 'marathon-radar:scroll' && Number.isFinite(data.y)) {
      // y 是相对 iframe 当前视口的距离，已扣除跑马雷达导航的高度。
      frame.contentWindow.scrollBy({ top: data.y,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    } else if (data.type === 'marathon-radar:modal') {
      frame.contentDocument.documentElement.style.overflow = data.open ? 'hidden' : '';
    }
  });
  frame.addEventListener('load', measure);
  window.addEventListener('marathon:page-visible', show);
  window.addEventListener('marathon:page-hidden', () => {
    if (frame.hasAttribute('src')) send({ type: 'marathon-radar:hide' });
  });
  if (visible()) show();
})();
