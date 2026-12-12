import { RouterProvider } from 'react-router/dom'
import { LoginPage } from '../features/auth/LoginPage.tsx'
import { SetPasswordPage } from '../features/auth/SetPasswordPage.tsx'
import { router } from './router.tsx'
import { useSession } from './sessionContext.ts'

export function Root() {
  const session = useSession()
  if (session.status === 'loading') return null
  if (session.status === 'signedOut') return <LoginPage notice={session.notice} />
  if (session.status === 'recovery') return <SetPasswordPage email={session.email} />
  return <RouterProvider router={router} />
}
