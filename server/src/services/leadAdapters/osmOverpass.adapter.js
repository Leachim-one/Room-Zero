import {
  queryOverpassWithResilience,
  OSM_ATTRIBUTION,
} from '../overpassClient.service.js';
import {
  validateAndNormalizeLead,
  inferLanguageCode,
} from './leadSchema.js';

export async function fetchOsmOverpassLeads({
  cityId = 'cotonou_bj',
  category = 'all',
  limit = 100,
  endpoints = null,
  fetchImpl = fetch,
  sleepImpl,
  backoffScheduleMs,
  skipCache = false,
  onProgress,
} = {}) {
  const res = await queryOverpassWithResilience({
    cityId,
    category,
    limit,
    endpoints,
    fetchImpl,
    ...(sleepImpl ? { sleepImpl } : {}),
    ...(backoffScheduleMs ? { backoffScheduleMs } : {}),
    skipCache,
    onProgress,
  });

  const normalizedLeads = (res.leads || []).map((raw) => {
    const hasWebsite = Boolean(raw.websiteUrl);
    const snippetParts = [
      `${raw.businessName} (${raw.category})`,
      raw.city && raw.country ? `${raw.city}, ${raw.country}` : '',
      hasWebsite ? `Website: ${raw.websiteUrl}` : 'No website tag on OpenStreetMap',
      raw.address ? `Address: ${raw.address}` : '',
    ].filter(Boolean);

    const common = validateAndNormalizeLead({
      id: `osm:${raw.externalOsmId}`,
      source: 'osm_overpass',
      organisation: raw.businessName,
      role_or_need: hasWebsite
        ? `Audit public website & conversion gaps (${raw.category})`
        : `No web presence — starter website & mobile visibility (${raw.category})`,
      country: raw.country,
      city: raw.city,
      language: raw.language || inferLanguageCode(`${raw.country} ${raw.city}`, 'EN'),
      url: raw.websiteUrl,
      public_contact_url: raw.websiteUrl || raw.osmNodeUrl,
      description: snippetParts.join(' · '),
      posted_at: null,
      evidence: [
        {
          url: raw.osmNodeUrl || raw.websiteUrl || 'https://www.openstreetmap.org',
          snippet: snippetParts.join(' | '),
        },
      ],
      raw_source_attribution: OSM_ATTRIBUTION,
      public_phone: raw.publicPhone || '',
      public_email: raw.publicEmail || '',
      category: raw.category || 'business',
      has_website: hasWebsite,
      remote_friendly: true,
      tags: [raw.category, hasWebsite ? 'has-site' : 'no-web-presence'],
    });

    // Preserve legacy A5 response fields seamlessly
    return {
      ...common,
      externalOsmId: raw.externalOsmId,
      businessName: raw.businessName,
      websiteUrl: raw.websiteUrl,
      publicPhone: common.public_phone,
      publicEmail: common.public_email,
      hasWebsite,
    };
  });

  return {
    ...res,
    attribution: OSM_ATTRIBUTION,
    leads: normalizedLeads,
  };
}
