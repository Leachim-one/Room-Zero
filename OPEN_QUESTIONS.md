# Open Questions for Michael (`OPEN_QUESTIONS.md`)

1. **`docs/AI_META_ADS.pdf` file**: The file was not found in the workspace. When you drop `AI_META_ADS.pdf` into `docs/AI_META_ADS.pdf` (or paste Chapters 4–14 inside Ventures → Chapters → Import), the Venture chapter slots will attach it directly.
2. **Dedicated Production Keys (`server/.env`)**: Before production deployment, please generate and add:
   - `TREASURY_ENCRYPTION_KEY` (64-char hex for dedicated AES-256-GCM field encryption)
   - `GEMINI_API_KEY` (for Gemini Igbo speech & audio pronunciation checks)
   - `TELEGRAM_WEBHOOK_SECRET` and `TELEGRAM_ALLOWED_USER_IDS` (if switching Telegram from polling to webhook)
   - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (for browser Web Push)
3. **Treasury Rename Preference**: Treasury is currently labelled **Treasury** with `/finance` on Telegram. Let me know if you want the navbar label renamed (e.g., `Finances` or `Vault`).
4. **`@thepawnwise` Takeaways**: Because scraping YouTube without your curated selection can miss what resonates with you (and we never fabricate quotes), the Wisdom Library ships with a clean `@thepawnwise` note importer so you can paste your favourite video links and takeaways directly.
5. **Nigerian Bank Linking**: No third-party bank aggregator (Mono/Okra) is wired due to business KYB fees and credential-sharing risks. Confirm if you ever want to evaluate one later; meanwhile bank-alert paste, Telegram `/finance` forward, and CSV import work across all Nigerian banks and wallets.
