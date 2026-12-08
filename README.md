# iPhone & iPad Preview

Stellar-extensie voor macOS 14 en hoger. Bekijk het scherm van een via USB aangesloten iPhone of iPad in een paneel. De preview bewaart geen opnames en stuurt geen beeld naar een externe server. Het paneel ontvangt de beelden via een lokale verbinding op de Mac.

## Gebruiken

Koppel deze map als extensie aan Stellar Studio. Open **iPhone & iPad Preview openen** met ⌘P, sluit je iPhone of iPad via USB aan en klik op de naam. Ontgrendel zo nodig het toestel en bevestig **Vertrouw** als die melding verschijnt. Sta videotoegang toe als macOS daarom vraagt.

Het paneel past het beeldformaat aan wanneer je toestel tussen staand en liggend beeld wisselt. Met de draaiknoppen kun je het beeld ook handmatig draaien.

Bij een weggevallen verbinding wacht het paneel op hetzelfde toestel. **Stop** of het sluiten van het paneel beëindigt de capture.

## Ontwikkelen

De meegeleverde helper ondersteunt Apple silicon en Intel. Voor gebruik is geen Xcode nodig. Voor het opnieuw bouwen van de helper zijn de macOS SDK en de Swift-toolchain nodig.

```sh
./scripts/build-helper.sh
node --test
```

De helper gebruikt CoreMediaIO om bekabelde schermbronnen te vinden en AVFoundation om videoframes te ontvangen. De extensie levert de frames als MJPEG aan het paneel.
