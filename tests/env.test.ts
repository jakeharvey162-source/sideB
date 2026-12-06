import { describe, expect, test } from 'bun:test'
describe('env', () => {
  test('document exists', () => {
    expect(typeof document).toBe('object')
    expect(typeof document.createElement).toBe('function')
  })
})
