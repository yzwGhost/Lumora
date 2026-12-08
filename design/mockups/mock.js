(function () {
  var P = [
    { a: '#F8DCAB', b: '#E7A45F', sun: '#FFF8E4', m: ['#A06E42', '#6B4728'], water: false },
    { a: '#A9C5DD', b: '#5B87A8', sun: '#FDF6E3', m: ['#4E6E80', '#2F4858'], water: true },
    { a: '#CBDAC5', b: '#7C9A82', sun: '#F5F2E1', m: ['#5A7360', '#3A4C40'], water: false },
    { a: '#F2B8A8', b: '#C9705E', sun: '#FFEAD8', m: ['#8A4E44', '#5C3129'], water: false },
    { a: '#B7BEDC', b: '#6D76A8', sun: '#F5F0FF', m: ['#4B527A', '#2C3049'], water: true },
    { a: '#EFE0C4', b: '#C9A876', sun: '#FFF9EC', m: ['#8A7451', '#5B4B32'], water: false },
    { a: '#9FB8B0', b: '#4E6E68', sun: '#E9F3EE', m: ['#3B514C', '#22322E'], water: true },
    { a: '#F5C7B0', b: '#D98A5F', sun: '#FFF3E2', m: ['#95583A', '#63351F'], water: false }
  ]
  function rng(seed) {
    var s = (seed * 2654435761) % 4294967296
    return function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
  }
  function svg(i) {
    var p = P[i % P.length], r = rng(i + 7)
    var sx = 90 + r() * 300, sy = 58 + r() * 86, sr = 24 + r() * 22
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360">'
    s += '<defs><linearGradient id="g' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + p.a + '"/><stop offset="1" stop-color="' + p.b + '"/></linearGradient></defs>'
    s += '<rect width="480" height="360" fill="url(#g' + i + ')"/>'
    s += '<circle cx="' + sx.toFixed(0) + '" cy="' + sy.toFixed(0) + '" r="' + sr.toFixed(0) + '" fill="' + p.sun + '" opacity=".85"/>'
    s += '<path d="M0 ' + (218 + r() * 22).toFixed(0) + ' L' + (108 + r() * 42).toFixed(0) + ' ' + (148 + r() * 32).toFixed(0) + ' L' + (222 + r() * 40).toFixed(0) + ' ' + (198 + r() * 22).toFixed(0) + ' L' + (338 + r() * 32).toFixed(0) + ' ' + (138 + r() * 22).toFixed(0) + ' L480 ' + (188 + r() * 22).toFixed(0) + ' L480 360 L0 360Z" fill="' + p.m[0] + '" opacity=".92"/>'
    s += '<path d="M0 ' + (278 + r() * 20).toFixed(0) + ' L' + (120 + r() * 30).toFixed(0) + ' ' + (212 + r() * 22).toFixed(0) + ' L' + (250 + r() * 30).toFixed(0) + ' ' + (266 + r() * 14).toFixed(0) + ' L' + (372 + r() * 24).toFixed(0) + ' ' + (220 + r() * 18).toFixed(0) + ' L480 ' + (270 + r() * 14).toFixed(0) + ' L480 360 L0 360Z" fill="' + p.m[1] + '"/>'
    if (p.water) s += '<rect y="320" width="480" height="40" fill="' + p.b + '" opacity=".45"/>'
    s += '</svg>'
    return s
  }
  window.__photoCSS = function (i) { return 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(i)) + '")' }
  function paint() {
    var els = document.querySelectorAll('[data-photo]')
    for (var k = 0; k < els.length; k++) {
      els[k].style.backgroundImage = window.__photoCSS(Number(els[k].getAttribute('data-photo')))
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint)
  else paint()
})()
