#!/usr/bin/env bash
# Probe Reflector oracles on testnet for a gold (XAU) feed. Read-only simulations.
source "$(dirname "$0")/stellar-env.sh"
for ID in "$@"; do
  echo "== $ID"
  stellar contract invoke --id "$ID" --source donor --network testnet -- base 2>&1 | tail -1
  stellar contract invoke --id "$ID" --source donor --network testnet -- decimals 2>&1 | tail -1
  stellar contract invoke --id "$ID" --source donor --network testnet -- assets 2>&1 | tail -1 | head -c 1500; echo
  stellar contract invoke --id "$ID" --source donor --network testnet -- lastprice --asset '{"Other":"XAU"}' 2>&1 | tail -1
done
