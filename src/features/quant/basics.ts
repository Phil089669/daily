// Grundlagen zum Nachschlagen: Syntax und Muster, keine Lösungen zu Übungen.
// Jede Gruppe verweist auf das Masterplan-Modul, in dem sie ausführlich steht.

export type BasicItem = { was: string; code: string; info?: string }
export type BasicSection = { id: string; titel: string; modul?: string; items: BasicItem[] }

export const basics: BasicSection[] = [
  {
    id: 'io',
    titel: 'Ein- und Ausgabe',
    modul: 'p1',
    items: [
      { was: 'Eine Zeile lesen (immer ein String)', code: 'name = input()' },
      { was: 'Zahl lesen', code: 'n = int(input())\nx = float(input())' },
      { was: 'Mehrere Zahlen aus einer Zeile', code: 'a, b = map(int, input().split())\nzahlen = list(map(int, input().split()))' },
      { was: 'n Zeilen lesen', code: 'n = int(input())\nfor _ in range(n):\n    zeile = input()' },
      { was: 'Ausgeben', code: 'print(a, b)          # mit Leerzeichen\nprint(a, b, sep=",")  # mit Komma\nprint("x", end="")    # ohne Zeilenumbruch' },
      { was: 'f-String', code: 'print(f"Hallo, {name}!")\nprint(f"{wert:.2f}")   # 2 Nachkommastellen' },
    ],
  },
  {
    id: 'rechnen',
    titel: 'Werte und Rechnen',
    modul: 'p1',
    items: [
      { was: 'Typen', code: 'int   42     float 3.5\nstr   "Hi"   bool  True / False' },
      { was: 'Division', code: '7 / 2    # 3.5  (immer float)\n7 // 2   # 3    (ganzzahlig, rundet ab)\n7 % 2    # 1    (Rest)\n2 ** 10  # 1024 (Potenz)' },
      { was: 'Umwandeln', code: 'int("12")   str(12)   float("1.5")   round(2.567, 2)' },
      { was: 'Mehrfach zuweisen, tauschen', code: 'a, b = 1, 2\na, b = b, a' },
      { was: 'Kurzformen', code: 'x += 1   x -= 2   x *= 3   x //= 2' },
    ],
  },
  {
    id: 'bedingungen',
    titel: 'Bedingungen',
    modul: 'p2',
    items: [
      { was: 'if / elif / else', code: 'if x > 0:\n    print("positiv")\nelif x == 0:\n    print("null")\nelse:\n    print("negativ")' },
      { was: 'Vergleiche und Logik', code: '==  !=  <  <=  >  >=\nand  or  not\n0 <= x < 10      # Ketten erlaubt' },
      { was: 'Kurzform', code: 'gross = "ja" if x > 100 else "nein"' },
    ],
    // Doppelpunkt am Ende und Einrückung (4 Leerzeichen) sind Pflicht.
  },
  {
    id: 'schleifen',
    titel: 'Schleifen',
    modul: 'p3',
    items: [
      { was: 'for mit range', code: 'for i in range(5):        # 0 1 2 3 4\nfor i in range(1, 6):     # 1 … 5\nfor i in range(10, 0, -2):  # 10 8 6 4 2' },
      { was: 'Über eine Liste', code: 'for x in liste:\n    ...\nfor i, x in enumerate(liste):\n    ...' },
      { was: 'while', code: 'while n > 0:\n    n //= 10' },
      { was: 'break / continue', code: 'for x in daten:\n    if x < 0:\n        continue   # nächster Durchlauf\n    if x == 0:\n        break      # Schleife beenden' },
      { was: 'Zwei Listen parallel', code: 'for a, b in zip(xs, ys):\n    ...' },
    ],
  },
  {
    id: 'funktionen',
    titel: 'Funktionen',
    modul: 'p4',
    items: [
      { was: 'Definieren und aufrufen', code: 'def quadrat(x):\n    return x * x\n\nprint(quadrat(4))' },
      { was: 'Standardwert und Typ-Hinweise', code: 'def gruss(name: str, laut: bool = False) -> str:\n    ...' },
      { was: 'Mehrere Rückgabewerte', code: 'def min_max(xs):\n    return min(xs), max(xs)\n\nklein, gross = min_max([3, 1, 4])' },
      { was: 'Lambda (kleine Funktion)', code: 'nach_laenge = sorted(woerter, key=lambda w: len(w))' },
    ],
  },
  {
    id: 'strings',
    titel: 'Strings',
    modul: 'p5',
    items: [
      { was: 'Index und Slicing', code: 's = "Python"\ns[0]   # "P"\ns[-1]  # "n"\ns[1:4] # "yth"\ns[::-1] # rückwärts' },
      { was: 'Wichtige Methoden', code: 's.lower()  s.upper()  s.strip()\ns.split(",")  ",".join(teile)\ns.replace("a", "b")  s.count("a")  s.find("th")' },
      { was: 'Zeichen prüfen', code: 'c.isdigit()  c.isalpha()  c.isupper()\nord("a")  # 97\nchr(98)   # "b"' },
      { was: 'Strings sind unveränderlich', code: 'teile = list(s)\nteile[0] = "J"\ns = "".join(teile)' },
    ],
  },
  {
    id: 'listen',
    titel: 'Listen und Tupel',
    modul: 'p6',
    items: [
      { was: 'Anlegen und ändern', code: 'xs = [3, 1, 4]\nxs.append(1)\nxs.insert(0, 9)\nxs.pop()      # letztes entfernen\nxs.remove(4)  # Wert entfernen' },
      { was: 'Sortieren', code: 'xs.sort()                 # in der Liste\nys = sorted(xs, reverse=True)  # neue Liste' },
      { was: 'Nützliche Funktionen', code: 'len(xs)  sum(xs)  min(xs)  max(xs)\nx in xs   xs.index(x)   xs.count(x)' },
      { was: 'List Comprehension', code: 'quadrate = [x * x for x in range(10)]\ngerade = [x for x in xs if x % 2 == 0]' },
      { was: '2D-Liste richtig anlegen', code: 'gitter = [[0] * breite for _ in range(hoehe)]\n# nicht [[0] * b] * h  (gleiche Zeile mehrfach!)' },
      { was: 'Tupel (unveränderlich)', code: 'punkt = (3, 4)\nx, y = punkt' },
    ],
  },
  {
    id: 'dicts',
    titel: 'Dictionaries und Sets',
    modul: 'p7',
    items: [
      { was: 'Dictionary', code: 'alter = {"Ada": 36}\nalter["Bob"] = 20\nalter.get("Eve", 0)   # 0, wenn es fehlt\nfor name, a in alter.items():\n    ...' },
      { was: 'Zählen', code: 'zaehler = {}\nfor w in woerter:\n    zaehler[w] = zaehler.get(w, 0) + 1' },
      { was: 'Set (Menge, ohne Doppelte)', code: 'gesehen = set()\ngesehen.add(5)\n5 in gesehen          # O(1)\na | b  a & b  a - b   # Vereinigung, Schnitt, Differenz' },
    ],
  },
  {
    id: 'schnell-io',
    titel: 'Schnelle Ein-/Ausgabe (Wettbewerb)',
    modul: 'p8',
    items: [
      { was: 'Alles auf einmal lesen', code: 'import sys\ndaten = sys.stdin.read().split()\nn = int(daten[0])' },
      { was: 'Viele Zeilen ausgeben', code: 'print("\\n".join(map(str, ergebnisse)))' },
    ],
  },
  {
    id: 'fehler',
    titel: 'Fehler und Tests',
    modul: 'p9',
    items: [
      { was: 'try / except', code: 'try:\n    x = int(text)\nexcept ValueError:\n    x = 0' },
      { was: 'Selbst prüfen', code: 'assert quadrat(3) == 9' },
      { was: 'Fehler werfen', code: 'if n < 0:\n    raise ValueError("n muss >= 0 sein")' },
    ],
  },
  {
    id: 'klassen',
    titel: 'Klassen',
    modul: 'p10',
    items: [
      { was: 'Klasse mit Methode', code: 'class Konto:\n    def __init__(self, stand=0):\n        self.stand = stand\n\n    def einzahlen(self, betrag):\n        self.stand += betrag\n\nk = Konto()\nk.einzahlen(50)' },
      { was: 'Datenklasse', code: 'from dataclasses import dataclass\n\n@dataclass\nclass Punkt:\n    x: int\n    y: int' },
    ],
  },
  {
    id: 'rekursion',
    titel: 'Rekursion',
    modul: 'p11',
    items: [
      { was: 'Aufbau: Basisfall + kleinerer Aufruf', code: 'def fak(n):\n    if n <= 1:          # Basisfall\n        return 1\n    return n * fak(n - 1)' },
      { was: 'Ergebnisse merken (Memo)', code: 'from functools import cache\n\n@cache\ndef f(n):\n    ...' },
      { was: 'Tiefe Rekursion erlauben', code: 'import sys\nsys.setrecursionlimit(10000)' },
    ],
  },
  {
    id: 'stdlib',
    titel: 'Standardbibliothek',
    modul: 'p12',
    items: [
      { was: 'Counter und defaultdict', code: 'from collections import Counter, defaultdict\nCounter("banana").most_common(1)  # [("a", 3)]\ngruppen = defaultdict(list)' },
      { was: 'deque (Queue, beide Enden O(1))', code: 'from collections import deque\nq = deque([start])\nq.append(x)\nq.popleft()' },
      { was: 'heapq (kleinstes zuerst)', code: 'import heapq\nh = []\nheapq.heappush(h, 5)\nheapq.heappop(h)' },
      { was: 'bisect (in sortierter Liste suchen)', code: 'from bisect import bisect_left\ni = bisect_left(sortiert, x)' },
      { was: 'itertools', code: 'from itertools import permutations, combinations, accumulate\nlist(combinations([1, 2, 3], 2))\nlist(accumulate([1, 2, 3]))  # [1, 3, 6]' },
    ],
  },
  {
    id: 'laufzeit',
    titel: 'Laufzeit (O-Notation)',
    modul: 'a1',
    items: [
      { was: 'Was passt zu welchem n?', code: 'n ≤ 10       O(n!)\nn ≤ 20       O(2ⁿ)\nn ≤ 500      O(n³)\nn ≤ 5 000    O(n²)\nn ≤ 10⁶      O(n log n)\nn ≤ 10⁸      O(n)' },
      { was: 'Kosten in Python', code: 'x in liste     O(n)     x in set/dict  O(1)\nliste.pop(0)   O(n)     deque.popleft()  O(1)\nsort()         O(n log n)' },
    ],
  },
  {
    id: 'muster',
    titel: 'Algorithmen-Muster',
    modul: 'a5',
    items: [
      { was: 'Präfixsummen: Summe von l bis r in O(1)', code: 'pre = [0]\nfor x in xs:\n    pre.append(pre[-1] + x)\n# Summe xs[l..r] = pre[r + 1] - pre[l]' },
      { was: 'Zwei Zeiger (sortierte Liste)', code: 'l, r = 0, len(xs) - 1\nwhile l < r:\n    ...  # l += 1 oder r -= 1' },
      { was: 'Binäre Suche auf der Antwort', code: 'lo, hi = 0, 10**9\nwhile lo < hi:\n    mid = (lo + hi) // 2\n    if geht(mid):\n        hi = mid\n    else:\n        lo = mid + 1' },
      { was: 'Stack', code: 'stack = []\nstack.append(x)\nstack.pop()\nstack[-1]   # oben ansehen' },
    ],
  },
]
