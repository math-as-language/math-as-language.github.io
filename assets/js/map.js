/* 지도 페이지: 장 사이의 선행 관계를 뿌리에서 아래로 자라는 그래프로, 영역별 장 목록을 목록으로 보여 준다.
 * 독자 보기는 읽은 정도를, 작성 현황 보기는 각 페이지의 작성 상태를 같은 그림 위에 칠한다.
 * 장을 고르면 그 장에 이르는 길(먼저 읽을 장 전부)과 그 장이 여는 장을 칠한다. 확대와 축소는 그림의 크기만 바꾼다.
 * 과정을 고르면 그 과정의 장과, 그 장들이 바로 딛는 앞 과정의 장(흐리게)만 그린다. 장이 100개를 넘으면 한 그림으로는 읽히지 않기 때문이다.
 */
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var NODE_W = 178, NODE_H = 54, LANE_W = 14, GAP_X = 26, GAP_Y = 48, PAD = 10;
  var ARROW = 8, ZOOM_MIN = 0.25, ZOOM_MAX = 1.6, ZOOM_READABLE = 0.7;

  /* 화면에 보이는 글자. 영어판(<html lang="en">)은 en을 쓴다. */
  var TEXT = {
    ko: {
      reader: { read: '읽음', current: '읽는 중', open: '지금 읽을 수 있음', later: '먼저 읽을 장이 남음', planned: '준비 중' },
      all: '전체',
      pickHint: '장을 누르면 그 장에 이르는 길과 그 장이 여는 장을 보여 줍니다.',
      clear: '선택 풀기',
      open: '이 장 열기',
      before: function (n) { return '바로 앞에 읽을 장' + (n ? ' (뿌리에서 여기까지 ' + n + '개 장)' : ''); },
      noBefore: '먼저 읽을 장이 없습니다. 여기서 시작할 수 있습니다.',
      opens: '이 장이 여는 장',
      noOpens: '아직 이어지는 장이 없습니다.',
      mapLabel: '장 사이의 선행 관계. 화살표는 먼저 읽을 장에서 다음 장으로 향한다. 같은 내용이 아래 목록에 글로 있다.',
      earlier: function (course) { return '앞 과정 · ' + course; },
      supplements: function (n) { return '보충 ' + n; },
      supplement: '보충 · ',
      readerSummary: function (written, read, total) {
        return '지금 읽을 수 있는 글은 ' + written + '편이고, 그 가운데 ' + read + '편을 읽었습니다. 계획된 글은 모두 ' +
          total + '편입니다. 점선으로 그린 장은 아직 준비 중입니다.';
      },
      authorSummary: function (written, total) {
        return '계획된 글 ' + total + '편 가운데 ' + written + '편을 썼습니다. 상태는 각 페이지의 book:status 값입니다.';
      },
      onlyCourse: function (course) { return course + '의 장만 보입니다. 모든 장을 보려면 지도 위에서 "전체"를 고르세요.'; },
      emptyPart: '아직 지도에 올리지 않은 영역입니다.',
      failed: '지도를 그리지 못했습니다. 이 폴더에서 로컬 서버를 띄워 여세요: uv run python -m http.server -d site 8000'
    },
    en: {
      reader: { read: 'Read', current: 'Reading', open: 'Ready to read', later: 'Read earlier chapters first', planned: 'In preparation' },
      all: 'All',
      pickHint: 'Tap a chapter to see the path that leads to it and the chapters it opens up.',
      clear: 'Clear selection',
      open: 'Open this chapter',
      before: function (n) {
        return 'Read just before' + (n ? ' (' + n + (n === 1 ? ' chapter' : ' chapters') + ' from the root to here)' : '');
      },
      noBefore: 'Nothing to read first. You can start here.',
      opens: 'Chapters this one opens',
      noOpens: 'No chapters follow this one yet.',
      mapLabel: 'Prerequisites between chapters. Arrows point from the chapter to read first to the next chapter. The list below gives the same information in words.',
      earlier: function (course) { return 'Earlier course · ' + course; },
      supplements: function (n) { return n === 1 ? '1 supplement' : n + ' supplements'; },
      supplement: 'Supplement · ',
      readerSummary: function (written, read, total) {
        return written + (written === 1 ? ' page is' : ' pages are') + ' ready to read, and you have read ' + read +
          ' of them. ' + total + ' pages are planned in all. Chapters drawn with dashed lines are still in preparation.';
      },
      authorSummary: function (written, total) {
        return written + ' of the ' + total + ' planned pages have been written. Each status is the page’s book:status value.';
      },
      onlyCourse: function (course) { return 'Showing only the ' + course.toLowerCase() + ' chapters. To see every chapter, choose “All” above the map.'; },
      emptyPart: 'No chapters in this area are on the map yet.',
      failed: 'Could not draw the map. Open the site through a local server: uv run python -m http.server -d site 8000'
    }
  }[Book.lang];
  var READER_LABEL = TEXT.reader;
  var READER_ORDER = ['read', 'current', 'open', 'later', 'planned'];
  var AUTHOR_ORDER = ['planned', 'draft', 'review', 'verified', 'published'];

  function svg(tag, attrs, parent) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(node);
    return node;
  }

  /* 칸에 글자를 맞춘다. 장 이름이 칸보다 길면(영어 이름에서 생긴다) 두 줄로 나누고, 그래도 긴 줄과
   * 보충 수와 겹치는 영역 이름은 글자 폭을 줄인다. 폭은 글꼴에 따라 달라지므로 글꼴을 불러온 뒤 다시 부른다. */
  var TEXT_W = NODE_W - 28;
  function squeeze(el, width) {
    el.setAttribute('textLength', width);
    el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  }
  function fitNode(g) {
    var title = g.querySelector('.node-title');
    var label = title.getAttribute('data-label');
    var tops = g.querySelectorAll('.node-part');
    var supp = g.querySelector('.node-supp');
    title.textContent = label;
    title.classList.remove('is-two');
    tops.forEach(function (t) {
      t.setAttribute('y', 21);
      t.removeAttribute('textLength');
      t.removeAttribute('lengthAdjust');
    });
    var room = TEXT_W - (supp ? supp.getComputedTextLength() + 10 : 0);
    if (tops[0].getComputedTextLength() > room) squeeze(tops[0], room);
    if (title.getComputedTextLength() <= TEXT_W) return;
    var words = label.split(' ');
    if (words.length < 2) { squeeze(title, TEXT_W); return; }
    var best = null;
    for (var i = 1; i < words.length; i++) {
      var lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      var longer = Math.max(lines[0].length, lines[1].length);
      if (!best || longer <= best.longer) best = { lines: lines, longer: longer }; // 같으면 윗줄이 긴 쪽
    }
    title.textContent = '';
    title.classList.add('is-two');
    tops.forEach(function (t) { t.setAttribute('y', 16); });
    best.lines.forEach(function (line, k) {
      var span = svg('tspan', { x: 14, y: k ? 46 : 32 }, title);
      span.textContent = line;
      if (span.getComputedTextLength() > TEXT_W) squeeze(span, TEXT_W);
    });
  }

  /* 장을 층으로 나누고 자리를 정한다.
   * 1) 선행 장이 없으면 0층, 있으면 가장 깊은 선행 장의 다음 층에 둔다.
   * 2) 뒤따르는 장이 한참 아래에 있으면 그 바로 위층까지 내린다(선이 짧아진다).
   * 3) 여러 층을 건너는 선은 중간 층마다 좁은 자리를 하나씩 잡아, 다른 장을 가로지르지 않게 한다. */
  function layout(chapters, byId, edges) {
    var depth = {};
    function depthOf(id) {
      if (depth[id] === undefined) {
        depth[id] = 0; // 순환이 있어도 멈추도록 먼저 채운다. 순환은 validate.py가 잡는다.
        var deps = byId[id].requires_pages;
        depth[id] = deps.length ? 1 + Math.max.apply(null, deps.map(depthOf)) : 0;
      }
      return depth[id];
    }
    chapters.forEach(function (p) { depthOf(p.id); });
    chapters.slice().sort(function (a, b) { return depth[b.id] - depth[a.id]; }).forEach(function (p) {
      var below = edges.filter(function (e) { return e[0] === p.id; }).map(function (e) { return depth[e[1]]; });
      if (below.length) depth[p.id] = Math.max(depth[p.id], Math.min.apply(null, below) - 1);
    });

    var layers = [];
    var items = {};
    function place(item, d) {
      items[item.id] = item;
      (layers[d] = layers[d] || []).push(item);
    }
    chapters.forEach(function (p) {
      place({ id: p.id, width: NODE_W, order: p.order, from: [] }, depth[p.id]);
    });
    var routes = [];
    edges.forEach(function (e) {
      var chain = [e[0]];
      for (var d = depth[e[0]] + 1; d < depth[e[1]]; d++) {
        var via = { id: e[0] + '>' + e[1] + '@' + d, width: LANE_W, order: byId[e[1]].order, from: [chain[chain.length - 1]] };
        place(via, d);
        chain.push(via.id);
      }
      items[e[1]].from.push(chain[chain.length - 1]);
      chain.push(e[1]);
      routes.push({ ends: e, chain: chain });
    });

    var rowWidths = layers.map(function (layer) {
      return layer.reduce(function (sum, item) { return sum + item.width + GAP_X; }, -GAP_X);
    });
    var width = Math.max.apply(null, rowWidths) + PAD * 2;
    var pos = {};
    layers.forEach(function (layer, d) {
      // 위층에서 이어지는 자리들의 가로 위치 평균으로 줄을 세워 선이 덜 엇갈리게 한다.
      layer.forEach(function (item) {
        var xs = item.from.map(function (id) { return pos[id].cx; });
        item.bary = xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : width / 2;
      });
      layer.sort(function (a, b) { return a.bary - b.bary || a.order - b.order; });
      var x = (width - rowWidths[d]) / 2;
      layer.forEach(function (item) {
        pos[item.id] = { x: x, cx: x + item.width / 2, y: PAD + d * (NODE_H + GAP_Y) };
        x += item.width + GAP_X;
      });
    });
    return { pos: pos, routes: routes, width: width, height: PAD * 2 + layers.length * (NODE_H + GAP_Y) - GAP_Y };
  }

  /* 다른 선행 장을 거쳐서도 이어지는 선은 그리지 않는다(그림에서만 생략한다). */
  function directEdges(chapters, byId) {
    var ancestors = {};
    function ancestorsOf(id) {
      if (!ancestors[id]) {
        var set = {};
        byId[id].requires_pages.forEach(function (dep) {
          set[dep] = true;
          Object.keys(ancestorsOf(dep)).forEach(function (a) { set[a] = true; });
        });
        ancestors[id] = set;
      }
      return ancestors[id];
    }
    var edges = [];
    chapters.forEach(function (p) {
      p.requires_pages.forEach(function (dep) {
        var implied = p.requires_pages.some(function (other) {
          return other !== dep && ancestorsOf(other)[dep];
        });
        if (!implied) edges.push([dep, p.id]);
      });
    });
    return edges;
  }

  function render(index) {
    var h = Book.h;
    var byId = {};
    index.pages.forEach(function (p) { byId[p.id] = p; });
    var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
    var partTitle = {};
    index.parts.forEach(function (part) { partTitle[part.id] = part.title; });

    var view = Book.store.get('map.view', 'reader');
    var zoom = Number(Book.store.get('map.zoom', 0)) || 0; // 0이면 처음 그릴 때 화면에 맞추어 정한다
    var selected = null;   // 눌러서 고른 장
    var hovered = null;    // 마우스를 올린 장
    var mapHost = document.getElementById('map');
    var infoHost = document.getElementById('map-info');
    var legendHost = document.getElementById('map-legend');
    var summaryHost = document.getElementById('map-summary');
    var routeHost = document.getElementById('route');
    var buttons = document.querySelectorAll('.view-switch button[data-view]');
    var courseHost = document.getElementById('course-switch');
    var courses = index.courses || [];
    function courseOf(page) {
      var c = courses.filter(function (x) { return page.order >= x.first_order && page.order <= x.last_order; })[0];
      return c ? c.id : 'all';
    }

    /* 처음에는 독자가 지금 읽을 장이 있는 과정을 보인다. */
    var course = Book.store.get('map.course', '');
    if (course !== 'all' && !courses.some(function (c) { return c.id === course; })) {
      var states0 = Book.readerStates(index);
      var next0 = chapters.slice().sort(function (a, b) { return a.order - b.order; }).filter(function (p) {
        return states0[p.id] === 'current' || states0[p.id] === 'open';
      })[0];
      course = next0 ? courseOf(next0) : (courses[0] ? courses[0].id : 'all');
    }

    var shown = [], shownIds = {}, outer = {}, geometry = null;
    /* 고른 과정의 장과 그 장들이 바로 딛는 앞 과정의 장을 고르고 자리를 다시 정한다. */
    function prepare() {
      var own = chapters.filter(function (p) { return course === 'all' || courseOf(p) === course; });
      var ownIds = {};
      own.forEach(function (p) { ownIds[p.id] = true; });
      outer = {};
      own.forEach(function (p) {
        p.requires_pages.forEach(function (dep) { if (!ownIds[dep]) outer[dep] = true; });
      });
      shown = chapters.filter(function (p) { return ownIds[p.id] || outer[p.id]; });
      shownIds = {};
      shown.forEach(function (p) { shownIds[p.id] = true; });
      var local = {};
      shown.forEach(function (p) {
        local[p.id] = {
          id: p.id, order: p.order,
          requires_pages: outer[p.id] ? [] : p.requires_pages.filter(function (d) { return shownIds[d]; })
        };
      });
      var list = shown.map(function (p) { return local[p.id]; });
      geometry = layout(list, local, directEdges(list, local));
    }
    prepare();

    /* 선행 관계를 양쪽으로 따라갈 수 있게 정리한다. before: 먼저 읽을 장 전부, next: 바로 이어지는 장 */
    var nextOf = {};
    chapters.forEach(function (p) { nextOf[p.id] = []; });
    chapters.forEach(function (p) {
      p.requires_pages.forEach(function (dep) { if (nextOf[dep]) nextOf[dep].push(p.id); });
    });
    function beforeOf(id) {
      var seen = {};
      (function walk(at) {
        byId[at].requires_pages.forEach(function (dep) {
          if (!seen[dep]) { seen[dep] = true; walk(dep); }
        });
      })(id);
      return seen;
    }

    var nodeEls = {}, edgeEls = [], svgRoot = null;

    function stateOf(states, page) {
      return view === 'reader' ? states[page.id] : page.status;
    }
    function labelOf(state) {
      return view === 'reader' ? READER_LABEL[state] : Book.statusLabel[state];
    }

    function applyZoom() {
      svgRoot.setAttribute('width', Math.round(geometry.width * zoom));
      svgRoot.setAttribute('height', Math.round(geometry.height * zoom));
    }

    /* 고른 장(없으면 마우스를 올린 장)에 이르는 길과 그 장이 여는 장을 칠하고 나머지를 흐리게 한다. */
    function applyFocus() {
      var focus = hovered || selected;
      var before = focus ? beforeOf(focus) : {};
      var next = {};
      if (focus) nextOf[focus].forEach(function (id) { next[id] = true; });
      shown.forEach(function (p) {
        var cls = nodeEls[p.id].classList;
        cls.toggle('is-focus', p.id === focus);
        cls.toggle('is-pre', !!before[p.id]);
        cls.toggle('is-next', !!next[p.id]);
        cls.toggle('is-dim', !!focus && p.id !== focus && !before[p.id] && !next[p.id]);
      });
      edgeEls.forEach(function (edge) {
        var from = edge.ends[0], to = edge.ends[1];
        var pre = !!focus && before[from] && (before[to] || to === focus);
        var nxt = !!focus && from === focus;
        edge.el.classList.toggle('is-pre', !!pre);
        edge.el.classList.toggle('is-next', nxt);
        edge.el.classList.toggle('is-dim', !!focus && !pre && !nxt);
      });
    }

    function chipList(ids, emptyText) {
      if (!ids.length) return h('p', { class: 'map-info-empty', text: emptyText });
      var list = h('ul', { class: 'map-chips' });
      ids.slice().sort(function (a, b) { return byId[a].order - byId[b].order; }).forEach(function (id) {
        var chip = h('button', { type: 'button', class: 'map-chip', text: byId[id].title.split(':')[0] });
        chip.addEventListener('click', function () { select(id, true); });
        list.appendChild(h('li', {}, [chip]));
      });
      return list;
    }

    function drawInfo(states) {
      infoHost.textContent = '';
      if (!selected) {
        infoHost.appendChild(h('p', { class: 'map-info-empty', text: TEXT.pickHint }));
        return;
      }
      var page = byId[selected];
      var before = Object.keys(beforeOf(selected)).length;
      var clear = h('button', { type: 'button', class: 'map-chip', text: TEXT.clear });
      clear.addEventListener('click', function () { select(null); });
      infoHost.appendChild(h('div', { class: 'map-info-head' }, [
        h('div', {}, [
          h('p', { class: 'map-info-part', text: (partTitle[page.part] || '') + ' · ' + labelOf(stateOf(states, page)) }),
          h('h3', { text: page.title })
        ]),
        h('div', { class: 'map-info-actions' }, [
          h('a', { class: 'button', href: Book.pageUrl(page), text: TEXT.open }),
          clear
        ])
      ]));
      infoHost.appendChild(h('p', { class: 'map-info-q', text: page.summary }));
      infoHost.appendChild(h('div', { class: 'map-info-cols' }, [
        h('div', { class: 'is-pre' }, [
          h('p', { class: 'map-info-label', text: TEXT.before(before) }),
          chipList(page.requires_pages, TEXT.noBefore)
        ]),
        h('div', { class: 'is-next' }, [
          h('p', { class: 'map-info-label', text: TEXT.opens }),
          chipList(nextOf[selected], TEXT.noOpens)
        ])
      ]));
    }

    function select(id, reveal) {
      if (id && !shownIds[id]) {
        // 지금 보이지 않는 과정의 장을 고르면 그 과정으로 옮긴다.
        setCourse(courseOf(byId[id]));
      }
      selected = id;
      hovered = null;
      applyFocus();
      drawInfo(Book.readerStates(index));
      if (id && reveal) {
        var at = geometry.pos[id];
        mapHost.scrollLeft = (at.cx * zoom) - mapHost.clientWidth / 2;
        nodeEls[id].scrollIntoView({ block: 'nearest' });
      }
    }

    function drawMap(states) {
      mapHost.textContent = '';
      nodeEls = {};
      edgeEls = [];
      svgRoot = svg('svg', {
        class: 'map-svg', viewBox: '0 0 ' + geometry.width + ' ' + geometry.height,
        role: 'img', 'aria-label': TEXT.mapLabel
      }, mapHost);
      applyZoom();
      svgRoot.addEventListener('click', function (event) {
        if (event.target === svgRoot && selected) select(null);
      });
      geometry.routes.forEach(function (route) {
        // 선은 위 장의 아래 가운데에서 나와, 중간 층의 좁은 자리를 곧게 지나, 아래 장의 위 가운데로 들어간다.
        var d = '', end = null;
        route.chain.forEach(function (id, i) {
          var at = geometry.pos[id];
          if (i === 0) { d += 'M' + at.cx + ' ' + (at.y + NODE_H); return; }
          var prev = geometry.pos[route.chain[i - 1]];
          var last = i === route.chain.length - 1;
          var y0 = prev.y + NODE_H, y1 = last ? at.y - ARROW : at.y, bend = (y1 - y0) / 2;
          d += 'C' + prev.cx + ' ' + (y0 + bend) + ' ' + at.cx + ' ' + (y1 - bend) + ' ' + at.cx + ' ' + y1;
          if (!last) d += 'V' + (at.y + NODE_H);
          else end = at;
        });
        var lit = view === 'reader' && states[route.ends[0]] === 'read' && states[route.ends[1]] === 'read';
        var g = svg('g', { class: 'edge-g' + (lit ? ' is-lit' : '') }, svgRoot);
        svg('path', { class: 'edge', d: d }, g);
        // 화살촉: 선이 어느 장에서 어느 장으로 가는지 보인다.
        svg('path', { class: 'head', d: 'M' + (end.cx - 5) + ' ' + (end.y - ARROW) + 'h10L' + end.cx + ' ' + (end.y - 1) + 'Z' }, g);
        edgeEls.push({ ends: route.ends, el: g });
      });
      shown.forEach(function (p) {
        var at = geometry.pos[p.id];
        var state = stateOf(states, p);
        var link = svg('a', { href: Book.pageUrl(p) }, svgRoot);
        var g = svg('g', { class: 'node s-' + state + (outer[p.id] ? ' is-outer' : ''), 'data-id': p.id, transform: 'translate(' + at.x + ',' + at.y + ')' }, link);
        svg('title', {}, g).textContent = p.title + ' (' + labelOf(state) + ')';
        svg('rect', { width: NODE_W, height: NODE_H, rx: 12 }, g);
        svg('text', { class: 'node-part', x: 14, y: 21 }, g).textContent = outer[p.id]
          ? TEXT.earlier(courseTitle(courseOf(p))) : (partTitle[p.part] || '');
        var label = p.title.split(':')[0];
        svg('text', { class: 'node-title', x: 14, y: 40, 'data-label': label }, g).textContent = label;
        if (p.supplements.length) {
          svg('text', { class: 'node-part node-supp', x: NODE_W - 12, y: 21, 'text-anchor': 'end' }, g)
            .textContent = TEXT.supplements(p.supplements.length);
        }
        nodeEls[p.id] = g;
        // 처음 누르면 고르고, 고른 장을 한 번 더 누르면 그 장으로 간다.
        link.addEventListener('click', function (event) {
          if (selected === p.id) return;
          event.preventDefault();
          select(p.id);
        });
        link.addEventListener('mouseenter', function () { hovered = p.id; applyFocus(); });
        link.addEventListener('mouseleave', function () { hovered = null; applyFocus(); });
      });
      shown.forEach(function (p) { fitNode(nodeEls[p.id]); });
      applyFocus();
    }

    function courseTitle(id) {
      var c = courses.filter(function (x) { return x.id === id; })[0];
      return c ? c.title : '';
    }

    function drawCourseSwitch() {
      courseHost.textContent = '';
      courses.map(function (c) { return [c.id, c.title]; }).concat([['all', TEXT.all]]).forEach(function (item) {
        var b = h('button', { type: 'button', 'data-course': item[0], 'aria-pressed': String(item[0] === course), text: item[1] });
        b.addEventListener('click', function () {
          if (item[0] === course) return;
          setCourse(item[0]);
          selected = null;
          draw();
        });
        courseHost.appendChild(b);
      });
    }

    function initialZoom() {
      // 처음에는 전체가 보이게 줄이되, 글자를 읽을 수 있는 크기 아래로는 줄이지 않는다.
      return Math.max(ZOOM_READABLE, Math.min(1, (mapHost.clientWidth - 26) / geometry.width));
    }

    function setCourse(id) {
      course = id;
      Book.store.set('map.course', course);
      prepare();
      zoom = initialZoom();
      drawMap(Book.readerStates(index));
      centerMap();
      drawCourseSwitch();
      drawRoute(Book.readerStates(index));
    }

    function drawLegend(states) {
      legendHost.textContent = '';
      var order = view === 'reader' ? READER_ORDER : AUTHOR_ORDER;
      var counts = {};
      index.pages.forEach(function (p) {
        var s = stateOf(states, p);
        counts[s] = (counts[s] || 0) + 1;
      });
      order.forEach(function (s) {
        legendHost.appendChild(h('li', {}, [
          h('span', { class: 'swatch s-' + s }),
          h('span', { text: labelOf(s) + ' ' + (counts[s] || 0) })
        ]));
      });
      var written = index.pages.filter(function (p) { return p.status !== 'planned'; });
      if (view === 'reader') {
        var read = written.filter(function (p) { return states[p.id] === 'read'; }).length;
        summaryHost.textContent = TEXT.readerSummary(written.length, read, index.pages.length);
      } else {
        summaryHost.textContent = TEXT.authorSummary(written.length, index.pages.length);
      }
    }

    function routeItem(page, states) {
      var state = stateOf(states, page);
      return h('li', page.kind === 'supplement' ? { class: 'is-supplement' } : {}, [
        h('a', { class: 'route-item', href: Book.pageUrl(page) }, [
          h('span', { class: 'swatch s-' + state }),
          h('span', {}, [
            h('span', { class: 'route-title', text: (page.kind === 'supplement' ? TEXT.supplement : '') + page.title }),
            h('span', { class: 'route-q', text: page.summary })
          ]),
          h('span', { class: 'route-state', text: labelOf(state) })
        ])
      ]);
    }

    function drawRoute(states) {
      routeHost.textContent = '';
      if (course !== 'all') {
        routeHost.appendChild(h('p', { class: 'route-empty', text: TEXT.onlyCourse(courseTitle(course)) }));
      }
      index.parts.forEach(function (part) {
        var own = chapters.filter(function (p) {
          return p.part === part.id && (course === 'all' || courseOf(p) === course);
        });
        // 과정을 골랐을 때는 그 과정에 장이 없는 영역을 숨긴다.
        if (!own.length && course !== 'all') return;
        var section = h('section', { class: 'route-part' + (own.length ? '' : ' is-empty') }, [
          h('h3', {}, [h('span', { text: part.title }), h('span', { class: 'level', text: part.level })]),
          h('p', { text: part.summary })
        ]);
        if (own.length) {
          var list = h('ul', { class: 'route-list' });
          own.forEach(function (p) {
            list.appendChild(routeItem(p, states));
            p.supplements.forEach(function (id) { list.appendChild(routeItem(byId[id], states)); });
          });
          section.appendChild(list);
        } else {
          section.appendChild(h('p', { class: 'route-empty', text: TEXT.emptyPart }));
        }
        routeHost.appendChild(section);
      });
    }

    function centerMap() {
      // 지도가 화면보다 넓으면 뿌리가 보이도록 가운데에서 시작한다.
      mapHost.scrollLeft = (mapHost.scrollWidth - mapHost.clientWidth) / 2;
    }

    function draw() {
      var states = Book.readerStates(index);
      if (!zoom) zoom = initialZoom();
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)); });
      drawCourseSwitch();
      drawMap(states);
      centerMap();
      drawInfo(states);
      drawLegend(states);
      drawRoute(states);
    }

    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        view = b.getAttribute('data-view');
        Book.store.set('map.view', view);
        draw();
      });
    });

    document.querySelectorAll('.map-zoom button').forEach(function (b) {
      b.addEventListener('click', function () {
        var kind = b.getAttribute('data-zoom');
        var fit = (mapHost.clientWidth - 26) / geometry.width;
        if (kind === 'in') zoom = zoom * 1.25;
        else if (kind === 'out') zoom = zoom / 1.25;
        else if (kind === 'fit') zoom = fit;
        else zoom = 1;
        zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom));
        Book.store.set('map.zoom', zoom);
        applyZoom();
        centerMap();
      });
    });
    draw();
    if (document.fonts) {
      document.fonts.ready.then(function () {
        Object.keys(nodeEls).forEach(function (id) { fitNode(nodeEls[id]); });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    Book.loadIndex().then(render).catch(function (err) {
      document.getElementById('map-summary').textContent = TEXT.failed;
      console.error(err);
    });
  });
})();
