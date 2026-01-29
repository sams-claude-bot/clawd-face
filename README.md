# Clawd Face

Animated face display for AI assistants. Shows emotional states, status messages, and ambient info like time and weather.

![Preview](https://img.shields.io/badge/status-active-brightgreen)

## Features

- **Animated expressions**: sleeping, idle, thinking, talking, happy, confused
- **Status display**: current task, time, weather, upcoming events
- **Activity monitoring**: auto-sleeps after inactivity, wakes on API calls
- **Clawdbot integration**: hooks for session activity monitoring

## Quick Start

```bash
# Run the server
node server.js 8888

# Open in browser
open http://localhost:8888
```

## API

### Update State
```bash
curl -X POST http://localhost:8888/state \
  -H "Content-Type: application/json" \
  -d '{"face": "thinking", "status": "Processing...", "task": "Analyzing data"}'
```

### Get State
```bash
curl http://localhost:8888/state
```

### Available Faces
- `sleeping` - Eyes closed, ZZZ animation
- `idle` - Neutral, blinking
- `thinking` - Looking up, dots animation
- `talking` - Animated mouth
- `happy` - Smiling
- `confused` - Question marks

## Systemd Service

```bash
# Install service
sudo cp clawd-face.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable clawd-face
sudo systemctl start clawd-face
```

## Files

- `server.js` - HTTP server with state API
- `index.html` - Face UI (vanilla JS + CSS animations)
- `activity-watcher.js` - Monitors Clawdbot sessions for activity
- `update-info.js` - Fetches weather/calendar for ambient display
- `clawd-face` - CLI wrapper script

## License

MIT
