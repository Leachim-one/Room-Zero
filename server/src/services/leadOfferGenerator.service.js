import { z } from 'zod';
import { DEFAULT_RATE_CARD } from '../config/csPricingTable.js';
import { DEFAULT_TARGET_SKILLS } from '../models/CsOpportunityProfile.js';
import { matchProfileSkills } from './leadVerifier.service.js';
import { aiGateway } from './aiGateway.service.js';

export function resolveCurrencyForCountry(country = '') {
  const clean = String(country || '').trim().toLowerCase();
  if (clean.includes('nigeria')) return 'NGN';
  if (clean.includes('benin') || clean.includes('bénin')) return 'XOF';
  return 'USD';
}

function getPriceFromRateCard(rateCard = [], effort = 'M', currency = 'USD') {
  const card = Array.isArray(rateCard) && rateCard.length > 0 ? rateCard : DEFAULT_RATE_CARD;
  const eff = ['S', 'M', 'L'].includes(effort) ? effort : 'M';
  const match =
    card.find((p) => p.effort === eff) ||
    card[eff === 'S' ? 0 : eff === 'L' ? card.length - 1 : Math.min(1, card.length - 1)] ||
    DEFAULT_RATE_CARD[0];

  if (currency === 'NGN') return match?.ngnRange?.label || '₦150,000 – ₦350,000';
  if (currency === 'XOF') return match?.xofRange?.label || '90,000 – 220,000 FCFA';
  return match?.usdRange?.label || '$450 – $1,200';
}

function chooseAllowedSkill(preferredSkills = [], allowedSkills = [], fallbackLabel = 'Full-Stack Web Delivery') {
  for (const cand of preferredSkills) {
    const found = (allowedSkills || []).find((s) => s.toLowerCase() === cand.toLowerCase());
    if (found) return found;
  }
  return allowedSkills?.[0] || fallbackLabel;
}

/**
 * Generates 1-3 concrete, evidence-tied offers tailored to the lead's needs,
 * bounded strictly by the user's Target Profile skills and priced from their editable Rate Card.
 */
export function generateOffersForLead({
  lead = {},
  auditReport = null,
  verification = null,
  targetProfile = null,
  rateCard = DEFAULT_RATE_CARD,
} = {}) {
  const allowedSkills =
    Array.isArray(targetProfile?.skills) && targetProfile.skills.length > 0
      ? targetProfile.skills
      : DEFAULT_TARGET_SKILLS;
  const country = lead.country || verification?.fitSignals?.country || 'Nigeria';
  const currency = resolveCurrencyForCountry(country);
  const org = lead.businessName || lead.organisation || 'your organisation';
  const findings = Array.isArray(auditReport?.findings) ? auditReport.findings : [];
  const leadEvidence = Array.isArray(lead.evidence) ? lead.evidence : [];
  const primaryEvidenceUrl = lead.url || lead.websiteUrl || leadEvidence[0]?.url || 'public listing';

  const offers = [];

  // Case 1: Business with real Site Audit findings
  if (findings.length > 0) {
    const topFindings = findings.slice(0, 3);
    for (let i = 0; i < topFindings.length; i += 1) {
      const f = topFindings[i];
      const effort = ['S', 'M', 'L'].includes(f.effort) ? f.effort : i === 0 ? 'S' : 'M';
      const priceLabel = getPriceFromRateCard(rateCard, effort, currency);
      const ev = f.evidence?.[0] || { url: primaryEvidenceUrl, snippet: f.title };

      let skillTag = chooseAllowedSkill(['React', 'Node.js/Express', 'Deployment'], allowedSkills);
      if (/portal|login|auth/i.test(f.title + f.id)) {
        skillTag = chooseAllowedSkill(['Authentication', 'MERN stack', 'Node.js/Express'], allowedSkills);
      } else if (/fee|pay|checkout/i.test(f.title + f.id)) {
        skillTag = chooseAllowedSkill(['Payment integration', 'MERN stack', 'React'], allowedSkills);
      } else if (/port|vercel|http|header|broken/i.test(f.title + f.id)) {
        skillTag = chooseAllowedSkill(['Deployment', 'REST APIs', 'Node.js/Express'], allowedSkills);
      }

      offers.push({
        title: `${f.title} (${skillTag})`.slice(0, 200),
        effort,
        currency,
        priceLabel,
        why: f.why_it_matters || `Directly resolves observed site gap on ${ev.url}.`,
        evidenceRef: `${ev.url} — ${String(ev.snippet || f.title).slice(0, 180)}`,
        firstStep:
          i === 0
            ? auditReport?.best_first_pitch?.demo_idea ||
              `Low-risk first step: build a focused 1-page interactive prototype addressing "${f.title}" before any full engagement.`
            : `Scoped sprint targeting ${f.suggested_fix || f.title}`,
      });
    }
    return offers.slice(0, 3);
  }

  // Case 2: Business with NO website on OSM ("no web presence")
  const hasWebsite = lead.has_website ?? lead.hasWebsite ?? Boolean(lead.url || lead.websiteUrl);
  if (!hasWebsite || /no web presence/i.test(lead.role_or_need || lead.roleOrNeed || '')) {
    const uiSkill = chooseAllowedSkill(['React', 'MERN stack', 'Deployment'], allowedSkills);
    const contactSkill = chooseAllowedSkill(['REST APIs', 'Node.js/Express', 'Payment integration'], allowedSkills);
    const evText = leadEvidence[0]?.snippet || `${org} listed on OpenStreetMap (${lead.city || country}) with no public website.`;

    offers.push({
      title: `Mobile-First Business Landing Page & Map/Contact Hub (${uiSkill})`.slice(0, 200),
      effort: 'S',
      currency,
      priceLabel: getPriceFromRateCard(rateCard, 'S', currency),
      why: `Customers searching ${lead.city || country} find ${org} on maps with no clickable site or service catalog.`,
      evidenceRef: `${primaryEvidenceUrl} — ${evText.slice(0, 180)}`,
      firstStep:
        'Low-risk first step: prepare a working 1-page interactive mobile mockup with opening hours and direct inquiry CTA.',
    });
    offers.push({
      title: `Booking / Quote Request Backend & WhatsApp Handoff (${contactSkill})`.slice(0, 200),
      effort: 'M',
      currency,
      priceLabel: getPriceFromRateCard(rateCard, 'M', currency),
      why: 'Turns map/referral traffic into structured appointment or quote requests without missed DMs.',
      evidenceRef: evText.slice(0, 180),
      firstStep: 'Start with a small paid discovery & static intake flow before connecting full database storage.',
    });
    return offers;
  }

  // Case 3: Remote / Freelance Job Board Posting or Website Lead pre-audit
  const combinedPost = `${lead.role_or_need || lead.roleOrNeed || ''} ${lead.description || ''} ${(lead.tags || []).join(' ')}`;
  const matched = matchProfileSkills(combinedPost, allowedSkills);
  const chosenSkills = matched.length > 0 ? matched : allowedSkills.slice(0, 2);
  const firstEv = leadEvidence[0] || { url: primaryEvidenceUrl, snippet: lead.role_or_need || lead.businessName };

  if (chosenSkills[0]) {
    offers.push({
      title: `Scoped Delivery Sprint: ${chosenSkills[0]} for ${org}`.slice(0, 200),
      effort: 'M',
      currency,
      priceLabel: getPriceFromRateCard(rateCard, 'M', currency),
      why: `Matches posting requirement using verified profile capability (${chosenSkills.join(', ')}).`,
      evidenceRef: `${firstEv.url} — ${String(firstEv.snippet || '').slice(0, 180)}`,
      firstStep:
        'Low-risk first step: 2–3 day paid technical audit or isolated PR/milestone proving code quality before wider retainer.',
    });
  }

  if (chosenSkills[1] || allowedSkills.length > 1) {
    const secondSkill = chosenSkills[1] || allowedSkills.find((s) => s !== chosenSkills[0]) || chosenSkills[0];
    offers.push({
      title: `Paid Pre-Sprint Audit & Prototype (${secondSkill})`.slice(0, 200),
      effort: 'S',
      currency,
      priceLabel: getPriceFromRateCard(rateCard, 'S', currency),
      why: `Low-friction entry point to unblock one concrete requirement aligned with ${secondSkill}.`,
      evidenceRef: `${firstEv.url} — ${String(firstEv.snippet || org).slice(0, 160)}`,
      firstStep: 'Deliver tested milestone with automated verification & documentation.',
    });
  }

  return offers.slice(0, 3);
}

const draftJsonSchema = z.object({
  outreachDraftEn: z.string().min(40).max(3000),
  outreachDraftFr: z.string().min(40).max(3000),
});

/**
 * Maps a structured audit finding or lead evidence point to natural business French (vouvoiement).
 */
export function mapFindingToFrench(f, websiteUrl = '') {
  if (typeof f === 'string') {
    const cleanP = String(f || '').replace(/https?:\/\/\S+/gi, '');
    if (/no website|no web presence/i.test(cleanP)) {
      return `Votre entreprise figure sur OpenStreetMap sans site web public associé.`;
    }
    if (/404|broken|erreur/i.test(cleanP)) {
      return `Un ou plusieurs liens publics renvoient une erreur technique (${websiteUrl || 'site public'}).`;
    }
    if (/whatsapp/i.test(cleanP)) {
      return `Aucun bouton d'accès rapide WhatsApp pour vos clients sur mobile n'est visible (${websiteUrl || 'accueil'}).`;
    }
    if (/viewport/i.test(cleanP)) {
      return `La balise mobile viewport manque sur votre page d'accueil (${websiteUrl || 'accueil'}).`;
    }
    if (/(?:\bmissing\b|\bplain\b|\binsecure\b|\benforce\b).*\bhttps?\b|\bhsts\b|\bcsp\b|\bx-frame\b/i.test(cleanP)) {
      return `Le passage en HTTPS complet et le renforcement des en-têtes de sécurité sont recommandés (${websiteUrl || 'site public'}).`;
    }
    return `Point relevé : ${f}`;
  }

  const id = f?.id || '';
  const refUrl = f?.evidence?.[0]?.url || websiteUrl || 'site public';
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
  if (id === 'missing_mobile_viewport' || /viewport/.test(blob)) {
    return `La balise <meta name="viewport"> pour un affichage mobile propre manque sur l'accueil (${refUrl}).`;
  }
  if (id === 'missing_whatsapp_cta_sme' || /whatsapp/.test(blob)) {
    return `Aucun bouton d'accès direct WhatsApp pour les demandes clients n'a été détecté sur mobile (${refUrl}).`;
  }
  if (id === 'heading_hierarchy_issue' || /\bheading\b|<h1>/i.test(blob)) {
    return `La hiérarchie des titres (balise <h1>) est à corriger sur ${refUrl}.`;
  }
  if (
    id === 'missing_https' ||
    id === 'insecure_http_links_or_assets' ||
    /(?:\bmissing\b|\bplain\b|\binsecure\b|\benforce\b).*\bhttps?\b|\bhttp:\/\//i.test(blob)
  ) {
    return `Certaines pages ou certains liens utilisent encore HTTP non chiffré au lieu de HTTPS (${refUrl}).`;
  }
  if (id === 'missing_security_headers' || /hsts|csp|x-frame|security header/.test(blob)) {
    return `Des en-têtes de sécurité HTTP essentiels (HSTS, X-Frame-Options) manquent sur le serveur (${refUrl}).`;
  }
  if (id === 'multi_portal_fragmentation' || /fragment|portal/.test(blob)) {
    return `Le parcours utilisateur est dispersé entre plusieurs portails ou sous-domaines distincts (${refUrl}).`;
  }
  return `Point d'amélioration relevé sur ${refUrl} (accessibilité, structure ou fiabilité technique).`;
}

export async function generateLeadOutreachDrafts({
  lead = {},
  offers = [],
  auditReport = null,
  packageTitle = '',
  targetProfile = null,
  rateCard = DEFAULT_RATE_CARD,
  skipLlm = false,
  gateway = aiGateway,
} = {}) {
  const allowedSkills =
    Array.isArray(targetProfile?.skills) && targetProfile.skills.length > 0
      ? targetProfile.skills
      : DEFAULT_TARGET_SKILLS;
  const org = lead.businessName || lead.organisation || 'your team';
  const targetUrl = lead.websiteUrl || lead.url || lead.public_contact_url || '';
  const country = lead.country || 'Nigeria';
  const currency = resolveCurrencyForCountry(country);
  const priceGuide = offers[0]?.priceLabel || getPriceFromRateCard(rateCard, 'S', currency);
  const topFindings = Array.isArray(auditReport?.findings) ? auditReport.findings.slice(0, 3) : [];

  const realPoints =
    topFindings.length > 0
      ? topFindings.map((f) => `${f.title}${f.evidence?.[0]?.url || targetUrl ? ` (${f.evidence?.[0]?.url || targetUrl})` : ''}`)
      : (lead.evidence || []).slice(0, 3).map((e) => `${e.snippet} (${e.url})`) ||
        [];
  const safeRealPoints =
    realPoints.length > 0
      ? realPoints
      : [`Public listing review for ${org}${targetUrl ? ` (${targetUrl})` : ''}`];

  const firstStep =
    auditReport?.best_first_pitch?.demo_idea ||
    offers[0]?.firstStep ||
    'A low-risk first step: a compact technical review & 1-page mobile interactive prototype before any commitment.';

  const packageSuffix = packageTitle ? ` (${packageTitle})` : ` (${offers[0]?.title || allowedSkills.slice(0, 2).join(' & ')})`;

  const deterministicEn = [
    `Hello ${org} team,`,
    '',
    `I reviewed your public presence${targetUrl ? ` (${targetUrl})` : ''} and noted ${safeRealPoints.length} concrete point(s) grounded directly in what is publicly listed:`,
    ...safeRealPoints.map((p) => `- ${p}`),
    '',
    `Low-risk first step I can prepare${packageSuffix}: ${firstStep}`,
    `Indicative starter range: ${priceGuide} (${currency}) depending on scope.`,
    '',
    'For manual review — if exploring this makes sense right now, let me know; otherwise, thank you for your time.',
  ].join('\n');

  const isJobLead =
    ['remotive', 'remoteok', 'jobicy', 'hn_whoishiring', 'job_post'].includes(lead.source) ||
    lead.leadType === 'job';

  const frBullets =
    topFindings.length > 0
      ? topFindings.map((f) => mapFindingToFrench(f, targetUrl))
      : safeRealPoints.map((p) => {
          if (isJobLead) {
            return `Votre offre publique (${lead.role_or_need || lead.roleOrNeed || org}) correspond directement aux compétences de mon profil (${allowedSkills.slice(0, 3).join(', ')}).`;
          }
          return mapFindingToFrench(p, targetUrl);
        });

  const deterministicFr = [
    `Bonjour l'équipe ${org},`,
    '',
    `En consultant vos informations publiques${targetUrl ? ` (${targetUrl})` : ''}, j'ai relevé ${frBullets.length} point(s) concret(s) sur lesquels je pourrais vous aider :`,
    ...frBullets.map((b) => `- ${b}`),
    '',
    `Première étape sans risque que je vous propose : une courte maquette de démonstration ou un audit ciblé (compétences : ${allowedSkills.slice(0, 3).join(', ')}).`,
    `Fourchette indicative${packageTitle ? ` pour ${packageTitle}` : ''} : ${priceGuide} (${currency}), ajustable selon vos priorités réelles.`,
    '',
    `Si ce sujet n'est pas prioritaire pour vous en ce moment, aucune obligation — je vous souhaite une excellente continuation.`,
  ].join('\n');

  if (!skipLlm && (topFindings.length > 0 || safeRealPoints.length > 0)) {
    try {
      const promptPayload = {
        organisation: org,
        country,
        currency,
        priceGuide,
        url: targetUrl,
        allowedSkills,
        realFindings: safeRealPoints,
        recommendedFirstStep: firstStep,
      };
      const aiRes = await gateway.completeWithGracefulFallback({
        feature: 'french_writing',
        purpose: 'writing',
        messages: [
          {
            role: 'system',
            content:
              'Write concise, polite bilingual B2B outreach drafts (English + natural business French vouvoiement) for manual user review. ONLY cite facts present in realFindings and skills in allowedSkills. Never promise income or pressure the reader. Return strict JSON: {"outreachDraftEn":"...","outreachDraftFr":"..."}',
          },
          { role: 'user', content: JSON.stringify(promptPayload) },
        ],
        responseFormat: { type: 'json_object' },
        temperature: 0.25,
        maxTokens: 900,
        ruleFallbackFn: () => '',
      });
      if (!aiRes?.isFallback && aiRes?.content) {
        const cleaned = String(aiRes.content).replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsed = draftJsonSchema.safeParse(JSON.parse(cleaned));
        if (parsed.success) {
          return {
            outreachDraftEn: parsed.data.outreachDraftEn.trim(),
            outreachDraftFr: parsed.data.outreachDraftFr.trim(),
          };
        }
      }
    } catch {
      // fall through deterministically
    }
  }

  return {
    outreachDraftEn: deterministicEn,
    outreachDraftFr: deterministicFr,
  };
}
