import test from 'node:test'
import assert from 'node:assert/strict'
import { articles, cleanProgress, problems, reason, recommend, review, score } from '../docs/practice.js'

const now = Date.parse('2026-12-31T12:00:00Z')
const daysAgo = (days) => new Date(now - days * 86_400_000)

test('Hot 100 list is complete and unique', () => {
  assert.equal(problems.length, 100)
  assert.equal(new Set(problems.map((item) => item.id)).size, 100)
  assert.equal(new Set(problems.map((item) => item.slug)).size, 100)
  for (const id of Object.keys(articles)) assert.ok(problems.some((item) => String(item.id) === id))
})

test('older reviews and more mistakes raise priority', () => {
  const problem = problems[0]
  assert.ok(score(problem, review(null, 1, false, daysAgo(20)), now) > score(problem, review(null, 1, false, daysAgo(2)), now))
  assert.ok(score(problem, review(null, 1, true, daysAgo(2)), now) > score(problem, review(null, 1, false, daysAgo(2)), now))
})

test('recommendations skip today and rest mastered problems for 30 days', () => {
  const id = problems[0].id
  const includes = (item) => recommend({ [id]: item }, 100, now).some((problem) => problem.id === id)
  assert.equal(includes(undefined), true)
  assert.equal(includes(review(null, 1, false, daysAgo(0))), false)
  assert.equal(includes(review(null, 1, false, daysAgo(1))), true)
  assert.equal(includes(review(null, 3, false, daysAgo(29))), false)
  assert.equal(includes(review(null, 3, false, daysAgo(30))), true)
  assert.match(reason(problems[0], review(null, 1, true, daysAgo(5)), now), /错过 1 次，5 天/)
})

test('imported progress drops unknown problems and invalid fields', () => {
  const cleaned = cleanProgress({ 1: { status: 9, attempts: -1, mistakes: 'x', reviewedAt: 'nope', note: 5, history: [{ at: 'bad' }] }, 999999: { status: 2 }, 49: null })
  assert.deepEqual(cleaned, { 1: { status: 0, attempts: 0, mistakes: 0, reviewedAt: '', note: '', history: [] } })
  assert.deepEqual(cleanProgress([]), {})
  assert.deepEqual(cleanProgress(null), {})
  const item = review(review(null, 1, true, daysAgo(3)), 2, false, daysAgo(0))
  assert.deepEqual(cleanProgress(JSON.parse(JSON.stringify({ 1: item }))), { 1: item })
})
