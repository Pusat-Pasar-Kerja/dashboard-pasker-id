#!/usr/bin/env node
/**
 * Write one release number into every package.json and into package-lock.json, so the website
 * footer, the API health page and the git tag never disagree.
 *
 *   npm run version:set -- 1.2.0
 *   npm run version:set              show the current number
 *
 * Only numbers that go up are accepted. Committing and tagging stay a decision of a person.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function fail(message) {
  console.error(`[version] ${message}`)
  process.exit(1)
}

const open = (name) => JSON.parse(readFileSync(join(root, name), 'utf8'))
/** npm writes these files the same way: two spaces and a final newline. */
const store = (name, content) =>
  writeFileSync(join(root, name), `${JSON.stringify(content, null, 2)}\n`)

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const parts = (version) => version.split('.').map(Number)
function isHigher(next, now) {
  const [a, b] = [parts(next), parts(now)]
  const at = a.findIndex((value, i) => value !== b[i])
  return at >= 0 && a[at] > b[at]
}

const main = open('package.json')
const wanted = process.argv[2]?.replace(/^v/, '')
if (!wanted) {
  console.log(main.version)
  process.exit(0)
}
if (!SEMVER.test(wanted)) fail(`"${process.argv[2]}" is not a version like 1.2.0.`)
if (!isHigher(wanted, main.version)) fail(`${wanted} is not higher than ${main.version}.`)

const folders = ['', ...main.workspaces]
const lock = open('package-lock.json')
for (const folder of folders) {
  if (!lock.packages[folder]) fail(`package-lock.json does not know "${folder}"; run npm install.`)
}
lock.version = wanted
for (const folder of folders) {
  const name = join(folder, 'package.json')
  store(name, { ...open(name), version: wanted })
  lock.packages[folder].version = wanted
}
store('package-lock.json', lock)
console.log(`[version] ${main.version} -> ${wanted} in ${folders.length} packages.`)
console.log('[version] Next: describe it in CHANGELOG.md, commit, then tag it.')
