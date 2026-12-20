# Scam Shield

Warns about likely Discord scams with plain-English reasons. All checks run **locally** in the
client; no message content is sent anywhere, and warning history stores reasons and ids only,
never message text.

## What it detects

- Fake Nitro / gift / giveaway offers and free gift-card or currency lures
- QR-login scams and requests for passwords, tokens or verification codes
- Lookalike domains (e.g. `discorcl-gift.example`, `steamcommunlty.example`), punycode domains
  and link shorteners that hide the real destination
- Fake Discord staff / "I accidentally reported you" messages
- Crypto, investment and job scams
- Suspicious attachments, including double extensions like `invoice.pdf.exe`
- New accounts sending links or files, and non-friends sending links in DMs
- Impersonators copying a friend's name (and avatar) from a different account

## How it behaves

- Messages are scored by transparent local rules in `scoring.ts`. Each point comes with a reason
  you can read by tapping the shield badge under the message.
- Balanced sensitivity (default) only flags medium and high risk; low risk stays quiet.
- High-risk arrivals can show a notification. The badge modal lets you copy a suspicious link
  instead of opening it, mark the message safe, or trust the sender/domain.
- Settings include DM/server toggles, trusted senders and domains, and recent warning history.
- Every edited message is reassessed, so a benign message edited into a high-risk scam still
  warns. Marking a message safe dismisses that exact content only; editing it reassesses it.

## Known limitations

- Link clicks are not intercepted: raw DOM manipulation is against the plugin rules, and Discord's
  own untrusted-domain popup still applies. The badge and modal warn before you click and show the
  real domain. Intercepting clicks cleanly would need a patch on Discord's link handling, which
  should be researched in a live session before shipping.
- Rules are heuristics. Legitimate giveaways and new community members can occasionally be flagged;
  use Mark as safe / Trust sender for those.
- Scam wording changes over time, so the phrase and domain lists in `scoring.ts` need occasional updates.
