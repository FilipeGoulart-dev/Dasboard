# 📊 Dasboard

Dashboard completo com **relógio estilo flip**, **clima detalhado** e **quadro de tarefas Kanban** sincronizado em tempo real entre dispositivos da mesma rede — com tema **e-ink colorido** (papel off-white, tinta preta e cores foscas de impressão).

## ✨ Recursos

- **🕐 Relógio flip** — animação clássica de painel dividido, com horas, minutos, segundos, data por extenso e fuso horário.
- **🌤️ Clima em um só quadro** (via [Open-Meteo](https://open-meteo.com/) — grátis, sem chave de API):
  - **Agora**: temperatura, sensação, condição, umidade, vento e chuva;
  - **previsão simples de 5 dias** logo abaixo (dia, ícone, mín/máx);
  - busca de cidade, botão de **minha localização** e atualização automática a cada 10 min.
- **📋 Kanban de tarefas** — colunas *A Fazer*, *Em Andamento* e *Concluído*:
  - criar, editar, excluir, **arrastar e soltar** (desktop) ou mover com botões ◀ ▶ (celular);
  - prioridade, descrição, prazo (com aviso de atraso) e filtro de busca;
  - **sincronização em tempo real** (Server-Sent Events): o que muda num dispositivo aparece no outro na hora.
- **📱 Acesso pela rede local** — o servidor publica endereços `http://IP-da-máquina:3000` e **QR codes** para abrir o dashboard em qualquer aparelho da mesma rede Wi-Fi.

## 🚀 Como rodar

```bash
npm install
npm start
```

O console mostra os endereços disponíveis (local e de rede). Porta padrão: **3000** (mude com `PORT=8080 npm start`).

### Testes

```bash
npm test
```

Teste de fumaça com jsdom: carrega a página inteira com mocks de rede e valida relógio, clima, kanban e painel de rede renderizando sem erros.

### Adicionar tarefas de outro dispositivo

1. Abra o dashboard no computador e clique em **📱 Acesso na rede**.
2. Escaneie o **QR code** com o celular (mesma rede Wi-Fi) ou digite o endereço `http://IP:3000`.
3. As tarefas ficam salvas em `data/tasks.json` e sincronizam em tempo real em todos os aparelhos.

## 🛠 Tecnologias

- Node.js + Express (API REST + SSE + arquivos estáticos)
- HTML/CSS/JS puro (sem build)
- Fontes **auto-hospedadas** (Archivo Black + Inter em `public/fonts` — sem Google Fonts, funciona no preview e offline)
- Open-Meteo (clima e geocodificação)
- `qrcode` (QR codes de acesso)

## 📁 Estrutura

```
├── server.js          # servidor, API de tarefas, SSE, QR de rede
├── public/
│   ├── index.html     # layout do dashboard
│   ├── styles.css     # tema escuro, relógio flip, kanban
│   └── app.js         # relógio, clima, kanban, painel de rede
└── data/tasks.json    # persistência das tarefas (criado em runtime)
```
