/**
 * Offline topic packages for grade 10 (German curricula, Mittlerer
 * Schulabschluss / Abschlussprüfung). Pure data and helpers, no React, no DOM,
 * no server: the app works offline.
 *
 * Orientation: common grade-10 curricula of the German states (Bildungs-
 * standards / Kerncurricula). Each package lists the exam-relevant topics of
 * one subject with a short, plain description.
 */

export const TOPIC_PACKAGE_SOURCE = 'package';

export const TOPIC_PACKAGES = [
  {
    id: 'mathematik',
    subject: 'Mathematik',
    aliases: ['Mathematik', 'Mathe', 'Math'],
    topics: [
      {
        id: 'terme-gleichungen',
        title: 'Terme und Gleichungen',
        description:
          'Klammern auflösen, Terme zusammenfassen und Gleichungen Schritt für Schritt umformen, bis die Variable allein steht.',
      },
      {
        id: 'lineare-funktionen',
        title: 'Lineare Funktionen',
        description:
          'Geraden der Form y = m · x + b zeichnen und ablesen: Steigung m, y-Achsenabschnitt b und Nullstelle.',
      },
      {
        id: 'lineare-gleichungssysteme',
        title: 'Lineare Gleichungssysteme',
        description:
          'Zwei Gleichungen mit zwei Variablen gemeinsam lösen, mit Einsetzungs-, Gleichsetzungs- oder Additionsverfahren.',
      },
      {
        id: 'quadratische-funktionen',
        title: 'Quadratische Funktionen',
        description:
          'Parabeln untersuchen: Scheitelpunkt, Nullstellen mit der p-q-Formel und der Verlauf des Graphen.',
      },
      {
        id: 'potenzen-wurzeln',
        title: 'Potenzen und Wurzeln',
        description:
          'Potenzgesetze sicher anwenden, Wurzeln ziehen und sehr große oder kleine Zahlen in Zehnerpotenzen schreiben.',
      },
      {
        id: 'satz-des-pythagoras',
        title: 'Satz des Pythagoras',
        description:
          'Im rechtwinkligen Dreieck gilt a² + b² = c². Damit berechnest du fehlende Seiten und prüfst, ob ein Dreieck rechtwinklig ist.',
      },
      {
        id: 'aehnlichkeit-strahlensaetze',
        title: 'Ähnlichkeit und Strahlensätze',
        description:
          'Proportionale Strecken bei ähnlichen Figuren und in Strahlensatzfiguren erkennen und berechnen.',
      },
      {
        id: 'trigonometrie',
        title: 'Trigonometrie',
        description:
          'Mit Sinus, Kosinus und Tangens in rechtwinkligen Dreiecken Winkel und Seitenlängen berechnen.',
      },
      {
        id: 'prozent-zinsrechnung',
        title: 'Prozent- und Zinsrechnung',
        description:
          'Grundwert, Prozentwert und Prozentsatz berechnen sowie Zinsen, Zinseszins und den Dreisatz sicher anwenden.',
      },
      {
        id: 'flaechen-koerper',
        title: 'Flächen und Körper',
        description:
          'Flächeninhalt von Dreiecken und Kreisen sowie Oberfläche und Volumen von Prismen, Zylindern und Pyramiden berechnen.',
      },
      {
        id: 'wahrscheinlichkeit',
        title: 'Wahrscheinlichkeit',
        description:
          'Zufallsexperimente beschreiben und Wahrscheinlichkeiten mit Laplace, Baumdiagrammen und den Pfadregeln berechnen.',
      },
      {
        id: 'statistik',
        title: 'Statistik',
        description:
          'Daten auswerten: Mittelwert, Median, Spannweite und Häufigkeiten in Diagrammen darstellen und lesen.',
      },
    ],
  },
  {
    id: 'deutsch',
    subject: 'Deutsch',
    aliases: ['Deutsch', 'German'],
    topics: [
      {
        id: 'bewerbung-lebenslauf',
        title: 'Bewerbung und Lebenslauf',
        description:
          'Anschreiben und tabellarischen Lebenslauf aufbauen und formal richtig mit passenden Formulierungen schreiben.',
      },
      {
        id: 'berichten-zeitungsartikel',
        title: 'Berichten und Zeitungsartikel',
        description:
          'Sachlich berichten: die W-Fragen beantworten, in Einleitung, Hauptteil und Schluss gliedern und eine Überschrift finden.',
      },
      {
        id: 'argumentieren-eroertern',
        title: 'Argumentieren und Erörtern',
        description:
          'These, Argumente und Beispiele zu einer Frage ordnen und mit Gegenargumenten zu einer schlüssigen Erörterung verbinden.',
      },
      {
        id: 'gedichte-analysieren',
        title: 'Gedichte analysieren',
        description:
          'Inhaltsangabe, Strophe, Vers, Reim, Metrum und sprachliche Mittel wie Metapher oder Personifikation bestimmen und deuten.',
      },
      {
        id: 'epik-analysieren',
        title: 'Kurzgeschichten und Romane analysieren',
        description:
          'Erzähler, Aufbau, Figuren und Konflikt untersuchen und Textstellen mit Zitaten belegen.',
      },
      {
        id: 'drama-szenenanalyse',
        title: 'Drama und Szenenanalyse',
        description:
          'Szenen mit Akt, Auftritt, Dialog und Regieanweisung untersuchen sowie Figurenkonstellation und Konflikt deuten.',
      },
      {
        id: 'grammatik-satzbau',
        title: 'Grammatik und Satzbau',
        description:
          'Wortarten, Satzglieder und Nebensätze bestimmen sowie Aktiv und Passiv, Konjunktiv und Satzreihen sicher bilden.',
      },
      {
        id: 'rechtschreibung-zeichensetzung',
        title: 'Rechtschreibung und Zeichensetzung',
        description:
          'Kommaregeln, „das“ und „dass“, Groß- und Kleinschreibung sowie Fremdwörter richtig schreiben.',
      },
      {
        id: 'sprachliche-mittel-stil',
        title: 'Sprachliche Mittel und Stil',
        description:
          'Rhetorische Mittel, Stilebenen und Wortwahl erkennen, ihre Wirkung erklären und im eigenen Text gezielt einsetzen.',
      },
      {
        id: 'textverstaendnis-zusammenfassung',
        title: 'Textverständnis und Zusammenfassung',
        description:
          'Sachtexte und literarische Texte erschließen, Kernaussagen in eigenen Worten zusammenfassen und Aufgaben genau beantworten.',
      },
    ],
  },
  {
    id: 'englisch',
    subject: 'Englisch',
    aliases: ['Englisch', 'English'],
    topics: [
      {
        id: 'tenses',
        title: 'Tenses and signal words',
        description:
          'Present simple, present progressive, past simple, present perfect und past perfect bilden und mit Signalwörtern richtig auswählen.',
      },
      {
        id: 'passive-voice',
        title: 'Passive voice',
        description:
          'Passivsätze in allen Zeitformen bilden und erkennen, wann das Passiv sinnvoll ist.',
      },
      {
        id: 'reported-speech',
        title: 'Reported speech',
        description:
          'Indirekte Rede mit Backshift der Zeiten und den nötigen Änderungen bei Pronomen und Orts- und Zeitangaben.',
      },
      {
        id: 'conditional-sentences',
        title: 'Conditional sentences (if-clauses)',
        description:
          'Bedingungssätze Typ I, II und III bilden und den Unterschied in der Bedeutung erklären.',
      },
      {
        id: 'relative-clauses',
        title: 'Relative clauses',
        description:
          'Relativsätze mit who, which, whose, that und where bilden und defining von non-defining clauses unterscheiden.',
      },
      {
        id: 'gerund-infinitive',
        title: 'Gerund and infinitive',
        description:
          'Verben mit -ing oder to + Grundform verwenden und die Regeln nach bestimmten Verben anwenden.',
      },
      {
        id: 'word-formation',
        title: 'Word formation and vocabulary',
        description:
          'Wortfamilien mit Vor- und Nachsilben bilden, typische Fehler wie „falsche Freunde“ (false friends) vermeiden und Themenwortschatz sicher verwenden.',
      },
      {
        id: 'reading-comprehension',
        title: 'Reading comprehension',
        description:
          'Texte überfliegen und gezielt nach Informationen durchsuchen, Hauptaussagen und Details belegen.',
      },
      {
        id: 'writing',
        title: 'Writing: email, letter and essay',
        description:
          'Formelle und informelle Texte strukturieren, Verbindungswörter (linking words) nutzen und Meinungen begründet darstellen.',
      },
      {
        id: 'mediation',
        title: 'Mediation (Sprachmittlung)',
        description:
          'Deutsche Texte auf Englisch und englische Texte auf Deutsch sinngemäß zusammenfassen, ohne Wort für Wort zu übersetzen.',
      },
      {
        id: 'listening-comprehension',
        title: 'Listening comprehension',
        description:
          'Beim Hören Hauptaussagen, Details und Absichten verstehen und passende Notizen machen.',
      },
      {
        id: 'topic-vocabulary',
        title: 'Topic vocabulary: school, work, environment',
        description:
          'Wortschatz zu Schule, Beruf, Umwelt und Technik wiederholen und in Texten und Gesprächen anwenden.',
      },
    ],
  },
  {
    id: 'physik',
    subject: 'Physik',
    aliases: ['Physik', 'Physics'],
    topics: [
      {
        id: 'bewegung',
        title: 'Bewegung: Geschwindigkeit und Beschleunigung',
        description:
          'Weg, Zeit und Geschwindigkeit berechnen sowie Weg-Zeit- und Geschwindigkeits-Zeit-Diagramme lesen.',
      },
      {
        id: 'kraft-wechselwirkung',
        title: 'Kraft und Wechselwirkung',
        description:
          'Kräfte als gerichtete Größen darstellen, Kräfte addieren und das newtonsche Gesetz F = m · a anwenden.',
      },
      {
        id: 'arbeit-energie-leistung',
        title: 'Arbeit, Energie und Leistung',
        description:
          'Arbeit W = F · s, Lage- und Bewegungsenergie sowie Leistung P = W / t berechnen und die Energieerhaltung erklären.',
      },
      {
        id: 'druck-auftrieb',
        title: 'Druck und Auftrieb',
        description:
          'Druck p = F / A, Schweredruck und Auftriebskraft in Flüssigkeiten und Gasen berechnen und erklären.',
      },
      {
        id: 'stromkreis',
        title: 'Elektrischer Stromkreis',
        description:
          'Stromstärke, Spannung und Ladung unterscheiden, Schaltungen aufbauen und richtig messen.',
      },
      {
        id: 'ohmsches-gesetz',
        title: 'Ohmsches Gesetz und Widerstand',
        description:
          'Den Zusammenhang R = U / I anwenden und Widerstände in Reihen- und Parallelschaltung berechnen.',
      },
      {
        id: 'elektrische-energie',
        title: 'Elektrische Energie und Leistung',
        description:
          'Leistung P = U · I und Energie E = P · t berechnen sowie Kosten und Sicherungen im Haushalt erklären.',
      },
      {
        id: 'magnetismus-induktion',
        title: 'Magnetismus und Induktion',
        description:
          'Magnetfelder, Elektromagnete, Elektromotor und Induktion beschreiben und ihre Anwendungen erklären.',
      },
      {
        id: 'atom-kernphysik',
        title: 'Atom- und Kernphysik',
        description:
          'Atomaufbau, Isotope und radioaktiven Zerfall erklären, die Halbwertszeit berechnen und Strahlenschutz bewerten.',
      },
      {
        id: 'energieversorgung',
        title: 'Energieversorgung und Wirkungsgrad',
        description:
          'Kraftwerke, Energieumwandlungsketten, Wirkungsgrad und erneuerbare Energien vergleichen.',
      },
    ],
  },
  {
    id: 'chemie',
    subject: 'Chemie',
    aliases: ['Chemie', 'Chemistry'],
    topics: [
      {
        id: 'atombau-periodensystem',
        title: 'Atombau und Periodensystem',
        description:
          'Atome aus Protonen, Neutronen und Elektronen aufbauen, das Schalenmodell nutzen und Elemente im Periodensystem einordnen.',
      },
      {
        id: 'chemische-bindung',
        title: 'Chemische Bindung',
        description:
          'Ionenbindung und Elektronenpaarbindung erklären, polare Bindungen und zwischenmolekulare Kräfte erkennen.',
      },
      {
        id: 'saeuren-basen-ph',
        title: 'Säuren, Basen und pH-Wert',
        description:
          'Säuren und Basen an ihren Eigenschaften erkennen, Indikatoren nutzen und den pH-Wert deuten.',
      },
      {
        id: 'salze-neutralisation',
        title: 'Salze und Neutralisation',
        description:
          'Salze aus Säure und Base herstellen, Ionen benennen und Eigenschaften wie Löslichkeit und Leitfähigkeit erklären.',
      },
      {
        id: 'redoxreaktionen',
        title: 'Redoxreaktionen',
        description:
          'Oxidation und Reduktion als Elektronenübergang erklären und einfache Redoxgleichungen aufstellen.',
      },
      {
        id: 'stoffmenge-mol',
        title: 'Stoffmenge und Mol',
        description:
          'Stoffmenge in Mol, molare Masse und Avogadro-Konstante nutzen, um Massen in Reaktionen zu berechnen.',
      },
      {
        id: 'alkane-alkene',
        title: 'Alkane und Alkene',
        description:
          'Die homologe Reihe, Strukturformeln, Eigenschaften und Reaktionen der wichtigsten Kohlenwasserstoffe kennenlernen.',
      },
      {
        id: 'alkohole-carbonsaeuren-ester',
        title: 'Alkohole, Carbonsäuren und Ester',
        description:
          'Funktionelle Gruppen benennen, Herstellung und Eigenschaften erklären und Ester als Duftstoffe erkennen.',
      },
      {
        id: 'kunststoffe',
        title: 'Kunststoffe',
        description:
          'Polymerisation, Eigenschaften und Verwendung von Kunststoffen sowie Recycling und Mikroplastik bewerten.',
      },
      {
        id: 'energie-reaktionen',
        title: 'Energie bei chemischen Reaktionen',
        description:
          'Exotherme und endotherme Reaktionen, Aktivierungsenergie und die Wirkung von Katalysatoren erklären.',
      },
      {
        id: 'elektrochemie',
        title: 'Elektrochemie: Batterie und Elektrolyse',
        description:
          'Galvanische Zelle und Elektrolyse beschreiben und die Umwandlung zwischen chemischer und elektrischer Energie erklären.',
      },
    ],
  },
  {
    id: 'biologie',
    subject: 'Biologie',
    aliases: ['Biologie', 'Bio', 'Biology'],
    topics: [
      {
        id: 'zelle-zellteilung',
        title: 'Zelle und Zellteilung',
        description:
          'Bau von Pflanzen-, Tier- und Bakterienzellen vergleichen sowie Mitose und Meiose beschreiben.',
      },
      {
        id: 'dna-proteinbiosynthese',
        title: 'DNA und Proteinbiosynthese',
        description:
          'Aufbau der DNA, Replikation und die Entstehung von Proteinen aus der Erbinformation erklären.',
      },
      {
        id: 'vererbung-mendel',
        title: 'Vererbung nach Mendel',
        description:
          'Dominant-rezessive Erbgänge mit Kreuzungsschemata vorhersagen und die mendelschen Regeln anwenden.',
      },
      {
        id: 'humangenetik-gentechnik',
        title: 'Humangenetik und Gentechnik',
        description:
          'Stammbäume auswerten, Erbkrankheiten erklären und Chancen und Risiken der Gentechnik bewerten.',
      },
      {
        id: 'evolution',
        title: 'Evolution',
        description:
          'Fossilien, Selektion, Anpassung und Artbildung als Belege und Mechanismen der Evolution erklären.',
      },
      {
        id: 'nervensystem-sinne',
        title: 'Nervensystem und Sinne',
        description:
          'Bau und Funktion von Nervenzellen, Synapsen, Gehirn und Reflexen beschreiben.',
      },
      {
        id: 'hormone-regulation',
        title: 'Hormone und Regulation',
        description:
          'Hormone als Botenstoffe erklären und Regelkreise wie den Blutzucker mit Insulin und Glukagon beschreiben.',
      },
      {
        id: 'immunsystem-gesundheit',
        title: 'Immunsystem und Gesundheit',
        description:
          'Angeborene und erworbene Abwehr, Impfung, Antibiotika und Allergien verstehen.',
      },
      {
        id: 'oekologie-stoffkreislaeufe',
        title: 'Ökologie und Stoffkreisläufe',
        description:
          'Ökosysteme, Nahrungsnetze, Energiefluss und Kohlenstoffkreislauf beschreiben und Umweltschutz bewerten.',
      },
    ],
  },
  {
    id: 'geschichte',
    subject: 'Geschichte',
    aliases: ['Geschichte', 'History'],
    topics: [
      {
        id: 'erster-weltkrieg',
        title: 'Erster Weltkrieg und Versailler Vertrag',
        description:
          'Ursachen, Verlauf und Folgen des Ersten Weltkriegs sowie Ziele und Kritik am Versailler Vertrag.',
      },
      {
        id: 'weimarer-republik',
        title: 'Weimarer Republik',
        description:
          'Demokratie und Krisen zwischen 1919 und 1933: Inflation, Weltwirtschaftskrise und das Ende der Republik.',
      },
      {
        id: 'nationalsozialismus',
        title: 'Nationalsozialismus: Ideologie und Machtergreifung',
        description:
          'NS-Ideologie, Propaganda und Führerkult sowie die Auflösung der Demokratie 1933.',
      },
      {
        id: 'zweiter-weltkrieg',
        title: 'Zweiter Weltkrieg',
        description:
          'Verlauf, Wendepunkte und Folgen des Zweiten Weltkriegs von 1939 bis 1945.',
      },
      {
        id: 'holocaust-widerstand',
        title: 'Holocaust und Widerstand',
        description:
          'Verfolgung und Völkermord an Juden, Sinti und Roma und anderen Gruppen, Widerstand und Erinnerungskultur.',
      },
      {
        id: 'besatzung-teilung',
        title: 'Deutschland 1945 bis 1949: Besatzung und Teilung',
        description:
          'Potsdamer Konferenz, Entnazifizierung, Berliner Blockade und die Gründung von BRD und DDR.',
      },
      {
        id: 'kalter-krieg',
        title: 'Kalter Krieg',
        description:
          'Ost-West-Konflikt, Kuba-Krise, Wettrüsten und der Bau der Berliner Mauer 1961.',
      },
      {
        id: 'ddr-alltag',
        title: 'Leben in der DDR',
        description:
          'Staat und Wirtschaft der DDR, Alltag, Jugend, Opposition und die Arbeit der Stasi.',
      },
      {
        id: 'wende-wiedervereinigung',
        title: 'Friedliche Revolution und Wiedervereinigung',
        description:
          'Proteste, Mauerfall 1989 und die deutsche Einheit 1990.',
      },
      {
        id: 'europa-welt-nach-1945',
        title: 'Europa und die Welt nach 1945',
        description:
          'Europäische Einigung, NATO und UNO sowie Globalisierung und ihre Folgen.',
      },
    ],
  },
  {
    id: 'politik',
    subject: 'Politik',
    aliases: [
      'Politik',
      'Politik/Wirtschaft',
      'Politik und Wirtschaft',
      'Gemeinschaftskunde',
      'Sozialkunde',
      'Gesellschaftslehre',
      'Politische Bildung',
    ],
    topics: [
      {
        id: 'grundrechte-demokratie',
        title: 'Grundrechte und Demokratie',
        description:
          'Artikel 1 und 20 des Grundgesetzes, Volkssouveränität und Gewaltenteilung.',
      },
      {
        id: 'wahlen-parteien',
        title: 'Wahlen und Parteien',
        description:
          'Aufgaben der Parteien, Wahlsystem, Wahlkampf und die Bildung von Mehrheiten und Koalitionen.',
      },
      {
        id: 'parlament-regierung',
        title: 'Bundestag, Bundesrat und Regierung',
        description:
          'Wie ein Gesetz entsteht und welche Aufgaben Parlament, Länderkammer und Bundesregierung haben.',
      },
      {
        id: 'foederalismus',
        title: 'Föderalismus',
        description: 'Aufgaben von Bund und Ländern, Länderhoheit und Finanzausgleich.',
      },
      {
        id: 'rechtsstaat-gerichte',
        title: 'Rechtsstaat und Gerichte',
        description:
          'Rechtsordnung, Aufbau und Aufgaben der Gerichte sowie wichtige Regeln des Jugendrechts.',
      },
      {
        id: 'sozialstaat',
        title: 'Sozialstaat',
        description:
          'Sozialversicherungen, Solidarprinzip und die Herausforderungen des demografischen Wandels.',
      },
      {
        id: 'markt-preisbildung',
        title: 'Markt und Preisbildung',
        description:
          'Angebot und Nachfrage, Gleichgewichtspreis und die Rolle des Wettbewerbs.',
      },
      {
        id: 'soziale-marktwirtschaft',
        title: 'Soziale Marktwirtschaft',
        description:
          'Wirtschaftsordnung, Aufgaben des Staates und Konjunktur am Beispiel Deutschlands.',
      },
      {
        id: 'geld-inflation',
        title: 'Geld und Inflation',
        description:
          'Aufgaben der Europäischen Zentralbank, Geldwert und die Folgen von Inflation.',
      },
      {
        id: 'medien-meinung',
        title: 'Medien und öffentliche Meinung',
        description:
          'Pressefreiheit, Medienvielfalt, Meinungsbildung und der Umgang mit Falschnachrichten.',
      },
      {
        id: 'internationale-politik',
        title: 'Internationale Politik und Globalisierung',
        description:
          'UNO, EU, Welthandel und globale Herausforderungen wie Klimaschutz und Migration.',
      },
    ],
  },
  {
    id: 'erdkunde',
    subject: 'Erdkunde',
    aliases: ['Erdkunde', 'Geografie', 'Geographie', 'Geography'],
    topics: [
      {
        id: 'plattentektonik-naturrisiken',
        title: 'Plattentektonik und Naturrisiken',
        description:
          'Erdbeben, Vulkane und Tsunamis als Folgen von Plattenbewegungen erklären und Schutzmaßnahmen bewerten.',
      },
      {
        id: 'klimazonen-klimawandel',
        title: 'Klimazonen und Klimawandel',
        description:
          'Klimadiagramme auswerten, den Treibhauseffekt erklären und Folgen des Klimawandels beschreiben.',
      },
      {
        id: 'landwirtschaft-welternaehrung',
        title: 'Landwirtschaft und Welternährung',
        description:
          'Formen der Landwirtschaft vergleichen, Ursachen von Hunger analysieren und nachhaltige Lösungen bewerten.',
      },
      {
        id: 'ressourcen-energie',
        title: 'Ressourcen und Energieversorgung',
        description:
          'Fossile und erneuerbare Energieträger, Rohstoffe und die Folgen ihrer Nutzung.',
      },
      {
        id: 'urbanisierung-stadtentwicklung',
        title: 'Urbanisierung und Stadtentwicklung',
        description:
          'Stadtstruktur, Megastädte und den Gegensatz zwischen Stadt und Land untersuchen.',
      },
      {
        id: 'industrie-standorte',
        title: 'Industrie und Standortfaktoren',
        description:
          'Standortfaktoren, Industriegebiete und den Wandel in der Industrie erklären.',
      },
      {
        id: 'globalisierung-welthandel',
        title: 'Globalisierung und Welthandel',
        description:
          'Arbeitsteilung, Transportwege und globale Ungleichheiten beschreiben.',
      },
      {
        id: 'entwicklungsunterschiede',
        title: 'Entwicklungsunterschiede',
        description:
          'Indikatoren wie den Human Development Index nutzen und Ursachen sowie Wege der Entwicklung diskutieren.',
      },
      {
        id: 'europa-raeume',
        title: 'Europa: Räume und Regionalentwicklung',
        description:
          'Naturräume, Wirtschaft und regionale Unterschiede in Europa vergleichen.',
      },
    ],
  },
  {
    id: 'informatik',
    subject: 'Informatik',
    aliases: ['Informatik', 'IT', 'EDV'],
    topics: [
      {
        id: 'algorithmen-struktogramme',
        title: 'Algorithmen und Struktogramme',
        description:
          'EVA-Prinzip, Abläufe, Verzweigungen und Schleifen als Struktogramm oder Pseudocode darstellen.',
      },
      {
        id: 'variablen-datentypen',
        title: 'Variablen und Datentypen',
        description:
          'Werte in Variablen speichern, Eingaben und Ausgaben umsetzen und mit Zahlen und Texten arbeiten.',
      },
      {
        id: 'kontrollstrukturen',
        title: 'Kontrollstrukturen',
        description:
          'Bedingungen mit if/else und Wiederholungen mit for- und while-Schleifen programmieren.',
      },
      {
        id: 'funktionen-module',
        title: 'Funktionen und Module',
        description:
          'Code in Funktionen mit Parametern und Rückgabewerten gliedern und wiederverwenden.',
      },
      {
        id: 'listen-arrays',
        title: 'Listen und Arrays',
        description: 'Daten in Listen speichern, durchlaufen, suchen und sortieren.',
      },
      {
        id: 'zahlensysteme-codierung',
        title: 'Zahlensysteme und Codierung',
        description:
          'Binär- und Hexadezimalsystem umrechnen, Bits und Bytes erklären und Zeichen kodieren.',
      },
      {
        id: 'netzwerke-internet',
        title: 'Netzwerke und Internet',
        description:
          'Client-Server-Prinzip, IP-Adressen, DNS und HTTP(S) erklären.',
      },
      {
        id: 'datenbanken-sql',
        title: 'Datenbanken und SQL',
        description:
          'Tabellen mit Schlüsseln aufbauen und Daten mit SELECT, WHERE und JOIN abfragen.',
      },
      {
        id: 'datenschutz-sicherheit',
        title: 'Datenschutz und Sicherheit',
        description:
          'Passwörter, Schadsoftware, Datenschutz und Urheberrecht im Alltag richtig handhaben.',
      },
    ],
  },
  {
    id: 'franzoesisch',
    subject: 'Französisch',
    aliases: ['Französisch', 'Franzoesisch', 'Franz', 'French'],
    topics: [
      {
        id: 'passe-compose-imparfait',
        title: 'Passé composé und imparfait',
        description:
          'Vergangenheitszeiten bilden und den Unterschied zwischen abgeschlossener Handlung und Beschreibung erklären.',
      },
      {
        id: 'futur-conditionnel',
        title: 'Futur simple und conditionnel',
        description:
          'Zukunft und höfliche Wünsche ausdrücken und die Bildungsregeln sicher anwenden.',
      },
      {
        id: 'pronomen',
        title: 'Pronomen: COD, COI, y und en',
        description:
          'Objektpronomen erkennen, ersetzen und an der richtigen Stelle im Satz einsetzen.',
      },
      {
        id: 'relativsaetze',
        title: 'Relativsätze mit qui, que, où',
        description:
          'Personen, Sachen und Orte mit Relativpronomen verbinden und Sätze erweitern.',
      },
      {
        id: 'unregelmaessige-verben',
        title: 'Unregelmäßige Verben',
        description:
          'Wichtige Verben wie aller, faire, prendre, venir und voir in den Zeiten bilden.',
      },
      {
        id: 'verneinung-fragen',
        title: 'Verneinung und Fragen',
        description:
          'Mit ne … pas, ne … plus und ne … jamais verneinen und verschiedene Frageformen bilden.',
      },
      {
        id: 'leseverstehen-wortschatz',
        title: 'Leseverstehen und Wortschatz',
        description:
          'Texte erschließen, Wortschatz zu Alltag, Schule und Freizeit anwenden und unbekannte Wörter ableiten.',
      },
      {
        id: 'schreiben-sprachmittlung',
        title: 'Schreiben und Sprachmittlung',
        description:
          'Kurze Texte, E-Mails und Meinungen schreiben und deutsche Inhalte auf Französisch zusammenfassen.',
      },
    ],
  },
  {
    id: 'spanisch',
    subject: 'Spanisch',
    aliases: ['Spanisch', 'Span', 'Spanish'],
    topics: [
      {
        id: 'ser-estar-hay',
        title: 'Ser, estar y hay',
        description:
          'Die Verben ser, estar und hay richtig unterscheiden und Orts- und Zustandsangaben machen.',
      },
      {
        id: 'presente',
        title: 'Presente regular e irregular',
        description:
          'Regelmäßige und unregelmäßige Verben im Präsens bilden und im Alltag anwenden.',
      },
      {
        id: 'vergangenheit',
        title: 'Pretérito perfecto e indefinido',
        description:
          'Vergangenes mit dem pretérito perfecto und dem pretérito indefinido ausdrücken.',
      },
      {
        id: 'reflexive-verben-pronomen',
        title: 'Verbos reflexivos y pronombres',
        description:
          'Reflexive Verben und Objektpronomen bilden und richtig im Satz platzieren.',
      },
      {
        id: 'verneinung-fragen',
        title: 'La negación y las preguntas',
        description:
          'Verneinungen mit no und Fragen mit Fragewörtern bilden, beantworten und richtig schreiben.',
      },
      {
        id: 'leseverstehen-wortschatz',
        title: 'Comprensión de texto y vocabulario',
        description:
          'Texte lesen, Hauptaussagen verstehen und Wortschatz zu Alltag, Familie und Freizeit nutzen.',
      },
      {
        id: 'schreiben-sprachmittlung',
        title: 'Expresión escrita y mediación',
        description:
          'Kurze Texte und E-Mails schreiben und deutsche Inhalte auf Spanisch zusammenfassen.',
      },
    ],
  },
  {
    id: 'latein',
    subject: 'Latein',
    aliases: ['Latein', 'Latin'],
    topics: [
      {
        id: 'kasus-deklinationen',
        title: 'Kasus und Deklinationen',
        description:
          'Nominativ, Genitiv, Dativ, Akkusativ und Ablativ bestimmen und die wichtigsten Deklinationen sicher erkennen.',
      },
      {
        id: 'verben-tempora',
        title: 'Verben und Tempusformen',
        description: 'Präsens, Imperfekt, Perfekt und Futur bilden und übersetzen.',
      },
      {
        id: 'aci',
        title: 'AcI (Accusativus cum infinitivo)',
        description:
          'Den AcI erkennen, wörtlich übersetzen und mit einem dass-Satz wiedergeben.',
      },
      {
        id: 'partizipialkonstruktionen',
        title: 'Partizipialkonstruktionen',
        description:
          'Participium coniunctum und Ablativus absolutus erkennen und in Nebensätze umwandeln.',
      },
      {
        id: 'konjunktiv-nebensaetze',
        title: 'Konjunktiv und Nebensätze',
        description:
          'ut-Sätze, cum-Sätze und irreale Bedingungssätze erkennen und übersetzen.',
      },
      {
        id: 'pronomen-satzstruktur',
        title: 'Pronomen und Satzstruktur',
        description:
          'Personal-, Relativ- und Demonstrativpronomen bestimmen und den Satzbau analysieren.',
      },
      {
        id: 'uebersetzen-textverstaendnis',
        title: 'Übersetzen und Textverständnis',
        description:
          'Lektionstexte erschließen, Wörter zuordnen und Inhalt sowie Hintergrund verstehen.',
      },
    ],
  },
  {
    id: 'ethik',
    subject: 'Ethik',
    aliases: ['Ethik', 'Werte und Normen', 'Praktische Philosophie', 'Philosophie'],
    topics: [
      {
        id: 'gewissen-verantwortung',
        title: 'Gewissen und Verantwortung',
        description:
          'Was das Gewissen leitet und wie du Verantwortung für dein Handeln übernimmst.',
      },
      {
        id: 'menschenwuerde-menschenrechte',
        title: 'Menschenwürde und Menschenrechte',
        description:
          'Warum die Menschenwürde unantastbar ist und was die Menschenrechte im Alltag bedeuten.',
      },
      {
        id: 'glueck-gutes-leben',
        title: 'Glück und gutes Leben',
        description:
          'Glücksvorstellungen vergleichen und überlegen, was ein gutes Leben ausmacht.',
      },
      {
        id: 'freiheit-entscheidungen',
        title: 'Freiheit und Entscheidungen',
        description:
          'Freiheit, Verantwortung und Grenzen am Beispiel von Entscheidungen und Regeln diskutieren.',
      },
      {
        id: 'religionen-weltanschauungen',
        title: 'Religionen und Weltanschauungen',
        description:
          'Die großen Religionen und Weltanschauungen vergleichen und respektvoll über Unterschiede sprechen.',
      },
      {
        id: 'medizinethik',
        title: 'Medizinethik',
        description:
          'Ethische Fragen am Anfang und Ende des Lebens wie Organspende und Sterbehilfe abwägen.',
      },
      {
        id: 'umweltethik',
        title: 'Umweltethik und Zukunft',
        description:
          'Verantwortung für Natur und nachfolgende Generationen am Beispiel Klimaschutz und Konsum diskutieren.',
      },
    ],
  },
  {
    id: 'religion',
    subject: 'Religion',
    aliases: [
      'Religion',
      'Katholische Religion',
      'Evangelische Religion',
      'Religionslehre',
      'Reli',
    ],
    topics: [
      {
        id: 'gottesbilder',
        title: 'Gottesbilder und Gottesfrage',
        description:
          'Vorstellungen von Gott vergleichen und über Zweifel und Glauben sprechen.',
      },
      {
        id: 'bibel-auslegung',
        title: 'Bibel und Auslegung',
        description:
          'Aufbau und Entstehung der Bibel erklären und Texte auslegen.',
      },
      {
        id: 'jesus-handeln',
        title: 'Jesus und sein Handeln',
        description:
          'Das Wirken Jesu, Gleichnisse und die Bergpredigt verstehen und deuten.',
      },
      {
        id: 'kirche-geschichte',
        title: 'Kirche und Kirchengeschichte',
        description:
          'Ursprung und Entwicklung der Kirche erklären und aktuelle Herausforderungen beschreiben.',
      },
      {
        id: 'weltreligionen',
        title: 'Weltreligionen im Vergleich',
        description:
          'Judentum, Christentum, Islam und weitere Religionen vergleichen und Gemeinsamkeiten erkennen.',
      },
      {
        id: 'ethik-verantwortung',
        title: 'Ethik und Verantwortung',
        description:
          'Christliche Maßstäbe für Entscheidungen zu Frieden, Gerechtigkeit und Umwelt anwenden.',
      },
    ],
  },
  {
    id: 'kunst',
    subject: 'Kunst',
    aliases: ['Kunst', 'Bildende Kunst', 'Art'],
    topics: [
      {
        id: 'bildanalyse',
        title: 'Bildanalyse und Beschreibung',
        description:
          'Kunstwerke genau beschreiben, formal aufbauen und mit Fachbegriffen deuten.',
      },
      {
        id: 'farbenlehre',
        title: 'Farbenlehre',
        description:
          'Farbkreis, Farbkontraste und Farbwirkung verstehen und gezielt einsetzen.',
      },
      {
        id: 'perspektive-raum',
        title: 'Perspektive und Raum',
        description:
          'Zentral- und Vogelperspektive, Fluchtpunkte und Schatten einsetzen, um Räumlichkeit darzustellen.',
      },
      {
        id: 'grafik-design',
        title: 'Grafik und Design',
        description:
          'Plakat, Logo und Schrift gestalten und Gestaltungsmittel wie Kontrast, Raster und Komposition anwenden.',
      },
      {
        id: 'kunstgeschichte',
        title: 'Kunstgeschichte: Epochen',
        description:
          'Wichtige Epochen vom Mittelalter bis zur Moderne sowie Merkmale und bekannte Werke einordnen.',
      },
      {
        id: 'praxis',
        title: 'Praxis: Zeichnen, Malen, Plastik',
        description:
          'Eigene Ideen mit Bleistift, Farbe und Material umsetzen und den Arbeitsprozess reflektieren.',
      },
    ],
  },
  {
    id: 'musik',
    subject: 'Musik',
    aliases: ['Musik', 'Music'],
    topics: [
      {
        id: 'notenlehre-rhythmus',
        title: 'Notenlehre und Rhythmus',
        description:
          'Noten im Violin- und Bassschlüssel lesen sowie Notenwerte und Taktarten verstehen.',
      },
      {
        id: 'intervalle-akkorde',
        title: 'Intervalle und Akkorde',
        description:
          'Intervalle bestimmen und Dur- und Mollakkorde sowie Dreiklänge bilden.',
      },
      {
        id: 'musikgeschichte',
        title: 'Musikgeschichte',
        description:
          'Epochen der Musik vom Mittelalter bis zur Moderne mit typischen Merkmalen und Komponisten kennenlernen.',
      },
      {
        id: 'formen-analyse',
        title: 'Formen und Analyse',
        description:
          'Liedformen, Sonaten und weitere Formen erkennen und Musikstücke mit Fachbegriffen analysieren.',
      },
      {
        id: 'instrumente-orchester',
        title: 'Instrumentenkunde und Orchester',
        description:
          'Instrumente, Klangfamilien und die Besetzung eines Orchesters kennen.',
      },
      {
        id: 'musik-alltag-medien',
        title: 'Musik in Alltag und Medien',
        description:
          'Funktionen von Musik in Werbung, Film und Konzert untersuchen und beurteilen.',
      },
    ],
  },
  {
    id: 'wirtschaft',
    subject: 'Wirtschaft',
    aliases: ['Wirtschaft', 'Wirtschaft/Recht', 'Wirtschaft und Recht', 'Wirtschaftslehre', 'Ökonomie'],
    topics: [
      {
        id: 'wirtschaftsordnung',
        title: 'Wirtschaftsordnung und soziale Marktwirtschaft',
        description:
          'Grundlagen der Wirtschaftsordnung und die Rolle des Staates in der sozialen Marktwirtschaft erklären.',
      },
      {
        id: 'markt-preisbildung',
        title: 'Markt und Preisbildung',
        description: 'Angebot, Nachfrage und Preisbildung am Markt erklären.',
      },
      {
        id: 'unternehmen-produktion',
        title: 'Unternehmen und Produktion',
        description:
          'Aufgaben, Ziele und Aufbau von Unternehmen sowie die Produktionsfaktoren beschreiben.',
      },
      {
        id: 'haushalt-finanzen',
        title: 'Haushalt und Finanzen',
        description:
          'Einnahmen, Ausgaben, Sparen und Kredite im privaten Haushalt planen.',
      },
      {
        id: 'arbeitsmarkt-beruf',
        title: 'Arbeitsmarkt und Beruf',
        description:
          'Arbeitsmarkt, Tarifverträge, Mitbestimmung und Wege nach der Schule wie Ausbildung und Studium kennenlernen.',
      },
      {
        id: 'geld-konjunktur',
        title: 'Geld und Konjunktur',
        description:
          'Inflation, Zinsen, Zentralbank und die Folgen wirtschaftlicher Krisen erklären.',
      },
    ],
  },
];

/** Normalises a subject name so "Politik/Wirtschaft" and "politik wirtschaft" match. */
export function subjectPackageKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '');
}

/** Finds the offline topic package for a subject name; null if none exists. */
export function findTopicPackage(subjectName) {
  const key = subjectPackageKey(subjectName);
  if (!key) return null;
  return (
    TOPIC_PACKAGES.find((pkg) =>
      [pkg.subject, ...(pkg.aliases || [])].some((alias) => subjectPackageKey(alias) === key),
    ) || null
  );
}

function packageId(prefix) {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

const titleKey = (value) =>
  String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Counts how many topics of a package are already in a subject's trainer list. */
export function packageTopicStatus(trainerTopics, subjectId, pkg) {
  const list = Array.isArray(trainerTopics) ? trainerTopics : [];
  if (!subjectId || !pkg || !Array.isArray(pkg.topics)) {
    return { total: 0, present: 0, missing: 0 };
  }
  const existing = new Set(
    list.filter((topic) => topic?.subjectId === subjectId).map((topic) => titleKey(topic.title)),
  );
  const keys = new Set();
  for (const topic of pkg.topics) {
    const title = String(topic?.title || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    const key = titleKey(title);
    if (key) keys.add(key);
  }
  let present = 0;
  for (const key of keys) {
    if (existing.has(key)) present += 1;
  }
  return { total: keys.size, present, missing: keys.size - present };
}

/**
 * Adds all package topics that are not yet in the subject's trainer topic list.
 * Existing topics (own, from notes or materials, or earlier imports) stay
 * untouched; duplicates are skipped case-insensitively.
 */
export function mergePackageTopics(
  trainerTopics,
  subjectId,
  pkg,
  { now = new Date().toISOString(), makeId = packageId } = {},
) {
  const list = Array.isArray(trainerTopics) ? trainerTopics : [];
  if (!subjectId || !pkg || !Array.isArray(pkg.topics)) {
    return { topics: [...list], added: [], skipped: 0, addedCount: 0, skippedCount: 0 };
  }
  const existing = new Set(
    list.filter((topic) => topic?.subjectId === subjectId).map((topic) => titleKey(topic.title)),
  );
  const records = [];
  const added = [];
  let skipped = 0;
  for (const topic of pkg.topics) {
    const title = String(topic?.title || '').replace(/\s+/g, ' ').trim().slice(0, 90);
    const key = titleKey(title);
    if (!key) continue;
    if (existing.has(key)) {
      skipped += 1;
      continue;
    }
    existing.add(key);
    records.push({
      id: makeId('trainer-topic'),
      subjectId,
      title,
      source: TOPIC_PACKAGE_SOURCE,
      createdAt: now,
      updatedAt: now,
    });
    added.push(title);
  }
  return {
    topics: [...list, ...records],
    added,
    skipped,
    addedCount: added.length,
    skippedCount: skipped,
  };
}
