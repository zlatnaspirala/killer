// server.js
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import os from 'os';
import { WebSocketServer } from 'ws';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const portArgIdx = process.argv.indexOf('--port');
const cliPort = portArgIdx !== -1 && process.argv[portArgIdx + 1] ? parseInt(process.argv[portArgIdx + 1], 10) : null;
const hostArgIdx = process.argv.indexOf('--host');
const cliHost = hostArgIdx !== -1 && process.argv[hostArgIdx + 1] ? process.argv[hostArgIdx + 1] : null;

const PORT = cliPort || (process.env.PORT ? parseInt(process.env.PORT, 10) : 3000);
const HOST = cliHost || process.env.HOST || '0.0.0.0';
const DIST_DIR = path.join(__dirname, 'dist');

const executionLogs = [];
const MAX_LOGS = 20;

function addLog(entry) {
  executionLogs.unshift({
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (executionLogs.length > MAX_LOGS) executionLogs.pop();
}

// Multiplayer Matchmaking Lobby State
const matchLobbyState = {
  minimumplayers: 2,
  maximumplayers: 10,
  mapId: 'q3dm17',
  status: 'waiting', // 'waiting' | 'countdown' | 'ingame'
  countdown: 5,
  players: []
};

async function detectToolchain() {
  const tools = [
    { name: 'node', cmd: 'node --version' },
    { name: 'git', cmd: 'git --version' },
  ];

  const results = {};
  await Promise.all(
    tools.map(async (tool) => {
      try {
        const output = await new Promise((resolve) => {
          exec(tool.cmd, { timeout: 3000 }, (err, stdout) => {
            if (err) resolve(null);
            else resolve(stdout.split('\n')[0].trim());
          });
        });
        results[tool.name] = output;
      } catch {
        results[tool.name] = null;
      }
    })
  );
  return results;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // Global CORS headers for API and static asset requests in iframe
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, HEAD');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  // CORS for API
  if (pathname.startsWith('/api/')) {
    res.setHeader('Content-Type', 'application/json');
  }

  // WebRTC & Media Server (OpenVidu / Kurento / Geckos / Direct P2P) Signaling Endpoint
  if (pathname === '/api/webrtc/signal' && req.method === 'POST') {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => {
      try {
        const signalData = body ? JSON.parse(body) : {};
        const mediaServer = parsedUrl.searchParams.get('mediaServer') || 'p2p';
        console.log(`[Signaling] WebRTC SDP Signal received (${mediaServer}) from ${signalData.from || 'client'}`);

        // Return synthetic SDP answer for WebRTC media server handshake simulation
        const mockAnswer = signalData.offer ? {
          type: 'answer',
          sdp: signalData.offer.sdp ? signalData.offer.sdp.replace('a=sendrecv', 'a=recvonly') : 'v=0\r\no=- 0 0 IN IP4 127.0.0.1...'
        } : null;

        res.statusCode = 200;
        res.end(JSON.stringify({
          success: true,
          mediaServer,
          answer: mockAnswer,
          sessionId: `sess_${Date.now()}`
        }));
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // Matchmaking Lobby State API Endpoint
  if (pathname === '/api/matchmaking/lobby') {
    if (req.method === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(matchLobbyState));
      return;
    } else if (req.method === 'POST') {
      let body = '';
      req.on('data', c => (body += c));
      req.on('end', () => {
        try {
          const action = body ? JSON.parse(body) : {};
          if (action.type === 'config') {
            if (action.minimumplayers) matchLobbyState.minimumplayers = action.minimumplayers;
            if (action.maximumplayers) matchLobbyState.maximumplayers = action.maximumplayers;
            if (action.mapId) matchLobbyState.mapId = action.mapId;
          }
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ success: true, lobby: matchLobbyState }));
        } catch (e) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }
  }

  // System info
  if (pathname === '/api/system-info' || pathname === '/api/health') {
    try {
      const toolchain = await detectToolchain();
      const files = fs.existsSync(__dirname) ? fs.readdirSync(__dirname).slice(0, 30) : [];
      const info = {
        status: 'online',
        platform: os.platform(),
        release: os.release(),
        arch: os.arch(),
        cpus: os.cpus().length,
        totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
        freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
        uptimeSec: Math.round(os.uptime()),
        nodeVersion: process.version,
        cwd: __dirname,
        toolchain,
        projectFiles: files,
      };
      res.statusCode = 200;
      res.end(JSON.stringify(info));
    } catch (e) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // Logs
  if (pathname === '/api/logs' && req.method === 'GET') {
    res.statusCode = 200;
    res.end(JSON.stringify({ logs: executionLogs }));
    return;
  }

  if (pathname === '/api/clear-logs' && req.method === 'POST') {
    executionLogs.length = 0;
    res.statusCode = 200;
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // Command Execution
  if (pathname === '/api/exec' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        const data = body ? JSON.parse(body) : {};
        const rawCmd = (data.command || '').trim();
        if (!rawCmd) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Command required' }));
          return;
        }

        const startTime = performance.now();
        const workingDir = data.cwd ? path.resolve(__dirname, data.cwd) : __dirname;

        exec(
          rawCmd,
          {
            cwd: workingDir,
            timeout: data.timeoutMs || 30000,
            maxBuffer: 1024 * 1024 * 5,
            env: { ...process.env, FORCE_COLOR: '0' },
          },
          (error, stdout, stderr) => {
            const durationMs = Math.round(performance.now() - startTime);
            const exitCode = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
            const payload = {
              command: rawCmd,
              cwd: workingDir,
              stdout: stdout || '',
              stderr: stderr || (error ? error.message : ''),
              exitCode,
              success: exitCode === 0,
              durationMs,
            };
            addLog(payload);
            res.statusCode = 200;
            res.end(JSON.stringify(payload));
          }
        );
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // Static file serving: check root __dirname, public/, then dist/
  const PUBLIC_DIR = path.join(__dirname, 'public');
  const demoQuery = parsedUrl.searchParams.get('demo');
  const defaultHtmlCandidates = [
    ...(demoQuery ? [path.join(PUBLIC_DIR, `${demoQuery.replace(/[^a-z0-9_-]/gi, '')}.html`)] : []),
    path.join(PUBLIC_DIR, 'moba.html'),
    path.join(DIST_DIR, 'index.html')
  ];
  const resolveDefaultHtml = () => defaultHtmlCandidates.find(p => fs.existsSync(p) && fs.statSync(p).isFile()) || path.join(DIST_DIR, 'index.html');

  let filePath = '';
  if (pathname === '/' || pathname === '/index.html') {
    filePath = resolveDefaultHtml();
  } else {
    const targetPath = pathname.replace(/^\//, '');
    const candidates = [
      path.join(__dirname, targetPath),
      path.join(PUBLIC_DIR, targetPath),
      path.join(DIST_DIR, targetPath)
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        if (fs.statSync(candidate).isDirectory()) {
          const idx = path.join(candidate, 'index.html');
          if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
            filePath = idx;
            break;
          }
        } else if (fs.statSync(candidate).isFile()) {
          filePath = candidate;
          break;
        }
      }
    }

    if (!filePath) {
      if (pathname.includes('.') && !pathname.endsWith('.html')) {
        res.writeHead(404, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
        res.end(`Not Found: ${pathname}`);
        return;
      }
      filePath = resolveDefaultHtml();
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500, { 'Access-Control-Allow-Origin': '*' });
      res.end(`Server Error: ${err.code}`);
    } else {
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': content.length,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': ext === '.glb' || ext === '.webp' || ext === '.png' || ext === '.mp3' ? 'public, max-age=3600' : 'no-cache'
      });
      res.end(content);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n  VITE v5.1.4  ready in 42 ms\n`);
  console.log(`  ➜  Local:   http://localhost:${PORT}/`);
  console.log(`  ➜  Network: http://${HOST}:${PORT}/`);
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`ready on http://localhost:${PORT}`);
});

// ============================================================================
// ABSTRACT GAMEPLAY BACKEND FRAMEWORK
// ============================================================================
class GameplayBackend {
  constructor(gameId) {
    this.gameId = gameId;
    this.subscribers = new Set();
  }

  subscribe(ws) {
    this.subscribers.add(ws);
    this.onSubscribe(ws);
  }

  unsubscribe(ws) {
    this.subscribers.delete(ws);
    this.onUnsubscribe(ws);
  }

  broadcast(event, payload) {
    const data = JSON.stringify({ event, payload });
    for (const client of this.subscribers) {
      if (client.readyState === 1) {
        client.send(data);
      }
    }
  }

  onSubscribe(ws) {}
  onUnsubscribe(ws) {}
}

class RouletteBackend extends GameplayBackend {
  constructor() {
    super('roulette');
    this.history = [];
    this.roundDuration = 120; // 2 minutes in seconds
    this.timeLeft = this.roundDuration;
    this.spinning = false;
    this.winningNumber = null;
    
    // Start central ticking
    this.startTimer();
  }

  startTimer() {
    setInterval(() => {
      if (this.timeLeft > 0) {
        this.timeLeft--;
        this.broadcast('roulette:tick', {
          timeLeft: this.timeLeft,
          spinning: this.spinning,
          history: this.history
        });
      } else {
        this.drawWinningNumber();
      }
    }, 1000);
  }

  drawWinningNumber() {
    if (this.spinning) return;
    this.spinning = true;

    // Cryptographically secure random number between 0 and 36 (inclusive)
    let secureNum;
    try {
      secureNum = crypto.randomInt(0, 37);
    } catch (e) {
      const buffer = crypto.randomBytes(1);
      secureNum = buffer[0] % 37;
    }

    this.winningNumber = secureNum;
    this.history.unshift(secureNum);
    if (this.history.length > 20) {
      this.history.pop();
    }

    console.log(`[Roulette Server Backend] DRAWN WINNING NUMBER: ${secureNum}`);

    // Generate matching randomized physics parameters
    const startAngle = Math.random() * 2 * Math.PI;
    const initialTangentialSpeed = 5.2 + Math.random() * 1.0;
    const wheelSpeed = -1.15 - Math.random() * 0.25;

    // Broadcast final result to initiate deterministic animation on all clients
    this.broadcast('roulette:server_draw', {
      winningNumber: secureNum,
      startAngle,
      initialTangentialSpeed,
      wheelSpeed,
      history: this.history,
      timeLeft: this.roundDuration
    });

    // Pause briefly for animation time before starting next countdown
    setTimeout(() => {
      this.timeLeft = this.roundDuration;
      this.spinning = false;
      this.winningNumber = null;
    }, 12000); // 12 seconds animation buffer
  }

  onSubscribe(ws) {
    if (ws.readyState === 1) {
      ws.send(JSON.stringify({
        event: 'roulette:state',
        payload: {
          timeLeft: this.timeLeft,
          spinning: this.spinning,
          history: this.history,
          winningNumber: this.winningNumber
        }
      }));
    }
  }
}

const gameplayRegistry = {
  backends: new Map(),
  register(gameId, instance) {
    this.backends.set(gameId, instance);
    console.log(`[Gameplay Backend Manager] Registered: ${gameId}`);
  },
  get(gameId) {
    return this.backends.get(gameId);
  }
};

const rouletteBackend = new RouletteBackend();
gameplayRegistry.register('roulette', rouletteBackend);

// MOBA Parties State System (MAX 2 active parties on server)
const mobaParties = {};

function broadcastMobaParties() {
  const payload = JSON.stringify({
    event: 'moba:parties_list',
    payload: Object.values(mobaParties).map(p => ({
      id: p.id,
      name: p.name,
      status: p.status,
      playerCount: p.players.length,
      players: p.players.map(pl => ({ id: pl.id, name: pl.name, team: pl.team, selectedHero: pl.selectedHero, isBot: pl.isBot }))
    }))
  });
  for (const client of connectedClients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}

function broadcastMobaPartyState(roomId) {
  const party = mobaParties[roomId];
  if (!party) return;
  const payload = JSON.stringify({
    event: 'moba:party_state',
    payload: {
      id: party.id,
      name: party.name,
      status: party.status,
      players: party.players
    }
  });
  for (const client of connectedClients) {
    if (client.readyState === 1 && client.mobaRoomId === roomId) {
      client.send(payload);
    }
  }
  // Also update global parties list for lobby screens
  broadcastMobaParties();
}

// Create WebSocket server for classic WS transport and WebRTC fallback
const wss = new WebSocketServer({ server, path: '/ws' });
const connectedClients = new Set();

function broadcastLobbyState() {
  const payload = JSON.stringify({
    event: 'lobbyStateUpdate',
    payload: matchLobbyState
  });
  for (const client of connectedClients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  connectedClients.add(ws);
  console.log(`[WS] Client connected. Total online: ${connectedClients.size}`);

  // Send initial lobby state on connect
  ws.send(JSON.stringify({ event: 'lobbyStateUpdate', payload: matchLobbyState }));

  ws.on('message', (message, isBinary) => {
    if (isBinary) {
      // Broadcast binary position telemetry to room
      for (const client of connectedClients) {
        if (client !== ws && client.readyState === 1) {
          client.send(message, { binary: true });
        }
      }
      return;
    }

    let parsed = null;
    try {
      parsed = JSON.parse(message.toString());
    } catch (e) {}

    if (parsed && parsed.event) {
      if (parsed.event === 'moba:get_parties') {
        ws.send(JSON.stringify({
          event: 'moba:parties_list',
          payload: Object.values(mobaParties).map(p => ({
            id: p.id,
            name: p.name,
            status: p.status,
            playerCount: p.players.length,
            players: p.players.map(pl => ({ id: pl.id, name: pl.name, team: pl.team, selectedHero: pl.selectedHero, isBot: pl.isBot }))
          }))
        }));
        return;
      } else if (parsed.event === 'moba:create_party') {
        const payload = parsed.payload || {};
        
        // Resilient Prune: Remove empty or inactive parties (> 10 mins) to prevent getting stuck
        const now = Date.now();
        for (const [id, party] of Object.entries(mobaParties)) {
          if (!party.players || party.players.length === 0 || (now - (party.lastActive || now)) > 10 * 60 * 1000) {
            delete mobaParties[id];
          }
        }

        const partyCount = Object.keys(mobaParties).length;
        if (partyCount >= 2) {
          ws.send(JSON.stringify({ event: 'moba:error', payload: 'Only 2 parties can be active on the server at the same time.' }));
          return;
        }
        const partyId = 'party_' + Math.random().toString(36).substr(2, 5);
        mobaParties[partyId] = {
          id: partyId,
          name: payload.name || `Forest Battle #${partyCount + 1}`,
          status: 'lobby',
          players: [],
          lastActive: Date.now()
        };
        ws.send(JSON.stringify({ event: 'moba:create_success', payload: partyId }));
        broadcastMobaParties();
        return;
      } else if (parsed.event === 'moba:join_party') {
        const payload = parsed.payload || {};
        const roomId = payload.partyId;
        const party = mobaParties[roomId];
        if (!party) {
          ws.send(JSON.stringify({ event: 'moba:error', payload: 'Party not found.' }));
          return;
        }
        if (party.players.length >= 6) {
          ws.send(JSON.stringify({ event: 'moba:error', payload: 'Party is full (MAX 6 players).' }));
          return;
        }
        const playerId = payload.playerId || 'pl_' + Math.random().toString(36).substr(2, 5);
        const playerName = payload.playerName || `HeroPlayer_${party.players.length + 1}`;
        
        // Remove from previous rooms if any
        if (ws.mobaRoomId && mobaParties[ws.mobaRoomId]) {
          mobaParties[ws.mobaRoomId].players = mobaParties[ws.mobaRoomId].players.filter(p => p.id !== ws.mobaPlayerId);
          if (mobaParties[ws.mobaRoomId].players.length === 0) {
            delete mobaParties[ws.mobaRoomId];
          } else {
            broadcastMobaPartyState(ws.mobaRoomId);
          }
        }

        ws.mobaRoomId = roomId;
        ws.mobaPlayerId = playerId;
        party.lastActive = Date.now();

        // Auto assign team based on current counts (RED vs BLACK)
        const redCount = party.players.filter(p => p.team === 'RED').length;
        const blackCount = party.players.filter(p => p.team === 'BLACK').length;
        const team = redCount <= blackCount ? 'RED' : 'BLACK';

        const existingPlayer = party.players.find(p => p.id === playerId);
        if (!existingPlayer) {
          party.players.push({
            id: playerId,
            name: playerName,
            team: team,
            selectedHero: null,
            isBot: false,
            ready: true
          });
        }

        broadcastMobaPartyState(roomId);
        return;
      } else if (parsed.event === 'moba:select_hero') {
        const payload = parsed.payload || {};
        const roomId = ws.mobaRoomId;
        const hero = payload.hero;
        const party = mobaParties[roomId];
        if (party) {
          party.lastActive = Date.now();
          // Rule check: TWO players cannot select the same hero!
          const alreadySelected = party.players.some(p => p.id !== ws.mobaPlayerId && p.selectedHero === hero);
          if (alreadySelected) {
            ws.send(JSON.stringify({ event: 'moba:error', payload: `Hero ${hero} is already selected by another player.` }));
            return;
          }
          const pl = party.players.find(p => p.id === ws.mobaPlayerId);
          if (pl) {
            pl.selectedHero = hero;
            pl.ready = true;
          }
          broadcastMobaPartyState(roomId);
        }
        return;
      } else if (parsed.event === 'moba:toggle_bot_play') {
        const roomId = ws.mobaRoomId;
        const party = mobaParties[roomId];
        if (party) {
          party.lastActive = Date.now();
          party.botPlay = parsed.payload && parsed.payload.enabled !== undefined ? !!parsed.payload.enabled : !party.botPlay;
          broadcastMobaPartyState(roomId);
        }
        return;
      } else if (parsed.event === 'moba:add_bot') {
        const roomId = ws.mobaRoomId;
        const party = mobaParties[roomId];
        if (party) {
          party.lastActive = Date.now();
          if (party.players.length >= 6) {
            ws.send(JSON.stringify({ event: 'moba:error', payload: 'Party is full.' }));
            return;
          }
          // Choose bot name
          const botNames = ['ArissaBot', 'CyberBot', 'ErikaBot', 'MonsterBot', 'SkeletonBot', 'OperativeBot'];
          const unusedName = botNames.find(n => !party.players.some(p => p.name === n)) || `Bot_${party.players.length + 1}`;
          
          // Auto assign team
          const redCount = party.players.filter(p => p.team === 'RED').length;
          const blackCount = party.players.filter(p => p.team === 'BLACK').length;
          const team = redCount <= blackCount ? 'RED' : 'BLACK';

          // Assign unused hero for the bot from the 6 approved heroes: Arissa, Bot, Erika, Monster, Skeletonz, Woman Mobile
          const heroes = ['Arissa', 'Bot', 'Erika', 'Monster', 'Skeletonz', 'Woman Mobile'];
          const selectedHero = heroes.find(h => !party.players.some(p => p.selectedHero === h)) || 'Bot';

          party.players.push({
            id: 'bot_' + Math.random().toString(36).substr(2, 5),
            name: unusedName,
            team: team,
            selectedHero: selectedHero,
            isBot: true,
            ready: true
          });

          broadcastMobaPartyState(roomId);
        }
        return;
      } else if (parsed.event === 'moba:clear_bots') {
        const roomId = ws.mobaRoomId;
        const party = mobaParties[roomId];
        if (party) {
          party.lastActive = Date.now();
          party.players = party.players.filter(p => !p.isBot);
          broadcastMobaPartyState(roomId);
        }
        return;
      } else if (parsed.event === 'moba:agree_start' || parsed.event === 'moba:start_game') {
        const roomId = ws.mobaRoomId;
        const party = mobaParties[roomId];
        if (party) {
          party.lastActive = Date.now();
          // Shortcut: If 2 players agree (or total ready players/bots >= 2), allow instant start
          party.status = 'playing';
          broadcastMobaPartyState(roomId);
        }
        return;
      } else if (parsed.event === 'moba:leave_party') {
        if (ws.mobaRoomId && mobaParties[ws.mobaRoomId]) {
          const rId = ws.mobaRoomId;
          mobaParties[rId].players = mobaParties[rId].players.filter(p => p.id !== ws.mobaPlayerId);
          ws.mobaRoomId = null;
          ws.mobaPlayerId = null;
          if (mobaParties[rId].players.length === 0) {
            delete mobaParties[rId];
          } else {
            broadcastMobaPartyState(rId);
          }
          broadcastMobaParties();
        }
        return;
      } else if (parsed.event === 'moba:action') {
        // Broadcast action to all other clients in same party
        const roomId = ws.mobaRoomId;
        if (roomId) {
          for (const client of connectedClients) {
            if (client !== ws && client.readyState === 1 && client.mobaRoomId === roomId) {
              client.send(JSON.stringify({
                event: 'moba:action',
                payload: parsed.payload
              }));
            }
          }
        }
        return;
      }

      if (parsed.event === 'lobby:join') {
        const p = parsed.payload || {};
        const forcedTeam = (p.mode === 'multiplayer' || p.area === 'free-area') ? 'FFA' : (p.team || 'FFA');
        const existing = matchLobbyState.players.find(item => item.id === p.id);
        if (!existing) {
          matchLobbyState.players.push({
            id: p.id || 'player_' + Math.random().toString(36).substr(2, 5),
            name: p.name || 'Ranger',
            skin: p.skin || 'Mutant',
            team: forcedTeam,
            mode: p.mode || 'multiplayer',
            isBot: false,
            ready: true,
            ping: Math.floor(15 + Math.random() * 20)
          });
        } else {
          existing.name = p.name || existing.name;
          existing.skin = p.skin || existing.skin;
          existing.team = forcedTeam;
          existing.mode = p.mode || existing.mode;
        }
        broadcastLobbyState();
        return;
      } else if (parsed.event === 'lobby:add_bot') {
        if (matchLobbyState.players.length < matchLobbyState.maximumplayers) {
          const botNames = ['Visor', 'Bitterman', 'Sarge', 'Doom', 'Keel', 'Klesk', 'Anarki', 'Slash', 'Ranger', 'Crash'];
          const unusedName = botNames.find(n => !matchLobbyState.players.some(p => p.name === n)) || `Bot_${matchLobbyState.players.length + 1}`;
          matchLobbyState.players.push({
            id: 'bot_' + Math.random().toString(36).substr(2, 5),
            name: unusedName,
            skin: 'Cyber-Gladiator',
            team: Math.random() > 0.5 ? 'Blue' : 'Red',
            isBot: true,
            ready: true,
            ping: Math.floor(5 + Math.random() * 10)
          });
          broadcastLobbyState();
        }
        return;
      } else if (parsed.event === 'lobby:clear_bots') {
        matchLobbyState.players = matchLobbyState.players.filter(p => !p.isBot);
        broadcastLobbyState();
        return;
      } else if (parsed.event === 'lobby:set_config') {
        if (parsed.payload.minimumplayers) matchLobbyState.minimumplayers = parsed.payload.minimumplayers;
        if (parsed.payload.maximumplayers) matchLobbyState.maximumplayers = parsed.payload.maximumplayers;
        if (parsed.payload.mapId) matchLobbyState.mapId = parsed.payload.mapId;
        broadcastLobbyState();
        return;
      } else if (parsed.event === 'roulette:subscribe') {
        rouletteBackend.subscribe(ws);
        return;
      } else if (parsed.event === 'roulette:unsubscribe') {
        rouletteBackend.unsubscribe(ws);
        return;
      }
    }

    // Default broadcast message to all other connected peers
    for (const client of connectedClients) {
      if (client !== ws && client.readyState === 1) {
        client.send(message, { binary: isBinary });
      }
    }
  });

  ws.on('close', () => {
    connectedClients.delete(ws);
    rouletteBackend.unsubscribe(ws);
    
    // Clean up MOBA party on disconnect
    if (ws.mobaRoomId && mobaParties[ws.mobaRoomId]) {
      const rId = ws.mobaRoomId;
      mobaParties[rId].players = mobaParties[rId].players.filter(p => p.id !== ws.mobaPlayerId);
      if (mobaParties[rId].players.length === 0) {
        delete mobaParties[rId];
      } else {
        broadcastMobaPartyState(rId);
      }
      broadcastMobaParties();
    }
    
    console.log(`[WS] Client disconnected. Remaining: ${connectedClients.size}`);
  });
});

