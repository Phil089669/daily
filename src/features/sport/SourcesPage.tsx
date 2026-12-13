import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader.tsx'
import { useSportData } from '../../data/sportHooks.ts'
import { ExerciseMedia } from './ExerciseMedia.tsx'
import { figureReasons, parseMedia, photoSources } from './media.ts'

export function SourcesPage() {
  const sport = useSportData()
  if (!sport) return null
  return (
    <>
      <PageHeader title="Woher die Bilder kommen" back="/sport" />
      <div className="space-y-4 text-body lg:max-w-2xl">
        <p>
          Die Fotos stammen aus der <span className="font-semibold">free-exercise-db</span> (github.com/yuhonas/free-exercise-db). Sie steht unter
          der Unlicense und ist damit gemeinfrei. Die Bilder liegen in der App selbst und funktionieren offline; sie werden nicht von fremden Seiten
          geladen.
        </p>
        <p className="text-muted">
          Wo kein Foto genau passt, zeigt die App eine eigene Strichfigur. Für Videos öffnet „Video ansehen“ eine YouTube-Suche; es wird nichts
          eingebettet.
        </p>
      </div>

      <ul className="card mt-6 overflow-hidden rounded-[1.375rem] lg:max-w-2xl">
        {sport.exercises.map((exercise) => {
          const media = parseMedia(exercise.media)
          const source =
            media?.kind === 'photo'
              ? `Foto: ${photoSources[media.key]?.entry ?? media.key}`
              : media?.kind === 'figure'
                ? 'Eigene Zeichnung'
                : 'Kein Bild'
          const reason = media?.kind === 'photo' ? photoSources[media.key]?.fit : media?.kind === 'figure' ? figureReasons[media.key] : undefined
          return (
            <li key={exercise.id} className="group/row border-b-[0.5px] border-rule last:border-b-0">
              <Link to={`/sport/uebung/${encodeURIComponent(exercise.id)}`} className="row-press flex items-start gap-3 px-4 py-3">
                <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-raised">
                  <ExerciseMedia media={exercise.media} name={exercise.name} thumb className="size-full" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{exercise.name}</span>
                  <span className="block text-small break-words">{source}</span>
                  {reason && <span className="mt-0.5 block text-small text-muted">{reason}</span>}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </>
  )
}
