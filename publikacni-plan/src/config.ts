const env = import.meta.env

const PROJECT_ID: string = env.VITE_FIREBASE_PROJECT_ID ?? 'publikacni-plan'

/**
 * Where Google sign-in runs. Firebase Hosting serves the sign-in helper (/__/auth/…) on the app's own
 * address too; using it keeps the whole sign-in on one site. Across two sites (app on web.app, helper
 * on firebaseapp.com) phones lose the sign-in halfway ("missing initial state"). Only the project's two
 * hosting addresses qualify: their helper URLs are registered with Google, a preview address is not.
 */
export function authDomainFor(hostname: string | undefined, projectId = PROJECT_ID): string {
  const fallback = `${projectId}.firebaseapp.com`
  return hostname === `${projectId}.web.app` || hostname === fallback ? hostname : fallback
}

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? 'AIzaSyBNK4BLdITsJYfaW9zzUzK51knZfvuZIRw',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? authDomainFor(typeof location === 'undefined' ? undefined : location.hostname),
  projectId: env.VITE_USE_EMULATORS === 'true' ? 'demo-publikacni-plan' : PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID ?? '1:181178329527:web:a85dd1e9a542f03ec16032',
}

/**
 * The project's Google sign-in client (the one Firebase created for Google sign-in). Phones use it for Google's own
 * sign-in window (`src/google/gis.ts`). Public like the API key: it is part of every Google sign-in address.
 */
export const googleClientId: string = env.VITE_GOOGLE_CLIENT_ID ?? '181178329527-dpekdd3o3n754vbbh7s8ugqe8rrisn0s.apps.googleusercontent.com'

/** Sign-in helper and app on one address: the sign-in may leave the page and come back (see signIn). */
export const authOnOwnAddress = typeof location !== 'undefined' && firebaseConfig.authDomain === location.hostname

export const useEmulators = env.VITE_USE_EMULATORS === 'true'

/** Preview build without Firebase: no sign-in, data kept in this browser only (npm run build:demo). */
export const isDemo = env.VITE_DEMO === 'true'

export const allowedDomains: string[] = (env.VITE_ALLOWED_DOMAINS ?? 'ruzovyslon.cz')
  .split(',')
  .map((d: string) => d.trim().toLowerCase())
  .filter(Boolean)

export const isAllowedEmail = (email: string | null | undefined): boolean =>
  !!email && allowedDomains.some((d) => email.toLowerCase().endsWith(`@${d}`))
