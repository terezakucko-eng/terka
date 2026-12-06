/**
 * Stand-in for ./store in the preview build (vite --mode demo): somebody is always signed in, without Firebase.
 * The plan of the preview is a made-up spreadsheet kept in memory (`planExample.ts`).
 */
import type { User } from 'firebase/auth'
import { type Person } from '../lib/model'
import type { AuthState } from './store'

const DEMO_PERSON: Person = { uid: 'ukazka', name: 'Ukázkový uživatel', email: 'ukázka bez přihlášení' }
const DEMO_USER = { uid: DEMO_PERSON.uid, email: null, displayName: DEMO_PERSON.name, photoURL: null } as User

export function useAuth(): AuthState {
  return { status: 'in', user: DEMO_USER, person: DEMO_PERSON }
}

export async function signIn() {}
export async function signInTestUser() {}
export async function logOut() {}
