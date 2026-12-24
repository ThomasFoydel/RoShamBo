import { Finger, FingerCurl, FingerDirection } from 'fingerpose'
import gestures from './index'

describe('battle gesture definitions', () => {
  const expectedNames = ['rock', 'bird', 'tree', 'paper', 'scissors']

  test('registers all five supported gestures', () => {
    expect(Object.keys(gestures).sort()).toEqual([...expectedNames].sort())
  })

  test('each gesture has a matching, unique name', () => {
    const names = Object.values(gestures).map((gesture) => gesture.name)

    expect(names.sort()).toEqual([...expectedNames].sort())
    expect(new Set(names).size).toBe(expectedNames.length)
  })

  test.each(expectedNames)('%s has valid curl scoring rules', (name) => {
    const gesture = gestures[name]
    const rules = Object.entries(gesture.curls)

    expect(rules.length).toBeGreaterThan(0)

    rules.forEach(([finger, curls]) => {
      expect(Number(finger)).toBeGreaterThanOrEqual(Finger.Thumb)
      expect(Number(finger)).toBeLessThanOrEqual(Finger.Pinky)
      expect(curls.length).toBeGreaterThan(0)

      curls.forEach(([curl, weight]) => {
        expect(Object.values(FingerCurl)).toContain(curl)
        expect(Number.isFinite(weight)).toBe(true)
      })
    })
  })

  test.each(expectedNames)('%s has valid direction scoring rules', (name) => {
    const rules = Object.entries(gestures[name].directions)

    rules.forEach(([finger, directions]) => {
      expect(Number(finger)).toBeGreaterThanOrEqual(Finger.Thumb)
      expect(Number(finger)).toBeLessThanOrEqual(Finger.Pinky)
      expect(directions.length).toBeGreaterThan(0)

      directions.forEach(([direction, weight]) => {
        expect(Object.values(FingerDirection)).toContain(direction)
        expect(Number.isFinite(weight)).toBe(true)
      })
    })
  })

  test.each(expectedNames)('%s can score a synthetic hand pose', (name) => {
    const curls = Array(5).fill(FingerCurl.NoCurl)
    const directions = Array(5).fill(FingerDirection.VerticalUp)

    expect(Number.isFinite(gestures[name].matchAgainst(curls, directions))).toBe(true)
  })
})
