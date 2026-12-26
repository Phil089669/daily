/**
 * Runde 41: Schreibtraining Deutsch – Erörterung, Textanalyse, Bericht und
 * Beschreibung. Eigene Übungsaufgaben und selbst geschriebene Beispieltexte,
 * keine amtlichen Originalaufgaben. Die App benotet Stil und Inhalt nicht.
 */

export default [
  {
    id: 'de-erorterung',
    fach: 'Deutsch',
    fachId: 'deutsch',
    sprache: 'de',
    sorte: 'Erörterung',
    titel: 'Erörterung: Sollten Handys im Unterricht eingeschränkt werden?',
    kurz:
      'Nimm Stellung zur Handynutzung in der Schule: Pro- und Contra-Argumente abwägen und eine klare Position begründen.',
    zeitMinuten: 90,
    wortrahmen: { min: 250, max: 350 },
    aufgabe:
      'In deiner Schule wird diskutiert, ob Handys im Unterricht und in den Pausen eingeschränkt werden sollen. Schreibe eine Erörterung. Bearbeite zuerst die Pro- und Contra-Argumente, entscheide dich für eine Position und begründe sie mit Beispielen. Nutze die Notizen aus dem Material als Anregung, du darfst eigene Argumente ergänzen.',
    materialTitel: 'Material: Notizen zur Diskussion (erfundene Schulsituation)',
    material: `Pro:
- Lern-Apps können Vokabeln abfragen oder Formeln zeigen.
- Im Notfall ist ein Handy praktisch.
- Handys gehören zum Alltag und werden später gebraucht.

Contra:
- Nachrichten und Spiele lenken vom Unterricht ab.
- In den Pausen reden viele weniger miteinander.
- Fotos und Videos können Mitschülerinnen und Mitschüler bloßstellen.

Mögliche Regel: Handys im Unterricht nur mit Erlaubnis der Lehrkraft, in den Pausen frei.`,
    aufbau: [
      {
        teil: 'Einleitung',
        absatz: 'Absatz 1',
        titel: 'Thema, Anlass und Haltung',
        inhalt:
          'Nenne das Thema und den Anlass der Diskussion (Handynutzung in der Schule). Erkläre in einem Satz, warum das Thema wichtig ist, und deute deine Haltung an.',
        tipp: 'Keine lange Vorrede: Nach zwei bis drei Sätzen weiß der Leser, worum es geht.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Erstes Argument dafür',
        inhalt:
          'Formuliere eine These, erkläre sie in zwei bis drei Sätzen und nenne ein Beispiel aus dem Schulalltag.',
        tipp: 'Ein Absatz = ein Gedanke. Bleib beim Argument, bevor du das nächste nennst.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Zweites Argument oder Gegenargument entkräften',
        inhalt:
          'Nimm das stärkste Pro-Argument auf und erkläre, warum es Grenzen hat oder wie man es sinnvoll regeln kann.',
        tipp: 'Nutze „zwar … aber …“ oder „einerseits … andererseits …“, damit der Zusammenhang klar wird.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 4',
        titel: 'Gegenposition und Kompromiss',
        inhalt:
          'Nenne die wichtigste Gegenposition und widerlege sie mit einem Gegenargument. Formuliere danach eine Bedingung oder einen Kompromiss.',
        tipp: 'Nimm die Gegenposition ernst. Wer sie übertrieben darstellt, wirkt nicht überzeugend.',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 5',
        titel: 'Fazit und Ausblick',
        inhalt:
          'Beantworte die Ausgangsfrage klar mit deiner Position. Fasse die wichtigsten Gründe in einem Satz zusammen und gib einen kurzen Appell oder Ausblick.',
        tipp: 'Kein neues Argument im Schluss. Was nicht in den Hauptteil passt, gehört nicht ans Ende.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Einleitung',
        saetze: [
          'In der Schule wird derzeit diskutiert, ob ...',
          'Immer mehr Schulen verbieten ..., deshalb lohnt ein Blick auf ...',
          'Dazu lässt sich sagen, dass ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'Ein wichtiges Argument für ... ist ...',
          'Dafür spricht, dass ...',
          'Zwar ..., aber ...',
          'Ein Beispiel aus meinem Schulalltag zeigt ...',
          'Einerseits ..., andererseits ...',
          'Dagegen lässt sich einwenden, dass ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'Insgesamt komme ich zu dem Schluss, dass ...',
          'Aus diesen Gründen halte ich ... für sinnvoll.',
          'Abschließend sollte man deshalb ...',
        ],
      },
    ],
    beispieltext: `Seit einigen Jahren gehören Smartphones zum Alltag fast aller Schülerinnen und Schüler. In der Schule wird deshalb diskutiert, ob Handys im Unterricht und in den Pausen eingeschränkt werden sollen. Ich halte klare Regeln für sinnvoll, die Handys im Unterricht nur als Lernwerkzeug erlauben.

Ein wichtiges Argument für eine Einschränkung ist die Ablenkung. Schon ein kurzes Klingeln oder eine Nachricht auf dem Display unterbricht die Konzentration. Wer gerade eine Aufgabe löst, braucht oft mehrere Minuten, um wieder in den Gedankengang zu finden. Im Unterricht stört ein klingelndes Handy außerdem die ganze Klasse. Ein Beispiel aus meiner Schule zeigt das: Seit die Geräte in den ersten beiden Stunden in einer Box bleiben, arbeiten viele ruhiger.

Natürlich haben Handys auch Vorteile. Lern-Apps können Vokabeln abfragen oder Formeln zeigen, und im Notfall ist ein Handy praktisch. Diesen Nutzen kann man erhalten, ohne die Geräte ständig offen zu lassen. Lehrkräfte können eine erlaubte Lern-App gezielt freigeben. Für Notfälle reicht ein Handy im Sekretariat oder bei der Lehrkraft.

Ein weiterer Punkt ist die Pause. Hier sprechen sich viele für ein freies Handy aus, weil man Musik hören oder Freunde erreichen möchte. Doch wer nur auf den Bildschirm schaut, bewegt sich weniger und redet seltener miteinander. Eine Regel, die Handys in den Pausen erlaubt, aber in den Unterrichtsstunden einschränkt, wäre deshalb ein guter Kompromiss. In den Klassenräumen gilt: Handy aus, außer die Lehrkraft erlaubt es für eine Aufgabe.

Insgesamt komme ich zu dem Schluss, dass Schulen klare Regeln brauchen. Handys sollten im Unterricht nicht offen auf dem Tisch liegen. Wenn die Schule Lernzeiten schützt und Ausnahmen sinnvoll regelt, können die Geräte helfen, ohne den Unterricht zu stören.`,
    pruefliste: [
      {
        id: 'haltung',
        punkt: 'Deine Haltung wird im Text klar',
        gut: '„Ich halte klare Regeln für sinnvoll, die Handys im Unterricht nur als Lernwerkzeug erlauben.“',
        schlecht: '„Handys sind ein großes Thema, über das man diskutieren kann.“',
      },
      {
        id: 'absatz',
        punkt: 'Ein Absatz enthält einen Gedanken',
        gut: 'Absatz 2 erklärt nur das Argument Ablenkung und bringt ein Beispiel.',
        schlecht: 'Ein Absatz behandelt Ablenkung, Pausen, Kosten und Hausaufgaben gleichzeitig.',
      },
      {
        id: 'argument',
        punkt: 'Argument mit Erklärung und Beispiel',
        gut: '„Wer eine Nachricht liest, braucht danach oft mehrere Minuten für den nächsten Gedanken.“',
        schlecht: '„Handys sind einfach schlecht.“',
      },
      {
        id: 'gegenargument',
        punkt: 'Du nimmst die Gegenposition ernst',
        gut: '„Zwar können Handys im Notfall helfen, doch dafür reicht ein Handy im Sekretariat.“',
        schlecht: '„Wer Handys verbietet, hat keine Ahnung.“',
      },
      {
        id: 'verknuepfung',
        punkt: 'Du verknüpfst Sätze und Argumente',
        gut: '„Einerseits helfen Lern-Apps, andererseits lenken offene Apps ab.“',
        schlecht: '„Handys helfen. Handys stören. Und dann noch dies.“',
      },
      {
        id: 'schluss',
        punkt: 'Der Schluss zieht ein Fazit ohne neues Argument',
        gut: '„Insgesamt komme ich zu dem Schluss, dass klare Regeln nötig sind.“',
        schlecht: '„Außerdem sollte die Schule neue Tablets kaufen. Damit bin ich fertig.“',
      },
      {
        id: 'sprache',
        punkt: 'Du schreibst sachlich und in vollständigen Sätzen',
        gut: '„Schulen sollten klare Regeln formulieren, weil sie Lernzeit schützen.“',
        schlecht: '„Handys voll nervig, keine Zeit mehr, lol.“',
      },
    ],
  },
  {
    id: 'de-textanalyse',
    fach: 'Deutsch',
    fachId: 'deutsch',
    sprache: 'de',
    sorte: 'Textanalyse',
    titel: 'Textanalyse: „Der letzte Zug“',
    kurz:
      'Analysiere einen kurzen literarischen Text: Inhalt, Aufbau, Erzählweise, Sprache und Wirkung mit Belegen.',
    zeitMinuten: 60,
    wortrahmen: { min: 250, max: 350 },
    aufgabe:
      'Analysiere die folgende Kurzgeschichte „Der letzte Zug“. Gehe auf den Inhalt, den Aufbau, die Erzählweise, die Sprache und die Wirkung ein. Belege deine Aussagen mit kurzen Zitaten aus dem Text. Die Kurzgeschichte ist ein eigener Übungstext für diese Aufgabe.',
    materialTitel: 'Kurzgeschichte: Der letzte Zug (eigener Übungstext)',
    material: `Der Bahnsteig war leer. Nur eine alte Lampe flackerte über dem Schild, das den Weg nach Norden zeigte. Jonas zog den Kragen seiner Jacke hoch und sah auf die Uhr. In zwanzig Minuten würde der letzte Zug kommen.

Neben ihm stand eine Frau mit einem kleinen Koffer. Sie hielt einen Umschlag in beiden Händen, als wäre er schwerer als alles andere. „Fahren Sie auch bis zur Endstation?“, fragte sie leise. Jonas nickte. Er wollte nicht reden, doch die Stille zwischen ihnen fühlte sich wie ein dritter Reisender an.

Als der Zug einfuhr, stieg die Frau zuerst ein und setzte sich ans Fenster. Jonas blieb einen Moment auf dem Bahnsteig stehen. Dann sah er, wie sie den Umschlag auf ihren Schoß legte und die Augen schloss. Der Zug wartete. Jonas stieg ein, zwei Türen weiter, und sah durch das Fenster den leeren Bahnsteig kleiner werden.`,
    aufbau: [
      {
        teil: 'Einleitung',
        absatz: 'Absatz 1',
        titel: 'Titel, Textsorte, Thema und Deutungshypothese',
        inhalt:
          'Nenne Titel und Textsorte, fasse das Thema in einem Satz zusammen und formuliere eine Deutungshypothese (was zeigt der Text über die Figuren oder die Stimmung?).',
        tipp: 'Die Deutungshypothese ist dein roter Faden. Du musst sie am Schluss nicht wiederholen, aber alle Absätze stützen sie.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Inhalt in eigenen Worten',
        inhalt:
          'Fasse die Handlung kurz und in der richtigen Reihenfolge zusammen: Wer ist wo, was passiert, wie endet die Szene?',
        tipp: 'Nicht nacherzählen. Drei bis vier Sätze reichen, denn die Analyse ist wichtiger als die Inhaltsangabe.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Aufbau und Erzählweise',
        inhalt:
          'Beschreibe, wie der Text aufgebaut ist (Abschnitte, Steigerung) und aus welcher Perspektive erzählt wird. Achte auf Spannung und Tempo.',
        tipp: 'Prüfe, ob kurze Sätze, Pausen oder ein Perspektivwechsel die Spannung steuern.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 4',
        titel: 'Sprache und Stilmittel',
        inhalt:
          'Untersuche Wortwahl und Satzbau. Nenne auffällige Stilmittel (z. B. Vergleich, Personifikation, Wiederholung) und belege sie mit einem Zitat.',
        tipp: 'Immer das Mittel nennen, die Stelle zitieren und dann erklären, was das Mittel bewirkt.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 5',
        titel: 'Wirkung und Zusammenhang',
        inhalt:
          'Erkläre, wie Aufbau, Sprache und Bilder zusammenwirken. Welche Stimmung entsteht beim Leser, und wie passt das zum Inhalt?',
        tipp: 'Verbinde deine Beobachtungen: „Die kurzen Sätze … lassen die Szene … wirken.“',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 6',
        titel: 'Fazit und Deutung',
        inhalt:
          'Fasse deine wichtigsten Ergebnisse zusammen und beantworte deine Deutungshypothese. Ein kurzer Satz zur eigenen Bewertung ist erlaubt.',
        tipp: 'Keine neuen Textstellen erfinden und nichts behaupten, was nicht im Text steht.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Einleitung',
        saetze: [
          'Die Kurzgeschichte „Der letzte Zug“ handelt von ...',
          'Schon der erste Satz „...“ schafft eine ... Stimmung.',
          'Die Geschichte zeigt, wie ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'Im ersten Absatz wird ... beschrieben.',
          'Auffällig ist, dass ...',
          'In Absatz 2 heißt es: „...“. Das zeigt ...',
          'Der Vergleich „...“ macht deutlich, dass ...',
          'Durch die kurzen Sätze entsteht ...',
          'Die Wiederholung von ... verstärkt ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'Zusammenfassend lässt sich sagen, dass ...',
          'Die Analyse bestätigt die Deutung, dass ...',
          'Der Text überzeugt vor allem durch ...',
        ],
      },
    ],
    beispieltext: `Die Kurzgeschichte „Der letzte Zug“ handelt von einem jungen Mann, der am leeren Bahnhof auf einen Zug wartet und dabei eine kurze, stille Begegnung mit einer Frau erlebt. Schon der erste Satz „Der Bahnsteig war leer“ schafft eine ruhige, fast unheimliche Stimmung. Die Geschichte zeigt, wie Nähe zwischen Fremden entstehen kann, ohne dass viel gesprochen wird.

Am Abend steht Jonas auf dem Bahnsteig und wartet auf den letzten Zug. Neben ihm steht eine Frau mit einem kleinen Koffer und einem Umschlag. Sie fragt leise, ob er bis zur Endstation fährt, und er nickt nur. Als der Zug kommt, steigt sie zuerst ein; Jonas zögert kurz und steigt dann zwei Türen weiter ein.

Der Text ist in drei Abschnitte gegliedert: das Warten auf dem Bahnsteig, die Begegnung mit der Frau und das Einsteigen. Diese Reihenfolge steigert die Spannung, obwohl äußerlich wenig passiert. Erzählt wird in der dritten Person aus Jonas' Sicht; der Leser erfährt seine Gedanken, etwa dass er nicht reden will. Kurze Sätze und Pausen wie „Der Zug wartete.“ halten den Moment an.

Die Sprache ist schlicht und nüchtern. Der kurze Satz „Der Bahnsteig war leer“ öffnet die Szene ohne Erklärung. Der Vergleich „als wäre er schwerer als alles andere“ macht deutlich, wie wichtig der Umschlag für die Frau ist. Auch „die Stille zwischen ihnen fühlte sich wie ein dritter Reisender an“ ist ein Vergleich: Die Stille wirkt fast wie eine eigene Person. Die wörtliche Rede bleibt knapp und vorsichtig.

Durch die kurzen Sätze, die Wiederholung des Wartens und die sparsamen Bilder entsteht eine stille, angespannte Stimmung. Der Leser spürt die Distanz zwischen den Figuren und zugleich ihre vorsichtige Nähe. Das offene Ende passt dazu: Jonas steigt ein, doch die Begegnung bleibt ungeklärt.

Zusammenfassend bestätigt der Text die Deutung, dass genaue Beobachtung und sparsame Sprache wichtiger sind als viele Ereignisse. Die Geschichte überzeugt vor allem durch ihre ruhige Genauigkeit.`,
    pruefliste: [
      {
        id: 'einleitung',
        punkt: 'Einleitung nennt Titel, Textsorte, Thema und Deutungshypothese',
        gut: '„Die Kurzgeschichte ‚Der letzte Zug‘ zeigt, wie Nähe und Distanz zwischen Fremden entstehen.“',
        schlecht: '„In dem Text geht es um einen Zug und eine Frau.“',
      },
      {
        id: 'inhalt',
        punkt: 'Inhalt kurz in eigenen Worten',
        gut: 'Zwei bis vier Sätze fassen die Handlung zusammen, ohne jede Einzelheit zu nacherzählen.',
        schlecht: 'Die Analyse erzählt die ganze Handlung mit allen Uhrzeiten und Bewegungen nach.',
      },
      {
        id: 'belege',
        punkt: 'Aussagen werden mit Textstellen belegt',
        gut: '„Kurze Sätze und Pausen wie ‚Der Zug wartete.‘ halten den Moment an.“',
        schlecht: '„Der Text ist irgendwie spannend geschrieben.“',
      },
      {
        id: 'aufbau',
        punkt: 'Aufbau und Erzählweise werden beschrieben',
        gut: '„Die Szene entwickelt sich vom Warten über die Begegnung bis zum Einsteigen.“',
        schlecht: 'Die Analyse springt ohne Reihenfolge zwischen Anfang, Ende und Sprache hin und her.',
      },
      {
        id: 'sprache',
        punkt: 'Stilmittel werden benannt und erklärt',
        gut: '„Die Stille zwischen ihnen fühlte sich wie ein dritter Reisender an“ ist ein Vergleich: Die Stille wirkt fast wie eine eigene Person.',
        schlecht: '„Da sind halt viele Stilmittel.“',
      },
      {
        id: 'wirkung',
        punkt: 'Du erklärst die Wirkung auf den Leser',
        gut: '„Die kurzen Sätze lassen den Moment still und angespannt wirken.“',
        schlecht: '„Der Text ist gut, weil er gut geschrieben ist.“',
      },
      {
        id: 'fazit',
        punkt: 'Der Schluss fasst die Deutung zusammen',
        gut: '„Zusammenfassend bestätigt der Text die Deutung, dass genaue Beobachtung und sparsame Sprache wichtiger sind als viele Ereignisse.“',
        schlecht: '„Das war meine Textanalyse. Ende.“',
      },
    ],
  },
  {
    id: 'de-bericht',
    fach: 'Deutsch',
    fachId: 'deutsch',
    sprache: 'de',
    sorte: 'Bericht',
    titel: 'Bericht: Schulfest in der Schülerzeitung',
    kurz:
      'Schreibe einen sachlichen Bericht aus Notizen: Überschrift, W-Fragen, Chronologie, Präteritum und Stimmen.',
    zeitMinuten: 45,
    wortrahmen: { min: 150, max: 220 },
    aufgabe:
      'Für die Schülerzeitung schreibst du einen Bericht über das Schulfest deiner Schule. Schreibe eine Überschrift und einen sachlichen Bericht im Präteritum. Beantworte die W-Fragen und übernimm die Notizen aus dem Material. Eine eigene Meinung gehört nicht in den Bericht.',
    materialTitel: 'Material: Notizen zum Schulfest (erfundene Schulsituation)',
    material: `Wann: Samstag, 12. Juni, 14 bis 19 Uhr
Wo: Schulhof, Aula und Turnhalle
Ablauf: 14 Uhr Eröffnung durch die Schulleiterin; danach Spiele, Cafeteria und Theater-AG; 16:30 Uhr Zirkus-AG als Höhepunkt; 18:30 Uhr Tombola
Ergebnis: Rund 600 Gäste; etwa 1.200 Euro für den neuen Schulhof
Stimmen:
- Schulleiterin: „Das Fest hat gezeigt, wie gut wir zusammenarbeiten.“
- Organisator Herr Yilmaz: „Im nächsten Jahr wollen wir noch mehr Klassen einbinden.“`,
    aufbau: [
      {
        teil: 'Überschrift',
        absatz: 'Überschrift',
        titel: 'Aussagekräftiger Titel',
        inhalt:
          'Setze eine kurze, sachliche Überschrift über den Bericht. Sie nennt Anlass und wichtigstes Ergebnis oder Ereignis.',
        tipp: 'Keine Werbesprache und keine Wertung: „Schulfest bringt 1.200 Euro für den neuen Schulhof ein“ statt „Ein mega Tag“.',
      },
      {
        teil: 'Einleitung',
        absatz: 'Absatz 1',
        titel: 'Die W-Fragen',
        inhalt:
          'Beantworte die wichtigsten W-Fragen in einem Absatz: Was ist passiert? Wann? Wo? Wer war beteiligt? Was ist das Ergebnis?',
        tipp: 'Der erste Satz liefert die Kerninformation. Alles Weitere ordnet ein.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Ablauf chronologisch',
        inhalt:
          'Beschreibe den Ablauf in der Reihenfolge der Zeit: Eröffnung, Programm, Höhepunkt. Nenne Uhrzeiten und Stationen.',
        tipp: 'Präteritum und sachliche Verben: „eröffnete“, „fand statt“, „zeigte“, „lockte“.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Ergebnis und Stimmen',
        inhalt:
          'Nenne Zahlen zum Ergebnis und gib die Stimme der Schulleiterin aus dem Material mit Namen wieder. Zitate müssen zum Inhalt passen.',
        tipp: 'Zitate nicht verändern. Schreibe genau das, was die Person gesagt hat, und nenne, wer es gesagt hat.',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 4',
        titel: 'Ergebnis und Ausblick',
        inhalt:
          'Fasse das Ergebnis zusammen und nenne den Ausblick von Herrn Yilmaz für das nächste Jahr.',
        tipp: 'Keine eigene Bewertung. Der Bericht informiert, er diskutiert nicht.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Überschrift',
        saetze: [
          'Schulfest bringt ... Euro für ... ein',
          'Schülerinnen und Schüler feiern ...',
          '... Gäste kommen zum ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'Am Samstag, dem 12. Juni, fand ... statt.',
          'Um 14 Uhr eröffnete ...',
          'Höhepunkt des Nachmittags war ...',
          'Anschließend konnten die Gäste ...',
          'Wie ... mitteilte, ...',
          'Insgesamt kamen ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'Der Erlös von ... ist für ... bestimmt.',
          'Für das nächste Jahr ist geplant, ...',
          'Damit endete ... mit einem ... Ergebnis.',
        ],
      },
    ],
    beispieltext: `Schulfest bringt 1.200 Euro für den neuen Schulhof ein

Am Samstag, dem 12. Juni, fand an unserer Schule ein Schulfest statt. Von 14 bis 19 Uhr feierten rund 600 Gäste auf dem Schulhof, in der Aula und in der Turnhalle. Der Erlös von etwa 1.200 Euro ist für den neuen Schulhof bestimmt.

Um 14 Uhr eröffnete die Schulleiterin das Fest mit einer kurzen Ansprache. Anschließend konnten die Besucherinnen und Besucher an Spielstationen mitmachen, in der Cafeteria Kuchen und Getränke kaufen und sich in der Aula ein kurzes Stück der Theater-AG ansehen. Höhepunkt des Nachmittags war der Auftritt der Zirkus-AG um 16:30 Uhr auf dem Schulhof. Am Abend lockte außerdem eine Tombola um 18:30 Uhr viele Teilnehmerinnen und Teilnehmer in die Aula.

Nach Angaben von Herrn Yilmaz ergaben die Einnahmen aus Cafeteria, Spielständen und Tombola etwa 1.200 Euro. „Das Fest hat gezeigt, wie gut wir zusammenarbeiten“, sagte die Schulleiterin.

Der Erlös von etwa 1.200 Euro soll in die Umgestaltung des Schulhofs fließen. Herr Yilmaz kündigte für das nächste Jahr an: „Im nächsten Jahr wollen wir noch mehr Klassen einbinden.“`,
    pruefliste: [
      {
        id: 'ueberschrift',
        punkt: 'Die Überschrift ist kurz und sachlich',
        gut: '„Schulfest bringt 1.200 Euro für den neuen Schulhof ein“',
        schlecht: '„Ein mega Tag, den ihr nie vergesst!“',
      },
      {
        id: 'wfragen',
        punkt: 'Die Einleitung beantwortet die W-Fragen',
        gut: '„Am Samstag, dem 12. Juni, fand an unserer Schule ein Schulfest statt.“',
        schlecht: '„Es war einmal ein Fest, das allen gefallen hat.“',
      },
      {
        id: 'reihenfolge',
        punkt: 'Der Ablauf steht in der richtigen Reihenfolge',
        gut: '14 Uhr Eröffnung → Nachmittag Spiele → 16:30 Uhr Zirkus-AG → 18:30 Uhr Tombola.',
        schlecht: 'Der Bericht beginnt mit der Tombola und springt dann zur Eröffnung.',
      },
      {
        id: 'sachlich',
        punkt: 'Du bleibst sachlich und lässt die eigene Meinung weg',
        gut: '„Der Erlös von etwa 1.200 Euro ist für den neuen Schulhof bestimmt.“',
        schlecht: '„Das Fest war mega toll und der beste Tag des Jahres.“',
      },
      {
        id: 'praeteritum',
        punkt: 'Du erzählst im Präteritum',
        gut: '„Die Schulleiterin eröffnete das Fest um 14 Uhr.“',
        schlecht: '„Die Schulleiterin macht das Fest auf und alle sind begeistert.“',
      },
      {
        id: 'zitate',
        punkt: 'Notizen und Zitate gibst du korrekt wieder',
        gut: '„Im nächsten Jahr wollen wir noch mehr Klassen einbinden“, kündigte Herr Yilmaz an.',
        schlecht: '„Herr Yilmaz hat gesagt, dass nächstes Jahr alles besser wird.“',
      },
      {
        id: 'ausblick',
        punkt: 'Der Schluss nennt Ergebnis oder Ausblick',
        gut: '„Das Geld soll in die Umgestaltung des Schulhofs fließen.“',
        schlecht: '„Danach gingen alle nach Hause.“',
      },
    ],
  },
  {
    id: 'de-beschreibung',
    fach: 'Deutsch',
    fachId: 'deutsch',
    sprache: 'de',
    sorte: 'Beschreibung',
    titel: 'Beschreibung: Vom Bahnhof zur Schule',
    kurz:
      'Beschreibe einen Weg so genau und in der richtigen Reihenfolge, dass ihn jemand ohne Hilfe findet.',
    zeitMinuten: 30,
    wortrahmen: { min: 120, max: 180 },
    aufgabe:
      'Eine Austauschschülerin kommt mit dem Zug und kennt den Weg vom Bahnhof zur Schule nicht. Beschreibe ihr den Weg in der richtigen Reihenfolge. Nutze die Orientierungspunkte aus dem Material und schreibe vollständige Sätze im Präsens. Die Situation ist erfunden.',
    materialTitel: 'Material: Orientierungspunkte (erfundene Situation)',
    material: `Start: Bahnhof, Hauptausgang
1. Geradeaus über den Bahnhofsvorplatz bis zur großen Kreuzung mit Ampel.
2. An der Ampel die Hauptstraße überqueren, dann links in die Lindenstraße gehen.
3. Nach etwa 200 Metern an der Bäckerei vorbei; rechts liegt ein kleiner Park.
4. An der nächsten Kreuzung rechts in die Schulstraße abbiegen.
5. Nach 150 Metern steht links das rote Schulgebäude; Haupteingang, Sekretariat direkt links im Foyer.`,
    aufbau: [
      {
        teil: 'Einleitung',
        absatz: 'Absatz 1',
        titel: 'Start, Ziel und erste Orientierung',
        inhalt:
          'Nenne den Ausgangspunkt (Hauptausgang des Bahnhofs) und das Ziel (Sekretariat der Schule). Beschreibe den ersten Abschnitt bis zur Ampel.',
        tipp: 'Der Leser muss sofort wissen, wo er losgeht und woran er sich orientieren kann.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Erster Wegabschnitt mit Orientierungspunkten',
        inhalt:
          'Beschreibe den Weg bis zur nächsten Kreuzung: Hauptstraße überqueren, links in die Lindenstraße, an der Bäckerei und am Park vorbei.',
        tipp: 'Nutze Präpositionen und Richtungsadverbien: geradeaus, links, rechts, gegenüber, vorbei an.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Zweiter Wegabschnitt bis zum Gebäude',
        inhalt:
          'Beschreibe die letzten Schritte: rechts in die Schulstraße, geradeaus bis zum roten Schulgebäude auf der linken Seite.',
        tipp: 'Bleib in der Reihenfolge der Wegbeschreibung. Springe nicht zwischen den Abschnitten.',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 4',
        titel: 'Ankunft und Zielkontrolle',
        inhalt:
          'Nenne den Haupteingang und das Sekretariat links im Foyer. Gib einen letzten Hinweis, was die Person am Ziel tun kann.',
        tipp: 'Präsens verwenden: „Du gehst“, „Du siehst“, „Du fragst“.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Einleitung',
        saetze: [
          'Dein Weg beginnt am ...',
          'Vom Hauptausgang aus gehst du zuerst ...',
          'Du siehst schon von Weitem ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'Dort überquerst du ...',
          'Danach gehst du links in die ...',
          'Nach etwa 200 Metern kommst du an ... vorbei.',
          'An der nächsten Kreuzung biegst du rechts in die ... ab.',
          'Auf der linken Seite siehst du dann ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'Wenn du durch die Tür gehst, findest du ...',
          'Der Haupteingang liegt direkt an ...',
          'Dort kannst du nach ... fragen.',
        ],
      },
    ],
    beispieltext: `Dein Weg beginnt am Hauptausgang des Bahnhofs. Geh zuerst geradeaus über den Bahnhofsvorplatz bis zur großen Kreuzung mit der Ampel. Die Kreuzung ist gut zu erkennen. Dort überquerst du die Hauptstraße an der grünen Ampel.

Danach gehst du links in die Lindenstraße. In der Lindenstraße gehst du etwa 200 Meter geradeaus. Auf der rechten Seite liegt ein kleiner Park, auf der linken Seite kommst du an einer Bäckerei vorbei.

An der nächsten Kreuzung biegst du rechts in die Schulstraße ab. In der Schulstraße gehst du noch etwa 150 Meter geradeaus. Auf der linken Seite siehst du dann das rote Schulgebäude.

Der Haupteingang liegt direkt an der Straße. Wenn du durch die Tür gehst, findest du das Sekretariat sofort links im Foyer. Dort kannst du nach dem Klassenzimmer fragen.`,
    pruefliste: [
      {
        id: 'startziel',
        punkt: 'Start und Ziel werden genannt',
        gut: '„Dein Weg beginnt am Hauptausgang des Bahnhofs.“',
        schlecht: '„Irgendwo am Bahnhof geht es los und dann zur Schule.“',
      },
      {
        id: 'reihenfolge',
        punkt: 'Die Reihenfolge stimmt',
        gut: 'Zuerst über den Vorplatz, dann an der Ampel über die Hauptstraße, danach links in die Lindenstraße.',
        schlecht: 'Zuerst in die Schulstraße, dann an der Bäckerei vorbei, und die Ampel kommt ganz am Ende.',
      },
      {
        id: 'richtung',
        punkt: 'Richtungsangaben sind genau',
        gut: '„An der nächsten Kreuzung biegst du rechts in die Schulstraße ab.“',
        schlecht: '„Dann gehst du einfach weiter, bis es irgendwie passt.“',
      },
      {
        id: 'orientierung',
        punkt: 'Orientierungspunkte helfen beim Finden',
        gut: '„Auf der linken Seite kommst du an einer Bäckerei vorbei.“',
        schlecht: '„Da sind halt Häuser und so.“',
      },
      {
        id: 'praesens',
        punkt: 'Du schreibst im Präsens',
        gut: '„Du gehst an der Bäckerei vorbei und siehst das rote Schulgebäude.“',
        schlecht: '„Du bist gegangen und hast das Gebäude gesehen.“',
      },
      {
        id: 'saetze',
        punkt: 'Du schreibst vollständige Sätze',
        gut: '„Der Haupteingang liegt direkt an der Straße.“',
        schlecht: '„Bahnhof – Ampel – links – Schule – fertig.“',
      },
      {
        id: 'meinung',
        punkt: 'Du bleibst sachlich und lässt unnötige Meinungen weg',
        gut: '„Dort kannst du nach dem Klassenzimmer fragen.“',
        schlecht: '„Der Weg ist ziemlich langweilig, aber egal.“',
      },
    ],
  },
];
