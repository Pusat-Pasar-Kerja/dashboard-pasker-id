#!/usr/bin/env node
/**
 * Link preview pictures (WhatsApp, Telegram, Facebook, LinkedIn, X):
 *   apps/web/public/og-image.jpg          1200 x 630, shown with every shared link
 *   apps/web/public/apple-touch-icon.png  180 x 180, phone home screens
 *
 * Drawn from the brand itself (mark-geometry.ts, Inter from node_modules) in headless Chrome
 * or Edge, because sharp cannot read the web font; sharp then stores the result small.
 * Run again after a brand change:   npm run brand:share-image
 * Env: CHROME_PATH when the browser is not in a usual place.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = join(root, 'apps/web/public')
const sharp = createRequire(join(root, 'apps/api/package.json'))('sharp')

// ---------------------------------------------------------------- brand sources
const geometry = readFileSync(join(root, 'apps/web/src/components/brand/mark-geometry.ts'), 'utf8')
function read(pattern) {
  const match = geometry.match(pattern)
  if (!match) throw new Error(`${pattern} not found in mark-geometry.ts`)
  return match.slice(1)
}
const [viewBox] = read(/MARK_VIEWBOX = '([^']+)'/)
const [path] = read(/MARK_PATH = '([^']+)'/)
const [stroke] = read(/MARK_STROKE_WIDTH = (\d+)/)
const [cx, cy, r] = read(/MARK_DOT = \{ cx: ([\d.]+), cy: ([\d.]+), r: ([\d.]+) \}/)
const [color] = read(/MARK_COLOR = '([^']+)'/)
const [accent] = read(/MARK_ACCENT = '([^']+)'/)
const inter = readFileSync(
  join(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'),
).toString('base64')

const mark = (size, bars) =>
  `<svg viewBox="${viewBox}" width="${size}" height="${size}" fill="none" aria-hidden="true">
    <path d="${path}" stroke="${bars}" stroke-width="${stroke}" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${accent}"/>
  </svg>`

const page = (width, height, css, body) =>
  `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>
    @font-face { font-family: Inter; font-weight: 100 900; src: url(data:font/woff2;base64,${inter}) format('woff2'); }
    html, body { margin: 0; width: ${width}px; height: ${height}px; overflow: hidden; }
    body { font-family: Inter, sans-serif; -webkit-font-smoothing: antialiased; }
    ${css}
  </style></head><body>${body}</body></html>`

// ---------------------------------------------------------------- the pictures
/** Faint bars behind the text, the same on the left and on the right. */
const HALF = [96, 150, 122, 196, 168, 236]
const bars = [...HALF.toReversed(), ...HALF]
  .map((height, i) => `<i style="left:${i * 100 + 22}px;height:${height}px"></i>`)
  .join('')

// Everything important sits in the middle, so a square crop (some chat apps) still shows
// the whole logo.
const shareImage = page(
  1200,
  630,
  `
  .card { position: relative; width: 1200px; height: 630px; overflow: hidden; color: #fff;
    background: linear-gradient(180deg, #17569a 0%, #15406a 100%); }
  .line { position: absolute; inset: 0 0 auto 0; height: 10px;
    background: linear-gradient(90deg, #2f9fe8, #10a493); }
  .bars i { position: absolute; bottom: 0; width: 56px; border-radius: 28px 28px 0 0;
    background: linear-gradient(180deg, rgba(255,255,255,0.1), rgba(255,255,255,0.02)); }
  .content { position: absolute; inset: 10px 0 76px; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 30px; }
  /* The symbol has 18px of air on its left, which would push the logo off the middle. */
  .lockup { display: flex; align-items: center; gap: 22px; margin-left: -18px; }
  .words { display: flex; flex-direction: column; line-height: 1; }
  .name { font-size: 96px; letter-spacing: -0.035em; white-space: nowrap; }
  .name b { font-weight: 800; }
  .name span { font-weight: 300; }
  .by { align-self: flex-end; margin-top: 10px; font-size: 26px; font-weight: 600;
    color: rgba(255, 255, 255, 0.8); }
  .tagline { margin: 0; font-size: 38px; font-weight: 600; text-align: center; }
  .chips { display: flex; gap: 14px; }
  .chip { padding: 10px 22px; border-radius: 999px; font-size: 24px; font-weight: 600;
    background: #2a659f; border: 1px solid rgba(255, 255, 255, 0.24); }
  .foot { position: absolute; left: 0; right: 0; bottom: 34px; text-align: center;
    font-size: 22px; font-weight: 500; color: rgba(255, 255, 255, 0.82); }
  `,
  `<div class="card">
    <div class="line"></div>
    <div class="bars">${bars}</div>
    <div class="content">
      <div class="lockup">
        ${mark(134, '#ffffff')}
        <div class="words">
          <div class="name"><b>Dash</b><span>board</span></div>
          <div class="by">oleh PASKER ID</div>
        </div>
      </div>
      <p class="tagline">Data pasar kerja Indonesia dalam satu tampilan</p>
      <div class="chips">
        <span class="chip">Lowongan</span>
        <span class="chip">Pencari Kerja</span>
        <span class="chip">Ketenagakerjaan</span>
      </div>
    </div>
    <div class="foot">Pusat Pasar Kerja · Kementerian Ketenagakerjaan Republik Indonesia</div>
  </div>`,
)

const touchIcon = page(
  180,
  180,
  `.icon { width: 180px; height: 180px; display: flex; align-items: center;
    justify-content: center; background: #ffffff; }`,
  `<div class="icon">${mark(132, color)}</div>`,
)

// ---------------------------------------------------------------- rendering
const browser = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((candidate) => candidate && existsSync(candidate))
if (!browser) throw new Error('Chrome or Edge not found; set CHROME_PATH')

function draw(html, width, height) {
  const dir = mkdtempSync(join(tmpdir(), 'dashboard-share-'))
  try {
    const source = join(dir, 'page.html')
    const shot = join(dir, 'page.png')
    writeFileSync(source, html)
    spawnSync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--no-first-run',
        '--no-default-browser-check',
        '--force-device-scale-factor=1',
        // Give the embedded font time to load before the picture is taken.
        '--virtual-time-budget=3000',
        `--user-data-dir=${join(dir, 'profile')}`,
        `--window-size=${width},${height}`,
        `--screenshot=${shot}`,
        pathToFileURL(source).href,
      ],
      { stdio: 'ignore' },
    )
    if (!existsSync(shot)) throw new Error('The browser made no picture.')
    return readFileSync(shot)
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

async function store(html, width, height, name, encode) {
  const picture = sharp(draw(html, width, height))
  const { width: w, height: h } = await picture.metadata()
  if (w !== width || h !== height) throw new Error(`${name} is ${w}x${h}, not ${width}x${height}`)
  const out = join(publicDir, name)
  await encode(picture).toFile(out)
  console.log(`${name}  ${width}x${height}  ${Math.round(statSync(out).size / 1024)} KB`)
}

// JPEG: some apps skip other formats in link previews.
await store(shareImage, 1200, 630, 'og-image.jpg', (p) =>
  p.jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }),
)
await store(touchIcon, 180, 180, 'apple-touch-icon.png', (p) =>
  p.removeAlpha().png({ compressionLevel: 9, palette: true }),
)
