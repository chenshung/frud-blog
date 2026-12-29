/* Frud Blog 前端：数据全部来自 BlogAPI，交互由统一分发器管理 */
(function () {
  'use strict';

  const esc = str => String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const config = window.BLOG_CONFIG || {};
  const api = new window.BlogAPI(config);
  let content = {};
  let interactions = {};
  let notes = [];
  let musicModule = null;
  let docsModule = null;
  const WEATHER_STORAGE_KEY = 'frudblog.weather.location.v1';
  const weatherState = { fallback: null, active: null, pickerOpen: false, requestId: 0 };

  /* ---------- 页面导航 ---------- */
  const pages = Array.from(document.querySelectorAll('.page'));
  const navLinks = Array.from(document.querySelectorAll('.nav-links a[data-page]'));

  // 导航栏高度（首页菜单栏 44px / 其它页面 74px）同步给依赖 --nav-h 的吸顶元素
  function syncNavH() {
    const nav = document.querySelector('header.nav');
    if (nav) document.documentElement.style.setProperty('--nav-h', nav.offsetHeight + 'px');
  }

  function showPage(name) {
    if (interactions.navigation && interactions.navigation.enabled === false) return;
    const target = document.getElementById('page-' + name);
    if (!target) return;
    pages.forEach(p => p.classList.toggle('active', p === target));
    const navPage = name === 'marathon' || name === 'study' ? 'workbench' : name;
    navLinks.forEach(a => a.classList.toggle('active', a.dataset.page === navPage));
    // 首页为「首屏画布 + 桌面」。离开首页时清掉画布滚动状态（导航恢复实色）
    document.body.classList.toggle('home-active', name === 'home');
    if (name !== 'home') document.body.classList.remove('home-scrolled');
    syncNavH();
    if (name !== 'workbench') document.querySelector('#wbEditor[open]')?.close();
    if (name === 'workbench') document.documentElement.classList.remove('marathon-modal');
    // 知识专栏展开时让导航栏变实色，避免正文从半透明导航下方透出
    document.body.classList.toggle('docs-reading', name === 'docs' && !!(docsModule && docsModule.isOpen && docsModule.isOpen()));
    if (history.replaceState) history.replaceState(null, '', '#' + name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const embed = name === 'marathon' || name === 'study';
    document.body.classList.toggle('marathon-active', embed);
    document.body.classList.toggle('workbench-active', name === 'workbench');
    if (name === 'marathon') window.dispatchEvent(new Event('marathon:page-visible'));
    else window.dispatchEvent(new Event('marathon:page-hidden'));
    if (name === 'study') window.dispatchEvent(new Event('study:page-visible'));
    else window.dispatchEvent(new Event('study:page-hidden'));
    if (name === 'projects' && window.BlogProjectInspiration) window.BlogProjectInspiration.refreshSaved();
    if (window.BlogEffects) window.BlogEffects.refresh();
  }

  window.addEventListener('hashchange', () => {
    const name = location.hash.slice(1) || 'home';
    if (['marathon', 'workbench', 'study'].includes(name) || document.querySelector('#page-workbench.active, #page-marathon.active, #page-study.active')) {
      showPage(name.split('/')[0]);
      if (name.startsWith('docs/') && docsModule) docsModule.openFolder({ docId: decodeURIComponent(name.slice(5)) });
    }
  });

  document.querySelectorAll('[data-page]').forEach(el => {
    el.dataset.action = el.dataset.action || 'navigate';
  });

  /* ---------- 渲染 ---------- */
  function renderProfile(profile) {
    const box = document.querySelector('.profile-card');
    if (!box || !profile) return;
    box.innerHTML = `
      <img class="avatar" src="${esc(profile.avatar || (content.site && content.site.avatar))}" alt="头像">
      <h2 class="profile-name">${esc(profile.name)}</h2>
      <p class="profile-quote">${esc(profile.quote)}</p>
      <div class="socials">${(profile.socials || []).map(s => `<a href="${esc(s.url)}" title="${esc(s.label)}">${esc(s.icon)}</a>`).join('')}</div>
      <div class="stats">${(profile.stats || []).map(s => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>`;
  }

  function postCard(post) {
    const tags = (post.tags || []).join(' / ');
    const cover = post.cover
      ? `<img src="${esc(post.cover)}" alt="${esc(post.title)}">`
      : `<div class="post-gradient-cover"><span>${esc(post.gradientText || 'BLOG')}</span></div>`;
    const copy = `
      <div class="post-copy">
        <h3>${esc(post.title)}</h3>
        <p>${esc(post.desc)}</p>
        <div class="post-meta"><span>${esc(post.date)}</span><span>◉ ${esc(post.views)}</span><span class="tags">${esc(tags)}</span></div>
      </div>`;
    return `<article class="card post filter-item" data-action="open-post" data-post-id="${esc(post.id)}" data-text="${esc(post.title + ' ' + post.desc + ' ' + tags)}">
      ${post.coverSide === 'right' ? copy + cover : cover + copy}
    </article>`;
  }

  function renderPosts(posts) {
    const box = document.getElementById('postList');
    if (!box) return;
    box.innerHTML = docsEntryCard() + (posts || []).map(postCard).join('') +
      '<div class="pager"><button class="on">1</button><button>2</button><button>3</button><button>4</button></div>';
  }

  /* 首页的「知识专栏」文件夹入口：点开直接翻开文件夹并读上一次看到的那篇 */
  function docsEntryCard() {
    return `<button class="docs-entry filter-item" type="button" data-action="open-docs" data-text="知识专栏 大语言模型基础与实践学习笔记 文件夹 笔记 专栏">
      <span class="de-ico" aria-hidden="true"><i></i><b></b><em></em></span>
      <span class="docs-entry-copy">
        <small>KNOWLEDGE FOLDER · 知识专栏</small>
        <b>大语言模型基础与实践学习笔记</b>
        <em><span data-docs-count>200</span> 篇笔记收进了一只文件夹，点开翻一翻</em>
      </span>
    </button>`;
  }

  function renderProjects(projects) {
    const box = document.getElementById('projectGrid');
    if (!box) return;
    box.innerHTML = (projects || []).map(p => `
      <div class="card project filter-item" data-text="${esc(p.name + ' ' + p.desc)}">
        <span class="folder">${esc(p.icon || '📁')}</span><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p>
      </div>`).join('');
  }

  function renderPhotos(photos) {
    const box = document.getElementById('photoGrid');
    if (!box) return;
    box.innerHTML = (photos || []).map(p => `
      <figure class="photo filter-item" data-text="${esc(p.title + ' ' + p.desc)}">
        <div><img src="${esc(p.image)}" alt="${esc(p.title)}" data-action="lightbox"></div>
        <figcaption><b>${esc(p.title)}</b><small>${esc(p.desc)}</small></figcaption>
      </figure>`).join('');
    if (interactions.lightbox && interactions.lightbox.enabled === false) {
      box.querySelectorAll('[data-action="lightbox"]').forEach(el => delete el.dataset.action);
    }
  }

  function renderTalks(talks) {
    const box = document.querySelector('.talks-list');
    if (!box) return;
    box.innerHTML = (talks || []).map(t => `
      <div class="card talk"><span class="talk-emoji">${esc(t.emoji)}</span><div><small>${esc(t.date)}</small><p>${esc(t.text)}</p></div></div>`).join('');
  }

  function renderNotes(list) {
    const box = document.getElementById('noteBoard');
    if (!box) return;
    box.innerHTML = (list || []).map(n => `
      <div class="note ${esc(n.tone || 'n1')}"><span class="pin"></span><b>${esc(n.author ? n.author + '：' + n.text : n.text)}</b><small>${esc(n.date)}</small><span class="doodle">${esc(n.doodle || '✿')}</span></div>`).join('');
  }

  function renderLinks(links) {
    const box = document.querySelector('.link-list');
    if (!box) return;
    box.innerHTML = (links || []).map(l => `<a href="${esc(l.url)}"><b>${esc(l.title)}</b><span>${esc(l.desc)}</span></a>`).join('');
  }

  function renderExperiences(list) {
    const box = document.getElementById('expList');
    if (!box) return;
    box.innerHTML = (list || []).map(e => `
      <div class="card exp-item" data-text="${esc((e.title || '') + ' ' + (e.org || '') + ' ' + (e.desc || ''))}">
        <time>${esc(e.date)}</time>
        <h3>${esc(e.title)}</h3>
        <span class="exp-org">${esc(e.org)}</span>
        <p>${esc(e.desc)}</p>
        ${(e.tags && e.tags.length) ? `<div class="exp-chips">${e.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      </div>`).join('');
  }

  function renderResources(list) {
    const box = document.getElementById('resourceGrid');
    if (!box) return;
    box.innerHTML = (list || []).map(r => `
      <a class="card resource filter-item" href="${esc(r.url)}" target="_blank" rel="noopener" data-text="${esc((r.name || '') + ' ' + (r.desc || ''))}">
        <span class="res-mark">${esc(r.icon || '✦')}</span>
        <b>${esc(r.name)}</b>
        <small>${esc(r.desc)}</small>
        <span class="res-url">${esc(r.url)}</span>
      </a>`).join('');
  }

  function renderAbout(about) {
    const box = document.querySelector('.about-card');
    if (!box || !about) return;
    const socials = (content.profile && content.profile.socials || []).slice(0, 4)
      .map(s => `<a href="${esc(s.url)}" title="${esc(s.label)}">${esc(s.icon)}</a>`).join('');
    box.innerHTML = `<img src="${esc(content.site && content.site.avatar)}" alt="头像"><div>
      <h2>${esc(about.heading)}</h2>
      ${(about.paragraphs || []).map(p => `<p>${esc(p)}</p>`).join('')}
      <div class="socials">${socials}</div></div>`;
  }

  const weatherCodeInfo = code => {
    const n = Number(code);
    if (n === 0) return { condition: '晴朗', icon: '☀️' };
    if ([1, 2].includes(n)) return { condition: '晴间多云', icon: '🌤️' };
    if (n === 3) return { condition: '阴天', icon: '☁️' };
    if ([45, 48].includes(n)) return { condition: '雾', icon: '🌫️' };
    if ([51, 53, 55, 56, 57].includes(n)) return { condition: '毛毛雨', icon: '🌦️' };
    if ([61, 63, 65, 66, 67].includes(n)) return { condition: '下雨', icon: '🌧️' };
    if ([71, 73, 75, 77].includes(n)) return { condition: '下雪', icon: '🌨️' };
    if ([80, 81, 82].includes(n)) return { condition: '阵雨', icon: '🌦️' };
    if ([85, 86].includes(n)) return { condition: '阵雪', icon: '🌨️' };
    if ([95, 96, 99].includes(n)) return { condition: '雷雨', icon: '⛈️' };
    return { condition: '天气', icon: '☁️' };
  };

  const windDirection = degrees => {
    const n = Number(degrees);
    if (!Number.isFinite(n)) return '';
    return ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风'][Math.round(n / 45) % 8];
  };

  const weatherDayLabel = (date, index) => {
    if (index === 0) return '今天';
    if (index === 1) return '明天';
    const d = new Date(date + 'T12:00:00');
    return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  };

  function updateHeroLocation(w) {
    const target = document.getElementById('heroLocation');
    if (!target) return;
    const city = String(w && w.city || '').trim();
    const country = String(w && w.country || '').trim();
    target.textContent = [city, country].filter(Boolean).join(' · ') || '当前位置';
  }

  function renderWeather(w, status) {
    const box = document.querySelector('.weather-card');
    if (!box || !w) return;
    updateHeroLocation(w);
    const clockLabel = document.getElementById('clockLabel');
    if (clockLabel) clockLabel.textContent = 'LOCAL TIME' + (w.city ? ' · ' + w.city : '');
    const picker = weatherState.pickerOpen;
    box.innerHTML = `
      <div class="weather-top"><button class="city weather-city-trigger" type="button" data-action="weather-open" aria-expanded="${picker ? 'true' : 'false'}">◈ ${esc(w.city || '选择城市')} <small>⌄</small></button><span class="temp-big">${esc(w.temp || '--')}</span></div>
      <div class="weather-mid"><div><b>${esc(w.condition || '天气')}</b><small>${esc(w.range || '')}</small></div><span class="weather-ico" aria-hidden="true">${esc(w.icon || '☁️')}</span></div>
      <div class="forecast">${(w.forecast || []).map(f => `<div><span>${esc(f.day)}</span><b>${esc(f.temp)}</b><small>${esc(f.icon)} ${esc(f.low)}</small></div>`).join('')}</div>
      <div class="weather-foot"><span>湿度 ${esc(w.humidity || '--')}</span><span>${esc(w.wind || '--')}</span><span>AQI ${esc(w.aqi || '--')}</span></div>
      <div class="weather-status" aria-live="polite">${esc(status || '')}</div>
      <div class="weather-picker" ${picker ? '' : 'hidden'}>
        <div class="weather-picker-head"><b>天气位置</b><button type="button" class="weather-close" data-action="weather-close" aria-label="关闭">×</button></div>
        <div class="weather-picker-row"><input class="weather-search" type="search" placeholder="搜索城市，例如 杭州" autocomplete="off"><button type="button" data-action="weather-search">搜索</button></div>
        <button type="button" class="weather-locate" data-action="weather-locate">⌖ 使用浏览器定位</button>
        <div class="weather-results" role="listbox" aria-label="城市搜索结果"></div>
        <small class="weather-picker-note">城市选择会保存在当前浏览器，下次打开自动使用。</small>
      </div>`;
    if (picker) {
      const input = box.querySelector('.weather-search');
      if (input) setTimeout(() => input.focus(), 0);
    }
  }

  function readWeatherLocation() {
    try {
      const saved = JSON.parse(localStorage.getItem(WEATHER_STORAGE_KEY) || 'null');
      return saved && Number.isFinite(Number(saved.latitude)) && Number.isFinite(Number(saved.longitude)) ? saved : null;
    } catch (e) { return null; }
  }

  function saveWeatherLocation(place) {
    const saved = {
      name: place.name,
      admin1: place.admin1 || '',
      country: place.country || '',
      latitude: Number(place.latitude),
      longitude: Number(place.longitude),
      timezone: place.timezone || 'auto'
    };
    try { localStorage.setItem(WEATHER_STORAGE_KEY, JSON.stringify(saved)); } catch (e) {}
    return saved;
  }

  function weatherPlaceLabel(place) {
    return [place.name, place.admin1, place.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  }

  async function searchWeatherCities(query) {
    const q = String(query || '').trim();
    if (!q) return [];
    const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=6&language=zh&format=json';
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('城市搜索失败');
    const data = await res.json();
    return Array.isArray(data.results) ? data.results : [];
  }

  async function loadWeatherForPlace(place) {
    const requestId = ++weatherState.requestId;
    const lat = Number(place.latitude), lon = Number(place.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('位置坐标无效');
    const params = new URLSearchParams({
      latitude: lat, longitude: lon,
      current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min',
      forecast_days: '5', timezone: 'auto', temperature_unit: 'celsius', wind_speed_unit: 'kmh'
    });
    const airUrl = 'https://air-quality-api.open-meteo.com/v1/air-quality?' + new URLSearchParams({ latitude: lat, longitude: lon, current: 'us_aqi', timezone: 'auto' });
    const [weatherRes, airRes] = await Promise.all([fetch('https://api.open-meteo.com/v1/forecast?' + params, { headers: { Accept: 'application/json' } }), fetch(airUrl, { headers: { Accept: 'application/json' } }).catch(() => null)]);
    if (!weatherRes.ok) throw new Error('天气请求失败');
    const data = await weatherRes.json();
    if (requestId !== weatherState.requestId) return null;
    const air = airRes && airRes.ok ? await airRes.json().catch(() => ({})) : {};
    const current = data.current || {};
    const daily = data.daily || {};
    const info = weatherCodeInfo(current.weather_code);
    const times = Array.isArray(daily.time) ? daily.time : [];
    const forecast = times.slice(0, 5).map((date, index) => {
      const dayInfo = weatherCodeInfo((daily.weather_code || [])[index]);
      return { day: weatherDayLabel(date, index), temp: Math.round(Number((daily.temperature_2m_max || [])[index])) + '°', icon: dayInfo.icon, low: Math.round(Number((daily.temperature_2m_min || [])[index])) + '°' };
    });
    const max = Number((daily.temperature_2m_max || [])[0]);
    const min = Number((daily.temperature_2m_min || [])[0]);
    const humidity = Number(current.relative_humidity_2m);
    const speed = Number(current.wind_speed_10m);
    return {
      city: place.name || '当前位置', country: place.country || '', icon: info.icon, condition: info.condition,
      temp: Number.isFinite(Number(current.temperature_2m)) ? Math.round(Number(current.temperature_2m)) + '°' : '--',
      range: Number.isFinite(max) && Number.isFinite(min) ? `最高 ${Math.round(max)}° 最低 ${Math.round(min)}°` : '',
      forecast, humidity: Number.isFinite(humidity) ? humidity + '%' : '--',
      wind: Number.isFinite(speed) ? `${windDirection(current.wind_direction_10m) || '风'} ${Math.round(speed)} km/h` : '--',
      aqi: Number.isFinite(Number(air && air.current && air.current.us_aqi)) ? String(Math.round(Number(air.current.us_aqi))) : '--',
      source: 'open-meteo', updatedAt: Date.now()
    };
  }

  function weatherStatusText(error) {
    return error ? '实时天气暂不可用，显示预设数据' : '实时天气 · Open-Meteo';
  }

  async function refreshWeather(place, options) {
    const opts = options || {};
    const box = document.querySelector('.weather-card');
    if (!place) return;
    if (box) box.classList.add('is-loading');
    try {
      const next = await loadWeatherForPlace(place);
      if (!next) return;
      weatherState.active = next;
      renderWeather(next, weatherStatusText(false));
      if (opts.save !== false) saveWeatherLocation(place);
    } catch (e) {
      weatherState.active = weatherState.fallback;
      renderWeather(weatherState.fallback, weatherStatusText(true));
    } finally {
      document.querySelector('.weather-card')?.classList.remove('is-loading');
    }
  }

  function openWeatherPicker() {
    weatherState.pickerOpen = true;
    renderWeather(weatherState.active || weatherState.fallback, '');
  }

  function closeWeatherPicker() {
    weatherState.pickerOpen = false;
    renderWeather(weatherState.active || weatherState.fallback, weatherState.active ? weatherStatusText(false) : '');
  }

  async function handleWeatherSearch() {
    const box = document.querySelector('.weather-card');
    const input = box && box.querySelector('.weather-search');
    const results = box && box.querySelector('.weather-results');
    if (!input || !results) return;
    const query = input.value.trim();
    if (!query) return;
    results.innerHTML = '<small class="weather-result-status">正在搜索城市…</small>';
    try {
      const places = await searchWeatherCities(query);
      results.innerHTML = places.length ? places.map((place, index) => `<button type="button" class="weather-result" data-action="weather-select" data-weather-index="${index}"><b>${esc(place.name)}</b><small>${esc(weatherPlaceLabel(place))}</small></button>`).join('') : '<small class="weather-result-status">没有找到城市，请换个关键词。</small>';
      results._places = places;
    } catch (e) {
      results.innerHTML = '<small class="weather-result-status">城市搜索失败，请稍后重试。</small>';
    }
  }

  function weatherLocate() {
    const box = document.querySelector('.weather-card');
    const status = box && box.querySelector('.weather-status');
    if (!navigator.geolocation) {
      if (status) status.textContent = '当前浏览器不支持定位，请搜索城市';
      return;
    }
    if (status) status.textContent = '正在获取当前位置…';
    navigator.geolocation.getCurrentPosition(async position => {
      const place = { name: '当前位置', latitude: position.coords.latitude, longitude: position.coords.longitude, timezone: 'auto' };
      try {
        const reverseUrl = 'https://geocoding-api.open-meteo.com/v1/reverse?latitude=' + encodeURIComponent(place.latitude) + '&longitude=' + encodeURIComponent(place.longitude) + '&count=1&language=zh&format=json';
        const reverse = await fetch(reverseUrl, { headers: { Accept: 'application/json' } });
        const data = reverse.ok ? await reverse.json() : {};
        const found = data && Array.isArray(data.results) ? data.results[0] : null;
        if (found) Object.assign(place, found);
      } catch (e) { /* 使用坐标也可以继续获取天气 */ }
      weatherState.pickerOpen = false;
      await refreshWeather(place);
    }, () => {
      if (status) status.textContent = '定位未获授权，请搜索城市或在浏览器设置中允许定位';
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }

  function initWeather(fallback) {
    weatherState.fallback = fallback || { city: '宁波市', temp: '--', condition: '天气', range: '', forecast: [], humidity: '--', wind: '--', aqi: '--', icon: '☁️' };
    weatherState.active = weatherState.fallback;
    renderWeather(weatherState.fallback, '');
    const saved = readWeatherLocation();
    if (saved) {
      refreshWeather(saved);
      return;
    }
    // 首次访问仍以内容配置的城市为默认位置，但会立即请求实时数据，避免长期显示旧的演示温度。
    const city = weatherState.fallback.city || '宁波市';
    const queryCity = city.replace(/[市区县]$/, '') || city;
    searchWeatherCities(queryCity).then(places => {
      if (places[0]) return refreshWeather(places[0], { save: false });
      throw new Error('默认城市未找到');
    }).catch(() => refreshWeather({
      name: city, latitude: Number(weatherState.fallback.latitude) || 29.8683,
      longitude: Number(weatherState.fallback.longitude) || 121.5440, timezone: 'auto'
    }, { save: false }));
  }

  /* ---------- 时钟与日历 ---------- */
  function initClock() {
    const clock = document.getElementById('clock');
    if (!clock) return;
    const tick = () => {
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      clock.textContent = pad(d.getHours()) + ' : ' + pad(d.getMinutes()) + ' : ' + pad(d.getSeconds());
    };
    tick();
    setInterval(tick, 1000);
  }

  function initCalendar() {
    const grid = document.getElementById('calGrid');
    const title = document.getElementById('calTitle');
    if (!grid) return;
    const now = new Date();
    title.textContent = now.getFullYear() + '年' + (now.getMonth() + 1) + '月';
    ['日', '一', '二', '三', '四', '五', '六'].forEach(w => {
      const s = document.createElement('span');
      s.className = 'wd';
      s.textContent = w;
      grid.appendChild(s);
    });
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let i = 0; i < first; i++) {
      const s = document.createElement('span');
      s.className = 'empty';
      s.textContent = '·';
      grid.appendChild(s);
    }
    for (let d = 1; d <= days; d++) {
      const s = document.createElement('span');
      s.textContent = d;
      if (d === now.getDate()) s.classList.add('today');
      grid.appendChild(s);
    }
  }

  function initPetals() {
    const box = document.getElementById('petals');
    if (!box) return;
    /* 花瓣：26 片（窄屏 12 片），保留原有飘落渲染 */
    const count = window.matchMedia && window.matchMedia('(max-width: 720px)').matches ? 12 : 26;
    for (let i = 0; i < count; i++) {
      const p = document.createElement('i');
      p.className = 'petal';
      p.style.left = (Math.random() * 100) + '%';
      p.style.width = (7 + Math.random() * 8) + 'px';
      p.style.height = (10 + Math.random() * 9) + 'px';
      p.style.animationDuration = (9 + Math.random() * 11) + 's';
      p.style.animationDelay = (-Math.random() * 18) + 's';
      p.style.opacity = (0.35 + Math.random() * 0.5).toFixed(2);
      box.appendChild(p);
    }
  }

  /* ---------- 站点主视觉（后台「站点与关于」可替换首屏文案与多张背景图） ---------- */
  function applySiteHero(site) {
    site = site || {};
    const titleEl = document.getElementById('heroTitle');
    if (titleEl && site.heroTitle) titleEl.textContent = site.heroTitle;
    const mottoEl = document.getElementById('heroMotto');
    if (mottoEl && site.heroMotto) mottoEl.textContent = site.heroMotto;
    const introEl = document.getElementById('heroIntro');
    if (introEl && site.heroIntro) introEl.textContent = site.heroIntro;
    // 首屏画布背景：site.heroSlides（后台可添加多张）→ 回退 site.hero → 默认图
    if (window.BlogLanding && window.BlogLanding.applyHero) {
      window.BlogLanding.applyHero(site);
    } else {
      const first = document.querySelector('#canvasSlides .canvas-slide img');
      const src = String(site.hero || '').trim() || 'assets/hero-art.jpg';
      if (first && src) first.src = src;
    }
  }

  /* ---------- 首屏主视觉交互：点击或向下滑动 → 进入桌面式正式主页 ---------- */
  function initHeroCta() {
    const target = document.getElementById('macDesktop') || document.getElementById('featured');
    if (!target) return;
    const go = e => {
      if (e) e.preventDefault();
      try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      catch (err) { target.scrollIntoView(); }
      // 桌面端进入主页后把焦点交给文章搜索（移动端不自动聚焦，避免弹出键盘）
      if (window.matchMedia && window.matchMedia('(min-width: 1180px)').matches) {
        const input = document.getElementById('homeSearch');
        if (input) setTimeout(() => { try { input.focus({ preventScroll: true }); } catch (err) {} }, 700);
      }
    };
    ['heroExplore', 'heroScroll'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', go);
    });
    // 导航栏在小屏会换行变高，把实际高度同步给主视觉，让首屏刚好铺满一屏
    const nav = document.querySelector('header.nav');
    const setNavH = () => { if (nav) document.documentElement.style.setProperty('--nav-h', nav.offsetHeight + 'px'); };
    setNavH();
    window.addEventListener('resize', setNavH);
    window.addEventListener('load', setNavH);
    if (nav && window.ResizeObserver) { try { new ResizeObserver(setNavH).observe(nav); } catch (err) {} }
    if (document.fonts && document.fonts.ready) { try { document.fonts.ready.then(setNavH); } catch (err) {} }
  }

  /* ---------- 搜索 ---------- */
  function initSearch() {
    document.querySelectorAll('input[type="search"]').forEach(input => {
      input.addEventListener('input', () => {
        if (interactions.search && interactions.search.enabled === false) return;
        const q = input.value.trim().toLowerCase();
        const scope = input.closest('.page') || document;
        const filterRoot = input.dataset.filterScope ? scope.querySelector(input.dataset.filterScope) : scope;
        (filterRoot || scope).querySelectorAll('.filter-item').forEach(item => {
          const text = (item.dataset.text || item.textContent).toLowerCase();
          item.style.display = !q || text.includes(q) ? '' : 'none';
        });
      });
    });
  }

  /* ---------- 交互动作 ---------- */
  function toggleTheme(el) {
    const cfg = interactions.theme || {};
    if (cfg.enabled === false) return;
    const apply = () => {
      // 与外观设置坞共享同一套主题状态
      const nextDark = !document.body.classList.contains('dark');
      if (window.BlogAppearance && window.BlogAppearance.setTheme) {
        window.BlogAppearance.setTheme(nextDark ? 'dark' : 'light');
      } else {
        document.body.classList.toggle('dark', nextDark);
        el.textContent = nextDark ? (cfg.darkIcon || '☀') : (cfg.lightIcon || '☾');
      }
      api.track('theme', { dark: nextDark });
    };
    const fx = window.BlogEffects;
    const reveal = interactions.themeReveal || {};
    if (fx && fx.circleReveal && reveal.enabled !== false) fx.circleReveal(el, apply);
    else apply();
  }

  function showPet() {
    const cfg = interactions.pet || {};
    if (cfg.enabled === false) return;
    if (window.BlogPet) { window.BlogPet.say(); return; }
    const pet = document.getElementById('pet');
    const bubble = document.getElementById('petBubble');
    if (!pet || !bubble) return;
    const phrases = cfg.phrases || ['喵~'];
    showPet.index = (showPet.index || 0) + 1;
    bubble.textContent = phrases[(showPet.index - 1) % phrases.length];
    pet.classList.add('show');
    clearTimeout(showPet.timer);
    showPet.timer = setTimeout(() => pet.classList.remove('show'), 2600);
  }

  function openLightbox(img) {
    const cfg = interactions.lightbox || {};
    if (cfg.enabled === false) return;
    const box = document.getElementById('lightbox');
    document.getElementById('lightboxImg').src = img.src;
    if (window.BlogEffects && window.BlogEffects.setLightboxSource) window.BlogEffects.setLightboxSource(img);
    box.classList.add('show');
  }

  async function submitNote(e) {
    e.preventDefault();
    const cfg = interactions.notes || {};
    if (cfg.enabled === false) return;
    const textInput = document.getElementById('noteText');
    const nameInput = document.getElementById('noteName');
    const text = textInput.value.trim().slice(0, cfg.maxLength || 40);
    if (!text) return;
    const d = new Date();
    const note = {
      author: nameInput.value.trim(),
      text,
      date: d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'),
      tone: 'n' + (1 + Math.floor(Math.random() * 9)),
      doodle: (cfg.doodles || ['✿'])[Math.floor(Math.random() * (cfg.doodles || ['✿']).length)]
    };
    const saved = await api.createNote(note);
    notes.unshift(saved);
    renderNotes(notes);
    e.target.reset();
  }

  function initActions() {
    document.getElementById('themeBtn').dataset.action = 'theme';
    const form = document.getElementById('noteForm');
    if (form) form.addEventListener('submit', submitNote);
    const lightbox = document.getElementById('lightbox');
    if (lightbox) lightbox.addEventListener('click', () => lightbox.classList.remove('show'));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') document.getElementById('lightbox')?.classList.remove('show');
      if (e.key === 'Enter' && e.target.matches && e.target.matches('.weather-search')) {
        e.preventDefault();
        handleWeatherSearch();
      }
    });

    const handlers = {
      navigate: el => {
        const page = el.dataset.page;
        if (['workbench', 'marathon'].includes(page) && location.hash !== '#' + page && interactions.navigation?.enabled !== false) {
          history.pushState(null, '', '#' + page);
        }
        showPage(page);
      },
      theme: el => toggleTheme(el),
      player: () => musicModule && musicModule.togglePlay(),
      prev: () => musicModule && musicModule.previous(),
      next: () => musicModule && musicModule.next(),
      playmode: () => musicModule && musicModule.cyclePlayMode(),
      'open-music': () => showPage('music'),
      'weather-open': () => openWeatherPicker(),
      'weather-close': () => closeWeatherPicker(),
      'weather-search': () => handleWeatherSearch(),
      'weather-locate': () => weatherLocate(),
      'weather-select': el => {
        const root = el.closest('.weather-card');
        const results = root && root.querySelector('.weather-results');
        const place = results && results._places && results._places[Number(el.dataset.weatherIndex)];
        if (!place) return;
        weatherState.pickerOpen = false;
        refreshWeather(place);
      },
      'open-docs': el => {
        showPage('docs');
        if (docsModule) docsModule.openFolder({ docId: el && el.dataset ? el.dataset.docId : undefined });
      },
      lightbox: el => openLightbox(el),
      'open-post': el => { window.location.href = 'post.html?id=' + encodeURIComponent(el.dataset.postId); }
    };

    document.addEventListener('click', e => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      const action = el.dataset.action;
      if (handlers[action]) {
        if (action === 'navigate' && el.getAttribute('href')?.length > 1 && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
        e.preventDefault();
        handlers[action](el, e);
      }
    });
  }

  /* ---------- 启动 ---------- */
  async function init() {
    // 首屏是首页时先挂上桌面版式类，避免导航栏与桌面布局闪动
    document.body.classList.toggle('home-active', !location.hash || location.hash === '#home');
    initPetals();
    initClock();
    initCalendar();
    initActions();

    const overrides = await api.loadConfigOverrides();
    if (overrides.music) Object.assign(config.music || {}, overrides.music);

    content = await api.loadContent();
    interactions = Object.assign({}, content.interactions || {}, await api.loadInteractions());
    notes = await api.loadNotes();

    renderProfile(content.profile);
    applySiteHero(content.site);
    renderPosts(content.posts);
    renderProjects(content.projects);
    if (window.BlogProjectInspiration) window.BlogProjectInspiration.mount();
    renderExperiences(content.experiences);
    renderResources(content.resources);
    renderPhotos(content.photos);
    renderTalks(content.talks);
    renderNotes(notes);
    renderLinks(content.links);
    renderAbout(content.about);
    initWeather(content.weather);
    initSearch();
    initHeroCta();
    // 首屏画布：多背景轮播 + 幻影交互 + 点击/下滑进入桌面
    if (window.BlogLanding && window.BlogLanding.init) window.BlogLanding.init();

    // 主页开场动画（由 interactions.intro 控制；每会话一次，可重播）
    if (window.BlogIntro) window.BlogIntro.init({ interactions });

    if (window.BlogEffects) window.BlogEffects.init(interactions);

    // 外观设置坞 + 全站搜索（在数据渲染完成后建索引）
    if (window.BlogAppearance && window.BlogAppearance.initAppearance) {
      window.BlogAppearance.initAppearance({
        api,
        content,
        interactions,
        showPage: name => showPage(name)
      });
    }

    // 知识专栏：文件夹 + 书架阅读器（目录数据来自后端 /api/blog/docs）
    if (window.BlogDocs) {
      docsModule = window.BlogDocs.initDocs({ api, showPage });
      docsModule.mount();
    }

    // 首屏路由（放在音乐/账号网络请求之前，避免直链打开 #docs/027 时被慢请求拖住）
    const initial = location.hash.replace('#', '');
    if (initial.indexOf('docs/') === 0) {
      showPage('docs');
      if (docsModule) docsModule.openFolder({ docId: decodeURIComponent(initial.slice(5)) });
    } else if (initial === 'docs') {
      showPage('docs');
      if (docsModule) docsModule.openFolder({});
    } else if (initial && document.getElementById('page-' + initial)) {
      showPage(initial);
    }

    musicModule = window.BlogMusic.initMusic({ api, content, interactions });
    window.BlogMusicPlayer = musicModule; // 供其它模块 / 控制台调用的播放器实例
    await musicModule.mount();

    if (window.BlogAccount) {
      const account = window.BlogAccount.initAccount({
        api,
        getMusic: () => musicModule,
        config: (interactions.neteaseAccount || {})
      });
      await account.mount();
    }

  }

  init();
})();

