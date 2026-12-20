# Demo: video script and recording setup

**Watch the demo:** https://www.youtube.com/watch?v=KhaTX6S85r0

Live site: https://whitedon.tech (Stellar testnet; also https://whitedon-stellar.vercel.app)

## Before recording

1. **Freighter on testnet.** Open Freighter → Settings → Network → **Test Net**.
2. **Import the role accounts** (see the section below) so you can switch roles in one browser.
3. **A fresh donor wallet.** Create a new account in Freighter for the donor and give it no funds. The
   "Load demo balance" button on the zakat page funds it: testnet XLM, 100 g of mock gold and
   400 testnet USDC.
4. **Fast mode.** The hawl lasts 120 seconds on the demo contract. Start the hawl, record the
   other scenes, and come back when the ring shows "Done".
5. **Two short files**: an invoice PDF (any small PDF) and a delivery photo (any JPG).
6. **Clean slate.** Before a take, reset the campaign you'll use so its milestones are pending again
   and its old uploads and parcels are gone. In `app`, run
   `npx -y tsx scripts/demo-reset.mts --escrows 2 --inkind --env .env.live`.
   - That works on the live site once Upstash is connected. Get `.env.live` first with
     `npx vercel env pull .env.live`; it is git-ignored.
   - Without `--env` the same command resets your local copy (http://localhost:3500).

## Import the role accounts into Freighter

The testnet keys are in `C:\Users\guner\whitedon-stellar\.keys\stellar-secrets.json`, on your PC only.
That file is git-ignored. Never paste these keys into chat, a screenshot or a commit.

For each account below, follow these steps:

1. In Freighter, click the account menu (top left).
2. Click **Import a Stellar secret key**.
3. Paste the `S...` value for that name from the file.
4. Rename the account (for example "WhiteDon · Approver").

| Name in the file | Role in every campaign escrow | What you can do on the site |
| --- | --- | --- |
| `org` | Service provider (the charity) | Upload invoice / photo, "Mark as delivered" |
| `signer1` | Approver | "Approve (sign)", "Dispute" |
| `signer2` | Release signer | "Release payment" |
| `resolver` | Dispute resolver | "Resolver: pay supplier / refund donors", "Close and refund" |
| `supplier1` | Supplier on the purchase orders | Confirm an order on `/supplier/PO-…` |
| `auditor` | none: the auditor holds no escrow role and runs on the server | not needed for recording |

On the site, use the wallet button in the header to switch accounts, then click **Sign in with Stellar**
in the same menu: role pages (charity panel, purchase orders, review, approvals, depot, start) open
only for a signed-in wallet that holds the role. The buttons you see depend on the connected account's role.

## Video script (about 2:45, English)

**0:00 · Hook (home page)**
"After a disaster, people give fast and then lose sight of the money. WhiteDon is a donation and
zakat wallet on Stellar where every dollar waits in escrow until a delivery is proven, and you can
follow it to the invoice it paid."

**0:15 · Zakat wallet: funded wallet, gold vs nisab**
Open "Zakat wallet" in the menu (/zakat/wallet), connect the donor in Freighter and click "Load demo balance".
"This is my own wallet. The gold price comes live from the Reflector oracle. 100 grams of gold is
above the 85-gram nisab. The screen counts only this wallet, plus anything I declare outside it,
minus debts. It's an estimate, not a fatwa, and WhiteDon is not a zakat collector."

**0:40 · Madhhab and hawl ring**
Pick Shafi'i and click "Start hawl".
"The madhhab rule and the start of my lunar year are stored in a Soroban contract. In this demo
a year lasts two minutes, and the banner says so."

**1:00 · 2.5% and the split card**
The ring is now full.
"The hawl is complete, so 2.5% is due. A simple rule, not AI, suggests a split between the
campaigns that may receive zakat. Building a mosque is sadaqah, so it goes in a separate field."

**1:15 · One signature**
Tick the niyyah / wakalah box and click "Pay with one signature".
"One signature sends every part straight into the campaign escrows, and the contract writes a
yearly receipt. Here it is on stellar.expert."

**1:30 · Campaign page: the escrow**
Open Earthquake relief.
"The money sits in a Trustless Work escrow, not in our account. Each milestone is one supplier
delivery, with the roles written into the contract."

**1:40 · Role sandbox: order first** (`/sandbox`, start it before recording: deploying the escrow takes ~20 s)
Click "Give $10 into the escrow", then "Place the purchase order", then "Confirm the order".
"Here my browser plays every role on its own ten-dollar escrow. The charity signs the purchase
order's hash onto Stellar before it buys, and the supplier confirms it with its own key. An
invoice that doesn't match an earlier order gets flagged."

**2:05 · Delivered, two signatures**
Click "Mark delivered", "Approve", then "Release $10 to the supplier". Point at the "acting as" chip.
"The charity marks the delivery with the invoice hash. The approver signs, and a different person,
the release signer, pays the supplier straight from the escrow. Every line links to its
transaction. No single key can move funds, and our server holds none of them."

**2:25 · Price index and sign-in**
Open `/prices`, then click "Purchase orders" in the menu.
"Invoice prices are compared with a public price index, and a price far above it is held for
the signers to see. On the live campaigns these pages open only for the role's own wallet:
Sign in with Stellar, a free signature."

**2:35 · Open ledger and close**
Open the Open ledger page.
"Every gift, order, upload, approval and payment is here, and each one links to Stellar. Built
with Soroban, Trustless Work, Reflector and Stellar Wallets Kit. Testnet
only, 0% fee."

**Optional longer cut (live campaign roles).** Instead of the sandbox, do the same on a live campaign
with the imported role accounts: as `org` upload the invoice and photo and "Mark as delivered", the
auditor flags it with reasons; as `signer1` approve (or dispute with a reason); as `signer2` release;
as `resolver` "Refund donors" on a disputed milestone. Each role first clicks **Sign in with Stellar**
in the wallet menu, or the role's page stays locked.

## Fallback if something is slow

- Testnet can take 5–10 seconds per transaction. The message box links each transaction to
  stellar.expert.
- If the gold price can't be read, the page shows a labelled fallback price. Say so in the video.
- Scripted runs of the whole flow, using local keys in place of the wallets:
  - `app/scripts/tw-e2e.mts`
  - `app/scripts/e2e-zakat.mts`

## Extra scenes (if there is time, 20–30 s each)

- **Verified charities.** Open the mosque roof campaign. It shows "Not verified yet", and the
  donate box is closed.
  1. In `/org`, pick "Mevlana District Trust" with the `org` wallet, and sign the application.
  2. In `/verify`, switch to the `verifier` wallet and sign the approval.
  3. Back on the campaign, the badge turns green and donations open.

  "Only verified charities take money, and both the application and the approval are signed on
  Stellar." To repeat the scene, run `npx -y tsx scripts/demo-reset.mts --orgs`.
- **Track a donation.** In My donations, click "Track where it went". "From my transaction to the
  invoice, the auditor's check, the two signatures, the payment and the photo: every step is on
  Stellar."
- **Charity panel.** Open `/org`, then click Download CSV. "The charity sees its escrows, invoices
  and donations, with zakat and sadaqah kept apart, and exports them for its accountant."
- **Phone.** Show the QR code on a campaign page. "Scan, enter an amount, and your Stellar wallet
  opens with the escrow payment ready to sign (SEP-7)."

Import the `verifier` key into Freighter the same way as the role keys, from the same secrets file.
- **Impact and receipt.** Open `/impact`. "Every number links to Stellar: what was given, what's
  still in escrow, what was paid and what was settled." Connect the donor wallet and click
  Receipt (PDF) on a zakat gift. It shows the madhhab, the transaction and a QR code to the
  tracking page.
- **Auditor.** In Invoice review, each invoice says "AI + rules" or "Rules", so you can see which
  auditor ran. With `GEMINI_API_KEY` set, upload an invoice PDF and show the AI's plain-English
  reasons.
