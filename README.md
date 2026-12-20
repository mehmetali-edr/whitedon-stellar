![WhiteDon](docs/banner.png)

# WhiteDon

*Built on Stellar: Soroban, Trustless Work and Reflector.*

<p align="center">
  <a href="https://stellar.expert/explorer/testnet"><img alt="network: Stellar testnet" src="https://img.shields.io/badge/network-Stellar%20testnet-7D00FF?style=flat-square&logo=stellar&logoColor=white"></a>
  <img alt="contracts: Soroban / Rust" src="https://img.shields.io/badge/contracts-Soroban%20%2F%20Rust-B7410E?style=flat-square&logo=rust&logoColor=white">
  <img alt="app: Next.js 16" src="https://img.shields.io/badge/app-Next.js%2016-000000?style=flat-square&logo=nextdotjs&logoColor=white">
  <img alt="language: TypeScript" src="https://img.shields.io/badge/language-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <a href="https://trustlesswork.com"><img alt="escrow: Trustless Work" src="https://img.shields.io/badge/escrow-Trustless%20Work-0E7C66?style=flat-square"></a>
  <img alt="oracle: Reflector" src="https://img.shields.io/badge/oracle-Reflector-2B5DD6?style=flat-square">
  <img alt="treasury: Fystack MPC" src="https://img.shields.io/badge/treasury-Fystack%20MPC-1F2937?style=flat-square">
  <img alt="AI: Gemini + rules" src="https://img.shields.io/badge/AI-Gemini%20%2B%20rules-8E44AD?style=flat-square&logo=googlegemini&logoColor=white">
  <img alt="tests: 21 passing" src="https://img.shields.io/badge/tests-21%20passing-2EA44F?style=flat-square">
  <img alt="status: testnet · unaudited" src="https://img.shields.io/badge/status-testnet%20%C2%B7%20unaudited-E3A008?style=flat-square">
  <a href="LICENSE"><img alt="license: MIT" src="https://img.shields.io/badge/license-MIT-3DA639?style=flat-square"></a>
  <a href="https://whitedon.tech"><img alt="live demo: whitedon.tech" src="https://img.shields.io/badge/live%20demo-whitedon.tech-E9A05A?style=flat-square"></a>
  <a href="https://www.youtube.com/watch?v=KhaTX6S85r0"><img alt="video: YouTube" src="https://img.shields.io/badge/video-YouTube-FF0000?style=flat-square&logo=youtube&logoColor=white"></a>
  <a href="https://github.com/mehmetali-edr/whitedon-stellar"><img alt="source: GitHub" src="https://img.shields.io/badge/source-GitHub-181717?style=flat-square&logo=github&logoColor=white"></a>
</p>

**Give once and see where every dollar went.** WhiteDon is a donation and zakat wallet on the
Stellar testnet. Donations wait in a [Trustless Work](https://trustlesswork.com) milestone escrow.
A supplier is paid only after three things happen. The organisation uploads the invoice and a
delivery photo. An independent approver signs. Then a **different** person signs the release.
A Soroban zakat contract tracks each user's hawl (lunar year), works out the 2.5%, and pays it
into campaign escrows with a single signature.

> **Testnet only.** No real money is involved. Amounts are Circle testnet USDC, and gold is a
> mock asset (TXAU). WhiteDon is **not a zakat collector** and gives **no fatwa**. The zakat
> screen is an estimate for one wallet only. Every payment is made by the user from their own
> wallet. Platform fee: 0%. Stellar's Shariah-compliance certification (Shariyah Review Bureau,
> 2018) is about the Stellar network. It does not certify this app or its zakat rules.

**Live demo:** https://whitedon.tech (testnet; mirror: https://whitedon-stellar.vercel.app). Recording guide, video script and
Freighter setup: [docs/DEMO.md](docs/DEMO.md). Pitch screenshots: [docs/pitch](docs/pitch).

**Demo video (4 min):** https://www.youtube.com/watch?v=KhaTX6S85r0

[![WhiteDon demo video](https://img.youtube.com/vi/KhaTX6S85r0/maxresdefault.jpg)](https://www.youtube.com/watch?v=KhaTX6S85r0)

### Try it in 3 steps, no setup

1. **Open [whitedon.tech/try](https://whitedon.tech/try).** Zakat → escrow → audited invoice → proof on
   Stellar in about a minute. Freighter, xBull or Albedo on testnet; one click loads a demo balance.
2. **Open [whitedon.tech/sandbox](https://whitedon.tech/sandbox).** Your browser makes a test key for every
   role (donor, charity, supplier, approver, release signer, resolver) and a $10 Trustless Work escrow
   of its own. Play the whole story: fund → purchase order → supplier confirms → delivered →
   approve → release. Every step is a real testnet transaction with a link.
3. **Check it on chain.** The [open ledger](https://whitedon.tech/ledger) lists every gift, release and
   evidence hash; the contract and the six escrows are linked in [Deployed on testnet](#deployed-on-testnet).

The live campaigns' charity, signer and supplier pages ask for **Sign in with Stellar** with the
role's own wallet; the sandbox is the open way to see those steps.

| Zakat | Zakat calculator · My assets | Zakat wallet |
| --- | --- | --- |
| ![Zakat](docs/screenshots/zakat.png) | ![Zakat calculator](docs/screenshots/zakat-calculator.png) | ![Zakat wallet](docs/screenshots/zakat-wallet.png) |
| **Campaign escrow** | **Donation assistant** | **Invoice review** |
| ![Campaign](docs/screenshots/campaign.png) | ![Assistant](docs/screenshots/assistant.png) | ![Review](docs/screenshots/review.png) |
| **Badges (gallery, no wallet needed)** | **Campaign agent** | **Verify a file** |
| ![Badges](docs/screenshots/badges.png) | ![Campaign agent](docs/screenshots/start.png) | ![Verify a file](docs/screenshots/verify-file.png) |
| **Approvals** | **Open ledger** | **Give goods** |
| ![Approvals](docs/screenshots/signers.png) | ![Ledger](docs/screenshots/ledger.png) | ![Goods](docs/screenshots/goods.png) |
| **Track a donation** | **Charity panel** | **Unverified charity: donations closed** |
| ![Track](docs/screenshots/track.png) | ![Charity panel](docs/screenshots/org.png) | ![Unverified](docs/screenshots/unverified.png) |
| **Role sandbox (every role, own escrow)** | **Price index** | **Sign in with Stellar** |
| ![Role sandbox](docs/screenshots/sandbox.png) | ![Price index](docs/screenshots/prices.png) | ![Sign in with Stellar](docs/screenshots/signin.png) |
| **Impact, every number with its proof** | **Give from a phone (SEP-7)** | **PDF receipt** |
| ![Impact](docs/screenshots/impact.png) | ![Give from a phone](docs/screenshots/give.png) | [sample-receipt.pdf](docs/sample-receipt.pdf) |

## What is in the app

The menu, from top to bottom:

- **Zakat (`/zakat`).** The sunset and mosque scene, a **zakat calculator** that needs no wallet, and
  the campaigns zakat can go to.
  - Gold and silver are entered in grams. Cash, investments, business stock and money owed are
    entered in dollars, and debts due now are subtracted.
  - The gold price is live from Reflector. Silver is typed in, because the testnet oracle has no
    silver feed.
  - The user picks the gold (85 g) or the silver (595 g) nisab. The calculator then shows the
    2.5% due and a line-by-line breakdown.
  - The list is kept only in the browser, as **My assets**. "Pay with the zakat wallet" carries
    the totals over.
- **Zakat wallet (`/zakat/wallet`).** Connect a wallet, compare nisab with the Reflector gold price,
  pick a madhhab, run the hawl ring, confirm niyyah, then pay with one signature. On-chain
  receipts follow. **My assets** shows the saved list here, with "Use my assets".
- **Campaigns.** Each campaign page shows its escrow, its milestones, its evidence and the
  donate box. A new wallet gets "Get test USDC" right on the card: one signature for the
  trustline, then the faucet.
- **Search.** The search box in the header finds campaigns by title, cause and everyday words in
  English, Turkish and Arabic: "deprem" or "زلزال" finds the earthquake campaign, "kitap" the
  village library. Enter opens the best match. It works the same on mobile.
- **Donation assistant** (home, campaign and zakat pages). It turns "I want to give $100 where it is
  needed most" into a split across campaigns, and it answers short questions.
  - It answers in the donor's language: English, Turkish or Arabic (right-to-left).
  - It reads budgets written in many ways, such as "100$ for the earthquake and children".
  - In zakat mode it picks only zakat-eligible campaigns and sends the user to the zakat wallet.
  - Each gift is still signed in the donor's own wallet.
  - With `GEMINI_API_KEY` set, Gemini writes the split and the label says "Answered by AI (model)".
    If Gemini is slow, fixed rules answer and the label says "AI is busy right now · answered by
    fixed rules". Without a key the label says "Answered by fixed rules (AI is off)".
- **Your wallet, every step.** Donating, "Get test USDC", pledging and shipping goods, zakat,
  purchase orders and approvals all open the donor's or role holder's wallet and ask for a
  signature. The server rejects a request that is not signed by that wallet. When you donate, the
  wallet may show a contract notice: that is the campaign's Trustless Work escrow, public on
  stellar.expert.
- **My donations (`/impact`).** A gift shows up right after you donate, before the chain read catches
  up. Goods you pledged are listed under "Your goods". Every gift and zakat payment has a PDF receipt.
- **My badges (`/badges`).** Badges are worked out from the wallet's own gifts on Stellar, so
  there is no token to buy, sell or move. There is one badge per cause, plus Zakat and Goods
  badges, at Bronze, Silver or Gold level.
- **Start a campaign (`/start`).** The campaign agent turns one sentence into a priced draft:
  title, category, goal, location and budget lines.
  - Only a verified charity's own wallet can sign the proposal onto Stellar (memo = SHA-256 of
    the proposal). If the draft changes after signing, the proposal is refused.
  - The review desk then deploys the escrow. WhiteDon holds no key that could open a campaign by
    itself.
- **Role sandbox (`/sandbox`).** For anyone who wants to see the whole flow without asking for a
  role. The browser makes a test key for each of six roles and deploys a $10 Trustless Work
  escrow just for them. The keys never leave the browser; the server sees public addresses only.
  Each step names the role that acts next, and each finished step links its transaction.
- **Sign in with Stellar.** Charity, signer, supplier and desk pages open only for the wallet
  that holds the role. The wallet signs a one-time message (SEP-53), or a no-op challenge
  transaction (SEP-10 style) if the wallet can't sign messages. Signing in moves no funds.
  Donors never need to sign in.
- **Purchase orders (`/orders`, `/supplier/[id]`).** The charity places the order *before* it buys:
  the order's SHA-256 goes onto Stellar with the date, signed by the charity's own wallet. The
  supplier confirms it with its own key. An invoice is then linked to its order, so a back-dated or
  inflated invoice is flagged. Cancelling needs a signed reason.
- **Price index (`/prices`).** Unit prices from a public seed plus invoices whose milestone was
  released. The auditor compares each invoice line with the index and marks prices far above it
  as a hold: the approver and the release signer see the comparison before any release.
- **Verify a file** (on `/track` and `/review`). Anyone can drop an invoice or a delivery photo.
  Its SHA-256 is computed in the browser, without uploading the file, then compared with the
  memo of the charity-signed Stellar transaction. Change one byte and there is no match.

## How the money moves

```mermaid
flowchart LR
  D[Donor wallet] -->|fund, one signature| E
  Z[Zakat wallet] -->|pay_zakat: hawl, nisab, niyyah| C[Zakat contract]
  C -->|splits in one tx| E[Trustless Work escrow<br/>one per campaign]
  O[Verified charity] -->|invoice PDF + photo,<br/>hash signed on Stellar| A{{Auditor<br/>rules + optional AI}}
  A -->|flags with reasons only| P
  E --> P[Approver<br/>1st signature]
  P -->|approve| R[Release signer<br/>2nd signature]
  R -->|release| S[Supplier]
  P -->|dispute| X[Independent resolver]
  X -->|ruling: pay supplier| S
  X -->|ruling: refund| D
```

Every arrow that moves money is a Stellar transaction signed in that person's own wallet. The
auditor holds no escrow role: it can flag, never move or stop money.

## Architecture

```mermaid
flowchart TB
  subgraph Browser
    W[Stellar Wallets Kit<br/>Freighter · xBull · Albedo]
    UI[Next.js app<br/>pages + role sandbox]
  end
  subgraph Server["Next.js API routes (Vercel)"]
    API[campaigns · evidence · orders · auth · prices · badges · sep7]
    KV[(Upstash Redis<br/>hashes, orders, proposals)]
  end
  subgraph Stellar["Stellar testnet"]
    ZC[Soroban zakat contract<br/>hawl · nisab · split]
    TW[Trustless Work multi-release<br/>escrows, one per campaign]
    RF[Reflector FX oracle<br/>gold price]
    MEMO[Proof transactions<br/>memo = SHA-256]
  end
  UI --> W
  W -->|signs every money move and proof| ZC & TW & MEMO
  UI --> API
  API -->|unsigned XDR from TW API| UI
  API --> KV
  API -->|reads| TW & RF & MEMO
  ZC -->|reads price| RF
  ZC -->|pays into| TW
```

- **Keys.** The server holds no role key. It builds unsigned transactions (through the Trustless Work
  API or stellar-sdk) and the person's own wallet signs them. The demo faucet key is the only server key.
- **Proofs.** Purchase orders, evidence files and campaign proposals are hashed; the hash is the memo of
  a no-op transaction signed by the right wallet. The store keeps the readable record, Stellar keeps
  the fingerprint and the time, so anyone can re-check one against the other.
- **Auditor.** Fixed rules (supplier register, tax-number check, order match, price index, milestone
  amount) plus optional AI. It only flags; people sign.

## Golden path (what the demo shows)

**Short on time?** Open [`/try`](https://whitedon.tech/try). It is the path below as a checklist that ticks itself as each step happens on chain. Without a wallet, it links to real testnet runs instead.

1. **Funded wallet.** The user connects Freighter, xBull, Albedo or another wallet through
   Stellar Wallets Kit. "Load demo balance" gives testnet XLM, 100 g of mock gold (TXAU) and
   400 testnet USDC.
2. **Gold vs nisab.** The gold price comes live from the **Reflector** FX oracle (XAU). The
   screen compares net wealth with 85 g of gold. Net wealth is gold + cash + outside assets −
   debts, for this wallet only.
3. **Hawl ring.** The user picks a madhhab (Hanafi / Shafi'i / Hanbali; Maliki is not in this version), which is
   stored on chain, and starts the hawl with one signature. In fast demo mode the year lasts
   120 seconds, and a banner says so.
4. **2.5%.** When the hawl is complete and wealth is above nisab, the contract reports that
   zakat is due.
5. **Split card.** A rule-based suggestion (not AI) spreads the zakat over zakat-eligible
   campaigns (disaster relief, scholarships). Sadaqah can go to any other campaign.
6. **One signature.** The user confirms niyyah / vekalet. Then `pay_zakat` sends every split
   in one transaction, straight into the campaign escrows.
7. **Receipt + escrow milestone.** The contract stores a yearly receipt and emits events. The
   app reads those events from Soroban RPC and shows each split as a deposit in its campaign.
8. **The auditor flags an invoice.** The organisation uploads the invoice PDF and a delivery
   photo. Then it signs, in its own wallet, a Stellar transaction whose memo is the file's
   SHA-256. Until that signature exists, the upload stays hidden.
   - **The hash is the file's own hash.** The browser computes the SHA-256 of the exact bytes.
     The server recomputes it and refuses a mismatch. Before the wallet opens, the browser checks
     that the transaction memo it is about to sign carries the same hash.
   - The same hash goes into the Trustless Work milestone evidence when the delivery is marked
     done.
   - After a milestone is paid, the charity can add **a photo of the goods reaching people**,
     signed the same way. It shows on the campaign and on `/track`.
   - Fixed rules check the price, supplier, tax number, milestone amount, receiver, reused
     invoice numbers, **invoice splitting** (several invoices from one supplier within 14 days,
     each under the $5,000 review limit but together above it), **duplicate billing** (same
     supplier, items and total under a new number) and dates.
   - When `GEMINI_API_KEY` is set, an **AI reader** (Gemini) also reads the PDF itself, compares
     it with the typed fields and explains odd items in plain English. Each invoice says which
     auditor ran: "AI + rules" or "Rules". If the free tier is busy, the rules' result stands and
     the label says so. The result is stored with the invoice record.
   - It **only flags, with reasons**. It holds no escrow role and cannot move or stop money.
9. **Dispute resolved on chain.** The approver disputes the flagged milestone. The independent
   resolver then decides on chain: pay the supplier, or refund the donors pro rata. When a
   campaign closes, the resolver returns what is left to the donors.

## Trust around the money

- **Verified charities only.** A charity applies by signing its licence number and issuing
  authority with its own wallet. WhiteDon's verification desk checks the licence off line and
  signs the approval with its own wallet (`/verify`). Both records are Stellar transactions
  whose memo is the SHA-256 of the record.
  - Until the approval exists, the campaign page shows "Not verified yet" and takes no
    donations. The zakat split also leaves the campaign out.
  - In the demo, five organizations are verified (`scripts/verify-orgs.mts`). Their licence
    numbers are made up and marked as demo values. One organization is left unverified to show
    the flow.
- **Charity panel (`/org`).** For each organization, it shows:
  - the escrow balance and each milestone's status, read from Trustless Work;
  - the invoices with the auditor's flags;
  - donations, with zakat and sadaqah kept apart;
  - goods at the depot;
  - a **CSV export** for the accountant.
- **Track your donation (`/track/<tx>`).** It follows one donation transaction to the
  suppliers it paid, on a single timeline: escrow → invoice hash and auditor result →
  delivery photo → approval (1st signature) → payment (2nd signature) → dispute and resolution.
  Every step links to Stellar. It is linked from My donations, the zakat receipt and the
  campaign's gift list.
- **Give from your phone (SEP-7).** Each campaign page has a QR code that opens `/give/<campaign>`.
  1. The donor enters an amount and their wallet address.
  2. The server builds the Trustless Work fund transaction and opens the wallet with a
     `web+stellar:tx` request (with `callback`, `network_passphrase` and `msg`).
  3. The wallet signs and posts the signed transaction back.
  4. The callback accepts only the exact transaction it built (same hash) and then submits it.

  A SEP-7 `pay` request can't be used here, because the escrow is a contract (C…) address.
  The full transaction doesn't fit in a QR code (about 6 KB), so the QR carries the short link.

- **Public impact (`/impact`).** For everyone, no wallet needed: given (zakat / sadaqah /
  direct), held in escrow now, paid to suppliers, settled after disputes, and goods received.
  Each number has its proof next to it: the escrow contract, the gift, payment and ruling
  transactions, and the charity-signed goods receipts. Balances and paid milestones are read
  live from the escrows.
- **PDF receipts.** From `/impact`, a donor downloads a receipt for any gift or zakat year:
  amount, campaign, zakat or sadaqah, madhhab, donor wallet, the Stellar transaction, and a QR
  code to its tracking page. It is made in the browser and says plainly that it is not a tax
  receipt and is on testnet ([sample](docs/sample-receipt.pdf)).

### What happens when something goes wrong

- **Wrong invoice uploaded.** The charity can withdraw an upload, giving a reason, until the
  milestone is approved or disputed. It signs the withdrawal on Stellar (the memo is the hash of
  the record). The upload is not deleted: it stays listed as "withdrawn", with the reason, and it
  no longer counts as evidence for "Mark as delivered", for the auditor's checks or for the
  tracking page. Once a milestone is approved or disputed, its evidence can't be withdrawn.
  `scripts/withdraw-e2e.mts` tests all of this.
- **The auditor is slow or down.** That can't lock money. The auditor runs once, at upload, and
  holds no escrow role. If the AI reader doesn't answer within its time budget, the rules'
  result is saved and labelled "Rules". The approver and the release signer can always act.
- **An approver stops responding, or a delivery goes wrong.** The approver can dispute, and the
  independent resolver rules on chain. When a campaign closes, the resolver returns what is left
  to the donors.
- **A signer has to change.** Not built in this version. The roles are written into each
  Trustless Work escrow when it is deployed. Changing them means an escrow update signed by the
  platform address, or deploying a new escrow (which `demo-reset --escrows` does).

## In-kind giving (goods instead of money)

Campaigns also list the goods they still need (blankets, tents, books, saplings…).

1. **Pledge.** The donor pledges from their wallet. Before accepting, the auditor checks the
   need. If the pledge is more than the campaign still needs, it offers to send only the
   missing amount, or points to another campaign that needs the item.
2. **Ship.** The donor gets a shipping code to write on the parcel and can add a tracking number.
3. **Charity-signed receipt.** At the depot the charity enters the code, the count and the
   condition, and **signs the receipt in its own wallet**.
   - The receipt is a Stellar transaction from the escrow's service-provider account. Its memo
     is the SHA-256 of the receipt record.
   - The server only builds the transaction. It checks that the signer is the charity and that
     the hash matches.
4. **Surplus moves on.** Anything over the need is flagged. The charity can move it on to
   another campaign with a second signed record.

Pages: `/goods` (donor) and `/depot` (charity). The need lists and parcels are kept off chain
in the app store; only the receipts are on chain.

## Roles (one multi-release escrow per campaign)

| Trustless Work role | Who | Account |
| --- | --- | --- |
| Service provider | The charity: marks a delivery done and attaches the evidence | `org` |
| Approver | Independent signer 1: approves the delivery or opens a dispute | `signer1` |
| Release signer | Independent signer 2: releases the payment after approval | `signer2` |
| Dispute resolver | Independent resolver: settles disputes and refunds what is left | `resolver` |
| Platform | WhiteDon, fee 0% | `platform` |
| Receiver (per milestone) | The supplier for that delivery | `supplier1..3` |

No payment leaves an escrow unless two different people sign. The server never signs an escrow
action for any role:

1. The server builds the unsigned transaction through the Trustless Work API.
2. The role holder signs it in their own wallet.
3. The server forwards the signed XDR.

The server code uses one testnet key, `admin`, and it has no escrow role. It runs the demo faucet:
it mints mock gold and buys testnet USDC on the testnet DEX. Evidence anchors and in-kind receipts
are signed by the charity's own wallet. The server builds those transactions and checks the
signer and the memo hash before submitting them (`app/lib/proof.ts`).

## How Trustless Work and Reflector are used

**Trustless Work: one multi-release escrow per campaign** (`app/lib/tw.ts`, testnet REST API v1)

- **Deploy.** Each campaign has one escrow, and each milestone is one supplier delivery with its
  own amount and receiver. The token is Circle testnet USDC.
- **Roles.**
  - The charity is the *service provider*.
  - Two different people hold *approver* and *release signer*, so no money leaves without two
    signatures.
  - An independent *dispute resolver* settles disputes.
  - WhiteDon is the *platform*, with a 0% fee.
- **Fund.** Every gift is a `fund-escrow` transaction signed in the donor's wallet. Zakat
  arrives the same way, split by the zakat contract in one transaction.
- **Milestone flow.**
  1. *Change milestone status* (the charity, with the evidence string: file hashes, IPFS CID and
     Stellar anchor).
  2. *Approve* (approver).
  3. *Release funds* (release signer). Each milestone pays out on its own: that is the
     multi-release part.
- **Dispute.** The approver can *dispute* a milestone, which locks it. The resolver then
  *resolves* it with a distribution: pay the supplier, or refund the donors pro rata.
- **Close.** Whatever is left goes back to the donors through the resolver.
- **Signing.** The server only asks the API for unsigned XDR. Each role signs in its own wallet,
  and the server forwards the signed transaction. Balances, milestone flags and roles are read
  back from the escrow itself.

**Reflector: the gold price behind the nisab** (`app/lib/stellarServer.ts`)

- The app reads `lastprice(XAU)` from Reflector's testnet FX oracle
  `CCSSOHTB…NV4W` and converts USD per troy ounce to USD per gram (÷ 31.1035).
- Nisab = 85 g × that price. The zakat wallet compares it with the wallet's TXAU, its USDC and
  declared assets, minus debts. The calculator on `/zakat` uses the same price.
- The price is cached for 60 seconds, and the source is printed next to it.
- If the oracle can't be read, a fixed demo price is used and labelled as one.
- The testnet oracle has no silver (XAG) feed, so the silver price is typed in by the user.

## Stellar tools used

| Tool | Where |
| --- | --- |
| **Soroban** (soroban-sdk 30) | `contracts/zakat`: a hawl per user, madhhab rules, `zakat_due`, one-signature `pay_zakat` with splits, receipts and events. 11 unit tests. |
| **Trustless Work** (testnet REST API v1) | `app/lib/tw.ts`: one multi-release escrow per campaign. Actions: fund, change milestone status (with evidence), approve, release, dispute, resolve, withdraw what is left. |
| **Reflector** oracle | `app/lib/stellarServer.ts`: XAU price from the testnet FX oracle, cached for 60 s, with a labelled fallback. |
| **SEP-7** (`web+stellar:tx` + callback) | `app/lib/sep7.ts`: a donation from a phone wallet, signed in the wallet. The callback accepts only the transaction that was built. |
| **Stellar Wallets Kit** | `app/lib/useStellarWallet.ts`: Freighter, xBull, Albedo, Lobstr and others. Every action is signed by the user. |
| **Stellar Asset Contracts** | Soroban uses TXAU (mock gold) and Circle testnet USDC through their SACs. |
| **Horizon / Soroban RPC / stellar-sdk 17** | Balances, transaction simulation, event reading, charity-signed memo-hash records (evidence, in-kind receipts), and the testnet DEX swap for the demo faucet. |
| **Fystack** (MPC wallets, sandbox) | `app/lib/fystack.ts`: the charity treasury card; HMAC-signed REST calls, server-side key, approvals stay in Fystack. |
| **stellar-cli 30** | Build, deploy, tokens and smoke tests (`scripts/*.sh`). |

## Deployed on testnet

| What | ID |
| --- | --- |
| Zakat contract | [`CDXSB3E5…SUQOA`](https://stellar.expert/explorer/testnet/contract/CDXSB3E5H6JOVN6DB74U23BFQAIL6G7CKIGNF7UQ6KUD3OB5GI6SUQOA) |
| Escrow · earthquake relief | [`CB7VNON4…T552K`](https://stellar.expert/explorer/testnet/contract/CB7VNON4UBDVCEN5ODUF65PNOQR5K4DQQ6LI3423MWC7NGRJ2XZT552K) |
| Escrow · village library | [`CAL4RQVM…RFK3C`](https://stellar.expert/explorer/testnet/contract/CAL4RQVMIVRIZGXTLEQSTNC2DFHPLWMNWKEQI6YZMT5PRVQXJNZRFK3C) |
| Escrow · mosque roof | [`CDEDTJP2…64EQA`](https://stellar.expert/explorer/testnet/contract/CDEDTJP23OPQQP5L6U2X43YGAWH5UU4GMEXZSXP62JE7O6XG4H564EQA) |
| Escrow · animal shelter | [`CALBXF24…V3I2I`](https://stellar.expert/explorer/testnet/contract/CALBXF24XBAAXIPKJA4AK4QEKZMD4X5HWRCJ24BBT5W2TGBEWKWV3I2I) |
| Escrow · wildfire saplings | [`CCJTO7UJ…UPJS4`](https://stellar.expert/explorer/testnet/contract/CCJTO7UJE474AN4COOMKXULE5OI6EXV72RA75LMRV3QCZ2BV56UUPJS4) |
| Escrow · engineering scholarships | [`CCF2RACS…CL6EY`](https://stellar.expert/explorer/testnet/contract/CCF2RACSS2MU46Z6HYZXGFUPV63OR3EFBR4LVIVVQMKI7QETECGCL6EY) |
| TXAU (mock gold) SAC | `CD77XUVOVN4MODP6UWBQU2HLRVNZNLXPH26B3MYP5FLOSEV42R6UN3ZQ` |
| Circle testnet USDC SAC | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Reflector FX oracle (testnet) | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` |

The escrows can also be opened in the [Trustless Work Escrow Viewer](https://viewer.trustlesswork.com):
choose testnet and paste the contract ID.

## The licensed-institution model

WhiteDon is software. It is not a charity and not a zakat authority.

- In production, each campaign is run by a licensed charity or foundation, which is the service
  provider.
- The approver, the release signer and the dispute resolver are people the charity cannot
  replace on its own, for example an independent accountant, a community representative or a
  scholar board.
- WhiteDon provides only the escrow setup, the evidence log and the auditor's flags. It takes
  no fee and never holds funds.
- The zakat calculation is an estimate that the user confirms. Questions of fiqh belong with
  the user's own scholar.

## Run it

```bash
cd app
npm install
cp .env.example .env.local     # add TRUSTLESS_WORK_API_KEY (testnet key from dapp.trustlesswork.com)
npm run dev                    # http://localhost:3500
```

- **Keys.** Testnet keys are kept in the git-ignored `.keys/stellar-secrets.json`. The app
  reads only `admin` (demo faucet). The role keys are used only by the local test scripts,
  standing in for each person's wallet.
- **Evidence.** Files are hashed. The charity signs each hash onto Stellar.
  - The hashes go into a small store: `app/.data`, or Upstash Redis when
    `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set.
  - Pinning the files to IPFS is optional (`PINATA_JWT`).
- **Unit tests.** `npm test` (in `app`) checks the auditor rules, the tax-number check and the in-kind need math.
- **End-to-end checks.** Run these with the dev server on :3500.
  - `npx tsx scripts/e2e-zakat.mts`: new wallet → faucet → hawl → `pay_zakat` into two escrows → deposits recorded.
  - `npx tsx scripts/tw-e2e.mts 5` (add `NO_CLOSE=1` to keep the campaign open): fund → invoice + photo → deliver → approve (signer1) →
    release (signer2) → second delivery → dispute → resolver refund → withdraw what is left.
  - `npx tsx scripts/inkind-e2e.mts`: over-pledge refused → pledge → ship → charity-signed receipt with surplus → surplus moved on (signed) → wrong signer refused.
  - `npx tsx scripts/sep7-e2e.mts`: acts as a phone wallet. It creates a SEP-7 request, parses the URI, checks that a forged transaction is refused, signs, posts to the callback, and tracks the result.
  - `npx tsx scripts/withdraw-e2e.mts`: tests the charity withdrawing a wrong invoice. A donor can't withdraw it, it can't be withdrawn twice, and it can't be withdrawn once the milestone is approved.
  - `npx tsx scripts/proof-e2e.mts 2`: a wrong browser hash is refused; a delivery photo on a paid milestone is hashed, signed by the charity and anchored; the public verifier matches the exact file and rejects it after one changed byte.
  - `npx tsx scripts/newwallet-e2e.mts`: a brand-new wallet is refused for lack of a trustline, adds it, gets test USDC and donates $5.
  - `npx tsx scripts/agent-e2e.mts`: the campaign agent drafts from one sentence; an unverified wallet and a changed draft are refused; a verified charity signs and the proposal is listed.
  - `npx tsx scripts/verify-orgs.mts`: seeds the verified organizations (both signatures on testnet).
  - `npx tsx scripts/tw-setup.mts`: deploys the campaign escrows.
  - `npx tsx scripts/topup-xlm.mts donor`: tops up a demo account with testnet XLM.
  - `npx tsx scripts/demo-reset.mts --escrows 2,5 --inkind`: a clean slate for recording. It
    points those campaigns at fresh escrows and clears their log, evidence and parcels. Add
    `--env .env.live` (from `npx vercel env pull .env.live`) to reset the hosted store.
- **Contract.** Run `cd contracts/zakat && cargo test` (11 tests: hawl rules per madhhab, a madhhab change mid-year, niyyah, double payment in one year, the user's own signature on every call, bad and overflowing amounts, and that a failed payment changes nothing). `cargo clippy --all-targets` is clean. Deploy with `bash scripts/deploy-zakat.sh`.

## Charity treasury (Fystack MPC)

The charity panel has a **Charity treasury** card backed by [Fystack](https://fystack.io) MPC wallets
(Stellar testnet in the Fystack sandbox).

- **What it holds.** The charity's own operating funds: general gifts and reserves. Campaign money is
  never here; it stays in the Trustless Work escrows until a release pays the supplier directly.
- **No single key.** The wallet is an MPC wallet: the key is split between parties and never exists in
  one place. WhiteDon's server holds only an API key that can *request* a payout; it cannot approve one.
- **Approval policy.** The charity sets an approval group (members and threshold) and an auto-approval
  limit in the Fystack dashboard. A payout above the limit shows "waiting for approvals", with the
  count, until the group signs off in Fystack; the card then links the Stellar transaction.
- **Setup.** Sign up at the Fystack sandbox, create an API key, and set `FYSTACK_API_KEY`,
  `FYSTACK_API_SECRET`, `FYSTACK_WORKSPACE_ID` (and `FYSTACK_ENV=sandbox`) on the server. The
  signed-in charity then clicks "Create the MPC treasury wallet". Without the keys the card says
  "Not configured yet" and nothing else changes.

## Roadmap

- **Local-currency supplier payouts with Gaian.** Many suppliers in Southeast Asia want to be paid in
  local money. Once Stellar and sandbox access are available, a released USDC milestone could settle
  to the supplier's bank account in VND, PHP, THB, IDR or MYR, with the conversion receipt added to
  the milestone's evidence.
- **Fystack approvals end to end.** Read the approval group's members and threshold from the Fystack
  API and show them on the card (today the policy is read in the Fystack dashboard).

## Honest limits

- **Speed.** On simulated mobile, Lighthouse scores accessibility, best practices and SEO at 100. Performance is 50–85, held back by the large hero photo and the Stellar SDK bundle.

- **Testnet only.** TXAU is a mock asset. USDC is Circle's testnet token; the demo faucet buys
  it on the testnet DEX.
- **Declared balances.** The balances given to the zakat contract, and the nisab, are declared
  by the caller and priced off chain. The contract enforces the hawl, the niyyah confirmation
  and the payment, but not the valuation.
- **SEP-7 is tested with a script, not with a phone wallet.** The script plays the wallet's part.
  Requests carry no `origin_domain` signature, so a wallet will show the extra warning the spec asks
  for. Whether a wallet supports a Soroban transaction in a `web+stellar:tx` request depends on the
  wallet. The page offers "copy the transaction" as a fallback, but a payment made that way isn't
  recorded by the app.
- **Verification is a demo of the process.** The desk is one testnet wallet, and the licence
  numbers are made up. A real desk would check the licence with the issuing registry.
- **Abuse limits.** There is a per-IP rate limit (faucet: 6 per 10 minutes). It is held in
  memory per server instance, so it is best-effort, not a security boundary.
- **Auditor.** The rules always run. The AI reader runs only when `GEMINI_API_KEY` is set and the
  free tier answers; then it can add flags and explanations, but it can be wrong and it only
  flags. People decide. The live demo runs "Rules" until a key is added.
- **Impact numbers.** "Given" counts the gifts this app recorded. A payment sent to an escrow
  some other way shows in its balance, not in "Given".
- **In-kind is partly off chain.** Need lists and parcels live in the app store. Only the
  charity-signed receipts and surplus moves are on chain, as memo hashes. Nobody checks what is
  in a parcel except the charity that signs for it.
- **Off-chain log.** Dispute reasons and the deposit list come from WhiteDon's own log. The
  money, the milestone flags and the roles are read from the escrow on chain.

## Credits

Campaign photos are from [Unsplash](https://unsplash.com) (Unsplash licence), resized and served from `app/public/photos`.

## License

MIT. See [LICENSE](LICENSE).
