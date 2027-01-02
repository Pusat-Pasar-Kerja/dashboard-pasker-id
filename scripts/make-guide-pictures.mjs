#!/usr/bin/env node
/**
 * Pictures for the guide (Panduan): one per step, the control to press inside a box, in
 * Indonesian and English. Written to apps/web/src/guide/pictures/{id,en}/<topic>-<step>.webp,
 * where the build gives them a hashed name, so a new picture is never hidden by an old cache.
 *
 * Taken from the LOCAL app filled with the made-up sample, never from the server:
 *   npm run db:start && npm run db:seed && npm run dev
 *   npm run guide:pictures                  every picture
 *   npm run guide:pictures -- open board    only these topics
 *   npm run guide:pictures -- --lang=en     only one language
 *
 * Headless Chrome or Edge through the DevTools protocol, so no extra package is needed. The
 * password of the sample accounts comes from SEED_PASSWORD or .local-db/akun-contoh.txt and is
 * never printed. What the pictures change for a moment (the language of an account, a two-step
 * key) is put back at the end; two download requests of the sample editor stay, for the
 * pictures of the next run. Nothing is saved, imported or sent for approval.
 * Env: CHROME_PATH when the browser is not in a usual place, GUIDE_WEB for another address.
 */
// The functions handed to the browser (helper(), Tab.call) run in the page, with its globals.
/* global window, document, getComputedStyle, innerWidth, innerHeight, Node, NodeFilter, CSS */
import { spawn } from 'node:child_process'
import { createHmac } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sharp = createRequire(join(root, 'apps/api/package.json'))('sharp')
export const WEB = (process.env.GUIDE_WEB ?? 'http://127.0.0.1:5183/dashboard').replace(/\/$/, '')
const OUT = join(root, 'apps/web/src/guide/pictures')
/**
 * A laptop screen, drawn at 1440 x 900: as sharp as the largest the guide shows it (about 1170
 * screen pixels wide), small enough for about 6 MB for every picture in both languages. Keep
 * PICTURE_SIZE in apps/web/src/guide/pictures.ts in step.
 */
const VIEW = { width: 1280, height: 800, scale: 1.125 }
const QUALITY = 74
export const ACCOUNTS = {
  editor: 'penyunting@example.test',
  admin: 'admin@example.test',
  viewer: 'pembaca@example.test',
}
/** Links in the pictures show the public address readers know, not the developer's computer. */
const LOCAL_ORIGIN = new URL(WEB).origin
const PUBLIC_ORIGIN = 'https://paskerid.kemnaker.go.id'
const LOCAL_HOST = new URL(WEB).host
const PUBLIC_HOST = new URL(PUBLIC_ORIGIN).host
const { encode: encodeQr } = createRequire(join(root, 'apps/web/package.json'))('uqr')

/** The same path as components/QrCode.tsx draws, so a QR code can carry the public address. */
function qrPath(value) {
  const qr = encodeQr(value, { ecc: 'M', border: 2 })
  let d = ''
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`
    })
  })
  return { d, cells: qr.size }
}

// ---------------------------------------------------------------- texts of the screens
const PARTS = ['server', 'admin', 'board', 'chart', 'data', 'editor', 'guide', 'public']
/** The same lookup as the app: core.json at the top, every other file under its own name. */
export function texts(lng) {
  const dir = join(root, 'apps/web/src/i18n/locales', lng)
  const read = (name) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'))
  const all = read('core')
  for (const part of PARTS) all[part] = read(part)
  return (key, values = {}) => {
    const value = key.split('.').reduce((node, step) => node?.[step], all)
    if (typeof value !== 'string') throw new Error(`No ${lng} text for ${key}`)
    return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name) => String(values[name] ?? ''))
  }
}

/** The sample password, read here and handed to the browser only. */
export function password() {
  if (process.env.SEED_PASSWORD) return process.env.SEED_PASSWORD
  const file = join(root, '.local-db/akun-contoh.txt')
  if (!existsSync(file)) throw new Error('No sample accounts: run npm run db:seed first.')
  const match = readFileSync(file, 'utf8').match(/^Kata sandi:\s*(.+?)\s*$/m)
  if (!match) throw new Error('.local-db/akun-contoh.txt has no password line.')
  return match[1]
}

/** A code of the authenticator app (HMAC-SHA1, 6 digits, 30 seconds), as the API expects. */
export function appCode(secret, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const char of secret.replace(/[\s=]/g, '').toUpperCase()) {
    const value = alphabet.indexOf(char)
    if (value < 0) throw new Error('The key is not base32.')
    bits += value.toString(2).padStart(5, '0')
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)))
  const hash = createHmac('sha1', key).update(counter).digest()
  const offset = hash[hash.length - 1] & 15
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

// ---------------------------------------------------------------- the browser
const BROWSERS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

class Cdp {
  constructor(socket) {
    this.socket = socket
    this.next = 0
    this.calls = new Map()
    this.waiting = []
    this.listeners = []
    socket.addEventListener('message', (event) => this.receive(JSON.parse(String(event.data))))
  }
  receive(message) {
    if (message.id) {
      const call = this.calls.get(message.id)
      if (!call) return
      this.calls.delete(message.id)
      if (message.error) call.reject(new Error(`${call.method}: ${message.error.message}`))
      else call.resolve(message.result)
      return
    }
    for (const listen of this.listeners) listen(message)
    for (const wait of [...this.waiting]) {
      if (wait.method !== message.method || wait.session !== message.sessionId) continue
      this.waiting.splice(this.waiting.indexOf(wait), 1)
      wait.resolve(message.params)
    }
  }
  send(method, params = {}, sessionId) {
    const id = ++this.next
    this.socket.send(JSON.stringify({ id, method, params, sessionId }))
    return new Promise((resolve, reject) => this.calls.set(id, { resolve, reject, method }))
  }
  once(method, session, timeout = 30_000) {
    return new Promise((resolve, reject) => {
      const wait = { method, session, resolve }
      this.waiting.push(wait)
      setTimeout(() => {
        const at = this.waiting.indexOf(wait)
        if (at < 0) return
        this.waiting.splice(at, 1)
        reject(new Error(`No ${method} within ${timeout / 1000} s`))
      }, timeout)
    })
  }
}

/** Starts the browser in a throw-away profile; close() ends it and removes the profile. */
export async function launch() {
  const browser = BROWSERS.find((candidate) => candidate && existsSync(candidate))
  if (!browser) throw new Error('Chrome or Edge not found; set CHROME_PATH')
  const profile = mkdtempSync(join(tmpdir(), 'dashboard-guide-'))
  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-sync',
      '--mute-audio',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      `--window-size=${VIEW.width},${VIEW.height}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 150 && !existsSync(portFile); i++) await sleep(100)
  if (!existsSync(portFile)) throw new Error('The browser did not start.')
  await sleep(100)
  const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n')
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true })
    socket.addEventListener('error', () => fail(new Error('No DevTools connection')), {
      once: true,
    })
  })
  const cdp = new Cdp(socket)
  const close = async () => {
    await cdp.send('Browser.close').catch(() => undefined)
    socket.close()
    for (let i = 0; i < 50 && child.exitCode === null; i++) await sleep(100)
    if (child.exitCode === null) child.kill()
    await sleep(300)
    // Edge's helper processes may hold the profile a moment longer; a profile left behind must
    // not stop the run from moving its pictures in.
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
    } catch {
      await sleep(3000)
      try {
        rmSync(profile, { recursive: true, force: true })
      } catch (error) {
        console.warn(
          `Could not remove the browser profile ${profile} (${error.code}); delete it by hand.`,
        )
      }
    }
  }
  return { cdp, close }
}

// ---------------------------------------------------------------- inside the page
/** Installed in every page: finds controls the way a reader names them, draws the boxes. */
function helper() {
  const ROLES = {
    button: 'button,[role=button]',
    link: 'a[href]',
    tab: '[role=tab]',
    textbox:
      'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]),textarea',
    combobox: 'select,[role=combobox]',
    switch: 'input[type=checkbox],[role=switch],[role=checkbox]',
    radio: 'input[type=radio],[role=radio]',
    heading: 'h1,h2,h3,h4,h5,h6',
    dialog: '[role=dialog],[role=alertdialog]',
    menu: '[role=menu]',
    menuitem: '[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox]',
    option: '[role=option]',
    table: 'table,[role=table],[role=grid]',
    form: 'form',
  }
  const tidy = (text) => (text ?? '').replace(/\s+/g, ' ').trim()
  const shown = (el) => {
    const box = el.getBoundingClientRect()
    if (box.width === 0 && box.height === 0) return false
    if (el.closest('[inert],[aria-hidden="true"]')) return false
    // A closed menu is often still there, only see-through.
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  /** The nearest framed box around an element: a card, a dialog part, a dashed drop zone. */
  const cardOf = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node)
      const framed =
        (parseFloat(style.borderTopWidth) >= 1 && style.borderTopStyle !== 'none') ||
        style.boxShadow !== 'none'
      if (framed && parseFloat(style.borderTopLeftRadius) >= 6) return node
    }
    return el
  }
  /** The form field around an input: the nearest box that also holds its label. */
  const fieldOf = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      if (node.querySelector('label')) return node
    }
    return el
  }
  const labelled = (el) => {
    const ids = el.getAttribute('aria-labelledby')
    if (ids)
      return ids
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
      if (label) return label.textContent
    }
    return ''
  }
  const nameOf = (el) =>
    tidy(
      el.getAttribute('aria-label') ||
        labelled(el) ||
        (el.matches('input,textarea,select') ? '' : el.textContent) ||
        el.getAttribute('title') ||
        el.getAttribute('placeholder') ||
        el.getAttribute('alt'),
    )
  function all(spec, scope = document) {
    let places = [scope]
    if (spec.within) places = all(spec.within, scope)
    const found = []
    for (const place of places) {
      const selector = spec.css ?? (spec.role ? ROLES[spec.role] : '*')
      for (const el of place.querySelectorAll(selector)) {
        if (!shown(el)) continue
        if (spec.name !== undefined && nameOf(el) !== tidy(spec.name)) continue
        if (spec.has !== undefined && !nameOf(el).includes(tidy(spec.has))) continue
        if (spec.match !== undefined && !new RegExp(spec.match).test(nameOf(el))) continue
        if (spec.text !== undefined) {
          if (tidy(el.textContent) !== tidy(spec.text)) continue
          // The innermost element that holds the whole text.
          if ([...el.children].some((child) => tidy(child.textContent) === tidy(spec.text)))
            continue
        }
        let target = el
        for (let step = 0; step < (spec.parent ?? 0); step++)
          target = target.parentElement ?? target
        if (spec.up === 'card') target = cardOf(target)
        else if (spec.up === 'field') target = fieldOf(target)
        else if (spec.up) target = target.closest(spec.up) ?? target
        found.push(target)
      }
    }
    return [...new Set(found)]
  }
  function one(spec) {
    const list = all(spec)
    const at = spec.nth ?? 0
    return list.at(at) ?? null
  }
  function boxOf(spec) {
    const parts = spec.union ?? [spec]
    const boxes = parts.map((part) => one(part)?.getBoundingClientRect())
    if (boxes.some((box) => !box)) return null
    const left = Math.min(...boxes.map((b) => b.left))
    const top = Math.min(...boxes.map((b) => b.top))
    const right = Math.max(...boxes.map((b) => b.right))
    const bottom = Math.max(...boxes.map((b) => b.bottom))
    return { left, top, width: right - left, height: bottom - top }
  }
  function unmark() {
    for (const el of document.querySelectorAll('[data-guide-mark]')) el.remove()
  }
  function mark(specs) {
    unmark()
    const missing = []
    for (const spec of specs) {
      const box = boxOf(spec)
      if (!box) {
        missing.push(JSON.stringify(spec))
        continue
      }
      if (box.top + box.height < 0 || box.top > innerHeight) {
        missing.push(`off-screen ${JSON.stringify(spec)}`)
        continue
      }
      const pad = spec.pad ?? 6
      const frame = document.createElement('div')
      frame.setAttribute('data-guide-mark', '')
      const left = Math.max(2, box.left - pad)
      const top = Math.max(2, box.top - pad)
      const right = Math.min(innerWidth - 2, box.left + box.width + pad)
      const bottom = Math.min(innerHeight - 2, box.top + box.height + pad)
      Object.assign(frame.style, {
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${right - left}px`,
        height: `${bottom - top}px`,
        border: '3px solid #ea580c',
        borderRadius: '12px',
        boxShadow: '0 0 0 3px rgba(255,255,255,0.95), 0 0 0 9px rgba(234,88,12,0.22)',
        zIndex: '2147483647',
        pointerEvents: 'none',
        boxSizing: 'border-box',
      })
      document.body.append(frame)
    }
    return missing
  }
  /** Blurs what a picture must not show; returns what was not found, so nothing slips through. */
  function blur(specs) {
    const missing = []
    for (const spec of specs) {
      const found = all(spec)
      if (found.length === 0) missing.push(JSON.stringify(spec))
      for (const el of found) el.style.filter = 'blur(7px)'
    }
    return missing
  }
  /** The part of the page that scrolls around an element: a panel of its own, or the window. */
  const scrollerOf = (el) => {
    for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) {
        return node
      }
    }
    return window
  }
  /**
   * Whether the element stays put when the window scrolls (a side menu, a header, a dialog). A
   * panel that scrolls on its own is not: its contents can still be brought into view.
   */
  const pinned = (el) => {
    if (scrollerOf(el) !== window) return false
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      if (/^(fixed|sticky)$/.test(getComputedStyle(node).position)) return true
    }
    return false
  }
  /**
   * Scrolls the boxes into view: all of them when they fit together, else the first. Boxes in a
   * pinned part (the side menu) are already in view and do not count.
   */
  function reveal(specs) {
    const list = (Array.isArray(specs) ? specs : [specs]).filter((spec) => {
      const el = one(spec.union?.[0] ?? spec)
      return el && boxOf(spec) && !pinned(el)
    })
    if (list.length === 0) return false
    const boxes = list.map(boxOf)
    const top = 80
    const bottom = innerHeight - 16
    let lo = Math.min(...boxes.map((b) => b.top))
    let hi = Math.max(...boxes.map((b) => b.top + b.height))
    if (hi - lo > bottom - top) {
      lo = boxes[0].top
      hi = boxes[0].top + boxes[0].height
    }
    if (lo >= top && hi <= bottom) return true
    const room = bottom - top
    const wanted = hi - lo <= room ? top + (room - (hi - lo)) / 2 : top
    scrollerOf(one(list[0].union?.[0] ?? list[0])).scrollBy({
      top: lo - wanted,
      behavior: 'instant',
    })
    return true
  }
  function center(spec) {
    const el = one(spec)
    if (!el) return null
    const box = el.getBoundingClientRect()
    if (box.top < 72 || box.bottom > innerHeight - 8) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' })
    }
    const now = el.getBoundingClientRect()
    return { x: now.left + now.width / 2, y: now.top + now.height / 2 }
  }
  /** A native select or input changed the way React notices. */
  function setValue(spec, value) {
    const el = one(spec)
    if (!el) return false
    const proto = Object.getPrototypeOf(el)
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }
  function busy() {
    if (document.readyState !== 'complete') return true
    return document.querySelector('[aria-busy="true"], .animate-pulse') !== null
  }
  /** A short list of what can be pressed, to write new scenes. */
  function controls(limit = 200) {
    const lines = []
    for (const [role, selector] of Object.entries(ROLES)) {
      if (role === 'form') continue
      for (const el of document.querySelectorAll(selector)) {
        if (!shown(el)) continue
        const box = el.getBoundingClientRect()
        lines.push(
          `${role} "${nameOf(el).slice(0, 70)}" @${Math.round(box.left)},${Math.round(box.top)}`,
        )
      }
    }
    return lines.slice(0, limit)
  }
  /** Every shown field value that holds the given address: the values a QR code may carry. */
  function addressValues(from) {
    const values = new Set()
    for (const el of document.querySelectorAll('input, textarea')) {
      if (el.value.includes(from)) values.add(el.value)
    }
    return [...values]
  }
  /**
   * Shows the public address in place of the developer's computer: in fields, in text, and in
   * QR codes, whose paths come ready from the script. Returns how many QR codes kept the old one.
   */
  function swapAddress(from, to, codes) {
    for (const el of document.querySelectorAll('input, textarea')) {
      if (el.value.includes(from)) el.value = el.value.split(from).join(to)
    }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue.includes(from)) node.nodeValue = node.nodeValue.split(from).join(to)
    }
    let kept = 0
    for (const path of document.querySelectorAll('svg path')) {
      const d = path.getAttribute('d') ?? ''
      if (!/^M\d+ \d+h1v1h-1z/.test(d)) continue
      const code = codes.find((c) => c.before === d)
      if (!code) {
        kept += 1
        continue
      }
      const svg = path.ownerSVGElement
      path.setAttribute('d', code.after)
      svg.setAttribute('viewBox', `0 0 ${code.cells} ${code.cells}`)
      for (const rect of svg.querySelectorAll('rect')) {
        rect.setAttribute('width', String(code.cells))
        rect.setAttribute('height', String(code.cells))
      }
    }
    return kept
  }
  // The spelling checker underlines Indonesian words in red; readers would think it is a fault.
  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.setAttribute('spellcheck', 'false')
  })
  window.__guide = {
    all,
    one,
    mark,
    unmark,
    blur,
    reveal,
    center,
    setValue,
    busy,
    controls,
    nameOf,
    addressValues,
    swapAddress,
  }
}

export class Tab {
  constructor(cdp, session, label) {
    this.cdp = cdp
    this.session = session
    this.label = label
    this.flying = new Set()
    cdp.listeners.push((message) => {
      if (message.sessionId !== session) return
      // "Leave this page?" after an unsaved change: the pictures never save anything.
      if (message.method === 'Page.javascriptDialogOpening') {
        void this.send('Page.handleJavaScriptDialog', { accept: true })
        return
      }
      const id = message.params?.requestId
      if (message.method === 'Network.requestWillBeSent') this.flying.add(id)
      if (
        message.method === 'Network.loadingFinished' ||
        message.method === 'Network.loadingFailed'
      ) {
        this.flying.delete(id)
      }
    })
  }
  send(method, params) {
    return this.cdp.send(method, params, this.session)
  }
  static async open(cdp, label, context) {
    const { targetId } = await cdp.send('Target.createTarget', {
      url: 'about:blank',
      ...(context ? { browserContextId: context } : {}),
    })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    const tab = new Tab(cdp, sessionId, label)
    await tab.send('Page.enable')
    await tab.send('Runtime.enable')
    await tab.send('Network.enable')
    await tab.send('Emulation.setDeviceMetricsOverride', {
      width: VIEW.width,
      height: VIEW.height,
      deviceScaleFactor: VIEW.scale,
      mobile: false,
    })
    await tab.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-motion', value: 'reduce' },
        { name: 'prefers-color-scheme', value: 'light' },
      ],
    })
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${helper})()` })
    return tab
  }
  /** Runs fn(...args) in the page; arguments travel as values and are never printed. */
  async call(fn, ...args) {
    const { result: page } = await this.send('Runtime.evaluate', { expression: 'globalThis' })
    const answer = await this.send('Runtime.callFunctionOn', {
      objectId: page.objectId,
      functionDeclaration: String(fn),
      arguments: args.map((value) => ({ value })),
      awaitPromise: true,
      returnByValue: true,
    })
    if (answer.exceptionDetails) {
      const detail = answer.exceptionDetails
      throw new Error(
        `${this.label}: ${detail.exception?.description?.split('\n')[0] ?? detail.text}`,
      )
    }
    return answer.result.value
  }
  async quiet(timeout = 20_000) {
    const until = Date.now() + timeout
    let calm = 0
    while (Date.now() < until) {
      const busy = this.flying.size > 0 || (await this.call(() => window.__guide?.busy() ?? true))
      calm = busy ? 0 : calm + 1
      if (calm >= 4) break
      await sleep(150)
    }
    await this.call(() => document.fonts.ready.then(() => true))
    await sleep(250)
  }
  async goto(path) {
    const loaded = this.cdp.once('Page.loadEventFired', this.session)
    await this.send('Page.navigate', { url: `${WEB}${path}` })
    await loaded
    this.flying.clear()
    await this.quiet()
  }
  async waitFor(spec, timeout = 15_000) {
    const until = Date.now() + timeout
    while (Date.now() < until) {
      if (await this.call((s) => window.__guide.one(s) !== null, spec)) return
      await sleep(150)
    }
    throw new Error(`${this.label}: not found ${JSON.stringify(spec)}`)
  }
  async click(spec) {
    await this.waitFor(spec)
    const point = await this.call((s) => window.__guide.center(s), spec)
    await sleep(120)
    const at = await this.call((s) => window.__guide.center(s), spec)
    const { x, y } = at ?? point
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await this.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
    await this.quiet()
  }
  /** Presses a point of the page, for a bar inside a chart picture. */
  async clickAt(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await this.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    })
    await this.quiet()
  }
  async type(spec, text, { clear = true } = {}) {
    await this.click(spec)
    if (clear) await this.call((s) => window.__guide.one(s)?.select?.(), spec)
    await this.send('Input.insertText', { text })
    await this.quiet()
  }
  async key(key, code = key, keyCode = 0) {
    const base = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode }
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
    await this.quiet()
  }
  async files(selector, paths) {
    const { root: doc } = await this.send('DOM.getDocument', { depth: 0 })
    const { nodeId } = await this.send('DOM.querySelector', { nodeId: doc.nodeId, selector })
    if (!nodeId) throw new Error(`${this.label}: no file field ${selector}`)
    await this.send('DOM.setFileInputFiles', { nodeId, files: paths })
    await this.quiet()
  }
  async scroll(y) {
    await this.call((top) => window.scrollTo({ top, behavior: 'instant' }), y)
    await this.quiet()
  }
  /** Draws the boxes, takes the picture, and stores it small. Returns the size in bytes. */
  async shot(file, marks = [], { blur = [] } = {}) {
    if (marks.length > 0) {
      await this.call((list) => window.__guide.reveal(list), marks)
      await sleep(250)
    }
    const unblurred = await this.call((specs) => window.__guide.blur(specs), blur)
    if (unblurred.length > 0)
      throw new Error(`${this.label}: could not blur ${unblurred.join(', ')}`)
    const values = await this.call((from) => window.__guide.addressValues(from), LOCAL_ORIGIN)
    const codes = values.map((value) => {
      const after = qrPath(value.split(LOCAL_ORIGIN).join(PUBLIC_ORIGIN))
      return { before: qrPath(value).d, after: after.d, cells: after.cells }
    })
    const kept = await this.call(
      (from, to, list) => window.__guide.swapAddress(from, to, list),
      LOCAL_ORIGIN,
      PUBLIC_ORIGIN,
      codes,
    )
    await this.call((from, to) => window.__guide.swapAddress(from, to, []), LOCAL_HOST, PUBLIC_HOST)
    if (kept > 0 && values.length > 0) {
      throw new Error(`${this.label}: a QR code still holds the local address in ${file}`)
    }
    const missing = await this.call((specs) => window.__guide.mark(specs), marks)
    if (missing.length > 0) throw new Error(`${this.label}: no ${missing.join(', ')} for ${file}`)
    await sleep(120)
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' })
    await this.call(() => window.__guide.unmark())
    mkdirSync(dirname(file), { recursive: true })
    await sharp(Buffer.from(data, 'base64'))
      .webp({ quality: QUALITY, effort: 6, smartSubsample: true })
      .toFile(file)
    return statSync(file).size
  }
  /** Signs in through the same API as the sign-in page; the password stays in the browser. */
  async signIn(email) {
    await this.goto('/login')
    const status = await this.call(
      async (base, address, secret) => {
        const answer = await fetch(`${base}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email: address, password: secret, remember: false }),
        })
        return answer.status
      },
      new URL(WEB).pathname,
      email,
      password(),
    )
    if (status !== 200) throw new Error(`${this.label}: signing in answered ${status}`)
  }
  /** A call to the API with the browser's own session, for the few states set up by hand. */
  async api(method, path, body) {
    return this.call(
      async (base, verb, where, payload) => {
        const token = document.cookie
          .split('; ')
          .map((part) => part.split('='))
          .find(([name]) => name === 'dp_csrf' || name === '__Host-dp_csrf')?.[1]
        const answer = await fetch(`${base}/api/v1${where}`, {
          method: verb,
          headers: {
            ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(token ? { 'X-CSRF-Token': decodeURIComponent(token) } : {}),
          },
          credentials: 'include',
          body: payload === undefined ? undefined : JSON.stringify(payload),
        })
        const text = await answer.text()
        return { status: answer.status, body: text ? JSON.parse(text) : null }
      },
      new URL(WEB).pathname,
      method,
      path,
      body,
    )
  }
}

export async function newContext(cdp) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext', {
    disposeOnDetach: true,
  })
  return browserContextId
}

// ---------------------------------------------------------------- the made-up sample
const esc = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const DEMAND = 'kebutuhan-tenaga-kerja'
/** Names from `npm run db:seed`, whose content has both languages. */
const SAMPLE = {
  id: {
    search: 'tenaga kerja',
    year: 'Tahun',
    firstPage: 'Ringkasan',
    secondPage: 'Peta dan Perbandingan',
    education: 'Lowongan Menurut Pendidikan',
    total: 'Total Lowongan',
    demand: 'Kebutuhan Tenaga Kerja',
    workspace: 'Contoh Pasar Kerja',
    source: 'Sumber',
    purpose: 'Bahan rapat koordinasi penempatan tenaga kerja di Jawa Barat.',
  },
  en: {
    search: 'labour',
    year: 'Year',
    firstPage: 'Summary',
    secondPage: 'Map and Comparison',
    education: 'Vacancies by Education',
    total: 'Total Vacancies',
    demand: 'Labour Demand',
    workspace: 'Labour Market Sample',
    source: 'Source',
    purpose: 'Material for a coordination meeting on job placement in West Java.',
  },
}
/** A small made-up table for the upload steps. */
const SAMPLE_CSV = [
  'Provinsi,Tahun,Jumlah Lowongan,Jumlah Pelamar',
  'Aceh,2026,1250,4310',
  'Sumatera Utara,2026,3420,9875',
  'Sumatera Barat,2026,1980,5120',
  'Riau,2026,2210,6045',
  'Jambi,2026,1105,3380',
  'Sumatera Selatan,2026,2760,7710',
  'Bengkulu,2026,640,2150',
  'Lampung,2026,2390,6930',
].join('\n')

const sidebar = (L, key) => ({ role: 'link', match: `^${esc(L(key))}(\\d.*)?$` })
const dialog = { role: 'dialog' }
/** The key typed by hand instead of scanning, shown in groups of four. */
const SETUP_KEY = { css: 'p', match: '[A-Z2-7]{4} [A-Z2-7]{4} [A-Z2-7]{4}' }

// ---------------------------------------------------------------- one scene per picture
// name: <topic>-<step> as in guide.json, or <topic> alone for a topic without steps.
// run() brings the page into place and returns the boxes; after() puts things back.
const SCENES = [
  // ---------------- visitors
  {
    name: 'open-1',
    as: 'visitor',
    async run(tab, L, S) {
      await tab.goto('/')
      const box = { role: 'textbox', name: L('public.gallery.search') }
      await tab.type(box, S.search)
      const press = { role: 'button', name: L('actions.search') }
      await tab.click(press)
      return [{ union: [box, press] }]
    },
  },
  {
    name: 'open-2',
    as: 'visitor',
    async run(tab) {
      await tab.goto('/')
      return [{ css: `a[href$="/lihat/${DEMAND}"]` }]
    },
  },
  {
    name: 'open-3',
    as: 'visitor',
    async run(tab, L, S) {
      await tab.goto(`/lihat/${DEMAND}`)
      return [{ role: 'button', name: S.firstPage, up: 'card' }]
    },
  },
  {
    name: 'filter-1',
    as: 'visitor',
    async run(tab, L, S) {
      await tab.goto(`/lihat/${DEMAND}`)
      const year = { role: 'button', match: `^${esc(S.year)}:` }
      await tab.click(year)
      await tab.waitFor({ role: 'option' })
      // The open list alone: it is wider than the filter and would cover the next one.
      return [{ role: 'listbox', css: '[role=listbox]' }]
    },
  },
  {
    name: 'filter-2',
    as: 'visitor',
    async run(tab, L, S) {
      await tab.goto(`/lihat/${DEMAND}`)
      const card = {
        role: 'button',
        name: L('board.card.menu', { title: S.education }),
        up: 'card',
      }
      await tab.waitFor(card)
      await tab.call((spec) => window.__guide.reveal(spec), card)
      await tab.quiet()
      // ECharts draws each bar as an SVG path: press the longest one.
      const point = await tab.call((spec) => {
        const box = window.__guide.one(spec)
        const bars = [...box.querySelectorAll('svg path')]
          .map((path) => path.getBoundingClientRect())
          .filter((r) => r.width > 8 && r.height > 8 && (r.width < 160 || r.height < 60))
          .sort((a, b) => b.width * b.height - a.width * a.height)
        const bar = bars[0]
        return bar
          ? { x: bar.left + bar.width / 2, y: bar.top + Math.min(bar.height / 2, 30) }
          : null
      }, card)
      if (!point) throw new Error('No bar in the education chart')
      await tab.clickAt(point.x, point.y)
      return [card]
    },
  },
  {
    name: 'filter-4',
    as: 'visitor',
    // Same page: the bar pressed in filter-2 still filters, so the reset button is on.
    async run(tab, L) {
      await tab.scroll(0)
      return [{ role: 'button', name: L('board.toolbar.RESET') }]
    },
  },
  {
    name: 'filter-3',
    as: 'visitor',
    async run(tab, L) {
      await tab.goto(`/lihat/${DEMAND}?f_provinsi=Jawa+Barat`)
      await tab.click({ role: 'button', name: L('board.toolbar.DOWNLOAD') })
      return [{ css: '[data-popover]', pad: 6 }]
    },
  },
  {
    name: 'buttons',
    as: 'visitor',
    async run(tab, L) {
      await tab.goto(`/lihat/${DEMAND}`)
      const first = { role: 'button', name: L('board.toolbar.UNDO') }
      return [{ union: [first, { role: 'button', name: L('board.toolbar.SHARE') }], pad: 8 }]
    },
  },
  {
    name: 'numbers',
    as: 'visitor',
    async run(tab, L, S) {
      await tab.goto(`/lihat/${DEMAND}`)
      return [{ css: 'footer', match: `^${esc(S.source)}` }]
    },
  },
  {
    name: 'access',
    as: 'visitor',
    async run(tab, L) {
      await tab.goto(`/lihat/${DEMAND}`)
      await tab.click({ role: 'button', name: L('a11y.button') })
      return [{ css: 'aside', name: L('a11y.title'), pad: 0 }]
    },
  },
  {
    name: 'signIn-1',
    as: 'visitor',
    async run(tab, L) {
      await tab.goto('/login')
      await tab.type({ css: 'input[type=email]' }, ACCOUNTS.editor)
      // Only dots for the picture: the real password never goes into this page.
      await tab.type({ css: 'input[type=password]' }, 'contoh-saja')
      return [
        { role: 'link', name: L('nav.signIn') },
        { css: 'form', pad: 10 },
      ]
    },
  },
  {
    name: 'iframe-2',
    as: 'visitor',
    async run(tab, L) {
      await tab.goto(`/lihat/${DEMAND}`)
      await tab.click({ role: 'button', name: L('board.toolbar.SHARE') })
      const code = { role: 'textbox', name: L('board.share.embed') }
      return [{ union: [code, { role: 'button', name: L('actions.copy'), nth: -1 }] }]
    },
  },

  // ---------------- editors
  {
    name: 'signIn-2',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/profile')
      return [{ role: 'heading', name: L('pages.profile.passwordTitle'), up: 'card' }]
    },
  },
  {
    name: 'signIn-3',
    as: 'editor',
    async run(tab, L, S) {
      // With one workspace, it opens straight away; its name heads the menu on the left.
      await tab.goto('/ruang')
      return [{ text: S.workspace, nth: 0, parent: 1 }]
    },
  },
  {
    name: 'data-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/data')
      return [sidebar(L, 'nav.data'), { role: 'link', name: L('data.new.title') }]
    },
  },
  {
    name: 'data-2',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/data/baru')
      await tab.click({ text: L('data.new.originFile') })
      await tab.waitFor({ css: 'label', text: L('data.file.pick') })
      return [
        { text: L('data.new.origin'), parent: 1 },
        { css: 'label', text: L('data.file.pick'), up: 'card' },
      ]
    },
  },
  {
    name: 'data-3',
    as: 'editor',
    async run(tab, L, S, files) {
      await tab.goto('/ruang/CONTOH/data/baru')
      await tab.click({ text: L('data.new.originFile') })
      await tab.files('input[type=file]', [files.csv])
      await tab.click({ role: 'button', name: L('data.new.toColumns') })
      await tab.waitFor({ role: 'button', name: L('data.new.toDetails') })
      return [{ css: 'main ul', up: 'card' }]
    },
  },
  {
    name: 'data-4',
    as: 'editor',
    // Same page as data-3, one step further. Nothing is saved.
    async run(tab, L) {
      await tab.click({ role: 'button', name: L('data.new.toDetails') })
      await tab.waitFor({ role: 'button', name: L('data.new.create') })
      // The source and the data date, each field with its label and hint (components/ui/Form).
      const source = {
        role: 'textbox',
        match: `^${esc(L('data.about.source'))}`,
        nth: 0,
        parent: 1,
      }
      return [{ union: [source, { css: 'input[type=date]', parent: 1 }], pad: 8 }]
    },
  },
  {
    name: 'rows-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/data/2')
      await tab.click({ role: 'tab', name: L('data.tab.rows') })
      await tab.waitFor({ role: 'table' })
      return [{ css: 'form', nth: -1, pad: 8 }]
    },
  },
  {
    name: 'rows-2',
    as: 'editor',
    async run(tab, L, S) {
      await tab.click({ role: 'button', name: L('data.rowRequest.ask') })
      await tab.waitFor(dialog)
      await tab.type({ css: 'textarea', within: dialog }, S.purpose)
      return [
        { css: 'textarea', within: dialog },
        { role: 'button', name: L('data.rowRequest.send') },
      ]
    },
    async after(tab) {
      await tab.key('Escape', 'Escape', 27)
    },
  },
  {
    name: 'rows-3',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/pengajuan-saya')
      return [{ text: L('pages.myRequests.state.WAITING'), up: 'card' }]
    },
  },
  {
    name: 'rows-4',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/pengajuan-saya')
      return [{ role: 'link', match: `^${esc(L('pages.myRequests.download'))}` }]
    },
  },
  {
    name: 'chart-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/worksheet')
      return [
        sidebar(L, 'nav.worksheets'),
        { role: 'link', name: L('board.list.create.WORKSHEET') },
      ]
    },
  },
  {
    name: 'chart-2',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/worksheet/71/ubah')
      return [
        { role: 'heading', name: L('editor.shelf.category'), up: 'section' },
        { role: 'heading', name: L('editor.shelf.figures'), up: 'section' },
      ]
    },
  },
  {
    name: 'chart-3',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/worksheet/71/ubah')
      return [{ role: 'heading', name: L('editor.worksheet.type'), up: 'section' }]
    },
  },
  {
    name: 'chart-4',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/worksheet/71/ubah')
      const title = { role: 'textbox', name: L('editor.titleOf.WORKSHEET') }
      await tab.click(title)
      await tab.key('End', 'End', 35)
      await tab.send('Input.insertText', { text: ', November 2026' })
      await tab.quiet()
      return [title, { role: 'button', name: L('actions.save') }]
    },
  },
  {
    name: 'board-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/dashboard')
      return [
        sidebar(L, 'nav.dashboards'),
        { role: 'link', name: L('board.list.create.DASHBOARD') },
      ]
    },
  },
  {
    name: 'board-2',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/dashboard/2/ubah')
      const from = { role: 'heading', name: L('editor.add.title') }
      return [{ union: [from, { role: 'button', name: L('editor.item.kind.ROWS') }], pad: 10 }]
    },
  },
  {
    name: 'board-3',
    as: 'editor',
    async run(tab, L, S) {
      await tab.goto('/ruang/CONTOH/dashboard/2/ubah')
      // Named "<kind>: <title>", e.g. "Grafik: Total Lowongan".
      await tab.click({ css: '[role=group]', match: `: ${esc(S.total)}$` })
      await tab.waitFor({ text: L('editor.item.place') })
      return [{ role: 'heading', name: L('editor.item.place'), up: 'section' }]
    },
  },
  {
    name: 'board-4',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/dashboard/2/ubah')
      const screens = {
        union: [{ text: L('editor.screen.edit') }, { text: L('editor.screen.sm') }],
      }
      return [
        { ...screens, pad: 12 },
        { role: 'button', name: L('actions.save') },
      ]
    },
  },
  {
    name: 'story-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/story')
      return [sidebar(L, 'nav.stories'), { role: 'link', name: L('board.list.create.STORY') }]
    },
  },
  {
    name: 'story-2',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/story/1/ubah')
      return [
        { role: 'textbox', name: L('editor.story.narrative') },
        { role: 'button', name: L('editor.story.swap') },
      ]
    },
  },
  {
    name: 'story-3',
    as: 'editor',
    async run(tab) {
      await tab.goto('/ruang/CONTOH/story/1/ubah')
      const second = { role: 'button', match: '^2\\D', up: 'li' }
      return [{ union: [second, { role: 'button', match: '^5\\D', up: 'li' }], pad: 8 }]
    },
  },
  {
    name: 'publish-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/worksheet/68')
      return [{ role: 'button', name: L('board.publish.open') }]
    },
  },
  {
    name: 'publish-2',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/worksheet/68')
      await tab.click({ role: 'button', name: L('board.publish.open') })
      return [{ role: 'button', name: L('board.publish.internalAction'), up: 'card' }]
    },
  },
  {
    name: 'publish-3',
    as: 'editor',
    async run(tab, L) {
      return [{ role: 'button', name: L('board.publish.ask'), up: 'card' }]
    },
  },
  {
    name: 'kit-1',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/panduan#paket-ai')
      const md = { role: 'button', name: L('guide.team.downloadKit') }
      return [{ union: [md, { role: 'button', name: L('guide.team.downloadZip') }], pad: 8 }]
    },
  },
  {
    name: 'kit-4',
    as: 'editor',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/dashboard')
      return [sidebar(L, 'nav.dashboards'), { role: 'button', name: L('board.transfer.import') }]
    },
  },
  {
    name: 'kit-5',
    as: 'editor',
    async run(tab, L, S, files) {
      await tab.goto('/ruang/CONTOH/dashboard')
      await tab.click({ role: 'button', name: L('board.transfer.import') })
      await tab.files('[role=dialog] input[type=file]', [files.valid])
      await tab.waitFor({ text: L('board.transfer.datasets') })
      return [
        { text: L('board.transfer.state.ok'), up: 'card' },
        { role: 'button', name: L('board.transfer.submit') },
      ]
    },
    async after(tab) {
      await tab.key('Escape', 'Escape', 27)
    },
  },
  {
    name: 'templates-1',
    as: 'editor',
    async run(tab, L, S) {
      await tab.goto('/panduan#templat-awal')
      return [{ role: 'button', name: L('guide.team.templateDownloadOf', { title: S.demand }) }]
    },
  },
  {
    name: 'update-3',
    as: 'editor',
    async run(tab, L, S) {
      await tab.goto('/ruang/CONTOH/dashboard')
      await tab.click({ role: 'button', name: L('board.list.menu', { title: S.demand }) })
      return [{ role: 'button', name: L('board.transfer.update') }]
    },
  },
  {
    name: 'update-4',
    as: 'editor',
    async run(tab, L, S, files) {
      await tab.click({ role: 'button', name: L('board.transfer.update') })
      await tab.files('[role=dialog] input[type=file]', [files.update])
      await tab.waitFor({ text: L('board.transfer.updateWhat') })
      return [{ text: L('board.transfer.updateWhat'), up: 'card' }]
    },
  },
  {
    name: 'update-5',
    as: 'editor',
    async run(tab, L) {
      return [{ role: 'button', name: L('board.transfer.updateSubmit') }]
    },
    async after(tab) {
      await tab.key('Escape', 'Escape', 27)
    },
  },
  {
    name: 'refused-1',
    as: 'editor',
    async run(tab, L, S, files) {
      await tab.goto('/ruang/CONTOH/dashboard')
      await tab.click({ role: 'button', name: L('board.transfer.import') })
      await tab.files('[role=dialog] input[type=file]', [files.broken])
      await tab.waitFor({ role: 'button', name: L('board.transfer.copyMessage') })
      return [{ role: 'button', name: L('board.transfer.copyMessage') }]
    },
  },
  {
    name: 'refused-3',
    as: 'editor',
    async run(tab, L) {
      return [{ css: 'label', text: L('board.transfer.other') }]
    },
    async after(tab) {
      await tab.key('Escape', 'Escape', 27)
    },
  },

  // ---------------- two-step verification, on the reader's account
  {
    name: 'twoFactor-2',
    as: 'viewer',
    async run(tab, L) {
      await tab.goto('/profile')
      return [{ role: 'button', name: L('twoFactor.setUp') }]
    },
  },
  {
    name: 'twoFactor-3',
    as: 'viewer',
    async run(tab, L) {
      await tab.click({ role: 'button', name: L('twoFactor.setUp') })
      const qr = { css: 'svg', name: L('twoFactor.setup.qr') }
      await tab.waitFor(qr)
      const code = { role: 'textbox', match: `^${esc(L('twoFactor.code.app'))}` }
      return {
        marks: [
          { ...qr, up: 'card' },
          { union: [code, { role: 'button', name: L('twoFactor.setup.turnOn') }] },
        ],
        blur: [qr, SETUP_KEY],
      }
    },
  },
  {
    name: 'twoFactor-4',
    as: 'viewer',
    async run(tab, L) {
      const key = await tab.call((spec) => {
        const box = window.__guide.one(spec)
        if (!box) return null
        // Only the key's own text, without the hidden words before it.
        const own = [...box.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)
        return own
          .map((node) => node.textContent)
          .join('')
          .replace(/[^A-Z2-7]/g, '')
      }, SETUP_KEY)
      if (!key) throw new Error('No set-up key on the page')
      const code = { role: 'textbox', match: `^${esc(L('twoFactor.code.app'))}` }
      await tab.type(code, appCode(key))
      await tab.click({ role: 'button', name: L('twoFactor.setup.turnOn') })
      const saved = { role: 'heading', name: L('twoFactor.codes.title'), up: 'card' }
      await tab.waitFor(saved)
      return { marks: [saved], blur: [{ css: 'ol, ul', within: saved }] }
    },
    // The sample account goes back to a password only, with one of its new backup codes.
    async after(tab) {
      await turnOffTwoFactor(tab)
    },
  },

  // ---------------- administrators
  {
    name: 'approve-1',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/pengajuan')
      return [
        sidebar(L, 'nav.requests'),
        { role: 'link', name: L('admin.requests.view', { version: 1 }) },
      ]
    },
  },
  {
    name: 'approve-2',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/dashboard/5?versi=1')
      // The title, and the row of key figures under it.
      const card = (nth) => ({
        role: 'button',
        match: `^${esc(L('board.card.menu', { title: '' }))}`,
        nth,
        up: 'card',
      })
      return [{ css: 'main h1' }, { union: [card(0), card(3)] }]
    },
  },
  {
    name: 'approve-3',
    as: 'admin',
    async run(tab) {
      await tab.goto('/ruang/CONTOH/data')
      const head = { css: 'thead th', nth: 1 }
      return [{ union: [head, { css: 'tbody tr:last-child td', nth: 1 }], pad: 8 }]
    },
  },
  {
    name: 'approve-5',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/pengajuan')
      return [
        { role: 'button', name: L('admin.requests.approve') },
        { role: 'button', name: L('admin.requests.reject') },
      ]
    },
  },
  {
    name: 'accounts-1',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/users')
      return [sidebar(L, 'nav.users'), { role: 'button', name: L('pages.adminUsers.create') }]
    },
  },
  {
    name: 'accounts-2',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/ruang')
      return [
        { role: 'button', name: L('admin.spaces.create') },
        { role: 'link', name: L('nav.members') },
      ]
    },
  },
  {
    name: 'accounts-3',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/recovery')
      return [
        sidebar(L, 'nav.recovery'),
        { role: 'heading', name: L('recovery.admin.requests'), up: 'card' },
      ]
    },
  },
  {
    name: 'connection-2',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/koneksi')
      await tab.click({ role: 'button', name: L('admin.connections.create') })
      const field = (nth) => ({ role: 'textbox', within: dialog, nth, up: 'field' })
      return [{ union: [field(1), field(5)], pad: 8 }]
    },
  },
  {
    name: 'connection-3',
    as: 'admin',
    async run(tab, L) {
      return [{ role: 'button', name: L('admin.connections.saveAndCheck') }]
    },
    async after(tab) {
      await tab.key('Escape', 'Escape', 27)
    },
  },
  {
    name: 'switch',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/tayangan')
      return [
        // The switch itself is a hidden checkbox; its label holds the name and the toggle.
        { role: 'switch', nth: 0, up: 'label' },
        // The first card's settings button: 'Atur Tautan <title>' / 'Set Up the Link of <title>'.
        {
          role: 'button',
          match: '^' + esc(L('admin.shares.settingsOf', { title: '' }).trimEnd()) + ' ',
          nth: 0,
        },
      ]
    },
  },
  {
    name: 'size',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/tayangan')
      await tab.click({
        role: 'button',
        // Lists for administrators show the main (Indonesian) title in both languages.
        name: L('admin.shares.settingsOf', { title: SAMPLE.id.demand }),
      })
      await tab.click({ role: 'tab', name: L('admin.share.tab.frame') })
      return [{ text: L('admin.share.sizing.legend'), up: 'fieldset' }]
    },
    async after(tab) {
      await tab.key('Escape', 'Escape', 27)
    },
  },
  {
    name: 'health',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/kesehatan')
      const first = { role: 'heading', name: L('admin.health.version.title'), up: 'card' }
      return [
        { union: [first, { role: 'heading', name: L('admin.health.datasets.title'), up: 'card' }] },
      ]
    },
  },
  {
    name: 'iframe-1',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/admin/settings')
      // Only the field with its label and hint, not the whole card around it.
      return [
        { role: 'textbox', match: `^${esc(L('pages.adminSettings.origins'))}`, parent: 1, pad: 8 },
      ]
    },
  },
  {
    name: 'privacy',
    as: 'admin',
    async run(tab, L) {
      await tab.goto('/ruang/CONTOH/data/3')
      return [{ role: 'heading', name: L('data.protect.title'), up: 'card' }]
    },
  },
]

/** Turns two-step verification off again with one of the backup codes on the screen. */
async function turnOffTwoFactor(tab) {
  const status = await tab.call(
    async (base, secret) => {
      const code = document.body.innerText.match(/\b[A-Z0-9]{4,6}-[A-Z0-9]{4,6}\b/)?.[0]
      if (!code) return 'NO_CODE'
      const token = document.cookie
        .split('; ')
        .map((part) => part.split('='))
        .find(([name]) => name === 'dp_csrf' || name === '__Host-dp_csrf')?.[1]
      const answer = await fetch(`${base}/api/v1/profile/two-factor/disable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-CSRF-Token': decodeURIComponent(token) } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ password: secret, code }),
      })
      return answer.status
    },
    new URL(WEB).pathname,
    password(),
  )
  if (status !== 200) throw new Error(`Two-step verification stayed on (${status})`)
}

// ---------------------------------------------------------------- set-up and run
/** Two download requests of the sample editor: one waiting, one ready to download. */
async function rowRequests(editor, admin) {
  const list = async () => {
    const answer = await editor.api('GET', '/row-requests')
    if (answer.status !== 200) throw new Error(`Row requests answered ${answer.status}`)
    return answer.body
  }
  if ((await list()).length < 2) {
    const ask = (purpose) =>
      editor.api('POST', '/workspaces/CONTOH/datasets/2/requests', { filters: [], purpose })
    const first = await ask('Analisis lowongan per provinsi untuk laporan triwulan.')
    const second = await ask('Bahan rapat koordinasi penempatan tenaga kerja.')
    if (first.status >= 300 || second.status >= 300) throw new Error('Row requests were refused')
    const decided = await admin.api('POST', `/admin/row-requests/${first.body.id}/decide`, {
      approve: true,
    })
    if (decided.status !== 200)
      throw new Error(`Approving a row request answered ${decided.status}`)
  }
  // The approved file is made in the background; the pictures need it ready.
  for (let i = 0; i < 120; i++) {
    const mine = await list()
    if (mine.some((r) => r.can_download) && mine.some((r) => r.status === 'WAITING')) return
    await sleep(500)
  }
  throw new Error('No row request is both ready to download and waiting')
}

/** The files the import steps choose, made from the sample's own dashboards. */
async function contentFiles(editor, dir) {
  const exported = async (id) => {
    const answer = await editor.api('GET', `/workspaces/CONTOH/dashboards/${id}/export?pictures=0`)
    if (answer.status !== 200)
      throw new Error(`Export of dashboard ${id} answered ${answer.status}`)
    return answer.body
  }
  const write = (name, value) => {
    const file = join(dir, name)
    writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2))
    return file
  }
  const supply = await exported(3)
  const demand = await exported(2)
  // Charts are listed by key. A changed subtitle: the summary then shows what happens to it.
  const changed = demand.worksheets[Object.keys(demand.worksheets)[0]]
  changed.subtitle = `${changed.subtitle ?? ''} Diperbarui.`.trim()
  // A file whose dashboard points at a chart that is not in it.
  const broken = structuredClone(supply)
  delete broken.worksheets[Object.keys(broken.worksheets)[0]]
  return {
    csv: write('lowongan-per-provinsi.csv', SAMPLE_CSV),
    valid: write('persediaan-tenaga-kerja.json', supply),
    update: write('kebutuhan-tenaga-kerja.json', demand),
    broken: write('persediaan-rusak.json', broken),
  }
}

async function main() {
  const args = process.argv.slice(2)
  const languages = args
    .find((a) => a.startsWith('--lang='))
    ?.slice(7)
    .split(',') ?? ['id', 'en']
  const topics = args.filter((a) => !a.startsWith('--'))
  const chosen = SCENES.filter((s) => topics.length === 0 || topics.includes(s.name.split('-')[0]))
  if (chosen.length === 0) throw new Error(`No scene for ${topics.join(', ')}`)

  // Bodies are read to the end: an unread one can trip Node's fetch when the server closes.
  const health = await fetch(`${WEB}/api/v1/health`)
    .then(async (answer) => ({ ok: answer.ok, body: await answer.text() }))
    .catch(() => null)
  if (!health?.ok)
    throw new Error(`The local app does not answer at ${WEB}: run npm run dev first.`)
  const share = await fetch(`${WEB}/api/v1/public/shares/${DEMAND}`).then(async (answer) => ({
    ok: answer.ok,
    body: await answer.text(),
  }))
  if (!share.ok) throw new Error('The made-up sample is missing: run npm run db:seed first.')

  const files = mkdtempSync(join(tmpdir(), 'dashboard-guide-files-'))
  // Pictures wait here until the browser is closed: a new file in src makes the running app
  // reload its open pages, which would break the scene being taken at that moment.
  const staging = mkdtempSync(join(tmpdir(), 'dashboard-guide-pictures-'))
  const ready = []
  const { cdp, close } = await launch()
  const tabs = {}
  const before = {}
  const failed = []
  let total = 0
  let count = 0
  try {
    for (const who of ['visitor', 'editor', 'admin', 'viewer']) {
      if (!chosen.some((s) => s.as === who) && who !== 'editor' && who !== 'admin') continue
      tabs[who] = await Tab.open(cdp, who, await newContext(cdp))
      if (who === 'visitor') continue
      await tabs[who].signIn(ACCOUNTS[who])
      const me = await tabs[who].api('GET', '/auth/me')
      if (me.status !== 200 || !me.body?.preferred_locale) throw new Error(`${who}: no account`)
      before[who] = me.body.preferred_locale
      // Closed once, as a person would: the reminder to set up two-step verification would
      // otherwise sit above every picture. Same key as components/two-factor/TwoFactorReminder.
      await tabs[who].call((id) => localStorage.setItem('dp.two-factor-reminder', id), me.body.id)
    }
    if (chosen.some((s) => s.name.startsWith('rows-'))) await rowRequests(tabs.editor, tabs.admin)
    // Only for the scenes that take them as their fourth argument.
    const made = chosen.some((s) => s.run.length > 3)
      ? await contentFiles(tabs.editor, files)
      : null

    for (const lng of languages) {
      const L = texts(lng)
      for (const [who, tab] of Object.entries(tabs)) {
        if (who === 'visitor') {
          await tab.goto('/')
          await tab.call((value) => localStorage.setItem('dp.locale', value), lng)
        } else {
          const answer = await tab.api('PATCH', '/profile', { preferred_locale: lng })
          if (answer.status !== 200) throw new Error(`${who}: language answered ${answer.status}`)
        }
      }
      for (const scene of chosen) {
        const tab = tabs[scene.as]
        // One picture that fails does not stop the rest; the list at the end names it.
        try {
          const answer = await scene.run(tab, L, SAMPLE[lng], made)
          const { marks, blur = [] } = Array.isArray(answer) ? { marks: answer } : answer
          const file = join(staging, lng, `${scene.name}.webp`)
          const size = await tab.shot(file, marks, { blur })
          if (scene.after) await scene.after(tab, L)
          ready.push({ lng, name: `${scene.name}.webp` })
          total += size
          count += 1
          console.log(`${lng}/${scene.name}.webp  ${Math.round(size / 1024)} KB`)
        } catch (error) {
          failed.push(`${lng}/${scene.name}: ${error.message}`)
          console.log(
            `${lng}/${scene.name}.webp  FAILED: ${error.message.split('\n')[0].slice(0, 160)}`,
          )
        }
      }
    }
  } finally {
    for (const [who, locale] of Object.entries(before)) {
      await tabs[who].api('PATCH', '/profile', { preferred_locale: locale }).catch(() => undefined)
    }
    await close()
    for (const { lng, name } of ready) {
      mkdirSync(join(OUT, lng), { recursive: true })
      copyFileSync(join(staging, lng, name), join(OUT, lng, name))
    }
    rmSync(files, { recursive: true, force: true })
    rmSync(staging, { recursive: true, force: true })
  }
  console.log(`${count} pictures, ${(total / 1024 / 1024).toFixed(1)} MB`)
  if (failed.length > 0) {
    console.log(`\nNot made (${failed.length}):\n${failed.join('\n')}`)
    process.exitCode = 1
  }
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (direct) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
