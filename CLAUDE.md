# Cineville Finder

Webapp met de programmering van Cineville-bioscopen per stad (Rotterdam, Utrecht, Haarlem). React + Vite + Tailwind, met één Netlify Function. Zie [README.md](README.md) voor wat de app doet en hoe je hem draait.

## De Cineville-API (dit is het lastigste deel)

De app leest van de REST-API die cineville.nl zelf gebruikt: `https://api.cineville.nl`. Dit is geen officiële, gedocumenteerde API en hij is eerder zonder waarschuwing veranderd.

- **Het oude adres `https://cineville.nl/api/graphql` bestaat niet meer.** Eerst gaf POST daar een 500 (GET werkte nog), later verdween het helemaal. Zet het niet terug.
- **Maximaal 100 resultaten per verzoek, en geen link naar een volgende pagina.** `page[limit]` boven 100, `page[offset]` en `page[number]` doen niets, en `_links.next` ontbreekt. Op drukke dagen valt dan het eind van de dag weg. Daarom vraagt `schedule.js` per bioscoop op en gaat bij een volle pagina verder vanaf de laatste starttijd, met dedupe op `id`.
- Filteren werkt met `venueId[in][]`, `startDate[gte]` en `startDate[lt]`, sorteren met `sort[startDate]=asc`. Met `embed[production]=true` en `embed[venue]=true` komen titel, regisseur, cover en trailer mee.
- Bioscopen opzoeken: `GET /venues?page[limit]=100` (98 stuks, met `address.city`). Een voorstelling heeft `venueId` en `_embedded.venue.id`; koppel op ID, niet op naam.
- Tijden komen in UTC. De functie rekent om naar `Europe/Amsterdam` en vraagt een ruim venster op (-2 uur tot +26 uur rond de dag) dat daarna op de Amsterdamse datum wordt afgesneden.

## Een stad of bioscoop toevoegen

Zowel de functie als de app moeten het weten, met dezelfde sleutels:

1. **`netlify/functions/schedule.js`**: zet de venue-ID's in `CITIES` (stad, dan venue-ID, dan sleutel). Ken je de ID's niet, dan kan het ook via de slug van de bioscoop in `CITY_SLUGS`; de functie zoekt de ID's dan zelf op. Dat is voor Haarlem gedaan.
2. **`src/App.jsx`**: voeg de stad toe aan `CITIES` (naam en bioscopen), een website aan `THEATER_SITES` en een kleur aan `theaterConfig`.
3. Test met een echte datum: de functie moet een lijst teruggeven zonder titels die op `–` staan.

Venue-ID's uit de API: WORM (Rotterdam, nog niet in de app) `4fe2b691-ebb9-4113-8197-442dbd2e1d58`, Schuur `959dcc91-bf27-4b1a-ad34-b1c509eb279e`, Filmkoepel `f030b2cb-60d6-45ae-b1e0-719ed1c104f1`. Schuur en Filmkoepel staan in de code nu via hun slug.

## Werken in deze map

- **De map staat op het bureaublad en dat is iCloud Drive.** macOS haalt bestanden daar weg uit het geheugen, ook de ruim 8000 bestanden in `node_modules`. Daardoor blijven `npm run build` en `eslint` hangen. Zet de map buiten iCloud (bijvoorbeeld in de thuismap) of kies in Finder "Bewaar altijd op deze Mac". Als bouwen toch nodig is: kopieer de bronbestanden naar een tijdelijke map en draai `npm install` en `npm run build` daar.
- **Er bestaat ook een Claude Project "Cineville project"** in de cloud (claude.ai/code) dat aan dezelfde GitHub-repo werkt en eigen PR's maakt (Haarlem, filmkaart). Haal dus altijd eerst `origin/main` binnen (`git fetch`) voordat je begint, anders loopt je lokale kopie achter.
- `npm run lint` meldt al een tijdje fouten die niet bij nieuwe wijzigingen horen: `Date.now` tijdens het renderen en `setState` in een effect in `App.jsx`. Daarnaast zegt eslint dat `exports` in `schedule.js` niet bestaat. Dat klopt niet: het is Node (CommonJS) en werkt op Netlify.

## Conventies

- Taal van de interface en van commitberichten: Nederlands.
- Er zijn geen tests. Controleer wijzigingen met de echte API: roep `schedule.js` direct aan met `require('./netlify/functions/schedule.js').handler({ queryStringParameters: { city: 'utrecht', date: 'YYYY-MM-DD' } })`.
- Push naar `main` pas na akkoord van Steven; vanaf `main` wordt de site gepubliceerd via Netlify.
