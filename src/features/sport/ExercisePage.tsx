import { CircleX, ExternalLink, Gauge, LineChart, ListOrdered, Target } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { BarChart } from '../../components/charts/BarChart.tsx'
import { PageHeader } from '../../components/PageHeader.tsx'
import { groupedRow, rowSeparator, secondaryButton } from '../../components/styles.ts'
import { Widget } from '../../components/Widget.tsx'
import { useSportData } from '../../data/sportHooks.ts'
import { exerciseHistory, prescription, videoSearchUrl } from '../../domain/sport.ts'
import { dayDatum } from '../stats/series.ts'
import { ExerciseMedia } from './ExerciseMedia.tsx'
import { parseMedia, photoSources } from './media.ts'

const plain = (value: number) => value.toLocaleString('de-DE', { maximumFractionDigits: 1 })

export function ExercisePage() {
  const { id = '' } = useParams()
  const sport = useSportData()
  if (!sport) return null
  const exercise = sport.exerciseMap.get(id)
  if (!exercise) {
    return (
      <>
        <PageHeader title="Übung" back="/sport" />
        <p className="px-1 text-muted">Diese Übung gibt es nicht mehr.</p>
      </>
    )
  }

  const media = parseMedia(exercise.media)
  const portrait = media?.kind === 'photo' && media.key === 'split-squat'
  const history = exerciseHistory(sport.logs, exercise.id).slice(-12)
  const usedIn = sport.workouts.flatMap((workout) =>
    workout.items.filter((item) => item.exerciseId === exercise.id).map((item) => ({ workout, item })),
  )
  const warmupIn = sport.workouts.filter((workout) => workout.warmupIds.includes(exercise.id))

  return (
    <>
      <PageHeader
        title={exercise.name}
        subtitle={exercise.muscles ?? undefined}
        back="/sport"
        action={
          <Link to={`/sport/uebung/${encodeURIComponent(exercise.id)}/bearbeiten`} className="pressable inline-flex h-11 items-center rounded-lg px-2 text-accent">
            Bearbeiten
          </Link>
        }
      />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:sticky lg:top-16">
          <figure className="card overflow-hidden rounded-[1.375rem]">
            <ExerciseMedia
              media={exercise.media}
              name={exercise.name}
              className={`mx-auto w-full bg-raised ${portrait ? 'aspect-[2/3] max-h-[30rem]' : media?.kind === 'photo' ? 'aspect-[3/2]' : 'aspect-square max-h-[24rem] p-3'}`}
            />
            <figcaption className="border-t-[0.5px] border-rule px-4 py-2 text-caption text-muted">
              {media?.kind === 'photo'
                ? `Foto: free-exercise-db (${photoSources[media.key]?.entry.replaceAll('_', ' ') ?? media.key}), gemeinfrei`
                : media?.kind === 'figure'
                  ? 'Eigene Zeichnung'
                  : 'Kein Bild'}
            </figcaption>
          </figure>
          <a href={videoSearchUrl(exercise.name)} target="_blank" rel="noreferrer" className={`${secondaryButton} w-full`}>
            <ExternalLink size={18} />
            Video ansehen
          </a>
        </div>

        <div className="flex flex-col gap-4 lg:gap-6">
          {exercise.cues.length > 0 && (
            <Widget id="cues" title="So geht’s" icon={ListOrdered} color="var(--chart-sport)">
              <ol className="flex flex-col gap-2.5">
                {exercise.cues.map((cue, index) => (
                  <li key={index} className="flex gap-3">
                    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-fill text-small font-semibold">
                      {index + 1}
                    </span>
                    <span>{cue}</span>
                  </li>
                ))}
              </ol>
            </Widget>
          )}

          {exercise.mistakes.length > 0 && (
            <Widget id="mistakes" title="Typische Fehler" icon={CircleX} color="var(--sys-red)">
              <ul className="flex flex-col gap-2.5">
                {exercise.mistakes.map((mistake, index) => (
                  <li key={index} className="flex gap-3">
                    <CircleX size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
                    <span>{mistake}</span>
                  </li>
                ))}
              </ul>
            </Widget>
          )}

          {(exercise.tempo || usedIn.length > 0 || warmupIn.length > 0) && (
            <Widget id="details" title="Tempo und Einheiten" icon={Gauge} color="var(--sys-indigo)" flush>
              <ul>
                {exercise.tempo && (
                  <li className={groupedRow}>
                    <div className={rowSeparator}>
                      <span className="min-w-0 flex-1 text-muted">Tempo</span>
                      <span className="text-right">{exercise.tempo}</span>
                    </div>
                  </li>
                )}
                {usedIn.map(({ workout, item }) => (
                  <li key={workout.id} className={groupedRow}>
                    <Link to={`/sport/einheiten/${encodeURIComponent(workout.id)}`} className={rowSeparator}>
                      <span className="min-w-0 flex-1 truncate">{workout.name}</span>
                      <span className="shrink-0 text-muted tabular-nums">
                        {prescription(item, exercise.perSide)}
                        {item.fromWeek > 1 ? ` ab Woche ${item.fromWeek}` : ''}
                      </span>
                    </Link>
                  </li>
                ))}
                {warmupIn.map((workout) => (
                  <li key={`warmup-${workout.id}`} className={groupedRow}>
                    <Link to={`/sport/einheiten/${encodeURIComponent(workout.id)}`} className={rowSeparator}>
                      <span className="min-w-0 flex-1 truncate">{workout.name}</span>
                      <span className="shrink-0 text-muted">Aufwärmen</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Widget>
          )}

          <Widget id="history" title="Verlauf" icon={LineChart} color="var(--chart-sport)">
            {history.length === 0 ? (
              <p className="text-small text-muted">Sobald du Sätze dieser Übung abhakst, siehst du hier deine Bestwerte pro Training.</p>
            ) : (
              <div className="flex flex-col gap-5">
                {history.some((point) => point.bestReps !== null) && (
                  <BarChart
                    title={`${exercise.name}: beste Wiederholungen pro Training`}
                    data={history.map((point) => dayDatum(point.day, point.bestReps, 'date'))}
                    name="Bester Satz"
                    color="var(--chart-sport)"
                    format={plain}
                  />
                )}
                {exercise.weighted && history.some((point) => point.maxKg !== null) && (
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-small font-semibold">
                      <Target size={14} aria-hidden="true" />
                      Gewicht
                    </p>
                    <BarChart
                      title={`${exercise.name}: schwerstes Gewicht pro Training`}
                      data={history.map((point) => dayDatum(point.day, point.maxKg, 'date'))}
                      name="Gewicht"
                      color="var(--sys-indigo)"
                      format={(value) => `${plain(value)} kg`}
                      formatTick={plain}
                    />
                  </div>
                )}
              </div>
            )}
          </Widget>
        </div>
      </div>
    </>
  )
}
