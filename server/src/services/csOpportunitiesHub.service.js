import dns from 'dns/promises';
import net from 'net';
import { env } from '../config/env.js';
import { CsOpportunityLead } from '../models/CsOpportunityLead.js';
import { DEFAULT_PRICING_PACKAGES, PRICING_ESTIMATES_META } from '../config/csPricingTable.js';
import { evaluateAllM8SideHustles } from './csCareerNavigator.service.js';
import { ApiError } from '../utils/ApiError.js';

export const HUB_USER_AGENT = 'RoomZero-OpportunitiesHub/1.0 (+educational-local-audit; non-automated-outreach)';

export const CITY_SEARCH_CENTERS = Object.freeze([
  { id: 'cotonou_bj', label: 'Cotonou, Benin', country: 'Benin', city: 'Cotonou', lat: 6.3703, lng: 2.3912, radiusM: 9000 },
  { id: 'porto_novo_bj', label: 'Porto-Novo, Benin', country: 'Benin', city: 'Porto-Novo', lat: 6.4969, lng: 2.6289, radiusM: 7000 },
  { id: 'calavi_bj', label: 'Abomey-Calavi, Benin', country: 'Benin', city: 'Abomey-Calavi', lat: 6.4485, lng: 2.3557, radiusM: 7000 },
  { id: 'lagos_ng', label: 'Lagos, Nigeria', country: 'Nigeria', city: 'Lagos', lat: 6.5244, lng: 3.3792, radiusM: 12000 },
  { id: 'abuja_ng', label: 'Abuja, Nigeria', country: 'Nigeria', city: 'Abuja', lat: 9.0765, lng: 7.3986, radiusM: 12000 },
  { id: 'ibadan_ng', label: 'Ibadan, Nigeria', country: 'Nigeria', city: 'Ibadan', lat: 7.3775, lng: 3.947, radiusM: 10000 },
  { id: 'ph_ng', label: 'Port Harcourt, Nigeria', country: 'Nigeria', city: 'Port Harcourt', lat: 4.8156, lng: 7.0498, radiusM: 10000 },
]);

const OSM_CACHE = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

export function isPrivateOrReservedIp(ip = '') {
  const clean = String(ip || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  const v4Match = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  if (!net.isIPv4(v4Match)) return false;
  const parts = v4Match.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

export async function validatePublicAuditUrl(rawUrl, { skipDnsLookup = false } = {}) {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    throw ApiError.badRequest('Website URL is required to run an evidence audit.');
  }
  const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    throw ApiError.badRequest('Enter a valid public HTTP/HTTPS business website URL.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw ApiError.badRequest('Only HTTP/HTTPS website URLs are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isPrivateOrReservedIp(host)
  ) {
    throw ApiError.badRequest('Private, local, or metadata network addresses are blocked for security (SSRF guard).', {
      code: 'ssrf_blocked',
    });
  }

  if (!skipDnsLookup) {
    try {
      const resolved = await dns.lookup(host, { all: true });
      for (const rec of resolved) {
        if (isPrivateOrReservedIp(rec.address)) {
          throw ApiError.badRequest('Resolved target IP is inside a private/reserved range (SSRF guard).', {
            code: 'ssrf_blocked',
          });
        }
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      // Non-blocking DNS lookup fallback only allows mocked fetch tests or offline hosts to surface unreachable audit gracefully
    }
  }

  return parsed.toString();
}

export function buildOverpassQueryForCity(citySpec, category = 'all') {
  const around = `(around:${citySpec.radiusM},${citySpec.lat},${citySpec.lng})`;
  const cat = String(category || 'all').toLowerCase();
  const catFilter =
    cat && cat !== 'all'
      ? `["${cat === 'hotel' || cat === 'restaurant' || cat === 'clinic' || cat === 'pharmacy' ? 'amenity' : 'shop'}"~"${cat}",i]`
      : '';
  return `
[out:json][timeout:18];
(
  node["name"]["website"]${catFilter}${around};
  way["name"]["website"]${catFilter}${around};
  node["name"]["contact:website"]${catFilter}${around};
  way["name"]["contact:website"]${catFilter}${around};
);
out center 25;
`.trim();
}

/**
 * Finds public business listings with websites via legitimate OpenStreetMap Overpass API.
 * Strictly B2B public tags only, polite User-Agent, server-side cache, zero social scraping.
 */
export async function searchOsmBusinesses({
  cityId = 'cotonou_bj',
  category = 'all',
  fetchImpl = fetch,
  skipCache = false,
} = {}) {
  const citySpec = CITY_SEARCH_CENTERS.find((c) => c.id === cityId) || CITY_SEARCH_CENTERS[0];
  const cacheKey = `${citySpec.id}:${String(category || 'all').toLowerCase()}`;
  const cached = !skipCache ? OSM_CACHE.get(cacheKey) : null;
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return {
      source: 'OpenStreetMap Overpass API (cached)',
      city: citySpec,
      cached: true,
      leads: cached.leads,
    };
  }

  const query = buildOverpassQueryForCity(citySpec, category);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 16000);
  let res;
  try {
    res = await fetchImpl('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': HUB_USER_AGENT,
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: ctrl.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    return {
      source: 'OpenStreetMap Overpass API',
      city: citySpec,
      cached: false,
      unavailableReason: `Overpass API network timeout/error (${err?.message || 'unreachable'}). You can still add any public business website URL manually below.`,
      leads: [],
    };
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    return {
      source: 'OpenStreetMap Overpass API',
      city: citySpec,
      cached: false,
      unavailableReason: `Overpass API returned HTTP ${res.status}. Respecting public rate limit — add public business websites manually below or retry later.`,
      leads: [],
    };
  }

  const json = await res.json().catch(() => ({ elements: [] }));
  const elements = Array.isArray(json?.elements) ? json.elements : [];

  const seenUrls = new Set();
  const leads = [];
  for (const el of elements) {
    const tags = el?.tags || {};
    const businessName = String(tags.name || '').trim();
    const rawWeb = String(tags.website || tags['contact:website'] || '').trim();
    if (!businessName || !rawWeb) continue;
    const websiteUrl = /^https?:\/\//i.test(rawWeb) ? rawWeb : `https://${rawWeb}`;
    if (seenUrls.has(websiteUrl.toLowerCase())) continue;
    seenUrls.add(websiteUrl.toLowerCase());

    leads.push({
      externalOsmId: `${el.type || 'node'}:${el.id}`,
      businessName,
      category: String(tags.amenity || tags.shop || tags.office || tags.tourism || 'business'),
      country: citySpec.country,
      city: String(tags['addr:city'] || citySpec.city),
      websiteUrl,
      publicPhone: String(tags.phone || tags['contact:phone'] || tags['contact:whatsapp'] || '').trim(),
      publicEmail: String(tags.email || tags['contact:email'] || '').trim(),
      source: 'osm_overpass',
    });
    if (leads.length >= 20) break;
  }

  OSM_CACHE.set(cacheKey, { ts: Date.now(), leads });
  return {
    source: 'OpenStreetMap Overpass API (live public business tags)',
    city: citySpec,
    cached: false,
    leads,
  };
}

/**
 * Generates bilingual English & French outreach drafts strictly grounded in observed audit defects.
 * Never auto-sends; always intended for personal review & optional manual send.
 */
export function buildBilingualOutreachDrafts({
  businessName = 'your team',
  websiteUrl = '',
  whatIsWrong = [],
  whatToFix = [],
  packageTitle = 'Single-Page Fix Pack',
  ngnLabel = '₦45,000 – ₦120,000',
  xofLabel = '25,000 – 75,000 FCFA',
  country = 'Nigeria',
}) {
  const topIssues = (whatIsWrong.length ? whatIsWrong : ['general mobile & contact clarity checks']).slice(0, 3);
  const topFixes = (whatToFix.length ? whatToFix : ['clean responsive layout & clear WhatsApp contact button']).slice(0, 3);
  const priceText = country === 'Benin' ? `${xofLabel} (est.)` : `${ngnLabel} / ${xofLabel} (est.)`;

  const outreachDraftEn = [
    `Hello ${businessName} team,`,
    '',
    `I visited your public website (${websiteUrl}) while reviewing local businesses and noticed a few concrete things you can fix quickly:`,
    ...topIssues.map((i) => `- ${i}`),
    '',
    `What I can fix in a short focused sprint:`,
    ...topFixes.map((f) => `- ${f}`),
    '',
    `Typical starter estimate for ${packageTitle}: ${priceText} (final quote depends on your exact pages). Happy to share a 2-minute breakdown if useful — if not, no worries at all and wish you continued success.`,
  ].join('\n');

  const outreachDraftFr = [
    `Bonjour l'équipe ${businessName},`,
    '',
    `En consultant votre site public (${websiteUrl}), j'ai relevé quelques points techniques faciles à améliorer :`,
    ...topIssues.map((i) => `- ${i}`),
    '',
    `Ce que je peux corriger proprement pour vous :`,
    ...topFixes.map((f) => `- ${f}`),
    '',
    `Estimation indicative pour ${packageTitle} : ${priceText} (devis ajusté selon vos besoins réels). Dites-moi si vous souhaitez un aperçu détaillé — sinon, aucun souci et bonne continuation.`,
  ].join('\n');

  return { outreachDraftEn, outreachDraftFr };
}

/**
 * Runs an SSRF-safe evidence-based HTML/HTTPS/SEO/CTA audit on a public business website.
 */
export async function auditBusinessWebsite(
  rawUrl,
  {
    businessName = 'Business',
    country = 'Nigeria',
    fetchImpl = fetch,
    timeoutMs = 8500,
    skipDnsLookup = false,
  } = {}
) {
  const safeUrl = await validatePublicAuditUrl(rawUrl, { skipDnsLookup });
  const parsed = new URL(safeUrl);
  const origin = parsed.origin;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let html = '';
  let statusCode = null;
  let finalUrl = safeUrl;
  let reachable = false;
  let auditError = '';

  try {
    const res = await fetchImpl(safeUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': HUB_USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      signal: ctrl.signal,
    });
    statusCode = res.status;
    finalUrl = res.url || safeUrl;
    reachable = res.ok;
    html = (await res.text()).slice(0, 120000);
  } catch (err) {
    auditError = err?.message || 'Site did not respond before timeout.';
  } finally {
    clearTimeout(timer);
  }

  const isHttps = finalUrl.toLowerCase().startsWith('https://');
  if (!reachable || !html) {
    const whatIsWrong = [
      auditError
        ? `Website did not respond cleanly (${auditError}).`
        : `Website returned HTTP ${statusCode || 'error'}.`,
      ...(!isHttps ? ['Not served over HTTPS (browsers flag site as Not Secure).'] : []),
    ];
    const whatToFix = [
      'Verify SSL certificate / hosting uptime and clean landing redirect.',
      'Provide fast static responsive landing page with verified WhatsApp & phone CTA.',
    ];
    const pkg = DEFAULT_PRICING_PACKAGES[1];
    const drafts = buildBilingualOutreachDrafts({
      businessName,
      websiteUrl: safeUrl,
      whatIsWrong,
      whatToFix,
      packageTitle: pkg.title,
      ngnLabel: pkg.ngnRange.label,
      xofLabel: pkg.xofRange.label,
      country,
    });
    return {
      websiteUrl: safeUrl,
      audit: {
        auditedAt: new Date(),
        reachable,
        statusCode,
        isHttps,
        whatIsWrong,
        whatToFix,
        suggestedPackageKey: pkg.key,
        auditError,
      },
      ...drafts,
    };
  }

  const hasMobileViewport = /<meta[^>]+name=["']viewport["'][^>]*>/i.test(html);
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const titleText = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  const hasTitle = titleText.length >= 3;
  const hasMetaDescription = /<meta[^>]+name=["']description["'][^>]*content=["'][^"']{10,}/i.test(html);
  const hasH1 = /<h1[\s>]/i.test(html);
  const hasWhatsappCta = /(wa\.me\/|api\.whatsapp\.com|whatsapp)/i.test(html);
  const hasContactLink = /(mailto:|tel:|contact|nous contacter)/i.test(html);
  const langMatch = /<html[^>]+lang=["']([a-zA-Z-]+)["']/i.exec(html);
  const detectedLang = langMatch ? langMatch[1] : '';
  const imgsWithoutAlt = (html.match(/<img\b(?![^>]*\balt=)[^>]*>/gi) || []).length;
  const outdatedTechSignal = /(jquery\/1\.|jquery-1\.|http:\/\/[^"']+\.(?:js|css))/i.test(html);

  // Best-effort quick robots.txt / sitemap checks
  let hasRobotsTxt = null;
  let hasSitemap = null;
  try {
    const [robRes, mapRes] = await Promise.all([
      fetchImpl(`${origin}/robots.txt`, { method: 'GET', headers: { 'User-Agent': HUB_USER_AGENT } }).catch(() => null),
      fetchImpl(`${origin}/sitemap.xml`, { method: 'GET', headers: { 'User-Agent': HUB_USER_AGENT } }).catch(() => null),
    ]);
    if (robRes) hasRobotsTxt = Boolean(robRes.ok);
    if (mapRes) hasSitemap = Boolean(mapRes.ok);
  } catch {
    // non-fatal
  }

  // Optional Google PageSpeed API score if key configured (never blocks if missing)
  let pagespeedPerformance = null;
  if (env.PAGESPEED_API_KEY) {
    try {
      const psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(finalUrl)}&key=${encodeURIComponent(env.PAGESPEED_API_KEY)}`;
      const psiRes = await fetchImpl(psiUrl).catch(() => null);
      if (psiRes?.ok) {
        const psiJson = await psiRes.json();
        const rawScore = psiJson?.lighthouseResult?.categories?.performance?.score;
        if (typeof rawScore === 'number') {
          pagespeedPerformance = Math.round(rawScore * 100);
        }
      }
    } catch {
      // non-fatal
    }
  }

  const whatIsWrong = [];
  const whatToFix = [];

  if (!isHttps) {
    whatIsWrong.push('Served over insecure HTTP instead of HTTPS.');
    whatToFix.push('Enable HTTPS SSL certificate and redirect HTTP traffic cleanly.');
  }
  if (!hasMobileViewport) {
    whatIsWrong.push('Missing <meta name="viewport"> tag — renders zoomed-out and cramped on mobile phones.');
    whatToFix.push('Add responsive viewport meta and fluid 390px mobile CSS layout.');
  }
  if (!hasTitle || !hasMetaDescription) {
    whatIsWrong.push('Missing clear page <title> or SEO meta description for Google search snippets.');
    whatToFix.push('Write a descriptive <title> and meta description highlighting city & core services.');
  }
  if (!hasH1) {
    whatIsWrong.push('No semantic <h1> main heading detected.');
    whatToFix.push('Add one clear <h1> stating the business value proposition above the fold.');
  }
  if (!hasWhatsappCta) {
    whatIsWrong.push('No visible WhatsApp click-to-chat CTA detected (hurts mobile conversions in West Africa).');
    whatToFix.push('Add a clear WhatsApp click-to-chat button (wa.me/...) linking straight to business inquiry.');
  }
  if (!hasContactLink) {
    whatIsWrong.push('No clear clickable tel: phone or mailto: email link found on landing HTML.');
    whatToFix.push('Expose clickable phone, email & business hours cleanly in header/footer.');
  }
  if (!detectedLang) {
    whatIsWrong.push('Missing <html lang="..."> declaration (FR/EN accessibility & search signal).');
    whatToFix.push(`Declare <html lang="${country === 'Benin' ? 'fr' : 'en'}"> cleanly.`);
  }
  if (imgsWithoutAlt > 0) {
    whatIsWrong.push(`${imgsWithoutAlt} image tag(s) missing descriptive alt text (WCAG accessibility issue).`);
    whatToFix.push('Add meaningful alt attributes on all images.');
  }
  if (outdatedTechSignal) {
    whatIsWrong.push('Legacy frontend signature detected (jQuery 1.x or mixed insecure HTTP assets).');
    whatToFix.push('Remove insecure HTTP assets and modernize scripts/styles.');
  }
  if (hasRobotsTxt === false || hasSitemap === false) {
    whatIsWrong.push('Missing robots.txt or sitemap.xml for clean search indexing.');
    whatToFix.push('Add valid robots.txt and sitemap.xml.');
  }
  if (pagespeedPerformance !== null && pagespeedPerformance < 60) {
    whatIsWrong.push(`PageSpeed performance score is ${pagespeedPerformance}/100.`);
    whatToFix.push('Compress oversized images and defer blocking scripts.');
  }

  const pkg =
    whatIsWrong.length >= 5
      ? DEFAULT_PRICING_PACKAGES[1]
      : DEFAULT_PRICING_PACKAGES[0];

  const drafts = buildBilingualOutreachDrafts({
    businessName,
    websiteUrl: finalUrl,
    whatIsWrong: whatIsWrong.length ? whatIsWrong : ['Baseline site looks healthy; optional conversion & speed tuning possible.'],
    whatToFix: whatToFix.length ? whatToFix : ['Add structured FAQ or WhatsApp direct quote flow.'],
    packageTitle: pkg.title,
    ngnLabel: pkg.ngnRange.label,
    xofLabel: pkg.xofRange.label,
    country,
  });

  return {
    websiteUrl: finalUrl,
    audit: {
      auditedAt: new Date(),
      reachable,
      statusCode,
      isHttps,
      hasMobileViewport,
      hasTitle,
      hasMetaDescription,
      hasH1,
      hasWhatsappCta,
      hasContactLink,
      hasRobotsTxt,
      hasSitemap,
      detectedLang,
      titleText,
      whatIsWrong,
      whatToFix,
      suggestedPackageKey: pkg.key,
      auditError: '',
    },
    ...drafts,
  };
}

export async function getOpportunitiesHubBootstrap(userId) {
  const [savedLeads, m8SideHustles] = await Promise.all([
    CsOpportunityLead.find({ userId }).sort({ updatedAt: -1 }).limit(50).lean(),
    Promise.resolve(evaluateAllM8SideHustles()),
  ]);

  return {
    cities: CITY_SEARCH_CENTERS,
    pricingMeta: PRICING_ESTIMATES_META,
    pricingPackages: DEFAULT_PRICING_PACKAGES,
    savedLeads,
    m8SideHustles,
    complianceNote:
      'Protected by Nigeria NDPA (2023) & Benin Loi n° 2017-20 rules: public business records only, zero personal data scraping, no auto-sending.',
  };
}
