#!/usr/bin/env bash
# Build + deploy the zakat contract to testnet (WSL). Usage: bash scripts/deploy-zakat.sh [hawl_secs]
set -euo pipefail
source "$(dirname "$0")/stellar-env.sh"
HAWL="${1:-120}"   # 120 s = demo fast mode; 30585600 = one lunar year
cd "$ROOT/contracts/zakat"
stellar contract build
WASM="$CARGO_TARGET_DIR/wasm32v1-none/release/whitedon_zakat.wasm"
ID=$(stellar contract deploy --wasm "$WASM" --source admin --network testnet --alias zakat \
  -- --admin "$(stellar keys address admin)" --hawl_secs "$HAWL")
echo "$ID" > "$ROOT/.keys/zakat-contract-id.txt"
echo "zakat contract: $ID"
