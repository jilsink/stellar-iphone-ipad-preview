# Live View

Bekijk het scherm van je iPhone of iPad live via USB in Stellar Studio. Vereist macOS 14 of hoger en een USB-datakabel.

Uitgegeven door Arjen Jilsink.

## Installeren

- **Via Stellar:** zoek **Live View** bij **Extensies** en klik op **Installeren** zodra de extensie daar beschikbaar is.
- **Via GitHub:** download de repo als ZIP en pak die uit. Kies in Stellar via ⌘P **Extensie koppelen uit map** en selecteer de uitgepakte map.

## Gebruiken

1. Kies via ⌘P **Live View openen**.
2. Sluit je iPhone of iPad via USB aan en ontgrendel het toestel. Tik op **Vertrouw** als die melding verschijnt.
3. Klik op je toestel in **Live Views** en geef macOS toegang tot video als daarom wordt gevraagd.

Klik op **Stop** om het live beeld te beëindigen.

## Privacy en toegang

macOS vraagt om videotoegang zodat Live View het aangesloten toestel als videobron kan gebruiken. Het schermbeeld gaat via een lokale verbinding op je Mac naar het paneel. Live View bewaart geen opnames en stuurt geen beeld naar een externe server. De extensie onthoudt lokaal de naam en het ID van eerder aangesloten toestellen, zodat je ze opnieuw kunt kiezen.

## Nieuw in 0.1.1

Live Views gebruikt vanaf Stellar Studio 2.0.15 de ingebouwde iPhone- en iPad-randen. De rand draait mee met het beeld en behoudt dezelfde verhoudingen als je de beeldkwaliteit wijzigt.

## Nieuw in 0.1.0

Via het tandwiel in **Live Views** kun je nu de maximale beeldsnelheid (15, 30 of 60 fps), de beeldkwaliteit en de beeldstand kiezen. Je kunt het beeld automatisch laten meedraaien of vastzetten op staand of liggend. Handmatige draaiknoppen zijn optioneel. Onder het tandwiel vind je ook de FAQ en hulp bij verbindingsproblemen.

## Hoe Live View ontstond

Live View begon met een vraag over de Device Hub in Stellar Xcode. Daar kon je apps op een fysieke iPhone starten, terwijl de live preview beschikbaar was voor simulators. Een eerste proef liet zien dat een aangesloten iPhone via USB live beeld kon leveren. Die proef groeide uit tot een zelfstandige extensie met een eigen paneel, toesteltegels en automatisch herstel wanneer je hetzelfde toestel opnieuw aansluit.
