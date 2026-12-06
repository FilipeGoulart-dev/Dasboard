'use strict';

/* ================================================================== */
/*  Utilitários                                                        */
/* ================================================================== */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function showToast(msg, ms = 2600) {
  const host = $('#toastHost');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 350);
  }, ms);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/* ================================================================== */
/*  Relógio flip                                                       */
/* ================================================================== */
const FlipClock = (() => {
  const FLIP_STAGGER = 0; // cada metade dura --fd (0.42s) no CSS
  const digits = {};

  function makeDigit(key) {
    const el = document.createElement('div');
    el.className = 'digit';
    el.dataset.value = '';
    el.innerHTML = `
      <div class="half top"><span>0</span></div>
      <div class="half bottom"><span>0</span></div>
      <div class="half flip-top"><span>0</span></div>
      <div class="half flip-bottom"><span>0</span></div>`;
    const halfMs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fd')) * 1000 || 420;
    el._halfMs = halfMs;
    digits[key] = el;
    return el;
  }

  function setValue(el, value) {
    const old = el.dataset.value;
    if (old === value) return;

    // Primeira pintura: sem animação.
    if (old === '') {
      el.dataset.value = value;
      $('.top span', el).textContent = value;
      $('.bottom span', el).textContent = value;
      return;
    }

    el.dataset.value = value;
    el._gen = (el._gen || 0) + 1;
    const gen = el._gen;
    const staticTop = $('.top span', el);
    const staticBottom = $('.bottom span', el);
    const flipTop = $('.flip-top', el);
    const flipBottom = $('.flip-bottom', el);
    const flipTopSpan = $('span', flipTop);
    const flipBottomSpan = $('span', flipBottom);
    const halfMs = el._halfMs;

    // Fase A: a metade de cima (valor antigo) cai, revelando o valor novo.
    staticTop.textContent = value;
    flipTopSpan.textContent = old;
    flipTop.classList.remove('anim');
    void flipTop.offsetWidth;
    flipTop.classList.add('anim');

    setTimeout(() => {
      if (el._gen !== gen) return; // animação nova assumiu
      // Reinicia a metade de cima invisível (mostra o valor novo, igual ao estático).
      flipTop.classList.remove('anim');
      flipTopSpan.textContent = value;

      // Fase B: a metade de baixo (valor novo) desce sobre a antiga.
      flipBottomSpan.textContent = value;
      flipBottom.classList.remove('anim');
      void flipBottom.offsetWidth;
      flipBottom.classList.add('anim');

      setTimeout(() => {
        if (el._gen !== gen) return;
        staticBottom.textContent = value;
        flipBottom.classList.remove('anim');
      }, halfMs);
    }, halfMs + FLIP_STAGGER);
  }

  function build() {
    const gH = $('#gH');
    const gM = $('#gM');
    const gS = $('#gS');
    for (const key of ['h1', 'h2']) gH.appendChild(makeDigit(key));
    for (const key of ['m1', 'm2']) gM.appendChild(makeDigit(key));
    for (const key of ['s1', 's2']) gS.appendChild(makeDigit(key));
  }

  function tick() {
    const now = new Date();
    const h = pad2(now.getHours());
    const m = pad2(now.getMinutes());
    const s = pad2(now.getSeconds());

    setValue(digits.h1, h[0]);
    setValue(digits.h2, h[1]);
    setValue(digits.m1, m[0]);
    setValue(digits.m2, m[1]);
    setValue(digits.s1, s[0]);
    setValue(digits.s2, s[1]);

    const dateTxt = now.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    $('#clockDate').textContent = dateTxt.charAt(0).toUpperCase() + dateTxt.slice(1);
  }

  function init() {
    build();
    tick();
    setInterval(tick, 250);

    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      $('#clockTz').textContent = tz.split('/').pop().replaceAll('_', ' ');
    } catch {}
  }

  return { init };
})();

/* ================================================================== */
/*  Clima (Open-Meteo — sem chave de API)                              */
/* ================================================================== */
const Weather = (() => {
  const WMO = {
    0: { desc: 'Céu limpo', icon: '☀️' },
    1: { desc: 'Predominantemente limpo', icon: '🌤️' },
    2: { desc: 'Parcialmente nublado', icon: '⛅' },
    3: { desc: 'Nublado', icon: '☁️' },
    45: { desc: 'Nevoeiro', icon: '🌫️' },
    48: { desc: 'Nevoeiro com geada', icon: '🌫️' },
    51: { desc: 'Garoa fraca', icon: '🌦️' },
    53: { desc: 'Garoa', icon: '🌦️' },
    55: { desc: 'Garoa forte', icon: '🌧️' },
    56: { desc: 'Garoa congelante', icon: '🌧️' },
    57: { desc: 'Garoa congelante forte', icon: '🌧️' },
    61: { desc: 'Chuva fraca', icon: '🌧️' },
    63: { desc: 'Chuva', icon: '🌧️' },
    65: { desc: 'Chuva forte', icon: '🌧️' },
    66: { desc: 'Chuva congelante', icon: '🌧️' },
    67: { desc: 'Chuva congelante forte', icon: '🌧️' },
    71: { desc: 'Neve fraca', icon: '❄️' },
    73: { desc: 'Neve', icon: '❄️' },
    75: { desc: 'Neve forte', icon: '❄️' },
    77: { desc: 'Grãos de neve', icon: '❄️' },
    80: { desc: 'Pancadas de chuva', icon: '🌦️' },
    81: { desc: 'Pancadas de chuva', icon: '🌧️' },
    82: { desc: 'Pancadas fortes', icon: '⛈️' },
    85: { desc: 'Pancadas de neve', icon: '🌨️' },
    86: { desc: 'Pancadas de neve fortes', icon: '❄️' },
    95: { desc: 'Tempestade', icon: '⛈️' },
    96: { desc: 'Tempestade com granizo', icon: '⛈️' },
    99: { desc: 'Tempestade forte com granizo', icon: '⛈️' },
  };

  const DIRS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];

  const state = {
    loc: null,
    data: null,
    timer: null,
  };

  function wmo(code) {
    return WMO[code] || { desc: 'Tempo indefinido', icon: '🌡️' };
  }

  function uvLabel(uv) {
    if (uv == null) return { txt: '—', cls: '' };
    if (uv < 3) return { txt: 'Baixo', cls: 'uv-low' };
    if (uv < 6) return { txt: 'Moderado', cls: 'uv-mid' };
    if (uv < 8) return { txt: 'Alto', cls: 'uv-mid' };
    if (uv < 11) return { txt: 'Muito alto', cls: 'uv-high' };
    return { txt: 'Extremo', cls: 'uv-high' };
  }

  function windDir(deg) {
    if (deg == null) return '—';
    return DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }

  function locFromResult(r) {
    const parts = [r.name];
    if (r.admin1 && r.admin1 !== r.name) parts.push(r.admin1);
    if (r.country_code && r.country_code !== 'BR') parts.push(r.country || r.country_code);
    return {
      lat: r.latitude,
      lon: r.longitude,
      name: parts.filter(Boolean).join(', '),
      source: 'search',
    };
  }

  async function geocode(name) {
    const url =
      'https://geocoding-api.open-meteo.com/v1/search?count=6&language=pt&format=json&name=' +
      encodeURIComponent(name);
    const res = await fetch(url);
    if (!res.ok) throw new Error('geocode failed');
    const json = await res.json();
    return json.results || [];
  }

  function saveLoc() {
    try {
      localStorage.setItem('wx_loc', JSON.stringify(state.loc));
    } catch {}
  }

  function loadLoc() {
    try {
      const raw = localStorage.getItem('wx_loc');
      if (raw) {
        const loc = JSON.parse(raw);
        if (loc && typeof loc.lat === 'number') return loc;
      }
    } catch {}
    return null;
  }

  async function resolveDefaultLocation() {
    // Cidade padrão do usuário; se não existir no geocoder, cai para Belo Horizonte.
    try {
      const results = await geocode('Itatiaiuçu');
      if (results.length) return locFromResult(results[0]);
    } catch {}
    try {
      const results = await geocode('Belo Horizonte');
      if (results.length) return locFromResult(results[0]);
    } catch {}
    return { lat: -19.9167, lon: -43.9345, name: 'Belo Horizonte, MG' };
  }

  function setLocation(loc) {
    state.loc = loc;
    saveLoc();
    $('#locationName').textContent = loc.name;
    load();
  }

  async function load() {
    const loc = state.loc;
    if (!loc) return;

    $('#weatherNowBody').innerHTML = '<div class="skeleton"><span class="spin">⏳</span> Carregando clima…</div>';
    $('#weatherDetails').innerHTML = '<div class="skeleton">…</div>';
    $('#hourlyStrip').innerHTML = '<div class="skeleton">…</div>';
    $('#dailyList').innerHTML = '<div class="skeleton">…</div>';

    try {
      const params = new URLSearchParams({
        latitude: String(loc.lat),
        longitude: String(loc.lon),
        current:
          'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,' +
          'weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
        hourly: 'temperature_2m,weather_code,precipitation_probability,visibility,uv_index',
        daily:
          'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,' +
          'precipitation_probability_max,wind_speed_10m_max,uv_index_max',
        timezone: 'auto',
        forecast_days: '7',
      });
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data.current || !data.hourly || !data.daily) throw new Error('resposta incompleta');

      state.data = data;
      renderAll(data);

      const now = new Date();
      $('#wxUpdated').textContent = `atualizado às ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    } catch (err) {
      console.error('[clima]', err);
      $('#weatherNowBody').innerHTML = `
        <div class="skeleton">
          Não foi possível carregar o clima.<br />
          <button class="btn ghost" id="retryWx" style="margin-top:10px">Tentar novamente</button>
        </div>`;
      $('#retryWx')?.addEventListener('click', load);
      $('#weatherDetails').innerHTML = '<div class="skeleton">—</div>';
      $('#hourlyStrip').innerHTML = '<div class="skeleton">—</div>';
      $('#dailyList').innerHTML = '<div class="skeleton">—</div>';
    }
  }

  function hourIndexFor(data) {
    const hourKey = String(data.current.time).slice(0, 13); // YYYY-MM-DDTHH
    const idx = data.hourly.time.findIndex((t) => t.startsWith(hourKey));
    return idx >= 0 ? idx : 0;
  }

  function renderAll(data) {
    renderNow(data);
    renderDetails(data);
    renderHourly(data);
    renderDaily(data);
  }

  function renderNow(data) {
    const c = data.current;
    const info = wmo(c.weather_code);
    const isDay = c.is_day === 1;
    const nowEl = $('#weatherNow');
    nowEl.classList.toggle('day', isDay);
    nowEl.classList.toggle('night', !isDay);

    $('#weatherNowBody').innerHTML = `
      <div class="wx-main">
        <span class="wx-icon" title="${info.desc}">${info.icon}</span>
        <div>
          <div class="wx-temp">${Math.round(c.temperature_2m)}<sup>°C</sup></div>
          <div class="wx-cond">${info.desc}</div>
          <div class="wx-feels">Sensação de ${Math.round(c.apparent_temperature)}°C · ${
            isDay ? '☀️ dia' : '🌙 noite'
          }</div>
        </div>
      </div>
      <div class="wx-chips">
        <span class="chip">💧 <b>${Math.round(c.relative_humidity_2m)}%</b> umidade</span>
        <span class="chip">💨 <b>${Math.round(c.wind_speed_10m)}</b> km/h ${windDir(c.wind_direction_10m)}</span>
        <span class="chip">🌧️ <b>${(c.precipitation ?? 0).toFixed(1)}</b> mm agora</span>
      </div>`;
  }

  function renderDetails(data) {
    const c = data.current;
    const i = hourIndexFor(data);
    const uv = data.hourly.uv_index?.[i];
    const vis = data.hourly.visibility?.[i];
    const uvL = uvLabel(uv);

    const tiles = [
      { label: 'Sensação', value: `${Math.round(c.apparent_temperature)}°C`, sub: 'temperatura real' },
      { label: 'Umidade', value: `${Math.round(c.relative_humidity_2m)}%`, sub: 'do ar' },
      {
        label: 'Vento',
        value: `${Math.round(c.wind_speed_10m)} km/h`,
        sub: `${windDir(c.wind_direction_10m)} · rajadas ${Math.round(c.wind_gusts_10m ?? c.wind_speed_10m)} km/h`,
      },
      { label: 'Chuva', value: `${(c.precipitation ?? 0).toFixed(1)} mm`, sub: 'última hora' },
      {
        label: 'Índice UV',
        value: uv != null ? uv.toFixed(1) : '—',
        sub: uvL.txt,
        cls: uvL.cls,
      },
      {
        label: 'Visibilidade',
        value: vis != null ? `${(vis / 1000).toFixed(1)} km` : '—',
        sub: 'horizontal',
      },
      { label: 'Pressão', value: `${Math.round(c.pressure_msl)} hPa`, sub: 'nível do mar' },
      { label: 'Nuvens', value: `${Math.round(c.cloud_cover)}%`, sub: 'cobertura' },
    ];

    $('#weatherDetails').innerHTML = tiles
      .map(
        (t) => `
      <div class="detail-tile">
        <span class="d-label">${t.label}</span>
        <span class="d-value ${t.cls || ''}">${t.value}</span>
        <span class="d-sub">${t.sub}</span>
      </div>`
      )
      .join('');

    // Linha do sol
    const sunrise = data.daily.sunrise?.[0];
    const sunset = data.daily.sunset?.[0];
    if (sunrise && sunset) {
      const sr = new Date(sunrise);
      const ss = new Date(sunset);
      const now = new Date();
      const pct =
        now <= sr ? 0 : now >= ss ? 100 : ((now - sr) / (ss - sr)) * 100;
      $('#sunLine').hidden = false;
      $('#sunriseTxt').textContent = `🌅 ${pad2(sr.getHours())}:${pad2(sr.getMinutes())}`;
      $('#sunsetTxt').textContent = `🌇 ${pad2(ss.getHours())}:${pad2(ss.getMinutes())}`;
      $('#sunProgress').style.width = `${pct}%`;
      $('#sunDot').style.left = `${pct}%`;
      $('#sunDot').textContent = now >= sr && now <= ss ? '☀️' : '🌙';
    } else {
      $('#sunLine').hidden = true;
    }
  }

  function renderHourly(data) {
    const start = hourIndexFor(data);
    const cells = [];
    for (let k = 0; k < 24 && start + k < data.hourly.time.length; k++) {
      const idx = start + k;
      const t = data.hourly.time[idx];
      const info = wmo(data.hourly.weather_code[idx]);
      const temp = Math.round(data.hourly.temperature_2m[idx]);
      const pop = data.hourly.precipitation_probability?.[idx];
      const label = k === 0 ? 'Agora' : `${pad2(Number(t.slice(11, 13)))}h`;
      cells.push(`
        <div class="hour-cell ${k === 0 ? 'now' : ''}">
          <span class="h-time">${label}</span>
          <span class="h-icon">${info.icon}</span>
          <span class="h-temp">${temp}°</span>
          <span class="h-pop">${pop != null && pop > 0 ? `💧${pop}%` : ''}</span>
        </div>`);
    }
    $('#hourlyStrip').innerHTML = cells.join('');
  }

  function renderDaily(data) {
    const d = data.daily;
    const min = Math.min(...d.temperature_2m_min);
    const max = Math.max(...d.temperature_2m_max);
    const span = Math.max(1, max - min);

    const rows = d.time.map((date, i) => {
      const dt = new Date(`${date}T12:00:00`);
      const name = dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      const info = wmo(d.weather_code[i]);
      const tMin = Math.round(d.temperature_2m_min[i]);
      const tMax = Math.round(d.temperature_2m_max[i]);
      const left = ((tMin - min) / span) * 100;
      const width = ((tMax - tMin) / span) * 100;
      const pop = d.precipitation_probability_max?.[i];
      return `
        <div class="day-row">
          <span class="d-name">${name}</span>
          <span class="d-ico">${info.icon}</span>
          <span class="d-min">${tMin}°</span>
          <div class="range"><div class="range-fill" style="left:${left}%;width:${Math.max(width, 6)}%"></div></div>
          <span class="d-max">${tMax}°</span>
          <span class="d-pop">${pop != null && pop > 0 ? `${pop}%` : '—'}</span>
        </div>`;
    });
    $('#dailyList').innerHTML = rows.join('');
  }

  /* ---------- interações ---------- */
  function setupSearch() {
    const input = $('#citySearch');
    const results = $('#searchResults');
    let debounce = null;
    let reqId = 0;

    function close() {
      results.hidden = true;
      results.innerHTML = '';
    }

    input.addEventListener('input', () => {
      clearTimeout(debounce);
      const q = input.value.trim();
      if (q.length < 3) {
        close();
        return;
      }
      debounce = setTimeout(async () => {
        const myId = ++reqId;
        try {
          const found = await geocode(q);
          if (myId !== reqId) return;
          if (!found.length) {
            results.innerHTML = '<div class="empty">Nenhuma cidade encontrada.</div>';
          } else {
            results.innerHTML = found
              .map(
                (r, i) => `
              <button type="button" data-i="${i}">
                ${escapeHtml(r.name)}
                <span class="sub">${escapeHtml([r.admin1, r.country].filter(Boolean).join(' · '))}</span>
              </button>`
              )
              .join('');
            results._found = found;
          }
          results.hidden = false;
        } catch {
          if (myId === reqId) {
            results.innerHTML = '<div class="empty">Erro na busca. Tente de novo.</div>';
            results.hidden = false;
          }
        }
      }, 320);
    });

    results.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-i]');
      if (!btn) return;
      const found = results._found || [];
      const r = found[Number(btn.dataset.i)];
      if (!r) return;
      input.value = '';
      close();
      setLocation(locFromResult(r));
      showToast(`📍 ${locFromResult(r).name}`);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-wrap')) close();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });
  }

  function setupGeo() {
    $('#geoBtn').addEventListener('click', () => {
      if (!navigator.geolocation) {
        showToast('Geolocalização não suportada neste navegador.');
        return;
      }
      $('#geoBtn').disabled = true;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          $('#geoBtn').disabled = false;
          setLocation({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            name: 'Minha localização',
            source: 'geo',
          });
          showToast('📍 Usando sua localização');
        },
        () => {
          $('#geoBtn').disabled = false;
          showToast('Não foi possível obter sua localização.');
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }
      );
    });
  }

  async function init() {
    $('#locationName').textContent = 'carregando…';
    state.loc = loadLoc() || (await resolveDefaultLocation());
    saveLoc();
    $('#locationName').textContent = state.loc.name;

    setupSearch();
    setupGeo();
    $('#refreshWeather').addEventListener('click', () => {
      load();
      showToast('⟳ Atualizando clima…', 1400);
    });

    await load();

    // Atualiza a cada 10 minutos e ao voltar para a aba.
    clearInterval(state.timer);
    state.timer = setInterval(load, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.data) load();
    });
  }

  return { init };
})();

/* ================================================================== */
/*  Kanban de tarefas (compartilhado via API + SSE)                    */
/* ================================================================== */
const Kanban = (() => {
  const STATUSES = ['todo', 'doing', 'done'];
  const STATUS_LABEL = { todo: 'A Fazer', doing: 'Em Andamento', done: 'Concluído' };
  const PRIO_LABEL = { low: 'Baixa', medium: 'Média', high: 'Alta' };

  let tasks = [];
  let filter = '';
  let editingId = null;
  let es = null;
  let firstLoad = true;
  let lastLocalMutation = 0;

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    if (!res.ok) {
      let msg = `Erro ${res.status}`;
      try {
        const j = await res.json();
        if (j.error) msg = j.error;
      } catch {}
      throw new Error(msg);
    }
    if (options.method && options.method !== 'GET') lastLocalMutation = Date.now();
    if (res.status === 204) return null;
    return res.json();
  }

  function setSync(ok) {
    const el = $('#syncStatus');
    el.classList.toggle('offline', !ok);
    $('.sync-label', el).textContent = ok ? 'ao vivo' : 'reconectando…';
  }

  async function refresh() {
    try {
      const data = await api('/api/tasks');
      tasks = Array.isArray(data) ? data : [];
      render();
      setSync(true);
    } catch {
      setSync(false);
    }
  }

  function connectStream() {
    es = new EventSource('/api/tasks/stream');
    es.onopen = () => setSync(true);
    es.onmessage = (e) => {
      try {
        const incoming = JSON.parse(e.data);
        if (Array.isArray(incoming)) {
          const changed = JSON.stringify(incoming) !== JSON.stringify(tasks);
          tasks = incoming;
          render();
          setSync(true);
          if (!firstLoad && changed && Date.now() - lastLocalMutation > 3000) {
            showToast('🔄 Quadro atualizado por outro dispositivo');
          }
        }
      } catch {}
      firstLoad = false;
    };
    es.onerror = () => setSync(false);
  }

  function dueInfo(task) {
    if (!task.dueDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${task.dueDate}T00:00:00`);
    const diff = Math.round((due - today) / 86400000);
    let txt;
    let cls = '';
    if (diff < 0) {
      txt = `atrasada`;
      cls = 'overdue';
    } else if (diff === 0) {
      txt = 'hoje';
      cls = 'soon';
    } else if (diff === 1) {
      txt = 'amanhã';
      cls = 'soon';
    } else {
      const d = due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      txt = d;
    }
    return { txt, cls };
  }

  function relTime(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.floor(h / 24);
    if (d < 30) return `há ${d} d`;
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  function matches(t) {
    if (!filter) return true;
    const q = filter.toLowerCase();
    return t.title.toLowerCase().includes(q) || String(t.description || '').toLowerCase().includes(q);
  }

  function cardHtml(t) {
    const due = dueInfo(t);
    const colIdx = STATUSES.indexOf(t.status);
    const desc = t.description
      ? `<p class="task-desc">${escapeHtml(t.description)}</p>`
      : '';
    return `
      <article class="task-card prio-${t.priority} ${t.status === 'done' ? 'done' : ''}"
               data-id="${t.id}" draggable="true">
        <div class="task-top">
          <span class="prio-badge ${t.priority}">${PRIO_LABEL[t.priority] || 'Média'}</span>
          ${due ? `<span class="due-badge ${due.cls}">⏳ ${due.txt}</span>` : ''}
        </div>
        <h4 class="task-title">${escapeHtml(t.title)}</h4>
        ${desc}
        <div class="task-foot">
          <button class="mini-btn" data-move="-1" data-id="${t.id}" title="Mover para a esquerda"
                  ${colIdx === 0 ? 'hidden' : ''}>◀</button>
          <button class="mini-btn" data-move="1" data-id="${t.id}" title="Mover para a direita"
                  ${colIdx === STATUSES.length - 1 ? 'hidden' : ''}>▶</button>
          <time title="Criada em ${new Date(t.createdAt).toLocaleString('pt-BR')}">${relTime(t.createdAt)}</time>
        </div>
      </article>`;
  }

  function render() {
    const visible = tasks.filter(matches);
    $('#taskTotal').textContent = tasks.length;

    for (const status of STATUSES) {
      const list = visible
        .filter((t) => t.status === status)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.createdAt).localeCompare(String(b.createdAt)));
      $(`[data-count="${status}"]`).textContent = tasks.filter((t) => t.status === status).length;
      const body = $(`[data-drop="${status}"]`);
      body.innerHTML = list.length
        ? list.map(cardHtml).join('')
        : `<div class="col-empty">${filter ? 'Nada corresponde ao filtro' : 'Solte tarefas aqui'}</div>`;
    }
  }

  async function moveTask(id, status, index) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    const target = STATUSES.includes(status) ? status : task.status;
    const prev = { status: task.status, order: task.order };

    // Otimista
    task.status = target;
    const others = tasks
      .filter((t) => t.status === target && t.id !== id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const at = Number.isInteger(index) ? Math.max(0, Math.min(index, others.length)) : others.length;
    others.splice(at, 0, task);
    others.forEach((t, i) => (t.order = i));
    render();

    try {
      await api(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: target, index: at }),
      });
    } catch (err) {
      task.status = prev.status;
      task.order = prev.order;
      render();
      showToast(`⚠️ ${err.message}`);
    }
  }

  function moveBy(id, dir) {
    const task = tasks.find((t) => t.id === id);
    if (!task) return;
    const idx = STATUSES.indexOf(task.status);
    const next = idx + dir;
    if (next < 0 || next >= STATUSES.length) return;
    moveTask(id, STATUSES[next]);
  }

  /* ---------- modal ---------- */
  function openModal(task, presetStatus) {
    editingId = task ? task.id : null;
    $('#modalTitle').textContent = task ? 'Editar tarefa' : 'Nova tarefa';
    $('#fTitle').value = task ? task.title : '';
    $('#fDesc').value = task ? task.description || '' : '';
    $('#fPriority').value = task ? task.priority : 'medium';
    $('#fDue').value = task && task.dueDate ? task.dueDate : '';
    $('#fStatus').value = task ? task.status : presetStatus || 'todo';
    $('#deleteTaskBtn').hidden = !task;
    $('#formError').hidden = true;
    $('#taskModal').hidden = false;
    setTimeout(() => $('#fTitle').focus(), 40);
  }

  function closeModal() {
    $('#taskModal').hidden = true;
    editingId = null;
  }

  async function saveTask() {
    const title = $('#fTitle').value.trim();
    if (!title) {
      $('#formError').textContent = 'Dê um título para a tarefa.';
      $('#formError').hidden = false;
      $('#fTitle').focus();
      return;
    }
    const payload = {
      title,
      description: $('#fDesc').value.trim(),
      priority: $('#fPriority').value,
      dueDate: $('#fDue').value || null,
      status: $('#fStatus').value,
    };
    $('#saveTaskBtn').disabled = true;
    try {
      if (editingId) {
        await api(`/api/tasks/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        showToast('✓ Tarefa atualizada');
      } else {
        await api('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
        showToast('✓ Tarefa criada');
      }
      closeModal();
      await refresh();
    } catch (err) {
      $('#formError').textContent = err.message;
      $('#formError').hidden = false;
    } finally {
      $('#saveTaskBtn').disabled = false;
    }
  }

  async function deleteTask() {
    if (!editingId) return;
    const task = tasks.find((t) => t.id === editingId);
    if (!task) return closeModal();
    if (!confirm(`Excluir a tarefa "${task.title}"?`)) return;
    try {
      await api(`/api/tasks/${editingId}`, { method: 'DELETE' });
      showToast('🗑 Tarefa excluída');
      closeModal();
      await refresh();
    } catch (err) {
      showToast(`⚠️ ${err.message}`);
    }
  }

  /* ---------- eventos ---------- */
  function setupEvents() {
    $('#newTaskBtn').addEventListener('click', () => openModal(null, 'todo'));
    $('#closeTaskModal').addEventListener('click', closeModal);
    $('#cancelTaskBtn').addEventListener('click', closeModal);
    $('#saveTaskBtn').addEventListener('click', saveTask);
    $('#deleteTaskBtn').addEventListener('click', deleteTask);
    $('#taskModal').addEventListener('click', (e) => {
      if (e.target.id === 'taskModal') closeModal();
    });
    $('#fTitle').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveTask();
    });

    $('#taskSearch').addEventListener('input', (e) => {
      filter = e.target.value.trim();
      render();
    });

    $$('.add-hint').forEach((btn) =>
      btn.addEventListener('click', () => openModal(null, btn.dataset.add))
    );

    // Botões ◀ ▶ e clique nos cartões (delegação)
    $('#kanban').addEventListener('click', (e) => {
      const moveBtn = e.target.closest('[data-move]');
      if (moveBtn) {
        e.stopPropagation();
        moveBy(moveBtn.dataset.id, Number(moveBtn.dataset.move));
        return;
      }
      const card = e.target.closest('.task-card');
      if (card) {
        const task = tasks.find((t) => t.id === card.dataset.id);
        if (task) openModal(task);
      }
    });

    // Arrastar e soltar (desktop)
    let dragId = null;
    $('#kanban').addEventListener('dragstart', (e) => {
      const card = e.target.closest('.task-card');
      if (!card) return;
      dragId = card.dataset.id;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
    });
    $('#kanban').addEventListener('dragend', (e) => {
      e.target.closest('.task-card')?.classList.remove('dragging');
      $$('.kanban-col').forEach((c) => c.classList.remove('drag-over'));
      dragId = null;
    });
    $$('.kanban-col').forEach((col) => {
      col.addEventListener('dragover', (e) => {
        if (!dragId) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        col.classList.add('drag-over');
      });
      col.addEventListener('dragleave', (e) => {
        if (!col.contains(e.relatedTarget)) col.classList.remove('drag-over');
      });
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const id = dragId || e.dataTransfer.getData('text/plain');
        if (!id) return;
        const body = col.querySelector('.col-body');
        const cards = [...body.querySelectorAll('.task-card')];
        let index = cards.length;
        for (let i = 0; i < cards.length; i++) {
          const rect = cards[i].getBoundingClientRect();
          if (e.clientY < rect.top + rect.height / 2) {
            index = i;
            break;
          }
        }
        moveTask(id, col.dataset.col, index);
        dragId = null;
      });
    });

    // Atalhos de teclado
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('#taskModal').hidden) closeModal();
        if (!$('#networkModal').hidden) $('#networkModal').hidden = true;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !$('#taskModal').hidden) {
        saveTask();
      }
    });
  }

  async function init() {
    setupEvents();
    connectStream();
    await refresh();
    setInterval(refresh, 30000); // rede de segurança caso o SSE caia
  }

  return { init };
})();

/* ================================================================== */
/*  Acesso pela rede local (URLs + QR code)                            */
/* ================================================================== */
const NetworkPanel = (() => {
  async function qrFor(url) {
    try {
      const res = await fetch('/api/qr?url=' + encodeURIComponent(url));
      if (!res.ok) return '';
      const data = await res.json();
      return data.qr || '';
    } catch {
      return '';
    }
  }

  async function open() {
    const modal = $('#networkModal');
    modal.hidden = false;
    const list = $('#netList');
    list.innerHTML = '<div class="skeleton">Carregando endereços…</div>';

    try {
      const [res, originQr] = await Promise.all([fetch('/api/network'), qrFor(location.origin)]);
      const data = await res.json();
      const items = [];

      // URL atual (ex.: link do preview)
      items.push(`
        <div class="net-item">
          ${originQr ? `<img alt="QR code da URL atual" src="${originQr}" />` : ''}
          <div class="net-meta">
            <span class="net-kind">Este dispositivo está usando</span>
            <span class="net-url">${escapeHtml(location.origin)}</span>
            <span class="net-iface">Abra este endereço em qualquer aparelho conectado.</span>
            <button class="btn ghost copy-btn" data-copy="${escapeHtml(location.origin)}">📋 Copiar link</button>
          </div>
        </div>`);

      for (const u of data.urls || []) {
        const qr = data.qr?.[u.url] || (await qrFor(u.url));
        items.push(`
          <div class="net-item">
            ${qr ? `<img alt="QR code de ${escapeHtml(u.url)}" src="${qr}" />` : ''}
            <div class="net-meta">
              <span class="net-kind">Rede local · ${escapeHtml(u.iface)}</span>
              <span class="net-url">${escapeHtml(u.url)}</span>
              <span class="net-iface">Mesma rede Wi-Fi — escaneie com a câmera do celular.</span>
              <button class="btn ghost copy-btn" data-copy="${escapeHtml(u.url)}">📋 Copiar link</button>
            </div>
          </div>`);
      }

      if (!data.urls || !data.urls.length) {
        items.push(`<div class="skeleton">Nenhum endereço de rede local detectado.</div>`);
      }

      list.innerHTML = items.join('');
    } catch {
      list.innerHTML = '<div class="skeleton">Não foi possível carregar os endereços.</div>';
    }
  }

  function init() {
    $('#networkBtn').addEventListener('click', open);
    $('#closeNetworkModal').addEventListener('click', () => {
      $('#networkModal').hidden = true;
    });
    $('#networkModal').addEventListener('click', (e) => {
      if (e.target.id === 'networkModal') $('#networkModal').hidden = true;
      const copy = e.target.closest('[data-copy]');
      if (copy) {
        const txt = copy.dataset.copy;
        navigator.clipboard
          ?.writeText(txt)
          .then(() => showToast('📋 Link copiado!'))
          .catch(() => showToast(txt));
      }
    });
  }

  return { init };
})();

/* ================================================================== */
/*  Boot                                                               */
/* ================================================================== */
document.addEventListener('DOMContentLoaded', () => {
  FlipClock.init();
  Weather.init();
  Kanban.init();
  NetworkPanel.init();
});
