# Transfer

Transfer lets a signed-in resident move whole tokens between their own register accounts, send them to a Cursor / PayID identity, or request tokens from another resident.

## Sub-features

- `transfer-open` opens the send desk from home or the sidebar.
- `transfer-allowance` shows tokens sent this UTC sol against the 250,000 PayID limit, with the 50,000 step-up line marked on the bar.
- `transfer-prefill` opens the form from `to`, `payid`, `amount`, and `note` query params beside `from`.
- `transfer-own` reviews and posts a move between the resident's accounts.
- `transfer-payid` reviews and posts a send to a suggested identity such as `@cursor`.
- `transfer-request` asks another Mars Bank resident for tokens. Tokens do not move until that resident approves.
- `transfer-validate` blocks same-account, empty amount, invalid PayID, your own Mars Bank identity, and an amount above the available balance. A PayID send above 250,000 tokens this sol is refused. A PayID send above 50,000 tokens stays on review until the confirmation box is checked.
- `transfer-posted` shows **Tokens dispatched** and updates `/api/register`.

## How to get to it (user POV)

- Choose **Make a transfer** on `/banking`.
- Choose **Send** in the Banking sidebar or mobile tab bar.
- Open `/banking/transfer` or `/banking/transfer?from=acc-everyday` from an account's **Send tokens** action.
- From the habitat loan **Offset planner**, choose **Make a repayment** or **Repay N tokens**. The address includes `from`, `to`, and the amount when the plan has one. **Between my accounts** is already pressed.
- Open `/banking/transfer?from=acc-everyday&payid=@cursor&amount=2500&note=Greenhouse%20share` for a filled PayID route.
- Open `/banking/transfer?from=acc-everyday&to=acc-habitat-loan&amount=10000&note=Habitat%20levy` for a filled own-account route.
- After a successful send, choose **Plot another route** to return to the form.

## Driving it with Playwright

Preconditions:

- Mars Bank is healthy at `http://127.0.0.1:4317`.
- Signed in as Aaron (or Cameron). Seed Sol Account has far more than 10,000 tokens.
- `node .cursor/skills/verify-marsbank/scripts/doctor.mjs` still passes.

- **Open send.** Run `node .cursor/skills/verify-marsbank/scripts/drive.mjs transfer`, or choose **Make a transfer** with `page.getByRole("link", { name: /Make a transfer/i }).click()`. Heading is `Send tokens`. The meter `PayID tokens sent this sol` is on the page, with heading `Today's PayID limit` and the line `Step-up above 50,000 tokens`.
- **Checks before the post.** The command opens `/banking/transfer?from=acc-everyday&to=acc-habitat-loan&amount=10000` and requires **Between my accounts** pressed with amount `10000`. It blocks `@aaron` with `That identity points back to your own Mars Bank profile.` It blocks `2000000000` with `Lower the amount to fit the available token balance.` It blocks a `300000` send to `@cursor` with `That send passes your 250,000 tokens PayID limit for this sol.` A `60000` review leaves **Send tokens** disabled until the checkbox is checked. The command does not send those PayID amounts.
- **Allowance.** Before a PayID send the meter `aria-valuenow` is `0` and `aria-valuemax` is `250000`. After sending 2,500 to `@cursor`, the same meter reads `2500` and the page says `2,500 of 250,000 tokens used`. An own-account send leaves the meter unchanged.
- **Prefill.** `page.goto(baseUrl + "/banking/transfer?from=acc-reserve&payid=@cursor&amount=2500&note=Greenhouse%20share")` shows `@cursor` in `Recipient identity`, `2500` in the amount field, `Greenhouse share` in `Optional note`, and a source button matching `/Long Horizon Reserve/`. `page.goto(baseUrl + "/banking/transfer?from=acc-everyday&to=acc-habitat-loan&amount=10000&note=Habitat%20levy")` presses **Between my accounts** and shows the habitat as destination.
- **Own-account route.** Choose **Between my accounts**. Run `page.getByRole("button", { name: "Between my accounts" }).click()`. Default source is **Sol Account**; default destination is the habitat loan.
- **Collect.** Fill `10000` in the amount field (`getByPlaceholder("0")`) and `Verification repayment` in `getByPlaceholder("Optional note")`. Choose **Review route**.
- **Review.** Copy includes `10,000 tokens` and the habitat name (Aaron: `Tharsis Rise Habitat`; Cameron: `Olympus Arc Habitat`).
- **Post.** Choose **Send tokens**. Run `page.getByRole("button", { name: "Send tokens" }).click()`. Heading `Tokens dispatched` appears and the body says the amount moved from **Sol Account** to the habitat.
- **Confirm side effect.** `GET /api/register` shows `acc-everyday.available` decreased by `10000` versus the pre-transfer register.
- **PayID path (optional second pass).** Reload `/banking/transfer`, leave **Cursor or PayID** pressed, fill `@cursor` in `Recipient identity` (`getByPlaceholder("@name or name@domain")`), amount `2500`, review, send. Success copy includes `Cursor (@cursor)`. This amount is under both the 50,000 token confirmation and the 250,000 token sol cap.
- **Request tokens (optional second pass).** Choose **Request tokens**, fill another resident such as `@ben` in `Request from resident` (`getByPlaceholder("@resident or resident@marsbank.mars")`), enter an amount, and choose **Send request**. The notice reads `Requested <amount> from <name>.` The region named `Outgoing payment requests` lists it under the heading **Outgoing requests**. **Cancel request** sits on that row. When someone has asked the signed-in resident for tokens, the region `Open payment requests` shows **Approve** and **Decline**. Above 50,000 tokens, **Approve** reveals `I confirm sending <amount> to <name>.` and **Confirm payment** stays disabled until it is checked. The payer's selected source account pays. `drive.mjs transfer` does not run this pass. `drive.mjs notifications` creates one request and declines it from the bell.
- **Proof.** Keep review and dispatched screenshots plus `01-register-before.json` and `02-register-after.json` under `evidence/<runId>/transfer/`.

## Gotchas

- Amounts are whole tokens. A blank or zero amount stays on the collect step with `Enter at least one whole token.`
- The route control is three `aria-pressed` buttons, not radios. **Cursor or PayID** is the default. Own-account proof must press **Between my accounts**. **Request tokens** asks another resident and does not post a transfer.
- The source `SurveySelect` accessible name includes the live balance (`Sol Account · 1,000,096,410 tokens available` for Aaron at seed). The destination name is the account name and number, with no balance. Match the source on `/Sol Account/`, not a hard-coded balance.
- A PayID send above 50,000 tokens shows a checkbox that starts `I confirm sending`. **Send tokens** stays disabled until it is checked. A PayID send above 250,000 tokens this sol shows `That send passes your 250,000 tokens PayID limit for this sol. Lower the amount or send next sol.`
- Own-account default destination is the habitat **loan**, which is what the component tests post. That is a real repayment, not a bug.
- Transfers mutate this process's in-memory ledger (and would mutate hosted Supabase in a deployed preview). Restore from Settings if a later feature needs seed balances.
- Do not treat a Vitest `TransferForm` test as this feature's proof.
- The meter counts PayID debits in the current UTC sol. Own-account moves do not advance it. Seed activity is on earlier sols, so a fresh register reads 0.
- `payid` selects **Cursor or PayID** even when `to` is also present. `to` alone selects **Between my accounts**. An amount that is not a whole token is left blank. Notes longer than 60 characters are cut to 60.
