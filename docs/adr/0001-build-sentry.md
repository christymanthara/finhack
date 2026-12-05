# Build Sentry

We build Sentry for Hack The Transaction. Sentry is the whole product: an AI buyer plus a guard that sits outside the buyer. A generic payment gateway is too big, not niche, and Stripe already does it. Custode, a family payment guardian, is a real problem but harder to sell and harder to demo, so it stays a fallback on the same engine. A fraud scoring dashboard is crowded, and judges have seen it many times. Sentry is narrow, sellable, and can be demoed with a live attack, and it covers the three challenge questions: an agent can pay while a human stays in control, fraud is caught without blocking honest payments, and a human and an agent are told apart.

## The problem and the buyer

Companies pay supplier invoices by bank transfer. A scammer sends a fake email saying "we changed banks, please pay this new IBAN", and the money is usually gone. Normal email protections do not stop a payment-change request that looks ordinary (our own reasoning, not yet sourced). The more companies let an AI buyer pay invoices, the more this matters, because an AI buyer trusts a convincing email faster than a tired person. Who is liable when an AI buyer pays the wrong account is still undecided, and the guard fills that gap.

Supporting figures, from public sources: Italy's postal police logged 18,714 online scam cases in 2024 (all kinds, not only invoice fraud), with about 181 million euro lost; the FBI counted more than 2.7 billion dollars lost to business email compromise in 2022; and about 79 percent of US organisations were hit by actual or attempted payment fraud in 2024 (AFP survey of 521 treasury professionals; the 2026 edition reports 76 percent for 2025). The demo data is synthetic.

The buyers are companies and accounting firms. The price is a guess, not validated: 49 to 149 euro per month per company, or about 15 euro per client per month for an accounting firm. The moat is the shared scam list, which improves as more companies join. We cannot show that network in one day. If we reach the top three, the funded customer validation sprint is where we test willingness to pay.
