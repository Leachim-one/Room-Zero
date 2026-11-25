import * as cheerio from 'cheerio';
import dns from 'dns/promises';
import { env } from '../config/env.js';
import {
  AUDIT_FETCH_LIMITS,
  safeFetchPublicUrl,
  fetchAndParseRobotsTxt,
  isPathAllowedByRobots,
  checkLinksWithConcurrency,
  renderJsFallbackWithPlaywright,
  runWithConcurrency,
} from './auditFetcher.service.js';

const MULTI_PART_TLDS = new Set([
  'edu.ng',
  'com.ng',
  'org.ng',
  'gov.ng',
  'net.ng',
  'sch.ng',
  'mil.ng',
  'edu.bj',
  'gouv.bj',
  'asso.bj',
  'co.uk',
  'ac.uk',
  'org.uk',
  'gov.uk',
  'co.za',
  'ac.za',
  'edu.gh',
  'com.gh',
  'co.ke',
  'ac.ke',
  'com.au',
  'edu.au',
]);

const FREE_HOSTING_SUFFIXES = [
  'vercel.app',
  'netlify.app',
  'github.io',
  'wixsite.com',
  'blogspot.com',
  'wordpress.com',
  'sites.google.com',
  'forms.gle',
  'herokuapp.com',
  'onrender.com',
  'pages.dev',
  'fly.dev',
  'surge.sh',
  'weebly.com',
  'carrd.co',
  'web.app',
  'firebaseapp.com',
  'glitch.me',
];

const OFFICIAL_FLOW_KEYWORDS =
  /\b(apply|application|admission|admissions|pg|postgraduate|undergraduate|portal|login|sign[\s-]?in|register|registration|enrol|enroll|pay|payment|fee|fees|tuition|bursary|receipt|transcript|clearance|form|booking|checkout|order|vacancy|vacancies|career|recruitment|candidature|inscription|paiement)\b/i;

const NEWS_JOB_KEYWORDS =
  /\b(vacanc(?:y|ies)|job(?:s)?\s+(?:advert|opening|offer|vacanc|alert)|recruit(?:ment|ing)|(?:now|we(?:'re|\s+are))\s+hiring|applications?\s+are\s+invited|position\s+of\b|(?:(?:internal|external)\s+)+advertisement\s+for\s+(?:the\s+position|non-?teaching|teaching|academic|staff)|(?:facility|project|office|hr|finance)\s+manager\s+advertisement|\b(?:staff|lecturer|registrar|bursar)\s+advertisement\b|academic\s+staff|teaching\s+staff|non-?teaching\s+staff|lecturer\s+(?:i|ii|wanted|position)|offres?\s+d['’]?emploi|recrutement)\b/i;

function extractSpacedText($, el) {
  const htmlChunk = $(el).html();
  if (!htmlChunk) return $(el).text().replace(/\s+/g, ' ').trim();
  return cheerio
    .load(`<div>${htmlChunk.replace(/<[^>]+>/g, ' ')}</div>`)('div')
    .text()
    .replace(/\s+/g, ' ')
    .trim();
}

export function getRegistrableDomain(hostname = '') {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  const parts = host.split('.').filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function classifyLinkHostRelation(linkHost, baseHost) {
  const cleanLink = String(linkHost || '').toLowerCase();
  const cleanBase = String(baseHost || '').toLowerCase();
  if (!cleanLink || !cleanBase) return 'third_party';
  if (cleanLink === cleanBase || cleanLink === `www.${cleanBase}` || `www.${cleanLink}` === cleanBase) {
    return 'same_domain';
  }
  const baseReg = getRegistrableDomain(cleanBase);
  const linkReg = getRegistrableDomain(cleanLink);
  if (baseReg && linkReg === baseReg) return 'subdomain';
  return 'third_party';
}

function matchesFreeHostingHost(hostname = '') {
  const clean = String(hostname || '').toLowerCase();
  return FREE_HOSTING_SUFFIXES.find((suffix) => clean === suffix || clean.endsWith(`.${suffix}`)) || null;
}

function extractVisibleText($) {
  const clone = cheerio.load($.html());
  clone('script, style, noscript, svg, template').remove();
  return clone('body').text().replace(/\s+/g, ' ').trim();
}

function looksLikeJsRenderedShell(html = '', visibleText = '') {
  if (visibleText.length < 200) return true;
  if (
    visibleText.length < 500 &&
    /<div[^>]+id=["'](?:root|app|__next|nuxt)["'][^>]*>/i.test(html) &&
    /enable javascript|loading\.\.\.|please wait/i.test(visibleText)
  ) {
    return true;
  }
  return false;
}

function detectCmsHints($, html = '', headers = {}) {
  const hints = new Set();
  const generator = String($('meta[name="generator"]').attr('content') || '').trim();
  if (generator) hints.add(generator.slice(0, 80));
  if (/wp-content|wp-includes/i.test(html)) hints.add('WordPress');
  if (/elementor/i.test(html)) hints.add('Elementor');
  if (/id=["']__next["']|\/_next\//i.test(html)) hints.add('Next.js');
  if (/shopify|cdn\.shopify\.com/i.test(html)) hints.add('Shopify');
  if (/wixstatic\.com|wixsite\.com/i.test(html)) hints.add('Wix');
  if (/webflow/i.test(html)) hints.add('Webflow');
  if (/moodle/i.test(html)) hints.add('Moodle');
  if (/laravel|csrf-token/i.test(html) && headers['set-cookie']?.includes('laravel')) hints.add('Laravel');
  if (headers['x-powered-by']) hints.add(String(headers['x-powered-by']).slice(0, 60));
  return Array.from(hints).slice(0, 8);
}

function selectInternalNavigationPages($, baseUrl, robotsRules) {
  const base = new URL(baseUrl);
  const baseReg = getRegistrableDomain(base.hostname);

  const buckets = [
    { name: 'contact', pattern: /\b(contact|reach[\s-]?us|nous[\s-]?contacter|location|find[\s-]?us)\b/i },
    { name: 'fees', pattern: /\b(fees?|tuition|school[\s-]?fees|pricing|tarifs?|frais|scolarit[eé]|bursary|cost)\b/i },
    { name: 'apply', pattern: /\b(apply|admissions?|postgraduate|undergraduate|book(?:ing)?|reserve|shop|products?)\b/i },
    { name: 'portal', pattern: /\b(portal|library|e-?learning|student|lms|services?|academics?|facult(?:y|ies)|programs?|colleges?)\b/i },
    { name: 'news', pattern: /\b(news|blog|updates?|events?|actualit[eé]s|vacanc|careers?|announcements?)\b/i },
    { name: 'about', pattern: /\b(about|who[\s-]?we[\s-]?are|overview|history|a[\s-]?propos|qui[\s-]?sommes)\b/i },
    { name: 'faq', pattern: /\b(faq|help|support|aide)\b/i },
  ];

  const candidates = [];
  const seen = new Set([base.toString().split('#')[0].replace(/\/$/, '')]);

  $('a[href]').each((_, el) => {
    const rawHref = $(el).attr('href');
    if (!rawHref) return;
    if (/^(#|mailto:|tel:|javascript:|data:)/i.test(rawHref.trim())) return;
    let resolved;
    try {
      resolved = new URL(rawHref.trim(), base.toString());
    } catch {
      return;
    }
    if (!['http:', 'https:'].includes(resolved.protocol)) return;
    if (resolved.port && resolved.port !== '80' && resolved.port !== '443') return;
    if (getRegistrableDomain(resolved.hostname) !== baseReg) return;
    if (/\.(pdf|jpg|jpeg|png|webp|gif|svg|mp4|mp3|zip|doc|docx|xls|xlsx|ppt|pptx)$/i.test(resolved.pathname)) {
      return;
    }

    const cleanStr = `${resolved.origin}${resolved.pathname}${resolved.search}`.replace(/\/$/, '');
    if (seen.has(cleanStr)) return;
    if (!isPathAllowedByRobots(robotsRules, resolved.pathname)) return;
    seen.add(cleanStr);

    const anchorText = $(el).text().replace(/\s+/g, ' ').trim();
    const inNav = $(el).closest('nav, header, [role="navigation"], .menu, .navbar').length > 0;
    const textAndUrl = `${anchorText} ${resolved.pathname}`;

    let matchedBucket = null;
    for (const b of buckets) {
      if (b.pattern.test(textAndUrl)) {
        matchedBucket = b.name;
        break;
      }
    }
    if (!matchedBucket && !inNav) return;

    let priority = 0;
    if (matchedBucket) priority += 10;
    if (inNav) priority += 5;
    if (resolved.hostname === base.hostname) priority += 3;
    if (matchedBucket === 'news' && /\b(news|blog|actualit)/i.test(`${anchorText} ${resolved.pathname}`)) {
      priority += 6;
    }
    if (resolved.search) priority -= 2;

    candidates.push({
      url: resolved.toString(),
      bucket: matchedBucket || 'nav',
      anchorText,
      priority,
    });
  });

  candidates.sort((a, b) => b.priority - a.priority);

  const selected = [];
  const selectedUrls = new Set();
  const bucketOrder = ['news', 'fees', 'apply', 'contact', 'portal', 'about', 'faq', 'nav'];

  // Pass 1: pick top-priority page per distinct functional bucket for balanced breadth
  for (const bName of bucketOrder) {
    if (selected.length >= 8) break;
    const match = candidates.find((c) => c.bucket === bName && !selectedUrls.has(c.url));
    if (match) {
      selected.push(match);
      selectedUrls.add(match.url);
    }
  }
  // Pass 2: fill remaining slots up to 8 by overall priority
  for (const c of candidates) {
    if (selected.length >= 8) break;
    if (!selectedUrls.has(c.url)) {
      selected.push(c);
      selectedUrls.add(c.url);
    }
  }
  return selected;
}

function extractUrlsAndMediaFromPage($, pageUrl, baseHost, evidence) {
  const isHttpsPage = pageUrl.toLowerCase().startsWith('https://');
  const pageText = extractVisibleText($);

  // Links analysis
  $('a[href]').each((_, el) => {
    const rawHref = ($(el).attr('href') || '').trim();
    const anchorText = $(el).text().replace(/\s+/g, ' ').trim().slice(0, 140);
    const inNav = $(el).closest('nav, header, [role="navigation"], .menu, .navbar').length > 0;
    if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) return;

    if (/^mailto:/i.test(rawHref)) {
      const email = rawHref.replace(/^mailto:/i, '').split('?')[0].trim();
      if (email && email.includes('@') && !evidence._seenEmails.has(email.toLowerCase())) {
        evidence._seenEmails.add(email.toLowerCase());
        evidence.conversionAndContact.publicEmails.push({ value: email, sourceUrl: pageUrl });
      }
      return;
    }

    if (/^tel:/i.test(rawHref)) {
      const phone = rawHref.replace(/^tel:/i, '').trim();
      if (phone && !evidence._seenPhones.has(phone)) {
        evidence._seenPhones.add(phone);
        evidence.conversionAndContact.publicPhones.push({ value: phone, sourceUrl: pageUrl });
      }
      return;
    }

    let resolved;
    try {
      resolved = new URL(rawHref, pageUrl);
    } catch {
      return;
    }
    if (!['http:', 'https:'].includes(resolved.protocol)) return;

    const fullUrl = resolved.toString();
    const host = resolved.hostname.toLowerCase();
    const rel = classifyLinkHostRelation(host, baseHost);

    if (!evidence._seenUniqueLinks.has(fullUrl)) {
      evidence._seenUniqueLinks.add(fullUrl);
      if (rel === 'same_domain') evidence.links.hostSummary.sameDomainCount += 1;
      else if (rel === 'subdomain') {
        evidence.links.hostSummary.subdomainCount += 1;
        evidence._subdomainsSet.add(host);
      } else {
        evidence.links.hostSummary.thirdPartyCount += 1;
        evidence._thirdPartyHostsSet.add(host);
      }
    }

    // Track link-check candidates prioritized by importance (skip Cloudflare email-decode script endpoints)
    if (!evidence._linkCandidateMap.has(fullUrl) && !resolved.pathname.startsWith('/cdn-cgi/')) {
      const linkSignalText = `${anchorText} ${resolved.pathname} ${host}`;
      let checkPriority = 1;
      if (inNav) checkPriority += 4;
      if (OFFICIAL_FLOW_KEYWORDS.test(linkSignalText)) checkPriority += 5;
      if (resolved.port && resolved.port !== '80' && resolved.port !== '443') checkPriority += 8;
      if (matchesFreeHostingHost(host)) checkPriority += 7;
      if (/privacy|policy|faq|contact|about/i.test(linkSignalText)) checkPriority += 4;
      if (rel !== 'third_party') checkPriority += 2;
      evidence._linkCandidateMap.set(fullUrl, {
        url: fullUrl,
        anchorText,
        sourceUrl: pageUrl,
        priority: checkPriority,
      });
    }

    // (a) Official flows hosted on free/third-party domains
    const freeHost = matchesFreeHostingHost(host);
    if (freeHost) {
      const combined = `${anchorText} ${host} ${resolved.pathname}`;
      if (OFFICIAL_FLOW_KEYWORDS.test(combined) || inNav) {
        const dedupKey = `${fullUrl}::${pageUrl}`;
        if (!evidence._seenFreeFlows.has(fullUrl)) {
          evidence._seenFreeFlows.add(fullUrl);
          evidence.links.freeHostedOfficialFlows.push({
            url: fullUrl,
            host,
            freeProvider: freeHost,
            anchorText: anchorText || host,
            inPrimaryNav: inNav,
            sourceUrl: pageUrl,
          });
        }
      }
    }

    // (b) Non-standard ports
    if (resolved.port && resolved.port !== '80' && resolved.port !== '443') {
      if (!evidence._seenPortUrls.has(fullUrl)) {
        evidence._seenPortUrls.add(fullUrl);
        evidence.links.nonStandardPortUrls.push({
          url: fullUrl,
          port: resolved.port,
          host,
          anchorText: anchorText || fullUrl,
          sourceUrl: pageUrl,
        });
      }
    }

    // (c) HTTP link on HTTPS page
    if (isHttpsPage && resolved.protocol === 'http:' && !evidence._seenHttpLinks.has(fullUrl)) {
      evidence._seenHttpLinks.add(fullUrl);
      evidence.links.httpLinksOnHttpsPages.push({
        url: fullUrl,
        anchorText: anchorText || fullUrl,
        sourceUrl: pageUrl,
      });
    }

    // WhatsApp CTA
    if (/(wa\.me\/|api\.whatsapp\.com|whatsapp\.com)/i.test(fullUrl)) {
      if (!evidence._seenWhatsapp.has(fullUrl)) {
        evidence._seenWhatsapp.add(fullUrl);
        evidence.conversionAndContact.whatsappLinks.push({ url: fullUrl, anchorText, sourceUrl: pageUrl });
      }
    }

    // Fee / Tuition / Pricing split tracking
    if (
      /\b(fees?|tuition|school[\s-]?fees|acceptance[\s-]?fee|bursary|pricing|tarifs?|frais|scolarit[eé])\b/i.test(
        `${anchorText} ${resolved.pathname}`
      )
    ) {
      if (!evidence._seenFeeLinks.has(fullUrl)) {
        evidence._seenFeeLinks.add(fullUrl);
        const levelHintMatch =
          /\b(\d{3}\s*level|undergraduate|postgraduate|fresh(?:ers)?|returning|jupeb|direct entry|mbbs|nursing|law|engineering)\b/i.exec(
            `${anchorText} ${resolved.pathname}`
          );
        evidence.contentGaps.feeLinks.push({
          url: fullUrl,
          text: anchorText || resolved.pathname,
          levelHint: levelHintMatch ? levelHintMatch[1] : null,
          sourceUrl: pageUrl,
        });
      }
    }

    // Contact / Privacy / FAQ detection
    if (!evidence.conversionAndContact.contactPageUrl && /\b(contact|nous[\s-]?contacter)\b/i.test(`${anchorText} ${resolved.pathname}`)) {
      if (rel !== 'third_party') evidence.conversionAndContact.contactPageUrl = fullUrl;
    }
    if (!evidence.security.privacyPolicyUrl && /\b(privacy|confidentialit[eé]|rgpd|ndpr|ndpa|data[\s-]?protection)\b/i.test(`${anchorText} ${resolved.pathname}`)) {
      evidence.security.privacyPolicyUrl = fullUrl;
    }
    if (!evidence.conversionAndContact.faqUrl && /\b(faq|questions|aide|help)\b/i.test(`${anchorText} ${resolved.pathname}`)) {
      if (rel !== 'third_party') evidence.conversionAndContact.faqUrl = fullUrl;
    }

    // Portal fragmentation tracking
    if (
      /\b(portal|e-?learning|lms|opac|library|apply|admission|pay|remita|bursary|student|staff|erp)\b/i.test(
        `${anchorText} ${host} ${resolved.pathname}`
      ) &&
      (rel === 'subdomain' || Boolean(freeHost) || Boolean(resolved.port && resolved.port !== '80' && resolved.port !== '443'))
    ) {
      evidence._portalHostMap.set(host, {
        host,
        sampleUrl: fullUrl,
        anchorText,
        sourceUrl: pageUrl,
      });
    }

    // Booking / ordering / checkout links
    if (/\b(book|booking|appointment|reserve|reservation|order|checkout|cart|panier|commander|rendez[\s-]?vous|prendre rdv)\b/i.test(`${anchorText} ${resolved.pathname}`)) {
      if (!evidence._seenBookingLinks.has(fullUrl)) {
        evidence._seenBookingLinks.add(fullUrl);
        evidence.conversionAndContact.bookingOrOrderLinks.push({ url: fullUrl, text: anchorText, sourceUrl: pageUrl });
      }
    }
  });

  // Also scan raw attributes for mixed http:// assets on HTTPS pages & non-standard port strings missed above
  if (isHttpsPage) {
    $('script[src], link[href], img[src], iframe[src], video[src], source[src], form[action]').each((_, el) => {
      const tag = el.tagName?.toLowerCase() || 'asset';
      const attrVal = ($(el).attr('src') || $(el).attr('href') || $(el).attr('action') || '').trim();
      if (!attrVal) return;
      if (/^http:\/\//i.test(attrVal) && tag !== 'a') {
        if (!evidence._seenMixedAssets.has(attrVal)) {
          evidence._seenMixedAssets.add(attrVal);
          evidence.security.mixedContent.push({ url: attrVal, tag, sourceUrl: pageUrl });
        }
      }
      try {
        const u = new URL(attrVal, pageUrl);
        if (u.port && u.port !== '80' && u.port !== '443' && !evidence._seenPortUrls.has(u.toString())) {
          evidence._seenPortUrls.add(u.toString());
          evidence.links.nonStandardPortUrls.push({
            url: u.toString(),
            port: u.port,
            host: u.hostname.toLowerCase(),
            anchorText: `${tag} endpoint`,
            sourceUrl: pageUrl,
          });
        }
      } catch {
        // ignore invalid relative strings
      }
    });
  }

  // Freshness: stale year labels in navigation / prominent CTAs
  const currentYear = evidence.freshness.referenceYear;
  $('nav a, header a, .menu a, .navbar a, [role="navigation"] a, h1, h2, h3, .hero a').each((_, el) => {
    const label = $(el).text().replace(/\s+/g, ' ').trim();
    if (!label || label.length > 140) return;
    const isNavElement =
      $(el).closest('nav, header, .menu, .navbar, [role="navigation"]').length > 0 || el.tagName === 'a';
    const yearMatch = /\b(202[0-9])\b/.exec(label);
    if (!yearMatch) return;
    const yr = Number(yearMatch[1]);
    if (yr < currentYear && yr >= 2020) {
      if (/\b(archive|past|history|former|since|founded|established|202\d\s*[-–/]\s*202[6-9])\b/i.test(label)) {
        return;
      }
      // Flag nav items, workshops, conferences, admissions, editions from past years presented as current
      const isActionableOrNav =
        isNavElement ||
        /\b(workshop|conference|seminar|admission|intake|symposium|cohort|summit|registration|atelier|concours)\b/i.test(label);
      if (!isActionableOrNav) return;
      const href = $(el).attr('href') ? String($(el).attr('href')) : '';
      const dedup = `${label.toLowerCase()}::${yr}`;
      if (!evidence._seenStaleLabels.has(dedup)) {
        evidence._seenStaleLabels.add(dedup);
        evidence.freshness.staleNavLabels.push({
          text: label,
          yearFound: yr,
          href,
          location: $(el).closest('nav, header, [role="navigation"]').length > 0 ? 'navigation' : 'prominent_heading',
          sourceUrl: pageUrl,
        });
      }
    }
  });

  // Freshness: dated content items in page text & news
  const dateMatches = pageText.match(/\b(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20\d{2}|20\d{2}-\d{2}-\d{2})\b/gi) || [];
  for (const d of dateMatches.slice(0, 12)) {
    const yrMatch = /(20\d{2})/.exec(d);
    const yr = yrMatch ? Number(yrMatch[1]) : null;
    if (yr && yr <= currentYear + 1 && evidence.freshness.datesFound.length < 30) {
      evidence.freshness.datesFound.push({ dateText: d, year: yr, sourceUrl: pageUrl });
    }
  }

  // Unrelated items (e.g. job adverts) mixed into news/updates feeds
  const isNewsPage = /\b(news|blog|updates|actualites|articles)\b/i.test(pageUrl);
  const newsScope = isNewsPage
    ? $('article, .post, .entry, .news-item, main a, main h2, main h3, .elementor-post__title a, .entry-title a')
    : $('[class*="news"] a, [class*="news"] h2, [class*="news"] h3, [id*="news"] a, [class*="blog"] a, [class*="post"] h2 a, [class*="post"] h3 a, article h2 a, article h3 a, .elementor-post__title a');

  newsScope.each((_, el) => {
    const txt = extractSpacedText($, el);
    if (!txt || txt.length < 8 || txt.length > 220) return;
    const kwMatch = NEWS_JOB_KEYWORDS.exec(txt);
    if (!kwMatch) return;
    const href = $(el).attr('href') || $(el).find('a').attr('href') || '';
    const key = txt.toLowerCase().slice(0, 80);
    if (!evidence._seenNewsMixed.has(key)) {
      evidence._seenNewsMixed.add(key);
      evidence.freshness.unrelatedItemsInNews.push({
        title: txt.slice(0, 180),
        href,
        matchedKeyword: kwMatch[0],
        sourceUrl: pageUrl,
      });
    }
  });

  // Also check headings/list items in explicitly titled News sections if markup uses generic cards
  $('h1, h2, h3, h4').each((_, h) => {
    const headingText = $(h).text().replace(/\s+/g, ' ').trim();
    if (!/\b(latest\s+news|news\s*(?:&|and)\s*events|campus\s+news|actualit[eé]s|recent\s+posts|articles)\b/i.test(headingText)) {
      return;
    }
    const container = $(h).closest('section, .elementor-section, .elementor-widget-wrap, .wp-block-group, div').parent();
    container.find('a, h3, h4, .title').each((__, itemEl) => {
      const txt = $(itemEl).text().replace(/\s+/g, ' ').trim();
      if (!txt || txt.length < 8 || txt.length > 220) return;
      const kwMatch = NEWS_JOB_KEYWORDS.exec(txt);
      if (!kwMatch) return;
      const href = $(itemEl).attr('href') || '';
      const key = txt.toLowerCase().slice(0, 80);
      if (!evidence._seenNewsMixed.has(key)) {
        evidence._seenNewsMixed.add(key);
        evidence.freshness.unrelatedItemsInNews.push({
          title: txt.slice(0, 180),
          href,
          matchedKeyword: kwMatch[0],
          sourceUrl: pageUrl,
        });
      }
    });
  });

  // Content Gaps: Unsourced rankings, employment rates, or superlative stats
  const claimBlocks = new Set();
  $('h1, h2, h3, h4, p, li, .elementor-counter, [class*="counter"], [class*="stat"], [class*="rank"], [class*="claim"], [class*="achievement"], .badge, span').each((_, el) => {
    if ($(el).children('p, section, ul, ol').length > 2) return;
    if ($(el).children('div').length > 4) return;
    const raw = extractSpacedText($, el);
    if (raw.length < 12 || raw.length > 280) return;
    claimBlocks.add(raw);
  });

  const CLAIM_PATTERNS = [
    { type: 'ranking_claim', re: /\b(?:ranked\s+worldwide|ranked|ranking|#1|no\.?\s*1|number\s+one|\d+(?:st|nd|rd|th)\s+in\s+[a-z]+|top\s+\d+|best\s+(?:private\s+)?(?:university|college|clinic|hospital|company|school)|awarded\s+best)\b/i },
    { type: 'employment_outcome_claim', re: /\b(?:\d{2,3}%\s*(?:of\s+)?(?:graduates?|alumni|students?|employment|employed|placement|job\s+rate|pass\s+rate)|graduates?\s+in\s+employment|employability\s+rate)\b/i },
  ];

  for (const snippet of claimBlocks) {
    for (const cp of CLAIM_PATTERNS) {
      if (!cp.re.test(snippet)) continue;
      // Ignore navigation links that are just 2-3 words
      if (snippet.split(/\s+/).length < 4) continue;
      const hasYear = /\b20\d{2}\b/.test(snippet);
      const hasSource = /\b(nuc|webometrics|times higher|qs|scimago|survey|tracer|study|report|source:|according to|adscientific|jamb|unesco|who)\b/i.test(snippet);
      if (!hasYear || !hasSource) {
        const key = snippet.toLowerCase().slice(0, 90);
        if (!evidence._seenUnsourcedClaims.has(key) && evidence.contentGaps.unsourcedClaims.length < 10) {
          evidence._seenUnsourcedClaims.add(key);
          evidence.contentGaps.unsourcedClaims.push({
            snippet: snippet.slice(0, 220),
            claimType: cp.type,
            missingDate: !hasYear,
            missingSource: !hasSource,
            sourceUrl: pageUrl,
          });
        }
      }
      break;
    }
  }

  // Payment providers, live chat, search, forms & accessibility
  if (/(paystack)/i.test($.html())) evidence._paymentProvidersSet.add('Paystack');
  if (/(flutterwave|ravepay)/i.test($.html())) evidence._paymentProvidersSet.add('Flutterwave');
  if (/(fedapay)/i.test($.html())) evidence._paymentProvidersSet.add('FedaPay');
  if (/(kkiapay)/i.test($.html())) evidence._paymentProvidersSet.add('KKiaPay');
  if (/(remita)/i.test($.html())) evidence._paymentProvidersSet.add('Remita');
  if (/(mtn\s*momo|mobile\s*money|moov\s*money)/i.test(pageText)) evidence._paymentProvidersSet.add('Mobile Money');

  if (/(tawk\.to|tidio|intercom|crisp\.chat|zendesk|livechat|drift|hubspot)/i.test($.html())) {
    evidence._liveChatSet.add('Live chat script detected');
  }
  if ($('input[type="search"], input[name="s"], input[name="q"], [role="search"]').length > 0) {
    evidence.conversionAndContact.hasSiteSearch = true;
  }

  // Contact emails/phones/registration IDs in page visible text (public contact pages & footers)
  if (pageUrl === evidence.basics.finalUrl || /\b(contact|about|a-propos)\b/i.test(pageUrl)) {
    const bodyEmails = pageText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
    for (const em of bodyEmails.slice(0, 5)) {
      if (!evidence._seenEmails.has(em.toLowerCase())) {
        evidence._seenEmails.add(em.toLowerCase());
        evidence.conversionAndContact.publicEmails.push({ value: em, sourceUrl: pageUrl });
      }
    }
    const bodyPhones = pageText.match(/(?:\+?(?:234|229)\s?[\d\s()-]{7,15}|\b0[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b)/g) || [];
    for (const ph of bodyPhones.slice(0, 5)) {
      const cleaned = ph.replace(/\s+/g, ' ').trim();
      if (!evidence._seenPhones.has(cleaned)) {
        evidence._seenPhones.add(cleaned);
        evidence.conversionAndContact.publicPhones.push({ value: cleaned, sourceUrl: pageUrl });
      }
    }
    // Printed Nigerian CAC/RC/BN or Beninese RCCM/IFU
    const regMatches =
      pageText.match(/\b(?:RC\s*(?:No\.?|Number)?\s*[:#-]?\s*\d{4,8}|BN\s*[:#-]?\s*\d{4,8}|CAC\s*[:#-]?\s*[A-Z0-9/-]{4,}|RCCM\s*[:#-]?\s*[A-Z0-9/-]{5,}|IFU\s*[:#-]?\s*\d{10,15})\b/gi) || [];
    for (const r of regMatches.slice(0, 5)) {
      if (!evidence._seenRegIds.has(r.trim())) {
        evidence._seenRegIds.add(r.trim());
        evidence.conversionAndContact.registrationIds.push({ value: r.trim(), sourceUrl: pageUrl });
      }
    }
  }

  // Physical address snippets on contact/footer
  $('address, footer, [class*="address"], [class*="contact"]').each((_, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (
      t.length >= 12 &&
      t.length <= 220 &&
      /\b(road|street|st\.|ave|avenue|km|p\.?m\.?b|box|lagos|abuja|ibadan|iwo|osun|ogun|cotonou|porto-?novo|calavi|benin|bénin|quartier|ilot|carré)\b/i.test(t)
    ) {
      if (evidence.conversionAndContact.physicalAddresses.length < 3 && !evidence._seenAddresses.has(t.slice(0, 80))) {
        evidence._seenAddresses.add(t.slice(0, 80));
        evidence.conversionAndContact.physicalAddresses.push({ value: t, sourceUrl: pageUrl });
      }
    }
  });

  // Forms & unlabeled inputs
  $('form').each((_, formEl) => {
    const action = $(formEl).attr('action') || '';
    const method = ($(formEl).attr('method') || 'GET').toUpperCase();
    const controls = $(formEl).find('input:not([type="hidden"]):not([type="submit"]), select, textarea');
    let unlabeled = 0;
    controls.each((__, inp) => {
      const id = $(inp).attr('id');
      const hasAria = Boolean($(inp).attr('aria-label') || $(inp).attr('aria-labelledby'));
      const hasWrapLabel = $(inp).closest('label').length > 0;
      const hasForLabel = id ? $(`label[for="${id}"]`).length > 0 : false;
      if (!hasAria && !hasWrapLabel && !hasForLabel) unlabeled += 1;
    });
    evidence.accessibility.unlabeledInputCount += unlabeled;
    if (evidence.conversionAndContact.forms.length < 15) {
      evidence.conversionAndContact.forms.push({
        action,
        method,
        inputCount: controls.length,
        unlabeledInputs: unlabeled,
        sourceUrl: pageUrl,
      });
    }
  });

  // Images & Alt coverage + Heading structure
  let pageImgs = 0;
  let pageMissingAlt = 0;
  $('img').each((_, img) => {
    pageImgs += 1;
    const alt = $(img).attr('alt');
    if (alt === undefined || alt.trim() === '') pageMissingAlt += 1;
  });
  evidence.seoAndStructuredData.imageAltCoverage.totalImages += pageImgs;
  evidence.seoAndStructuredData.imageAltCoverage.missingAlt += pageMissingAlt;
  evidence.accessibility.missingAltCount += pageMissingAlt;

  const h1List = [];
  $('h1').each((_, h) => {
    const txt = $(h).text().replace(/\s+/g, ' ').trim();
    if (txt) h1List.push(txt.slice(0, 120));
  });
  if (h1List.length === 0) {
    evidence.seoAndStructuredData.headingIssues.push({
      url: pageUrl,
      h1Count: 0,
      issue: 'Missing <h1> heading',
    });
  } else if (h1List.length > 1) {
    evidence.seoAndStructuredData.headingIssues.push({
      url: pageUrl,
      h1Count: h1List.length,
      issue: `Multiple <h1> headings (${h1List.length})`,
    });
  }

  // Cookie banner & Autoplay / Moving media checks
  if (/cookie|consent|rgpd|gdpr|accept cookies|we use cookies/i.test(pageText)) {
    evidence.security.cookieBannerDetected = true;
  }
  const autoplayVids = $('video[autoplay]').length;
  evidence.mobilePerformance.autoplayVideos += autoplayVids;
  if (autoplayVids > 0 && $('video[controls], button[aria-label*="pause" i]').length === 0) {
    evidence.accessibility.movingMediaWithoutPauseControl = true;
  }

  // Language sampling & classification text
  const words = pageText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  if (wordCount < 120 && !/\b(login|signin|portal)\b/i.test(pageUrl)) {
    evidence.contentGaps.thinPages.push({ url: pageUrl, wordCount });
  }

  const frMatches =
    pageText.match(
      /\b(accueil|contactez(?:-nous)?|nous\s+contacter|[àa]\s+propos|qui\s+sommes(?:-nous)?|mentions\s+l[ée]gales|conditions\s+g[ée]n[ée]rales|vous|nous|avec\s+nous|pour\s+vous|notre\s+[ée]quipe|inscription|frais\s+de|tarifs|r[ée]servation|commander|cr[ée]er\s+un\s+compte)\b/gi
    ) || [];
  if (frMatches.length >= 2) {
    evidence._detectedLangsSet.add('fr');
  }
  if (/\b(the|and|with|you|our|welcome|home|about|admissions|contact)\b/i.test(pageText)) {
    evidence._detectedLangsSet.add('en');
  }

  // JSON-LD Structured Data types
  $('script[type="application/ld+json"]').each((_, s) => {
    try {
      const parsed = JSON.parse($(s).html() || '{}');
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];
      for (const item of items) {
        const t = item?.['@type'];
        if (typeof t === 'string') evidence._jsonLdSet.add(t);
        else if (Array.isArray(t)) t.forEach((v) => typeof v === 'string' && evidence._jsonLdSet.add(v));
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  // Skip link check
  if ($('a[href^="#main"], a[href^="#content"], a[class*="skip" i]').length > 0) {
    evidence.accessibility.hasSkipLink = true;
  }

  // Copyright year hints
  const copyMatches = pageText.match(/(?:©|copyright)\s*(?:20\d{2}\s*[-–]\s*)?(20\d{2})/gi) || [];
  for (const cm of copyMatches) {
    const yr = /(20\d{2})$/.exec(cm);
    if (yr) evidence._copyrightYearsSet.add(Number(yr[1]));
  }

  evidence._classificationText += ` ${pageText.slice(0, 1500)}`;

  return {
    url: pageUrl,
    wordCount,
    title: $('title').first().text().replace(/\s+/g, ' ').trim().slice(0, 160),
    h1Count: h1List.length,
    h1Texts: h1List.slice(0, 3),
    scriptCount: $('script').length,
    imageCount: pageImgs,
  };
}

/**
 * Crawls homepage + up to 8 internal navigation pages (cap 12) + checks up to 40 links (concurrency 4)
 * to assemble one structured deterministic evidence JSON object with source URLs on every fact.
 */
export async function collectSiteEvidence(
  rawUrl,
  {
    country = 'Nigeria',
    fetchImpl = fetch,
    dnsLookupImpl = dns.lookup,
    skipDnsLookup = false,
    enablePlaywrightFallback = true,
    onProgress = () => {},
  } = {}
) {
  const progress = (step, message) => {
    try {
      onProgress({ step, message });
    } catch {
      // ignore listener errors
    }
  };

  progress('fetching', 'Validating URL and fetching homepage…');

  const homeFetch = await safeFetchPublicUrl(rawUrl, {
    method: 'GET',
    fetchImpl,
    skipDnsLookup,
    dnsLookupImpl,
  });

  const targetOrigin = new URL(homeFetch.finalUrl).origin;
  const targetHost = new URL(homeFetch.finalUrl).hostname.toLowerCase();
  const referenceYear = new Date().getFullYear();

  const evidence = {
    basics: {
      inputUrl: rawUrl,
      finalUrl: homeFetch.finalUrl,
      statusCode: homeFetch.status,
      reachable: homeFetch.ok,
      fetchError: homeFetch.error || '',
      redirectChain: homeFetch.redirectChain || [],
      usedHeadlessRender: false,
      dnsResolved: homeFetch.dnsResolved,
      title: '',
      metaDescription: '',
      canonical: '',
      lang: '',
      hreflang: [],
      ogTags: {},
      viewport: '',
      favicon: '',
      cmsHints: [],
      copyrightYears: [],
      pagesCrawled: [],
    },
    security: {
      isHttps: homeFetch.finalUrl.toLowerCase().startsWith('https://'),
      hsts: Boolean(homeFetch.headers?.['strict-transport-security']),
      csp: Boolean(homeFetch.headers?.['content-security-policy']),
      xFrameOptions: homeFetch.headers?.['x-frame-options'] || '',
      mixedContent: [],
      cookieBannerDetected: false,
      privacyPolicyUrl: '',
    },
    links: {
      hostSummary: {
        sameDomainCount: 0,
        subdomainCount: 0,
        thirdPartyCount: 0,
        subdomains: [],
        thirdPartyHosts: [],
      },
      freeHostedOfficialFlows: [],
      nonStandardPortUrls: [],
      httpLinksOnHttpsPages: [],
      brokenLinks: [],
      checkedLinksCount: 0,
      portalFragmentation: {
        distinctPortalHosts: [],
        portalLinks: [],
      },
    },
    freshness: {
      referenceYear,
      datesFound: [],
      newestDatedItem: null,
      staleNavLabels: [],
      unrelatedItemsInNews: [],
    },
    conversionAndContact: {
      contactPageUrl: '',
      publicPhones: [],
      publicEmails: [],
      physicalAddresses: [],
      registrationIds: [],
      whatsappLinks: [],
      bookingOrOrderLinks: [],
      paymentProviders: [],
      forms: [],
      liveChatWidgets: [],
      faqUrl: '',
      hasSiteSearch: false,
    },
    contentGaps: {
      thinPages: [],
      feeLinks: [],
      feesSplitAcrossPages: false,
      unsourcedClaims: [],
    },
    seoAndStructuredData: {
      robotsTxt: { exists: null, status: null, disallowedCount: 0, disallowedSkippedPaths: [] },
      sitemapXml: { exists: null, status: null },
      jsonLdTypes: [],
      headingIssues: [],
      imageAltCoverage: { totalImages: 0, missingAlt: 0, coveragePct: 100 },
    },
    mobilePerformance: {
      homepageBytes: homeFetch.byteLength || 0,
      scriptCount: 0,
      imageCount: 0,
      largeImageHints: 0,
      autoplayVideos: 0,
      pagespeedMobile: null,
    },
    accessibility: {
      missingAltCount: 0,
      unlabeledInputCount: 0,
      hasSkipLink: false,
      hasLangAttr: false,
      movingMediaWithoutPauseControl: false,
    },
    language: {
      htmlLang: '',
      detectedLanguages: [],
      hasFrenchVersion: false,
      isBeninTarget: country === 'Benin' || /\.bj$/i.test(targetHost),
      missingFrenchForBenin: false,
    },
    notVerifiedReasons: [],
    collectedUrls: [homeFetch.finalUrl],

    // Internal dedup sets cleaned before returning JSON
    _seenUniqueLinks: new Set(),
    _subdomainsSet: new Set(),
    _thirdPartyHostsSet: new Set(),
    _linkCandidateMap: new Map(),
    _seenFreeFlows: new Set(),
    _seenPortUrls: new Set(),
    _seenHttpLinks: new Set(),
    _seenMixedAssets: new Set(),
    _seenWhatsapp: new Set(),
    _seenFeeLinks: new Set(),
    _seenBookingLinks: new Set(),
    _seenEmails: new Set(),
    _seenPhones: new Set(),
    _seenRegIds: new Set(),
    _seenAddresses: new Set(),
    _seenStaleLabels: new Set(),
    _seenNewsMixed: new Set(),
    _seenUnsourcedClaims: new Set(),
    _paymentProvidersSet: new Set(),
    _liveChatSet: new Set(),
    _detectedLangsSet: new Set(),
    _jsonLdSet: new Set(),
    _copyrightYearsSet: new Set(),
    _portalHostMap: new Map(),
    _classificationText: '',
  };

  if (!homeFetch.ok || !homeFetch.text) {
    evidence.notVerifiedReasons.push(
      homeFetch.error
        ? `Homepage did not load cleanly (${homeFetch.error}); internal crawl was skipped.`
        : `Homepage returned HTTP ${homeFetch.status || 'error'}; internal crawl was skipped.`
    );
    return finalizeEvidenceObject(evidence);
  }

  let homeHtml = homeFetch.text;
  let $home = cheerio.load(homeHtml);
  const initialVisible = extractVisibleText($home);

  if (enablePlaywrightFallback && fetchImpl === fetch && looksLikeJsRenderedShell(homeHtml, initialVisible)) {
    progress('rendering', 'Static HTML appears JS-rendered; running SSRF-safe Playwright fallback…');
    const rendered = await renderJsFallbackWithPlaywright(homeFetch.finalUrl, {
      skipDnsLookup,
      dnsLookupImpl,
    });
    if (rendered.rendered && rendered.html) {
      homeHtml = rendered.html;
      $home = cheerio.load(homeHtml);
      evidence.basics.usedHeadlessRender = true;
    } else if (rendered.reason) {
      evidence.notVerifiedReasons.push(`Headless JS fallback unavailable: ${rendered.reason}`);
    }
  }

  // Check robots.txt & sitemap.xml in parallel
  const [robotsInfo, sitemapRes] = await Promise.all([
    fetchAndParseRobotsTxt(targetOrigin, { fetchImpl, skipDnsLookup, dnsLookupImpl }),
    safeFetchPublicUrl(`${targetOrigin}/sitemap.xml`, {
      method: 'HEAD',
      timeoutMs: 6000,
      maxBytes: 64 * 1024,
      fetchImpl,
      skipDnsLookup,
      dnsLookupImpl,
    }).catch(() => null),
  ]);

  evidence.seoAndStructuredData.robotsTxt = {
    exists: robotsInfo.exists,
    status: robotsInfo.status,
    disallowedCount: robotsInfo.rules?.disallow?.length || 0,
    disallowedSkippedPaths: [],
  };
  evidence.seoAndStructuredData.sitemapXml = {
    exists: Boolean(sitemapRes?.ok),
    status: sitemapRes?.status ?? null,
  };

  // Extract Homepage basics
  evidence.basics.title = $home('title').first().text().replace(/\s+/g, ' ').trim().slice(0, 160);
  evidence.basics.metaDescription = String($home('meta[name="description"]').attr('content') || '').trim().slice(0, 320);
  evidence.basics.canonical = String($home('link[rel="canonical"]').attr('href') || '').trim();
  const htmlLang = String($home('html').attr('lang') || '').trim();
  evidence.basics.lang = htmlLang;
  evidence.language.htmlLang = htmlLang;
  evidence.accessibility.hasLangAttr = Boolean(htmlLang);
  $home('link[rel="alternate"][hreflang]').each((_, el) => {
    const hl = String($home(el).attr('hreflang') || '').trim();
    const hr = String($home(el).attr('href') || '').trim();
    if (hl && hr) evidence.basics.hreflang.push({ lang: hl, href: hr });
  });
  $home('meta[property^="og:"]').each((_, el) => {
    const p = $home(el).attr('property');
    const c = $home(el).attr('content');
    if (p && c) evidence.basics.ogTags[p] = String(c).slice(0, 200);
  });
  evidence.basics.viewport = String($home('meta[name="viewport"]').attr('content') || '').trim();
  evidence.basics.favicon = String(
    $home('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]').first().attr('href') || ''
  ).trim();
  evidence.basics.cmsHints = detectCmsHints($home, homeHtml, homeFetch.headers);

  const homePageMetrics = extractUrlsAndMediaFromPage($home, homeFetch.finalUrl, targetHost, evidence);
  evidence.basics.pagesCrawled.push({
    url: homeFetch.finalUrl,
    status: homeFetch.status,
    title: homePageMetrics.title,
    wordCount: homePageMetrics.wordCount,
    h1Count: homePageMetrics.h1Count,
    h1Texts: homePageMetrics.h1Texts,
  });
  evidence.mobilePerformance.scriptCount = homePageMetrics.scriptCount;
  evidence.mobilePerformance.imageCount = homePageMetrics.imageCount;
  evidence.mobilePerformance.largeImageHints = $home('img[src*="-2048"], img[src*="full"], img[width]').filter((_, el) => {
    const w = Number($home(el).attr('width') || 0);
    return w >= 1200;
  }).length;

  // Select up to 8 internal nav pages and fetch concurrently (max 12 pages total, concurrency 4)
  const navTargets = selectInternalNavigationPages($home, homeFetch.finalUrl, robotsInfo.rules).slice(
    0,
    Math.max(0, AUDIT_FETCH_LIMITS.MAX_PAGES_PER_AUDIT - 4) // Keep cap headroom for homepage, robots, sitemap, PageSpeed
  );

  if (navTargets.length > 0) {
    progress('fetching', `Fetching ${navTargets.length + 1} pages…`);
    await runWithConcurrency(navTargets, AUDIT_FETCH_LIMITS.LINK_CHECK_CONCURRENCY, async (target) => {
      const subRes = await safeFetchPublicUrl(target.url, {
        method: 'GET',
        fetchImpl,
        skipDnsLookup,
        dnsLookupImpl,
      }).catch(() => null);

      if (!subRes || !subRes.ok || !subRes.text) {
        if (subRes && subRes.status >= 400 && subRes.status !== 401 && subRes.status !== 403) {
          evidence.links.brokenLinks.push({
            url: target.url,
            status: subRes.status,
            error: subRes.error || `HTTP ${subRes.status}`,
            anchorText: target.anchorText,
            sourceUrl: homeFetch.finalUrl,
          });
        }
        return;
      }

      if (!/html|xhtml/i.test(subRes.contentType || 'text/html')) return;
      evidence.collectedUrls.push(subRes.finalUrl);
      const $sub = cheerio.load(subRes.text);
      const m = extractUrlsAndMediaFromPage($sub, subRes.finalUrl, targetHost, evidence);
      evidence.basics.pagesCrawled.push({
        url: subRes.finalUrl,
        status: subRes.status,
        title: m.title,
        wordCount: m.wordCount,
        h1Count: m.h1Count,
        h1Texts: m.h1Texts,
      });
    });
  }

  // Also check top 40 links with concurrency 4 (exclude URLs we already fetched above cleanly to save quota)
  const alreadyFetched = new Set(evidence.collectedUrls);
  const candidatesToCheck = Array.from(evidence._linkCandidateMap.values())
    .filter((c) => !alreadyFetched.has(c.url))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, AUDIT_FETCH_LIMITS.MAX_LINK_CHECKS);

  if (candidatesToCheck.length > 0) {
    progress('checking_links', `Checking ${candidatesToCheck.length} links (concurrency 4)…`);
    const linkCheckSummary = await checkLinksWithConcurrency(candidatesToCheck, {
      maxChecks: AUDIT_FETCH_LIMITS.MAX_LINK_CHECKS,
      concurrency: AUDIT_FETCH_LIMITS.LINK_CHECK_CONCURRENCY,
      fetchImpl,
      skipDnsLookup,
      dnsLookupImpl,
    });
    evidence.links.checkedLinksCount = linkCheckSummary.checkedCount;
    const seenBroken = new Set(evidence.links.brokenLinks.map((b) => b.url));
    for (const b of linkCheckSummary.brokenLinks) {
      if (!seenBroken.has(b.url)) {
        seenBroken.add(b.url);
        evidence.links.brokenLinks.push({
          url: b.url,
          status: b.status,
          error: b.error,
          anchorText: b.anchorText,
          sourceUrl: b.sourceUrl,
        });
      }
    }
    if (evidence._linkCandidateMap.size > AUDIT_FETCH_LIMITS.MAX_LINK_CHECKS) {
      evidence.notVerifiedReasons.push(
        `Link verification capped at top ${AUDIT_FETCH_LIMITS.MAX_LINK_CHECKS} links out of ${evidence._linkCandidateMap.size} discovered URLs.`
      );
    }
  }

  // Optional Google PageSpeed Insights Mobile API when PAGESPEED_API_KEY is configured
  if (env.PAGESPEED_API_KEY) {
    try {
      const psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
        homeFetch.finalUrl
      )}&strategy=mobile&key=${encodeURIComponent(env.PAGESPEED_API_KEY)}`;
      const psiRes = await fetchImpl(psiUrl).catch(() => null);
      if (psiRes?.ok) {
        const psiJson = await psiRes.json();
        const score = psiJson?.lighthouseResult?.categories?.performance?.score;
        const fcp = psiJson?.lighthouseResult?.audits?.['first-contentful-paint']?.numericValue;
        const lcp = psiJson?.lighthouseResult?.audits?.['largest-contentful-paint']?.numericValue;
        if (typeof score === 'number') {
          evidence.mobilePerformance.pagespeedMobile = {
            score: Math.round(score * 100),
            fcpMs: typeof fcp === 'number' ? Math.round(fcp) : null,
            lcpMs: typeof lcp === 'number' ? Math.round(lcp) : null,
          };
        }
      }
    } catch {
      evidence.notVerifiedReasons.push('Google PageSpeed Insights mobile API did not return a score.');
    }
  } else {
    evidence.notVerifiedReasons.push(
      'Google PageSpeed Insights Core Web Vitals not measured (PAGESPEED_API_KEY not configured).'
    );
  }

  return finalizeEvidenceObject(evidence);
}

function finalizeEvidenceObject(evidence) {
  evidence.links.hostSummary.subdomains = Array.from(evidence._subdomainsSet).slice(0, 30);
  evidence.links.hostSummary.thirdPartyHosts = Array.from(evidence._thirdPartyHostsSet).slice(0, 40);

  const portalEntries = Array.from(evidence._portalHostMap.values());
  evidence.links.portalFragmentation = {
    distinctPortalHosts: portalEntries.map((p) => p.host),
    portalLinks: portalEntries,
  };

  evidence.conversionAndContact.paymentProviders = Array.from(evidence._paymentProvidersSet);
  evidence.conversionAndContact.liveChatWidgets = Array.from(evidence._liveChatSet);
  evidence.basics.copyrightYears = Array.from(evidence._copyrightYearsSet).sort((a, b) => b - a);
  evidence.seoAndStructuredData.jsonLdTypes = Array.from(evidence._jsonLdSet);

  const totalImgs = evidence.seoAndStructuredData.imageAltCoverage.totalImages;
  const missingAlt = evidence.seoAndStructuredData.imageAltCoverage.missingAlt;
  evidence.seoAndStructuredData.imageAltCoverage.coveragePct =
    totalImgs > 0 ? Math.round(((totalImgs - missingAlt) / totalImgs) * 100) : 100;

  // Fee splitting check: 2+ distinct fee URLs across levels/programs or multiple PDFs
  const distinctFeeUrls = new Set(evidence.contentGaps.feeLinks.map((f) => f.url.split('#')[0]));
  const hasLevelSpecificHints = evidence.contentGaps.feeLinks.some((f) => Boolean(f.levelHint));
  evidence.contentGaps.feesSplitAcrossPages =
    distinctFeeUrls.size >= 2 && (hasLevelSpecificHints || distinctFeeUrls.size >= 3);

  // Freshness newest item
  if (evidence.freshness.datesFound.length > 0) {
    const validDated = [...evidence.freshness.datesFound].sort((a, b) => {
      if ((b.year || 0) !== (a.year || 0)) return (b.year || 0) - (a.year || 0);
      const tA = Date.parse(a.dateText);
      const tB = Date.parse(b.dateText);
      if (!Number.isNaN(tA) && !Number.isNaN(tB)) return tB - tA;
      return 0;
    });
    evidence.freshness.newestDatedItem = validDated[0] || null;
  }

  // Language completion
  if (evidence.language.htmlLang.toLowerCase().startsWith('fr')) evidence._detectedLangsSet.add('fr');
  if (evidence.language.htmlLang.toLowerCase().startsWith('en')) evidence._detectedLangsSet.add('en');
  if (evidence.basics.hreflang.some((h) => h.lang.toLowerCase().startsWith('fr'))) {
    evidence._detectedLangsSet.add('fr');
  }
  evidence.language.detectedLanguages = Array.from(evidence._detectedLangsSet);
  evidence.language.hasFrenchVersion = evidence._detectedLangsSet.has('fr');
  evidence.language.missingFrenchForBenin =
    evidence.language.isBeninTarget && !evidence.language.hasFrenchVersion;

  // Strip internal underscores except _classificationText (needed by siteType classifier before cleanup)
  const classificationText = evidence._classificationText;
  for (const key of Object.keys(evidence)) {
    if (key.startsWith('_')) delete evidence[key];
  }
  Object.defineProperty(evidence, '_classificationText', {
    value: classificationText,
    enumerable: false,
    configurable: true,
  });

  return evidence;
}
