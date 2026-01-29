#!/usr/bin/env node
/**
 * Clawd Face Activity Watcher
 * 
 * Monitors Clawdbot gateway activity and updates the face display.
 * 
 * Approach: Poll the gateway's REST API to detect when processing is happening.
 * 
 * Usage: node activity-watcher.js
 * 
 * Environment:
 *   CLAWD_FACE_URL     - Face server URL (default: http://localhost:8888)
 *   CLAWDBOT_URL       - Gateway URL (default: http://localhost:18789)
 *   CLAWDBOT_TOKEN     - Gateway auth token
 */

const http = require('http');
const https = require('https');
const { exec } = require('child_process');

const FACE_URL = process.env.CLAWD_FACE_URL || 'http://localhost:8888';
const GATEWAY_URL = process.env.CLAWDBOT_URL || 'http://localhost:18789';
const GATEWAY_TOKEN = process.env.CLAWDBOT_TOKEN || '';
const POLL_INTERVAL = 2000; // 2 seconds

let currentState = 'sleeping';
let lastActivity = Date.now();
let isProcessing = false;

// Simple HTTP request helper
function httpRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const lib = urlObj.protocol === 'https:' ? https : http;
    
    const reqOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      timeout: 5000
    };
    
    if (GATEWAY_TOKEN && url.startsWith(GATEWAY_URL)) {
      reqOptions.headers['Authorization'] = `Bearer ${GATEWAY_TOKEN}`;
    }
    
    const req = lib.request(reqOptions, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    
    req.on('error', reject);
    req.on('timeout', () => reject(new Error('Timeout')));
    
    if (options.body) {
      req.write(JSON.stringify(options.body));
    }
    req.end();
  });
}

// Update face state
async function setFaceState(state, task = null) {
  if (state === currentState && !task) return;
  
  currentState = state;
  
  const endpoint = state === 'thinking' ? 'thinking' : 
                   state === 'happy' ? 'done' : 
                   state === 'sleeping' ? 'sleep' : 'done';
  
  const body = state === 'thinking' && task ? { task } : 
               state === 'happy' ? { happy: true } : {};
  
  try {
    await httpRequest(`${FACE_URL}/api/${endpoint}`, {
      method: 'POST',
      body
    });
    console.log(`[watcher] Face: ${state}${task ? ` - ${task}` : ''}`);
  } catch (e) {
    // Face server might not be running
  }
}

// Check gateway activity
async function checkActivity() {
  try {
    // Try to get active sessions info
    const resp = await httpRequest(`${GATEWAY_URL}/api/sessions`);
    
    if (resp.status === 200 && resp.data) {
      const sessions = resp.data.sessions || [];
      
      // Check if any session is actively processing
      const activeSessions = sessions.filter(s => {
        // Sessions with recent activity
        const lastMsg = s.lastMessage?.timestamp;
        if (lastMsg) {
          const msgAge = Date.now() - new Date(lastMsg).getTime();
          return msgAge < 30000; // Activity in last 30 seconds
        }
        return false;
      });
      
      if (activeSessions.length > 0 && !isProcessing) {
        isProcessing = true;
        lastActivity = Date.now();
        await setFaceState('thinking', 'Processing request...');
      } else if (activeSessions.length === 0 && isProcessing) {
        isProcessing = false;
        lastActivity = Date.now();
        await setFaceState('awake');
      }
    }
  } catch (e) {
    // Gateway might not be accessible, check if face server is up
    try {
      const faceResp = await httpRequest(`${FACE_URL}/api/state`);
      if (faceResp.status === 200) {
        // Face server is up, but gateway isn't - go to sleep
        const timeSinceActivity = Date.now() - lastActivity;
        if (timeSinceActivity > 60000 && currentState !== 'sleeping') {
          await setFaceState('sleeping');
        }
      }
    } catch {
      // Both are down, nothing to do
    }
  }
}

// Monitor exec sessions (alternative approach)
async function checkExecSessions() {
  return new Promise((resolve) => {
    exec('ps aux | grep -E "node.*clawdbot|anthropic" | grep -v grep | wc -l', (err, stdout) => {
      if (err) {
        resolve(0);
        return;
      }
      resolve(parseInt(stdout.trim()) || 0);
    });
  });
}

// Main loop
async function main() {
  console.log('[watcher] Starting Clawd Face Activity Watcher');
  console.log(`[watcher] Face URL: ${FACE_URL}`);
  console.log(`[watcher] Gateway URL: ${GATEWAY_URL}`);
  console.log(`[watcher] Poll interval: ${POLL_INTERVAL}ms`);
  
  // Initial state
  await setFaceState('awake');
  
  // Update weather/calendar on start
  exec('node /home/sam/clawd/face/update-info.js', () => {});
  
  // Poll loop
  setInterval(async () => {
    await checkActivity();
    
    // Auto-sleep after 2 minutes of inactivity
    const timeSinceActivity = Date.now() - lastActivity;
    if (timeSinceActivity > 120000 && currentState !== 'sleeping') {
      await setFaceState('sleeping');
    }
  }, POLL_INTERVAL);
  
  // Update weather/calendar every 30 minutes
  setInterval(() => {
    exec('node /home/sam/clawd/face/update-info.js', () => {});
  }, 30 * 60 * 1000);
}

main().catch(console.error);
