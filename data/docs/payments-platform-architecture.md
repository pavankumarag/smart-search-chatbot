# Payments Platform Architecture

High-level overview of how a customer-initiated payment moves through the
platform.

## Components

- **Channel gateways** (mobile, web, branch, ATM) authenticate the request
  and forward it to the Payments API.
- **Payments API** validates the request, checks account status in the core
  ledger, and writes a `PENDING` row to `transactions`.
- **Risk engine** scores the transaction in real time against velocity
  rules, the customer's `risk_tier`, and known fraud patterns. High-risk
  transactions are held for manual review before settlement.
- **Settlement service** posts cleared transactions to the ledger, updating
  `accounts.balance` and marking the transaction `SETTLED`.
- **Notification service** emits a push/SMS/email receipt once settlement
  completes.

## Failure handling

- If the risk engine cannot reach a verdict within 5 seconds, the
  transaction is held (`status = PENDING`) and escalated to manual review
  rather than auto-approved or auto-declined.
- Settlement failures (e.g. insufficient funds discovered post-hold) mark
  the transaction `FAILED` and trigger a customer notification with a
  reason code.

## Ownership

The Payments Platform team owns the API and settlement service. The Fraud
& Risk team owns the risk engine and its rule configuration.
