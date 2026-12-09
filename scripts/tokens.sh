#!/usr/bin/env bash
# Issue demo assets on testnet as classic assets wrapped in Stellar Asset Contracts (SAC).
#   TXAU  = mock gold, 1 TXAU = 1 gram, NOT redeemable, issuer = admin
#   TUSDC = test dollars for the demo, issuer = admin (Circle testnet USDC can be swapped in)
set -euo pipefail
source "$(dirname "$0")/stellar-env.sh"
ADMIN=$(stellar keys address admin)
for CODE in TXAU TUSDC; do
  stellar contract asset deploy --asset "$CODE:$ADMIN" --source admin --network testnet --alias "$(echo $CODE | tr A-Z a-z)" 2>/dev/null \
    || echo "$CODE SAC already deployed"
  ID=$(stellar contract id asset --asset "$CODE:$ADMIN" --network testnet)
  echo "$CODE $ID"
  echo "$ID" > "$ROOT/.keys/$(echo $CODE | tr A-Z a-z)-sac.txt"
  for WHO in donor org signer1 signer2 auditor resolver; do
    stellar tx new change-trust --source "$WHO" --line "$CODE:$ADMIN" --network testnet >/dev/null 2>&1 || true
  done
done
# demo balances (7 decimals): donor holds 120 g mock gold + 10,000 test dollars
stellar contract invoke --id txau --source admin --network testnet -- mint --to "$(stellar keys address donor)" --amount 1200000000
stellar contract invoke --id tusdc --source admin --network testnet -- mint --to "$(stellar keys address donor)" --amount 100000000000
stellar contract invoke --id txau --network testnet --source donor -- balance --id "$(stellar keys address donor)"
stellar contract invoke --id tusdc --network testnet --source donor -- balance --id "$(stellar keys address donor)"
