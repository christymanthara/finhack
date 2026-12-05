# Sentry

Sentry is the product a company, or an accounting firm acting for its client companies, puts in front of supplier payments so an AI buyer can pay invoices without paying a scammer.

## Language

**Sentry**:
The product a company uses to pay its suppliers: an AI buyer, plus a guard that sits outside that buyer.
_Avoid_: Custode, payment gateway, fraud dashboard

**Sentry on**:
The state in which the guard decides pay, hold, or block for each payment request. Only a colleague can set it.
_Avoid_: enabled, live

**Sentry off**:
The state in which the guard's checks do not run. Only a colleague can set it. A request for a supplier in memory is sent with no pay, hold, or block, and supplier memory does not change. A request for a supplier not in memory sends nothing.
_Avoid_: hidden, demo mode

**Company**:
The small business that uses Sentry to pay its suppliers.
_Avoid_: SME, customer, user, buyer

**Accounting firm**:
A business that uses Sentry to pay suppliers for its client companies.
_Avoid_: accountant, buyer, company

**Supplier**:
A business the company pays from an invoice.
_Avoid_: vendor, payee, beneficiary

**Invoice**:
A supplier's request to be paid, carrying the supplier name, the amount, and an IBAN.
_Avoid_: bill, payment request

**AI buyer**:
The part of Sentry that asks for a supplier payment. It reads an invoice and submits the supplier name and IBAN to the guard. It cannot approve its own request.
_Avoid_: robot buyer, accounts-payable agent, agent

**Sender**:
The party that submitted a payment request: the AI buyer, a colleague, or unknown.
_Avoid_: agent, user

**Colleague**:
A logged-in person at the company.
_Avoid_: human, user, agent

**Presenter**:
The person showing the demo on the laptop. Opened at `localhost`, the demo treats them as a colleague with no login. A phone, which reaches the app by the laptop's network address, is not.
_Avoid_: admin, host

**Visitor**:
A person in the room who scans a bank's QR code and gets one sandbox account at that bank. A visitor's requests are always an unknown sender, or the AI buyer's usual payment. A visitor never releases, refuses, or turns Sentry on or off.
_Avoid_: user, judge, attacker

**Room banks**:
The two sandbox banks the demo compares: Keen Cygnus Nightingale Bank, which has Sentry, and Umber Fontis Turtle Bank, which does not. A scan opens an account at one of them and never creates a bank.
_Avoid_: iBank North, iBank South

**Unknown**:
A sender that is neither the AI buyer nor a colleague. A request that claims to be from the AI buyer but fails the signature check is also unknown.
_Avoid_: attacker, anonymous, judge

**Signature**:
The proof the AI buyer attaches to a payment request: an Ed25519 signature over the supplier name, IBAN and amount, with a timestamp and a one-time number. A missing, bad, changed, stale or replayed signature makes the sender unknown. It is optional: a guard built without a verifier sets the sender by the door alone (ADR 0002).
_Avoid_: token, password

**Consent**:
A person's grant for one agent on one account. Only the key of an agent that holds a Consent may sign for the AI buyer. The prototype records Consents in `signing.py`; the real grant through Open Bank Project is issue #18.
_Avoid_: permission, login

**Guard**:
The authority outside the AI buyer. The guard's decisions are pay, hold, and block, and the AI buyer cannot make them.
_Avoid_: safety layer, bodyguard, change guard

**Supplier memory**:
What Sentry treats as normal for one supplier: one IBAN, one name, one amount, and the callback number from the original contract. It is found by an exact supplier name.
_Avoid_: history, profile, whitelist

**Scam list**:
The shared list of IBANs known to belong to scams.
_Avoid_: blacklist, blocklist

**Pay**:
The guard's decision that a payment may proceed. The IBAN and the supplier name both match supplier memory, the IBAN is not on the scam list, and the sender is the AI buyer or a colleague.
_Avoid_: approve, release

**Hold**:
The guard's decision to freeze a payment. A changed IBAN for a supplier found by exact name, a supplier name that is not in supplier memory, a request from unknown whose IBAN is not on the scam list, or an IBAN that cannot be checked with Open Bank Project, is a hold. Only a colleague can release or refuse it. A hold can also come from stage 2.
_Avoid_: review, flag, freeze

**Stage 2**:
Laya-Finance reading the words of a payment request, only when stage 1 would pay. It can only add a hold, shown as stage 2 on the proof page. A model error is a hold too. It never sends money, releases, or clears a hold or block, and Sentry off never calls it. It never sees the IBAN, supplier memory, the scam list, or the sender.
_Avoid_: AI check, fraud model

**Release**:
A colleague's decision to let a held payment proceed, available only when the supplier was found. It sends the amount in memory to the IBAN on the request, records the colleague's statement that they called the number on the original contract, and stores that IBAN as the supplier's IBAN. Sentry does not place or verify the call.
_Avoid_: pay, approve

**Refuse**:
A colleague's decision that a held payment will not proceed.
_Avoid_: block, reject

**Block**:
The guard's decision to stop a payment because its IBAN is on the scam list. It wins over a matching IBAN and name, and it cannot be released.
_Avoid_: refuse, reject, deny

**Supplier bank-change scam**:
A request to pay a supplier at an IBAN that is not the one in supplier memory.
_Avoid_: BEC, invoice fraud, phishing

**Attack**:
A supplier bank-change scam that names a supplier exactly and gives a new IBAN. Its amount is that supplier's invoice amount in supplier memory.
_Avoid_: block

**Invalid IBAN**:
An IBAN that fails its check digits, or that is not an account at any bank in Open Bank Project. It never reaches the guard, moves no money, and is recorded on the proof page with its reason.
_Avoid_: block, hold, pay

**Proof page**:
The record of each guard decision, of each release and refuse beside its hold, of each payment sent while Sentry is off, and of each invalid IBAN. Each line carries the sender, the supplier name, the IBAN in supplier memory, the IBAN on the request, the amount, every reason for the outcome, and the transaction id when money moved. The page reports the chain as intact or broken. A release or a refuse does not change the hold. It records the id of the hold it closes, and every line carries its time, so a hold reads as held at a time, then refused or released at a time by the colleague, or still waiting.
_Avoid_: scoreboard, hold screen

**Transaction id**:
The bank's id for money that moved, carried on that proof line as evidence of the payment. It does not explain the decision.
_Avoid_: receipt, reference, reason

**Chain intact**:
The proof page's report that every stored line still agrees with the log.
_Avoid_: verified, valid

**Chain broken**:
The proof page's report that a stored line has been changed.
_Avoid_: tampered, invalid

**Hold screen**:
What a colleague sees for a hold: the sender, the supplier name, both IBANs, the amount, and every reason. The colleague can refuse it. Release is there only when the supplier was found, and its button reads "Valid supplier-approve request". The callback number from supplier memory is shown beside it. The payments list shows the Open Bank Project balances.
_Avoid_: proof page

**Scoreboard**:
The pair of counts shown with the demo: attacks blocked, and legit invoices passed. A payment sent while Sentry is off is in neither count. On the room demo it counts the Sentry bank only.
_Avoid_: proof page

**Attacks blocked**:
The count of payment requests the guard held or blocked.
_Avoid_: block

**Legit invoices passed**:
The count of pay decisions.
_Avoid_: approvals

**Could not read**:
The result when an invoice file cannot be turned into a supplier name and an IBAN. Nothing is sent to the guard, and the reader never crashes.
_Avoid_: invalid (that word is for an IBAN that fails its checks)

**Original contract**:
The agreement that holds the supplier's real phone number. A hold is released only after a call to that number.
_Avoid_: the email, the invoice

**Custode**:
A different product, a family payment guardian on the same kind of engine, kept only as a fallback if Sentry cannot be demoed.
_Avoid_: Sentry
