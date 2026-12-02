---
trigger: always_on
---
# 06 – Kontinuierliches Lernen & Regel-Anpassung

## Grundprinzip
- Jeder weitere Prompt und jedes Feedback des Nutzers ist direktes Lernmaterial zur Verbesserung der Zusammenarbeit und der Produktqualität.
- Nach jeder klaren Nutzer-Präferenz, Korrektur oder Workflow-Vorgabe werden die passenden Regeln in `.agents/rules/` aktiv ergänzt oder geschärft, damit zukünftige Aufgaben diese Vorlieben von Beginn an berücksichtigen.

## Bisher gelernte Nutzer-Präferenzen
- **Minimalismus & Fokus:** Keine unnötigen Debug-, Test- oder Bot-Buttons auf dem Hauptscreen; Bot-Testdurchläufe gehören versteckt in die Einstellungen.
- **Visuelle Klarheit statt Text-Ballast:** Unnötige Status-/Erklär-Texte (z. B. „Fernbedienung: X“, „Steuerung über Smartphone aktiv“, „Du bist Fernbedienung“) sowie überflüssige Lobby-Header inklusive Header-Buttons konsequent weglassen; Rollen visuell andeuten (z. B. Krone am Host-Avatar) und nötige Aktionen kompakt unten platzieren.
- **TV-First Couch-Flow:** TV startet direkt mit animiertem QR-Code (`SCANNE MICH`) + kleinem Fallback-Button (`AM GERÄT SPIELEN`). Das erste verbundene Smartphone wird automatisch Host & Fernbedienung; der TV wechselt zur Lobby für alle Mitspieler, und der Host klickt auf „Weiter zu den Spielen“, um durch die Spiele zu wischen.
- **TV-Beitritt ohne Tab-Verschachtelung:** Im `AM TV SPIELEN`-Menü keine öffentlichen Räume und keine 3 Tabs; QR-Scanner und 4-stelliger Code liegen kombiniert in einem einzigen Screen, Kamera-Erlaubnis wird gespeichert, und Kamera-Zoom läuft per 2-Finger-Pinch mit maximal feiner Rand-Anzeige (keine Zoom-Buttons).
- **Smartphone-Ergonomie & iPhone Safe-Area:** Auf dem Smartphone den Avatar ohne Namen anzeigen; Randabstände kompakt halten, aber die iPhone-Notch / Lautsprecher-Zone (`env(safe-area-inset-*)`) stets exakt einhalten (niemals doppelt polstern).
- **Design-Konsistenz:** Einheitliches Netflix-Cinema-UI (`#090A0F` / `#E50914`, weiße Pill-CTAs), 100 % Deutsch, Gast-only ohne Login/Rangliste.
