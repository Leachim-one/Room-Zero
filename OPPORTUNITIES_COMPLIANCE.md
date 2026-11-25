# Online Opportunities Hub — Nigeria & Benin Compliance Policy (`OPPORTUNITIES_COMPLIANCE.md`)

> **Verified Date:** November 2026  
> **Scope:** `/cs?view=opportunities` (`cs.opportunities`) lead discovery, public business website audits, and manual outreach drafts across Nigeria & Benin Republic.

---

## 1. Verified Governing Data-Protection Frameworks

1. **Nigeria — Nigeria Data Protection Act, 2023 (NDPA)**
   - **Supervisory Authority:** Nigeria Data Protection Commission (**NDPC**), established under Section 4 of the NDPA 2023 (replacing the prior 2019 NDPR framework).
   - **Practical Rules Applied in Room Zero:**
     - **Lawful Basis & Data Minimization:** Only publicly published business-level contact records (business name, website URL, official public business phone/email listed by the business itself) are fetched or saved — never personal private residential data or personal social media accounts.
     - **Objection & Erasure:** Every saved business lead has an instant delete control inside the app (`DELETE /api/v1/cs-mentor/opportunities-hub/leads/:leadId`), and user resets cleanly wipe `CsOpportunityLead`.

2. **Benin Republic — Loi n° 2017-20 portant Code du Numérique (Livre V), amended by Loi n° 2020-35**
   - **Supervisory Authority:** Autorité de Protection des Données à caractère Personnel (**APDP**, `apdp.bj`).
   - **Practical Rules Applied in Room Zero:**
     - Strict minimization to public B2B entity metadata via open-data OpenStreetMap Overpass tags (`name`, `website`, `contact:website`, `phone`, `contact:email`).
     - No automated bulk unsolicited electronic prospecting: Room Zero NEVER auto-sends WhatsApp messages, SMS, or cold emails. The engineer personally reviews evidence and clicks/sends manually if appropriate, providing a plain opt-out closing line in bilingual EN/FR drafts.

---

## 2. Legitimate Technical & Scraping Boundaries

- **Authorized Sources Only:** OpenStreetMap data via Overpass API with an explicit identifying `User-Agent` (`RoomZero-OpportunitiesHub/1.0`), short server-side response caching to stay gentle on public infrastructure, and user-initiated single-URL public site audits.
- **Strictly Prohibited:** Automated scraping of logged-in LinkedIn profiles, Facebook/Instagram accounts, Google Maps UI scraping against Terms of Service, bypass of paywalls/CAPTCHAs, or collecting private individuals' numbers/emails.
- **SSRF Protection:** Every user-submitted audit URL is parsed cleanly, restricted to public `http://` or `https://` hosts, and blocked against `localhost`, loopback (`127.0.0.0/8`, `::1`), RFC1918 private subnets (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), and cloud link-local metadata (`169.254.0.0/16`) before issuing outbound requests.
