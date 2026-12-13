import { Outlet, useMatches } from 'react-router'
import { UndoProvider } from '../components/Undo.tsx'
import { FocusWatcher } from './FocusWatcher.tsx'
import { SchoolWatcher } from './SchoolWatcher.tsx'
import { TabBar } from './TabBar'

/** Routes can ask for the wide layout with `handle: { wide: true }` (the dashboard on "Heute"). */
function useWide(): boolean {
  return useMatches().some((match) => (match.handle as { wide?: boolean } | undefined)?.wide === true)
}

export function AppShell() {
  const wide = useWide()
  return (
    <UndoProvider>
      <FocusWatcher />
      <SchoolWatcher />
      <div aria-hidden="true" className="ambient hidden md:block" />
      <div className="min-h-dvh md:flex">
        <TabBar />
        <main className="min-w-0 flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:overflow-x-clip md:px-10 md:pb-16 xl:px-14">
          <div className={`mx-auto w-full ${wide ? 'max-w-[82rem]' : 'max-w-2xl'}`}>
            <Outlet />
          </div>
        </main>
      </div>
    </UndoProvider>
  )
}
