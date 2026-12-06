'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const pkg = require('./package.json');

/** Versão usada para cache-busting (styles.css?v=1.1.0) — bump ao mudar a UI. */
const VERSION = pkg.version;

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const DUE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

/* ------------------------------------------------------------------ */
/* Persistência (JSON em data/tasks.json)                              */
/* ------------------------------------------------------------------ */
let tasks = [];

function loadTasks() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        tasks = parsed.filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string');
        console.log(`[data] ${tasks.length} tarefa(s) carregada(s).`);
        return;
      }
      throw new Error('formato inválido (esperado array)');
    }
  } catch (err) {
    console.error(`[data] Falha ao ler tasks.json (${err.message}) — mantendo backup.`);
    try {
      fs.copyFileSync(DATA_FILE, `${DATA_FILE}.bak-${Date.now()}`);
    } catch {}
  }
  tasks = [];
}

function saveTasks() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(tasks, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error('[data] Falha ao salvar tasks.json:', err.message);
  }
}

function byOrder(a, b) {
  return (a.order ?? 0) - (b.order ?? 0) || String(a.createdAt).localeCompare(String(b.createdAt));
}

function tasksIn(status) {
  return tasks.filter((t) => t.status === status).sort(byOrder);
}

function nextOrder(status) {
  const list = tasksIn(status);
  return list.length ? list[list.length - 1].order + 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Server-Sent Events (sincronização em tempo real entre dispositivos) */
/* ------------------------------------------------------------------ */
const clients = new Set();

function broadcast() {
  const msg = `data: ${JSON.stringify(tasks)}\n\n`;
  for (const res of clients) {
    try {
      res.write(msg);
    } catch {
      clients.delete(res);
    }
  }
}

app.get('/api/tasks/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  res.write(`data: ${JSON.stringify(tasks)}\n\n`);
  clients.add(res);
  const ping = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {}
  }, 25000);
  req.on('close', () => {
    clearInterval(ping);
    clients.delete(res);
  });
});

/* ------------------------------------------------------------------ */
/* API de tarefas                                                      */
/* ------------------------------------------------------------------ */
function sanitizeString(value, max) {
  return String(value ?? '')
    .trim()
    .slice(0, max);
}

app.get('/api/tasks', (req, res) => {
  res.json(tasks);
});

app.post('/api/tasks', (req, res) => {
  const b = req.body || {};
  const title = sanitizeString(b.title, 120);
  if (!title) return res.status(400).json({ error: 'O título é obrigatório.' });

  const status = STATUSES.includes(b.status) ? b.status : 'todo';
  const task = {
    id: crypto.randomUUID(),
    title,
    description: sanitizeString(b.description, 2000),
    priority: PRIORITIES.includes(b.priority) ? b.priority : 'medium',
    status,
    dueDate: DUE_DATE_RE.test(String(b.dueDate || '')) ? b.dueDate : null,
    order: nextOrder(status),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  tasks.push(task);
  saveTasks();
  broadcast();
  res.status(201).json(task);
});

app.patch('/api/tasks/:id', (req, res) => {
  const task = tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Tarefa não encontrada.' });

  const b = req.body || {};
  let moved = false;

  if (b.title !== undefined) {
    const title = sanitizeString(b.title, 120);
    if (!title) return res.status(400).json({ error: 'O título é obrigatório.' });
    task.title = title;
  }
  if (b.description !== undefined) task.description = sanitizeString(b.description, 2000);
  if (b.priority !== undefined && PRIORITIES.includes(b.priority)) task.priority = b.priority;
  if (b.dueDate !== undefined) {
    task.dueDate = DUE_DATE_RE.test(String(b.dueDate || '')) ? b.dueDate : null;
  }
  const targetStatus = b.status !== undefined && STATUSES.includes(b.status) ? b.status : null;
  const wantMove = !!targetStatus && (targetStatus !== task.status || Number.isInteger(b.index));
  if (wantMove) {
    const targetList = tasksIn(targetStatus).filter((t) => t.id !== task.id);
    let index = Number.isInteger(b.index) ? b.index : targetList.length;
    index = Math.max(0, Math.min(index, targetList.length));
    targetList.splice(index, 0, task);
    task.status = targetStatus;
    targetList.forEach((t, i) => {
      t.order = i;
    });
    moved = true;
  }

  task.updatedAt = new Date().toISOString();
  if (!moved && task.status) {
    // Mantém a ordenação coesa mesmo em edições simples.
    tasksIn(task.status).forEach((t, i) => {
      t.order = i;
    });
  }

  saveTasks();
  broadcast();
  res.json(task);
});

app.delete('/api/tasks/:id', (req, res) => {
  const before = tasks.length;
  tasks = tasks.filter((t) => t.id !== req.params.id);
  if (tasks.length === before) return res.status(404).json({ error: 'Tarefa não encontrada.' });
  for (const status of STATUSES) {
    tasksIn(status).forEach((t, i) => {
      t.order = i;
    });
  }
  saveTasks();
  broadcast();
  res.status(204).end();
});

/* ------------------------------------------------------------------ */
/* Endereço de rede local + QR code (acesso de outros dispositivos)    */
/* ------------------------------------------------------------------ */
function lanAddresses() {
  const found = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const it of ifaces[name] || []) {
      const family = it.family === 'IPv4' || it.family === 4;
      if (family && !it.internal) {
        found.push({ iface: name, address: it.address, url: `http://${it.address}:${PORT}` });
      }
    }
  }
  return found;
}

app.get('/api/qr', async (req, res) => {
  const url = String(req.query.url || '');
  if (!/^https?:\/\/\S+$/i.test(url) || url.length > 300) {
    return res.status(400).json({ error: 'URL inválida.' });
  }
  try {
    const dataUrl = await QRCode.toDataURL(url, { width: 240, margin: 1 });
    res.json({ qr: dataUrl });
  } catch {
    res.status(500).json({ error: 'Falha ao gerar QR code.' });
  }
});

app.get('/api/network', async (req, res) => {
  const urls = lanAddresses();
  const qr = {};
  for (const entry of urls) {
    try {
      qr[entry.url] = await QRCode.toDataURL(entry.url, { width: 240, margin: 1 });
    } catch {}
  }
  res.json({ port: PORT, urls, qr });
});

/* ------------------------------------------------------------------ */
/* HTML dinâmico (carimbo de versão p/ cache-busting) + estáticos      */
/* ------------------------------------------------------------------ */
const INDEX_FILE = path.join(__dirname, 'public', 'index.html');

function renderIndex() {
  return fs.readFileSync(INDEX_FILE, 'utf8').replaceAll('{{V}}', VERSION);
}

app.get(['/', '/index.html'], (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.type('html').send(renderIndex());
});

app.use(
  express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store');
      } else {
        // Revalida sempre (ETag); o index.html já referencia ?v=<versão>.
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      }
    },
  })
);

app.use((req, res) => {
  res.status(404).json({ error: 'Não encontrado.' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido no corpo da requisição.' });
  }
  console.error('[server] Erro inesperado:', err);
  res.status(500).json({ error: 'Erro interno no servidor.' });
});

/* ------------------------------------------------------------------ */
loadTasks();

const server = app.listen(PORT, HOST, () => {
  const addrs = lanAddresses();
  console.log('──────────────────────────────────────────────');
  console.log('  📊 Dashboard rodando');
  console.log(`  • Local:    http://localhost:${PORT}`);
  for (const a of addrs) {
    console.log(`  • Rede:     ${a.url}   (${a.iface})`);
  }
  if (!addrs.length) {
    console.log('  • Rede:     nenhum endereço IPv4 detectado');
  }
  console.log('  • Abra um desses endereços em outro dispositivo');
  console.log('    na mesma rede Wi-Fi para gerenciar tarefas.');
  console.log('──────────────────────────────────────────────');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[server] A porta ${PORT} já está em uso. Defina outra com PORT=xxxx npm start`);
    process.exit(1);
  }
  throw err;
});
