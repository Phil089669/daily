/**
 * Runde 42: Leitfaden je Thema für die öffentlichen Lernseiten.
 *
 * Die Themen selbst und alle Beispielaufgaben stammen ausschließlich aus dem
 * Übungsbestand (src/data/uebungen/*.json). Diese Datei ergänzt je Thema nur
 * zwei kurze Texte: was man können muss und welche Fehler typisch sind.
 * Schlüssel sind Fach, Klasse und der exakte Thementitel aus dem Bestand.
 * server/tests/round42.test.mjs prüft, dass es keine Lücke und keinen
 * erfundenen Themenschlüssel gibt.
 */
export const LEARNING_SITE_ORIGIN = 'https://phil089669.github.io';
export const LEARNING_SITE_BASE = '/daily/';
export const LEARNING_PAGES_UPDATED = '2026-12-26';

export const TOPIC_GUIDES = {
  mathematik: {
    5: {
      Grundrechenarten: {
        kann: 'Die vier Grundrechenarten sicher rechnen und die Reihenfolge beachten: Klammern zuerst, dann Punkt- vor Strichrechnung.',
        fehler: 'Punkt- und Strichrechnung werden von links nach rechts gerechnet, obwohl Punktrechnung vorgeht. Klammern werden zu spät beachtet.',
      },
      'Brüche und Dezimalzahlen': {
        kann: 'Brüche vergleichen, in Dezimalzahlen umwandeln und einfache Bruchteile von Größen berechnen.',
        fehler: 'Zähler und Nenner werden einzeln addiert. Brüche werden erst gleichnamig gemacht und dann addiert.',
      },
      'Größen und Einheiten': {
        kann: 'Längen, Massen und Zeiten in kleinere oder größere Einheiten umrechnen.',
        fehler: 'Beim Umrechnen wird mit 100 statt mit 10 oder 1000 multipliziert. Die Einheit wird beim Ergebnis vergessen.',
      },
      'Rechtecke und Flächen': {
        kann: 'Flächeninhalt und Umfang von Rechtecken berechnen und die passende Formel wählen.',
        fehler: 'Umfang und Flächeninhalt werden verwechselt. Der Umfang wird in cm² angegeben statt in cm.',
      },
      Textaufgaben: {
        kann: 'Aus einer Textaufgabe die Rechenart herausfinden und die Lösung mit Einheit aufschreiben.',
        fehler: 'Die Frage der Aufgabe wird nicht gelesen. Zwischenergebnisse werden ohne Einheit weiterverwendet.',
      },
    },
    6: {
      'Brüche und Dezimalzahlen': {
        kann: 'Brüche erweitern und kürzen, Brüche addieren und in Dezimalzahlen umwandeln.',
        fehler: 'Beim Kürzen oder Erweitern wird nur der Zähler oder nur der Nenner verändert. Der gemeinsame Nenner wird falsch gewählt.',
      },
      'Prozente und Verhältnisse': {
        kann: 'Prozentsätze als Bruch oder Dezimalzahl schreiben, Verhältnisse teilen und Prozentwerte ausrechnen.',
        fehler: 'Prozent werden mit dem Grundwert verwechselt. Bei Verhältnissen wird die Gesamtzahl nicht auf die Teile verteilt.',
      },
      'Ganze Zahlen und Koordinaten': {
        kann: 'Mit negativen Zahlen rechnen und Punkte im Koordinatensystem ablesen und eintragen.',
        fehler: 'Vorzeichen werden beim Rechnen übersehen. Die Reihenfolge von x- und y-Achse wird vertauscht.',
      },
      'Winkel und Flächen': {
        kann: 'Winkel messen und zeichnen, Winkelgrößen berechnen sowie Flächen von Dreiecken und Rechtecken bestimmen.',
        fehler: 'Spitzer und stumpfer Winkel werden verwechselt. Bei der Dreiecksfläche wird die Höhe nicht senkrecht zur Grundseite gewählt.',
      },
      Textaufgaben: {
        kann: 'Mehrschrittige Alltagsaufgaben lösen: Einheiten beachten, Zwischenschritte aufschreiben und das Ergebnis prüfen.',
        fehler: 'Die Aufgabenstellung wird nur überflogen, sodass eine Angabe fehlt. Geldbeträge werden ohne Nachkommastellen gerundet.',
      },
    },
    7: {
      'Rationale Zahlen': {
        kann: 'Mit negativen Brüchen und Dezimalzahlen addieren, subtrahieren, multiplizieren und dividieren.',
        fehler: 'Minus mal minus wird als minus gerechnet. Beim Subtrahieren einer negativen Zahl wird das Vorzeichen nicht umgedreht.',
      },
      'Terme und Gleichungen': {
        kann: 'Terme zusammenfassen, Klammern auflösen und Gleichungen durch Umformen lösen.',
        fehler: 'Beim Auflösen einer Klammer wird das Minus davor nicht auf alle Glieder angewendet. Die Probe fehlt.',
      },
      'Proportionalität und Prozentrechnung': {
        kann: 'Proportionale Zuordnungen erkennen, mit dem Dreisatz rechnen und Grundwert, Prozentwert und Prozentsatz bestimmen.',
        fehler: 'Beim Dreisatz wird von einem falschen Ausgangswert gerechnet. Prozentangaben werden mit dem falschen Grundwert verrechnet.',
      },
      'Dreiecke und Winkel': {
        kann: 'Die Winkelsumme im Dreieck nutzen und Dreiecke nach Seiten und Winkeln unterscheiden.',
        fehler: 'Die Winkelsumme von 180° wird nicht angewendet. Die längste Seite wird nicht dem größten Winkel zugeordnet.',
      },
      Textaufgaben: {
        kann: 'Sachaufgaben in Gleichungen oder Rechenwege übersetzen und die Lösung auf Plausibilität prüfen.',
        fehler: 'Die gesuchte Größe wird mit einer Zwischengröße verwechselt. Die Antwort wird ohne Einheit notiert.',
      },
    },
    8: {
      'Terme und binomische Formeln': {
        kann: 'Die binomischen Formeln anwenden, Terme ausmultiplizieren und zusammenfassen.',
        fehler: 'Beim Quadrieren einer Summe wird das Kreuzglied 2ab vergessen. Die Vorzeichen in der zweiten binomischen Formel werden falsch gesetzt.',
      },
      'Lineare Funktionen und Gleichungen': {
        kann: 'Geraden der Form y = m · x + b zeichnen, Steigung und y-Achsenabschnitt ablesen und Gleichungen lösen.',
        fehler: 'Steigung und y-Achsenabschnitt werden vertauscht. Beim Lösen einer Gleichung wird eine Seite nicht mit derselben Zahl verändert.',
      },
      Wahrscheinlichkeit: {
        kann: 'Einfache Zufallsexperimente beschreiben und Wahrscheinlichkeiten als Bruch, Dezimalzahl oder Prozent angeben.',
        fehler: 'Günstige und mögliche Fälle werden vertauscht. Die Wahrscheinlichkeiten eines Experiments werden nicht auf 1 geprüft.',
      },
      'Flächen und Körper': {
        kann: 'Fläche und Umfang ebener Figuren sowie Volumen und Oberfläche von Quadern und Zylindern berechnen.',
        fehler: 'Flächen- und Volumenformeln werden verwechselt. Einheiten werden nicht in die passende Größe umgerechnet.',
      },
      Textaufgaben: {
        kann: 'Mehrschrittige Aufgaben zu Prozenten, Flächen und Gleichungen strukturiert lösen.',
        fehler: 'Zwischenschritte werden nicht notiert, dadurch entstehen Rechenfehler. Das Ergebnis wird nicht auf Plausibilität geprüft.',
      },
    },
    9: {
      'Lineare Gleichungen': {
        kann: 'Lineare Gleichungen mit Klammern und Brüchen schrittweise lösen und die Probe machen.',
        fehler: 'Beim Multiplizieren mit dem Hauptnenner wird eine Seite nicht vollständig multipliziert. Das Vorzeichen vor der Klammer wird nicht auf alle Glieder verteilt.',
      },
      'Quadratische Funktionen': {
        kann: 'Parabeln an der Scheitelpunktform erkennen sowie Scheitelpunkt und Nullstellen berechnen.',
        fehler: 'Beim Wurzelziehen wird nur die positive Lösung beachtet. In der p-q-Formel bekommt p das falsche Vorzeichen.',
      },
      'Satz des Pythagoras': {
        kann: 'a² + b² = c² im rechtwinkligen Dreieck anwenden und fehlende Seiten berechnen.',
        fehler: 'Die Hypotenuse wird nicht als längste Seite erkannt. Die Gleichung wird falsch umgestellt, bevor die Wurzel gezogen wird.',
      },
      'Prozent- und Zinsrechnung': {
        kann: 'Prozentwert, Grundwert, Prozentsatz sowie Zinsen und Kapital berechnen.',
        fehler: 'Prozent und Zinsen werden ohne Bezugsgröße addiert. Bei Rabatt wird der Prozentwert vom falschen Grundwert abgezogen.',
      },
      Wahrscheinlichkeit: {
        kann: 'Mit Laplace-Formel, Baumdiagramm und Gegenereignis Wahrscheinlichkeiten berechnen.',
        fehler: 'Die Pfadregeln werden vertauscht (multiplizieren und addieren). Das Gegenereignis wird nicht als 1 − P genutzt.',
      },
      'Lineare Funktionen': {
        kann: 'Steigung aus zwei Punkten berechnen, Nullstellen bestimmen und Geraden beschreiben.',
        fehler: 'Beim Steigungsdreieck werden Zähler und Nenner vertauscht. Die Nullstelle wird mit dem y-Achsenabschnitt verwechselt.',
      },
    },
    10: {
      'Lineare Gleichungen': {
        kann: 'Lineare Gleichungen mit Klammern und Brüchen lösen und die Probe einsetzen.',
        fehler: 'Beim Auflösen von Klammern mit Minus davor werden Vorzeichen nicht umgedreht. Brüche werden ohne gemeinsamen Hauptnenner addiert.',
      },
      'Quadratische Funktionen': {
        kann: 'Den Scheitelpunkt aus der Scheitelpunktform ablesen, Nullstellen mit der p-q-Formel berechnen und Textaufgaben mit quadratischen Gleichungen lösen.',
        fehler: 'Das Quadrieren einer binomischen Formel wird vergessen. Bei der p-q-Formel wird unter der Wurzel ein falsches Vorzeichen gesetzt.',
      },
      'Satz des Pythagoras': {
        kann: 'Fehlende Seiten im rechtwinkligen Dreieck berechnen und den Satz für Flächen und Alltagsaufgaben nutzen.',
        fehler: 'Die Hypotenuse wird nicht von den Katheten unterschieden. Beim Umstellen der Formel wird aus Plus ein Minus mit falschem Bezug.',
      },
      'Prozent- und Zinsrechnung': {
        kann: 'Rabatt, Grundwert, Zinsen und Zinseszins berechnen.',
        fehler: 'Bei Zinseszins werden die Zinsen nur vom Startkapital berechnet. Beim Rabatt wird der reduzierte Preis als Grundwert genommen.',
      },
      Wahrscheinlichkeit: {
        kann: 'Wahrscheinlichkeiten bei mehrstufigen Zufallsexperimenten mit und ohne Zurücklegen berechnen.',
        fehler: 'Beim Ziehen ohne Zurücklegen wird die Anzahl der Kugeln nicht verändert. Günstige und mögliche Ergebnisse werden nicht gleichmäßig gezählt.',
      },
      Trigonometrie: {
        kann: 'Sinus, Kosinus und Tangens in rechtwinkligen Dreiecken zur Berechnung von Seiten und Winkeln verwenden.',
        fehler: 'Gegenkathete und Ankathete werden vertauscht. Der Taschenrechner steht nicht auf Grad (DEG).',
      },
    },
    11: {
      Ableitungen: {
        kann: 'Potenz-, Faktor-, Summen- und Kettenregel anwenden und Ableitungen an einer Stelle berechnen.',
        fehler: 'Beim Ableiten wird der Exponent nicht um eins verringert. Die innere Ableitung der Kettenregel wird vergessen.',
      },
      'Analysis: Kurven und Extremstellen': {
        kann: 'Ableitungen nutzen, um Steigung, Extremstellen und Monotonie einer Funktion zu bestimmen.',
        fehler: 'Notwendige und hinreichende Bedingung werden verwechselt. Die Nullstelle der Ableitung wird als Extremstelle ausgegeben, ohne das Vorzeichen zu prüfen.',
      },
    },
    12: {
      Integralrechnung: {
        kann: 'Stammfunktionen bilden und bestimmte Integrale mit dem Hauptsatz berechnen.',
        fehler: 'Beim Integrieren wird der Exponent nicht um eins erhöht. Die obere und untere Grenze werden vertauscht eingesetzt oder nicht subtrahiert.',
      },
      Stochastik: {
        kann: 'Erwartungswert und Wahrscheinlichkeiten bei mehrstufigen Zufallsexperimenten berechnen.',
        fehler: 'Bei der Pfadregel werden Wahrscheinlichkeiten addiert statt multipliziert. Der Erwartungswert wird ohne Berücksichtigung der Wahrscheinlichkeiten gebildet.',
      },
    },
    13: {
      Vektoren: {
        kann: 'Mit Vektoren rechnen: Länge, Summe, Skalarprodukt und Abstand bestimmen.',
        fehler: 'Beim Skalarprodukt werden die Koordinaten nicht paarweise multipliziert und summiert. Die Länge wird ohne Quadratwurzel angegeben.',
      },
      'Analysis: Exponentialfunktionen': {
        kann: 'Exponentialfunktionen ableiten, Wachstum berechnen und Gleichungen mit e lösen.',
        fehler: 'Beim Ableiten von e^(kx) wird die Kettenregel mit dem Faktor k vergessen. Der Logarithmus wird falsch angewendet.',
      },
    },
  },
  deutsch: {
    5: {
      'Nomen und Verben': {
        kann: 'Nomen an Artikel und Großschreibung erkennen und Verben in der richtigen Form gebrauchen.',
        fehler: 'Nomen werden kleingeschrieben. Verbformen passen nicht zum Satz (wir gehen, er geht).',
      },
      'Adjektive und Wortfamilien': {
        kann: 'Adjektive steigern, Gegensätze bilden und Wörter einer Wortfamilie erkennen.',
        fehler: 'Adjektive werden mit dem Nomen verwechselt. Zur Wortfamilie werden Wörter gezählt, die nur ähnlich klingen.',
      },
      'Rechtschreibung: Groß und klein': {
        kann: 'Nomen, Satzanfänge und höfliche Anreden großschreiben sowie Verben und Adjektive kleinschreiben.',
        fehler: 'Verben werden am Satzanfang oder nach einem Artikel großgeschrieben. Nomen werden klein geschrieben.',
      },
      'Satzzeichen und Lesen': {
        kann: 'Satzarten erkennen und die passenden Satzzeichen Punkt, Fragezeichen und Ausrufezeichen setzen.',
        fehler: 'Fragen enden mit einem Punkt. Bei wörtlicher Rede fehlen die Anführungszeichen.',
      },
    },
    6: {
      Zeitformen: {
        kann: 'Präsens, Präteritum, Perfekt und Futur bilden und in Texten erkennen.',
        fehler: 'Beim Perfekt wird das falsche Hilfsverb genutzt oder das Partizip falsch gebildet.',
      },
      'Wortarten und Satzglieder': {
        kann: 'Wortarten bestimmen und Subjekt, Prädikat und Objekt in einfachen Sätzen erkennen.',
        fehler: 'Das Subjekt wird mit dem Prädikat verwechselt. Beim Dativobjekt wird nicht mit „Wem?“ gefragt.',
      },
      'Rechtschreibung: kurz oder lang': {
        kann: 'Die Schreibung von Vokalen (kurz oder lang) sowie typische Doppelkonsonanten und Dehnungen erkennen.',
        fehler: 'Nach einem kurzen Vokal wird kein Doppelkonsonant geschrieben. Dehnungen mit h werden vergessen.',
      },
      'Rechtschreibung und Zeichensetzung': {
        kann: 'Kommas in Aufzählungen und vor Nebensätzen setzen und Wörter richtig schreiben.',
        fehler: 'Vor „und“ in Aufzählungen wird ein Komma gesetzt oder das Komma vor „weil“ fehlt.',
      },
      'Wortschatz und Lesen': {
        kann: 'Wortbedeutungen aus dem Zusammenhang erschließen und kurze Texte verstehen.',
        fehler: 'Ein Wort wird ohne den Satzzusammenhang gedeutet. Fragen zum Text werden mit Vorwissen statt mit Textstellen beantwortet.',
      },
    },
    7: {
      'Sätze verbinden': {
        kann: 'Haupt- und Nebensätze mit Konjunktionen wie „weil“, „aber“ und „obwohl“ sinnvoll verbinden.',
        fehler: 'Nach einer Konjunktion wird die Wortstellung nicht angepasst. Konjunktionen werden mit Präpositionen verwechselt.',
      },
      'Aktiv und Passiv': {
        kann: 'Aktiv- und Passivsätze erkennen und das Passiv mit „werden“ + Partizip II bilden.',
        fehler: 'Im Passiv wird das Hilfsverb weggelassen. Das Subjekt des Aktivsatzes wird im Passivsatz nicht gestrichen oder zu „von“ verschoben.',
      },
      'Rechtschreibung: das oder dass': {
        kann: '„das“ als Artikel oder Relativpronomen von „dass“ als Konjunktion unterscheiden.',
        fehler: 'Vor Nebensätzen wird „das“ statt „dass“ geschrieben. Bei „das“ als Relativpronomen wird ein Komma vergessen.',
      },
      'Wortschatz und Lesen': {
        kann: 'Unbekannte Wörter klären, Aussagen von Figuren verstehen und kurze Nachrichten einordnen.',
        fehler: 'Der Text wird nur überflogen. Zwischen Meinung und Tatsache wird nicht unterschieden.',
      },
    },
    8: {
      'Argumentieren und Stellung nehmen': {
        kann: 'Eine Meinung mit Gründen und Beispielen vertreten und die Gegenposition prüfen.',
        fehler: 'Die eigene Meinung wird ohne Begründung genannt. Gegenargumente werden nicht aufgenommen.',
      },
      'Rechtschreibung: Fremdwörter und Zeichensetzung': {
        kann: 'Fremdwörter richtig schreiben sowie wörtliche Rede und Einschübe korrekt mit Anführungszeichen und Kommas setzen.',
        fehler: 'Seitenbemerkungen werden ohne Komma eingeschoben. Anführungszeichen werden nur auf einer Seite gesetzt.',
      },
      'Wortschatz und Stil': {
        kann: 'Sachlich und präzise formulieren, Redewendungen verstehen und passende Begriffe wählen.',
        fehler: 'Umgangssprache wird mit Sachsprache verwechselt. Starke Wörter wie „total“ ersetzen eine genaue Aussage.',
      },
      'Leseverstehen: Texte und Nachrichten': {
        kann: 'Informationen aus kurzen Texten und Nachrichten entnehmen und Schlussfolgerungen ziehen.',
        fehler: 'Es wird zu viel in den Text hineingelesen. Die gemeinte Meinung wird mit dem Gegenteil verwechselt.',
      },
    },
    9: {
      'Rechtschreibung & Zeichensetzung': {
        kann: 'Wichtige Rechtschreibfälle (das/dass, seit/seid, Groß- und Kleinschreibung) und Kommaregeln sicher anwenden.',
        fehler: '„seit“ und „seid“ werden verwechselt. Kommas vor Nebensätzen und in Aufzählungen fehlen.',
      },
      'Grammatik & Satzglieder': {
        kann: 'Satzglieder bestimmen, Aktiv und Passiv bilden und Adjektive richtig deklarieren.',
        fehler: 'Objekt und Subjekt werden nicht durch Fragen unterschieden. Beim Passiv wird das Partizip falsch gebildet.',
      },
      'Wortschatz & Stil': {
        kann: 'Fremdwörter und Redewendungen verstehen sowie Texte verständlich und sachlich formulieren.',
        fehler: 'Redewendungen werden wörtlich genommen. Umständliche Nominalisierungen verstellen die Aussage.',
      },
      'Leseverstehen & Texte': {
        kann: 'Kurze Sach- und Erzähltexte verstehen, Hauptaussagen bestimmen und Informationen belegen.',
        fehler: 'Die Antwort wird aus dem Vorwissen statt aus dem Text genommen. Eine Textstelle wird ohne Zusammenhang zitiert.',
      },
    },
    10: {
      'Rechtschreibung & Zeichensetzung': {
        kann: 'Seid/seit, das/dass, die Groß- und Kleinschreibung von Nominalisierungen sowie Komma und Semikolon sicher setzen.',
        fehler: 'Nominalisierte Verben werden kleingeschrieben. Vor „dass“ oder „wenn“ fehlt ein Komma; „seid“ und „seit“ werden vertauscht.',
      },
      'Grammatik & Satzglieder': {
        kann: 'Konjunktiv II, Plusquamperfekt, Relativsätze und Satzglieder wie die Kausalangabe erkennen und bilden.',
        fehler: 'Der Konjunktiv II wird mit dem Indikativ verwechselt. Relativpronomen und Kausalsätze werden falsch zugeordnet.',
      },
      'Wortschatz & Stil': {
        kann: 'Stilmittel wie Metapher, Personifikation und Ironie deuten, sachlich formulieren und Redewendungen verstehen.',
        fehler: 'Ironie wird wörtlich verstanden. Metapher und Personifikation werden nicht unterschieden.',
      },
      'Leseverstehen & Texte': {
        kann: 'Textaussagen belegen, Behauptungen von Begründungen trennen und Aussagen treffend zusammenfassen.',
        fehler: 'Eine Schlussfolgerung wird mit der Behauptung verwechselt. Belege im Text werden überlesen.',
      },
    },
    11: {
      Erörterung: {
        kann: 'Erörterungen aufbauen: Einleitung, Hauptteil mit These, Argumenten, Beispielen und Gegenargumenten, Schluss.',
        fehler: 'Argumente bleiben ohne Begründung oder Beispiel. Die Gegenposition wird nicht geprüft.',
      },
      Sprachwandel: {
        kann: 'Sprachwandel erklären, Neologismen und Bedeutungswandel an Beispielen erkennen.',
        fehler: 'Neologismus und Bedeutungswandel werden verwechselt. Sprachwandel wird als Verfall statt als Veränderung gedeutet.',
      },
    },
    12: {
      'Analyse von Sachtexten': {
        kann: 'Sachtexte analysieren: Textsorte, Thema, Aufbau, Argumentation und sprachliche Mittel bestimmen.',
        fehler: 'Inhaltsangabe und Analyse werden vermischt. Sprachliche Mittel werden ohne Textbeleg genannt.',
      },
      'Analyse von Literatur': {
        kann: 'Literarische Texte analysieren: Inhalt, Figurenrede, Konflikt, Erzählperspektive und sprachliche Mittel.',
        fehler: 'Die Deutung wird nicht am Text belegt. Erzählperspektive und Stilmittel werden verwechselt.',
      },
    },
    13: {
      'Analyse von Literatur': {
        kann: 'Literatur mit Textbelegen deuten sowie Erzählperspektive, Motive und Metrik bestimmen.',
        fehler: 'Eine Behauptung wird ohne Textstelle belegt. Strophe, Vers und Reimschema werden nicht sauber getrennt.',
      },
      Erörterung: {
        kann: 'Abwägend erörtern: These, Gegenargumente, Belege und ein begründetes Fazit formulieren.',
        fehler: 'Ursache und Wirkung werden zu einfach gleichgesetzt. Das Fazit wiederholt nur die Meinung ohne Abwägung.',
      },
    },
  },
  englisch: {
    5: {
      'Present Simple': {
        kann: 'Present Simple für Gewohnheiten und Fakten bilden: he/she/it mit -s, Verneinung mit don’t/doesn’t, Fragen mit do/does.',
        fehler: 'Das -s in der dritten Person Singular fehlt. Nach does wird das -s am Verb doppelt gesetzt.',
      },
      'Questions and Short Answers': {
        kann: 'Fragen mit Fragewörtern bilden und kurz mit yes/no und Hilfsverb antworten.',
        fehler: 'Das Hilfsverb wird in der Frage vergessen. Kurzantworten stehen ohne Hilfsverb.',
      },
      'Vocabulary: School and Family': {
        kann: 'Wörter zu Schule und Familie erkennen und im Satz richtig einsetzen.',
        fehler: 'Verwandte Begriffe werden verwechselt. Einzahl und Mehrzahl werden nicht beachtet.',
      },
      'Reading: Short Texts': {
        kann: 'Kurze englische Texte lesen und einfache Informationen entnehmen.',
        fehler: 'Die Antwort wird geraten, statt die passende Textstelle zu suchen. Uhrzeiten und Zahlen werden verwechselt.',
      },
    },
    6: {
      'Past Simple': {
        kann: 'Past Simple regelmäßig und unregelmäßig bilden, verneinen und Fragen stellen.',
        fehler: 'Unregelmäßige Verben werden regelmäßig gebeugt. Nach did wird die Vergangenheitsform doppelt verwendet.',
      },
      'Present Continuous': {
        kann: 'Present Continuous für Handlungen gerade jetzt bilden: am/is/are + -ing.',
        fehler: 'Das Hilfsverb am/is/are fehlt. Das -ing wird vergessen oder die Endung falsch angehängt.',
      },
      'Vocabulary: Free Time and Food': {
        kann: 'Wörter zu Freizeit und Essen im Alltag verstehen und verwenden.',
        fehler: 'Essens- und Freizeitwörter werden verwechselt. Zählbare und unzählbare Nomen werden nicht unterschieden.',
      },
      'Reading: Everyday Texts': {
        kann: 'Kurze Alltagstexte und Anzeigen lesen und Details entnehmen.',
        fehler: 'Öffnungszeiten oder Preise werden überlesen. Ja/Nein-Antworten werden ohne Textprüfung gewählt.',
      },
    },
    7: {
      'Present Perfect': {
        kann: 'Present Perfect mit have/has + Partizip für Erfahrungen und Ergebnisse bilden.',
        fehler: 'Das Partizip wird mit dem Past Simple verwechselt. Unregelmäßige Formen werden falsch gebildet.',
      },
      'Comparatives and Superlatives': {
        kann: 'Adjektive steigern (er/est, more/most) und unregelmäßige Formen wie better/best bilden.',
        fehler: 'Kurze Adjektive werden mit more gesteigert. Unregelmäßige Formen werden regelmäßig gebildet.',
      },
      'Vocabulary: Travel and Health': {
        kann: 'Wörter zu Reisen und Gesundheit verstehen und in Situationen anwenden.',
        fehler: 'Ähnliche Wörter werden verwechselt. Beschwerden werden falsch benannt.',
      },
      'Reading: Short Texts and Notices': {
        kann: 'Kurze Texte, Notizen und Hinweise lesen und Hauptinformationen entnehmen.',
        fehler: 'Verneinungen in Hinweisen werden überlesen. Die Zeitleiste der Handlung wird verwechselt.',
      },
    },
    8: {
      'Future: will and going to': {
        kann: 'Will für Vermutungen und spontane Entscheidungen, going to für Pläne und sichtbare Zeichen nutzen.',
        fehler: 'Will und going to werden vertauscht. Nach will steht to + Verb.',
      },
      'Modal Verbs': {
        kann: 'Die Modalverben can, must, mustn’t und should für Fähigkeit, Pflicht, Verbot und Rat verwenden.',
        fehler: 'Nach Modalverben steht to + Verb. must und mustn’t werden verwechselt.',
      },
      'Vocabulary: Media and Technology': {
        kann: 'Wörter zu Medien und Technik verstehen und im Kontext verwenden.',
        fehler: 'Ähnliche Begriffe werden verwechselt. Wortarten werden nicht beachtet.',
      },
      'Reading: Texts and Messages': {
        kann: 'Kurze Nachrichten und Texte zu Medien lesen und informiert reagieren.',
        fehler: 'Die Nachricht wird nicht vollständig gelesen. Meinung und Tatsache im Text werden verwechselt.',
      },
    },
    9: {
      Tenses: {
        kann: 'Zeiten sicher unterscheiden: Present Simple, Present Continuous, Past Simple, Past Continuous und Present Perfect.',
        fehler: 'Signalwörter wie yesterday oder since werden ignoriert. Hilfsverben und Verbformen passen nicht zusammen.',
      },
      'Questions & Conditionals': {
        kann: 'Fragen mit Hilfsverben, If-Sätze Typ 0 und 1 sowie kurze Konditionalsätze bilden.',
        fehler: 'Im if-Teil wird will verwendet. Das Hilfsverb für Fragen wird vergessen.',
      },
      Vocabulary: {
        kann: 'Alltagswortschatz und Kollokationen verstehen und passend einsetzen.',
        fehler: 'Falsche Freunde werden wörtlich übersetzt. Präpositionen werden falsch gewählt.',
      },
      'Reading & Everyday English': {
        kann: 'Alltagstexte verstehen, Informationen entnehmen und höflich auf Englisch reagieren.',
        fehler: 'Die passende Höflichkeitsformel wird nicht erkannt. Zeit- und Preisangaben werden überlesen.',
      },
    },
    10: {
      Tenses: {
        kann: 'Alle wichtigen Zeitformen sicher bilden: Present Perfect, Past Progressive, Past Perfect, Passiv und If-Sätze Typ 3.',
        fehler: 'Signalwörter werden ignoriert. Hilfsverben werden weggelassen oder die falsche Zeit gewählt.',
      },
      'Questions & Conditionals': {
        kann: 'If-Sätze Typ 2 und 3 sowie Relativpronomen (who, which, whose) korrekt verwenden.',
        fehler: 'Im if-Teil steht would. Relativpronomen werden nach Person und Sache vertauscht.',
      },
      'Passive & Reported Speech': {
        kann: 'Passivformen in verschiedenen Zeiten bilden und direkte Rede mit Backshift in indirekte Rede umwandeln.',
        fehler: 'Die Zeit wird in der indirekten Rede nicht zurückgesetzt. Im Passiv fehlt das richtige Hilfsverb oder das Partizip.',
      },
      Vocabulary: {
        kann: 'Wortschatz und Kollokationen zu Alltag, Schule und Gefühlen verstehen sowie falsche Freunde wie actually erkennen.',
        fehler: 'Actually wird mit aktuell übersetzt. Feste Wendungen werden Wort für Wort übersetzt.',
      },
      'Reading & Everyday English': {
        kann: 'Längere Alltagstexte verstehen, Aussagen einordnen und passende Antworten wählen.',
        fehler: 'Schlussfolgerungen werden nicht aus dem Text belegt. Höfliche Reaktionen werden verwechselt.',
      },
    },
    11: {
      'Reading (B2)': {
        kann: 'Anspruchsvollere Texte zu Gesellschaft und Technik lesen sowie Hauptaussage und Haltung der Autorin oder des Autors erkennen.',
        fehler: 'Nur einzelne Wörter werden verstanden, nicht der Gesamtzusammenhang. Haltung und Fakten werden verwechselt.',
      },
      'Mediation (B2)': {
        kann: 'Deutsche Informationen auf Englisch sinngemäß und höflich wiedergeben, zum Beispiel Hinweise und Ankündigungen.',
        fehler: 'Wörtlich übersetzt statt sinngemäß. Höfliche Formeln und wichtige Details fehlen.',
      },
    },
    12: {
      'Textproduktion (B2)': {
        kann: 'Einen formellen Brief, Kommentar oder Meinungstext mit klarer Struktur und passenden Redemitteln schreiben.',
        fehler: 'Anrede und Schlussformel passen nicht. Argumente bleiben ohne Beispiel oder Schluss.',
      },
      'Reading (B2)': {
        kann: 'Meinungen und Argumente in anspruchsvolleren Texten verstehen und Aussagen belegen.',
        fehler: 'Die Perspektive des Textes wird falsch zugeordnet. Einschränkungen mit but oder although werden überlesen.',
      },
    },
    13: {
      'Mediation (B2)': {
        kann: 'Deutsche Nachrichten, Ankündigungen und Bitten sinngemäß auf Englisch wiedergeben.',
        fehler: 'Details wie Uhrzeiten oder Bedingungen werden weggelassen. Der Ton wird zu direkt.',
      },
      'Textproduktion (B2)': {
        kann: 'Begründete Stellungnahmen und Texte zu gesellschaftlichen Fragen strukturiert auf Englisch verfassen.',
        fehler: 'Die Struktur aus Einleitung, Argumenten und Schluss fehlt. Redemittel werden unpassend eingesetzt.',
      },
    },
  },
  physik: {
    5: {
      Magnetismus: {
        kann: 'Magnete und ihre Pole beschreiben, magnetische Stoffe erkennen und das Erdmagnetfeld erklären.',
        fehler: 'Gleichnamige Pole werden als anziehend bezeichnet. Magnete werden geteilt und haben angeblich keine Pole mehr.',
      },
    },
    6: {
      Stromkreise: {
        kann: 'Bauteile eines Stromkreises kennen und offene sowie geschlossene Stromkreise unterscheiden.',
        fehler: 'Ein Stromkreis wird als geschlossen bezeichnet, obwohl eine Lampe oder ein Leiter fehlt. Die technische Stromrichtung wird mit der Elektronenrichtung verwechselt.',
      },
    },
    7: {
      'Kräfte und Geschwindigkeit': {
        kann: 'Geschwindigkeit, Strecke, Zeit und Kraft berechnen und Einheiten umrechnen.',
        fehler: 'Einheiten werden nicht umgerechnet (km/h und m/s). Die Formel wird falsch umgestellt.',
      },
    },
    8: {
      'Energie und Leistung': {
        kann: 'Energie, Leistung und Wirkungsgrad mit Formeln berechnen und in kWh angeben.',
        fehler: 'Leistung und Energie werden verwechselt. Der Wirkungsgrad wird als Prozentwert über 100 % angegeben.',
      },
    },
    9: {
      'Geschwindigkeit und Weg': {
        kann: 'Weg, Zeit und Geschwindigkeit mit v = s / t berechnen und Diagramme lesen.',
        fehler: 'Die Zeit bleibt in Minuten, obwohl sie in Sekunden gebraucht wird. Strecke und Geschwindigkeit werden verwechselt.',
      },
      'Kraft und Masse': {
        kann: 'Kräfte mit F = m · a berechnen und Gewichtskraft und Masse unterscheiden.',
        fehler: 'Masse und Gewichtskraft werden gleichgesetzt. Die Einheit Newton wird für Kilogramm verwendet.',
      },
      'Arbeit und Energie': {
        kann: 'Arbeit, Energie und Leistung mit W = F · s und E = m · g · h berechnen.',
        fehler: 'Für die Arbeit wird der Weg nicht in Kraftrichtung gewählt. Energie und Leistung werden verwechselt.',
      },
      'Strom und Spannung': {
        kann: 'Stromstärke, Ladung und Zeit mit Q = I · t berechnen.',
        fehler: 'Zeit und Ladung werden in den falschen Einheiten eingesetzt. Stromstärke und Spannung werden verwechselt.',
      },
    },
    10: {
      'Ohmsches Gesetz und Widerstand': {
        kann: 'Das Ohmsche Gesetz U = R · I, Widerstand und Schaltungen mit Widerständen berechnen.',
        fehler: 'Die Formel wird falsch umgestellt. Widerstände in Reihe und parallel werden verwechselt.',
      },
      'Elektrische Energie und Kosten': {
        kann: 'Elektrische Energie in kWh, Leistung und Kosten berechnen.',
        fehler: 'Watt wird nicht in Kilowatt umgerechnet. Zeit in Minuten wird statt in Stunden eingesetzt.',
      },
      'Druck und Auftrieb': {
        kann: 'Druck p = F / A und Auftriebskraft F = ρ · g · V berechnen.',
        fehler: 'Die Fläche wird nicht in m² umgerechnet. Druck und Kraft werden verwechselt.',
      },
      Wärmelehre: {
        kann: 'Wärmeenergie Q = m · c · ΔT und Leistung berechnen.',
        fehler: 'Die Temperaturdifferenz wird mit der absoluten Temperatur verwechselt. Die Einheit kJ wird nicht in J umgerechnet.',
      },
    },
    11: {
      Mechanik: {
        kann: 'Bewegungen beschleunigt beschreiben sowie Impuls und Kräfte berechnen.',
        fehler: 'Geschwindigkeit und Beschleunigung werden verwechselt. Einheiten werden nicht umgerechnet.',
      },
      Elektrizität: {
        kann: 'Ladung, Widerstand, Energie und Schaltungen im Stromkreis berechnen.',
        fehler: 'Formelumstellung und Einheitenvorsätze werden falsch verwendet. Reihen- und Parallelschaltung werden verwechselt.',
      },
    },
    12: {
      Felder: {
        kann: 'Elektrische Feldstärke und Kräfte im Feld mit Formeln berechnen.',
        fehler: 'Feldstärke und Kraft werden verwechselt. Einheiten und Zehnerpotenzen werden nicht beachtet.',
      },
      Mechanik: {
        kann: 'Bewegungen mit Geschwindigkeit, Beschleunigung und Kräften beschreiben und berechnen.',
        fehler: 'Vorzeichen und Richtungen werden nicht beachtet. Einheiten werden falsch umgerechnet.',
      },
    },
    13: {
      Elektrizität: {
        kann: 'Elektrische Spannung, Frequenz und Energie in Feldern und Schwingungen berechnen.',
        fehler: 'Frequenz und Kreisfrequenz werden verwechselt. Energie wird nicht in Joule umgerechnet.',
      },
      Felder: {
        kann: 'Magnetische Flüsse, Kapazitäten und Fallbeschleunigung mit Formeln berechnen.',
        fehler: 'Die Fläche wird nicht in m² umgerechnet. Formeln und Einheiten werden verwechselt.',
      },
    },
  },
  biologie: {
    5: {
      'Lebensräume und Anpassung': {
        kann: 'Anpassungen von Pflanzen und Tieren an Lebensräume wie Eis, Wüste und Wasser erklären.',
        fehler: 'Anpassung wird als absichtliche Veränderung eines einzelnen Tieres verstanden. Merkmale werden dem falschen Lebensraum zugeordnet.',
      },
    },
    6: {
      'Pflanzen: Fotosynthese und Aufbau': {
        kann: 'Aufbau der Pflanze und Fotosynthese erklären: Wasser, Kohlenstoffdioxid und Licht ergeben Zucker und Sauerstoff.',
        fehler: 'Sauerstoff und Kohlenstoffdioxid werden bei der Fotosynthese vertauscht. Die Wurzel wird als Ort der Fotosynthese genannt.',
      },
    },
    7: {
      'Körper: Bewegung und Gelenke': {
        kann: 'Sehnen, Bänder, Gelenktypen und das Zusammenspiel von Muskeln als Gegenspieler erklären.',
        fehler: 'Sehnen und Bänder werden verwechselt. Ein Muskel wird als Strecker und Beuger zugleich beschrieben.',
      },
    },
    8: {
      'Immunsystem und Gesundheit': {
        kann: 'Angeborene Abwehr, Immunisierung und den Unterschied zwischen Viren und Bakterien erklären.',
        fehler: 'Antibiotika werden gegen Viren genannt. Impfung und Desinfektion werden verwechselt.',
      },
    },
    9: {
      'Zellen und Zellteilung': {
        kann: 'Bestandteile tierischer und pflanzlicher Zellen nennen und die Zellteilung beschreiben.',
        fehler: 'Zellwand und Chloroplasten werden auch tierischen Zellen zugesprochen. Der Zellkern wird als Energielieferant bezeichnet.',
      },
      'Verdauung und Ernährung': {
        kann: 'Verdauungsorgane und ihre Aufgaben sowie Nährstoffe erklären.',
        fehler: 'Die Nährstoffaufnahme wird in den Magen statt in den Dünndarm gelegt. Enzyme werden mit Organen verwechselt.',
      },
      'Atmung und Blutkreislauf': {
        kann: 'Gasaustausch in der Lunge und den Blutkreislauf mit Arterien und Venen erklären.',
        fehler: 'Arterien und Venen werden verwechselt. Kohlenstoffdioxid wird als eingeatmetes Gas genannt.',
      },
      'Immunsystem und Gesundheit': {
        kann: 'Abwehr, Impfung, Hygiene und Fieber als Reaktion des Körpers erklären.',
        fehler: 'Antikörper und Erreger werden gleichgesetzt. Fieber wird als eigenständige Krankheit bezeichnet.',
      },
    },
    10: {
      'Genetik und DNA': {
        kann: 'Aufbau der DNA, Basenpaarung, Gene und Erbgänge (dominant und rezessiv) erklären.',
        fehler: 'Die Basen werden falsch gepaart (A–G statt A–T). Homozygot und heterozygot werden verwechselt.',
      },
      Evolution: {
        kann: 'Evolution durch natürliche Auslese, Anpassung und Verwandtschaftsbelege erklären.',
        fehler: 'Einzelne Lebewesen werden als sich absichtlich anpassend beschrieben. Analogie und Homologie werden verwechselt.',
      },
      'Nervensystem und Hormone': {
        kann: 'Aufgaben von Nerven- und Hormonsystem sowie ihr Zusammenspiel erklären.',
        fehler: 'Hormone werden als elektrische Signale bezeichnet. Gehirn und Rückenmark werden dem peripheren Nervensystem zugeordnet.',
      },
      'Ökosysteme und Stoffkreisläufe': {
        kann: 'Produzenten, Konsumenten, Destruenten und Stoffkreisläufe in Ökosystemen erklären.',
        fehler: 'Destruenten werden mit Konsumenten verwechselt. Energie wird als vollständig im Kreislauf erhalten beschrieben.',
      },
    },
    11: {
      Genetik: {
        kann: 'Replikation, Transkription, Translation, Erbgänge und Stammbaumanalysen erklären.',
        fehler: 'DNA und mRNA werden verwechselt (T statt U). Wahrscheinlichkeiten im Punnett-Quadrat werden falsch addiert.',
      },
      Zellbiologie: {
        kann: 'Aufbau und Funktion von Zellorganellen, Zellzyklus und Transportvorgänge erklären.',
        fehler: 'Mitochondrien werden als Ort der Proteinherstellung genannt. Osmose und Diffusion werden gleichgesetzt.',
      },
    },
    12: {
      Evolution: {
        kann: 'Evolutionstheorien, Homologie, Artbildung und genetische Drift erklären.',
        fehler: 'Artbildung wird mit individueller Anpassung verwechselt. Allopatrische und sympatrische Artbildung werden nicht unterschieden.',
      },
      Neurobiologie: {
        kann: 'Ruhepotenzial, Aktionspotenzial und Synapsenübertragung erklären.',
        fehler: 'Natrium- und Kaliumströme werden vertauscht. Ruhepotenzial und Aktionspotenzial werden gleichgesetzt.',
      },
    },
    13: {
      Genetik: {
        kann: 'Meiose, Genregulation, Erbkrankheiten und gentechnische Verfahren erklären.',
        fehler: 'Mitose und Meiose werden verwechselt. Erbgang und Geschlechtschromosomen werden falsch zugeordnet.',
      },
      Neurobiologie: {
        kann: 'Synapsen, Reflexe, Lernen und Gedächtnis auf zellulärer Ebene erklären.',
        fehler: 'Erregende und hemmende Synapsen werden verwechselt. Habituation und LTP werden gleichgesetzt.',
      },
    },
  },
  geschichte: {
    5: {
      'Steinzeit und erste Siedlungen': {
        kann: 'Alt- und Jungsteinzeit unterscheiden und die Folgen des Sesshaftwerdens erklären.',
        fehler: 'Alt- und Jungsteinzeit werden vertauscht. Ackerbau wird vor der Sesshaftigkeit eingeordnet.',
      },
    },
    6: {
      'Antikes Griechenland': {
        kann: 'Polis, Demokratie in Athen, Olympische Spiele und Alexander den Großen erklären.',
        fehler: 'Die Athener Demokratie wird mit der heutigen gleichgesetzt. Polis und Griechenland werden verwechselt.',
      },
    },
    7: {
      'Mittelalter und Städte': {
        kann: 'Lehnswesen, Grundherrschaft, Zünfte und die Rolle der Kirche im Mittelalter erklären.',
        fehler: 'Lehnsherr und Vasall werden vertauscht. Zünfte werden als Zusammenschluss von Händlern statt Handwerkern beschrieben.',
      },
    },
    8: {
      'Entdeckungen und Frühe Neuzeit': {
        kann: 'Entdeckungsfahrten, Kolumbus, Magellan, Buchdruck und ihre Folgen erklären.',
        fehler: 'Kolumbus und Magellan werden verwechselt. Die Folgen für indigene Völker werden ausgeblendet.',
      },
    },
    9: {
      'Französische Revolution': {
        kann: 'Ständegesellschaft, Ursachen, Verlauf und Ideen der Französischen Revolution erklären.',
        fehler: 'Die drei Stände werden falsch zugeordnet. Die Erklärung der Menschenrechte wird als reine Königserklärung verstanden.',
      },
      Industrialisierung: {
        kann: 'Ursachen und Folgen der Industrialisierung, Dampfmaschine und soziale Frage erklären.',
        fehler: 'Erfindungen werden falsch zugeordnet. Die soziale Frage wird nur als technisches Problem beschrieben.',
      },
      'Deutsches Kaiserreich und Erster Weltkrieg': {
        kann: 'Reichsgründung 1871, Verfassung, Kriegsursachen und Kriegsende erklären.',
        fehler: 'Das Attentat von Sarajevo wird als einzige Ursache genannt. Kaiser und Reichstag werden in ihren Befugnissen vertauscht.',
      },
      'Weimarer Republik': {
        kann: 'Gründung 1919, Verfassung sowie Belastungen durch Versailles, Inflation und Krisen erklären.',
        fehler: 'Weimarer Verfassung und Kaiserreich werden verwechselt. Inflation und Weltwirtschaftskrise werden gleichgesetzt.',
      },
    },
    10: {
      'Nationalsozialismus und Zweiter Weltkrieg': {
        kann: 'Machtergreifung 1933, Ermächtigungsgesetz, Kriegsausbruch 1939 und Kriegsende 1945 erklären.',
        fehler: 'Daten und Ereignisse werden vertauscht. Die Machtergreifung wird als reguläre Wahl dargestellt.',
      },
      'Holocaust und Erinnerung': {
        kann: 'Verfolgung und Ermordung der Juden und weiterer Gruppen sowie Formen der Erinnerung erklären.',
        fehler: 'Die systematische Ermordung wird mit einem einzelnen Kriegsereignis verwechselt. Erinnerung wird als Beschönigung gedeutet.',
      },
      'Besatzung und Teilung Deutschlands': {
        kann: 'Besatzungszonen, Blockade, Gründung von BRD und DDR und Bau der Mauer erklären.',
        fehler: 'Besatzungszonen werden falsch zugeordnet. Blockade und Mauerbau werden verwechselt.',
      },
      'Kalter Krieg und Wiedervereinigung': {
        kann: 'Kalter Krieg, NATO und Warschauer Pakt, friedliche Revolution und Einheit 1990 erklären.',
        fehler: 'Daten und Bündnisse werden vertauscht. Die Wiedervereinigung wird als militärischer Sieg beschrieben.',
      },
    },
    11: {
      'Weimarer Republik': {
        kann: 'Versailler Vertrag, Krisenjahr 1923, Rentenmark und goldene Zwanziger erklären.',
        fehler: 'Ursachen der Inflation werden falsch benannt. Außenpolitik und Innenpolitik werden vermischt.',
      },
      Nationalsozialismus: {
        kann: 'Ermächtigungsgesetz, Gleichschaltung, Ausgrenzung und Widerstand (Weiße Rose) erklären.',
        fehler: 'Gleichschaltung wird als freie Zustimmung gedeutet. Widerstand wird auf militärische Aktionen reduziert.',
      },
    },
    12: {
      'Kalter Krieg': {
        kann: 'Berlin-Blockade, Kubakrise, Stellvertreterkriege und das Ende des Ost-West-Konflikts erklären.',
        fehler: 'Kuba-Krise und Berlin-Blockade werden verwechselt. Glasnost und Perestroika werden falsch zugeordnet.',
      },
      'Deutsche Teilung': {
        kann: 'Gründung von BRD und DDR 1949, Mauerbau, Alleinvertretungsanspruch und Ostpolitik erklären.',
        fehler: 'Gründungsdaten und Hauptstädte werden vertauscht. Mauerbau und Mauerfall werden verwechselt.',
      },
    },
    13: {
      'Deutsche Teilung': {
        kann: 'Volksaufstand 1953, Mauerbau, Oder-Neiße-Grenze und Wende 1989 erklären.',
        fehler: 'Ereignisse von 1953 und 1989 werden vermischt. Die Anerkennung der Oder-Neiße-Grenze wird falsch datiert.',
      },
      'Kalter Krieg': {
        kann: 'Marshallplan, NATO-Gründung 1949, Abschreckung und Zerfall der Sowjetunion 1991 erklären.',
        fehler: 'Marshallplan und Warschauer Pakt werden verwechselt. Abschreckung wird als tatsächlicher Angriff verstanden.',
      },
    },
  },
};

/** Liefert den Leitfaden zu einem Thema oder null, wenn es keinen gibt. */
export function topicGuide(fachKey, klasse, thema) {
  const byClass = TOPIC_GUIDES[fachKey];
  if (!byClass) return null;
  const byTopic = byClass[Number(klasse)];
  if (!byTopic) return null;
  return Object.prototype.hasOwnProperty.call(byTopic, thema) ? byTopic[thema] : null;
}
