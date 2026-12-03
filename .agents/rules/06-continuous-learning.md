---
trigger: always_on
---
# 06 – Kontinuierliches Lernen & Regel-Anpassung

## Grundprinzip
- Jeder weitere Prompt und jedes Feedback des Nutzers ist direktes Lernmaterial zur Verbesserung der Zusammenarbeit und der Produktqualität.
- Nach jeder klaren Nutzer-Präferenz, Korrektur oder Workflow-Vorgabe werden die passenden Regeln in `.agents/rules/` aktiv ergänzt oder geschärft, damit zukünftige Aufgaben diese Vorlieben von Beginn an berücksichtigen.

## Bisher gelernte Nutzer-Präferenzen
- **Minimalismus & Fokus:** Keine unnötigen Debug-, Test- oder Bot-Buttons auf dem Hauptscreen; Bot-Testdurchläufe gehören versteckt in die Einstellungen.
- **Visuelle Klarheit statt Text-Ballast & keine Doppelspurigkeiten:** Unnötige Status-/Erklär-Texte (z. B. „Fernbedienung: X“, „Steuerung über Smartphone aktiv“, „Du bist Fernbedienung“), plötzlich aufpoppende Status-Meldungen/Overlays (z. B. Lobby-Verbindungs- oder Spielwechsel-Hinweise) sowie überflüssige Lobby-Header inklusive Header-Buttons konsequent weglassen; Rollen und Zustände rein visuell andeuten ohne doppelte Beschriftung (z. B. Host nur über rote Krone am Avatar ohne zusätzliches `HOST`-Badge, Bereit-Status nur über grünen Haken/Glow ohne zusätzliches `BEREIT`-Badge).
- **Schlanke Lobby ohne unnötige Umschalter:** Keine Öffentlich/Privat-Sichtbarkeitsfunktion, kein `SPIEL WECHSELN`-Button und kein `+ BOT`-Button direkt im Lobby-Footer (Spielwechsel über Spielemenü, `+ BOT` in den Lobby-Optionen versteckt). Auf dem Smartphone beim `OPTIONEN`-Button nur das Icon anzeigen. Wenn man bereits in einer Lobby ist, das `AM TV SPIELEN`-Banner im Spielemenü ausblenden.
- **TV-First Couch-Flow & Cinematic 3D Boot-Intro:** Seitenaufruf auf allen Geräten startet mit der 5-Phasen-Gaming-Intro-Animation (Cyberpunk + Cinematic 3D-Würfel + dezenter Digital-Glitch + Fragment-PB-Logo + Web-Audio-Sounddesign, **keine** generischen Ladebalken oder Software-Loading-Screens). Auf dem TV hält das Intro in Phase 4 nahtlos, bis der QR-Code (`SCANNE MICH`) vollständig geladen ist, ohne dass dazwischen die Spielauswahl aufblitzt; erst nach dem QR-Pairing bzw. `AM GERÄT SPIELEN` folgt die Spielauswahl. Das erste verbundene Smartphone wird automatisch Host & Fernbedienung; der TV wechselt zur Lobby für alle Mitspieler, und der Host klickt auf „Weiter zu den Spielen“, um durch die Spiele zu wischen.
- **TV-Beitritt ohne Tab-Verschachtelung:** Im `AM TV SPIELEN`-Menü keine öffentlichen Räume und keine 3 Tabs; QR-Scanner und 4-stelliger Code liegen kombiniert in einem einzigen Screen, Kamera-Erlaubnis wird gespeichert, und Kamera-Zoom läuft per 2-Finger-Pinch mit maximal feiner Rand-Anzeige (keine Zoom-Buttons).
- **Smartphone-Ergonomie & Open Design:** Auf dem Smartphone den Avatar ohne Namen anzeigen; die Navigationsleiste im Spielemenü oben belassen; in der Smartphone-Lobby den verfügbaren Platz im Open-Design mit großzügigem Freiraum nutzen und den Spieltitel mittig ganz oben positionieren; Randabstände kompakt halten, aber die iPhone-Notch / Lautsprecher-Zone (`env(safe-area-inset-*)`) stets exakt einhalten (niemals doppelt polstern).
- **Design-Konsistenz:** Einheitliches Netflix-Cinema-UI (`#090A0F` / `#E50914`, weiße Pill-CTAs), 100 % Deutsch, Gast-only ohne Login/Rangliste.
