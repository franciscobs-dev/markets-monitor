#!/usr/bin/env bash
# Probes Twelve Data /quote coverage, 8 symbols per minute (free plan limit).
# Usage: probe-twelvedata.sh OUT_DIR SYMBOL...   (key is sent by the caller's environment/proxy)
set -u
out="$1"; shift
mkdir -p "$out"
while [ $# -gt 0 ]; do
  batch=("${@:1:8}"); shift $(( $# < 8 ? $# : 8 ))
  list=$(IFS=,; echo "${batch[*]}")
  curl -sS -m 30 "https://api.twelvedata.com/quote?symbol=${list}" -o "$out/batch-$(date +%s).json"
  [ $# -gt 0 ] && sleep 62
done
