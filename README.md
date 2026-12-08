# OntwerpPrikkel

OntwerpPrikkel is een Next.js MVP die Nederlandstalige ontwerpuitdagingen genereert voor O&O/Technasium en techniekonderwijs.

## Scripts

```bash
npm run dev
npm run format
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```

## MVP-functionaliteit

- Filterbalk met Type, Richting, Randvoorwaarde, Slotjes wissen, Reset filters, Nieuwe uitdaging, Maak beter, Kopieer, Bewaar.
- Grote ontwerpzin met lock- en refresh-controls per segment.
- Werkvormrail rechts op desktop, onder de zin op kleinere schermen.
- Werkvormpicker met categorieën en compacte werkvormkaart.
- Opslaan, hergebruiken, kopiëren en verwijderen van ideeën via localStorage (`ontwerpprikkel.savedIdeas.v5`).
- Clipboard-fallback en toastmeldingen.

## Deployment

OntwerpPrikkel wordt gedeployed via Vercel Hobby.

- Pull requests krijgen een Vercel Preview Deployment.
- Merges naar `main` deployen naar productie.
- GitHub Actions draaien format, lint, typecheck, unit tests en build.
- E2E tests draaien in GitHub Actions op pull requests en `workflow_dispatch`.
- Het domein blijft bij TransIP; DNS verwijst naar Vercel.

## PWA-installatie en offline gebruik

OntwerpPrikkel is in fase 1 PWA-ready gemaakt met een App Router manifest,
app-iconen en installable metadata. De app kan daardoor door Chrome en Edge als
installeerbare app worden herkend wanneer hij via HTTPS of `localhost` draait.

Fase 2 voegt offline ondersteuning toe met een eenvoudige service worker in
`public/sw.js`. Na minimaal één online bezoek cachet de app de startpagina,
het manifest, de PWA-iconen en benodigde Next/static assets. Daardoor kan
OntwerpPrikkel offline opnieuw openen en blijft de generator client-side
bruikbaar. Opgeslagen ideeën blijven via de bestaande localStorage-opslag
werken.

Er zijn bewust geen push notifications, background sync of externe PWA-library
toegevoegd.

Handmatig controleren:

```bash
npm run lint
npm run typecheck
npm run build
npm run start
```

- Open de productiebuild in Chrome of Edge terwijl je online bent.
- Controleer DevTools -> Application -> Manifest.
- Controleer DevTools -> Application -> Service Workers: `/sw.js` is actief.
- Controleer DevTools -> Application -> Cache Storage: `ontwerpprikkel-app-v2` is gevuld.
- Zet DevTools -> Network op Offline en herlaad de pagina.
- Controleer dat OntwerpPrikkel opent, Nieuwe uitdaging werkt en opgeslagen ideeën beschikbaar blijven.
- Installeer de app via de browser wanneer de install prompt beschikbaar is.

## Branch protection advies (`main`)

- Pull request verplicht vóór merge.
- Required status checks:
  - `Quality checks`
  - `E2E tests` (alleen required maken als stabiel/snel)
  - `Dependency review`
  - `Analyze JavaScript/TypeScript`
- Direct pushen naar `main` blokkeren.
- Squash merge gebruiken.
- Branch verwijderen na merge.
- Conversation resolution verplicht (indien beschikbaar).
- Require branches to be up to date before merging (indien werkbaar).

## Genereren in de klas

Bij openen, herladen en **Reset filters** begint de app met Product, Alle richtingen, Alle randvoorwaarden en Prikkelend. De zin bevat een productvorm, doelgroep en probleem. **Context** voegt een plaats of situatie toe. **Beperking** toont een afzonderlijke randvoorwaarde en activeert het bijbehorende filter. Met de checkbox verwijder je hetzelfde onderdeel weer. Ontgrendel een vastgezet onderdeel eerst. Bij een onmogelijke wijziging blijven de vorige uitdaging, werkvorm en checkboxstatus behouden.

**Nieuwe uitdaging** past de gekozen filters toe. Met ↻ naast een woord ververs je alleen dat onderdeel. Open een bewaard idee om ook de oorspronkelijke context, beperking, filters en werkvorm terug te halen. Bij oudere ideeën leidt de app de twee vinkjes af uit de opgeslagen onderdelen.

## Selectie en woordenlijsten

De catalogus bevat 285 productvormen (220 voor het type Product), 81 doelgroepen, 100 problemen, 60 contexten en 41 beperkingen. Richting, opdrachttype, actieve randvoorwaardemodus, technische compatibiliteit en slotjes bepalen samen de geldige combinaties. Een expliciete combinatie van filters kan een lege lijst opleveren.

Per segment houdt de pagina bij hoe vaak en wanneer elk getoond ID verscheen. Eerst komen de minst gebruikte geldige items aan de beurt. Zo werkt een vaste lijst als een shuffle bag. Bij een individuele verversing valt het huidige item af. Eerder getoonde kandidaten van gelijke frequentie krijgen een lichte voorkeur naarmate hun laatste beurt langer geleden is. Ongewijzigde segmenten tellen niet opnieuw mee. Wisselen van filters, werkvorm of uitdaging wist deze geschiedenis niet. Herladen begint een nieuwe sessie.

Bij een losse verversing weegt de generator **alle** geldige alternatieven. Voor een volledige uitdaging groepeert hij de toegestane productvormen en contexten per beperking. Hij trekt maximaal 32 verschillende combinaties uit de voorkeursgroepen in een gewone sessie, via hun index. De generator onthoudt de laatste tien verschillende signatures en kan bij uitputting opnieuw trekken uit de volledige geldige groepen. Daardoor blijven kleine pools bruikbaar, ook wanneer alle combinaties al eens getoond zijn.

De semantische score ligt tussen 0 en 1. Product–probleem telt driemaal, doelgroep–probleem en probleem–context tweemaal, product–doelgroep en product–context eenmaal. Per relatie delen we tweemaal het aantal gedeelde tags door het totale aantal tags op beide items (Sørensen–Dice). Relaties met ontbrekende metadata vervallen. Zonder bekende relaties is de score nul. Beperkingen doen mee via de compatibiliteitsregels.

| Verrassing | Gewicht bij score s | Effect binnen de beschikbare kandidaten                |
| ---------- | ------------------- | ------------------------------------------------------ |
| Logisch    | `0.02 + 16 × s²`    | Sterke voorkeur voor verwante begrippen                |
| Prikkelend | `0.7 + 2 × s`       | Lichte voorkeur, ook ruimte voor onverwachte verbanden |
| Gek        | `1`                 | Uniform semantisch gewicht                             |

### Een entry toevoegen

Voeg doelgroepen, problemen, contexten en beperkingen toe in `src/data/expandedCatalog.ts`. Gebruik een stabiel uniek ID, een korte Nederlandse formulering en inhoudelijk passende richtingen uit `directions.ts`. Geef een context een volledige voorzetselgroep en lees een probleem hardop tussen “om” en “aan te pakken”. Productvormen staan in `generatorData.ts` en `protobotProductForms.ts`. Hun opdrachttypen en randvoorwaardemodi bepalen waarvoor ze beschikbaar zijn.

Kies voor elk gescoord item enkele concrete semantische tags uit `semanticTags.ts`, bijvoorbeeld `water`, `storage` of `learning`. Protobot gebruikt een expliciete mapping per slug. Voeg voor een nieuw soort beperking een modus toe in `src/types/generator.ts`, een Nederlands filterlabel in `constraints.ts` en de modus bij passende productvormen. Behandel een creatieve moeilijkheid als ontwerpopdracht. Voeg alleen een harde uitsluiting toe voor een daadwerkelijke incompatibiliteit. Bewaar bestaande IDs. De catalogustests controleren onder meer de dekking voor alle 60 combinaties van richting en type.

### Lokale simulatie

De gecombineerde release is lokaal gevalideerd met Node 22. Installeer de vastgelegde dependencies met `npm ci`. Start de app met `npm run dev`. Voor de browsertests is `npx playwright install --with-deps chromium` nodig.

```bash
npm run simulate
SIMULATION_JSON=/tmp/ontwerpprikkel.json npm run simulate
```

De vaste seed is 20261208. De simulatie meet per niveau 1.000 volledige uitdagingen met drie en met vijf onderdelen, twee scenario’s met slotjes en 100 losse verversingen per segment. Het JSON-bestand bevat ook tellingen per ID, directe en voortijdige herhalingen, herhaalafstanden, scorehistogrammen, fouten, filter- en slotjesschendingen, tijden, gewichtsvergelijking en de verdeling per richting en type. Tijden variëren per machine. Voor een vergelijking met de uitgangsversie in Bash:

```bash
baseline=$(mktemp -d)
git archive fbff3b7 src | tar -x -C "$baseline"
BASELINE_SRC="$baseline/src" SIMULATION_JSON=/tmp/ontwerpprikkel-oud.json npm run simulate
```

## Wijzigingslog

### 8 december 2026

Context en beperking zijn optioneel en afzonderlijk te wijzigen. Beide regels delen hun typografie. De woordenlijsten en de twaalf richtingen hebben meer dekking. Gerichte verversing gebruikt de volledige geldige lijst, met sessiegeschiedenis en gewogen verrassing. De service worker gebruikt cache v2.

Next.js en de ontwikkeltooling zijn bijgewerkt. Alle 17 eerdere npm-auditbevindingen zijn opgelost. De geïnstalleerde PWA kan het manifest ook bij offline opstarten uit de cache lezen.
