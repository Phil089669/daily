# Bildquellen der Sport-Übungen

Fotos stammen aus der [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense, gemeinfrei). Sie sind als WebP nach `public/exercises/<key>-0.webp` (Start) und `<key>-1.webp` (Ende) kopiert, werden mit der App ausgeliefert, vom Service Worker vorgeladen und nie von fremden Seiten geladen.

Wo kein Eintrag wirklich passt, zeigt die App eine eigene animierte Strichfigur (`src/features/sport/figures.ts`). Dieselbe Tabelle steht in der App unter Sport → Übungen → „Woher die Bilder kommen“ (Quelle: `src/features/sport/media.ts`).

## Fotos

| Übung | Eintrag in free-exercise-db | Passt, weil |
| --- | --- | --- |
| Bulgarian Split Squat | `Split_Squat_with_Dumbbells` | Hinterer Fuß erhöht, zwei Kurzhanteln: passt genau. |
| Einbeiniges rumänisches Kreuzheben | `Kettlebell_One-Legged_Deadlift` | Zeigt eine Kettlebell statt einer Kurzhantel; die Bewegung ist gleich. |
| Hängendes Knieheben | `Hanging_Leg_Raise` | Die Bilder zeigen gebeugte Knie, also Knieheben. |
| Squat Jumps | `Freehand_Jump_Squat` | Passt genau. |
| Standweitsprung | `Standing_Long_Jump` | Passt genau. |
| Wechselsprünge | `Scissors_Jump` | Passt genau. |

## Eigene Zeichnungen

| Übung | Warum kein Foto |
| --- | --- |
| Einbeiniges Wadenheben auf Stufe | In der Datenbank nur beidbeinig (`Standing_Dumbbell_Calf_Raise`) oder auf einer Hantel stehend. |
| Wadenheben im Sitzen | Der nächste Eintrag (`Dumbbell_Seated_One-Leg_Calf_Raise`) ist einbeinig mit einer Hantel; geplant sind beide Beine. |
| Einbeiniger Hip Thrust | In der Datenbank nur mit Langhantel (`Barbell_Hip_Thrust`) oder am Boden (`Single_Leg_Glute_Bridge`). |
| Pogo Jumps | Kein Eintrag. |
| Einbeinige Seit-Hops | Der nächste Eintrag (`Single-Leg_Lateral_Hop`) springt über Hütchen statt über eine Linie. |
| Zehengang | Kein Eintrag. |
| Fersengang | Kein Eintrag. |
| Short Foot | Kein Eintrag; die App zeigt eine Nahaufnahme des Fußgewölbes. |
| Couch Stretch | Die nächsten Einträge (z. B. `Kneeling_Hip_Flexor`) sind kniend ohne Sofa und ohne Fuß an der Lehne. |
| A-Skips | Der nächste Eintrag (`Fast_Skipping`) ist ein schneller Hopserlauf ohne hohes Knie. |
| B-Skips | Kein Eintrag. |
| Sprint | Kein Eintrag; `Wind_Sprints` ist Knieheben an der Klimmzugstange. |

„Video ansehen“ öffnet nur eine YouTube-Suche nach „<Übungsname> richtige Ausführung“; es wird nichts eingebettet.

## Quant Lab

`public/quant/bg.webp` und `public/quant/bg-portrait.webp` (Ausschnitt): Jacques-Louis David, „Les Sabines“
(Der Raub der Sabinerinnen), 1799, Louvre INV 3691. Gemeinfrei. Quelle: Wikimedia Commons,
„File:The Intervention of the Sabine Women - David (Louvre INV 3691).jpg“, verkleinert und als WebP gespeichert.
