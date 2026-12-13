import { Check, ChevronRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { dangerButton, fieldLabel, primaryButton, quietButton, secondaryButton, textInput } from '../../components/styles.ts'
import { Toggle } from '../../components/Toggle.tsx'
import { useUndo } from '../../components/undoContext.ts'
import type { ExerciseRecord } from '../../data/db.ts'
import { store } from '../../data/instance.ts'
import { deleteExercise, saveExercise } from '../../data/sportActions.ts'
import { useSportData, type SportData } from '../../data/sportHooks.ts'
import type { PerSide } from '../../domain/sport.ts'
import { useGoBack } from '../../hooks/useGoBack.ts'
import { ExerciseMedia } from './ExerciseMedia.tsx'
import { mediaChoices, mediaLabel } from './media.ts'

export const textArea =
  'min-h-28 w-full rounded-xl bg-fill px-3 py-2.5 text-body text-fg placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent'

export function ExerciseFormPage() {
  const { id } = useParams()
  const sport = useSportData()
  if (!sport) return null
  const exercise = id ? sport.exerciseMap.get(id) : undefined
  if (id && !exercise) {
    return (
      <>
        <PageHeader title="Übung" back="/sport" />
        <p className="px-1 text-muted">Diese Übung gibt es nicht mehr.</p>
      </>
    )
  }
  return <ExerciseForm key={exercise?.id ?? 'new'} exercise={exercise} sport={sport} />
}

type Sides = 'both' | PerSide

const toLines = (text: string) => text.split('\n')

function ExerciseForm({ exercise, sport }: { exercise: ExerciseRecord | undefined; sport: SportData }) {
  const back = exercise ? `/sport/uebung/${encodeURIComponent(exercise.id)}` : '/sport'
  const goBack = useGoBack(back)
  const navigate = useNavigate()
  const showUndo = useUndo()
  const [name, setName] = useState(exercise?.name ?? '')
  const [media, setMedia] = useState<string | null>(exercise?.media ?? null)
  const [muscles, setMuscles] = useState(exercise?.muscles ?? '')
  const [tempo, setTempo] = useState(exercise?.tempo ?? '')
  const [sides, setSides] = useState<Sides>(exercise?.perSide ?? 'both')
  const [weighted, setWeighted] = useState(exercise?.weighted ?? false)
  const [cues, setCues] = useState(exercise?.cues.join('\n') ?? '')
  const [mistakes, setMistakes] = useState(exercise?.mistakes.join('\n') ?? '')
  const [picking, setPicking] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const usedIn = exercise ? sport.workouts.filter((workout) => workout.items.some((item) => item.exerciseId === exercise.id) || workout.warmupIds.includes(exercise.id)) : []

  async function save(event: FormEvent) {
    event.preventDefault()
    if (name.trim() === '') return
    const saved = await saveExercise(
      store,
      exercise,
      { name, media, muscles, tempo, perSide: sides === 'both' ? null : sides, weighted, cues: toLines(cues), mistakes: toLines(mistakes) },
      sport.exercises.length,
    )
    if (exercise) goBack()
    else void navigate(`/sport/uebung/${encodeURIComponent(saved.id)}`, { replace: true })
  }

  async function remove() {
    if (!exercise) return
    const undo = await deleteExercise(store, exercise)
    setConfirmDelete(false)
    showUndo(`„${exercise.name}“ gelöscht`, undo)
    void navigate('/sport', { replace: true })
  }

  return (
    <>
      <PageHeader title={exercise ? 'Übung bearbeiten' : 'Neue Übung'} back={back} />
      <form onSubmit={save} className="space-y-7 lg:max-w-2xl">
        <div>
          <label htmlFor="exercise-name" className={fieldLabel}>
            Name
          </label>
          <input id="exercise-name" className={`${textInput} w-full`} value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} autoFocus={!exercise} />
        </div>

        <div>
          <p className={fieldLabel}>Bild</p>
          <button type="button" onClick={() => setPicking(true)} className="card row-press flex w-full items-center gap-3 rounded-xl p-2 pr-4 text-left">
            <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-raised">
              <ExerciseMedia media={media} name={name} thumb className="size-full" />
            </span>
            <span className="min-w-0 flex-1 truncate">{mediaLabel(media)}</span>
            <ChevronRight size={18} className="text-muted" aria-hidden="true" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="exercise-muscles" className={fieldLabel}>
              Muskeln
            </label>
            <input id="exercise-muscles" className={`${textInput} w-full`} value={muscles} onChange={(event) => setMuscles(event.target.value)} placeholder="z. B. Waden, Achillessehne" />
          </div>
          <div>
            <label htmlFor="exercise-tempo" className={fieldLabel}>
              Tempo
            </label>
            <input id="exercise-tempo" className={`${textInput} w-full`} value={tempo} onChange={(event) => setTempo(event.target.value)} placeholder="z. B. 2 Sek. hoch, 3 Sek. runter" />
          </div>
        </div>

        <div>
          <p className={fieldLabel}>Seiten</p>
          <Segmented
            name="sides"
            legend="Seiten"
            value={sides}
            onChange={setSides}
            options={[
              { value: 'both', label: 'Beidseitig' },
              { value: 'Bein', label: 'Pro Bein' },
              { value: 'Seite', label: 'Pro Seite' },
            ]}
          />
          <p className="mt-2 px-1 text-small text-muted">Bei „pro Bein“ und „pro Seite“ gilt jede Satzangabe für jede Seite.</p>
        </div>

        <div className="card flex min-h-12.5 items-center justify-between gap-3 rounded-xl px-4">
          <span>Mit Zusatzgewicht</span>
          <Toggle label="Mit Zusatzgewicht" checked={weighted} onChange={setWeighted} hideLabel />
        </div>

        <div>
          <label htmlFor="exercise-cues" className={fieldLabel}>
            So geht’s (eine Zeile pro Schritt)
          </label>
          <textarea id="exercise-cues" className={textArea} value={cues} onChange={(event) => setCues(event.target.value)} rows={5} />
        </div>

        <div>
          <label htmlFor="exercise-mistakes" className={fieldLabel}>
            Typische Fehler (eine Zeile pro Fehler)
          </label>
          <textarea id="exercise-mistakes" className={textArea} value={mistakes} onChange={(event) => setMistakes(event.target.value)} rows={3} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primaryButton} disabled={name.trim() === ''}>
            Speichern
          </button>
          {exercise && (
            <button type="button" className={`${quietButton} text-redpen`} onClick={() => setConfirmDelete(true)}>
              Löschen
            </button>
          )}
        </div>
      </form>

      <Sheet open={picking} onClose={() => setPicking(false)} title="Bild wählen">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {[{ value: null, label: 'Kein Bild' }, ...mediaChoices].map((choice) => {
            const selected = choice.value === media
            return (
              <button
                key={choice.value ?? 'none'}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setMedia(choice.value)
                  setPicking(false)
                }}
                className={`pressable relative flex flex-col items-stretch gap-1 rounded-xl p-1 text-left ${selected ? 'bg-accent/15 outline-2 outline-accent' : 'bg-raised'}`}
              >
                <span className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-sheet">
                  <ExerciseMedia media={choice.value} name={choice.label} thumb className="size-full" />
                </span>
                <span className="line-clamp-2 px-1 pb-1 text-caption leading-tight">{choice.label}</span>
                {selected && (
                  <span className="absolute top-2 right-2 grid size-5 place-items-center rounded-full bg-accent text-white">
                    <Check size={13} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </Sheet>

      {exercise && (
        <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`„${exercise.name}“ löschen?`}>
          <p className="mb-5 text-muted">
            {usedIn.length > 0
              ? `Sie steht in ${usedIn.map((workout) => workout.name).join(', ')} und fällt dort weg. Dein Verlauf bleibt erhalten.`
              : 'Dein Verlauf bleibt erhalten.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={dangerButton} onClick={remove}>
              Löschen
            </button>
            <button type="button" className={secondaryButton} onClick={() => setConfirmDelete(false)}>
              Abbrechen
            </button>
          </div>
        </Sheet>
      )}
    </>
  )
}
