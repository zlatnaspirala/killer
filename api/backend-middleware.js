// api/backend-middleware.js
import { exec, spawn } from 'child_process';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { WebSocketServer } from 'ws';

const executionLogs = [];
const MAX_LOGS = 100;

// Multiplayer Matchmaking Lobby State
const matchLobbyState = {
  minimumplayers: 2,
  maximumplayers: 10,
  mapId: 'q3dm17',
  status: 'waiting',
  countdown: 5,
  players: []
};

function addLog(entry) {
  executionLogs.unshift({
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (executionLogs.length > MAX_LOGS) {
    executionLogs.pop();
  }
}

// Check which runtime tools are installed
async function detectToolchain() {
  const tools = [
    { name: 'node', cmd: 'node --version' },
    { name: 'git', cmd: 'git --version' },
  ];

  const results = {};
  await Promise.all(
    tools.map(async (tool) => {
      try {
        const output = await new Promise((resolve, reject) => {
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

export function backendApiPlugin() {
  let wss = null;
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

  return {
    name: 'backend-api-plugin',
    configureServer(server) {
      if (server.httpServer && !wss) {
        wss = new WebSocketServer({ server: server.httpServer, path: '/ws' });
        wss.on('connection', (ws) => {
          connectedClients.add(ws);
          console.log(`[WS DevServer] Client connected. Total online: ${connectedClients.size}`);

          ws.send(JSON.stringify({ event: 'lobbyStateUpdate', payload: matchLobbyState }));

          ws.on('message', (message, isBinary) => {
            if (isBinary) {
              for (const client of connectedClients) {
                if (client !== ws && client.readyState === 1) {
                  client.send(message, { binary: true });
                }
              }
              return;
            }

            let parsed = null;
            try { parsed = JSON.parse(message.toString()); } catch (e) {}

            if (parsed && parsed.event) {
              if (parsed.event === 'ping') {
                ws.send(JSON.stringify({ event: 'pong', timestamp: parsed.payload?.timestamp || performance.now() }));
                return;
              }
              if (parsed.event === 'lobby:join') {
                const p = parsed.payload || {};
                const existing = matchLobbyState.players.find(item => item.id === p.id);
                if (!existing) {
                  matchLobbyState.players.push({
                    id: p.id || 'player_' + Math.random().toString(36).substr(2, 5),
                    name: p.name || 'Ranger',
                    skin: p.skin || 'Phantam',
                    team: p.team || 'Red',
                    isBot: false,
                    ready: true,
                    ping: Math.floor(15 + Math.random() * 20)
                  });
                } else {
                  existing.name = p.name || existing.name;
                  existing.skin = p.skin || existing.skin;
                  existing.team = p.team || existing.team;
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
              }
            }

            for (const client of connectedClients) {
              if (client !== ws && client.readyState === 1) {
                client.send(message, { binary: isBinary });
              }
            }
          });

          ws.on('close', () => {
            connectedClients.delete(ws);
            console.log(`[WS DevServer] Client disconnected. Remaining: ${connectedClients.size}`);
          });
        });
      }

      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const pathname = url.pathname;

        // CORS and JSON Headers for API routes
        if (pathname.startsWith('/api/')) {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

          if (req.method === 'OPTIONS') {
            res.statusCode = 204;
            res.end();
            return;
          }
        }

        // WebRTC & Media Server Signaling Endpoint
        if (pathname === '/api/webrtc/signal' && req.method === 'POST') {
          let body = '';
          req.on('data', c => (body += c));
          req.on('end', () => {
            try {
              const signalData = body ? JSON.parse(body) : {};
              const mediaServer = url.searchParams.get('mediaServer') || 'p2p';
              console.log(`[Signaling Dev] WebRTC SDP Signal (${mediaServer})`);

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
                res.end(JSON.stringify({ success: true, lobby: matchLobbyState }));
              } catch (e) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: e.message }));
              }
            });
            return;
          }
        }

        // 1. GET /api/health or /api/system-info
        if (pathname === '/api/system-info' || pathname === '/api/health') {
          try {
            const toolchain = await detectToolchain();
            const projectRoot = process.cwd();
            const files = fs.existsSync(projectRoot) ? fs.readdirSync(projectRoot).slice(0, 30) : [];

            const sysInfo = {
              status: 'online',
              platform: os.platform(),
              release: os.release(),
              arch: os.arch(),
              cpus: os.cpus().length,
              totalMemoryMb: Math.round(os.totalmem() / 1024 / 1024),
              freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
              uptimeSec: Math.round(os.uptime()),
              nodeVersion: process.version,
              cwd: projectRoot,
              toolchain,
              projectFiles: files,
            };

            res.statusCode = 200;
            res.end(JSON.stringify(sysInfo));
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }

        // 2. GET /api/logs
        if (pathname === '/api/logs' && req.method === 'GET') {
          res.statusCode = 200;
          res.end(JSON.stringify({ logs: executionLogs }));
          return;
        }

        // 3. POST /api/clear-logs
        if (pathname === '/api/clear-logs' && req.method === 'POST') {
          executionLogs.length = 0;
          res.statusCode = 200;
          res.end(JSON.stringify({ success: true }));
          return;
        }

        // 4. POST /api/exec (Command Execution Endpoint)
        if (pathname === '/api/exec' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });

          req.on('end', async () => {
            try {
              const data = body ? JSON.parse(body) : {};
              const rawCommand = (data.command || '').trim();

              if (!rawCommand) {
                res.statusCode = 400;
                res.end(JSON.stringify({ error: 'Command string is required' }));
                return;
              }

              const startTime = performance.now();
              const workingDir = data.cwd ? path.resolve(process.cwd(), data.cwd) : process.cwd();

              exec(
                rawCommand,
                {
                  cwd: workingDir,
                  timeout: data.timeoutMs || 30000,
                  maxBuffer: 1024 * 1024 * 5, // 5MB buffer
                  env: { ...process.env, FORCE_COLOR: '0' },
                },
                (error, stdout, stderr) => {
                  const durationMs = Math.round(performance.now() - startTime);
                  const exitCode = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
                  const responsePayload = {
                    command: rawCommand,
                    cwd: workingDir,
                    stdout: stdout || '',
                    stderr: stderr || (error ? error.message : ''),
                    exitCode,
                    success: exitCode === 0,
                    durationMs,
                  };

                  addLog(responsePayload);

                  res.statusCode = 200;
                  res.end(JSON.stringify(responsePayload));
                }
              );
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: 'Failed to parse JSON body or execute: ' + err.message }));
            }
          });
          return;
        }

        next();
      });
    },
  };
}
