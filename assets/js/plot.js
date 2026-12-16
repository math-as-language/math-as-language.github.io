/* 본문의 그래프를 SVG로 그리는 작은 도구.
 * 색과 선 굵기는 book.css의 .plot 규칙이 정하므로 밝은 화면과 어두운 화면에 함께 맞는다.
 *
 * 사용법:
 *   Plot.create(container, { x: [0, 2], y: [0, 20], xTicks: [0, 1, 2], yTicks: [0, 10, 20],
 *                            xLabel: 't (초)', yLabel: 's (m)' }, function (fig) {
 *     fig.curve(function (t) { return 5 * t * t; }, { cls: 'curve' });
 *     fig.point([1, 5], { cls: 'accent', label: 'P' });
 *   });
 * 그림의 폭은 그림이 놓인 칸의 폭에 맞춘다(opts.maxWidth까지). 높이는 폭 × opts.aspect다.
 * 반환값의 redraw()를 부르면 그림을 다시 그린다. 칸의 폭이 바뀌면 스스로 다시 그린다.
 * 범위나 눈금(opts.x, opts.y, opts.xTicks, opts.yTicks)을 바꾼 뒤에는 rebuild()를 부른다.
 * 눈금 숫자를 쓰는 법은 opts.xFormat, opts.yFormat 함수로 바꿀 수 있다.
 * cls에 쓸 수 있는 이름: curve, accent, warm, muted, dashed, hollow, fill-accent, fill-warm, band (조합 가능)
 */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(node);
    return node;
  }

  function fmt(n) {
    return String(Math.round(n * 100) / 100);
  }

  var count = 0;
  /* 칸이 이보다 좁을 때만 그림을 줄여 보인다. */
  var MIN_WIDTH = 160;

  function create(container, opts, draw) {
    var id = 'plot-' + (++count);
    var pad = Object.assign({ l: 46, r: 16, t: 16, b: 40 }, opts.pad || {});
    var svg = el('svg', { class: 'plot', role: 'img', 'aria-label': opts.label || '그래프' }, container);
    var W, H;

    function sx(x) { return pad.l + (x - opts.x[0]) / (opts.x[1] - opts.x[0]) * (W - pad.l - pad.r); }
    function sy(y) { return H - pad.b - (y - opts.y[0]) / (opts.y[1] - opts.y[0]) * (H - pad.t - pad.b); }

    var layer;
    var fig = {
      sx: sx,
      sy: sy,
      curve: function (fn, o) {
        o = o || {};
        var from = o.from === undefined ? opts.x[0] : o.from;
        var to = o.to === undefined ? opts.x[1] : o.to;
        var steps = 160;
        var d = '';
        for (var i = 0; i <= steps; i++) {
          var x = from + (to - from) * i / steps;
          d += (i ? 'L' : 'M') + sx(x).toFixed(1) + ' ' + sy(fn(x)).toFixed(1);
        }
        return el('path', { d: d, class: 'line ' + (o.cls || 'curve'), 'clip-path': 'url(#' + id + '-clip)' }, layer);
      },
      /* 두 점을 지나는 선. extend가 참이면 그림 끝까지 늘인다. */
      line: function (a, b, o) {
        o = o || {};
        var p = a, q = b;
        if (o.extend && a[0] !== b[0]) {
          var m = (b[1] - a[1]) / (b[0] - a[0]);
          p = [opts.x[0], a[1] + m * (opts.x[0] - a[0])];
          q = [opts.x[1], a[1] + m * (opts.x[1] - a[0])];
        }
        return el('line', {
          x1: sx(p[0]), y1: sy(p[1]), x2: sx(q[0]), y2: sy(q[1]),
          class: 'line ' + (o.cls || 'accent'), 'clip-path': 'url(#' + id + '-clip)'
        }, layer);
      },
      rect: function (a, b, o) {
        o = o || {};
        var x0 = Math.min(sx(a[0]), sx(b[0])), y0 = Math.min(sy(a[1]), sy(b[1]));
        return el('rect', {
          x: x0, y: y0, width: Math.abs(sx(b[0]) - sx(a[0])), height: Math.abs(sy(b[1]) - sy(a[1])),
          class: 'area ' + (o.cls || 'fill-accent'), 'clip-path': 'url(#' + id + '-clip)'
        }, layer);
      },
      point: function (p, o) {
        o = o || {};
        var node = el('circle', { cx: sx(p[0]), cy: sy(p[1]), r: o.r || 4.5, class: 'dot ' + (o.cls || 'accent') }, layer);
        if (o.label) fig.text(p, o.label, { dx: o.dx === undefined ? 9 : o.dx, dy: o.dy === undefined ? -9 : o.dy, cls: o.cls });
        return node;
      },
      text: function (p, str, o) {
        o = o || {};
        var node = el('text', {
          x: sx(p[0]) + (o.dx || 0), y: sy(p[1]) + (o.dy || 0),
          class: 'label ' + (o.cls || ''), 'text-anchor': o.anchor || 'start'
        }, layer);
        node.textContent = str;
        return node;
      },
      redraw: function () {
        while (layer.firstChild) layer.removeChild(layer.firstChild);
        draw(fig);
      }
    };

    function build() {
      var avail = container.clientWidth || 640;
      W = Math.max(MIN_WIDTH, Math.min(opts.maxWidth || 640, avail));
      H = Math.round(W * (opts.aspect || 0.66));
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);

      var defs = el('defs', {}, svg);
      var clip = el('clipPath', { id: id + '-clip' }, defs);
      el('rect', { x: pad.l, y: pad.t, width: W - pad.l - pad.r, height: H - pad.t - pad.b }, clip);

      var axisY = Math.max(opts.y[0], Math.min(opts.y[1], 0));
      var axisX = Math.max(opts.x[0], Math.min(opts.x[1], 0));
      (opts.xTicks || []).forEach(function (x) {
        el('line', { x1: sx(x), y1: sy(opts.y[0]), x2: sx(x), y2: sy(opts.y[1]), class: 'grid' }, svg);
        var t = el('text', { x: sx(x), y: sy(axisY) + 18, class: 'tick', 'text-anchor': 'middle' }, svg);
        t.textContent = (opts.xFormat || fmt)(x);
      });
      (opts.yTicks || []).forEach(function (y) {
        el('line', { x1: sx(opts.x[0]), y1: sy(y), x2: sx(opts.x[1]), y2: sy(y), class: 'grid' }, svg);
        var t = el('text', { x: sx(axisX) - 8, y: sy(y) + 4, class: 'tick', 'text-anchor': 'end' }, svg);
        t.textContent = (opts.yFormat || fmt)(y);
      });
      el('line', { x1: sx(opts.x[0]), y1: sy(axisY), x2: sx(opts.x[1]), y2: sy(axisY), class: 'axis' }, svg);
      el('line', { x1: sx(axisX), y1: sy(opts.y[0]), x2: sx(axisX), y2: sy(opts.y[1]), class: 'axis' }, svg);
      if (opts.xLabel) {
        var xl = el('text', { x: sx(opts.x[1]), y: H - 6, class: 'axis-label', 'text-anchor': 'end' }, svg);
        xl.textContent = opts.xLabel;
      }
      if (opts.yLabel) {
        var yl = el('text', { x: sx(axisX) + 8, y: pad.t + 10, class: 'axis-label', 'text-anchor': 'start' }, svg);
        yl.textContent = opts.yLabel;
      }
      layer = el('g', {}, svg);
      draw(fig);
    }

    build();
    fig.rebuild = build;
    /* 칸의 폭은 창 크기 말고도 글자 크기 설정이나 접힌 칸을 펼칠 때 바뀐다. 숨은 칸(폭 0)에서는 다시 그리지 않는다.
       ResizeObserver 안에서 다시 그리면 칸의 높이가 바뀌어 브라우저가 오류를 알리므로, 다음 화면에서 다시 그린다. */
    var lastWidth = container.clientWidth;
    var frame = 0;
    function refit() {
      frame = 0;
      var width = container.clientWidth;
      if (width && width !== lastWidth) {
        lastWidth = width;
        build();
      }
    }
    function fit() {
      if (!frame) frame = window.requestAnimationFrame(refit);
    }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(container);
    else window.addEventListener('resize', fit);
    return fig;
  }

  window.Plot = { create: create };
})();
