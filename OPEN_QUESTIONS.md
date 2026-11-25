# Open Questions Collected During Overnight Run

These non-blocking questions came up while choosing safe sensible defaults across Phases A1–A10 (every default chosen is documented in `DECISIONS.md`):

1. **Optional Extra AI & PageSpeed API Keys (`server/.env`)**:
   - The unified AI gateway (`server/src/services/aiGateway.service.js`) is wired for Groq primary models (`openai/gpt-oss-120b`, `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `allam-2-7b`) and supports optional free-tier fallback keys (`GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `MISTRAL_API_KEY`, `COHERE_API_KEY`) plus optional `PAGESPEED_API_KEY` for Online Opportunities site audits. The app boots and passes all tests cleanly with Groq-only. Do you want to add any of those optional keys in `server/.env`?
2. **`cs.opportunities` Default Feature Toggle State**:
   - The 4th CS Track view (`Online Opportunities`) is registered orthogonally in the Settings feature-toggle registry (`cs.opportunities`) and currently defaults to **enabled** so it is visible right away. Would you prefer it enabled by default or turned off until needed?
3. **Telegram Routine Windows & Internship Schedule**:
   - Default wake/morning plan, night wind-down, and internship busy-block presets are editable in Settings -> Telegram Hub, while enforcing a deterministic `>= 7 hours` (420 min) minimum sleep gap. Do you want to tweak your exact weekday internship commute/work hours or check-in times in Settings once you review the branch?
4. **Testing Outdoor Cardio GPS on Smartphone vs Desktop**:
   - Desktop browsers without hardware GPS fall back to coarse IP location (often `> 50m` or offset by several km). Phase A9 blocks outdoor starts on coarse fixes (`> 50m`) and lets you click `"Retry location"` or `"Set my start point on the map"`. For live outdoor testing on your phone over Wi-Fi, modern mobile browsers still require HTTPS (`ngrok` / Cloudflare Tunnel) rather than plain LAN `http://`.
