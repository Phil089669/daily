"""Copies the Masterplan learning content into Daily (public/quant/) so the Quant Lab works on the phone.

Usage (with the Masterplan venv, it has PyYAML):
    C:/dev/masterplan-app/.venv/Scripts/python scripts/quant-export.py C:/dev/masterplan-app

Writes:
    public/quant/index.json         tracks, modules, exercise list (no tests)
    public/quant/lessons/<mod>.json lesson Markdown per module
    public/quant/ex/<id>.json       one exercise with examples and hidden tests

Masterplan stays the source: edit content there and run this again. Big tests (tests/gross.yaml,
generated on demand) are left out; single test files over MAX_TEST_BYTES too, so the phone loads quickly.
No reference solutions exist in Masterplan's content, so none can leak here.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import yaml

MAX_TEST_BYTES = 48_000
MAX_TESTS = 40


def read_yaml(path: Path):
    with path.open(encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def text(path: Path) -> str | None:
    return path.read_text(encoding="utf-8").replace("\r\n", "\n") if path.exists() else None


def resolve(ex_dir: Path, tests_dir: Path, name: str) -> Path | None:
    for base in (tests_dir, ex_dir):
        if (base / name).exists():
            return base / name
    return None


def export_exercise(ex_dir: Path, spec: dict) -> dict:
    typ = spec.get("typ", "code")
    out: dict = {
        "id": spec["id"],
        "titel": spec.get("titel", spec["id"]),
        "typ": typ,
        "text": spec.get("text", ""),
        "skills": spec.get("skills", []),
        "schwierigkeit": spec.get("schwierigkeit", 1),
        "hinweise": spec.get("hinweise", []),
    }
    if typ == "quiz":
        out["fragen"] = spec.get("fragen", [])
        return out
    if typ == "vorhersage":
        out["code"] = spec.get("code", "")
        out["erwartet"] = spec.get("erwartet", "")
        return out

    # code / fehlersuche: Python with tests.
    vorlage = (spec.get("vorlage") or {}).get("python")
    out["vorlage"] = text(ex_dir / vorlage) if vorlage else ""
    out["schnittstelle"] = spec.get("schnittstelle", "stdin_stdout")
    out["zeitlimitMs"] = int(spec.get("zeitlimit_ms", 1000))
    vergleich = spec.get("vergleich", "exakt")
    if out["schnittstelle"] == "funktion":
        vergleich = "json"
        out["funktion"] = spec.get("funktion", "")
        out["signatur"] = spec.get("signatur", "")
    out["vergleich"] = vergleich
    out["toleranz"] = float(spec.get("toleranz", 1e-6))

    tests_dir = ex_dir / (spec.get("tests") or "tests/").rstrip("/")
    beispiele: list[dict] = []
    tests: list[dict] = []
    weggelassen = 0
    if out["schnittstelle"] == "funktion":
        aufrufe = read_yaml(tests_dir / "aufrufe.yaml") if (tests_dir / "aufrufe.yaml").exists() else {}
        aufrufe = aufrufe or {}
        # As JSON text, not numbers: JavaScript would round integers beyond 2**53 (Python's are exact).
        def call(r: dict) -> dict:
            return {
                "args": json.dumps(r["args"], ensure_ascii=False),
                "erwartet": json.dumps(r["erwartet"], ensure_ascii=False, sort_keys=True),
            }

        beispiele = [call(r) for r in aufrufe.get("beispiele", [])]
        for r in aufrufe.get("tests", []):
            if len(json.dumps(r, ensure_ascii=False)) > MAX_TEST_BYTES:
                weggelassen += 1
                continue
            tests.append(call(r))
    else:
        for b in spec.get("beispiele") or []:
            ein, aus = resolve(ex_dir, tests_dir, b["ein"]), resolve(ex_dir, tests_dir, b["aus"])
            if ein and aus:
                beispiele.append({"ein": text(ein), "aus": text(aus)})
        if tests_dir.exists():
            for inp in sorted(tests_dir.glob("*.in")):
                if inp.stem.startswith("beispiel"):
                    continue
                outp = inp.with_suffix(".out")
                if not outp.exists():
                    continue
                if inp.stat().st_size + outp.stat().st_size > MAX_TEST_BYTES:
                    weggelassen += 1
                    continue
                tests.append({"ein": text(inp), "aus": text(outp)})
        if (tests_dir / "gross.yaml").exists():
            weggelassen += len((read_yaml(tests_dir / "gross.yaml") or {}).get("tests", []) or [])
    if len(tests) > MAX_TESTS:
        weggelassen += len(tests) - MAX_TESTS
        tests = tests[:MAX_TESTS]
    out["beispiele"] = beispiele
    out["tests"] = tests
    out["weggelassen"] = weggelassen
    return out


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "C:/dev/masterplan-app")
    content = src / "content"
    dest = Path(__file__).resolve().parent.parent / "public" / "quant"
    for sub in ("lessons", "ex"):
        if (dest / sub).exists():
            shutil.rmtree(dest / sub)
        (dest / sub).mkdir(parents=True)

    tracks_out = []
    total_ex = 0
    for track in read_yaml(content / "tracks.yaml") or []:
        modules_out = []
        for mod in track.get("module", []):
            mod_dir = content / track["id"].lower() / mod["id"]
            lesson = text(mod_dir / "lektion.md")
            if lesson is not None:
                (dest / "lessons" / f"{mod['id']}.json").write_text(
                    json.dumps({"id": mod["id"], "titel": mod["titel"], "markdown": lesson}, ensure_ascii=False),
                    encoding="utf-8",
                )
            exercises = []
            ue_dir = mod_dir / "uebungen"
            if ue_dir.exists():
                specs = []
                for ex_dir in sorted(p for p in ue_dir.iterdir() if (p / "uebung.yaml").exists()):
                    spec = read_yaml(ex_dir / "uebung.yaml") or {}
                    specs.append((spec.get("reihenfolge", 999), ex_dir, spec))
                for _, ex_dir, spec in sorted(specs, key=lambda s: (s[0], s[1].name)):
                    data = export_exercise(ex_dir, spec)
                    (dest / "ex" / f"{data['id']}.json").write_text(
                        json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
                    )
                    exercises.append({
                        "id": data["id"],
                        "titel": data["titel"],
                        "typ": data["typ"],
                        "schwierigkeit": data["schwierigkeit"],
                        "skills": data["skills"],
                    })
            total_ex += len(exercises)
            modules_out.append({
                "id": mod["id"],
                "titel": mod["titel"],
                "skills": [s["titel"] for s in mod.get("skills", [])],
                "voraussetzungen": mod.get("voraussetzungen", []),
                "lektion": lesson is not None,
                "uebungen": exercises,
            })
        tracks_out.append({
            "id": track["id"],
            "titel": track["titel"],
            "bereich": track.get("bereich", ""),
            "beschreibung": track.get("beschreibung", ""),
            "freigeschaltet": bool(track.get("freigeschaltet", True)),
            "hinweis": track.get("freischalt_hinweis", ""),
            "module": modules_out,
        })

    (dest / "index.json").write_text(
        json.dumps({"version": 1, "tracks": tracks_out}, ensure_ascii=False, indent=1), encoding="utf-8"
    )
    size = sum(p.stat().st_size for p in dest.rglob("*.json"))
    print(f"{len(tracks_out)} Pfade, {total_ex} Übungen, {size / 1e6:.1f} MB -> {dest}")


if __name__ == "__main__":
    main()
