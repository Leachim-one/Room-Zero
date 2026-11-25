import dns from 'dns/promises';
import { getRegistrableDomain } from './siteEvidenceCollector.service.js';
import { classifySiteType } from '../config/siteAuditProfiles.js';

const FREE_WEBMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'aol.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'ymail.com',
  'gmx.com',
]);

/**
 * Looks up public domain registration creation date via RDAP (zero personal registrant data extracted).
 */
export async function lookupPublicDomainAgeRdap(
  hostname = '',
  { fetchImpl = fetch, timeoutMs = 5500 } = {}
) {
  const regDomain = getRegistrableDomain(hostname);
  if (!regDomain) {
    return { available: false, reason: 'No hostname supplied' };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`https://rdap.org/domain/${encodeURIComponent(regDomain)}`, {
      method: 'GET',
      headers: {
        Accept: 'application/rdap+json,application/json',
        'User-Agent': 'RoomZero-OpportunitiesHub/2.0 (+educational-local-audit; non-automated-outreach)',
      },
      signal: ctrl.signal,
    });
    if (!res?.ok) {
      return { available: false, status: res?.status || null, reason: `RDAP returned ${res?.status || 'error'}` };
    }
    const json = await res.json().catch(() => null);
    const events = Array.isArray(json?.events) ? json.events : [];
    const regEvent =
      events.find((e) => String(e?.eventAction || '').toLowerCase() === 'registration') ||
      events.find((e) => String(e?.eventAction || '').toLowerCase() === 'created');
    if (!regEvent?.eventDate) {
      return { available: false, reason: 'No registration date returned by RDAP' };
    }
    const createdMs = Date.parse(regEvent.eventDate);
    if (Number.isNaN(createdMs)) {
      return { available: false, reason: 'Unparseable RDAP registration date' };
    }
    const ageYears = Math.max(0, Number(((Date.now() - createdMs) / (365.25 * 24 * 3600 * 1000)).toFixed(2)));
    return {
      available: true,
      domain: regDomain,
      registeredAt: new Date(createdMs).toISOString().slice(0, 10),
      domainAgeYears: ageYears,
    };
  } catch (err) {
    return { available: false, reason: err?.message || 'RDAP lookup timed out' };
  } finally {
    clearTimeout(timer);
  }
}

const SKILL_MATCHERS = Object.freeze({
  'mern stack': /\b(mern|react.*node|node.*react|full[\s-]?stack|javascript|typescript|mongo|express)\b/i,
  'node.js/express': /\b(node\.?js|nodejs|express|nestjs|backend|server-side|javascript|typescript)\b/i,
  mongodb: /\b(mongodb|mongoose|nosql|database)\b/i,
  react: /\b(react|reactjs|next\.?js|nextjs|frontend|ui|spa|tailwind)\b/i,
  'rest apis': /\b(rest|api|apis|graphql|microservice|webhook|integration)\b/i,
  authentication: /\b(auth|authentication|jwt|oauth|sso|login|portal|rbac|dashboard)\b/i,
  'payment integration': /\b(pay|payment|payments|checkout|stripe|paystack|flutterwave|fedapay|mobile money|invoice|fee|fees|tuition)\b/i,
  deployment: /\b(deploy|deployment|docker|ci\/cd|nginx|caddy|https|ssl|vercel|aws|hosting|linux|cloudflare)\b/i,
});

export function matchProfileSkills(text = '', allowedSkills = []) {
  const lowerText = String(text || '').toLowerCase();
  const matched = [];
  for (const skill of allowedSkills || []) {
    const clean = String(skill || '').trim();
    if (!clean) continue;
    const matcher = SKILL_MATCHERS[clean.toLowerCase()];
    if (matcher) {
      if (matcher.test(lowerText)) matched.push(clean);
    } else {
      const escaped = clean.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lowerText)) matched.push(clean);
    }
  }
  return Array.from(new Set(matched));
}

/**
 * Computes deterministic heuristic Trust Score (0-100, "heuristic, not proof"),
 * job-post & financial scam red flags, Target Profile fit signals,
 * and composite Need x Fit x Trust Lead Score with itemized reasons for every point.
 */
export async function verifyLeadOrJob({
  leadType = 'business',
  businessName = '',
  websiteUrl = '',
  country = 'Nigeria',
  city = '',
  language = '',
  roleOrNeed = '',
  hasWebsite = null,
  osmNodeUrl = '',
  jobPostText = '',
  contactEmail = '',
  contactChannel = '',
  statedPay = '',
  evidence = null,
  report = null,
  targetProfile = null,
  fetchImpl = fetch,
  dnsLookupImpl = dns.lookup,
  skipDnsLookup = false,
  skipRdapLookup = false,
  manualOverride = null,
  overrideReason = '',
} = {}) {
  const isNoWebsiteLocalBusiness =
    leadType === 'business' && !websiteUrl && (hasWebsite === false || Boolean(osmNodeUrl));
  let hostname = '';
  if (websiteUrl) {
    try {
      const normalized = /^https?:\/\//i.test(websiteUrl) ? websiteUrl : `https://${websiteUrl}`;
      hostname = new URL(normalized).hostname.toLowerCase();
    } catch {
      hostname = '';
    }
  }

  // Signal 1: DNS resolution
  let dnsResolves = Boolean(evidence?.basics?.dnsResolved);
  if (!dnsResolves && hostname && !skipDnsLookup) {
    try {
      const recs = await dnsLookupImpl(hostname, { all: true });
      dnsResolves = Array.isArray(recs) ? recs.length > 0 : Boolean(recs?.address);
    } catch {
      dnsResolves = false;
    }
  } else if (hostname && skipDnsLookup && evidence?.basics?.reachable) {
    dnsResolves = true;
  }

  // Signal 2: Public RDAP domain age (never personal registrant info)
  const rdapInfo =
    hostname && !skipRdapLookup
      ? await lookupPublicDomainAgeRdap(hostname, { fetchImpl })
      : { available: false, reason: skipRdapLookup ? 'RDAP skipped in test mode' : 'No website URL' };

  const isHttps = Boolean(
    evidence ? evidence?.security?.isHttps : /^https:\/\//i.test(String(websiteUrl || '').trim())
  );

  const curYear = new Date().getFullYear();
  const hasRecentDates =
    (evidence?.basics?.copyrightYears || []).some((y) => y >= curYear - 1) ||
    (evidence?.freshness?.datesFound || []).some((d) => (d.year || 0) >= curYear - 1);

  const hasContactPage = Boolean(
    evidence?.conversionAndContact?.contactPageUrl ||
      (evidence?.conversionAndContact?.publicEmails || []).length > 0 ||
      (evidence?.conversionAndContact?.publicPhones || []).length > 0
  );

  // Business name consistency across pages / title / post
  const normalizedBiz = String(businessName || '')
    .toLowerCase()
    .replace(/\b(ltd|limited|plc|inc|sarl|sa|university|clinic|hotel|nigeria|benin)\b/gi, '')
    .trim();
  const pageTitleSample = [
    evidence?.basics?.title || '',
    ...(evidence?.basics?.pagesCrawled || []).map((p) => p.title || ''),
  ]
    .join(' ')
    .toLowerCase();
  const nameConsistent = Boolean(
    normalizedBiz &&
      normalizedBiz.length >= 3 &&
      (pageTitleSample.includes(normalizedBiz) ||
        normalizedBiz
          .split(/\s+/)
          .filter((w) => w.length >= 4)
          .some((w) => pageTitleSample.includes(w) || (hostname && hostname.includes(w))))
  );

  const registrationIds = evidence?.conversionAndContact?.registrationIds || [];
  const printedRegMatch =
    registrationIds.length > 0 ||
    /\b(?:RC\s*(?:No\.?)?\s*\d{4,}|BN\s*\d{4,}|CAC\s*[A-Z0-9/-]{4,}|RCCM\s*[A-Z0-9/-]{4,}|IFU\s*\d{10,})\b/i.test(
      jobPostText || ''
    );

  const physicalAddressPresent = Boolean((evidence?.conversionAndContact?.physicalAddresses || []).length > 0);

  // Itemized legitimacy scoring (0-100 positive base before scam penalties)
  const trustReasons = [];
  const addSignal = (signal, maxPoints, passed, detail) => {
    const points = passed ? maxPoints : 0;
    trustReasons.push({ signal, points, maxPoints, passed: Boolean(passed), detail });
  };

  addSignal(
    'Domain resolves via DNS',
    15,
    isNoWebsiteLocalBusiness ? true : dnsResolves,
    isNoWebsiteLocalBusiness
      ? 'Physical business mapped on OpenStreetMap with no website yet (valid web-build lead).'
      : dnsResolves
        ? `${hostname} resolves cleanly.`
        : hostname
          ? `${hostname} did not resolve via DNS.`
          : 'No website domain supplied.'
  );
  addSignal(
    'Valid HTTPS',
    15,
    isHttps,
    isNoWebsiteLocalBusiness
      ? 'No public website yet — opportunity to deploy first HTTPS site.'
      : isHttps
        ? 'Primary site serves over HTTPS.'
        : 'HTTPS not confirmed on target website.'
  );
  addSignal(
    'Public domain age (RDAP >= 1 year)',
    15,
    rdapInfo.available && rdapInfo.domainAgeYears >= 1,
    rdapInfo.available
      ? `Public RDAP creation date ${rdapInfo.registeredAt} (~${rdapInfo.domainAgeYears} yrs old).`
      : `Public RDAP age unavailable (${rdapInfo.reason}).`
  );
  addSignal(
    'Site updated recently',
    10,
    hasRecentDates,
    hasRecentDates
      ? `Observed ${curYear - 1}/${curYear} dated updates or copyright year on site.`
      : 'No recent date/copyright signal observed in crawled text.'
  );
  addSignal(
    'Public contact page or printed office contact',
    15,
    hasContactPage || Boolean(contactChannel),
    hasContactPage || Boolean(contactChannel)
      ? 'Organisation publishes public contact page/phone/email details.'
      : 'No verified contact page or business email/phone observed.'
  );
  addSignal(
    'Business name consistent with domain/pages',
    10,
    isNoWebsiteLocalBusiness ? Boolean(businessName) : nameConsistent,
    isNoWebsiteLocalBusiness
      ? `OSM tag records venue name "${businessName}"${city ? ` in ${city}` : ''}.`
      : nameConsistent
        ? `"${businessName}" aligns cleanly with crawled page titles/domain.`
        : `Could not match "${businessName}" cleanly across site domain/titles.`
  );
  addSignal(
    'Printed registration ID (Nigeria CAC/RC or Benin RCCM/IFU)',
    10,
    printedRegMatch,
    printedRegMatch
      ? `Found registration reference: ${registrationIds.map((r) => r.value).join(', ') || 'in posting text'}.`
      : 'No CAC/RC/RCCM/IFU registration number printed on public pages.'
  );
  addSignal(
    'Physical street/campus address printed',
    10,
    physicalAddressPresent,
    physicalAddressPresent
      ? `Printed location: ${evidence.conversionAndContact.physicalAddresses[0].value.slice(0, 120)}`
      : 'No clear physical street/campus address found on contact/footer.'
  );

  // Scam Red Flags (especially for job posts & cold leads)
  const combinedPost = [jobPostText, statedPay, contactEmail, contactChannel].filter(Boolean).join(' ').trim();
  const scamFlags = [];

  if (/\b(registration\s*fee|processing\s*fee|pay\s*(?:a\s*)?(?:fee|deposit|form)|application\s*fee|send\s*(?:₦|naira|fcfa|\$)|training\s*fee\s*before)\b/i.test(combinedPost)) {
    scamFlags.push({
      id: 'upfront_fee_requested',
      severity: 'high',
      penalty: 45,
      detail: 'Job post or offer mentions paying an upfront application, registration, or training fee.',
    });
  }

  const emailsToInspect = [
    contactEmail,
    ...(jobPostText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []),
  ]
    .map((e) => String(e || '').trim().toLowerCase())
    .filter(Boolean);

  for (const em of emailsToInspect) {
    const dom = em.split('@')[1] || '';
    if (FREE_WEBMAIL_DOMAINS.has(dom) && (leadType === 'job' || businessName)) {
      scamFlags.push({
        id: 'free_webmail_company_role',
        severity: 'high',
        penalty: 25,
        detail: `Uses free personal webmail (${dom}) instead of a matching corporate domain.`,
      });
      break;
    }
  }

  if (
    (/\b(whatsapp\s*only|dm\s*on\s*telegram|telegram\s*@|only\s*(?:on\s*)?whatsapp|inbox\s*me)\b/i.test(combinedPost) ||
      /whatsapp|telegram/i.test(contactChannel || '')) &&
    !emailsToInspect.some((em) => !FREE_WEBMAIL_DOMAINS.has(em.split('@')[1] || '')) &&
    !websiteUrl
  ) {
    scamFlags.push({
      id: 'whatsapp_telegram_only_contact',
      severity: 'high',
      penalty: 25,
      detail: 'Relies exclusively on WhatsApp/Telegram contact without an official domain email or website.',
    });
  }

  if (/\b(?:guaranteed\s*(?:₦|naira|\$|income|million|[\d,]{4,}|earn)|earn\s*(?:₦\s*[\d,]{5,}|\$\s*[\d,]{3,}|[\d,]{5,}\s*fcfa)\s*(?:per|a|every)\s*(?:day|week)|[\d,]{5,}\s*(?:naira|fcfa)?\s*(?:per|a|every)\s*(?:day|week)\s*guaranteed|no experience needed.*high\s*pay|easy\s*money|get rich)\b/i.test(combinedPost)) {
    scamFlags.push({
      id: 'unrealistic_pay_promise',
      severity: 'high',
      penalty: 30,
      detail: 'Promises unrealistic guaranteed daily/weekly earnings with minimal requirements.',
    });
  }

  if (/\b(urgent(?:ly)?\s*(?:needed|hiring)|apply\s*within\s*\d+\s*hours?|limited\s*slots?\s*remaining|hurry\s*now|reply\s*immediately|first\s*\d+\s*applicants)\b/i.test(combinedPost)) {
    scamFlags.push({
      id: 'artificial_urgency_pressure',
      severity: 'medium',
      penalty: 15,
      detail: 'Uses artificial urgency pressure ("apply within 24 hours", "limited slots").',
    });
  }

  if (leadType === 'job' && !websiteUrl && !hostname) {
    scamFlags.push({
      id: 'missing_company_website',
      severity: 'high',
      penalty: 25,
      detail: 'Job listing provides no verifiable employer website URL.',
    });
  }

  if (leadType === 'job' && websiteUrl && evidence?.basics?.reachable && normalizedBiz.length >= 4 && !nameConsistent) {
    scamFlags.push({
      id: 'company_name_mismatch',
      severity: 'medium',
      penalty: 20,
      detail: `Employer name ("${businessName}") does not match crawled website titles/domain (${hostname}).`,
    });
  }

  if (/\b(kindly\s+send\s+your\s+cv\s+and\s+bank|dear\s+esteemed\s+applicant|congratulations\s+you\s+have\s+been\s+shortlisted\s+without)\b/i.test(combinedPost)) {
    scamFlags.push({
      id: 'copied_boilerplate_scam_template',
      severity: 'high',
      penalty: 30,
      detail: 'Contains well-known copied scam/phishing recruitment boilerplate.',
    });
  }

  if (
    /\b(cash\s+(?:a\s+)?che(?:que|ck)|deposit\s+(?:a\s+)?che(?:que|ck)|forward\s+(?:the\s+)?(?:money|funds|payment)|receive\s+(?:client\s+)?(?:money|funds|payments?)\s*(?:into|to|on)|transfer\s+(?:the\s+)?funds\s+to|western\s+union|money\s*mule|process\s+payments?\s+(?:from|via|through)\s+your\s+(?:personal|bank))\b/i.test(
      combinedPost
    )
  ) {
    scamFlags.push({
      id: 'money_mule_or_cheque_forwarding',
      severity: 'high',
      penalty: 50,
      detail: 'Asks applicant to receive/forward money or deposit/cash a cheque — classic money-mule scam.',
    });
  }

  const positivePoints = trustReasons.reduce((acc, r) => acc + r.points, 0);
  const penaltyPoints = scamFlags.reduce((acc, s) => acc + s.penalty, 0);
  const trustScore = Math.max(0, Math.min(100, positivePoints - penaltyPoints));

  // Need Score (0-100) + itemized reasons
  const findings = report?.findings || [];
  const needReasons = [];
  let needScore = 25;
  if (findings.length > 0) {
    const weighted = findings.reduce((sum, f) => {
      const pts = f.severity === 'high' ? 22 : f.severity === 'medium' ? 12 : 5;
      needReasons.push({ reason: `${f.title} (${f.severity})`, points: pts });
      return sum + pts;
    }, 0);
    needScore = Math.min(100, Math.max(20, weighted));
  } else if (isNoWebsiteLocalBusiness) {
    needScore = 82;
    needReasons.push({ reason: 'No public website tag found on OpenStreetMap', points: 60 });
    needReasons.push({ reason: 'Local business needs mobile landing page & booking/WhatsApp CTA', points: 22 });
  } else if (leadType === 'job') {
    needScore = 68;
    needReasons.push({ reason: 'Active public hiring / engineering requirement', points: 68 });
  } else {
    needReasons.push({ reason: 'Baseline web optimization check (run deep audit for more evidence)', points: 25 });
  }

  // Fit Signals bounded strictly by Target Profile when provided
  const fullEvidenceText = `${roleOrNeed || ''} ${jobPostText || ''} ${report?.summary || ''} ${(report?.findings || []).map((f) => `${f.title} ${f.suggested_fix}`).join(' ')} ${evidence?.basics?.title || ''}`.toLowerCase();
  const profileSkills = Array.isArray(targetProfile?.skills) && targetProfile.skills.length > 0
    ? targetProfile.skills
    : ['MERN stack', 'Node.js/Express', 'MongoDB', 'React', 'REST APIs', 'Authentication', 'Payment integration', 'Deployment'];
  const matchedProfileSkills = matchProfileSkills(fullEvidenceText, profileSkills);

  const mernNeeds = [];
  if (/\b(portal|login|student|dashboard|admin|account|application|pg|postgraduate)\b/.test(fullEvidenceText)) mernNeeds.push('Authenticated Portal / Dashboard');
  if (/\b(book|booking|appointment|reservation|schedule)\b/.test(fullEvidenceText)) mernNeeds.push('Online Booking & Scheduling');
  if (/\b(pay|fee|fees|tuition|checkout|paystack|flutterwave|fedapay|mobile money|invoice)\b/.test(fullEvidenceText)) mernNeeds.push('Local Payments / Fee Matrix');
  if (/\b(news|careers|vacanc|cms|blog|wordpress|wix|elementor)\b/.test(fullEvidenceText)) mernNeeds.push('Content Architecture & Careers Hub');
  if (/\b(mern|react|node|mongodb|express|full[\s-]?stack|api|backend|frontend)\b/.test(fullEvidenceText)) mernNeeds.push('Direct Full-Stack / MERN Match');
  if (isNoWebsiteLocalBusiness) mernNeeds.push('Starter Website & Mobile Conversion Flow');

  const detectedSiteType = report?.site_type || (evidence ? classifySiteType(evidence) : 'other');
  const orgSizeBudgetHint =
    ['university/school', 'NGO/government', 'clinic/hospital', 'startup/SaaS'].includes(detectedSiteType)
      ? 'Institutional / mid-tier budget capacity'
      : 'SME starter-to-growth sprint budget';

  const detectedLangs = evidence?.language?.detectedLanguages?.length
    ? evidence.language.detectedLanguages
    : language === 'FR' || /\b(le|la|des|vous|bonjour|bénin|cotonou)\b/i.test(fullEvidenceText)
      ? ['fr']
      : ['en'];

  const resolvedCountry = country || (evidence?.language?.isBeninTarget ? 'Benin' : 'Nigeria');
  const likelyCurrency = /benin/i.test(resolvedCountry)
    ? 'XOF'
    : /nigeria/i.test(resolvedCountry)
      ? 'NGN'
      : 'USD';

  const fitReasons = [];
  let fitScore = 30;
  fitReasons.push({ reason: 'Baseline software / web delivery alignment', points: 30 });

  const skillPts = Math.min(40, Math.max(mernNeeds.length * 14, matchedProfileSkills.length * 14));
  if (skillPts > 0) {
    fitScore += skillPts;
    fitReasons.push({
      reason: `Matched profile/work signals: ${(matchedProfileSkills.length ? matchedProfileSkills : mernNeeds).slice(0, 4).join(', ')}`,
      points: skillPts,
    });
  }

  const profileCountries = (targetProfile?.countriesAndRegions || []).map((c) => c.toLowerCase());
  const isLocalWa = /nigeria|benin/i.test(resolvedCountry);
  const regionRestrictedUsEuOnly = /\b(us[\s-]*only|usa[\s-]*only|us citizens? only|eu[\s-]*only|must reside in the us)\b/i.test(fullEvidenceText);

  if (isLocalWa || profileCountries.some((pc) => resolvedCountry.toLowerCase().includes(pc) || pc.includes('global') || pc.includes('africa'))) {
    fitScore += 15;
    fitReasons.push({ reason: `Region/location compatible (${resolvedCountry})`, points: 15 });
  }

  const profileLangs = (targetProfile?.languages || ['EN', 'FR']).map((l) => l.toLowerCase());
  if (detectedLangs.some((l) => profileLangs.includes(l))) {
    fitScore += 15;
    fitReasons.push({ reason: `Language supported (${detectedLangs.join(', ').toUpperCase()})`, points: 15 });
  }

  if (targetProfile?.remoteFriendlyForWestAfrica && regionRestrictedUsEuOnly) {
    fitScore = Math.max(15, fitScore - 35);
    fitReasons.push({ reason: 'Restricted geo-lock (US/EU-only residency)', points: -35 });
  }
  if (targetProfile?.contractOrFreelanceOnly && leadType === 'job' && /\bfull[\s-]?time\b/i.test(fullEvidenceText) && !/\b(contract|freelance|consultant)\b/i.test(fullEvidenceText)) {
    fitScore = Math.max(20, fitScore - 20);
    fitReasons.push({ reason: 'Posting specifies full-time employment vs contract-only filter', points: -20 });
  }

  if (scamFlags.some((s) => s.severity === 'high')) {
    fitScore = Math.min(fitScore, 25);
    fitReasons.push({ reason: 'Capped due to high-severity scam flag(s)', points: 0 });
  }
  fitScore = Math.max(0, Math.min(100, fitScore));

  // Lead score = need x fit x trust (geometric mean on 0-100 scale)
  const rawProduct = (needScore / 100) * (fitScore / 100) * (trustScore / 100);
  const composite = Math.round(Math.pow(rawProduct, 1 / 3) * 100);
  const effectiveScore =
    typeof manualOverride === 'number' && Number.isFinite(manualOverride)
      ? Math.max(0, Math.min(100, Math.round(manualOverride)))
      : composite;

  return {
    verification: {
      trustScore,
      trustLabel: 'heuristic, not proof',
      leadType,
      rdapInfo,
      trustReasons,
      needReasons,
      fitReasons,
      scamFlags,
      fitSignals: {
        matchedProfileSkills,
        mernNeeds: mernNeeds.length ? mernNeeds : ['Responsive UI & Performance Sprint'],
        orgSizeBudgetHint,
        languages: detectedLangs,
        country: resolvedCountry,
        likelyCurrency,
      },
      verifiedAt: new Date().toISOString(),
    },
    scores: {
      need: needScore,
      fit: fitScore,
      trust: trustScore,
      composite,
      formula: 'need × fit × trust',
      manualOverride: typeof manualOverride === 'number' ? manualOverride : null,
      overrideReason: String(overrideReason || ''),
      effectiveScore,
    },
  };
}
