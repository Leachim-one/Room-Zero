/**
 * Live Web Research Service for the Room Zero CS Mentor (Section 3.1, 3.3, 3.5, 3.18)
 * Uses free public endpoints with explicit source citations:
 * - Optional Tavily / Brave Search if API key provided via env (TAVILY_API_KEY / BRAVE_SEARCH_API_KEY)
 * - Zero-key live fallbacks: DuckDuckGo Instant Answer, Wikipedia Search REST API,
 *   Hacker News Algolia Search API, and GitHub Public Repositories API.
 * Never fabricates URLs or unverified facts.
 */

const RESEARCH_TIMEOUT_MS = 4500;

async function fetchJsonSafe(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RESEARCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'RoomZero-CS-Mentor/1.0',
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchTavily(query, maxResults = 5) {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) return [];
  const data = await fetchJsonSafe('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: 'basic',
      max_results: maxResults,
    }),
  });
  if (!Array.isArray(data?.results)) return [];
  return data.results
    .filter((r) => r?.url && r?.title)
    .slice(0, maxResults)
    .map((r) => ({
      title: String(r.title).slice(0, 140),
      url: String(r.url),
      snippet: String(r.content || '').slice(0, 280),
      provider: 'tavily',
    }));
}

async function searchBrave(query, maxResults = 5) {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;
  if (!apiKey) return [];
  const data = await fetchJsonSafe(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${maxResults}`,
    {
      headers: { 'X-Subscription-Token': apiKey },
    }
  );
  const items = data?.web?.results;
  if (!Array.isArray(items)) return [];
  return items
    .filter((r) => r?.url && r?.title)
    .slice(0, maxResults)
    .map((r) => ({
      title: String(r.title).slice(0, 140),
      url: String(r.url),
      snippet: String(r.description || '').slice(0, 280),
      provider: 'brave',
    }));
}

async function searchFreePublicSources(query, maxResults = 5) {
  const encoded = encodeURIComponent(query);
  const [ddg, hn, wiki, gh] = await Promise.all([
    fetchJsonSafe(`https://api.duckduckgo.com/?q=${encoded}&format=json&no_html=1&skip_disambig=1`),
    fetchJsonSafe(`https://hn.algolia.com/api/v1/search?query=${encoded}&tags=story&hitsPerPage=3`),
    fetchJsonSafe(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&utf8=&format=json&srlimit=2`
    ),
    fetchJsonSafe(
      `https://api.github.com/search/repositories?q=${encoded}&sort=stars&order=desc&per_page=2`
    ),
  ]);

  const collected = [];

  if (ddg?.AbstractURL && ddg?.AbstractText) {
    collected.push({
      title: ddg.Heading || query,
      url: ddg.AbstractURL,
      snippet: String(ddg.AbstractText).slice(0, 260),
      provider: 'duckduckgo',
    });
  }

  if (Array.isArray(ddg?.RelatedTopics)) {
    for (const item of ddg.RelatedTopics.slice(0, 2)) {
      if (item?.FirstURL && item?.Text) {
        collected.push({
          title: String(item.Text).split(' - ')[0].slice(0, 120),
          url: item.FirstURL,
          snippet: String(item.Text).slice(0, 240),
          provider: 'duckduckgo',
        });
      }
    }
  }

  if (Array.isArray(hn?.hits)) {
    for (const h of hn.hits.slice(0, 3)) {
      const targetUrl = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
      if (h.title) {
        collected.push({
          title: String(h.title).slice(0, 140),
          url: targetUrl,
          snippet: `HN discussion (${h.points || 0} points, ${h.num_comments || 0} comments, ${String(h.created_at || '').slice(0, 10)}).`,
          provider: 'hackernews',
        });
      }
    }
  }

  if (Array.isArray(wiki?.query?.search)) {
    for (const w of wiki.query.search.slice(0, 2)) {
      const cleanSnippet = String(w.snippet || '').replace(/<[^>]+>/g, '');
      collected.push({
        title: w.title,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(w.title.replace(/ /g, '_'))}`,
        snippet: cleanSnippet.slice(0, 240),
        provider: 'wikipedia',
      });
    }
  }

  if (Array.isArray(gh?.items)) {
    for (const repo of gh.items.slice(0, 2)) {
      collected.push({
        title: `GitHub: ${repo.full_name} (${repo.stargazers_count} stars)`,
        url: repo.html_url,
        snippet: String(repo.description || 'Public repository').slice(0, 240),
        provider: 'github',
      });
    }
  }

  const deduped = [];
  const seenUrls = new Set();
  for (const r of collected) {
    if (!r.url || seenUrls.has(r.url)) continue;
    seenUrls.add(r.url);
    deduped.push(r);
    if (deduped.length >= maxResults) break;
  }

  return deduped;
}

/**
 * Determine if a user question benefits from live web research.
 */
export function shouldRunWebResearch(text = '') {
  const q = String(text || '').toLowerCase();
  return /research|market|demand|trend|salary|income|naira|nigeria|fx|exchange rate|dollar|usd|cbn|tax|firs|payoneer|grey|geegpay|wise|domiciliary|payout|withdraw|remit|fees|remote|job|ai agent|rust|cloud|paystack|flutterwave|fintech|stripe|ecommerce|opportunity|startup|scam|book|interview|dangote|masiyiwa|elumelu|latest|2025|2026|compare|framework|vs\b/.test(
    q
  );
}

/**
 * Executes live web research across configured/free providers and returns structured citations.
 */
export async function performWebResearch(query, { maxResults = 5 } = {}) {
  const cleanQuery = String(query || '').trim().slice(0, 240);
  if (!cleanQuery) return { results: [], usedLiveSearch: false, providers: [] };

  let results = await searchTavily(cleanQuery, maxResults);
  if (results.length === 0) {
    results = await searchBrave(cleanQuery, maxResults);
  }
  if (results.length === 0) {
    results = await searchFreePublicSources(cleanQuery, maxResults);
  }

  const providers = [...new Set(results.map((r) => r.provider))];
  return {
    results,
    usedLiveSearch: results.length > 0,
    providers,
  };
}
