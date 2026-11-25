import { z } from 'zod';
import { aiGateway } from './aiGateway.service.js';
import { SITE_TYPES, classifySiteType, getRelevanceProfile } from '../config/siteAuditProfiles.js';

export const auditFindingEvidenceSchema = z.object({
  url: z.string().min(4).max(600),
  value_or_snippet: z.string().min(3).max(500),
});

export const auditFindingSchema = z.object({
  id: z.string().min(2).max(80),
  category: z.string().min(2).max(60),
  severity: z.enum(['high', 'medium', 'low']),
  title: z.string().min(5).max(180),
  evidence: z.array(auditFindingEvidenceSchema).min(1),
  why_it_matters: z.string().min(10).max(600),
  suggested_fix: z.string().min(10).max(600),
  effort: z.enum(['S', 'M', 'L']),
  confidence: z.enum(['observed', 'inferred']),
});

export const auditReportSchema = z.object({
  site_type: z.enum(SITE_TYPES),
  summary: z.string().min(20).max(1200),
  strengths: z.array(z.string().min(3).max(300)),
  findings: z.array(auditFindingSchema),
  best_first_pitch: z.object({
    title: z.string().min(4).max(180),
    why: z.string().min(10).max(600),
    what_i_would_build: z.string().min(10).max(600),
    demo_idea: z.string().min(10).max(400),
  }),
  not_verified: z.array(z.string().min(3).max(400)),
});

const SEVERITY_RANK = { high: 3, medium: 2, low: 1 };

function collectKnownEvidenceUrls(evidence = {}) {
  const urls = new Set();
  const add = (val) => {
    if (typeof val === 'string' && /^https?:\/\//i.test(val.trim())) {
      urls.add(val.trim());
    }
  };
  add(evidence?.basics?.inputUrl);
  add(evidence?.basics?.finalUrl);
  (evidence?.collectedUrls || []).forEach(add);
  (evidence?.basics?.pagesCrawled || []).forEach((p) => add(p?.url));
  (evidence?.links?.freeHostedOfficialFlows || []).forEach((x) => {
    add(x?.url);
    add(x?.sourceUrl);
  });
  (evidence?.links?.nonStandardPortUrls || []).forEach((x) => {
    add(x?.url);
    add(x?.sourceUrl);
  });
  (evidence?.links?.httpLinksOnHttpsPages || []).forEach((x) => {
    add(x?.url);
    add(x?.sourceUrl);
  });
  (evidence?.links?.brokenLinks || []).forEach((x) => {
    add(x?.url);
    add(x?.sourceUrl);
  });
  (evidence?.links?.portalFragmentation?.portalLinks || []).forEach((x) => {
    add(x?.sampleUrl);
    add(x?.sourceUrl);
  });
  (evidence?.freshness?.staleNavLabels || []).forEach((x) => add(x?.sourceUrl));
  (evidence?.freshness?.unrelatedItemsInNews || []).forEach((x) => {
    add(x?.href);
    add(x?.sourceUrl);
  });
  (evidence?.contentGaps?.feeLinks || []).forEach((x) => {
    add(x?.url);
    add(x?.sourceUrl);
  });
  (evidence?.contentGaps?.unsourcedClaims || []).forEach((x) => add(x?.sourceUrl));
  (evidence?.conversionAndContact?.whatsappLinks || []).forEach((x) => add(x?.url));
  (evidence?.conversionAndContact?.bookingOrOrderLinks || []).forEach((x) => add(x?.url));
  add(evidence?.conversionAndContact?.contactPageUrl);
  add(evidence?.security?.privacyPolicyUrl);
  return urls;
}

function mapFindingCategoryToProfileKey(category = '', title = '') {
  const txt = `${category} ${title}`.toLowerCase();
  if (/whatsapp/.test(txt)) return 'whatsappCta';
  if (/book|reservation|appointment/.test(txt)) return 'onlineBooking';
  if (/checkout|cart|paystack|flutterwave|fedapay|payment/.test(txt)) return 'checkoutPayments';
  if (/fee|tuition|pricing/.test(txt)) return 'feeClarity';
  if (/port|portal|fragment|subdomain/.test(txt)) return 'portalsAndPorts';
  if (/vercel|netlify|github\.io|free[\s-]?host|unofficial host/.test(txt)) return 'freeHostedFlows';
  if (/stale|outdated|2025|workshop|freshness/.test(txt)) return 'freshnessStaleNav';
  if (/news.*job|job.*news|vacanc|unrelated.*news|editorial/.test(txt)) return 'newsMixing';
  if (/unsourced|ranking|employment|claim|citation/.test(txt)) return 'unsourcedClaims';
  if (/https|hsts|csp|x-frame|mixed|security|privacy/.test(txt)) return 'securityHeaders';
  if (/broken|404|500|dead link|reachable/.test(txt)) return 'brokenLinks';
  if (/seo|sitemap|robots|json-ld|heading|h1|meta/.test(txt)) return 'seoStructuredData';
  if (/a11y|accessib|alt|label|lang/.test(txt)) return 'accessibility';
  if (/french|francais|bilingual/.test(txt)) return 'frenchLanguageBenin';
  if (/performance|pagespeed|weight|mobile|viewport|video/.test(txt)) return 'mobilePerformance';
  if (/contact|phone|email|address/.test(txt)) return 'contactClarity';
  return null;
}

function shouldAllowFindingForProfile(finding, profile) {
  const key = mapFindingCategoryToProfileKey(finding?.category, finding?.title);
  if (!key) return true;
  const relevance = profile?.checks?.[key] || 'medium';
  return relevance !== 'skip';
}

function severityFromRelevance(baseSeverity, relevance) {
  if (relevance === 'low' && baseSeverity === 'high') return 'medium';
  if (relevance === 'low' && baseSeverity === 'medium') return 'low';
  return baseSeverity;
}

/**
 * Deterministic evidence-driven report builder: guarantees 100% grounded findings with exact URLs
 * and zero false positives, serving both as fallback when LLM is busy and baseline completeness guard.
 */
export function buildDeterministicAuditReport(evidence, siteTypeOverride = null) {
  const siteType = siteTypeOverride || classifySiteType(evidence);
  const profile = getRelevanceProfile(siteType);
  const homeUrl = evidence?.basics?.finalUrl || evidence?.basics?.inputUrl || 'https://unknown.example';
  const findings = [];
  const strengths = [];

  if (evidence?.security?.isHttps) {
    strengths.push(`Primary domain serves traffic over HTTPS (${homeUrl}).`);
  }
  if ((evidence?.basics?.pagesCrawled || []).length > 1) {
    strengths.push(
      `Crawled ${evidence.basics.pagesCrawled.length} pages cleanly (${evidence.basics.title || 'clear page titles present'}).`
    );
  }
  if (evidence?.basics?.viewport) {
    strengths.push('Responsive mobile viewport meta tag is configured.');
  }
  if ((evidence?.seoAndStructuredData?.jsonLdTypes || []).length > 0) {
    strengths.push(
      `Includes structured JSON-LD schema (${evidence.seoAndStructuredData.jsonLdTypes.join(', ')}).`
    );
  }
  if (evidence?.conversionAndContact?.contactPageUrl || (evidence?.conversionAndContact?.publicEmails || []).length > 0) {
    strengths.push('Exposes official institutional contact details cleanly.');
  }

  const pushFinding = (profileKey, finding) => {
    const relevance = profile?.checks?.[profileKey] || 'medium';
    if (relevance === 'skip') return;
    if (!finding.evidence || finding.evidence.length === 0) return;
    findings.push({
      ...finding,
      severity: severityFromRelevance(finding.severity, relevance),
    });
  };

  if (!evidence?.basics?.reachable) {
    findings.push({
      id: 'site_unreachable',
      category: 'Availability',
      severity: 'high',
      title: `Primary URL failed to load (${evidence?.basics?.statusCode || evidence?.basics?.fetchError || 'network error'})`,
      evidence: [{ url: homeUrl, value_or_snippet: evidence?.basics?.fetchError || `HTTP ${evidence?.basics?.statusCode}` }],
      why_it_matters: 'Visitors and search engines cannot complete key tasks when the main domain returns errors.',
      suggested_fix: 'Inspect origin web server logs, TLS configuration, and DNS health before running campaigns.',
      effort: 'M',
      confidence: 'observed',
    });
  }

  // 1. Official flows hosted on free domains (e.g. apply-pg-bowen.vercel.app)
  const freeFlows = evidence?.links?.freeHostedOfficialFlows || [];
  if (freeFlows.length > 0) {
    const hostList = Array.from(new Set(freeFlows.map((f) => f.host))).join(', ');
    pushFinding('freeHostedFlows', {
      id: 'free_hosted_official_flows',
      category: 'Trust & Infrastructure',
      severity: 'high',
      title: `Official user flow hosted on free hobby domain (${hostList})`,
      evidence: freeFlows.slice(0, 4).map((f) => ({
        url: f.url,
        value_or_snippet: `Link "${f.anchorText}" -> ${f.url} (linked from ${f.sourceUrl})`,
      })),
      why_it_matters:
        profile?.rationale?.freeHostedFlows ||
        `Sending users from an official ${profile.label} site onto free third-party subdomains (${hostList}) lowers institutional trust and looks indistinguishable from phishing clones.`,
      suggested_fix: `Bind a dedicated custom subdomain under your primary domain (for example, apply.${new URL(homeUrl).hostname.replace(/^www\./, '')}) with HTTPS and matching branding.`,
      effort: 'S',
      confidence: 'observed',
    });
  }

  // 2. Non-standard ports (e.g., 8443, 8383, 83)
  const portUrls = evidence?.links?.nonStandardPortUrls || [];
  if (portUrls.length > 0) {
    const ports = Array.from(new Set(portUrls.map((p) => p.port))).join(', ');
    pushFinding('portalsAndPorts', {
      id: 'non_standard_ports',
      category: 'Infrastructure & Reliability',
      severity: 'high',
      title: `Public links expose raw non-standard network ports (${ports})`,
      evidence: portUrls.slice(0, 5).map((p) => ({
        url: p.url,
        value_or_snippet: `"${p.anchorText}" points to port :${p.port} (${p.url}) on ${p.sourceUrl}`,
      })),
      why_it_matters:
        profile?.rationale?.portalsAndPorts ||
        `Corporate, campus, and mobile carrier firewalls frequently block non-standard ports (${ports}), breaking portal or library access for legitimate users.`,
      suggested_fix: `Place those internal services behind an HTTPS reverse proxy (Nginx/Caddy/Cloudflare) mapped cleanly to standard port 443 on dedicated subdomains.`,
      effort: 'M',
      confidence: 'observed',
    });
  }

  // 3. Fees / pricing split across separate pages per level
  const feeLinks = evidence?.contentGaps?.feeLinks || [];
  if (evidence?.contentGaps?.feesSplitAcrossPages && feeLinks.length >= 2) {
    pushFinding('feeClarity', {
      id: 'split_fee_schedules',
      category: 'Information Architecture',
      severity: 'high',
      title: `Fee schedules split across ${feeLinks.length} separate pages/links`,
      evidence: feeLinks.slice(0, 5).map((f) => ({
        url: f.url,
        value_or_snippet: `Fee link "${f.text}" found on ${f.sourceUrl}`,
      })),
      why_it_matters:
        profile?.rationale?.feeClarity ||
        'Prospective students, parents, or buyers must bounce across multiple pages to compare total costs by level/program.',
      suggested_fix: 'Build one unified filterable fee & pricing matrix page (filter by programme, level, and entry mode) plus downloadable PDFs.',
      effort: 'M',
      confidence: 'observed',
    });
  }

  // 4. Stale year labels in navigation / prominent headings
  const staleLabels = evidence?.freshness?.staleNavLabels || [];
  if (staleLabels.length > 0) {
    pushFinding('freshnessStaleNav', {
      id: 'stale_nav_year_labels',
      category: 'Freshness & Governance',
      severity: 'medium',
      title: `Stale prior-year navigation label(s) (${staleLabels.map((s) => `${s.yearFound}`).join(', ')}) active in ${evidence?.freshness?.referenceYear}`,
      evidence: staleLabels.slice(0, 4).map((s) => ({
        url: s.sourceUrl,
        value_or_snippet: `${s.location}: "${s.text}"${s.href ? ` (${s.href})` : ''}`,
      })),
      why_it_matters:
        profile?.rationale?.freshnessStaleNav ||
        'Keeping past-year workshops, intakes, or campaign items in top menus signals neglected site maintenance to visitors.',
      suggested_fix: 'Archive past-year event links under a dated Past Events section and keep top-level menus focused on current-year programmes.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  // 5. Unrelated items (job adverts) mixed into news/blog feeds
  const newsMixed = evidence?.freshness?.unrelatedItemsInNews || [];
  if (newsMixed.length > 0) {
    pushFinding('newsMixing', {
      id: 'job_adverts_in_news',
      category: 'Content Structure',
      severity: 'medium',
      title: `Recruitment / job adverts mixed directly into news feed (${newsMixed.length} item(s))`,
      evidence: newsMixed.slice(0, 4).map((n) => ({
        url: n.href || n.sourceUrl,
        value_or_snippet: `News feed item "${n.title}" matched "${n.matchedKeyword}" on ${n.sourceUrl}`,
      })),
      why_it_matters:
        profile?.rationale?.newsMixing ||
        'Bundling recruitment notices into general news clutters editorial updates and hides active vacancies from job applicants.',
      suggested_fix: 'Create a dedicated Careers / Vacancies page with structured open-role status badges and move job adverts out of general news.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  // 6. Unsourced rankings or employment percentage claims
  const claims = evidence?.contentGaps?.unsourcedClaims || [];
  if (claims.length > 0) {
    pushFinding('unsourcedClaims', {
      id: 'unsourced_ranking_or_outcome_claims',
      category: 'Credibility & Evidence',
      severity: 'medium',
      title: `Ranking or outcome claim(s) displayed without survey dates or cited sources`,
      evidence: claims.slice(0, 4).map((c) => ({
        url: c.sourceUrl,
        value_or_snippet: `"${c.snippet}" (${[c.missingDate ? 'no year' : null, c.missingSource ? 'no cited source' : null].filter(Boolean).join(', ')})`,
      })),
      why_it_matters:
        profile?.rationale?.unsourcedClaims ||
        'High-stakes institutional rankings or employment statistics without a survey year and publisher citation read as unverified marketing copy.',
      suggested_fix: 'Attach explicit attribution (ranking body/methodology/tracer survey name + publication year + link) right under each claim.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  // 7. Broken links (HEAD -> GET)
  const broken = evidence?.links?.brokenLinks || [];
  if (broken.length > 0) {
    pushFinding('brokenLinks', {
      id: 'broken_links_detected',
      category: 'Reliability',
      severity: 'high',
      title: `${broken.length} broken link(s) detected during crawl`,
      evidence: broken.slice(0, 5).map((b) => ({
        url: b.url,
        value_or_snippet: `${b.url} returned ${b.status ? `HTTP ${b.status}` : b.error} (linked from ${b.sourceUrl})`,
      })),
      why_it_matters: 'Dead navigation or resource links frustrate visitors trying to complete admissions, purchases, or inquiries.',
      suggested_fix: 'Repair destination URLs, configure 301 redirects for moved content, or remove retired links.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  // 8. Portal / subdomain fragmentation
  const portalHosts = evidence?.links?.portalFragmentation?.distinctPortalHosts || [];
  if (portalHosts.length >= 3) {
    pushFinding('portalsAndPorts', {
      id: 'multi_portal_fragmentation',
      category: 'User Journey',
      severity: 'medium',
      title: `User journey fragmented across ${portalHosts.length} separate portal hosts`,
      evidence: (evidence?.links?.portalFragmentation?.portalLinks || []).slice(0, 4).map((p) => ({
        url: p.sampleUrl,
        value_or_snippet: `Host ${p.host} for "${p.anchorText || 'portal flow'}" (${p.sourceUrl})`,
      })),
      why_it_matters: 'Users navigating separate portals, payment hosts, and domains hit inconsistent logins and lose context mid-journey.',
      suggested_fix: 'Consolidate key entry links into one unified Portals Hub with clear status labels and single domain branding.',
      effort: 'M',
      confidence: 'observed',
    });
  }

  // 9. Mixed HTTP content / insecure transport / missing security headers
  if (!evidence?.security?.isHttps) {
    pushFinding('securityHeaders', {
      id: 'missing_https',
      category: 'Security',
      severity: 'high',
      title: 'Primary website does not enforce HTTPS',
      evidence: [{ url: homeUrl, value_or_snippet: `Final URL scheme is HTTP (${homeUrl})` }],
      why_it_matters: 'Modern browsers mark HTTP pages "Not Secure", deterring logins, payments, and contact submissions.',
      suggested_fix: 'Install a free TLS certificate (Let\'s Encrypt / Cloudflare) and enforce 301 HTTP->HTTPS redirects.',
      effort: 'S',
      confidence: 'observed',
    });
  } else if ((evidence?.links?.httpLinksOnHttpsPages || []).length > 0 || (evidence?.security?.mixedContent || []).length > 0) {
    const httpItems = [
      ...(evidence?.security?.mixedContent || []).map((m) => ({ url: m.sourceUrl, value_or_snippet: `Mixed ${m.tag} over http:// (${m.url})` })),
      ...(evidence?.links?.httpLinksOnHttpsPages || []).map((l) => ({ url: l.sourceUrl, value_or_snippet: `Insecure http:// link "${l.anchorText}" -> ${l.url}` })),
    ];
    pushFinding('securityHeaders', {
      id: 'insecure_http_links_or_assets',
      category: 'Security',
      severity: 'medium',
      title: 'HTTPS pages link to or load plain HTTP endpoints',
      evidence: httpItems.slice(0, 4),
      why_it_matters: 'Mixed HTTP resources or plain-HTTP handoffs break browser padlock trust and expose users on public Wi-Fi.',
      suggested_fix: 'Upgrade internal endpoints and assets to HTTPS cleanly.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  if (evidence?.security?.isHttps && (!evidence?.security?.hsts || !evidence?.security?.csp)) {
    const missingHdrs = [
      !evidence.security.hsts ? 'Strict-Transport-Security (HSTS)' : null,
      !evidence.security.csp ? 'Content-Security-Policy (CSP)' : null,
      !evidence.security.xFrameOptions ? 'X-Frame-Options' : null,
    ].filter(Boolean);
    pushFinding('securityHeaders', {
      id: 'missing_security_headers',
      category: 'Security',
      severity: 'low',
      title: `Missing HTTP hardening headers (${missingHdrs.join(', ')})`,
      evidence: [{ url: homeUrl, value_or_snippet: `Response headers missing: ${missingHdrs.join(', ')}` }],
      why_it_matters: 'Standard security headers prevent clickjacking and protocol downgrade attacks on login/form pages.',
      suggested_fix: 'Configure HSTS, X-Frame-Options, and baseline Content-Security-Policy headers in Nginx/CDN.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  if (!evidence?.basics?.viewport) {
    pushFinding('mobilePerformance', {
      id: 'missing_mobile_viewport',
      category: 'Mobile UX',
      severity: 'high',
      title: 'Missing <meta name="viewport"> tag for responsive mobile rendering',
      evidence: [{ url: homeUrl, value_or_snippet: 'No <meta name="viewport"> tag found in homepage <head>' }],
      why_it_matters: 'Smartphones render pages zoomed-out like a tiny desktop screen without a viewport meta directive.',
      suggested_fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0"> and test cleanly at 390px width.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  // 10. Language check for Benin
  if (evidence?.language?.missingFrenchForBenin) {
    pushFinding('frenchLanguageBenin', {
      id: 'missing_french_benin',
      category: 'Localization',
      severity: 'high',
      title: 'Missing French language content for Benin target audience',
      evidence: [{
        url: homeUrl,
        value_or_snippet: `<html lang="${evidence?.language?.htmlLang || 'unset'}"> and detected languages [${(evidence?.language?.detectedLanguages || []).join(', ') || 'none'}]`,
      }],
      why_it_matters: 'Customers and partners in Benin expect clear French navigation, pricing, and trust disclosures.',
      suggested_fix: 'Add proper French copy (or an EN/FR switcher with hreflang) across key landing, service, and contact pages.',
      effort: 'M',
      confidence: 'observed',
    });
  }

  // 11. Site-type-relevant conversion checks ONLY when profile weight is high/medium
  if (['high', 'medium'].includes(profile?.checks?.whatsappCta) && (evidence?.conversionAndContact?.whatsappLinks || []).length === 0) {
    pushFinding('whatsappCta', {
      id: 'missing_whatsapp_cta_sme',
      category: 'Conversion',
      severity: profile.checks.whatsappCta === 'high' ? 'high' : 'medium',
      title: `Missing direct WhatsApp inquiry CTA for ${profile.label}`,
      evidence: [{ url: homeUrl, value_or_snippet: 'Zero wa.me / WhatsApp chat links across crawled pages' }],
      why_it_matters: profile?.rationale?.whatsappCta || 'Local customers on mobile expect instant WhatsApp inquiry access before ordering or booking.',
      suggested_fix: 'Add a clear WhatsApp click-to-chat CTA with pre-filled inquiry context above the fold and in the footer.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  if (profile?.checks?.onlineBooking === 'high' && (evidence?.conversionAndContact?.bookingOrOrderLinks || []).length === 0 && (evidence?.conversionAndContact?.forms || []).length === 0) {
    pushFinding('onlineBooking', {
      id: 'missing_online_booking',
      category: 'Conversion',
      severity: 'high',
      title: `No online booking or appointment flow found for ${profile.label}`,
      evidence: [{ url: homeUrl, value_or_snippet: 'No booking links or appointment request form found across crawled pages' }],
      why_it_matters: profile?.rationale?.onlineBooking || 'Visitors ready to schedule must hunt manually for a phone number after hours.',
      suggested_fix: 'Add a lightweight appointment/reservation form with date preference and instant confirmation.',
      effort: 'M',
      confidence: 'observed',
    });
  }

  if (profile?.checks?.checkoutPayments === 'high' && (evidence?.conversionAndContact?.paymentProviders || []).length === 0) {
    pushFinding('checkoutPayments', {
      id: 'missing_local_payment_integration',
      category: 'Payments',
      severity: 'high',
      title: 'No trusted local payment provider detected (Paystack / Flutterwave / FedaPay / Mobile Money)',
      evidence: [{ url: homeUrl, value_or_snippet: 'No Paystack, Flutterwave, FedaPay, or Mobile Money checkout signals observed' }],
      why_it_matters: profile?.rationale?.checkoutPayments || 'Buyers drop off without familiar Nigerian/Beninese card or Mobile Money checkout options.',
      suggested_fix: 'Integrate Paystack/Flutterwave (NG) or FedaPay/KKiaPay/Mobile Money (BJ) checkout links cleanly.',
      effort: 'M',
      confidence: 'inferred',
    });
  }

  // 12. Accessibility & SEO hygiene (non-generic, citing exact URLs & counts)
  if ((evidence?.accessibility?.missingAltCount || 0) > 3) {
    findings.push({
      id: 'missing_image_alt_text',
      category: 'Accessibility & SEO',
      severity: 'low',
      title: `${evidence.accessibility.missingAltCount} image(s) missing alt text (${evidence?.seoAndStructuredData?.imageAltCoverage?.coveragePct ?? 0}% coverage)`,
      evidence: [{
        url: homeUrl,
        value_or_snippet: `${evidence.accessibility.missingAltCount} of ${evidence?.seoAndStructuredData?.imageAltCoverage?.totalImages || 0} crawled images lack descriptive alt attributes`,
      }],
      why_it_matters: 'Screen-reader users and image search indexers lose context on key programme or product visuals.',
      suggested_fix: 'Populate concise alt attributes on informational images and empty alt="" on decorative icons.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  if ((evidence?.seoAndStructuredData?.headingIssues || []).length > 0) {
    const hi = evidence.seoAndStructuredData.headingIssues[0];
    pushFinding('seoStructuredData', {
      id: 'heading_hierarchy_issue',
      category: 'SEO & Accessibility',
      severity: 'low',
      title: `Page heading hierarchy issue on ${hi.url} (${hi.issue})`,
      evidence: evidence.seoAndStructuredData.headingIssues.slice(0, 3).map((h) => ({
        url: h.url,
        value_or_snippet: `${h.issue} on ${h.url}`,
      })),
      why_it_matters: 'Search engines and assistive technologies rely on one clear <h1> per page to identify page intent.',
      suggested_fix: 'Use a single semantic <h1> describing the page subject and nest subsections under <h2>/<h3>.',
      effort: 'S',
      confidence: 'observed',
    });
  }

  findings.sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0));

  const topFinding = findings[0];
  const bestPitch = buildTailoredFirstPitch(siteType, findings, homeUrl);
  const crawledCount = (evidence?.basics?.pagesCrawled || []).length;

  const summary = findings.length > 0
    ? `Audited ${crawledCount || 1} page(s) of this ${profile.label.toLowerCase()} site (${homeUrl}). ${strengths[0] || 'Core landing content loads.'} Highest-priority gap: ${topFinding.title}.`
    : `Audited ${crawledCount || 1} page(s) on ${homeUrl} (${profile.label}); baseline HTTPS, link hygiene, and structure look clean with minor polish opportunities.`;

  return {
    site_type: siteType,
    summary,
    strengths: strengths.length > 0 ? strengths : ['Domain responds cleanly with basic HTML structure.'],
    findings,
    best_first_pitch: bestPitch,
    not_verified: evidence?.notVerifiedReasons?.length
      ? evidence.notVerifiedReasons
      : ['Authenticated behind-login portals and interactive payment callbacks were not tested.'],
  };
}

function buildTailoredFirstPitch(siteType, findings = [], homeUrl = '') {
  const hasFreeHost = findings.some((f) => f.id === 'free_hosted_official_flows');
  const hasPorts = findings.some((f) => f.id === 'non_standard_ports');
  const hasSplitFees = findings.some((f) => f.id === 'split_fee_schedules');
  const hasStaleOrMixed = findings.some((f) => ['stale_nav_year_labels', 'job_adverts_in_news'].includes(f.id));

  if (siteType === 'university/school' && (hasFreeHost || hasPorts || hasSplitFees)) {
    return {
      title: 'Unified Admissions & Student Fees Hub (Custom Domain + Consolidated Matrix)',
      why: 'Prospects comparing tuition or applying to postgraduate programmes hit fragmented domains, non-standard port URLs, and multi-page fee hunts.',
      what_i_would_build:
        'A fast unified Admissions & Fees Micro-Hub mapped cleanly under your official university subdomain, consolidating level-by-level fee filters, direct HTTPS portal links, and dated accreditation citations.',
      demo_idea: `Interactive 1-page prototype showing a unified Undergraduate/PG Fee Calculator & clean custom-subdomain Admissions gateway replacing broken ports and free-tier links (${homeUrl}).`,
    };
  }
  if (hasStaleOrMixed) {
    return {
      title: 'Clean News vs Careers Hub + Fresh Governance Audit Fix',
      why: 'Separating active job vacancies from public news and retiring past-year menu items improves visitor clarity immediately.',
      what_i_would_build: 'Structured Careers/Vacancies section plus archived past-events navigation cleanup.',
      demo_idea: 'A 1-screen clickable Careers + Clean Nav header mockup tailored to the brand.',
    };
  }
  const top = findings[0];
  return {
    title: top ? `Focused Fix Sprint: ${top.title.slice(0, 90)}` : 'Mobile Speed & Conversion Modernization Pack',
    why: top?.why_it_matters || 'Resolving the highest-severity observed friction lifts mobile trust and conversion immediately.',
    what_i_would_build: top?.suggested_fix || 'Clean responsive landing section with verified CTAs, security headers, and structured contact info.',
    demo_idea: `A working 1-page before/after interactive demo built around ${homeUrl}'s real copy so your team can test it on mobile before committing.`,
  };
}

function extractCompactEvidenceForLlm(evidence = {}) {
  return {
    basics: {
      finalUrl: evidence?.basics?.finalUrl,
      statusCode: evidence?.basics?.statusCode,
      title: evidence?.basics?.title,
      metaDescription: evidence?.basics?.metaDescription,
      lang: evidence?.basics?.lang,
      viewport: evidence?.basics?.viewport,
      cmsHints: evidence?.basics?.cmsHints,
      copyrightYears: evidence?.basics?.copyrightYears,
      usedHeadlessRender: evidence?.basics?.usedHeadlessRender,
      pagesCrawled: (evidence?.basics?.pagesCrawled || []).slice(0, 9),
    },
    security: evidence?.security,
    links: {
      hostSummary: evidence?.links?.hostSummary,
      freeHostedOfficialFlows: (evidence?.links?.freeHostedOfficialFlows || []).slice(0, 8),
      nonStandardPortUrls: (evidence?.links?.nonStandardPortUrls || []).slice(0, 8),
      httpLinksOnHttpsPages: (evidence?.links?.httpLinksOnHttpsPages || []).slice(0, 8),
      brokenLinks: (evidence?.links?.brokenLinks || []).slice(0, 10),
      portalFragmentation: evidence?.links?.portalFragmentation,
    },
    freshness: {
      referenceYear: evidence?.freshness?.referenceYear,
      newestDatedItem: evidence?.freshness?.newestDatedItem,
      staleNavLabels: (evidence?.freshness?.staleNavLabels || []).slice(0, 8),
      unrelatedItemsInNews: (evidence?.freshness?.unrelatedItemsInNews || []).slice(0, 8),
    },
    conversionAndContact: {
      contactPageUrl: evidence?.conversionAndContact?.contactPageUrl,
      publicPhones: evidence?.conversionAndContact?.publicPhones?.slice(0, 4),
      publicEmails: evidence?.conversionAndContact?.publicEmails?.slice(0, 4),
      physicalAddresses: evidence?.conversionAndContact?.physicalAddresses?.slice(0, 3),
      registrationIds: evidence?.conversionAndContact?.registrationIds?.slice(0, 3),
      whatsappLinks: evidence?.conversionAndContact?.whatsappLinks?.slice(0, 3),
      bookingOrOrderLinks: evidence?.conversionAndContact?.bookingOrOrderLinks?.slice(0, 3),
      paymentProviders: evidence?.conversionAndContact?.paymentProviders,
      forms: evidence?.conversionAndContact?.forms?.slice(0, 6),
      hasSiteSearch: evidence?.conversionAndContact?.hasSiteSearch,
    },
    contentGaps: {
      thinPages: evidence?.contentGaps?.thinPages?.slice(0, 5),
      feeLinks: evidence?.contentGaps?.feeLinks?.slice(0, 10),
      feesSplitAcrossPages: evidence?.contentGaps?.feesSplitAcrossPages,
      unsourcedClaims: evidence?.contentGaps?.unsourcedClaims?.slice(0, 8),
    },
    seoAndStructuredData: evidence?.seoAndStructuredData,
    mobilePerformance: evidence?.mobilePerformance,
    accessibility: evidence?.accessibility,
    language: evidence?.language,
    notVerifiedReasons: evidence?.notVerifiedReasons,
  };
}

function normalizeRawAuditCandidate(parsed, fallbackSiteType = 'other') {
  if (!parsed || typeof parsed !== 'object') return parsed;
  const siteType = SITE_TYPES.includes(parsed.site_type) ? parsed.site_type : fallbackSiteType;
  const normEffort = (val) => {
    const u = String(val || 'M').trim().toUpperCase();
    if (u.startsWith('S') || u === 'LOW') return 'S';
    if (u.startsWith('L') || u === 'HIGH') return 'L';
    return 'M';
  };
  const normSeverity = (val) => {
    const l = String(val || 'medium').trim().toLowerCase();
    return ['high', 'medium', 'low'].includes(l) ? l : 'medium';
  };
  const normConf = (val) => {
    const l = String(val || 'observed').trim().toLowerCase();
    return ['observed', 'inferred'].includes(l) ? l : 'observed';
  };
  const normFindings = Array.isArray(parsed.findings)
    ? parsed.findings.map((f, idx) => ({
        id: String(f?.id || `finding_${idx + 1}`).slice(0, 80),
        category: String(f?.category || 'General').slice(0, 60),
        severity: normSeverity(f?.severity),
        title: String(f?.title || '').slice(0, 180),
        evidence: Array.isArray(f?.evidence)
          ? f.evidence.map((ev) => ({
              url: String(ev?.url || '').slice(0, 600),
              value_or_snippet: String(ev?.value_or_snippet || '').slice(0, 500),
            }))
          : [],
        why_it_matters: String(f?.why_it_matters || '').slice(0, 600),
        suggested_fix: String(f?.suggested_fix || '').slice(0, 600),
        effort: normEffort(f?.effort),
        confidence: normConf(f?.confidence),
      }))
    : [];

  return {
    site_type: siteType,
    summary: String(parsed.summary || '').slice(0, 1200),
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map((s) => String(s).slice(0, 300)).filter(Boolean) : [],
    findings: normFindings,
    best_first_pitch: {
      title: String(parsed?.best_first_pitch?.title || '').slice(0, 180),
      why: String(parsed?.best_first_pitch?.why || '').slice(0, 600),
      what_i_would_build: String(parsed?.best_first_pitch?.what_i_would_build || '').slice(0, 600),
      demo_idea: String(parsed?.best_first_pitch?.demo_idea || '').slice(0, 400),
    },
    not_verified: Array.isArray(parsed.not_verified)
      ? parsed.not_verified.map((s) => String(s).slice(0, 400)).filter(Boolean)
      : [],
  };
}

function tryParseStrictAuditJson(rawText = '', fallbackSiteType = 'other') {
  const cleaned = String(rawText || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned);
  return auditReportSchema.parse(normalizeRawAuditCandidate(parsed, fallbackSiteType));
}

async function runValidatedJsonPass({ messages, gateway, onInvalidRetryPrompt, fallbackSiteType = 'other' }) {
  let lastValidationErr = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reqMessages = attempt === 0
      ? messages
      : [
          ...messages,
          {
            role: 'user',
            content: `${onInvalidRetryPrompt}${lastValidationErr ? ` Previous error: ${lastValidationErr}` : ''}`,
          },
        ];
    const res = await gateway.completeWithGracefulFallback({
      feature: 'cs_grading',
      purpose: 'json_strict',
      messages: reqMessages,
      temperature: 0.15,
      maxTokens: 2200,
      responseFormat: { type: 'json_object' },
      ruleFallbackFn: () => '',
    });
    if (res.isFallback || !res.content) return null;
    try {
      return tryParseStrictAuditJson(res.content, fallbackSiteType);
    } catch (err) {
      lastValidationErr = err?.errors
        ? err.errors.slice(0, 3).map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')
        : err?.message || 'Invalid JSON';
    }
  }
  return null;
}

/**
 * Runs Pass A (Analyst from structured evidence JSON only) + Pass B (Verifier dropping unsupported findings)
 * with code-level Zod enforcement, URL verification, relevance filtering, and deterministic safety fallback.
 */
export async function analyzeAndVerifySiteEvidence(
  evidence,
  { gateway = aiGateway, skipLlm = false, onProgress = () => {} } = {}
) {
  const siteType = classifySiteType(evidence);
  const profile = getRelevanceProfile(siteType);
  const deterministicBaseline = buildDeterministicAuditReport(evidence, siteType);
  const knownUrls = collectKnownEvidenceUrls(evidence);

  if (skipLlm) {
    return {
      report: deterministicBaseline,
      llmUsed: false,
      verifierDroppedCount: 0,
    };
  }

  const compactEvidence = extractCompactEvidenceForLlm(evidence);

  try {
    onProgress({ step: 'analysing', message: 'Analysing structured evidence (Pass A)…' });
  } catch {
    // ignore
  }

  const analystPrompt = [
    {
      role: 'system',
      content:
        `You are a senior full-stack web auditor reviewing ONLY a structured JSON evidence object extracted from a public website. ` +
        `NEVER invent URLs, snippets, or findings not strictly present in the JSON. ` +
        `Target site_type is "${siteType}" (${profile.label}). Relevance profile checks: ${JSON.stringify(profile.checks)}. ` +
        `NEVER flag or lead with checks marked "skip" (for instance NEVER complain about missing WhatsApp on a university/school or NGO/government). ` +
        `Every finding MUST cite exact { url, value_or_snippet } from the evidence JSON and explain why it matters specifically for "${siteType}". ` +
        `Pay special attention to links.nonStandardPortUrls, links.freeHostedOfficialFlows, freshness.staleNavLabels, freshness.unrelatedItemsInNews, contentGaps.feesSplitAcrossPages (when true, describe fees as split across pages rather than clear), and contentGaps.unsourcedClaims. ` +
        `Output STRICT JSON matching: { site_type, summary, strengths: string[], findings: [{ id, category, severity: "high"|"medium"|"low", title, evidence: [{ url, value_or_snippet }], why_it_matters, suggested_fix, effort: "S"|"M"|"L", confidence: "observed"|"inferred" }], best_first_pitch: { title, why, what_i_would_build, demo_idea }, not_verified: string[] }.`,
    },
    {
      role: 'user',
      content: `Structured Site Evidence JSON:\n${JSON.stringify(compactEvidence)}`,
    },
  ];

  const passAReport = await runValidatedJsonPass({
    messages: analystPrompt,
    gateway,
    fallbackSiteType: siteType,
    onInvalidRetryPrompt:
      'Your previous JSON failed strict schema validation. Return ONLY valid raw JSON with non-empty evidence arrays for every finding.',
  });

  if (!passAReport) {
    return {
      report: deterministicBaseline,
      llmUsed: false,
      verifierDroppedCount: 0,
    };
  }

  try {
    onProgress({ step: 'verifying', message: 'Verifying every finding against collected evidence (Pass B)…' });
  } catch {
    // ignore
  }

  const verifierPrompt = [
    {
      role: 'system',
      content:
        `You are a strict audit verifier. Compare Pass A findings against the raw evidence JSON. ` +
        `Drop ANY finding whose evidence URLs or snippets do not genuinely appear in the evidence JSON, downgrade exaggerated severities, and drop checks marked "skip" for "${siteType}" (${JSON.stringify(profile.checks)}). ` +
        `Return the exact same strict JSON schema.`,
    },
    {
      role: 'user',
      content: `Evidence JSON:\n${JSON.stringify(compactEvidence)}\n\nPass A Report:\n${JSON.stringify(passAReport)}`,
    },
  ];

  const passBReport = await runValidatedJsonPass({
    messages: verifierPrompt,
    gateway,
    fallbackSiteType: siteType,
    onInvalidRetryPrompt:
      'Return valid JSON matching the exact schema with verified findings only.',
  });

  const chosen = passBReport || passAReport;
  let verifierDroppedCount = passBReport
    ? Math.max(0, passAReport.findings.length - passBReport.findings.length)
    : 0;

  // Hard deterministic code enforcement: reject empty/invented evidence URLs & skipped site-type checks
  const enforcedFindings = [];
  for (const f of chosen.findings || []) {
    if (!shouldAllowFindingForProfile(f, profile)) {
      verifierDroppedCount += 1;
      continue;
    }
    const validEvidence = (f.evidence || []).filter((ev) => knownUrls.has(String(ev.url || '').trim()));
    if (validEvidence.length === 0) {
      verifierDroppedCount += 1;
      continue;
    }
    enforcedFindings.push({
      ...f,
      evidence: validEvidence,
    });
  }

  // Merge deterministic observed high-signal findings that LLM must never silently omit, while avoiding duplicate findings
  const existingFindingTexts = enforcedFindings.map((f) =>
    `${f.id} ${f.category} ${f.title} ${f.why_it_matters}`.toLowerCase()
  );
  for (const det of deterministicBaseline.findings) {
    const alreadyCovered = existingFindingTexts.some((txt) => {
      if (det.id === 'free_hosted_official_flows') return /\bvercel|\bnetlify|free[\s-]?tier|free[\s-]?host|github\.io/.test(txt);
      if (det.id === 'non_standard_ports') return /\bports?\b|non-?standard port|8443|8383|:83\b/.test(txt);
      if (det.id === 'split_fee_schedules') return /(split|scatter|multiple|separate).*(fee|tuition)|(fee|tuition).*(split|scatter|multiple|separate)/.test(txt);
      if (det.id === 'stale_nav_year_labels') return /stale|2025|outdated|past[\s-]?year/.test(txt);
      if (det.id === 'job_adverts_in_news') return /job|vacanc|staff advertisement|recruit/.test(txt) && /news/.test(txt);
      if (det.id === 'unsourced_ranking_or_outcome_claims') return /rank|employment|unsourced|citation|claim/.test(txt);
      if (det.id === 'multi_portal_fragmentation') return /fragment|separate.*portal|distinct.*host/.test(txt);
      if (det.id === 'missing_image_alt_text') return /\balt[\s-]?text\b|missing alt/.test(txt);
      if (det.id === 'broken_links_detected') return /broken link|dead link|404|520/.test(txt);
      if (det.id === 'missing_french_benin') return /french|fran[çc]ais|bilingual/.test(txt);
      if (det.id === 'missing_mobile_viewport') return /viewport/.test(txt);
      return txt.includes(det.id.toLowerCase());
    });
    if (!alreadyCovered && (det.severity === 'high' || det.confidence === 'observed')) {
      enforcedFindings.push(det);
    }
  }

  enforcedFindings.sort((a, b) => (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0));

  const finalReport = auditReportSchema.parse({
    site_type: siteType,
    summary: chosen.summary || deterministicBaseline.summary,
    strengths: chosen.strengths?.length ? chosen.strengths : deterministicBaseline.strengths,
    findings: enforcedFindings,
    best_first_pitch: chosen.best_first_pitch || deterministicBaseline.best_first_pitch,
    not_verified: Array.from(
      new Set([...(chosen.not_verified || []), ...(deterministicBaseline.not_verified || [])])
    ).slice(0, 10),
  });

  return {
    report: finalReport,
    llmUsed: true,
    verifierDroppedCount,
  };
}

/**
 * Generates concise, polite outreach drafts in English and proper business French (vouvoiement)
 * citing 2-3 verified findings, offering one small demo, and giving an easy opt-out.
 */
export async function buildEvidenceGroundedBilingualDrafts({
  businessName = 'your team',
  websiteUrl = '',
  country = 'Nigeria',
  report,
  packageTitle = 'Focused Fix Sprint',
  ngnLabel = '₦45,000 – ₦120,000',
  xofLabel = '25,000 – 75,000 FCFA',
  gateway = aiGateway,
  skipLlm = false,
}) {
  const topFindings = (report?.findings || []).slice(0, 3);
  const demoIdea =
    report?.best_first_pitch?.demo_idea ||
    'a small 1-page interactive prototype showing the main fix live on mobile';
  const priceText = country === 'Benin' ? `${xofLabel} (est.)` : `${ngnLabel} / ${xofLabel} (est.)`;

  const enBullets = topFindings.length
    ? topFindings.map((f) => `- ${f.title} (${f.evidence?.[0]?.url || websiteUrl})`)
    : [`- General mobile clarity and trust checks on ${websiteUrl}`];

  const deterministicEn = [
    `Hello ${businessName} team,`,
    '',
    `I reviewed your public website (${websiteUrl}) and noticed ${topFindings.length || 'a few'} concrete things worth sharing:`,
    ...enBullets,
    '',
    `First small step I can put together for you (no obligation): ${demoIdea}`,
    `Estimated sprint guide (${packageTitle}): ${priceText} depending on exact scope.`,
    '',
    `If this would be helpful, let me know and I will send the quick walkthrough; if you are not looking at website updates right now, no problem at all — thank you for your time.`,
  ].join('\n');

  // Natural idiomatic business French (vouvoiement), never dumping raw untranslated English sentences
  const mapFindingToFrench = (f) => {
    const id = f?.id || '';
    const refUrl = f?.evidence?.[0]?.url || websiteUrl;
    const cleanTitle = String(f?.title || '').replace(/https?:\/\/\S+/gi, '');
    const blob = `${id} ${f?.category || ''} ${cleanTitle}`.toLowerCase();
    if (id === 'free_hosted_official_flows' || /vercel|netlify|github\.io|free[\s-]?(?:tier|host)/.test(blob)) {
      return `Un parcours officiel est hébergé sur un domaine gratuit externe (${refUrl}), ce qui gagnerait à passer sur un sous-domaine officiel.`;
    }
    if (id === 'non_standard_ports' || /\bports?\b|8443|8383|4010|raw ip/.test(blob)) {
      return `Certains liens publics exposent une adresse IP ou des ports réseau non standard (${refUrl}), ce qui nuit à la confiance et bloque l'accès sur certains réseaux mobiles.`;
    }
    if (id === 'split_fee_schedules' || /(split|separate|scatter).*(fee|tuition)|(fee|tuition).*(split|separate)/.test(blob)) {
      return `Les informations de tarifs ou frais sont dispersées sur plusieurs pages (${refUrl}), ce qui complique la lecture rapide sur mobile.`;
    }
    if (id === 'stale_nav_year_labels' || /stale|2025|workshop|outdated/.test(blob)) {
      return `Des libellés d'années passées restent visibles dans la navigation (${refUrl}).`;
    }
    if (id === 'job_adverts_in_news' || /news.*(advert|job|staff)|(advert|job|staff).*news/.test(blob)) {
      return `Des annonces de recrutement sont mélangées au fil d'actualités au lieu d'être regroupées dans une rubrique Carrières dédiée (${refUrl}).`;
    }
    if (id === 'unsourced_ranking_or_outcome_claims' || /rank|employment|unsourced|claim|citation/.test(blob)) {
      return `Certains chiffres ou classements mis en avant gagneraient à afficher clairement l'année et la source officielle (${refUrl}).`;
    }
    if (id === 'broken_links_detected' || /broken|404|dead link|erreur/.test(blob)) {
      return `Un ou plusieurs liens publics renvoient actuellement une erreur (${refUrl}).`;
    }
    if (id === 'missing_french_benin' || /french|fran[çc]ais|bilingual/.test(blob)) {
      return `Le site manque d'une navigation et de pages claires en français pour le public béninois (${refUrl}).`;
    }
    if (id === 'missing_whatsapp_cta_sme' || /whatsapp/.test(blob)) {
      return `Aucun bouton d'accès direct WhatsApp pour les demandes clients n'a été détecté sur mobile (${refUrl}).`;
    }
    if (id === 'heading_hierarchy_issue' || /\bheading\b|<h1>/i.test(blob)) {
      return `La hiérarchie des titres (balise <h1>) est à corriger sur ${refUrl}.`;
    }
    if (id === 'missing_https' || id === 'insecure_http_links_or_assets' || /(?:\bmissing\b|\bplain\b|\binsecure\b).*\bhttp|\bhttp:\/\//i.test(blob)) {
      return `Certaines pages ou certains liens utilisent encore HTTP non chiffré au lieu de HTTPS (${refUrl}).`;
    }
    if (id === 'missing_security_headers' || /hsts|csp|x-frame|security header/.test(blob)) {
      return `Des en-têtes de sécurité HTTP essentiels (HSTS, X-Frame-Options) manquent sur le serveur (${refUrl}).`;
    }
    if (id === 'multi_portal_fragmentation' || /fragment|portal/.test(blob)) {
      return `Le parcours utilisateur est dispersé entre plusieurs portails ou sous-domaines distincts (${refUrl}).`;
    }
    return `Point d'amélioration relevé sur ${refUrl} (accessibilité, structure ou fiabilité technique).`;
  };

  const frBullets = topFindings.length
    ? topFindings.map((f) => `- ${mapFindingToFrench(f)}`)
    : [`- Quelques améliorations de clarté mobile et de confiance sur ${websiteUrl}.`];

  const deterministicFr = [
    `Bonjour l'équipe ${businessName},`,
    '',
    `En consultant votre site public (${websiteUrl}), j'ai relevé quelques points techniques concrets que vous pourriez améliorer rapidement :`,
    ...frBullets,
    '',
    `Si cela vous est utile, je peux vous préparer sans engagement une courte maquette de démonstration sur votre page d'accueil ou portail afin de vous montrer le rendu sur mobile.`,
    `Fourchette indicative pour ${packageTitle} : ${priceText} (ajustée selon vos besoins réels).`,
    '',
    `Si ce sujet n'est pas prioritaire pour vous en ce moment, aucun souci — merci de votre attention et bonne continuation.`,
  ].join('\n');

  if (skipLlm || topFindings.length === 0) {
    return { outreachDraftEn: deterministicEn, outreachDraftFr: deterministicFr };
  }

  try {
    const res = await gateway.completeWithGracefulFallback({
      feature: 'french_writing',
      purpose: 'writing',
      messages: [
        {
          role: 'system',
          content:
            `Write two short, respectful B2B outreach drafts (English and business French using formal "vous" / vouvoiement). ` +
            `Both drafts MUST cite 2-3 verified findings from the JSON, propose one small concrete first demo, keep under 140 words each, avoid hype or guarantees, and end with an easy no-pressure decline. ` +
            `Output STRICT JSON: { "en": "...", "fr": "..." }.`,
        },
        {
          role: 'user',
          content: JSON.stringify({
            businessName,
            websiteUrl,
            country,
            priceGuide: priceText,
            findings: topFindings.map((f) => ({
              title: f.title,
              url: f.evidence?.[0]?.url,
              why_it_matters: f.why_it_matters,
            })),
            demoIdea,
          }),
        },
      ],
      temperature: 0.25,
      maxTokens: 900,
      responseFormat: { type: 'json_object' },
      ruleFallbackFn: () => '',
    });

    if (!res.isFallback && res.content) {
      const cleaned = res.content.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = z.object({ en: z.string().min(40), fr: z.string().min(40) }).safeParse(JSON.parse(cleaned));
      if (parsed.success) {
        return {
          outreachDraftEn: parsed.data.en.trim(),
          outreachDraftFr: parsed.data.fr.trim(),
        };
      }
    }
  } catch {
    // Graceful fallback below
  }

  return { outreachDraftEn: deterministicEn, outreachDraftFr: deterministicFr };
}

export function formatAuditReportMarkdown({
  businessName = 'Website Audit',
  websiteUrl = '',
  report,
  verification = null,
  scores = null,
  auditedAt = new Date().toISOString(),
}) {
  const lines = [
    `# Site Audit Report — ${businessName}`,
    `- **URL:** ${websiteUrl}`,
    `- **Site Type:** ${report?.site_type || 'other'}`,
    `- **Audited At:** ${auditedAt}`,
  ];

  if (verification) {
    lines.push(
      `- **Trust Score:** ${verification.trustScore}/100 (${verification.trustLabel || 'heuristic, not proof'})`
    );
  }
  if (scores) {
    lines.push(
      `- **Lead Score (Need × Fit × Trust):** ${scores.effectiveScore ?? scores.composite}/100 (Need ${scores.need}/100 · Fit ${scores.fit}/100 · Trust ${scores.trust}/100)`
    );
  }

  lines.push('', '## Summary', report?.summary || '', '', '## Strengths');
  (report?.strengths || []).forEach((s) => lines.push(`- ${s}`));

  lines.push('', '## Findings');
  for (const group of ['high', 'medium', 'low']) {
    const items = (report?.findings || []).filter((f) => f.severity === group);
    if (!items.length) continue;
    lines.push('', `### ${group.toUpperCase()} Severity`);
    for (const f of items) {
      lines.push(`#### ${f.title} (${f.category} · Effort ${f.effort} · Confidence: ${f.confidence})`);
      lines.push(`- **Why it matters:** ${f.why_it_matters}`);
      lines.push(`- **Suggested fix:** ${f.suggested_fix}`);
      lines.push(`- **Evidence:**`);
      (f.evidence || []).forEach((ev) => lines.push(`  - [${ev.url}](${ev.url}) — ${ev.value_or_snippet}`));
    }
  }

  if (report?.best_first_pitch) {
    lines.push(
      '',
      '## Best First Pitch',
      `- **Title:** ${report.best_first_pitch.title}`,
      `- **Why:** ${report.best_first_pitch.why}`,
      `- **What to build:** ${report.best_first_pitch.what_i_would_build}`,
      `- **First demo idea:** ${report.best_first_pitch.demo_idea}`
    );
  }

  if (verification?.scamFlags?.length) {
    lines.push('', '## Scam / Verification Red Flags');
    verification.scamFlags.forEach((sf) => lines.push(`- [${sf.severity.toUpperCase()}] ${sf.detail}`));
  }

  lines.push('', '## Not Verified');
  (report?.not_verified || []).forEach((nv) => lines.push(`- ${nv}`));

  return lines.join('\n');
}
