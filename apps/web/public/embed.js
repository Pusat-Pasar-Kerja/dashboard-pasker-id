/* global window, document, URL */
/*
 * Dashboard Pasker ID: makes embedded dashboards as high as their content.
 *
 * Load it once on the page that holds the iframes:
 *   <iframe data-dashboard-pasker src="https://.../dashboard/embed/..." ...></iframe>
 *   <script src="https://.../dashboard/embed.js" async></script>
 *
 * Without this file an iframe keeps the height written in its own tag, so nothing breaks.
 * It listens only to messages from the website this file came from. The heights a link has
 * in the app come with each message and count over the numbers in the tag, which stay in use
 * where the app has none.
 */
;(function () {
  if (window.daftarDashboardPasker) return
  window.daftarDashboardPasker = true

  var script = document.currentScript
  var home = script && script.src ? new URL(script.src).origin : ''

  function frameOf(source) {
    var frames = document.getElementsByTagName('iframe')
    for (var i = 0; i < frames.length; i += 1) {
      if (frames[i].contentWindow === source) return frames[i]
    }
    return null
  }

  window.addEventListener('message', function (event) {
    if (home && event.origin !== home) return
    var data = event.data
    if (!data || data.jenis !== 'pasker-tinggi') return
    var height = Number(data.tinggi)
    if (!isFinite(height) || height <= 0) return
    var frame = frameOf(event.source)
    if (!frame) return
    var least = Number(data.min) || Number(frame.getAttribute('data-min')) || 160
    var most = Number(data.maks) || Number(frame.getAttribute('data-maks')) || 20000
    if (most < least) most = least
    frame.style.height = Math.min(most, Math.max(least, Math.ceil(height))) + 'px'
  })

  // A dashboard that was ready before this file arrived says its height again.
  function ask() {
    var frames = document.querySelectorAll('iframe[data-dashboard-pasker]')
    for (var i = 0; i < frames.length; i += 1) {
      if (frames[i].contentWindow) {
        frames[i].contentWindow.postMessage({ jenis: 'pasker-tanya-tinggi' }, '*')
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ask)
  else ask()
})()
