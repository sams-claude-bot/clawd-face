#!/bin/bash
# Usage: ./set-state.sh [awake|sleeping|thinking|happy]
STATE="${1:-awake}"
echo "{\"state\": \"$STATE\", \"ts\": $(date +%s%3N)}" > /home/sam/clawd/face/state.json
