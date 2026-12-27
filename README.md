# Reiskosten

Reken uit wat een reis per persoon kost. Je zet de kosten erin en kiest voor wie ze zijn: iedereen, een deel van de groep of één persoon.

*English: work out what a trip costs per person. Enter the costs and choose who each one is for: everyone, part of the group or one person. Use the English button at the top right.*

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Het voorbeeld in Reiskosten" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

- **Op je telefoon of computer, in de browser:** open [svgbml.github.io/trip-costs](https://svgbml.github.io/trip-costs/). Kies op je telefoon in het browsermenu *Toevoegen aan startscherm*. Daarna werkt het ook zonder internet.
- **Als los bestand:** download `Trip-Costs.html` bij [Releases](../../releases/latest) en dubbelklik erop.

Je kunt beginnen met een verzonnen voorbeeld.

## Wat het kan

- Kosten verdelen over iedereen, een deel van de groep of één persoon, ook met ongelijke delen
- Een bedrag invullen voor allen samen of per persoon, en een aantal, zoals 3 nachten
- Andere munten, met een wisselkoers die je zelf invult
- Totaal per persoon en per soort kosten; tik op een persoon voor de losse bedragen
- Als je invult wie iets heeft betaald: wie wat aan wie moet terugbetalen
- Delen als bericht, link, reisbestand of tabel voor Excel

Elke reiziger is een lijn op een metrokaart. Een halte betekent dat die persoon aan de kosten meebetaalt.

## Internet en updates

Je reizen blijven in de browser op je eigen apparaat. In een gedeelde link zit de hele reis; het deel achter `#` gaat niet naar de website, maar iedereen met de link kan de reis lezen.

Het programma kijkt bij GitHub of er een nieuwe versie is. De website doet dat bij het openen, het losse bestand hoogstens één keer per dag; bij het losse bestand kun je het uitzetten bij *Uitleg*. *Bijwerken* laadt de nieuwe website, of vervangt het losse bestand in Chrome en Edge. In andere browsers download je dan het nieuwe bestand.

## Waar je op moet letten

- Iedereen heeft een eigen kopie van een gedeelde reis. Wijzigingen van een ander komen niet vanzelf binnen.
- Het programma haalt geen wisselkoersen op.
- Wis je de browsergegevens, dan ben je de reizen kwijt. Bewaar belangrijke reizen ook als reisbestand.
- Hoogstens 20 reizigers per reis.
- Getest in Chromium, op telefoon- en computerformaat. Niet getest in Firefox en Safari of op een echte telefoon. Het venster waarmee een update het bestand vervangt, is in de test nagemaakt.

## Voor ontwikkelaars

Het is JavaScript in de browser, omdat het zonder installatie op elke telefoon en computer in de groep moet werken. Er zijn geen dependencies. `calc.js` bevat het rekenwerk, `app.js` de interface, `text.js` de teksten, `example.js` het verzonnen voorbeeld en `sw.js` het werken zonder internet. `kit.js` en `kit-text.js` zijn in elke tool uit [tool-starter](https://github.com/svgbml/tool-starter) hetzelfde; `build.js` is aangepast voor het lettertype.

```
node --test             # tests
node build.js           # maakt dist/Trip-Costs.html
node look.js            # maakt schermafbeeldingen (heeft Playwright nodig)
node check-browser.js   # gebruikt het programma en de updates in een echte browser (heeft Playwright nodig)
```

Nieuwe versie uitbrengen: verhoog `version` in `tool.js`, zet het op `main` en start bij *Actions* de workflow *Release*. De website is dan meteen bij; de release is voor het losse bestand. De updater werkt alleen als de repository openbaar is.

Lettertype: [Cabin](https://github.com/impallari/Cabin), SIL Open Font License (`cabin-license.txt`).
