# Loan Approval Process

Describes the workflow a `loan_applications` record moves through from
submission to disbursement.

## Stages

1. **SUBMITTED** — Customer submits requested amount and loan type through
   the retail app or a branch. A `loan_applications` row is created.
2. **UNDERWRITING** — Automated underwriting checks credit bureau score,
   existing exposure across the customer's `accounts`, and debt-to-income
   ratio. Applications above the auto-approval threshold ($50,000 for
   PERSONAL, $250,000 for BUSINESS) are routed to a human underwriter.
3. **APPROVED / DECLINED** — Underwriting produces a decision. Declines
   must include a reason code for regulatory adverse-action notices.
4. **DISBURSED** — On approval, funds are transferred into the customer's
   linked `accounts` record and the loan account is created.

## SLAs

- Auto-approved PERSONAL loans: decision within 1 hour.
- Manually underwritten loans: decision within 3 business days.
- Disbursement occurs within 1 business day of approval.

## Common escalations

- Loans for customers with `risk_tier = HIGH` always require manual
  underwriting review regardless of amount.
- Declined applicants may appeal once; appeals route to a senior
  underwriter and do not re-run automated scoring.
