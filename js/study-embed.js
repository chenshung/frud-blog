(function () {
  'use strict';
  const frame = document.getElementById('studyFrame');
  const status = document.getElementById('studyStatus');
  const page = document.getElementById('page-study');
  if (!frame || !page) return;

  const visible = () => page.classList.contains('active');
  function show() {
    if (frame.hasAttribute('src')) return;
    status.hidden = false;
    status.textContent = '正在加载 333 学习工作台…（首次加载约 9MB 精读数据）';
    frame.addEventListener('load', () => {
      status.hidden = true;
      status.textContent = '';
    }, { once: true });
    frame.src = frame.dataset.src;
  }
  window.addEventListener('study:page-visible', show);
  if (visible()) show();
})();
