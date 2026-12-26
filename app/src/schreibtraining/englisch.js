/**
 * Runde 41: Schreibtraining Englisch – E-Mail, Bericht, Meinungstext und
 * Mediation (deutscher Text ins Englische übertragen). Eigene Übungsaufgaben
 * und selbst geschriebene Beispieltexte, keine amtlichen Originalaufgaben.
 * Die App benotet Stil und Inhalt nicht.
 */

export default [
  {
    id: 'en-email',
    fach: 'Englisch',
    fachId: 'englisch',
    sprache: 'en',
    sorte: 'E-Mail',
    titel: 'E-Mail: Deine Gastfamilie in London',
    kurz:
      'Stell dich deiner Gastfamilie vor, schreibe, worauf du dich freust, und stelle drei höfliche Fragen.',
    zeitMinuten: 30,
    wortrahmen: { min: 120, max: 180 },
    aufgabe:
      'Your class is going on a school trip to London. Write an email to your host family, the Turners. Introduce yourself, say what you are looking forward to and ask three questions about your stay. Use the notes and write 120–180 words. The situation is made up for this task.',
    materialTitel: 'Notes (use your own details)',
    material: `- Name, age, school
- Hobbies and interests
- First time in England? What do you want to see?
- Three questions: room, meals, pick-up at the station?
- Arrival: Sunday, 14 June, 4:30 p.m. at London Euston
- Greeting: Dear Mrs Turner, / Closing: Best wishes,`,
    aufbau: [
      {
        teil: 'Einleitung',
        absatz: 'Betreff + Absatz 1',
        titel: 'Subject line, greeting and reason',
        inhalt:
          'Write a short subject line, greet Mrs Turner and say why you are writing: you want to introduce yourself before the school trip.',
        tipp: 'A clear subject line helps the reader: “School trip to London – introducing myself”.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Introduce yourself',
        inhalt:
          'Give your name, age and school. Write two or three sentences about your hobbies and interests and say what you are looking forward to.',
        tipp: 'Use simple, friendly sentences. You do not need long words to sound polite.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Three questions about the stay',
        inhalt:
          'Ask three clear questions about your room, meals and the pick-up from the station. Mention your arrival time.',
        tipp: 'Use polite question forms: “Could you tell me …?”, “Is it possible …?”, “Is … included?”',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 4',
        titel: 'Thank you and sign-off',
        inhalt:
          'Thank the family for hosting you, say that you are looking forward to meeting them and close with “Best wishes,” and your name.',
        tipp: 'Friendly but not too casual: avoid slang and text-message spellings.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Einleitung',
        saetze: [
          'Subject: School trip to London – introducing myself',
          'Dear Mrs Turner,',
          'My name is ... and I am ... years old.',
          'I am writing to introduce myself before ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'I go to ... and I am in year 10.',
          'In my free time I enjoy ...',
          'I have never been to England before, so I am very excited about ...',
          'I would especially like to see ...',
          'I would like to ask you a few questions about my stay.',
          'Could you tell me whether ...?',
          'Is ... included, or should I ...?',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'Thank you very much for hosting me.',
          'I am looking forward to meeting you and your family.',
          'Best wishes,',
        ],
      },
    ],
    beispieltext: `Subject: School trip to London – introducing myself

Dear Mrs Turner,

My name is Lena and I am fifteen years old. I go to a secondary school in Germany and I am in year 10. I am writing to introduce myself before our school trip to London next month.

In my free time I enjoy playing volleyball and taking photos. I also like reading crime stories and cooking with my family. I have never been to England before, so I am very excited about the trip. I would especially like to see Tower Bridge and try a real English breakfast.

I would like to ask you a few questions about my stay. Could you tell me whether I will have my own room? Is breakfast included, or should I bring some food? Also, is it possible for you to pick me up at London Euston station? My train arrives on Sunday, 14 June at 4:30 p.m.

Thank you very much for hosting me. I am looking forward to meeting you and your family.

Best wishes,
Lena`,
    pruefliste: [
      {
        id: 'subject',
        punkt: 'Die E-Mail hat einen klaren Betreff',
        gut: '„Subject: School trip to London – introducing myself“',
        schlecht: 'Kein Betreff oder nur „Email“.',
      },
      {
        id: 'anrede',
        punkt: 'Anrede und Schluss sind passend',
        gut: '„Dear Mrs Turner,“ am Anfang und „Best wishes, Lena“ am Ende.',
        schlecht: '„Hey,“ am Anfang und „bye“ am Ende.',
      },
      {
        id: 'vorstellung',
        punkt: 'Du stellst dich und deine Interessen vor',
        gut: '„My name is Lena and I am fifteen years old. In my free time I enjoy playing volleyball.“',
        schlecht: '„I am a student and I like things.“',
      },
      {
        id: 'grund',
        punkt: 'Der Grund der E-Mail wird klar',
        gut: '„I am writing to introduce myself before our school trip to London.“',
        schlecht: '„I write because I must write an email.“',
      },
      {
        id: 'fragen',
        punkt: 'Du stellst drei klare Fragen',
        gut: '„Could you tell me whether I will have my own room? Is breakfast included?“',
        schlecht: '„Please tell me everything about the house.“',
      },
      {
        id: 'hoeflich',
        punkt: 'Der Ton ist höflich und freundlich',
        gut: '„Thank you very much for hosting me. I am looking forward to meeting you.“',
        schlecht: '„You must pick me up, okay?“',
      },
      {
        id: 'grammatik',
        punkt: 'Fragen und Sätze sind grammatisch richtig',
        gut: '„Could you tell me whether I will have my own room?“',
        schlecht: '„You have a room for me? I come at 4:30, yes?“',
      },
    ],
  },
  {
    id: 'en-report',
    fach: 'Englisch',
    fachId: 'englisch',
    sprache: 'en',
    sorte: 'Bericht',
    titel: 'Report: Charity run at school',
    kurz:
      'Schreibe einen sachlichen Zeitungsbericht aus Notizen: Überschrift, W-Fragen, past tense, Fakten und Zitate.',
    zeitMinuten: 45,
    wortrahmen: { min: 150, max: 220 },
    aufgabe:
      'Your school magazine asks for a report about a charity run at your school. Use the notes and write a headline and a factual report in the past tense. Answer the W-questions and do not give your personal opinion. Write 150–220 words. The event is made up for this task.',
    materialTitel: 'Notes',
    material: `- Event: charity run for a local animal shelter
- When: last Friday, start at 9 a.m.
- Where: school sports field and park next to the school
- Who: 240 students and 18 teachers
- Distances: 3 km or 8 km
- Result: £1,450 raised
- Quotes: head teacher Mrs Patel: “Students showed great team spirit.”; organiser Mr Lewis: “Every kilometre helped.”
- Next step: money goes to the animal shelter; run again next year`,
    aufbau: [
      {
        teil: 'Überschrift',
        absatz: 'Headline',
        titel: 'Factual headline',
        inhalt:
          'Write a short headline that names the event and the most important result.',
        tipp: 'Keep it factual: “Students raise £1,450 in charity run”, not “A really nice day”.',
      },
      {
        teil: 'Einleitung',
        absatz: 'Absatz 1',
        titel: 'W-questions in one paragraph',
        inhalt:
          'Say what happened, when, where, who took part and what the result was. Give the most important facts first.',
        tipp: 'Start with the main fact: “Last Friday, more than 240 students and 18 teachers took part in …”',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Course of the event',
        inhalt:
          'Describe the run in time order: start at 9 a.m., the two distances and the route over the sports field and through the park. Stay factual and use the past tense.',
        tipp: 'Stick to the notes: do not add a warm-up, water stations or feelings that are not in the material.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Result and quotes',
        inhalt:
          'Give the amount of money, say what it is for and quote the head teacher and the organiser correctly.',
        tipp: 'Name the speaker and keep the quote exact: “Every kilometre helped,” said Mr Lewis.',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 4',
        titel: 'Outlook',
        inhalt:
          'End with the plan for next year or a short factual summary. Do not add your personal opinion.',
        tipp: '“Next year, more classes are invited to join …” is an outlook, not a judgement.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Headline',
        saetze: ['Students raise £... in charity run', 'School run supports ...', '... take part in charity event'],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'Last Friday, more than ... took part in ...',
          'The event started at ... on ...',
          'Participants could choose ...',
          'According to organiser Mr Lewis, ...',
          'In total, the school raised ...',
          'The money will go to ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          '“...”, said head teacher Mrs Patel.',
          'The school plans to hold ... again next year.',
          'Next year, the school plans to ...',
        ],
      },
    ],
    beispieltext: `Students raise £1,450 in charity run

Last Friday, 240 students and 18 teachers took part in a charity run for a local animal shelter at our school. The event started at 9 a.m. on the school sports field and continued through the park next to the school. Participants could choose a distance of three kilometres or eight kilometres. In total, the school raised £1,450 for a local animal shelter.

The run started at 9 a.m. on the school sports field. The participants who chose the shorter distance walked three kilometres; the others ran eight kilometres through the park next to the school. The event was organised by Mr Lewis.

At the end of the run, head teacher Mrs Patel said: “Students showed great team spirit.” Organiser Mr Lewis added: “Every kilometre helped.” The £1,450 will go to the local animal shelter.

The school plans to hold the charity run again next year.`,
    pruefliste: [
      {
        id: 'headline',
        punkt: 'Die Überschrift ist sachlich und informativ',
        gut: '„Students raise £1,450 in charity run“',
        schlecht: '„A really nice day“ (sagt nichts über das Ereignis).',
      },
      {
        id: 'intro',
        punkt: 'Die Einleitung beantwortet die W-Fragen',
        gut: '„Last Friday, 240 students and 18 teachers took part in a charity run at our school.“',
        schlecht: '„Once upon a time there was a run.“',
      },
      {
        id: 'tenses',
        punkt: 'Du schreibst durchgehend im past tense',
        gut: '„Participants could choose a distance of three kilometres or eight kilometres.“',
        schlecht: '„Participants choose three kilometres and raise money.“',
      },
      {
        id: 'fakten',
        punkt: 'Die Fakten aus den Notizen stimmen',
        gut: '„The event started at 9 a.m. and raised £1,450 for an animal shelter.“',
        schlecht: '„The run lasted three days and raised £50,000.“',
      },
      {
        id: 'zitate',
        punkt: 'Zitate werden korrekt wiedergegeben',
        gut: '“Students showed great team spirit,” said head teacher Mrs Patel.',
        schlecht: '„Mrs Patel said the students were the best in the world.“',
      },
      {
        id: 'meinung',
        punkt: 'Du bleibst sachlich und lässt die eigene Meinung weg',
        gut: '„The money will go to the local animal shelter.“',
        schlecht: '„It was the best day of my life and everyone was happy.“',
      },
      {
        id: 'ausblick',
        punkt: 'Der Schluss nennt das Ergebnis oder den Ausblick',
        gut: '„The school plans to hold the charity run again next year.“',
        schlecht: '„Then everyone went home and the report is finished.“',
      },
    ],
  },
  {
    id: 'en-opinion',
    fach: 'Englisch',
    fachId: 'englisch',
    sprache: 'en',
    sorte: 'Meinungstext',
    titel: 'Opinion text: Should smartphones be banned at school?',
    kurz:
      'Vertritt deine Meinung mit zwei Gründen und Beispielen, geh auf ein Gegenargument ein und ziehe ein Fazit.',
    zeitMinuten: 60,
    wortrahmen: { min: 180, max: 250 },
    aufgabe:
      'Your school council is discussing a ban on smartphones during the school day. Write an opinion text for the school magazine. Give at least two reasons with examples, deal with one counter-argument and state your opinion clearly. Write 180–250 words in 60 minutes.',
    materialTitel: 'Ideas you can use',
    material: `- Learning apps and research
- Distraction in lessons
- Breaks: talking, playing, moving
- Emergencies: phone in the school office
- Possible rule: phones in bags during lessons, free in breaks?`,
    aufbau: [
      {
        teil: 'Einleitung',
        absatz: 'Absatz 1',
        titel: 'Topic and clear opinion',
        inhalt:
          'Introduce the topic in one or two sentences and state your opinion clearly. The reader should know your position after the first paragraph.',
        tipp: 'Use a clear thesis: “In my opinion, … should / should not …”',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'First reason with example',
        inhalt:
          'Give your first reason in a topic sentence, explain it and add a concrete example from school life.',
        tipp: 'Start with “First of all, …” and support it with “For example, …”.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Second reason with example',
        inhalt:
          'Give a second, different reason. Explain the effect and show it with an example.',
        tipp: 'Choose a different angle from the first reason: one about learning, one about social contact.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 4',
        titel: 'Counter-argument and response',
        inhalt:
          'Name one argument people who disagree use. Accept the point where it is true, then explain why your position still works or offer a compromise.',
        tipp: '“Of course, some people argue that … However, …” sounds fair and thoughtful.',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 5',
        titel: 'Conclusion and call to action',
        inhalt:
          'Repeat your opinion in new words, sum up your main reasons and end with a concrete suggestion or appeal.',
        tipp: 'Do not add a new argument at the end.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Einleitung',
        saetze: [
          'Smartphones are part of our everyday lives, but ...',
          'In my opinion, ... should / should not ...',
          'Although ..., I believe that ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'First of all, ...',
          'For example, ...',
          'Another reason is that ...',
          'This means that ...',
          'Of course, some people argue that ...',
          'However, ...',
          'That is true, but ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'All in all, I believe that ...',
          'In my view, our school should ...',
          'This way we can ... without ...',
        ],
      },
    ],
    beispieltext: `Smartphones are part of our everyday lives, but in our school they often cause problems. In my opinion, students should not be allowed to use smartphones during lessons, although a complete ban for the whole day would go too far.

First of all, smartphones distract us during lessons. Even a short message on the screen can break our concentration. When I try to solve a maths problem and my phone lights up, I need several minutes to focus again. A clear rule would help everyone to stay on task.

Another reason is social contact. During breaks, many students sit together but look only at their screens. If phones were put away in the classroom, we would talk more, play games and move around. Our school already tried a phone-free week in year 9, and many students said they enjoyed the breaks more.

Of course, some people argue that smartphones are important in emergencies. That is true, but it is not necessary for every student to carry a phone all day. A phone in the school office or with a teacher is enough in an emergency. Learning apps can also be used on school tablets when a teacher allows them.

All in all, I believe our school needs clear rules. Phones should stay in bags during lessons and be used only for learning tasks with permission. During breaks, students should decide together whether they want a phone-free time. This way we can protect learning without ignoring the benefits of technology.`,
    pruefliste: [
      {
        id: 'meinung',
        punkt: 'Deine Meinung ist klar erkennbar',
        gut: '„In my opinion, students should not be allowed to use smartphones during lessons.“',
        schlecht: '„Smartphones are a topic that is sometimes good and sometimes bad.“',
      },
      {
        id: 'gruende',
        punkt: 'Du nennst zwei unterschiedliche Gründe',
        gut: '„First of all, smartphones distract us during lessons.“ und „Another reason is social contact.“',
        schlecht: '„I have many reasons and all of them are important.“ (ohne Grund)',
      },
      {
        id: 'beispiele',
        punkt: 'Du erklärst jeden Grund mit einem Beispiel',
        gut: '„When my phone lights up during a maths problem, I need several minutes to focus again.“',
        schlecht: '„This is bad for everybody.“',
      },
      {
        id: 'gegenargument',
        punkt: 'Du nennst ein Gegenargument',
        gut: '„Of course, some people argue that smartphones are important in emergencies.“',
        schlecht: '„People who disagree are simply wrong.“',
      },
      {
        id: 'antwort',
        punkt: 'Du antwortest auf das Gegenargument',
        gut: '„That is true, but a phone in the school office is enough in an emergency.“',
        schlecht: '„That does not matter at all.“',
      },
      {
        id: 'verknuepfung',
        punkt: 'Du verbindest Absätze und Sätze',
        gut: '„First of all … Another reason is … Of course … All in all …“',
        schlecht: '„And … and … and …“ ohne Übergänge.',
      },
      {
        id: 'fazit',
        punkt: 'Der Schluss fasst deine Meinung zusammen',
        gut: '„Phones should stay in bags during lessons and be used only for learning tasks.“',
        schlecht: '„That is my opinion and now I am finished.“',
      },
    ],
  },
  {
    id: 'en-mediation',
    fach: 'Englisch',
    fachId: 'englisch',
    sprache: 'en',
    sorte: 'Mediation',
    titel: 'Mediation: Rückreise an die Gastfamilie weitergeben',
    kurz:
      'Übertrage eine deutsche Nachricht deiner Schule sinngemäß ins Englische und gib alle wichtigen Fakten weiter.',
    zeitMinuten: 45,
    wortrahmen: { min: 140, max: 200 },
    aufgabe:
      'You are a student from Germany on an exchange in England. Your German school sends a message to all exchange students about the return trip. Pass the most important information on to your English host family in an email. Do not translate word for word; write in your own English words. Write 140–200 words in 45 minutes. The message is made up for this task.',
    materialTitel: 'Nachricht deiner Schule (Übungstext, Deutsch)',
    material: `Liebe Austauschschülerinnen und Austauschschüler,

die Rückreise steht bevor. Bitte merkt euch folgende Informationen:

- Abfahrt: Montag, 15. Juni, 7:30 Uhr am Busbahnhof vor der Schule. Seid bitte 15 Minuten früher da.
- Gepäck: höchstens 20 kg im Bus; ein kleiner Rucksack darf mit in den Innenraum.
- Dokumente: Reisepass oder Personalausweis und Fahrkarte immer im Handgepäck.
- Fahrt: etwa sechs Stunden mit dem Reisebus; nach 2,5 Stunden gibt es eine Pause mit Imbiss. Mittagessen ist nicht inklusive, bringt bitte etwa 8 Euro mit.
- Ankunft: voraussichtlich 14:30 Uhr in London.
- Bei Fragen oder Verspätungen: Frau Weber, Telefon 0170 1234567 (täglich 7 bis 18 Uhr).

Bitte sagt euren Gastfamilien Bescheid.

Viele Grüße
Frau Weber`,
    aufbau: [
      {
        teil: 'Einleitung',
        absatz: 'Betreff + Absatz 1',
        titel: 'Subject line and reason for writing',
        inhalt:
          'Write a subject line, greet your host family and say that you received a message from your school about the return trip.',
        tipp: 'You do not need to translate every word of the German greeting. Write a natural English email.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 2',
        titel: 'Departure, journey and arrival',
        inhalt:
          'Give the date, time and place of departure, the early meeting time, the length of the journey, the break with lunch not included and the arrival time.',
        tipp: 'Check all numbers and times carefully: Monday, 15 June, 7:30 a.m., six hours, 2:30 p.m.',
      },
      {
        teil: 'Hauptteil',
        absatz: 'Absatz 3',
        titel: 'Luggage, documents, food and contact',
        inhalt:
          'Explain the luggage rule, which documents must stay in your hand luggage, that you have to bring about 8 euros and how to reach the teacher. Give the teacher’s phone number and hours.',
        tipp: 'Stay close to the meaning, not the German sentence structure.',
      },
      {
        teil: 'Schluss',
        absatz: 'Absatz 4',
        titel: 'Polite ending',
        inhalt:
          'Thank your host family, offer to answer questions and close with a friendly sign-off and your name.',
        tipp: 'Do not add facts that are not in the German message.',
      },
    ],
    satzanfaenge: [
      {
        teil: 'Einleitung',
        saetze: [
          'Subject: Information about my return trip',
          'Dear Sarah and Mark,',
          'Thank you again for having me.',
          'I have just received a message from my school about ...',
        ],
      },
      {
        teil: 'Hauptteil',
        saetze: [
          'We are leaving on ... at ... from ...',
          'Everyone has to be there ... minutes earlier.',
          'The journey to London takes about ... by coach.',
          'There will be a break after ...',
          'I may take ... with up to ... kilograms.',
          'My passport and ticket must stay in ...',
          'If there are any delays or questions, ...',
        ],
      },
      {
        teil: 'Schluss',
        saetze: [
          'Thank you for helping me get ready.',
          'Please tell me if you need any more details.',
          'Best wishes,',
        ],
      },
    ],
    beispieltext: `Subject: Information about my return trip

Dear Sarah and Mark,

Thank you again for having me. I have just received a message from my school about our return trip, so I would like to pass on the most important details.

We are leaving on Monday, 15 June at 7:30 a.m. from the bus station in front of my school. Everyone has to be there 15 minutes earlier. The journey to London takes about six hours by coach. There will be a break after two and a half hours, but lunch is not included. We are expected to arrive in London at 2:30 p.m.

I therefore have to bring about 8 euros for a snack. I may take one suitcase with up to 20 kilograms in the bus and a small backpack inside the coach. My passport and ticket must stay in my hand luggage. If there are any delays or questions, my teacher Mrs Weber can be reached on 0170 1234567 every day from 7 a.m. to 6 p.m.

Thank you for helping me get ready. Please tell me if you need any more details.

Best wishes,
Lena`,
    pruefliste: [
      {
        id: 'fakten',
        punkt: 'Alle wichtigen Fakten sind weitergegeben',
        gut: '„We are leaving on Monday, 15 June at 7:30 a.m. … I have to bring about 8 euros … Mrs Weber on 0170 1234567.“',
        schlecht: '„We leave next week and need some money.“ (viele Details fehlen)',
      },
      {
        id: 'sinn',
        punkt: 'Du gibst den Sinn wieder, nicht Wort für Wort',
        gut: '„Everyone has to be there 15 minutes earlier.“',
        schlecht: '„The return trip stands before.“ (wörtliche Übersetzung von „Die Rückreise steht bevor“)',
      },
      {
        id: 'zahlen',
        punkt: 'Daten, Zeiten, Zahlen und Namen stimmen',
        gut: '„Monday, 15 June, 7:30 a.m., 20 kilograms, 0170 1234567“',
        schlecht: '„Monday, 16 June, 7:30 p.m., 12 kilograms“',
      },
      {
        id: 'form',
        punkt: 'Die E-Mail hat Anrede, Betreff und Schluss',
        gut: '„Subject: Information about my return trip“ · „Dear Sarah and Mark,“ · „Best wishes, Lena“',
        schlecht: '„Here are the facts. Bye.“ ohne Anrede und Betreff.',
      },
      {
        id: 'absaetze',
        punkt: 'Die Absätze sind nach Sinn geordnet',
        gut: 'Absatz 1: Grund der Mail; Absatz 2: Abfahrt und Fahrt; Absatz 3: Gepäck, Dokumente, Kontakt.',
        schlecht: 'Ein einzelner Absatz mit allen Informationen durcheinander.',
      },
      {
        id: 'ton',
        punkt: 'Der Ton ist höflich und passend',
        gut: '„Thank you again for having me. Please tell me if you need any more details.“',
        schlecht: '„You must remember this.“',
      },
      {
        id: 'erfunden',
        punkt: 'Du erfindest keine Details dazu',
        gut: 'Du nennst nur Angaben aus der Nachricht, z. B. „I have to bring about 8 euros for a snack“.',
        schlecht: '„We will stop at the airport and buy souvenirs.“ (steht nicht in der Nachricht)',
      },
    ],
  },
];
