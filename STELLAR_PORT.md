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
- Tests: `cargo test` in `contracts/zakat`: 6/6 pass (11/11 after the Dec 15 hardening tests; clippy clean, no contract change).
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

### Trustless Work (milestone escrow)
- Mali's testnet key works on the v1 API `https://dev.api.trustlesswork.com` (header `x-api-key`).
  The v2 beta API (`beta.api.trustlesswork.com`, escrow-js 1.0.0-beta) answers 401 with it, so the app
  uses the v1 REST API with plain fetch (`app/lib/tw.ts`).
- See Phase 2 below for the escrows and the end-to-end run.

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

### Trustless Work escrows (Dec 9), done
- The deploy checks that every role wallet has the escrow asset, and the asset must be **USDC**.
  Our own TUSDC was rejected ("Please add the USDC asset"), and the token issuer can't be a role
  because it can't hold its own asset. Changes made:
  - The escrow currency is **Circle testnet USDC** (`GBBD47…LFLA5`, SAC `CBIELTK6…DAMA`).
    Every demo account has the trustline.
  - A new `platform` account is the platformAddress.
  - The cash side of the zakat wallet also uses USDC now. TXAU stays as mock gold.
- Demo USDC: the faucet route buys USDC with the admin's XLM on the testnet DEX (path payment;
  the pool is deep, about 2.4 USDC per XLM). When the admin runs low on XLM, a fresh friendbot
  account is merged into it.
- Roles (v1 has one approver and one release signer): approver = signer1, releaseSigner =
  signer2, serviceProvider = org, disputeResolver = resolver, platformAddress = platform, fee 0.
- 6 escrows, one per campaign (`app/scripts/tw-setup.mts`); the IDs are in
  `lib/stellar-config.json` → `campaignEscrows` and in the README.
- `app/scripts/tw-e2e.mts 2`, run through the app's own routes with local keys standing in for
  wallets. Every step passed:
  1. The donor bought 12,010 USDC on the DEX and funded the escrow.
  2. Invoice and photo hashes were anchored.
  3. org delivered, signer1 approved, signer2 released 9,000 to the supplier.
  4. org delivered #2, which the auditor scored at risk 90 (over plan, unregistered supplier).
  5. signer1 disputed with a reason, and the resolver refunded 3,000 to the donor.
  6. The resolver withdrew the last 10 to the donor, and the campaign was marked closed.
  Final escrow balance: 0.
  Escrow: https://stellar.expert/explorer/testnet/contract/CA5CL34OLGQRTAQSPYND6JMXYGXYLCWCATDJPMWCX3X7U2RO3XRIMXXZ
- Zakat into escrow: `pay_zakat` sends the splits as plain USDC transfers to the escrow contracts,
  and the escrow balance counts them. In the e2e run, 188.02 zakat went to earthquake relief and
  5 sadaqah to the animal shelter:
  https://stellar.expert/explorer/testnet/tx/0dab5f6a4c6b7043f80cdeb6adf0fa6743af8509a6fe60e775bd05971aba69c1
  `/api/stellar/zakat-record` reads the contract's `split` events for the tx from Soroban RPC
  and logs them as campaign deposits. It is idempotent.
- Action log (`twlog` store): deposits, dispute reasons and actors for the feed. The money,
  milestone flags and roles are read from TW and the USDC contract.

### Cleanup (Dec 9)
- Removed the Anchor program, the Solana tests and scripts, and the Solana routes: sign (server
  signer keys), give, faucet, invoice, auditor, demo, campaign-agent, inkind, state, assistant.
- Removed the pages badges, demo, faith, start, esya and depo, the wallet adapter providers, and
  the @solana / @anchor / anthropic / escrow-js deps.
- In-kind donation remains in git history (before `dfb88ae`) and can come back if time allows.
- `next build` passes. These pages render with no console errors: home, campaign, zakat,
  ledger, signers, review, impact.

### Phase 3 (Dec 9): English, Vercel, demo, in-kind
- **English UI.** All Turkish text was translated (no language toggle). The six campaign
  escrows were redeployed with English milestone text (`campaignEscrows`; the Turkish ones are
  kept under `previousEscrows`).
- **Vercel.** A new, separate project `whitedon-stellar`: https://whitedon-stellar.vercel.app.
  - Env vars are set in Vercel, not committed. `STELLAR_KEYS` holds only org and admin.
  - Without Upstash the store falls back to `/tmp` and is marked "temporary".
  - The live zakat e2e passed: 188.02 USDC went to escrow 1 and 5 to escrow 4, both recorded.
- **Demo.** `docs/DEMO.md` has the recording setup, the Freighter role import and the video
  script. Screenshots are in `docs/screenshots`.
- **In-kind is back, ported to Stellar** (`/goods`, `/depot`, `/api/inkind`).
  - Pledges are tied to the donor's wallet address.
  - The depot receipt and surplus moves are signed by the charity's own wallet. Each is a
    no-op tx whose memo hash is the SHA-256 of the record. The Solana memo program signed by a
    server key is gone.
  - `scripts/inkind-e2e.mts` passed locally. Receipt tx
    `99b40302…e103`, with memo = record hash, from the org account. The surplus move tx is
    `9ad7fa82…d5b8`. A donor address acting as the depot is refused.
- **Hardening (Dec 9, evening).**
  - Evidence anchors are now signed by the charity's wallet, the same way as in-kind receipts
    (`lib/proof.ts`). Uploads stay hidden until signed. The app code no longer uses the `org` key.
  - Per-IP rate limits on the faucet, evidence and in-kind writes.
  - The auditor moved to the pure module `lib/audit.ts`, with unit tests (`npm test`).
  - `scripts/demo-reset.mts` gives a clean recording state (fresh escrows via the store's escrow
    map, cleared log, evidence and parcels).
  - The live escrow e2e on campaign 5 passed on whitedon-stellar.vercel.app: fund, invoice and
    photo, deliver, approve, release, then the flagged second invoice was disputed and resolved.
- **Review gaps closed (Dec 9, night).**
  - **Organization verification.** The charity signs its application and a separate `verifier`
    testnet wallet signs the approval (both are memo-hash txs). Unverified campaigns take no
    donations and are left out of the zakat split.
  - **Charity panel `/org`.** Shows escrows, milestones, invoices with flags, zakat/sadaqah, goods,
    and a CSV export.
  - **`/track/<tx>`.** A timeline from a donation tx to the suppliers it paid.
  - **Zakat page.** The three madhhab rules are side by side, and the niyyah step stands out. The
    contract has Hanafi, Shafi'i and Hanbali; the README no longer claims Maliki.
  - **SEP-7 phone giving.** A QR leads to `/give/<campaign>`, which hands the wallet a
    `web+stellar:tx` request with a callback. The callback accepts only the transaction it built.
    The live test (`scripts/sep7-e2e.mts`) passed on whitedon-stellar.vercel.app.
- **Dec 10.**
  - **Auditor.** New rules for invoice splitting and duplicate billing, with unit tests. There is
    an optional Gemini reader that reads the PDF and compares it with the typed fields; it runs
    only when `GEMINI_API_KEY` is set. Each invoice is labelled "AI + rules" or "Rules", and the
    result is stored with the invoice record.
  - **`/impact`.** Public totals, each linked to its escrow, payment, ruling and receipt
    transactions.
  - **PDF receipts.** Made in the browser with jsPDF, with a QR code to `/track/<tx>`.
  - **README.** Added a mermaid money-flow diagram.
  - **Live e2e.** Passed on campaign 6.
- **Dec 15.**
  - **Licence.** Added MIT, after Mali approved it.
  - **Contract.** Contract tests are 11/11 and clippy is clean. The contract didn't change, so
    there was no redeploy.
  - **Invoices.** The charity can withdraw a wrong upload before approval, with a signed reason
    (tested by `scripts/withdraw-e2e.mts`, which passes locally and on live). The README now has
    the lifecycle notes.
  - **`/try`.** New page: a self-ticking golden path, plus a tour of real runs for visitors
    without a wallet.
  - **Lighthouse.** Accessibility went from 91–96 to 100 on the key pages, with smaller lazy
    photos.
- **Dec 17.**
  - **Assistant and badges are back.** The donation assistant and donor badges were lost in the
    Solana cleanup; both are now ported to Stellar.
  - **New wallets can donate.** A new wallet gets "Get test USDC" right on the donate card (one
    signature for the trustline). Raw API errors are now plain sentences. The donate column fits on
    short screens. `scripts/newwallet-e2e.mts` passes 6/6, locally and on live.
  - **Upstash.** Upstash is on: uploads now survive across server instances (checked on live).
  - **Visuals.** The original's visuals are restored as they were: faith page with the
    mosque/church/temple scenes on a sunset, signer role artwork, the decision stamp, the wallet card.
  - **Zakat only.** Mali decided to focus on zakat: the other faiths were removed, the mosque
    scene moved onto `/zakat`, and `/faith` redirects there.
  - **Campaign agent `/start`.** It is back. A verified organization signs the proposal in its own
    wallet (`scripts/agent-e2e.mts` 6/6).

## Parity with the original WhiteDon (baseline commit 51ef253)

Rule from Mali: everything the original had is here too, except what was removed on purpose.

| Original | Here | Notes |
|---|---|---|
| Home (hero, live ticker, activity, cards) | ✓ | Activity, totals and gifts are read from Stellar itself |
| Wallet card "your gifts" | ✓ | Read from the connected wallet's Stellar history |
| Campaign page + donate | ✓ | Trustless Work escrow per campaign; "Get test USDC" for new wallets |
| Donation assistant | ✓ | Home, campaign, zakat pages; Gemini or rules, labelled; donor signs each gift |
| Zakat & faith giving `/faith` | zakat only (Mali's call, Dec 17) | The mosque and sunset scene sits on `/zakat`; `/faith` redirects there. Christianity, Judaism, Sikhism and Hinduism·Buddhism giving were removed: WhiteDon focuses on zakat |
| Zakat wallet `/zakat/wallet` | ✓ | Nisab from Reflector price, hawl, on-chain receipt |
| Zakat calculator (asset list: cash, gold and silver, investments, business stock, money owed, debts) | ✓ on `/zakat` | No wallet needed; gold price from Reflector, silver typed in (no XAG feed on testnet); the list is kept in this browser and shows as "My assets" inside the zakat wallet |
| Badges `/badges` | ✓ | Derived from the wallet's own history; no token, so not transferable; plus Zakat and Goods badges |
| Goods giving `/esya` → `/goods`, depot `/depo` → `/depot` | ✓ | Receipts signed by the charity's wallet |
| Impact / my gifts | ✓ | Public proof table, PDF receipts, badge strip |
| Open ledger | ✓ | |
| Invoice review + AI auditor (AuditReport) | ✓ | AuditView: rules always, Gemini PDF reader when the key is set, labelled |
| Approvals `/signers` with role artwork and stamp | ✓ | Approver, separate release signer, resolver, each in their own wallet |
| Campaign agent `/start` | ✓ | Verified org signs the proposal; the review desk deploys the escrow |
| FaithIcons, SignerIcons, Stamp, BadgeIcons, SunsetScene | ✓ | Copied unchanged; only labels translated |
| Server-held signer keys (`/api/sign`) | removed on purpose | Every role signs in its own wallet |
| Solana / Anchor / Devnet code and text | removed on purpose | Stellar + Soroban + Trustless Work |
| TR/EN language toggle | removed on purpose | English only |
| "Reads the news" AI claim | removed on purpose | Not true of this build |
| Demo mode `/demo` | not restored (Mali's call) | `/try` is the guided path |

New here and not in the original: org verification (`/verify`, `/org`), `/track/<tx>`, SEP-7 phone giving, evidence withdrawal, `/try`.

- **Dec 17, later.**
  - **Zakat menu.** Mali's call: two items. "Zakat" is the scene, the calculator and the eligible
    campaigns; "Zakat wallet" is `/zakat/wallet`, with My assets inside it. Old links redirect.
  - **Real document hash.**
    - The browser computes the SHA-256 of the exact file, and the server refuses a mismatch.
    - Before signing, the browser checks that the memo carries that same hash.
    - A public "Verify a file" box on `/track` and `/review` checks a file against the memo on
      Stellar.
  - **Delivery photo after payment.** The charity can add a signed photo once a milestone is paid;
    it appears after the payment on `/track`. `scripts/proof-e2e.mts` passes 6/6 on live.
  - **README.** New sections: "What is in the app", "How Trustless Work and Reflector are used";
    new screenshots.

- **Dec 19, branch `bridge-parity` (preview only until Mali approves).** Ported from the upgraded
  Solana WhiteDon (87d91c1 → 22e19a9, f1c4b76):
  - **Price index** `/prices`, `/api/prices`: seed points plus every invoice whose milestone was
    released; > 20% above the median flags, > 50% is a hold; pre-disaster baseline in a surge;
    quotes above $2,500. Shown on orders and on `/review`; part of the auditor.
  - **Purchase orders** `/orders`, `/supplier/[id]`: one order per escrow milestone. The charity's
    wallet signs the order hash (memo proof); the supplier confirms with its own wallet or a
    one-time code (recorded by WhiteDon, labelled). The invoice form picks the order; the auditor
    checks supplier, item, quantity, price, total and date against it.
  - **Sign in with Stellar**: server nonce (alphanumeric, MAC'd, 10 min), SEP-53 message signature
    checked as ed25519, fallback challenge transaction (never submitted), httpOnly cookie. Charity
    panel, orders, review, approvals, depot and start open only to the wallet holding the role.
  - **Role sandbox** `/sandbox`: donor, charity, supplier, approver, release signer, resolver keys
    in the browser; the whole story on its own Trustless Work escrow.
  - **Menu**: six main entries plus a folding "For charities & signers" group; Zakat and Zakat
    wallet stay two entries; tab strips on My giving and Transparency.
  - **Zakat wallet**: madhhab cards are a radio group (saved, passed to `start_hawl`); below nisab
    shows the numbers with "Use my assets" and "Try with demo wealth" (labelled, silver nisab);
    "Get test USDC" when short. The contract's hawl is already in fast mode, so no fast-forward.
  - Skipped: Solana-only pieces (Blinks, Solana Pay, Anchor, server keys, demo mode); features
    Stellar already had (own wallets, USDC, track, verify, org verification, zakat calculator,
    in-kind, SEP-7 phone giving, `/try`, header wallet).
