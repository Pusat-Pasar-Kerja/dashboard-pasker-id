#!/usr/bin/env node
/**
 * Tries the Apache rules (.htaccess and apps/web/public/.htaccess) with a real Apache, before
 * they reach a server: a mistake there either hides the website or shows the source code.
 *
 *   node scripts/test-htaccess.mjs
 *
 * Starts a throwaway Apache on a free port with a small copy of the folders and a stand-in for
 * the API, asks for every kind of address, then stops and removes everything. A web server
 * that already runs is not touched.
 *
 * Env: APACHE_BIN and APACHE_MODULES when Apache is not in a usual place.
 */
import { spawn, spawnSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PLACES = [
  ['C:/xampp/apache/bin/httpd.exe', 'C:/xampp/apache/modules'],
  ['/opt/lampp/bin/httpd', '/opt/lampp/modules'],
  ['/usr/sbin/apache2', '/usr/lib/apache2/modules'],
  ['/usr/sbin/httpd', '/usr/lib64/httpd/modules'],
]
const [bin, modules] =
  process.env.APACHE_BIN && process.env.APACHE_MODULES
    ? [process.env.APACHE_BIN, process.env.APACHE_MODULES]
    : (PLACES.find(([file]) => existsSync(file)) ?? [])
if (!bin) {
  console.error('[htaccess] Apache not found; set APACHE_BIN and APACHE_MODULES.')
  process.exit(1)
}

const slashes = (path) => path.replaceAll('\\', '/')
const listen = (server) =>
  new Promise((done) => server.listen(0, '127.0.0.1', () => done(server.address().port)))

// ---------------------------------------------------------------- a stand-in for the API
const backend = createServer((req, res) => {
  let size = 0
  req.on('data', (part) => (size += part.length))
  req.on('end', () => {
    res.setHeader('X-Powered-By', 'stand-in')
    if (req.url.startsWith('/page/lihat/')) res.setHeader('X-Frame-Options', 'DENY')
    if (req.url.startsWith('/page/s/')) {
      res.writeHead(302, { Location: 'https://site.test/dashboard/lihat/contoh' })
      return res.end()
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ asked: `${req.method} ${req.url}`, size, cookie: req.headers.cookie }))
  })
})
const backendPort = await listen(backend)
const spare = createServer()
const port = await listen(spare)
await new Promise((done) => spare.close(done))

// ---------------------------------------------------------------- the folders of a server
const home = mkdtempSync(join(tmpdir(), 'dashboard-htaccess-'))
const site = join(home, 'htdocs/dashboard')
const dist = join(site, 'apps/web/dist')
const put = (path, text) => {
  mkdirSync(dirname(join(site, path)), { recursive: true })
  writeFileSync(join(site, path), text)
}
const rules = readFileSync(join(root, '.htaccess'), 'utf8')
if (!rules.includes('127.0.0.1:8790')) throw new Error('.htaccess no longer sends to port 8790')
put('.htaccess', rules.replaceAll('127.0.0.1:8790', `127.0.0.1:${backendPort}`))
const SECRETS = [
  '.git/config',
  '.env',
  'apps/api/.env',
  'apps/api/src/index.ts',
  'apps/api/dist/index.js',
  'database/01_tabel.sql',
  'docs/deploy/vps-deploy.md',
  'node_modules/hono/index.js',
  'ops/dashboard.sh',
  'package.json',
  'package-lock.json',
  'README.md',
  'update.sh',
]
for (const path of SECRETS) put(path, 'SECRET')
put('apps/web/dist/index.html', '<!doctype html><title>SHELL</title>')
put('apps/web/dist/assets/app-a1b2c3.js', `/* ${'x'.repeat(4000)} */`)
for (const name of ['embed.js', 'a11y-boot.js', 'robots.txt', 'favicon.svg', 'og-image.jpg']) {
  cpSync(join(root, 'apps/web/public', name), join(dist, name))
}
cpSync(join(root, 'apps/web/public/.htaccess'), join(dist, '.htaccess'))

// ---------------------------------------------------------------- the throwaway Apache
const builtIn = spawnSync(bin, ['-l'], { encoding: 'utf8' }).stdout ?? ''
const NEEDED = ['authz_core', 'dir', 'mime', 'rewrite', 'headers', 'proxy', 'proxy_http', 'filter']
const MAYBE = ['mpm_event', 'unixd', 'setenvif', 'log_config', 'deflate']
const load = [...NEEDED, ...MAYBE].flatMap((name) => {
  if (builtIn.includes(`mod_${name}.c`)) return []
  if (name === 'mpm_event' && /\b(prefork|worker|event|mpm_winnt)\.c/.test(builtIn)) return []
  const file = join(modules, `mod_${name}.so`)
  if (!existsSync(file)) {
    if (MAYBE.includes(name)) return []
    throw new Error(`Apache has no mod_${name}`)
  }
  return [`LoadModule ${name}_module "${slashes(file)}"`]
})
writeFileSync(
  join(home, 'httpd.conf'),
  `ServerRoot "${slashes(home)}"
Listen 127.0.0.1:${port}
ServerName 127.0.0.1
PidFile "${slashes(home)}/httpd.pid"
ErrorLog "${slashes(home)}/error.log"
${load.join('\n')}
DocumentRoot "${slashes(home)}/htdocs"
<Directory />
  AllowOverride None
  Require all denied
</Directory>
<Directory "${slashes(home)}/htdocs">
  Options Indexes FollowSymLinks
  AllowOverride All
  Require all granted
</Directory>
<IfModule mime_module>
  TypesConfig "${slashes(home)}/mime.types"
</IfModule>
`,
)
writeFileSync(
  join(home, 'mime.types'),
  'text/html html\ntext/javascript js\ntext/css css\nimage/svg+xml svg\nimage/jpeg jpg\ntext/plain txt\n',
)
const apache = spawn(bin, ['-X', '-d', home, '-f', join(home, 'httpd.conf')], {
  stdio: ['ignore', 'ignore', 'inherit'],
})

function ask(path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((done, fail) => {
    const req = request(
      { host: '127.0.0.1', port, path, method, headers: { Host: 'site.test', ...headers } },
      (res) => {
        const parts = []
        res.on('data', (part) => parts.push(part))
        res.on('end', () =>
          done({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(parts).toString(),
          }),
        )
      },
    )
    req.on('error', fail)
    req.end(body)
  })
}

// ---------------------------------------------------------------- the questions
const problems = []
let count = 0
async function expect(name, path, options, check) {
  count += 1
  const answer = await ask(path, options)
  const wrong = check(answer)
  if (wrong)
    problems.push(
      `${name} (${path}): ${wrong}; got ${answer.status} ${JSON.stringify(answer.headers)}`,
    )
}
const all =
  (...checks) =>
  (a) =>
    checks.map((check) => check(a)).find(Boolean)
const status = (code) => (a) => a.status !== code && `expected status ${code}`
const says = (text) => (a) => !a.text.includes(text) && `expected "${text}" in the answer`
const header = (name, value) => (a) =>
  (value === null ? a.headers[name] !== undefined : !a.headers[name]?.includes(value)) &&
  `expected ${name}: ${value ?? 'nothing'}`
const shell = all(status(200), says('SHELL'), header('x-frame-options', 'DENY'))
const asked = (line) => all(status(200), says(`"asked":"${line}"`))

async function questions() {
  await expect('the site without a slash', '/dashboard', {}, (a) =>
    all(status(301), header('location', 'https://site.test/dashboard/'))(a),
  )
  await expect('the front page', '/dashboard/', {}, all(shell, header('x-robots-tag', null)))
  await expect(
    'the front page is asked again',
    '/dashboard/',
    {},
    header('cache-control', 'no-cache'),
  )
  await expect(
    'its policy',
    '/dashboard/',
    {},
    header('content-security-policy', "frame-ancestors 'none'"),
  )
  await expect('the guide', '/dashboard/panduan', {}, all(shell, header('x-robots-tag', null)))
  for (const path of [
    'login',
    'login?next=/ruang',
    'recover',
    'reset-password',
    'profile',
    'admin/users',
  ])
    await expect(
      'a private page',
      `/dashboard/${path}`,
      {},
      all(shell, header('x-robots-tag', 'noindex')),
    )
  await expect(
    'a page of a workspace',
    '/dashboard/ruang/contoh/dashboard/12',
    {},
    all(shell, header('x-robots-tag', 'noindex')),
  )
  await expect(
    'a hashed file',
    '/dashboard/assets/app-a1b2c3.js',
    {},
    all(status(200), header('cache-control', 'immutable')),
  )
  if (existsSync(join(modules, 'mod_deflate.so')))
    await expect(
      'a compressed file',
      '/dashboard/assets/app-a1b2c3.js',
      { headers: { 'Accept-Encoding': 'gzip' } },
      header('content-encoding', 'gzip'),
    )
  await expect('a file of an older release', '/dashboard/assets/app-000000.js', {}, status(404))
  await expect(
    'the iframe helper',
    '/dashboard/embed.js',
    {},
    all(
      status(200),
      header('cache-control', 'max-age=3600'),
      header('cross-origin-resource-policy', 'cross-origin'),
    ),
  )
  await expect(
    'the preview picture',
    '/dashboard/og-image.jpg',
    {},
    all(status(200), header('cache-control', 'max-age=86400')),
  )
  await expect('robots.txt', '/dashboard/robots.txt', {}, all(status(200), says('User-agent')))

  await expect(
    'the API',
    '/dashboard/api/v1/health?a=1&b=dua%20kata',
    {},
    asked('GET /api/v1/health?a=1&b=dua%20kata'),
  )
  await expect(
    'the API hides its software',
    '/dashboard/api/v1/health',
    {},
    header('x-powered-by', null),
  )
  await expect(
    'sending to the API',
    '/dashboard/api/v1/auth/login',
    { method: 'POST', body: 'x'.repeat(5000), headers: { Cookie: 'a=b' } },
    all(asked('POST /api/v1/auth/login'), says('"size":5000'), says('"cookie":"a=b"')),
  )
  await expect(
    'a shared page',
    '/dashboard/lihat/lowongan-hijau?p=2',
    {},
    all(asked('GET /page/lihat/lowongan-hijau?p=2'), header('x-frame-options', 'DENY')),
  )
  await expect(
    'an iframe page',
    '/dashboard/embed/lowongan-hijau',
    {},
    all(
      asked('GET /page/embed/lowongan-hijau'),
      header('x-frame-options', null),
      header('x-robots-tag', null),
    ),
  )
  await expect(
    'a shared page called admin',
    '/dashboard/lihat/admin',
    {},
    header('x-robots-tag', null),
  )
  await expect(
    'a short link',
    '/dashboard/K7QM',
    {},
    all(status(302), header('location', '/lihat/contoh')),
  )
  await expect('a short link with a slash', '/dashboard/K7QM/', {}, status(302))
  await expect('a short link in small letters', '/dashboard/k7qm', {}, shell)
  await expect('four letters', '/dashboard/ABCD', {}, shell)
  await expect('the sitemap', '/dashboard/sitemap.xml', {}, asked('GET /page/sitemap.xml'))

  for (const path of SECRETS)
    await expect(
      'a file of the server',
      `/dashboard/${path}`,
      {},
      (a) =>
        (a.status !== 403 && a.status !== 404 && 'expected 403 or 404') ||
        (a.text.includes('SECRET') && 'the file came out'),
    )
  for (const path of ['ops/', 'apps/api/src/', 'database/', 'apps/web/dist/assets/'])
    await expect(
      'a list of files',
      `/dashboard/${path}`,
      {},
      (a) => a.text.includes('Index of') && 'a list came out',
    )
  await expect(
    'the rules themselves',
    '/dashboard/apps/web/dist/.htaccess',
    {},
    (a) => a.status === 200 && 'expected a refusal',
  )
  await expect(
    'a way out of the folder',
    '/dashboard/..%2f..%2fhttpd.conf',
    {},
    (a) => a.text.includes('ServerRoot') && 'a file came out',
  )

  rmSync(dist, { recursive: true, force: true })
  await expect('before the first build', '/dashboard/', {}, status(404))
  await expect('the API before the first build', '/dashboard/api/v1/health', {}, status(200))
  await new Promise((done) => {
    backend.close(done)
    backend.closeAllConnections()
  })
  await expect('while the API is down', '/dashboard/api/v1/health', {}, status(503))
}

try {
  for (let left = 50; ; left -= 1) {
    try {
      await ask('/')
      break
    } catch (error) {
      if (left === 0 || apache.exitCode !== null) throw error
      await new Promise((done) => setTimeout(done, 100))
    }
  }
  await questions()
} catch (error) {
  const log = join(home, 'error.log')
  problems.push(
    `${error.message}\n${existsSync(log) ? readFileSync(log, 'utf8').slice(-2000) : ''}`,
  )
} finally {
  const gone = new Promise((done) => apache.once('exit', done))
  if (apache.exitCode === null && apache.kill()) await gone
  backend.close()
  rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
for (const problem of problems) console.error(`[htaccess] ${problem}`)
if (problems.length > 0) process.exitCode = 1
else console.log(`[htaccess] ${count} addresses answer as they should.`)
