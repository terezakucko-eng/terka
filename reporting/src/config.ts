const env = import.meta.env

// Public Firebase web config of the shared project (the same one the publication plan uses).
// It is not a secret: access is enforced by Google sign-in + Firestore rules.
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? 'AIzaSyBNK4BLdITsJYfaW9zzUzK51knZfvuZIRw',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? 'publikacni-plan.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'publikacni-plan',
  appId: env.VITE_FIREBASE_APP_ID ?? '1:181178329527:web:a85dd1e9a542f03ec16032',
}

/** Demo build (npm run dev:demo): synthetic numbers, no Firebase, no sign-in. Never deployed. */
export const isDemo = env.MODE === 'demo'

export const allowedDomains: string[] = (env.VITE_ALLOWED_DOMAINS ?? 'ruzovyslon.cz')
  .split(',')
  .map((d: string) => d.trim().toLowerCase())
  .filter(Boolean)

export const isAllowedEmail = (email: string | null | undefined): boolean =>
  !!email && allowedDomains.some((d) => email.toLowerCase().endsWith(`@${d}`))
