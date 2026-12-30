/* 과목 지도의 배치: 장을 단계(띠)로 나누고, 띠 안에서 순서와 칸을 정하고, 화살표의 길을 정한다. 화면은 그리지 않는다.
 * map.js가 Book.mapLayout.layout()으로 자리를 받고 drawEdges()로 화살표를 그린다.
 *
 * - 단계: 과목(또는 경로)의 장은 그 안의 선행 장이 몇 겹 쌓였는지로 띠를 정한다(longest path). 한 띠의 장끼리는 화살표가 없다.
 * - 과목 밖의 선행 장: 1단계 위의 '선행' 띠 하나에 낮은 칸으로 모은다. 칸은 그 장을 쓰는 장들의 열 가까이에 둔다.
 *   네 줄을 넘으면 띠를 처음에 접어 두고 펴는 단추만 놓는다(fold).
 *   여기서 나가는 화살표는 길만 정해 두고, 장을 살필 때만 그린다(drawEdges).
 * - 순서: 위아래 띠를 오가며 이웃 장의 평균 자리(barycenter)로 여러 번 다시 줄 세워 화살표가 덜 엇갈리게 한다.
 *   처음 순서는 이어진 장 묶음끼리, 그 안에서 책의 차례다. 같은 입력에는 늘 같은 배치가 나온다.
 * - 칸: 모든 장은 같은 폭의 열에 놓는다. 띠가 열 수보다 길면 같은 띠 안에서 여러 줄로 나누고, 차례에서 이웃한 장은 위아래로 쌓는다.
 *   장은 선행 장의 열 가까이에 놓는다. 열 사이와 줄 사이의 빈 길에는 장이 없어서, 화살표는 이 길만 따라간다.
 */
(function () {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var NODE_W = 176, NODE_H = 70, SHELF_H = 36, SHELF_GAP = 14, COL_GAP = 30, ROW_GAP = 34, BAND_GAP = 28, LABEL_W = 64, PAD = 24, TOP = 46, RADIUS = 8;
  var SWEEPS = 6;
  /* 과목 밖의 장에서 오는 화살표가 이 수 이하이면 늘 옅게 그린다. 더 많으면 선이 1단계 위를 덮으므로 장을 살필 때만 그린다. */
  var OUTSIDE_LINES = 12;
  /* 과목 밖의 장이 이 줄 수를 넘으면 '선행' 띠를 처음에 접어 둔다. 펴 두면 1단계가 첫 화면 밖으로 밀린다. */
  var SHELF_ROWS = 4;

  /* 과목의 장마다 띠 번호: 과목 안의 선행 장이 가장 길게 몇 겹 쌓였는지. */
  function bandsOf(own, prerequisites) {
    var band = new Map();
    var ids = new Set(own.map(function (page) { return page.id; }));
    function depth(id) {
      if (!band.has(id)) {
        band.set(id, 0);
        var before = prerequisites.get(id).filter(function (dep) { return ids.has(dep); });
        if (before.length) band.set(id, Math.max.apply(null, before.map(depth)) + 1);
      }
      return band.get(id);
    }
    own.forEach(function (page) { depth(page.id); });
    return band;
  }

  /* 화살표로 이어진 장 묶음마다 번호. 묶음 안의 가장 이른 장의 차례로 번호를 매긴다. */
  function components(pages, preds) {
    var parent = new Map(pages.map(function (page) { return [page.id, page.id]; }));
    function find(x) {
      while (parent.get(x) !== x) {
        parent.set(x, parent.get(parent.get(x)));
        x = parent.get(x);
      }
      return x;
    }
    preds.forEach(function (list, id) {
      list.forEach(function (dep) { parent.set(find(dep), find(id)); });
    });
    var rank = new Map();
    pages.forEach(function (page) {
      var root = find(page.id);
      if (!rank.has(root) || rank.get(root) > page.order) rank.set(root, page.order);
    });
    return new Map(pages.map(function (page) { return [page.id, rank.get(find(page.id))]; }));
  }

  /* 띠마다 한 층. 층의 순서를 barycenter로 여러 번 고친다. */
  function orderLayers(pages, band, preds, succs) {
    var byId = new Map(pages.map(function (page) { return [page.id, page]; }));
    var group = components(pages, preds);
    var keys = new Map();
    pages.forEach(function (page) {
      var key = band.get(page.id);
      if (!keys.has(key)) keys.set(key, []);
      keys.get(key).push(page.id);
    });
    var layers = Array.from(keys.keys()).sort(function (a, b) { return a - b; }).map(function (key) {
      return keys.get(key).sort(function (a, b) {
        return group.get(a) - group.get(b) || byId.get(a).order - byId.get(b).order;
      });
    });
    var pos = new Map();
    function index(layer) {
      layer.forEach(function (id, i) { pos.set(id, (i + 0.5) / layer.length); });
    }
    layers.forEach(index);
    function sweep(layer, neighbors) {
      var center = new Map(layer.map(function (id) {
        var list = neighbors.get(id);
        if (!list.length) return [id, pos.get(id)];
        return [id, list.reduce(function (sum, other) { return sum + pos.get(other); }, 0) / list.length];
      }));
      layer.sort(function (a, b) { return center.get(a) - center.get(b) || pos.get(a) - pos.get(b); });
      index(layer);
    }
    for (var round = 0; round < SWEEPS; round++) {
      for (var i = 1; i < layers.length; i++) sweep(layers[i], preds);
      for (var j = layers.length - 2; j >= 0; j--) sweep(layers[j], succs);
    }
    return layers;
  }

  /* 차례를 지키며 열을 정한다. want는 장마다 가고 싶은 열(없으면 null)이다. */
  function assignColumns(ids, want, cols) {
    var n = ids.length;
    var result = ids.map(function (id, i) {
      var w = want(id);
      return w === null ? (i + 0.5) * cols / n - 0.5 : w;
    });
    for (var i = 0; i < n; i++) result[i] = Math.max(i ? result[i - 1] + 1 : 0, Math.round(result[i]));
    for (var j = n - 1; j >= 0; j--) result[j] = Math.min(result[j], j < n - 1 ? result[j + 1] - 1 : cols - 1);
    return result;
  }

  function mean(values) {
    return values.length ? values.reduce(function (a, b) { return a + b; }, 0) / values.length : null;
  }

  /**
   * 장의 자리를 정한다.
   * pages: 그릴 장. prerequisites: 장 id -> 그림 안의 선행 장 id 목록(과목 밖의 장은 빈 목록).
   * edges: [{ from, to, shortcut }]. external: 과목 밖의 장 id 집합. maxCols: 한 줄에 놓을 가장 많은 장 수.
   * fold: 과목 밖의 장이 SHELF_ROWS줄을 넘으면 '선행' 띠를 접을 수 있다. 'open'이면 띠 맨 위에 접기 단추 자리를 두고,
   * 'closed'면 단추 자리만 두고 과목 밖의 장과 그 화살표는 놓지 않는다. 그 밖의 값이면 띠를 늘 편다.
   * 돌려주는 값: positions(id -> { x, y, cx, width, height, row, band }), rows, bands([{ index, top, bottom, label, shelf }]),
   * routes, width, height, toggle. label은 띠 이름을 놓을 높이로, 띠 바로 위의 빈 곳이다. shelf는 과목 밖의 장을 모은 띠다.
   * toggle은 접기 단추의 자리({ x, y, height })로, 띠를 접을 수 없으면 null이다.
   */
  function layout(pages, prerequisites, edges, external, maxCols, fold) {
    var own = pages.filter(function (page) { return !external.has(page.id); });
    var outside = pages.filter(function (page) { return external.has(page.id); });
    var band = bandsOf(own, prerequisites);
    // 순서와 열은 과목의 장끼리만 정한다. 과목 밖의 장은 그 뒤에 쓰는 장의 열을 보고 놓는다.
    var preds = new Map(own.map(function (page) {
      return [page.id, prerequisites.get(page.id).filter(function (dep) { return !external.has(dep); })];
    }));
    var succs = new Map(own.map(function (page) { return [page.id, []]; }));
    preds.forEach(function (list, id) { list.forEach(function (dep) { succs.get(dep).push(id); }); });
    var users = new Map(outside.map(function (page) { return [page.id, []]; }));
    own.forEach(function (page) {
      prerequisites.get(page.id).forEach(function (dep) { if (users.has(dep)) users.get(dep).push(page.id); });
    });
    var layers = orderLayers(own, band, preds, succs);
    var cols = Math.max(1, Math.min(maxCols, Math.max.apply(null, layers.map(function (l) { return l.length; }).concat([1]))));

    // 긴 층은 여러 줄로 나눈다. 차례에서 이웃한 장을 위아래로 쌓아(열 먼저 채우기), 같은 장을 쓰는 장끼리 가까이 둔다.
    function split(layer, bandNo, height) {
      var parts = Math.ceil(layer.length / cols), list = [];
      for (var r = 0; r < parts; r++) {
        list.push({ band: bandNo, h: height, ids: layer.filter(function (_, i) { return i % parts === r; }) });
      }
      return list;
    }
    var rows = [];
    layers.forEach(function (layer) { rows = rows.concat(split(layer, band.get(layer[0]), NODE_H)); });
    var col = new Map();

    // 위에서 아래로 선행 장의 열에 맞추고, 아래에서 위로 선행 장이 없는 장을 쓰는 장의 열에 맞춘 뒤, 다시 위에서 아래로 맞춘다.
    function place(row, want) {
      assignColumns(row.ids, want, cols).forEach(function (c, i) { col.set(row.ids[i], c); });
    }
    function fromAbove(row) {
      place(row, function (id) { return mean(preds.get(id).filter(function (d) { return col.has(d); }).map(function (d) { return col.get(d); })); });
    }
    rows.forEach(fromAbove);
    rows.slice().reverse().forEach(function (row) {
      place(row, function (id) {
        if (preds.get(id).length) return col.get(id);
        return mean(succs.get(id).map(function (s) { return col.get(s); }));
      });
    });
    rows.forEach(fromAbove);
    // 아무 장도 없는 양 끝의 열은 지운다.
    var used = Array.from(col.values());
    if (used.length) {
      var first = Math.min.apply(null, used);
      col.forEach(function (c, id) { col.set(id, c - first); });
      cols = Math.max.apply(null, used) - first + 1;
    }

    // 과목 밖의 장: 쓰는 장들의 평균 열 차례로 줄 세워 '선행' 띠에 놓는다. 띠는 과목의 장과 같은 폭으로 두되,
    // 과목이 좁으면 네 열까지 넓히고 과목의 장을 가운데로 옮긴다.
    var foldable = (fold === 'open' || fold === 'closed') && outside.length > SHELF_ROWS * Math.max(cols, Math.min(maxCols, 4));
    var toggleRow = foldable ? { band: -1, h: SHELF_H, ids: [] } : null;
    if (foldable && fold === 'closed') {
      rows = [toggleRow].concat(rows);
      outside = [];
    } else if (outside.length) {
      var wide = Math.max(cols, Math.min(maxCols, outside.length, 4));
      var shift = Math.floor((wide - cols) / 2);
      col.forEach(function (c, id) { col.set(id, c + shift); });
      cols = wide;
      var want = new Map(outside.map(function (page) {
        return [page.id, mean(users.get(page.id).map(function (id) { return col.get(id); }))];
      }));
      var shelf = outside.map(function (page) { return page.id; }).sort(function (a, b) {
        return want.get(a) - want.get(b) || outside.indexOf(a) - outside.indexOf(b);
      });
      var shelfRows = split(shelf, -1, SHELF_H);
      shelfRows.forEach(function (row) { place(row, function (id) { return want.get(id); }); });
      rows = (toggleRow ? [toggleRow] : []).concat(shelfRows, rows);
    }
    var rowOf = new Map();
    rows.forEach(function (row, r) { row.ids.forEach(function (id) { rowOf.set(id, r); }); });

    var y = TOP, bands = [];
    rows.forEach(function (row, r) {
      var opens = !r || rows[r - 1].band !== row.band;
      if (opens && r) y += BAND_GAP;
      row.y = y;
      var gap = row.band < 0 ? SHELF_GAP : ROW_GAP;
      if (opens) bands.push({ index: bands.length, top: y - gap / 2, bottom: 0, label: y - gap / 2 - 22, shelf: row.band < 0 });
      bands[bands.length - 1].bottom = y + row.h + gap / 2;
      row.bandIndex = bands.length - 1;
      y += row.h + (r + 1 < rows.length && rows[r + 1].band === row.band ? gap : ROW_GAP);
    });
    function colX(c) { return LABEL_W + PAD + c * (NODE_W + COL_GAP); }
    var positions = new Map();
    pages.forEach(function (page) {
      if (!rowOf.has(page.id)) return;
      var row = rows[rowOf.get(page.id)];
      var x = colX(col.get(page.id));
      positions.set(page.id, { x: x, y: row.y, cx: x + NODE_W / 2, width: NODE_W, height: row.h, row: rowOf.get(page.id), band: row.bandIndex });
    });

    var routes = edges.filter(function (edge) {
      return positions.has(edge.from) && positions.has(edge.to);
    }).map(function (edge) {
      return { from: edge.from, to: edge.to, shortcut: edge.shortcut, external: external.has(edge.from) };
    });
    var width = colX(cols - 1) + NODE_W + PAD;
    var height = y - ROW_GAP + PAD;
    return {
      positions: positions, rows: rows, bands: bands, routes: routes, width: width, height: height,
      toggle: toggleRow ? { x: colX(0), y: toggleRow.y, height: SHELF_H } : null,
      nodeWidth: NODE_W, nodeHeight: NODE_H, labelWidth: LABEL_W, colX: colX, cols: cols, col: col
    };
  }

  /* 꺾이는 곳을 둥글린 꺾은선. */
  function polyline(points) {
    var d = 'M' + points[0][0] + ' ' + points[0][1];
    for (var i = 1; i < points.length - 1; i++) {
      var p = points[i - 1], q = points[i], s = points[i + 1];
      var r = Math.min(RADIUS, Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, Math.hypot(s[0] - q[0], s[1] - q[1]) / 2);
      var a = [q[0] - Math.sign(q[0] - p[0]) * r, q[1] - Math.sign(q[1] - p[1]) * r];
      var b = [q[0] + Math.sign(s[0] - q[0]) * r, q[1] + Math.sign(s[1] - q[1]) * r];
      d += 'L' + a[0] + ' ' + a[1] + 'Q' + q[0] + ' ' + q[1] + ' ' + b[0] + ' ' + b[1];
    }
    var last = points[points.length - 1];
    return d + 'L' + last[0] + ' ' + last[1];
  }

  /* 한 길을 여러 화살표가 같이 쓸 때 조금씩 비켜 놓을 거리. */
  function lanes(keys, room) {
    var groups = new Map();
    keys.forEach(function (key, i) {
      if (key === null) return;
      if (!groups.has(key.slot)) groups.set(key.slot, []);
      groups.get(key.slot).push({ i: i, by: key.by });
    });
    var offset = keys.map(function () { return 0; });
    groups.forEach(function (list) {
      var distinct = Array.from(new Set(list.map(function (x) { return x.by; }))).sort(function (a, b) { return a - b; });
      var step = distinct.length > 1 ? Math.min(3, room / (distinct.length - 1)) : 0;
      list.forEach(function (x) { offset[x.i] = (distinct.indexOf(x.by) - (distinct.length - 1) / 2) * step; });
    });
    return offset;
  }

  /* 화살표의 길: 선행 장 아래의 빈 줄로 나와, 열 사이의 빈 길을 따라 내려가, 장 위의 빈 줄에서 장으로 들어간다. */
  function routePoints(graph) {
    var rows = graph.rows, pos = graph.positions;
    function gapBelow(r) { return (rows[r].y + rows[r].h + rows[r + 1].y) / 2; }
    var plans = graph.routes.map(function (route) {
      var s = pos.get(route.from), t = pos.get(route.to);
      var gutter = null;
      if (t.row > s.row + 1) {
        var c = graph.col.get(route.to);
        var left = s.cx <= t.cx;
        gutter = graph.colX(c) + (left ? -COL_GAP / 2 : graph.nodeWidth + COL_GAP / 2);
      }
      return { s: s, t: t, gutter: gutter };
    });
    // 같은 빈 줄을 지나는 가로선은 나온 장마다, 장 위의 빈 줄로 들어가는 가로선은 들어갈 장마다 조금씩 비킨다.
    var outLane = lanes(plans.map(function (p) { return { slot: 'r' + p.s.row, by: p.s.cx }; }), (ROW_GAP - 12) / 2);
    var inLane = lanes(plans.map(function (p) { return p.gutter === null ? null : { slot: 'i' + (p.t.row - 1), by: p.t.cx }; }), (ROW_GAP - 12) / 2);
    // 열 사이 길의 세로선은 한 줄기로 겹쳐 둔다. 어느 장에서 왔는지는 장을 가리키면 보인다.
    var gutterLane = plans.map(function () { return 0; });
    return plans.map(function (p, i) {
      var s = p.s, t = p.t;
      var start = [s.cx, s.y + s.height], end = [t.cx, t.y - 2];
      var y1 = gapBelow(s.row) + outLane[i];
      if (p.gutter === null) {
        if (Math.abs(s.cx - t.cx) < 1) return [start, end];
        return [start, [s.cx, y1], [t.cx, y1], end];
      }
      var gx = p.gutter + gutterLane[i];
      var y2 = gapBelow(t.row - 1) + inLane[i];
      return [start, [s.cx, y1], [gx, y1], [gx, y2], [t.cx, y2], end];
    });
  }

  function svg(tag, attrs, parent) {
    var el = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    if (parent) parent.appendChild(el);
    return el;
  }

  /* 화살표를 그린다. 다른 선행 장을 거쳐 갈 수 있는 화살표(shortcut)는 장을 살필 때만 보인다.
   * 과목 밖의 장에서 오는 화살표는 OUTSIDE_LINES개 이하일 때만 늘 보인다. */
  function drawEdges(graph, stage) {
    var outsideLines = graph.routes.filter(function (route) { return route.external && !route.shortcut; }).length <= OUTSIDE_LINES;
    var layer = svg('svg', { class: 'map-edges', width: graph.width, height: graph.height, 'aria-hidden': 'true' }, stage);
    var markers = svg('defs', {}, layer);
    ['normal', 'before', 'after'].forEach(function (kind) {
      var marker = svg('marker', {
        id: 'map-arrow-' + kind, viewBox: '0 0 8 8', refX: 7, refY: 4,
        markerWidth: 7, markerHeight: 7, markerUnits: 'userSpaceOnUse', orient: 'auto', class: 'map-arrow-' + kind
      }, markers);
      svg('path', { d: 'M1 1l5 3-5 3' }, marker);
    });
    var lines = svg('g', { class: 'map-lines' }, layer);
    var highlighted = svg('g', {}, layer);
    var points = routePoints(graph);
    return graph.routes.map(function (route, i) {
      var path = polyline(points[i]);
      if (!route.shortcut && (!route.external || outsideLines)) {
        svg('path', { class: 'map-edge' + (route.external ? ' is-external' : ''), d: path, 'marker-end': 'url(#map-arrow-normal)' }, lines);
      }
      return { from: route.from, to: route.to, shortcut: route.shortcut, external: route.external, lit: svg('path', { d: path, hidden: '' }, highlighted) };
    });
  }

  window.Book.mapLayout = { layout: layout, drawEdges: drawEdges, NODE_W: NODE_W, NODE_H: NODE_H };
})();
