const {
  Document, Packer, Paragraph, TextRun, HeadingLevel,
  AlignmentType, BorderStyle, ShadingType, WidthType,
  Table, TableRow, TableCell, LevelFormat, ExternalHyperlink
} = require('docx');
const fs = require('fs');

function kop1(tekst) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 400, after: 120 },
    children: [new TextRun({ text: tekst, bold: true, size: 32, font: 'Arial', color: 'DC2626' })]
  });
}

function kop2(tekst) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 80 },
    children: [new TextRun({ text: tekst, bold: true, size: 26, font: 'Arial', color: '1e293b' })]
  });
}

function alinea(tekst, bold = false) {
  return new Paragraph({
    spacing: { before: 80, after: 80 },
    children: [new TextRun({ text: tekst, size: 22, font: 'Arial', bold })]
  });
}

function code(tekst) {
  return new Paragraph({
    spacing: { before: 60, after: 60 },
    indent: { left: 440 },
    children: [new TextRun({ text: tekst, size: 20, font: 'Courier New', color: '1d4ed8' })]
  });
}

function bullet(tekst, vet = '') {
  return new Paragraph({
    numbering: { reference: 'bullets', level: 0 },
    spacing: { before: 40, after: 40 },
    children: vet
      ? [new TextRun({ text: vet, bold: true, size: 22, font: 'Arial' }),
         new TextRun({ text: tekst, size: 22, font: 'Arial' })]
      : [new TextRun({ text: tekst, size: 22, font: 'Arial' })]
  });
}

function witRegel() {
  return new Paragraph({ spacing: { before: 60, after: 60 }, children: [new TextRun('')] });
}

function scheidingslijn() {
  return new Paragraph({
    spacing: { before: 200, after: 200 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'e2e8f0' } },
    children: [new TextRun('')]
  });
}

const doc = new Document({
  numbering: {
    config: [{
      reference: 'bullets',
      levels: [{
        level: 0, format: LevelFormat.BULLET, text: '\u2022',
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 440, hanging: 220 } } }
      }]
    }, {
      reference: 'nummers',
      levels: [{
        level: 0, format: LevelFormat.DECIMAL, text: '%1.',
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 440, hanging: 220 } } }
      }]
    }]
  },
  styles: {
    default: {
      document: { run: { font: 'Arial', size: 22 } }
    }
  },
  sections: [{
    properties: {
      page: {
        size: { width: 11906, height: 16838 },
        margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }
      }
    },
    children: [

      // TITELPAGINA
      new Paragraph({
        spacing: { before: 800, after: 200 },
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: 'Cineville Rotterdam', bold: true, size: 52, font: 'Arial', color: 'DC2626' })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 100 },
        children: [new TextRun({ text: 'Van nul naar live webapp', size: 30, font: 'Arial', color: '64748b' })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 800 },
        children: [new TextRun({ text: 'Een stap-voor-stap terugblik', size: 24, font: 'Arial', color: '94a3b8', italics: true })]
      }),
      scheidingslijn(),

      // INLEIDING
      kop1('Wat hebben we gebouwd?'),
      alinea('Je hebt een webapp gemaakt die de actuele filmprogrammering toont van drie Rotterdamse Cineville-bioscopen: Kino, Cinerama en LantarenVenster. De app haalt live data op via de officiele Cineville API, filtert op datum, bioscoop en dagdeel, en houdt rekening met jouw reistijd. Je kunt de app toevoegen aan je iPhone beginscherm als een echte app.'),
      witRegel(),
      alinea('De app draait op Netlify en wordt automatisch bijgewerkt zodra je code naar GitHub pusht.'),
      scheidingslijn(),

      // STAP 1
      kop1('Stap 1 \u2014 Het bestaande project bekijken'),
      alinea('Het project stond al klaar op je Desktop als een Vite + React app, maar er miste een heleboel. We zijn begonnen met de code lezen om te begrijpen wat er al was en wat nog ontbrak.'),
      witRegel(),
      alinea('Wat we ontdekten:', true),
      bullet('Tailwind CSS was wel gebruikt in de code, maar nog niet geinstalleerd \u2014 de app had dus helemaal geen styling'),
      bullet('De filmdata was hardcoded (nep-testdata)'),
      bullet('Er was geen verbinding met de echte Cineville-programmering'),
      bullet('De CSS-bestanden (index.css en App.css) bevatten nog standaard Vite-sjabloonstijlen'),
      scheidingslijn(),

      // STAP 2
      kop1('Stap 2 \u2014 Tailwind CSS v4 installeren'),
      alinea('Tailwind CSS is een utility-first CSS-framework waarmee je snel een mooi design kunt bouwen. We hebben versie 4 geinstalleerd, de nieuwste versie die samenwerkt met Vite via een eigen plugin.'),
      witRegel(),
      alinea('Commando in de terminal:', true),
      code('npm install tailwindcss @tailwindcss/vite'),
      witRegel(),
      alinea('Daarna hebben we het configuratiebestand vite.config.js bijgewerkt:'),
      code('import tailwindcss from \'@tailwindcss/vite\''),
      code('plugins: [react(), tailwindcss()]'),
      witRegel(),
      alinea('En in src/index.css bovenaan toegevoegd:'),
      code('@import "tailwindcss";'),
      scheidingslijn(),

      // STAP 3
      kop1('Stap 3 \u2014 Design: look en feel'),
      alinea('We zijn door meerdere ontwerp-iteraties gegaan op basis van jouw wensen:'),
      witRegel(),

      kop2('3a. Eerste opzet: donker thema'),
      alinea('De eerste versie gebruikte een donker slate-kleurenschema (bijna zwart). Films werden gegroepeerd per bioscoop, met kleurcodering per bioscoop (amber = Kino, sky-blauw = Cinerama, violet = LantarenVenster).'),

      kop2('3b. Licht thema'),
      alinea('Op verzoek omgezet naar een licht cremeachtig thema (warm beige #f2ece3) met witte kaarten en zachte kleuren.'),

      kop2('3c. Cinematische achtergrond'),
      alinea('We hebben een filmische achtergrond gemaakt met meerdere CSS-lagen:'),
      bullet('Gelaagde warme gradienten (goudgeel van boven, amberbruin vanuit de hoeken)'),
      bullet('Een vignette-effect (randen worden donkerder, zoals een filmscherm)'),
      bullet('Een subtiele filmkorrel-textuur via een SVG-filter'),

      kop2('3d. Donker spotlight-thema (definitief)'),
      alinea('Gebaseerd op jouw instructies: een premium cinema-stijl zoals streamingplatformen. Kenmerken:'),
      bullet('Achtergrond: radiale gradient van #2a2a2a (midden) naar #050505 (randen)'),
      bullet('Vignette-effect: donkere randen die de aandacht naar het midden trekken'),
      bullet('Filmkorrel overlay op 3,5% opacity voor textuur'),
      bullet('Alle tekst wit, UI-elementen semi-transparant over de achtergrond'),
      scheidingslijn(),

      // STAP 4
      kop1('Stap 4 \u2014 Functionaliteit: tijd als leidend principe'),
      alinea('In de eerste opzet werden films gegroepeerd per bioscoop. Jij wilde dat de tijd leidend zou zijn: een chronologische lijst van alle films over alle bioscopen heen, met kleurcodering die aangeeft welke bioscoop het is.'),
      witRegel(),
      alinea('Wat er veranderd is:', true),
      bullet('Een enkele gesorteerde lijst op tijd (niet meer per bioscoop)'),
      bullet('Gekleurde linkerbalk en tijdbadge per film toont welke bioscoop het is'),
      bullet('Bioscoopnaam als gekleurd label bij elke film'),
      scheidingslijn(),

      // STAP 5
      kop1('Stap 5 \u2014 Functionaliteit: filters en reistijd'),

      kop2('Verleden films verbergen'),
      alinea('Films die op de huidige dag al begonnen zijn worden automatisch verborgen. Je ziet alleen nog wat je kunt halen.'),

      kop2('Reistijd'),
      alinea('Je kunt een reistijd in minuten invoeren. De app rekent dan: huidig tijdstip + reistijd = vroegste film die je kunt halen. Films die voor dat tijdstip beginnen worden niet meer getoond.'),
      witRegel(),
      alinea('Voorbeeld: het is 12:00 en je reistijd is 45 minuten. Dan zie je alleen films vanaf 12:45.'),

      kop2('Eindtijd per film'),
      alinea('Achter de speelduur staat een klein blokje met de eindtijd, berekend op basis van starttijd + speelduur.'),
      scheidingslijn(),

      // STAP 6
      kop1('Stap 6 \u2014 Echte data: Cineville API'),
      alinea('De app had hardcoded testdata. We hebben dit vervangen door een live koppeling met de officiele Cineville GraphQL API.'),
      witRegel(),

      kop2('Waarom een Netlify Function?'),
      alinea('Een browser mag niet rechtstreeks API\'s van andere domeinen aanroepen (CORS-beveiliging). Daarom hebben we een tussenstap gebouwd: een serverless functie die op Netlify draait en namens de browser de Cineville API aanroept.'),
      witRegel(),

      kop2('Hoe werkt het?'),
      bullet('Je selecteert een datum in de app'),
      bullet('De app stuurt een verzoek naar /.netlify/functions/schedule?date=YYYY-MM-DD'),
      bullet('De Netlify Function roept de Cineville GraphQL API aan'),
      bullet('De tijden worden omgezet van UTC naar Amsterdamse lokale tijd'),
      bullet('De genormaliseerde data wordt teruggestuurd naar de app'),
      bullet('De app toont de films, gefilterd op jouw instellingen'),
      witRegel(),

      kop2('Bioscoop-IDs in de Cineville API'),
      new Table({
        width: { size: 9026, type: WidthType.DXA },
        columnWidths: [3500, 5526],
        rows: [
          new TableRow({
            children: [
              new TableCell({
                shading: { fill: '1e293b', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: 'Bioscoop', bold: true, color: 'ffffff', size: 20, font: 'Arial' })] })]
              }),
              new TableCell({
                shading: { fill: '1e293b', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: 'ID', bold: true, color: 'ffffff', size: 20, font: 'Arial' })] })]
              })
            ]
          }),
          ...[
            ['Kino', '57922ba0-1dba-49bc-b893-2be7b8d9ef4d'],
            ['Cinerama', '90c6c215-c9b0-4461-987e-edbc096e219a'],
            ['LantarenVenster', '0d726ad9-55da-415b-8c92-e15902a29b08'],
          ].map(([naam, id], i) => new TableRow({
            children: [
              new TableCell({
                shading: { fill: i % 2 === 0 ? 'f8fafc' : 'ffffff', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: naam, size: 20, font: 'Arial', bold: true })] })]
              }),
              new TableCell({
                shading: { fill: i % 2 === 0 ? 'f8fafc' : 'ffffff', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: id, size: 18, font: 'Courier New', color: '1d4ed8' })] })]
              })
            ]
          }))
        ]
      }),
      scheidingslijn(),

      // STAP 7
      kop1('Stap 7 \u2014 GitHub: je code online zetten'),
      alinea('GitHub is een platform waar je code kunt opslaan en beheren. Het werkt als een soort Google Drive voor code, maar dan met versiegeschiedenis.'),
      witRegel(),
      alinea('De stappen die we hebben gezet:', true),
      witRegel(),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Git initialiseren in de projectmap', bold: true, size: 22, font: 'Arial' })]
      }),
      code('git init'),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Alle bestanden toevoegen en eerste commit maken', bold: true, size: 22, font: 'Arial' })]
      }),
      code('git add .'),
      code('git commit -m "Initial commit"'),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Nieuwe repository aanmaken op github.com/new', bold: true, size: 22, font: 'Arial' })]
      }),
      alinea('     Naam: cineville-project \u2014 zonder README of .gitignore aanvinken'),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Verbinding maken met GitHub en code uploaden', bold: true, size: 22, font: 'Arial' })]
      }),
      code('git remote set-url origin https://TOKEN@github.com/gebruikersnaam/cineville-project.git'),
      code('git push -u origin main'),
      witRegel(),
      alinea('Tip: voor het pushen heb je een Personal Access Token nodig (geen wachtwoord). Die maak je aan via github.com/settings/tokens \u2014 geef hem de \u201Crepo\u201D-rechten.', false),
      scheidingslijn(),

      // STAP 8
      kop1('Stap 8 \u2014 Netlify: de app online zetten'),
      alinea('Netlify is een hostingplatform dat speciaal gebouwd is voor dit soort moderne webapps. Het herkent automatisch Vite-projecten en deployt ze.'),
      witRegel(),
      alinea('Hoe we het hebben opgezet:', true),
      witRegel(),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'netlify.toml aangemaakt', bold: true, size: 22, font: 'Arial' })]
      }),
      alinea('     Dit bestand vertelt Netlify hoe het project gebouwd moet worden:'),
      code('     command = "npm run build"'),
      code('     publish = "dist"'),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Ingelogd op netlify.com en GitHub gekoppeld', bold: true, size: 22, font: 'Arial' })]
      }),
      alinea('     Via \u201EAdd new site \u2192 Import an existing project \u2192 GitHub\u201D'),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Automatisch deployen ingesteld', bold: true, size: 22, font: 'Arial' })]
      }),
      alinea('     Elke keer als je code naar GitHub pusht, deployt Netlify automatisch de nieuwste versie.'),

      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'URL aangepast', bold: true, size: 22, font: 'Arial' })]
      }),
      alinea('     Via Site configuration \u2192 Site details \u2192 Change site name'),
      scheidingslijn(),

      // STAP 9
      kop1('Stap 9 \u2014 iPhone-icoon (PWA)'),
      alinea('Toen je de app aan je iPhone beginscherm toevoegde, zag je een grijs vlakje met een "C". We hebben dat opgelost door de app te voorzien van een echt icoon en PWA-metadata.'),
      witRegel(),
      alinea('Wat we hebben aangemaakt:', true),
      bullet('apple-touch-icon.png \u2014 het icoon van 180x180 pixels dat iOS gebruikt'),
      bullet('icon-192.png en icon-512.png \u2014 voor Android en PWA-manifest'),
      bullet('site.webmanifest \u2014 beschrijft de app (naam, kleur, iconen)'),
      bullet('index.html bijgewerkt met Apple-specifieke meta-tags'),
      witRegel(),
      alinea('Relevante meta-tags in index.html:', true),
      code('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />'),
      code('<meta name="apple-mobile-web-app-capable" content="yes" />'),
      code('<meta name="apple-mobile-web-app-title" content="Cineville" />'),
      code('<meta name="theme-color" content="#050505" />'),
      witRegel(),
      alinea('Het icoon is een filmrolletje op donkere achtergrond met een rode cirkel. De app heet \u201ECineville\u201D op je beginscherm en de statusbalk wordt donker (black-translucent) zodat het echt als een native app aanvoelt.'),
      witRegel(),
      alinea('Hoe je de app toevoegt aan je iPhone:', true),
      bullet('Open Safari en ga naar de webapp'),
      bullet('Tik op het deelknopje (vierkantje met pijltje omhoog, onder in het scherm)'),
      bullet('Kies \u201EZet op beginscherm\u201D'),
      bullet('Klaar \u2014 je ziet nu het Cineville-icoon op je beginscherm'),
      scheidingslijn(),

      // WERKWIJZE TOEKOMSTIGE UPDATES
      kop1('Toekomstige updates uitrollen'),
      alinea('Nu alles gekoppeld is, is een update uitrollen heel eenvoudig:'),
      witRegel(),
      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Maak je wijziging in de code', size: 22, font: 'Arial' })]
      }),
      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Commit en push naar GitHub:', size: 22, font: 'Arial' })]
      }),
      code('git add .'),
      code('git commit -m "Beschrijving van de wijziging"'),
      code('git push'),
      new Paragraph({
        numbering: { reference: 'nummers', level: 0 },
        spacing: { before: 60, after: 40 },
        children: [new TextRun({ text: 'Netlify deployt automatisch binnen 1-2 minuten', size: 22, font: 'Arial' })]
      }),
      scheidingslijn(),

      // GEBRUIKTE TECHNOLOGIEEN
      kop1('Gebruikte technologieen'),
      new Table({
        width: { size: 9026, type: WidthType.DXA },
        columnWidths: [2800, 6226],
        rows: [
          new TableRow({
            children: [
              new TableCell({
                shading: { fill: '1e293b', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: 'Technologie', bold: true, color: 'ffffff', size: 20, font: 'Arial' })] })]
              }),
              new TableCell({
                shading: { fill: '1e293b', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: 'Waarvoor', bold: true, color: 'ffffff', size: 20, font: 'Arial' })] })]
              })
            ]
          }),
          ...[
            ['React', 'JavaScript-bibliotheek voor het bouwen van de gebruikersinterface'],
            ['Vite', 'Bouwtool die de app snel compileert en klaarstoomt voor productie'],
            ['Tailwind CSS v4', 'Utility-first CSS-framework voor het snel stylen van de app'],
            ['Lucide React', 'Iconen-bibliotheek (kalender, klok, film, trein, etc.)'],
            ['Netlify Functions', 'Serverless functies die de Cineville API aanroepen'],
            ['Cineville GraphQL API', 'Officiele bron voor live filmprogrammering'],
            ['GitHub', 'Versiebeheer en koppeling met Netlify voor automatisch deployen'],
            ['Netlify', 'Hosting van de webapp en de serverless functies'],
          ].map(([tech, uitleg], i) => new TableRow({
            children: [
              new TableCell({
                shading: { fill: i % 2 === 0 ? 'f8fafc' : 'ffffff', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: tech, bold: true, size: 20, font: 'Arial' })] })]
              }),
              new TableCell({
                shading: { fill: i % 2 === 0 ? 'f8fafc' : 'ffffff', type: ShadingType.CLEAR },
                margins: { top: 80, bottom: 80, left: 160, right: 160 },
                children: [new Paragraph({ children: [new TextRun({ text: uitleg, size: 20, font: 'Arial' })] })]
              })
            ]
          }))
        ]
      }),
      scheidingslijn(),

      // AFSLUITING
      new Paragraph({
        spacing: { before: 400, after: 200 },
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: 'Goed gedaan!', bold: true, size: 36, font: 'Arial', color: 'DC2626' })]
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        children: [new TextRun({
          text: 'Je hebt je eerste volledige webapp gebouwd, online gezet en als app op je iPhone gezet \u2014 inclusief live data van echte bioscopen. Dat is geen kleine prestatie.',
          size: 22, font: 'Arial', color: '475569', italics: true
        })]
      }),
    ]
  }]
});

Packer.toBuffer(doc).then(buffer => {
  fs.writeFileSync('Cineville-webapp-stappen.docx', buffer);
  console.log('Klaar! Cineville-webapp-stappen.docx aangemaakt.');
});
