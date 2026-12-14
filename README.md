# ShiftMaster

Nederlandstalige Discord shiftbot met een vast knoppenpaneel, apart meldingenkanaal, privéstatistieken en levenslange ranglijst.

## Vereist
- Node.js 20+
- Discord-botapplicatie met de scopes `bot` en `applications.commands`
- PostgreSQL-database

## Installeren
1. Maak een Discord-app aan via https://discord.com/developers/applications en voeg een bot toe.
2. Nodig de bot uit op je server met de scopes `bot` en `applications.commands`. Geef minimaal permissies voor berichten sturen, embeds en applicatiecommando's.
3. Maak een PostgreSQL-database aan.
4. Stel de variabelen uit `.env.example` in bij je hostingprovider. Gebruik nooit een echt bot-token in GitHub.
5. Voer `npm install` uit.
6. Voer `npm run deploy` uit om de slashcommando's op je server te registreren.
7. Start met `npm start`.

## Commando's
- `/shiftpaneel` — beheerder plaatst het knoppenpaneel in het huidige kanaal.
- `/shiftkanalen meldingen:#kanaal` — beheerder kiest het aparte logkanaal.
- `/pauzelimiet aantal:3` — maximumaantal pauzes per shift; 0 betekent onbeperkt.
- `/ranglijst` — levenslange ranglijst.
- `/shiftstatus` — overzicht van actieve shifts.

Het paneel bevat Start shift, Pauze starten, Pauze beëindigen, Stop shift en Mijn statistieken. De statistiekenknop antwoordt privé. Pauzetijd telt niet mee als gewerkte tijd. De gegevens worden in PostgreSQL bewaard.

## Hosting
Je kunt de worker hosten op een Node.js-host die achtergrondprocessen ondersteunt. Stel alle vier omgevingsvariabelen uit `.env.example` in. Een gratis hostingplan kan slaapstand-, gebruiks- of uptimebeperkingen hebben; 24/7 werking is daarmee niet gegarandeerd.

## Veiligheid
Commit nooit `.env` of bot-tokens. Bewaar tokens uitsluitend als geheime omgevingsvariabelen bij de hostingprovider.
