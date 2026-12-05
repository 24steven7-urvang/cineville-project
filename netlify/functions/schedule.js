// Cineville venue IDs per city, mapped to the theater keys the app uses
const CITIES = {
  rotterdam: {
    '57922ba0-1dba-49bc-b893-2be7b8d9ef4d': 'kino',
    '0d726ad9-55da-415b-8c92-e15902a29b08': 'lantaren',
    '90c6c215-c9b0-4461-987e-edbc096e219a': 'cinerama',
  },
  utrecht: {
    'fd5a6386-c176-4839-8641-07fac03ca2e2': 'hartlooper',
    'c15751d4-4d4b-4cc8-a158-70f2c8fe4cb7': 'springhaver',
    'ddb268bf-0634-4f5d-b396-e7a5549d2451': 'slachtstraat',
    '310f9378-52b5-4aaf-b7b6-4b4b1f6fb1bb': 'sien',
  },
};

// Steden waarvan we de venue-ID's (nog) niet kennen: die zoeken we op via de
// slug van de bioscoop op cineville.nl (cineville.nl/bioscopen/{slug}).
const CITY_SLUGS = {
  haarlem: {
    schuur: 'schuur',
    filmkoepel: 'filmkoepel',
  },
};

const API = 'https://api.cineville.nl';

// Gevonden ID's bewaren zolang de functie warm is
const slugCache = new Map();

const venueList = (json) =>
  json?._embedded?.venues || json?._embedded?.items || (Array.isArray(json) ? json : []);

const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) return null;
  return res.json().catch(() => null);
};

const resolveSlugs = async (slugMap) => {
  const wanted = new Map(Object.entries(slugMap).map(([theater, slug]) => [slug, theater]));
  const found = {};
  const seen = [];
  const take = (venues) => {
    for (const v of venues) {
      if (v?.slug) seen.push(v.slug);
      const theater = wanted.get(v?.slug);
      if (theater && v.id) found[v.id] = theater;
    }
  };

  // Eerst gericht filteren op slug; daarna de hele lijst doorlopen als het filter niet werkt
  const slugs = [...wanted.keys()];
  const filtered = new URLSearchParams();
  slugs.forEach((slug) => filtered.append('slug[in][]', slug));
  filtered.set('page[limit]', '100');
  take(venueList(await fetchJson(`${API}/venues?${filtered}`)));

  for (let page = 0; Object.keys(found).length < slugs.length && page < 10; page++) {
    const params = new URLSearchParams({ 'page[limit]': '100', 'page[offset]': String(page * 100) });
    const venues = venueList(await fetchJson(`${API}/venues?${params}`));
    take(venues);
    if (venues.length < 100) break;
  }
  return { found, seen: [...new Set(seen)] };
};

const theaterMapFor = async (city) => {
  if (CITIES[city]) return CITIES[city];
  const slugMap = CITY_SLUGS[city];
  if (!slugMap) return null;
  if (slugCache.has(city)) return slugCache.get(city);
  const { found, seen } = await resolveSlugs(slugMap);
  if (Object.keys(found).length === 0) {
    throw Object.assign(new Error('Bioscopen niet gevonden bij Cineville.'), { status: 502, seen });
  }
  slugCache.set(city, found);
  return found;
};

exports.handler = async function (event) {
  const city = event.queryStringParameters?.city || 'rotterdam';
  let THEATER_MAP;
  try {
    THEATER_MAP = await theaterMapFor(city);
  } catch (err) {
    return {
      statusCode: err.status || 502,
      body: JSON.stringify({ error: err.message, gevondenSlugs: err.seen?.slice(0, 200) }),
    };
  }
  if (!THEATER_MAP) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: `Onbekende stad: ${city}` }),
    };
  }
  const VENUE_IDS = Object.keys(THEATER_MAP);

  // Default to today in Amsterdam timezone
  const date =
    event.queryStringParameters?.date ||
    new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });

  // Broad UTC window covering the full Amsterdam day (UTC+1 winter / UTC+2 summer)
  const dayStartUTC = new Date(date + 'T00:00:00Z');
  const queryStart = new Date(dayStartUTC.getTime() - 2 * 3600 * 1000).toISOString();
  const queryEnd = new Date(dayStartUTC.getTime() + 26 * 3600 * 1000).toISOString();

  // Cineville's old /api/graphql endpoint is gone. The website itself reads
  // from the CultureKit REST API, so we use that too.
  const PAGE_LIMIT = 100;

  // The API returns at most 100 events and offers no next-page link, so we
  // query per venue and, when a page is full, continue from the last start time.
  const fetchVenue = async (venueId) => {
    const events = new Map();
    let from = queryStart;
    for (let page = 0; page < 10; page++) {
      const params = new URLSearchParams();
      params.append('venueId[in][]', venueId);
      params.set('startDate[gte]', from);
      params.set('startDate[lt]', queryEnd);
      params.set('page[limit]', String(PAGE_LIMIT));
      params.set('sort[startDate]', 'asc');
      params.set('embed[production]', 'true');
      params.set('embed[venue]', 'true');

      const res = await fetch(`${API}/events?${params}`);
      if (!res.ok) throw Object.assign(new Error('Cineville API fout.'), { status: res.status });
      const json = await res.json();
      const batch = json._embedded?.events || [];
      batch.forEach((ev) => events.set(ev.id, ev));

      const last = batch[batch.length - 1]?.startDate;
      if (batch.length < PAGE_LIMIT || !last || last === from) break;
      from = last;
    }
    return [...events.values()];
  };

  let showtimes;
  try {
    showtimes = (await Promise.all(VENUE_IDS.map(fetchVenue))).flat();
  } catch (err) {
    if (err.status) {
      return {
        statusCode: err.status,
        body: JSON.stringify({ error: 'Cineville API fout.' }),
      };
    }
    return {
      statusCode: 502,
      body: JSON.stringify({ error: 'Kon Cineville niet bereiken.' }),
    };
  }

  const normalized = showtimes
    .map((show) => {
      const start = new Date(show.startDate);
      const end = show.endDate ? new Date(show.endDate) : null;

      const time = start.toLocaleTimeString('nl-NL', {
        timeZone: 'Europe/Amsterdam',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const dateAmsterdam = start.toLocaleDateString('sv-SE', {
        timeZone: 'Europe/Amsterdam',
      });

      const duration = end ? Math.round((end - start) / 60000) : null;
      const theater = THEATER_MAP[show.venueId || show._embedded?.venue?.id];

      const subs = show.attributes?.subtitles;
      const langParts = [show.attributes?.languageVersion, Array.isArray(subs) ? subs.join(', ') : subs].filter(Boolean);
      const language = langParts.length > 0 ? langParts.join(' · ') : null;

      const production = show._embedded?.production;
      const directors = production?.attributes?.directors;

      return {
        id: show.id,
        title: production?.title || show.productionHint?.title || '–',
        slug: production?.slug || null,
        year: production?.attributes?.releaseYear || null,
        director: Array.isArray(directors) && directors.length > 0 ? directors.join(', ') : null,
        description: production?.localizableAttributes?.shortDescription || null,
        cover: production?.assets?.cover?.url || production?.assets?.poster?.url || null,
        trailer: production?.assets?.trailer?.url || null,
        time,
        theater,
        duration,
        language,
        ticketingUrl: show.ticketingUrl || null,
        date: dateAmsterdam,
      };
    })
    .filter((show) => show.date === date && show.theater);

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
    body: JSON.stringify(normalized),
  };
};
