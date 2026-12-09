# WhiteDon on Stellar: port log

Build Your Bridge hackathon (Dec 8-20 2026). Commit `51ef253` is the Solana version as it was
before the hackathon; everything after it was written during the hackathon.

## Phase 1 (Dec 9)

### Toolchain (WSL Ubuntu)
- stellar-cli 30.0.1, rustc 1.100.1 stable, target `wasm32v1-none`, soroban-sdk 30.0.0
- `source scripts/stellar-env.sh` keeps identities in git-ignored `.keys/stellar` and builds in `~/.cache`
- Run WSL commands with `wsl -d Ubuntu --exec bash -lc '...'` (plain `wsl --` expands `$` twice)

### Testnet identities (funded by friendbot; secrets only in `.keys/`)
admin, donor, signer1, signer2, auditor, resolver, org. Public addresses: `app/lib/stellar-config.json`.

### Zakat contract `contracts/zakat` (Soroban)
- ID: `CDXSB3E5H6JOVN6DB74U23BFQAIL6G7CKIGNF7UQ6KUD3OB5GI6SUQOA` (hawl = 120 s, demo fast mode)
  https://stellar.expert/explorer/testnet/contract/CDXSB3E5H6JOVN6DB74U23BFQAIL6G7CKIGNF7UQ6KUD3OB5GI6SUQOA
- Functions: `start_hawl(user, madhhab, balance, nisab)`, `checkpoint(user, balance, nisab)`
  (Shafi'i/Hanbali: below nisab stops the hawl; Hanafi: only start and end of year matter, a
  total loss stops it), `set_madhhab`, `hawl`, `seconds_left`, `zakat_due` (2.5% when the hawl
  is complete and balance >= nisab), `pay_zakat(user, token, splits[{to, amount, kind}], niyyah_confirmed)`
  (one signature, needs niyyah = true and a complete hawl, transfers each split, writes a yearly
  `Receipt` and emits `receipt` + `split` events, starts the next hawl), `receipt(user, year)`,
  admin `set_hawl_secs`.
- Balances and nisab are declared by the caller (priced off-chain): an estimate tool, not a zakat
  collector, not a fatwa.
- Tests: `cargo test` in `contracts/zakat`: 6/6 pass.
- Deploy: `bash scripts/deploy-zakat.sh [hawl_secs]`. Testnet smoke test: `bash scripts/smoke-zakat.sh`.
  Result Dec 9: early pay -> `#2 HawlNotComplete`, no niyyah -> `#3 NiyyahRequired`, after 120 s
  due = 250 of 10,000 (2.5%), paid in 3 splits (2 zakat + 1 sadaqah), receipt year 1 stored:
  https://stellar.expert/explorer/testnet/tx/133aff3342c0dc51f5418f5fafd0ef519e4584a2c26b5fdc2f8f9f0f0bc5b985

### Demo tokens (classic assets + Stellar Asset Contracts, issuer = admin), `scripts/tokens.sh`
- TXAU, mock gold, 1 TXAU = 1 gram, **not redeemable**: `CD77XUVOVN4MODP6UWBQU2HLRVNZNLXPH26B3MYP5FLOSEV42R6UN3ZQ`
- TUSDC, test dollars: `CAWA2AOHCDP5KQ4Y33ZGK5635MT6SR54HOPD6SCON3ABXMHVXD7TKJIJ`
- Donor holds 120 TXAU and 10,000 TUSDC. Circle testnet USDC (issuer
  `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) needs faucet.circle.com by hand.

### Reflector (gold price)
- Testnet FX oracle `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` (base USD, 14 decimals)
  lists `XAU`. `lastprice({"Other":"XAU"})` on Dec 9 returned 3774.29 USD per troy ounce
  (about 121.35 USD per gram, so nisab 85 g is about 10,300 USD). Live feed, no fixed demo price needed.
  Probe: `bash scripts/reflector-check.sh <oracle ids>`.

### Trustless Work (milestone escrow): BLOCKED on API key
- Testnet API `https://dev.api.trustlesswork.com` returns 401 without `x-api-key`.
- Key: dapp.trustlesswork.com -> connect wallet -> Settings (name, email, use case) -> API Keys -> Testnet.
  Must be done by a person (wallet sign-in). Put it in `app/.env.local` as `TRUSTLESS_WORK_API_KEY`.
- Plan: one multi-release escrow per demo campaign; approver = auditor, releaseSigner = signer,
  disputeResolver = resolver, platformFee 0; write endpoints return unsigned XDR, signed by the
  role's own wallet and sent to `/helper/send-transaction`. Viewer: https://viewer.trustlesswork.com

## Phase 2 (started Dec 9)

### Zakat wallet (`/zakat`), done
- Stellar Wallets Kit 2.8 (Freighter, xBull, Albedo, Lobstr…): every signature in the visitor's own wallet.
- `/api/stellar/faucet`: friendbot XLM, then (after the user signs the two trustlines) mints
  100 TXAU + 1,000 TUSDC from the admin testnet key. `/api/stellar/wallet`: balances, hawl,
  seconds left, receipts, Reflector gold price (60 s cache, labelled fallback price if the oracle fails).
- Flow: connect → demo balance → gold value vs 85 g nisab (+ outside assets, - debts, "this
  wallet only") → madhhab toggle (stored on chain) → start hawl (signature) → ring (fast mode
  banner) → 2.5% → rule-based split suggestion (explained on screen, not AI) across
  zakat-eligible campaigns + optional sadaqah → niyyah/vekalet checkbox → one signature
  `pay_zakat` → receipt list.
- Zakat eligibility: `zakatEligible()` in `lib/catalog.ts` (disaster + scholarship; mosque,
  library, animals, trees = sadaqah only). Recipients: `campaignEscrows` in
  `lib/stellar-config.json`, org account until the Trustless Work escrows exist.
- E2E with a brand-new wallet (`npx tsx scripts/e2e-zakat.mts`, dev server on :3500): faucet,
  trustlines, Shafi'i hawl, 120 s, pay 328.36 zakat + 5 sadaqah in 3 splits, receipt year 1. Passed.
- Menu cut to: Home, Campaigns, Zakat wallet, My donations, Open ledger, Invoice review, Approvals.
  (Faith section, badges, campaign agent, in-kind, depot, demo mode removed from the menu.)
