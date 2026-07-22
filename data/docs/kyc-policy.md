# KYC Verification Policy

All new retail and business customers must complete Know Your Customer (KYC)
verification before any account can be moved out of `PENDING` status.

## Verification steps

1. Collect government-issued ID and proof of address.
2. Run identity against the sanctions and PEP (politically exposed persons)
   watchlists via the compliance screening service.
3. For SME and CORPORATE segments, additionally collect beneficial ownership
   documentation for any owner holding 25% or more of the entity.
4. Assign a `risk_tier` (LOW, MEDIUM, HIGH) based on the screening outcome and
   the customer's declared source of funds.

## Re-verification triggers

- KYC records expire 24 months after verification and move to `EXPIRED`.
- A change in beneficial ownership, address, or risk tier trigger requires
  re-verification within 30 days.
- Any transaction flagged by monitoring for a HIGH risk_tier customer pauses
  outbound transfers until re-verification completes.

## Ownership

The Compliance team owns this policy. Engineering owns the automated
screening integration; any change to screening providers requires a
Compliance sign-off before deployment.
