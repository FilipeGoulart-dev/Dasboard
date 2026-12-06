'use strict';

/**
 * Teste de fumaça: carrega public/index.html no jsdom com mocks de rede
 * e verifica se relógio, clima e kanban renderizam sem erros.
 *
 * Executar: npm test
 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');

// Injeta o app.js inline: o jsdom não busca <script src> sem resources:'usable'
// (evita também buscar o Google Fonts durante o teste).
// Função-replacer: evita que `$`/`$$` do app.js sejam interpretados como
// padrões de substituição da String.replace.
const testHtml = html.replace('<script src="app.js"></script>', () => `<script>\n${appJs}\n</script>`);
if (testHtml === html) {
  console.error('Não encontrei <script src="app.js"> no HTML.');
  process.exit(1);
}

/* ---------------- mocks de API ---------------- */
function makeHours() {
  const times = [];
  const temps = [];
  const codes = [];
  const pops = [];
  const vis = [];
  const uv = [];
  for (let i = 0; i < 48; i++) {
    const h = 16 + i;
    const day = 6 + Math.floor(h / 24);
    const hour = h % 24;
    times.push(`2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00`);
    temps.push(20 + Math.round(Math.sin(i / 3) * 6));
    codes.push(i % 5 === 0 ? 61 : 1);
    pops.push(i % 4 === 0 ? 45 : 5);
    vis.push(20000);
    uv.push(7.2);
  }
  return { time: times, temperature_2m: temps, weather_code: codes, precipitation_probability: pops, visibility: vis, uv_index: uv };
}

function makeDays() {
  const days = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], sunrise: [], sunset: [], precipitation_sum: [], precipitation_probability_max: [], wind_speed_10m_max: [], uv_index_max: [] };
  for (let i = 0; i < 7; i++) {
    const d = 6 + i;
    days.time.push(`2026-12-${String(d).padStart(2, '0')}`);
    days.weather_code.push(i % 2);
    days.temperature_2m_max.push(30 - i);
    days.temperature_2m_min.push(19 + i);
    days.sunrise.push(`2026-12-${String(d).padStart(2, '0')}T06:04`);
    days.sunset.push(`2026-12-${String(d).padStart(2, '0')}T19:22`);
    days.precipitation_sum.push(i);
    days.precipitation_probability_max.push(i * 10);
    days.wind_speed_10m_max.push(20);
    days.uv_index_max.push(10);
  }
  return days;
}

const FORECAST = {
  current: {
    time: '2026-12-06T16:00',
    temperature_2m: 26.4,
    relative_humidity_2m: 58,
    apparent_temperature: 27.1,
    is_day: 1,
    precipitation: 0,
    rain: 0,
    weather_code: 1,
    cloud_cover: 40,
    pressure_msl: 1014,
    wind_speed_10m: 8.3,
    wind_direction_10m: 120,
    wind_gusts_10m: 14.2,
  },
  hourly: makeHours(),
  daily: makeDays(),
};

const GEO_ITATIAIUCU = {
  results: [
    { latitude: -20.03, longitude: -44.65, name: 'Itatiaiuçu', admin1: 'Minas Gerais', country_code: 'BR', country: 'Brasil' },
  ],
};

function jsonResponse(data, ok = true, status = 200) {
  return { ok, status, json: async () => data };
}

async function mockFetch(url) {
  const u = String(url);
  if (u.includes('geocoding-api.open-meteo.com')) return jsonResponse(GEO_ITATIAIUCU);
  if (u.includes('api.open-meteo.com')) return jsonResponse(FORECAST);
  if (u.includes('/api/tasks/stream')) return jsonResponse([]);
  if (u.includes('/api/tasks')) return jsonResponse([]);
  if (u.includes('/api/network')) return jsonResponse({ port: 3000, urls: [], qr: {} });
  if (u.includes('/api/qr')) return jsonResponse({ qr: 'data:image/png;base64,AAAA' });
  return jsonResponse({ error: 'not found' }, false, 404);
}

class MockEventSource {
  constructor() {
    setTimeout(() => this.onopen && this.onopen({}), 0);
  }
  close() {}
}

/* ---------------- execução ---------------- */
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push('jsdomError: ' + e.message));
vc.on('error', (...args) => errors.push('console.error: ' + args.join(' ')));

const dom = new JSDOM(testHtml, {
  runScripts: 'dangerously',
  resources: undefined,
  url: 'http://localhost:3000/',
  virtualConsole: vc,
  beforeParse(window) {
    window.fetch = mockFetch;
    window.EventSource = MockEventSource;
    window.scrollTo = () => {};
    // Elemento não suportado no jsdom
    if (!window.HTMLElement.prototype.scrollIntoView) {
      window.HTMLElement.prototype.scrollIntoView = () => {};
    }
  },
});

function assert(cond, label) {
  if (cond) {
    console.log('  ✓ ' + label);
  } else {
    errors.push('FALHOU: ' + label);
    console.log('  ✗ ' + label);
  }
}

setTimeout(() => {
  const { document } = dom.window;

  console.log('Relógio flip:');
  const digits = [...document.querySelectorAll('#flipClock .digit')];
  assert(digits.length === 6, '6 dígitos criados (HH MM SS)');
  assert(digits.every((d) => /^\d$/.test(d.dataset.value)), 'todos os dígitos com valor numérico');
  assert(digits.slice(0, 4).every((d) => Number(d.dataset.value) >= 0), 'HH MM numéricos');
  assert(document.querySelector('#clockDate').textContent.length > 10, 'data por extenso presente');
  assert(document.querySelector('#clockTz').textContent.length > 0, 'fuso horário presente');

  console.log('Clima:');
  const nowBody = document.querySelector('#weatherNowBody').innerHTML;
  assert(nowBody.includes('°C'), 'temperatura atual renderizada');
  assert(nowBody.includes('umidade'), 'chips de umidade/vento/chuva');
  assert(document.querySelectorAll('#weatherDetails .detail-tile').length === 8, '8 detalhes do clima');
  assert(document.querySelectorAll('#hourlyStrip .hour-cell').length === 24, '24 células horárias');
  assert(document.querySelectorAll('#dailyList .day-row').length === 7, '7 dias de previsão');
  assert(document.querySelector('#sunLine').hidden === false, 'linha do sol visível');
  assert(document.querySelector('#locationName').textContent.includes('Itatiaiuçu'), 'localização padrão resolvida');
  assert(document.querySelector('#weatherNow').classList.contains('day'), 'classe dia aplicada');

  console.log('Kanban:');
  assert(document.querySelector('#taskTotal').textContent === '0', 'total de tarefas = 0');
  assert(document.querySelectorAll('.col-empty').length === 3, 'estado vazio nas 3 colunas');
  assert(document.querySelector('#syncStatus .sync-label').textContent === 'ao vivo', 'status de sincronização ao vivo');

  console.log('Painel de rede:');
  document.querySelector('#networkBtn').click();

  setTimeout(() => {
    const net = document.querySelector('#netList').innerHTML;
    assert(net.includes('Este dispositivo está usando'), 'painel de rede lista a URL atual');
    assert(net.includes('data:image/png'), 'QR code da URL atual gerado');

    console.log('');
    if (errors.length) {
      console.error('❌ Erros encontrados:');
      for (const e of errors) console.error('  - ' + e);
      process.exit(1);
    }
    console.log('✅ Teste de fumaça passou — página renderiza sem erros.');
    process.exit(0);
  }, 300);
}, 700);
