#!/usr/bin/env node
/**
 * Update face display with weather and calendar info
 * Run periodically via cron or manually
 * 
 * Usage: node update-info.js
 */

const { exec } = require('child_process');

const FACE_URL = process.env.CLAWD_FACE_URL || 'http://localhost:8888';

// Update face state using curl (more reliable)
async function updateFace(data) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data).replace(/'/g, "'\\''");
    const cmd = `curl -s -X POST "${FACE_URL}/api/state" -H "Content-Type: application/json" -d '${body}'`;
    
    exec(cmd, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message));
        return;
      }
      resolve(stdout);
    });
  });
}

// Get weather using wttr.in
async function getWeather() {
  return new Promise((resolve) => {
    exec('curl -s "wttr.in/?format=%t+%C" 2>/dev/null | head -1', (err, stdout) => {
      if (err || !stdout.trim()) {
        resolve(null);
        return;
      }
      // Clean up the output
      let weather = stdout.trim();
      // Truncate if too long
      if (weather.length > 25) {
        weather = weather.substring(0, 22) + '...';
      }
      resolve(weather);
    });
  });
}

// Get next calendar event using mcporter
async function getNextEvent() {
  return new Promise((resolve) => {
    const now = new Date();
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);
    
    const timeMin = now.toISOString();
    const timeMax = endOfDay.toISOString();
    
    const cmd = `mcporter call calendar.list-events calendarId=primary timeMin="${timeMin}" timeMax="${timeMax}" timeZone="America/Chicago" maxResults=1 2>/dev/null`;
    
    exec(cmd, (err, stdout) => {
      if (err || !stdout.trim()) {
        resolve(null);
        return;
      }
      
      try {
        // Try to parse the output
        const lines = stdout.trim().split('\n');
        // Look for event summary in the output
        for (const line of lines) {
          if (line.includes('summary') || line.includes('Summary')) {
            // Extract the event name
            const match = line.match(/["']?summary["']?\s*[:=]\s*["']?([^"'\n]+)/i);
            if (match) {
              let event = match[1].trim();
              // Look for time
              for (const l of lines) {
                const timeMatch = l.match(/(\d{1,2}:\d{2}\s*(AM|PM)?)/i);
                if (timeMatch) {
                  event = timeMatch[1] + ' - ' + event;
                  break;
                }
              }
              if (event.length > 40) {
                event = event.substring(0, 37) + '...';
              }
              resolve(event);
              return;
            }
          }
        }
        resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  });
}

async function main() {
  console.log('Updating face display info...');
  
  const [weather, nextEvent] = await Promise.all([
    getWeather(),
    getNextEvent()
  ]);
  
  const updates = {};
  
  if (weather) {
    updates.weather = weather;
    console.log('Weather:', weather);
  }
  
  if (nextEvent) {
    updates.nextEvent = nextEvent;
    console.log('Next event:', nextEvent);
  }
  
  if (Object.keys(updates).length > 0) {
    try {
      await updateFace(updates);
      console.log('Face updated successfully');
    } catch (e) {
      console.error('Failed to update face:', e.message);
    }
  } else {
    console.log('No updates to make');
  }
}

main();
