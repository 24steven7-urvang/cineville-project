import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Calendar, Film, Clock, MapPin, Train, Ticket, Search, X, Play, ExternalLink } from 'lucide-react';

const todayAmsterdam = () =>
  new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });

// Hoofdletters en accenten negeren bij zoeken ("amelie" vindt ook "Amélie")
const normalize = (str) =>
  str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const DAY_LABELS = ['Vandaag', 'Morgen', 'Overmorgen'];
const SEARCH_DAYS = 7;

// Tijdvenster in minuten sinds middernacht; 1440 betekent "geen einde"
const DAY_END = 1440;
const TIME_PRESETS = [
  { key: 'alles', label: 'Hele dag', from: 0, to: DAY_END },
  { key: 'ochtend', label: 'Ochtend', from: 0, to: 690 },
  { key: 'middag', label: 'Middag', from: 720, to: 990 },
  { key: 'avond', label: 'Avond', from: 1020, to: DAY_END },
];
// Opties voor "klaar uiterlijk": 18:00 t/m 02:00 (na middernacht telt door als 24:00+)
const END_OPTIONS = Array.from({ length: 17 }, (_, i) => 1080 + i * 30);

const minutesToLabel = (min) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Cineville-bioscopen per stad; de sleutels komen overeen met netlify/functions/schedule.js
const CITIES = {
  rotterdam: {
    name: 'Rotterdam',
    theaters: { kino: 'Kino', cinerama: 'Cinerama', lantaren: 'LantarenVenster' },
  },
  utrecht: {
    name: 'Utrecht',
    theaters: {
      hartlooper: 'Louis Hartlooper',
      springhaver: 'Springhaver',
      slachtstraat: 'Slachtstraat',
      sien: 'De Sien',
    },
  },
  haarlem: {
    name: 'Haarlem',
    theaters: { schuur: 'Schuur', filmkoepel: 'Filmkoepel' },
  },
};

// Websites van de bioscopen, als terugval wanneer een voorstelling geen eigen link heeft
const THEATER_SITES = {
  kino: 'https://kinorotterdam.nl/',
  cinerama: 'https://cineramabios.nl/',
  lantaren: 'https://www.lantarenvenster.nl/',
  hartlooper: 'https://www.hartlooper.nl/',
  springhaver: 'https://www.springhaver.nl/',
  slachtstraat: 'https://www.slachtstraat.nl/',
  sien: 'https://desienfilm.nl/',
  schuur: 'https://www.schuur.nl/',
  filmkoepel: 'https://filmkoepel.nl/',
};

const youtubeTrailerSearch = (title, year) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(
    [title, year, 'trailer'].filter(Boolean).join(' ')
  )}`;

// Kleinere versie van de Cineville-afbeelding laden via imgix
const coverUrl = (url) => (url ? `${url}?w=800&h=450&fit=crop&auto=format` : null);

const CITY_STORAGE_KEY = 'cineville-city';
const FILTER_STORAGE_KEY = 'cineville-filters';

const ALL_THEATERS = Object.values(CITIES).flatMap((c) => Object.keys(c.theaters));

const readSaved = () => {
  try {
    return JSON.parse(localStorage.getItem(FILTER_STORAGE_KEY)) || {};
  } catch {
    return {};
  }
};

const toMinutes = (value, fallback, min, max) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
};

// Begintoestand: de link (URL) wint van wat de vorige keer is onthouden
const loadSettings = (todayStr) => {
  const saved = readSaved();
  let params;
  try {
    params = new URLSearchParams(window.location.search);
  } catch {
    params = new URLSearchParams();
  }

  let savedCity = null;
  try {
    savedCity = localStorage.getItem(CITY_STORAGE_KEY);
  } catch {
    // negeren
  }
  const city = CITIES[params.get('stad')] ? params.get('stad') : CITIES[savedCity] ? savedCity : 'rotterdam';

  const theaters = Object.fromEntries(
    ALL_THEATERS.map((t) => [t, saved.theaters && saved.theaters[t] === false ? false : true])
  );
  if (params.get('bios')) {
    const enabled = params.get('bios').split(',');
    Object.keys(CITIES[city].theaters).forEach((t) => {
      theaters[t] = enabled.includes(t);
    });
  }

  const travelBy = {};
  const rt = params.get('rt');
  const savedTravelBy = rt === null ? saved.travelBy || {} : {};
  Object.entries(savedTravelBy).forEach(([t, v]) => {
    if (ALL_THEATERS.includes(t) && Number.isFinite(parseInt(v, 10))) travelBy[t] = String(parseInt(v, 10));
  });
  (rt || '').split(',').forEach((pair) => {
    const [t, v] = pair.split(':');
    if (ALL_THEATERS.includes(t) && Number.isFinite(parseInt(v, 10))) travelBy[t] = String(parseInt(v, 10));
  });

  const from = toMinutes(params.get('van') ?? saved.from, 0, 0, DAY_END);
  const to = toMinutes(params.get('tot') ?? saved.to, DAY_END, 0, DAY_END);
  const endRaw = params.get('klaar') ?? saved.endBy;
  const endBy = endRaw ? toMinutes(endRaw, null, 0, 2000) : null;
  const reis = params.get('reis') ?? saved.reis ?? '';
  const view = (params.get('weergave') ?? saved.view) === 'tijd' ? 'tijd' : 'film';

  const date = params.get('datum');
  const maxDate = new Date(Date.now() + 30 * 86400000).toLocaleDateString('sv-SE', {
    timeZone: 'Europe/Amsterdam',
  });
  const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= todayStr && date <= maxDate;

  return {
    city,
    theaters,
    from: Math.min(from, to),
    to: Math.max(from, to),
    endBy,
    travelMinutes: /^\d{0,3}$/.test(reis) ? reis : '',
    travelBy,
    view,
    date: validDate ? date : todayStr,
    search: params.get('zoek') || '',
  };
};

export default function CinevilleFinder() {
  const todayStr = todayAmsterdam();

  const [init] = useState(() => loadSettings(todayStr));

  const [city, setCity] = useState(init.city);
  const [selectedDate, setSelectedDate] = useState(init.date);
  const [customDate, setCustomDate] = useState('');
  const [selectedTheaters, setSelectedTheaters] = useState(init.theaters);
  const [timeFrom, setTimeFrom] = useState(init.from);
  const [timeTo, setTimeTo] = useState(init.to);
  const [endBy, setEndBy] = useState(init.endBy);
  const [travelMinutes, setTravelMinutes] = useState(init.travelMinutes);
  const [travelBy, setTravelBy] = useState(init.travelBy);
  const [view, setView] = useState(init.view);
  const [films, setFilms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedFilm, setSelectedFilm] = useState(null);
  const [searchTerm, setSearchTerm] = useState(init.search);
  const [searchShows, setSearchShows] = useState([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState(null);
  // Titel van de film waarvan de trailer openstaat; wisselen van film sluit hem vanzelf
  const [trailerFor, setTrailerFor] = useState(null);

  // Filters onthouden voor de volgende keer en in de link zetten, zodat je een selectie kunt delen
  useEffect(() => {
    const theaterKeys = Object.keys(CITIES[city].theaters);
    const params = new URLSearchParams();
    params.set('stad', city);
    if (selectedDate !== todayStr) params.set('datum', selectedDate);
    if (searchTerm.trim()) params.set('zoek', searchTerm.trim());
    if (theaterKeys.some((t) => !selectedTheaters[t])) {
      params.set('bios', theaterKeys.filter((t) => selectedTheaters[t]).join(','));
    }
    if (timeFrom > 0) params.set('van', String(timeFrom));
    if (timeTo < DAY_END) params.set('tot', String(timeTo));
    if (endBy) params.set('klaar', String(endBy));
    if (travelMinutes) params.set('reis', travelMinutes);
    const rt = theaterKeys
      .filter((t) => travelBy[t] !== undefined && travelBy[t] !== '')
      .map((t) => `${t}:${travelBy[t]}`)
      .join(',');
    if (rt) params.set('rt', rt);
    if (view !== 'film') params.set('weergave', view);

    try {
      window.history.replaceState(null, '', `?${params.toString()}`);
    } catch {
      // geen geschiedenis beschikbaar: de link blijft gewoon hetzelfde
    }
    try {
      localStorage.setItem(CITY_STORAGE_KEY, city);
      localStorage.setItem(
        FILTER_STORAGE_KEY,
        JSON.stringify({
          theaters: selectedTheaters,
          from: timeFrom,
          to: timeTo,
          endBy,
          reis: travelMinutes,
          travelBy,
          view,
        })
      );
    } catch {
      // Opslaan mag mislukken (bijv. privémodus); de app werkt dan gewoon zonder geheugen
    }
    document.title = `Cineville ${CITIES[city].name}`;
  }, [city, selectedDate, todayStr, searchTerm, selectedTheaters, timeFrom, timeTo, endBy, travelMinutes, travelBy, view]);

  // Programmering per stad en dag onthouden, zodat zoeken en wisselen van datum niet steeds opnieuw laadt
  const scheduleCache = useRef(new Map());
  const loadDay = useCallback((date) => {
    const cache = scheduleCache.current;
    const key = `${city}:${date}`;
    if (!cache.has(key)) {
      const request = fetch(`/.netlify/functions/schedule?city=${city}&date=${date}`)
        .then((res) => {
          if (!res.ok) throw new Error('Kon programmering niet laden.');
          return res.json();
        })
        .then((data) => (Array.isArray(data) ? data : []))
        .catch((err) => {
          cache.delete(key);
          throw err;
        });
      cache.set(key, request);
    }
    return cache.get(key);
  }, [city]);

  // Haal films op bij datumwisseling
  useEffect(() => {
    let cancelled = false;
    setSelectedFilm(null);
    setLoading(true);
    setError(null);
    setFilms([]);

    loadDay(selectedDate)
      .then((data) => {
        if (!cancelled) {
          setFilms(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [selectedDate, loadDay]);

  const theaterNames = CITIES[city].theaters;
  const cityTheaters = Object.keys(theaterNames);

  const theaterConfig = {
    kino: {
      activeBg: 'bg-amber-500/10 border-amber-500/40 text-amber-300',
      dot: 'bg-amber-400',
      timeBg: 'bg-amber-500/10 border-amber-500/25',
      timeText: 'text-amber-300',
      theaterLabel: 'bg-amber-500/15 text-amber-300',
      rowHover: 'hover:bg-amber-500/5',
      leftBorder: 'border-l-amber-400',
    },
    cinerama: {
      activeBg: 'bg-sky-500/10 border-sky-500/40 text-sky-300',
      dot: 'bg-sky-400',
      timeBg: 'bg-sky-500/10 border-sky-500/25',
      timeText: 'text-sky-300',
      theaterLabel: 'bg-sky-500/15 text-sky-300',
      rowHover: 'hover:bg-sky-500/5',
      leftBorder: 'border-l-sky-400',
    },
    lantaren: {
      activeBg: 'bg-violet-500/10 border-violet-500/40 text-violet-300',
      dot: 'bg-violet-400',
      timeBg: 'bg-violet-500/10 border-violet-500/25',
      timeText: 'text-violet-300',
      theaterLabel: 'bg-violet-500/15 text-violet-300',
      rowHover: 'hover:bg-violet-500/5',
      leftBorder: 'border-l-violet-400',
    },
    hartlooper: {
      activeBg: 'bg-rose-500/10 border-rose-500/40 text-rose-300',
      dot: 'bg-rose-400',
      timeBg: 'bg-rose-500/10 border-rose-500/25',
      timeText: 'text-rose-300',
      theaterLabel: 'bg-rose-500/15 text-rose-300',
      rowHover: 'hover:bg-rose-500/5',
      leftBorder: 'border-l-rose-400',
    },
    springhaver: {
      activeBg: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300',
      dot: 'bg-emerald-400',
      timeBg: 'bg-emerald-500/10 border-emerald-500/25',
      timeText: 'text-emerald-300',
      theaterLabel: 'bg-emerald-500/15 text-emerald-300',
      rowHover: 'hover:bg-emerald-500/5',
      leftBorder: 'border-l-emerald-400',
    },
    slachtstraat: {
      activeBg: 'bg-orange-500/10 border-orange-500/40 text-orange-300',
      dot: 'bg-orange-400',
      timeBg: 'bg-orange-500/10 border-orange-500/25',
      timeText: 'text-orange-300',
      theaterLabel: 'bg-orange-500/15 text-orange-300',
      rowHover: 'hover:bg-orange-500/5',
      leftBorder: 'border-l-orange-400',
    },
    sien: {
      activeBg: 'bg-cyan-500/10 border-cyan-500/40 text-cyan-300',
      dot: 'bg-cyan-400',
      timeBg: 'bg-cyan-500/10 border-cyan-500/25',
      timeText: 'text-cyan-300',
      theaterLabel: 'bg-cyan-500/15 text-cyan-300',
      rowHover: 'hover:bg-cyan-500/5',
      leftBorder: 'border-l-cyan-400',
    },
    schuur: {
      activeBg: 'bg-lime-500/10 border-lime-500/40 text-lime-300',
      dot: 'bg-lime-400',
      timeBg: 'bg-lime-500/10 border-lime-500/25',
      timeText: 'text-lime-300',
      theaterLabel: 'bg-lime-500/15 text-lime-300',
      rowHover: 'hover:bg-lime-500/5',
      leftBorder: 'border-l-lime-400',
    },
    filmkoepel: {
      activeBg: 'bg-fuchsia-500/10 border-fuchsia-500/40 text-fuchsia-300',
      dot: 'bg-fuchsia-400',
      timeBg: 'bg-fuchsia-500/10 border-fuchsia-500/25',
      timeText: 'text-fuchsia-300',
      theaterLabel: 'bg-fuchsia-500/15 text-fuchsia-300',
      rowHover: 'hover:bg-fuchsia-500/5',
      leftBorder: 'border-l-fuchsia-400',
    },
  };

  const timeToMinutes = (timeStr) => {
    const [h, m] = timeStr.split(':').map(Number);
    return h * 60 + m;
  };

  // Reistijd naar een bioscoop: eigen waarde als die is ingevuld, anders de standaard
  const travelFor = (theater) => {
    const own = parseInt(travelBy[theater], 10);
    if (Number.isFinite(own)) return own;
    return parseInt(travelMinutes, 10) || 0;
  };

  const getNowMinutes = () => {
    const amsterdamTime = new Date().toLocaleTimeString('nl-NL', {
      timeZone: 'Europe/Amsterdam',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const [h, m] = amsterdamTime.split(':').map(Number);
    return h * 60 + m;
  };

  // Bioscoop-, tijdvenster-, eindtijd- en reistijdfilters, gedeeld door de dagweergave en het zoeken
  const passesFilters = (film, date, nowMinutes) => {
    if (!selectedTheaters[film.theater]) return false;
    const start = timeToMinutes(film.time);
    if (start < timeFrom || (timeTo < DAY_END && start > timeTo)) return false;
    if (endBy && film.duration && start + film.duration > endBy) return false;
    if (date === todayStr && start < nowMinutes + travelFor(film.theater)) return false;
    return true;
  };

  const filteredFilms = useMemo(() => {
    const nowMinutes = getNowMinutes();
    return films
      .filter((film) => !selectedFilm || film.title === selectedFilm)
      .filter((film) => passesFilters(film, selectedDate, nowMinutes))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [films, selectedTheaters, timeFrom, timeTo, endBy, travelMinutes, travelBy, selectedDate, selectedFilm]);

  const toggleTheater = (t) => setSelectedTheaters((p) => ({ ...p, [t]: !p[t] }));
  const setTravelFor = (t, value) =>
    setTravelBy((p) => ({ ...p, [t]: value.replace(/\D/g, '').slice(0, 3) }));

  const activePreset = TIME_PRESETS.find((p) => p.from === timeFrom && p.to === timeTo)?.key;

  const getNextDays = () => {
    const days = [];
    for (let i = 0; i < SEARCH_DAYS; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      days.push(d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }));
    }
    return days;
  };

  const getMinMaxDates = () => {
    const today = new Date();
    today.setDate(today.getDate() - 1);
    return {
      minDate: today.toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }),
      maxDate: new Date(Date.now() + 30 * 86400000).toLocaleDateString('sv-SE', {
        timeZone: 'Europe/Amsterdam',
      }),
    };
  };

  const formatDate = (dateStr) =>
    new Date(dateStr + 'T12:00:00+01:00').toLocaleDateString('nl-NL', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

  const calcEndTime = (time, duration) => {
    if (!duration) return null;
    const [h, m] = time.split(':').map(Number);
    const end = h * 60 + m + duration;
    return `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
  };

  const isToday = selectedDate === todayStr;

  // Zoeken: doorzoekt vandaag en de komende zes dagen op filmtitel
  const searchDays = getNextDays();
  const searchDaysKey = searchDays.join(',');
  const searchQuery = normalize(searchTerm);
  const searchActive = searchQuery.length >= 2;

  useEffect(() => {
    if (!searchActive) return;
    let cancelled = false;
    setSearchLoading(true);
    setSearchError(null);

    Promise.all(searchDaysKey.split(',').map(loadDay))
      .then((days) => {
        if (!cancelled) {
          setSearchShows(days.flat());
          setSearchLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSearchError(err.message);
          setSearchLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [searchActive, searchDaysKey, loadDay]);

  // Keuzelijst: films die draaien, op de gekozen dag (of de hele week zodra je zoekt), gefilterd op wat je typt
  const suggestions = useMemo(() => {
    const pool = searchActive ? searchShows : films;
    const counts = new Map();
    pool.forEach((show) => {
      if (!selectedTheaters[show.theater]) return;
      if (searchQuery && !normalize(show.title).includes(searchQuery)) return;
      counts.set(show.title, (counts.get(show.title) || 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'nl'))
      .map(([title, count]) => ({ title, count }));
  }, [searchActive, searchShows, films, selectedTheaters, searchQuery]);

  const showSuggestions =
    searchFocused &&
    suggestions.length > 0 &&
    !(suggestions.length === 1 && normalize(suggestions[0].title) === searchQuery);

  const searchResults = useMemo(() => {
    if (!searchActive) return [];
    const nowMinutes = getNowMinutes();
    const matches = searchShows
      .filter((film) => normalize(film.title).includes(searchQuery))
      .filter((film) => passesFilters(film, film.date, nowMinutes));

    return searchDaysKey
      .split(',')
      .map((date, i) => ({
        date,
        label:
          DAY_LABELS[i] ||
          new Date(date + 'T12:00:00+01:00').toLocaleDateString('nl-NL', {
            timeZone: 'Europe/Amsterdam',
            weekday: 'long',
          }),
        shows: matches
          .filter((film) => film.date === date)
          .sort((a, b) => a.time.localeCompare(b.time)),
      }))
      .filter((day) => day.shows.length > 0);
  }, [searchShows, searchQuery, searchActive, searchDaysKey, selectedTheaters, timeFrom, timeTo, endBy, travelMinutes, travelBy]);

  const searchShowCount = searchResults.reduce((sum, day) => sum + day.shows.length, 0);
  const searchFilmCount = new Set(searchResults.flatMap((day) => day.shows.map((f) => f.title))).size;

  // Filmkaart: verschijnt als je op één film filtert, met links naar de bioscoop en de trailer
  const renderFilmPanel = (shows) => {
    if (shows.length === 0) return null;
    const film = shows.find((s) => s.cover || s.trailer || s.description) || shows[0];
    const trailer = shows.find((s) => s.trailer)?.trailer;
    const cover = coverUrl(shows.find((s) => s.cover)?.cover);
    const trailerOpen = trailerFor === film.title;
    const setTrailerOpen = (open) => setTrailerFor(open ? film.title : null);
    const cinevilleUrl = film.slug ? `https://www.cineville.nl/films/${film.slug}` : null;

    // Per bioscoop de eerste voorstelling: die link gaat naar de film op de site van de bioscoop zelf
    const theaterLinks = [];
    const seen = new Set();
    [...shows]
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .forEach((show) => {
        if (seen.has(show.theater)) return;
        seen.add(show.theater);
        theaterLinks.push({
          theater: show.theater,
          url: show.ticketingUrl || THEATER_SITES[show.theater],
          isShowLink: Boolean(show.ticketingUrl),
        });
      });

    const buttonBase =
      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors';

    return (
      <div className="rounded-2xl overflow-hidden border border-white/10 bg-white/[0.04] mb-4">
        {trailer && trailerOpen ? (
          <video
            key={trailer}
            src={trailer}
            poster={cover || undefined}
            controls
            autoPlay
            playsInline
            className="w-full aspect-video bg-black"
          />
        ) : (
          cover && (
            <button
              type="button"
              onClick={() => trailer && setTrailerOpen(true)}
              className={`relative block w-full aspect-video bg-black/40 ${trailer ? 'cursor-pointer group/cover' : 'cursor-default'}`}
              aria-label={trailer ? 'Trailer afspelen' : undefined}
              tabIndex={trailer ? 0 : -1}
            >
              <img src={cover} alt="" className="w-full h-full object-cover" loading="lazy" />
              {trailer && (
                <span className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover/cover:bg-black/10 transition-colors">
                  <span className="w-14 h-14 rounded-full bg-red-600/90 flex items-center justify-center shadow-lg shadow-black/40">
                    <Play className="w-6 h-6 text-white fill-white ml-0.5" />
                  </span>
                </span>
              )}
            </button>
          )
        )}

        <div className="px-5 py-4 space-y-3">
          <div>
            <h2 className="text-lg font-black leading-tight text-white">
              {cinevilleUrl ? (
                <a
                  href={cinevilleUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-red-300 transition-colors"
                  title="Bekijk de film op Cineville"
                >
                  {film.title}
                </a>
              ) : (
                film.title
              )}
              {film.year && <span className="ml-2 text-white/35 font-semibold text-sm">{film.year}</span>}
            </h2>
            {film.director && <p className="text-xs text-white/40 mt-1">Regie: {film.director}</p>}
            {film.description && (
              <p className="text-sm text-white/60 mt-2 leading-relaxed">{film.description}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {trailer ? (
              <button
                type="button"
                onClick={() => setTrailerOpen(!trailerOpen)}
                className={`${buttonBase} bg-red-600 border-red-500 text-white hover:bg-red-500`}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                {trailerOpen ? 'Trailer sluiten' : 'Bekijk trailer'}
              </button>
            ) : (
              <a
                href={youtubeTrailerSearch(film.title, film.year)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${buttonBase} bg-red-600 border-red-500 text-white hover:bg-red-500`}
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Trailer op YouTube
              </a>
            )}
            {cinevilleUrl && (
              <a
                href={cinevilleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${buttonBase} bg-white/5 border-white/15 text-white/70 hover:bg-white/10 hover:text-white`}
              >
                Cineville
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {trailer && (
              <a
                href={youtubeTrailerSearch(film.title, film.year)}
                target="_blank"
                rel="noopener noreferrer"
                className={`${buttonBase} bg-white/5 border-white/15 text-white/70 hover:bg-white/10 hover:text-white`}
              >
                YouTube
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div>
            <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-2">
              Naar de bioscoop
            </p>
            <div className="flex flex-wrap gap-2">
              {theaterLinks.map(({ theater, url, isShowLink }) => (
                <a
                  key={theater}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${buttonBase} ${theaterConfig[theater].activeBg} hover:brightness-125`}
                  title={isShowLink ? `${film.title} bij ${theaterNames[theater]}` : `Website van ${theaterNames[theater]}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${theaterConfig[theater].dot}`} />
                  {theaterNames[theater]}
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderShow = (film, isActive, onTitleClick, titleHint) => {
    const cfg = theaterConfig[film.theater];
    const endTime = calcEndTime(film.time, film.duration);

    return (
      <div
        key={film.id}
        className={`flex items-center gap-4 px-5 py-4 border-l-[3px] ${cfg.leftBorder} ${cfg.rowHover} transition-colors group`}
      >
        {/* Tijd */}
        <div className={`flex-shrink-0 w-[60px] text-center py-1.5 rounded-lg border ${cfg.timeBg}`}>
          <span className={`text-sm font-black tabular-nums leading-none ${cfg.timeText}`}>
            {film.time}
          </span>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <button
            onClick={onTitleClick}
            className={`text-left font-semibold text-sm leading-snug truncate block w-full transition-colors ${
              isActive
                ? 'text-white'
                : 'text-white/80 hover:text-white'
            }`}
            title={titleHint}
          >
            {film.title}
            {isActive && <span className="ml-1.5 text-white/40 font-normal text-[11px]">× filter</span>}
          </button>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${cfg.theaterLabel}`}>
              {theaterNames[film.theater]}
            </span>
            {film.language && (
              <span className="text-[11px] text-white/30 bg-white/[0.06] px-2 py-0.5 rounded-md">
                {film.language}
              </span>
            )}
            {film.duration && (
              <span className="text-[11px] text-white/25 bg-white/[0.06] px-2 py-0.5 rounded-md">
                {film.duration} min
              </span>
            )}
            {endTime && (
              <span className="text-[11px] text-white/20 bg-white/[0.06] px-2 py-0.5 rounded-md">
                klaar om {endTime}
              </span>
            )}
          </div>
        </div>

        {/* Ticket link */}
        {film.ticketingUrl && (
          <a
            href={film.ticketingUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex-shrink-0 text-white/15 hover:text-white/50 transition-colors"
            title="Kaartjes kopen"
          >
            <Ticket className="w-4 h-4" />
          </a>
        )}
      </div>
    );
  };

  const groupByFilm = (shows) => {
    const map = new Map();
    shows.forEach((show) => {
      if (!map.has(show.title)) {
        map.set(show.title, { title: show.title, year: show.year, duration: show.duration, shows: [] });
      }
      map.get(show.title).shows.push(show);
    });
    return [...map.values()];
  };

  // Eén film met al zijn tijden per bioscoop bij elkaar
  const renderGroup = (group, isActive, onTitleClick, titleHint) => {
    const byTheater = [];
    group.shows.forEach((show) => {
      let entry = byTheater.find((t) => t.theater === show.theater);
      if (!entry) {
        entry = { theater: show.theater, shows: [] };
        byTheater.push(entry);
      }
      entry.shows.push(show);
    });
    const languages = [...new Set(group.shows.map((s) => s.language).filter(Boolean))];

    return (
      <div key={group.title} className="px-5 py-4">
        <button
          onClick={onTitleClick}
          className="text-left font-bold text-sm leading-snug block w-full text-white/90 hover:text-white transition-colors"
          title={titleHint}
        >
          {group.title}
          {group.year && <span className="ml-2 text-white/30 font-semibold text-xs">{group.year}</span>}
          {isActive && <span className="ml-1.5 text-white/40 font-normal text-[11px]">× filter</span>}
        </button>
        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
          {group.duration && (
            <span className="text-[11px] text-white/30 bg-white/[0.06] px-2 py-0.5 rounded-md">
              {group.duration} min
            </span>
          )}
          {languages.map((language) => (
            <span key={language} className="text-[11px] text-white/30 bg-white/[0.06] px-2 py-0.5 rounded-md">
              {language}
            </span>
          ))}
        </div>
        <div className="mt-3 space-y-2">
          {byTheater.map(({ theater, shows }) => {
            const cfg = theaterConfig[theater];
            return (
              <div key={theater} className="flex items-start gap-3">
                <span
                  className={`flex-shrink-0 w-28 text-[11px] font-bold px-2 py-1 rounded-md truncate ${cfg.theaterLabel}`}
                >
                  {theaterNames[theater]}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {shows.map((show) => {
                    const end = calcEndTime(show.time, show.duration);
                    const chip = (
                      <>
                        <span className={`text-sm font-black tabular-nums ${cfg.timeText}`}>{show.time}</span>
                        {end && <span className="text-[10px] text-white/30 ml-1.5">tot {end}</span>}
                      </>
                    );
                    const chipClass = `inline-flex items-baseline px-2.5 py-1 rounded-lg border ${cfg.timeBg}`;
                    return show.ticketingUrl ? (
                      <a
                        key={show.id}
                        href={show.ticketingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`${chipClass} hover:brightness-125`}
                        title="Kaartjes kopen"
                      >
                        {chip}
                      </a>
                    ) : (
                      <span key={show.id} className={chipClass}>
                        {chip}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Lijst met voorstellingen: per film gegroepeerd of als losse regels op tijd
  const renderShowList = (shows, activeTitle, onTitleClick) =>
    view === 'film'
      ? groupByFilm(shows).map((group) =>
          renderGroup(
            group,
            activeTitle === group.title,
            () => onTitleClick(group.title),
            activeTitle === group.title ? 'Klik om filter te wissen' : `Alleen "${group.title}" tonen`
          )
        )
      : shows.map((film) => {
          const isActive = activeTitle === film.title;
          return renderShow(
            film,
            isActive,
            () => onTitleClick(film.title),
            isActive ? 'Klik om filter te wissen' : `Alleen "${film.title}" tonen`
          );
        });

  const viewToggle = (
    <div className="inline-flex rounded-lg border border-white/10 overflow-hidden ml-auto" role="group" aria-label="Weergave">
      {[['film', 'Per film'], ['tijd', 'Op tijd']].map(([key, label]) => (
        <button
          key={key}
          onClick={() => setView(key)}
          aria-pressed={view === key}
          className={`px-3 py-1 text-[11px] font-semibold transition-colors ${
            view === key ? 'bg-white/15 text-white' : 'bg-white/[0.03] text-white/35 hover:text-white/60'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="bg-cinematic min-h-screen text-white relative">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-white/10 backdrop-blur-lg bg-black/30">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-red-600 flex items-center justify-center flex-shrink-0">
              <Film className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight leading-none text-white">
                CINEVILLE<span className="text-red-500">.</span>NL
              </h1>
              <p className="text-xs text-white/35 mt-0.5 font-medium tracking-wide">
                {[CITIES[city].name, ...Object.values(theaterNames)].join(' · ')}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-5">

        {/* Filter panel */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] overflow-hidden divide-y divide-white/[0.06]">

          {/* Stad */}
          <div className="px-5 py-4">
            <label className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">
              <MapPin className="w-3 h-3" /> Stad
            </label>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(CITIES).map(([key, c]) => (
                <button
                  key={key}
                  onClick={() => setCity(key)}
                  aria-pressed={city === key}
                  className={`py-2 px-3 rounded-lg text-sm font-semibold transition-all border ${
                    city === key
                      ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/30'
                      : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:text-white/80'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Zoek film */}
          <div className="px-5 py-4">
            <label
              htmlFor="film-search"
              className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3"
            >
              <Search className="w-3 h-3" /> Zoek film
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-white/25 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              {/* text-base (16px) voorkomt dat iOS inzoomt bij het typen */}
              <input
                id="film-search"
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Typ een titel of kies uit de lijst"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                role="combobox"
                aria-expanded={showSuggestions}
                aria-controls="film-suggestions"
                className="w-full pl-9 pr-10 py-2 rounded-lg bg-white/5 text-white/85 placeholder:text-white/25 border border-white/10 focus:border-red-500/50 focus:outline-none text-base font-medium [&::-webkit-search-cancel-button]:hidden"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-white/35 hover:text-white/70 hover:bg-white/10 transition-colors"
                  aria-label="Zoekopdracht wissen"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {showSuggestions && (
              <ul
                id="film-suggestions"
                className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-neutral-900/95 divide-y divide-white/[0.06]"
              >
                {suggestions.map(({ title, count }) => (
                  <li key={title}>
                    <button
                      type="button"
                      // pointerdown i.p.v. click, zodat het veld zijn focus niet kwijtraakt voordat de keuze telt
                      onPointerDown={(e) => {
                        e.preventDefault();
                        setSearchTerm(title);
                        setSearchFocused(false);
                        e.currentTarget.closest('div').querySelector('input')?.blur();
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm text-white/80 hover:bg-white/10 transition-colors"
                    >
                      <span className="truncate">{title}</span>
                      <span className="flex-shrink-0 text-[11px] text-white/30">
                        {count}×
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-white/25 mt-2">
              {searchTerm ? '' : `Kies een film van ${formatDate(selectedDate)} of typ een titel. `}
              Zoekt de komende week, t/m {formatDate(searchDays[searchDays.length - 1])}
            </p>
          </div>

          {/* Datum */}
          <div className={`px-5 py-4 transition-opacity ${searchActive ? 'opacity-40' : ''}`}>
            <label className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">
              <Calendar className="w-3 h-3" /> Datum
              {searchActive && (
                <span className="normal-case tracking-normal font-medium text-white/40">
                  · kies een datum om het zoeken te stoppen
                </span>
              )}
            </label>
            <div className="space-y-3">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {searchDays.map((date) => (
                  <button
                    key={date}
                    onClick={() => { setSelectedDate(date); setCustomDate(''); setSearchTerm(''); }}
                    className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap border ${
                      selectedDate === date && customDate === ''
                        ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-600/30'
                        : 'bg-white/5 border-white/10 text-white/50 hover:bg-white/10 hover:text-white/80'
                    }`}
                  >
                    {formatDate(date)}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-[10px] text-white/25 font-semibold uppercase tracking-widest">of kies:</span>
                <input
                  type="date"
                  value={customDate || selectedDate}
                  onChange={(e) => { setCustomDate(e.target.value); setSelectedDate(e.target.value); setSearchTerm(''); }}
                  min={getMinMaxDates().minDate}
                  max={getMinMaxDates().maxDate}
                  className="px-3 py-1.5 rounded-lg bg-white/5 text-white/80 border border-white/10 focus:border-red-500/50 focus:outline-none text-sm font-medium"
                />
              </div>
            </div>
          </div>

          {/* Reistijd */}
          <div className="px-5 py-4">
            <label className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">
              <Train className="w-3 h-3" /> Reistijd
            </label>
            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="number"
                min="0"
                max="120"
                placeholder="0"
                value={travelMinutes}
                onChange={(e) => setTravelMinutes(e.target.value)}
                aria-label="Standaard reistijd in minuten"
                className="w-20 px-3 py-1.5 rounded-lg bg-white/5 text-white/80 border border-white/10 focus:border-red-500/50 focus:outline-none text-sm font-medium text-center"
              />
              <span className="text-sm text-white/35">minuten, voor elke bioscoop</span>
              {(isToday || searchActive) && parseInt(travelMinutes) > 0 && (
                <span className="text-xs text-white/35 bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                  {searchActive ? 'Vandaag films vanaf' : 'Films vanaf'}{' '}
                  <span className="font-bold text-white/65">
                    {minutesToLabel(getNowMinutes() + parseInt(travelMinutes))}
                  </span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-white/25 mt-3 mb-2">
              Ligt een bioscoop dichterbij of verder weg? Vul hier een eigen reistijd in.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {cityTheaters.map((theater) => (
                <label
                  key={theater}
                  className={`flex items-center gap-2 text-xs font-semibold ${
                    selectedTheaters[theater] ? 'text-white/60' : 'text-white/20'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${theaterConfig[theater].dot}`} />
                  <span className="flex-1 truncate">{theaterNames[theater]}</span>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    placeholder={travelMinutes || '0'}
                    value={travelBy[theater] ?? ''}
                    onChange={(e) => setTravelFor(theater, e.target.value)}
                    aria-label={`Reistijd naar ${theaterNames[theater]} in minuten`}
                    className="w-16 px-2 py-1 rounded-lg bg-white/5 text-white/80 border border-white/10 focus:border-red-500/50 focus:outline-none text-sm font-medium text-center"
                  />
                  <span className="text-white/30 w-6">min</span>
                </label>
              ))}
            </div>
          </div>

          {/* Bioscoop */}
          <div className="px-5 py-4">
            <label className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">
              <MapPin className="w-3 h-3" /> Bioscoop
            </label>
            <div className={`grid gap-2 ${cityTheaters.length % 2 === 0 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {cityTheaters.map((theater) => (
                <button
                  key={theater}
                  onClick={() => toggleTheater(theater)}
                  className={`py-2 px-3 rounded-lg text-xs font-bold tracking-wide transition-all border ${
                    selectedTheaters[theater]
                      ? theaterConfig[theater].activeBg
                      : 'bg-white/[0.03] text-white/20 border-white/8'
                  }`}
                >
                  <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${selectedTheaters[theater] ? theaterConfig[theater].dot : 'bg-white/20'}`} />
                  {theaterNames[theater]}
                </button>
              ))}
            </div>
          </div>

          {/* Tijdvenster */}
          <div className="px-5 py-4">
            <label className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">
              <Clock className="w-3 h-3" /> Begintijd
            </label>
            <div className="flex flex-wrap gap-2 mb-4">
              {TIME_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  onClick={() => { setTimeFrom(preset.from); setTimeTo(preset.to); }}
                  aria-pressed={activePreset === preset.key}
                  className={`py-1.5 px-3 rounded-lg text-xs font-semibold transition-all border ${
                    activePreset === preset.key
                      ? 'bg-red-500/10 border-red-500/30 text-red-300'
                      : 'bg-white/[0.03] border-white/8 text-white/35 hover:text-white/60'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="text-sm text-white/70 font-semibold mb-2">
              {timeFrom === 0 && timeTo === DAY_END
                ? 'Begint op elk tijdstip'
                : `Begint ${timeFrom > 0 ? `vanaf ${minutesToLabel(timeFrom)}` : ''}${
                    timeFrom > 0 && timeTo < DAY_END ? ' en ' : ''
                  }${timeTo < DAY_END ? `uiterlijk om ${minutesToLabel(timeTo)}` : ''}`}
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-3 text-[11px] text-white/35">
                <span className="w-12">Vanaf</span>
                <input
                  type="range"
                  min="0"
                  max={DAY_END}
                  step="30"
                  value={timeFrom}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTimeFrom(v);
                    if (v > timeTo) setTimeTo(v);
                  }}
                  aria-label="Begint vanaf"
                  className="flex-1 accent-red-500"
                />
                <span className="w-11 text-right tabular-nums text-white/55">{minutesToLabel(timeFrom)}</span>
              </label>
              <label className="flex items-center gap-3 text-[11px] text-white/35">
                <span className="w-12">Tot</span>
                <input
                  type="range"
                  min="0"
                  max={DAY_END}
                  step="30"
                  value={timeTo}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setTimeTo(v);
                    if (v < timeFrom) setTimeFrom(v);
                  }}
                  aria-label="Begint uiterlijk om"
                  className="flex-1 accent-red-500"
                />
                <span className="w-11 text-right tabular-nums text-white/55">
                  {timeTo >= DAY_END ? 'geen' : minutesToLabel(timeTo)}
                </span>
              </label>
            </div>
          </div>

          {/* Eindtijd */}
          <div className="px-5 py-4">
            <label
              htmlFor="end-by"
              className="flex items-center gap-2 text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3"
            >
              <Clock className="w-3 h-3" /> Klaar uiterlijk
            </label>
            <select
              id="end-by"
              value={endBy ?? ''}
              onChange={(e) => setEndBy(e.target.value ? Number(e.target.value) : null)}
              className="px-3 py-1.5 rounded-lg bg-white/5 text-white/80 border border-white/10 focus:border-red-500/50 focus:outline-none text-base font-medium"
            >
              <option value="" className="bg-neutral-900">Maakt niet uit</option>
              {END_OPTIONS.map((m) => (
                <option key={m} value={m} className="bg-neutral-900">
                  {minutesToLabel(m)}
                </option>
              ))}
            </select>
            {endBy && (
              <p className="text-[11px] text-white/25 mt-2">
                Alleen voorstellingen die om {minutesToLabel(endBy)} afgelopen zijn. Zonder bekende speelduur blijft een voorstelling staan.
              </p>
            )}
          </div>
        </div>

        {/* Zoekresultaten */}
        {searchActive && (
          <section>
            {!searchLoading && !searchError && searchShowCount > 0 && (
              <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
                <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest">
                  {searchShowCount} voorstelling{searchShowCount !== 1 ? 'en' : ''}
                  {searchFilmCount > 1 && ` · ${searchFilmCount} films`}
                </p>
                <button
                  onClick={() => setSearchTerm('')}
                  className="flex items-center gap-1.5 text-[11px] font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white/80 px-2.5 py-0.5 rounded-full transition-colors"
                >
                  <Search className="w-3 h-3" />
                  {searchTerm.trim()}
                  <span className="text-white/40">×</span>
                </button>
                {viewToggle}
              </div>
            )}

            {searchLoading && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
                <div className="w-8 h-8 border-2 border-white/20 border-t-white/60 rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white/40 text-sm font-medium">Programmering doorzoeken…</p>
              </div>
            )}

            {!searchLoading && searchError && (
              <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center">
                <p className="text-red-400 font-medium text-sm">{searchError}</p>
              </div>
            )}

            {!searchLoading && !searchError && searchShowCount === 0 && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
                <Search className="w-10 h-10 text-white/12 mx-auto mb-4" />
                <p className="text-white/40 font-semibold text-sm">
                  Geen voorstellingen van “{searchTerm.trim()}”
                </p>
                <p className="text-white/20 text-xs mt-1.5">
                  Gezocht van vandaag t/m {formatDate(searchDays[searchDays.length - 1])}, met de gekozen bioscopen, tijden en eindtijd.
                </p>
              </div>
            )}

            {!searchLoading && !searchError && searchFilmCount === 1 &&
              renderFilmPanel(searchResults.flatMap((day) => day.shows))}

            {!searchLoading && !searchError && searchShowCount > 0 && (
              <div className="space-y-4">
                {searchResults.map((day) => (
                  <div key={day.date}>
                    <h2 className="flex items-baseline gap-2 mb-2 px-1">
                      <span className="text-sm font-bold text-white/80 capitalize">{day.label}</span>
                      <span className="text-xs text-white/35">{formatDate(day.date)}</span>
                    </h2>
                    <div className="rounded-2xl overflow-hidden border border-white/10 bg-white/[0.03] divide-y divide-white/[0.06]">
                      {renderShowList(day.shows, null, (title) => setSearchTerm(title))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Resultaten */}
        {!searchActive && (
          <section>
            {!loading && (selectedFilm || filteredFilms.length > 0) && (
              <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
                <p className="text-[10px] font-bold text-white/25 uppercase tracking-widest">
                  {filteredFilms.length} voorstelling{filteredFilms.length !== 1 ? 'en' : ''}
                  {new Set(filteredFilms.map((f) => f.title)).size > 1 &&
                    ` · ${new Set(filteredFilms.map((f) => f.title)).size} films`}
                </p>
                {selectedFilm && (
                  <button
                    onClick={() => setSelectedFilm(null)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold bg-white/10 hover:bg-white/15 border border-white/15 text-white/60 hover:text-white/80 px-2.5 py-0.5 rounded-full transition-colors"
                  >
                    <Film className="w-3 h-3" />
                    {selectedFilm}
                    <span className="text-white/40">×</span>
                  </button>
                )}
                {viewToggle}
              </div>
            )}

            {loading && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
                <div className="w-8 h-8 border-2 border-white/20 border-t-white/60 rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white/40 text-sm font-medium">Programmering laden…</p>
              </div>
            )}

            {!loading && error && (
              <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center">
                <p className="text-red-400 font-medium text-sm">{error}</p>
              </div>
            )}

            {!loading && !error && filteredFilms.length === 0 && (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-12 text-center">
                <Film className="w-10 h-10 text-white/12 mx-auto mb-4" />
                <p className="text-white/40 font-semibold text-sm">Geen films gevonden</p>
                <p className="text-white/20 text-xs mt-1.5">
                  {isToday
                    ? 'Alle films voor vandaag zijn al begonnen, of komen pas later.'
                    : 'Geen programmering gevonden voor deze datum.'}
                </p>
              </div>
            )}

            {!loading && !error && selectedFilm &&
              renderFilmPanel(films.filter((film) => film.title === selectedFilm))}

            {!loading && !error && filteredFilms.length > 0 && (
              <div className="rounded-2xl overflow-hidden border border-white/10 bg-white/[0.03] divide-y divide-white/[0.06]">
                {renderShowList(filteredFilms, selectedFilm, (title) =>
                  setSelectedFilm(selectedFilm === title ? null : title)
                )}
              </div>
            )}
          </section>
        )}

        {/* Footer */}
        <footer className="pt-2 pb-6 text-center">
          <p className="text-[11px] text-white/20 font-medium">
            Reserveer met je Cineville-pas · klik op een film voor trailer en bioscoopsite
          </p>
        </footer>
      </main>
    </div>
  );
}
