# Cineville Finder

Een kleine webapp (ook te zetten op het iPhone-beginscherm) die laat zien welke films er vandaag, morgen en overmorgen draaien in de Cineville-bioscopen van Rotterdam, Utrecht en Haarlem.

## Wat de app kan

- Kiezen tussen **Rotterdam**, **Utrecht** en **Haarlem**. De laatste keuze wordt onthouden.
- Filteren op datum, bioscoop, dagdeel en reistijd. Vandaag verdwijnen voorstellingen die je met je reistijd niet meer haalt.
- **Zoeken op filmtitel** over vandaag t/m overmorgen, gegroepeerd per dag. Hoofdletters en accenten maken niet uit.
- Klik je op een film, dan zie je een filmkaart met cover, trailer en links naar de bioscoop en Cineville.

## Bioscopen

| Stad | Bioscopen |
| --- | --- |
| Rotterdam | Kino, Cinerama, LantarenVenster |
| Utrecht | Louis Hartlooper Complex, Springhaver, Slachtstraat, De Sien |
| Haarlem | Schuur, Filmkoepel |

Festivals die bij Cineville staan (zoals het Nederlands Film Festival) zitten er bewust niet in. WORM in Rotterdam staat wel in de Cineville-API, maar is nog niet toegevoegd.

## Hoe het in elkaar zit

```
src/App.jsx                    de hele interface (React + Tailwind)
netlify/functions/schedule.js  haalt de programmering op bij Cineville
public/                        iconen en manifest voor het iPhone-beginscherm
scripts/generate-icons.js      maakt de iconen
docs/                          stappendocument over de bouw van de webapp (Word)
```

De app roept `/.netlify/functions/schedule?city=utrecht&date=2026-12-08` aan. De functie vraagt de voorstellingen op bij de Cineville-API (`https://api.cineville.nl`) en geeft ze in een vaste vorm terug. De app doet zelf geen verzoeken naar Cineville.

## Draaien

```bash
npm install
npm run dev
```

De Netlify Function werkt alleen in de gewone dev-server als je hem via de Netlify CLI (`netlify dev`) start. Zonder die functie blijft de app op "Kon programmering niet laden" staan.

```bash
npm run build
```

De site wordt via Netlify gepubliceerd (zie `netlify.toml`).

## Een stad of bioscoop toevoegen

Zie [CLAUDE.md](CLAUDE.md), daar staat stap voor stap wat je op welke plek aanpast.
