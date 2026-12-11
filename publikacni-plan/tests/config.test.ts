import { describe, expect, it } from 'vitest'
import { authDomainFor } from '../src/config'

describe('authDomainFor', () => {
  it('keeps sign-in on the address the app is served from, for the project hosting addresses', () => {
    expect(authDomainFor('publikacni-plan.web.app', 'publikacni-plan')).toBe('publikacni-plan.web.app')
    expect(authDomainFor('publikacni-plan.firebaseapp.com', 'publikacni-plan')).toBe('publikacni-plan.firebaseapp.com')
  })

  it('falls back to the default helper address anywhere else', () => {
    for (const host of ['localhost', '127.0.0.1', 'publikacni-plan--pr12-abc.web.app', 'jiny-projekt.web.app', 'evil.example', undefined]) {
      expect(authDomainFor(host, 'publikacni-plan'), String(host)).toBe('publikacni-plan.firebaseapp.com')
    }
  })
})
