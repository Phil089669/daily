import { Outlet, useMatches } from 'react-router'
import { UndoProvider } from '../components/Undo.tsx'
import { FocusWatcher } from './FocusWatcher.tsx'
import { SchoolWatcher } from './SchoolWatcher.tsx'
import { TabBar } from './TabBar'

/** Routes can ask for the wide layout with `handle: { wide: true }` and for no phone tab bar with `immersive`. */
function useHandle(key: 'wide' | 'immersive'): boolean {
  return useMatches().some((match) => (match.handle as Record<string, boolean> | undefined)?.[key] === true)
}

export function AppShell() {
  const wide = useHandle('wide')
  // Learning sessions hide the phone's tab bar, so nothing pulls away mid-quiz.
  const immersive = useHandle('immersive')
  return (
    <UndoProvider>
      <FocusWatcher />
      <SchoolWatcher />
      <div aria-hidden="true" className="ambient" />
      <div className="min-h-dvh md:flex">
        <div className={immersive ? 'contents max-md:hidden' : 'contents'}>
          <TabBar />
        </div>
        <main
          className={`min-w-0 flex-1 px-4 md:overflow-x-clip md:px-10 md:pb-16 xl:px-14 ${immersive ? 'pb-[calc(env(safe-area-inset-bottom)+1.5rem)]' : 'pb-[calc(env(safe-area-inset-bottom)+5.5rem)]'}`}
        >
          <div className={`mx-auto w-full ${wide ? 'max-w-[82rem]' : 'max-w-2xl'}`}>
            <Outlet />
          </div>
        </main>
      </div>
    </UndoProvider>
  )
}
