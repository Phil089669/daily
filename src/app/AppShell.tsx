import { Outlet } from 'react-router'
import { UndoProvider } from '../components/Undo.tsx'
import { TabBar } from './TabBar'

export function AppShell() {
  return (
    <UndoProvider>
      <div className="min-h-dvh md:flex">
        <TabBar />
        <main className="w-full max-w-2xl px-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:px-12 md:pb-12">
          <Outlet />
        </main>
      </div>
    </UndoProvider>
  )
}
