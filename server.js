#!/usr/bin/env node
/**
 * Clawd Face Display Server
 * 
 * Serves the face UI and provides an API for state updates.
 * Auto-sleeps after 60s of inactivity.
 * 
 * Usage: node server.js [port]
 * Default port: 8888
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.argv[2]) || 8888;
const FACE_DIR = __dirname;

// Current state
let state = {
  face: 'sleeping',
  status: 'SLEEPING',
  task: null,
  time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  weather: null,
  nextEvent: null,
  lastUpdate: Date.now(),
  uptime: Date.now()
};

// Auto-update time every minute
setInterval(() => {
  state.time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}, 10000);

// Auto-sleep after 60s of no face updates
setInterval(() => {
  if (Date.now() - state.lastUpdate > 60000 && state.face !== 'sleeping') {
    state.face = 'sleeping';
    state.status = 'SLEEPING';
    state.task = null;
  }
}, 5000);

// MIME types
const mimeTypes = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

// Serve static files
function serveStatic(res, filePath) {
  const ext = path.extname(filePath);
  const contentType = mimeTypes[ext] || 'application/octet-stream';
  
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

// Parse JSON body
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

// HTTP server
const server = http.createServer(async (req, res) => {
  // CORS headers for local dev
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }
  
  const url = new URL(req.url, `http://localhost:${PORT}`);
  
  // API endpoints
  if (url.pathname === '/api/state') {
    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(state));
      return;
    }
    
    if (req.method === 'POST') {
      try {
        const body = await parseBody(req);
        
        // Update state fields
        if (body.face) state.face = body.face;
        if (body.status) state.status = body.status;
        if (body.task !== undefined) state.task = body.task;
        if (body.weather !== undefined) state.weather = body.weather;
        if (body.nextEvent !== undefined) state.nextEvent = body.nextEvent;
        
        // Mark as updated (resets auto-sleep timer)
        if (body.face || body.status || body.task) {
          state.lastUpdate = Date.now();
        }
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, state }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
      return;
    }
  }
  
  // Shortcut endpoints for quick updates
  if (url.pathname === '/api/thinking' && req.method === 'POST') {
    const body = await parseBody(req);
    state.face = 'thinking';
    state.status = 'THINKING...';
    state.task = body.task || null;
    state.lastUpdate = Date.now();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  
  if (url.pathname === '/api/done' && req.method === 'POST') {
    const body = await parseBody(req);
    state.face = body.happy ? 'happy' : 'awake';
    state.status = body.happy ? 'DONE!' : 'READY';
    state.task = null;
    state.lastUpdate = Date.now();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  
  if (url.pathname === '/api/sleep' && req.method === 'POST') {
    state.face = 'sleeping';
    state.status = 'SLEEPING';
    state.task = null;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  
  // Static files
  let filePath = url.pathname === '/' ? '/index.html' : url.pathname;
  filePath = path.join(FACE_DIR, filePath);
  
  // Security: don't serve files outside face dir
  if (!filePath.startsWith(FACE_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  
  serveStatic(res, filePath);
});

server.listen(PORT, () => {
  console.log(`🐾 Clawd Face Server running on http://localhost:${PORT}`);
  console.log('');
  console.log('API endpoints:');
  console.log('  GET  /api/state         - Get current state');
  console.log('  POST /api/state         - Update state (JSON body)');
  console.log('  POST /api/thinking      - Set thinking mode (optional: {"task": "..."})');
  console.log('  POST /api/done          - Set awake/done (optional: {"happy": true})');
  console.log('  POST /api/sleep         - Set sleeping mode');
  console.log('');
  console.log('Quick test:');
  console.log(`  curl -X POST http://localhost:${PORT}/api/thinking -H "Content-Type: application/json" -d '{"task":"Processing request..."}'`);
});
