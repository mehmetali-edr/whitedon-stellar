#!/usr/bin/env bash
# End-to-end smoke test of the zakat contract on testnet (fast mode, 120 s hawl).
set -euo pipefail
source "$(dirname "$0")/stellar-env.sh"
DONOR=$(stellar keys address donor); ORG=$(stellar keys address org); SIG=$(stellar keys address signer1)
Z="stellar contract invoke --id zakat --network testnet --source donor --"
NISAB=100000000000   # 10,000 test dollars (7 dp)
BAL=100000000000     # donor declares 10,000
echo "hawl secs: $($Z hawl_secs 2>/dev/null)"
$Z hawl --user "$DONOR" 2>/dev/null
$Z start_hawl --user "$DONOR" --madhhab 0 --balance $BAL --nisab $NISAB 2>&1 | tail -1 || true
echo "seconds left: $($Z seconds_left --user "$DONOR" 2>/dev/null)"
echo "due now (expect 0): $($Z zakat_due --user "$DONOR" --balance $BAL --nisab $NISAB 2>/dev/null)"
echo "paying early (expect HawlNotComplete #2):"
$Z pay_zakat --user "$DONOR" --token tusdc --niyyah_confirmed true \
  --splits "[{\"to\":\"$ORG\",\"amount\":\"1000000000\",\"kind\":0}]" 2>&1 | grep -oE "Error\(Contract, #[0-9]+\)" | head -1 || true
LEFT=$($Z seconds_left --user "$DONOR" 2>/dev/null)
echo "waiting $((LEFT+10)) s for the hawl..."; sleep $((LEFT+10))
DUE=$($Z zakat_due --user "$DONOR" --balance $BAL --nisab $NISAB 2>/dev/null | tr -d '"')
echo "due after hawl: $DUE"
echo "without niyyah (expect #3):"
$Z pay_zakat --user "$DONOR" --token tusdc --niyyah_confirmed false \
  --splits "[{\"to\":\"$ORG\",\"amount\":\"$DUE\",\"kind\":0}]" 2>&1 | grep -oE "Error\(Contract, #[0-9]+\)" | head -1 || true
A=$((DUE*60/100)); B=$((DUE-A))
$Z pay_zakat --user "$DONOR" --token tusdc --niyyah_confirmed true \
  --splits "[{\"to\":\"$ORG\",\"amount\":\"$A\",\"kind\":0},{\"to\":\"$SIG\",\"amount\":\"$B\",\"kind\":0},{\"to\":\"$ORG\",\"amount\":\"50000000\",\"kind\":1}]" 2>&1 | grep -E "tx/|^\{|Event: Paid|receipt" | head -5
Y=$($Z hawl --user "$DONOR" 2>/dev/null); echo "hawl after: $Y"
YEAR=$(echo "$Y" | grep -oE '"year":[0-9]+' | cut -d: -f2)
echo "receipt: $($Z receipt --user "$DONOR" --year "$YEAR" 2>/dev/null)"
