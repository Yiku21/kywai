import { describe, expect, it } from 'vitest'
import { MY_ACCOUNT_URL, myAccountUrl } from './myAccount'

describe('myAccountUrl', () => {
  it('en un espacio de kywai Cloud lleva a Mi cuenta', () => {
    expect(myAccountUrl('noa.nube.kywai.app')).toBe(MY_ACCOUNT_URL)
    expect(myAccountUrl('ABC.NUBE.KYWAI.APP')).toBe(MY_ACCOUNT_URL)
  })
  it('fuera de la nube no sale', () => {
    expect(myAccountUrl('127.0.0.1')).toBeNull()
    expect(myAccountUrl('localhost')).toBeNull()
    expect(myAccountUrl('cuenta.kywai.app')).toBeNull()
    expect(myAccountUrl('nube.kywai.app.evil.com')).toBeNull()
  })
})
