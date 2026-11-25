# Room Zero — Software Engineering Portfolio & Build Standards (`BUILD_STANDARDS.md`)

> **Effective Date:** November 2026  
> **Scope:** Authoritative benchmarks governing beginner-to-junior projects on `/cs?view=build`, automated repository checks, and Mentor Build coaching.

---

## 1. Authoritative World Standards Referenced

1. **The Twelve-Factor App** (`https://12factor.net`)
   - *Applied rules:* Configuration stored strictly in environment variables (never hardcoded tokens or secrets committed to Git); explicit `package.json` dependency declarations; clear dev/prod parity and documented startup commands.
2. **OWASP Top 10 & ASVS Level 1** (`https://owasp.org/www-project-top-ten/`, `https://owasp.org/www-project-application-security-verification-standard/`)
   - *Applied rules:* Strict input validation (`zod` or server schemas) on all request boundaries, zero committed `.env` credentials, safe external URL validation (SSRF rejection for private/loopback IP ranges), and explicit auth checks on user data.
3. **W3C Web Content Accessibility Guidelines (WCAG) 2.1 Level AA** (`https://www.w3.org/TR/WCAG21/`)
   - *Applied rules:* Semantic HTML landmarks, descriptive `<title>`, accessible form `<label>`/ARIA attributes, visible keyboard focus states, legible dark & light contrast, and responsive layouts verified on desktop (`1920px`) and mobile (`390px`).
4. **Automated Testing Pyramid & Continuous Integration** (Martin Fowler / GitHub Actions standard)
   - *Applied rules:* Fast deterministic unit/integration tests covering critical logic & edge cases, plus automated CI workflow checks (`.github/workflows/*.yml`) verifying build and test execution on push.
5. **Conventional Commits & Clean Git History** (`https://www.conventionalcommits.org`)
   - *Applied rules:* Focused commits describing *why* changes exist (no giant `"update"` / `"fix"` dumps or `node_modules` / secret leaks), paired with clean `.gitignore` hygiene.
6. **Scoped MVP, Acceptance Criteria & Definition of Done**
   - *Applied rules:* Never start multi-service projects without passing prerequisite language/data concepts; define clear acceptance criteria upfront; consider a build "done" only when README setup, tests, clean UI/responsive checks, and live deployment proof exist together.

---

## 2. Weighted 0–100 Build Rubric

| Criterion | Weight | Pass Evidence |
|---|---|---|
| **README & Case Study Clarity** | `20 pts` | Explains the problem solved, tech stack, exact local setup steps, and design trade-offs (`>= 300` chars). |
| **Automated Tests** | `20 pts` | Dedicated `test/` or `*.test.*` suite + real `npm test` script verifying logic/routes cleanly. |
| **Continuous Integration / Automation** | `15 pts` | `.github/workflows/*.yml` or automated lint/build verification pipeline present. |
| **Clean Git History & Secret Hygiene** | `15 pts` | Meaningful commit messages (`>= 3` commits) and zero committed secrets/`.env` leaks. |
| **Live Deployment Proof** | `15 pts` | Working public demo URL or repo `homepage` serving cleanly without crashing. |
| **Security & Accessibility Basics** | `15 pts` | Explicit validation/gitignore hygiene and semantic responsive UI notes or WCAG checks. |

**Grade Bands:**
- `75–100`: **Portfolio-Ready**
- `50–74`: **Approaching Standard** (fix top 3 gaps before sharing with recruiters/clients)
- `0–49`: **Needs Foundation Work** (finish prerequisite stages or add README + tests + clean commits first)

---

## 3. Prerequisite Gate Policy

Learners in Stages 1–3 (`variables`, `operators`, `conditionals`) stay focused on tiny hand-written exercises until prerequisite mastery reaches `>= 70%`. Portfolio MVPs unlock progressively so every line shipped is understood by the engineer.
