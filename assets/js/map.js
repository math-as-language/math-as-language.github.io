/* 장 사이의 화살표를 그리고, 같은 장을 아래 목록에서도 보여 준다. */
(function () {
  'use strict';

  var TEXT = {
    ko: {
      all: '전체', recent: '마지막으로 펼친 장 보기', noRecent: '아직 펼친 장이 없습니다.',
      mapLabel: '장 사이의 관계. 방향키로 옮기고 Enter로 장을 엽니다.',
      mouseHelp: '끌어서 옮기고 Ctrl 또는 ⌘와 휠로 확대합니다. 점선 칸의 화살표는 장에 마우스를 올리거나 키보드로 옮길 때 보입니다.',
      touchHelp: '두 손가락으로 지도를 옮기거나 확대합니다.',
      previous: '먼저 읽으면 좋은 장', following: '이 장이 여는 장', supplement: '보충',
      readerSummary: function (written, read) { return '지금 읽을 수 있는 글 ' + written + '편 가운데 ' + read + '편을 읽었습니다.'; },
      authorSummary: function (written, total) { return '계획한 글 ' + total + '편 가운데 ' + written + '편을 썼습니다.'; },
      onlyCourse: function (course) { return course + '의 장입니다. 모든 장은 위에서 ‘전체’를 눌러 보세요.'; },
      noSubject: '고르지 않음',
      subjectName: function (group, subject) { return group + ' ' + subject; },
      subjectNote: function (name) { return name + '의 내용이 조금이라도 든 장을 모두 보입니다. 한 장에 다른 내용이 함께 있을 수도 있습니다.'; },
      planNote: function (name) { return name + ' 과목의 장 목록입니다. 아직 쓰지 않은 장까지 모두 보입니다.'; },
      onlySubject: function (name) { return name + '의 장입니다. 모든 장은 위에서 ‘전체’를 눌러 보세요.'; },
      emptyPart: '아직 지도에 올리지 않은 영역입니다.', failed: '지도를 불러오지 못했습니다.'
    },
    en: {
      all: 'All', recent: 'Show last opened chapter', noRecent: 'You have not opened a chapter yet.',
      mapLabel: 'Chapter connections. Use the arrow keys to move and Enter to open a chapter.',
      mouseHelp: 'Drag to pan. Use Ctrl or ⌘ with the wheel to zoom. Arrows from the dashed boxes appear when you point to a chapter or move to it with the keyboard.',
      touchHelp: 'Use two fingers to move or zoom the map.',
      previous: 'Good to read first', following: 'Chapters this one opens', supplement: 'Supplement',
      readerSummary: function (written, read) { return 'You have read ' + read + ' of the ' + written + ' pages ready to read.'; },
      authorSummary: function (written, total) { return written + ' of the ' + total + ' planned pages have been written.'; },
      onlyCourse: function (course) { return 'Showing ' + course.toLowerCase() + ' chapters. Choose “All” to see every chapter.'; },
      noSubject: 'None',
      subjectName: function (group, subject) { return subject + ' (' + group + ')'; },
      subjectNote: function (name) { return 'Showing every chapter that teaches something from ' + name + '. A chapter may teach other things too.'; },
      onlySubject: function (name) { return 'Showing the chapters for ' + name + '. Choose “All” to see every chapter.'; },
      emptyPart: 'No chapters in this area are on the map yet.', failed: 'Could not load the map.'
    }
  }[Book.lang];
  var h = Book.h;
  var nodes = Book.mapNodes;
  var SVG = 'http://www.w3.org/2000/svg';
  var NODE_W = 206, NODE_H = 88, ROW_GAP = 44, PAD = 24, BAND_GAP = 52, MIN_ROW = 5;
  var MIN_ZOOM = 0.04, MAX_ZOOM = 1.8;
  var READER_STATES = Object.keys(Book.readerLabel);
  var WRITING_STATES = Object.keys(Book.statusLabel);

  function svg(tag, attrs, parent) {
    var el = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
    if (parent) parent.appendChild(el);
    return el;
  }

  function reachable(start, neighbors) {
    var queue = Array.from(start);
    var seen = new Set(queue);
    for (var i = 0; i < queue.length; i++) {
      (neighbors.get(queue[i]) || []).forEach(function (id) {
        if (!seen.has(id)) {
          queue.push(id);
          seen.add(id);
        }
      });
    }
    return seen;
  }

  function graphEdges(prerequisites) {
    var ancestors = new Map();
    prerequisites.forEach(function (_, id) { ancestors.set(id, reachable([id], prerequisites)); });
    var edges = [];
    prerequisites.forEach(function (before, after) {
      before.forEach(function (id) {
        // 다른 선행 장을 거쳐 갈 수 있는 화살표는 출발 장을 살필 때만 보여 준다.
        var shortcut = before.some(function (other) { return other !== id && ancestors.get(other).has(id); });
        edges.push({ from: id, to: after, shortcut: shortcut });
      });
    });
    return edges;
  }

  function widestRow(pages, depths, except) {
    var counts = new Map();
    pages.forEach(function (page) {
      var row = depths.get(page.id);
      if (row !== except) counts.set(row, (counts.get(row) || 0) + 1);
    });
    return Math.max.apply(null, [MIN_ROW].concat(Array.from(counts.values())));
  }

  /* 선행 장이 없는 맨 윗줄이 아래 줄들보다 길면, 가장 긴 아래 줄의 폭으로 여러 줄에 나눠 놓는다.
     이 줄의 장끼리는 화살표가 없어서, 나눠도 화살표가 위로 거슬러 가지 않는다. */
  function wrapSources(pages, depths, start) {
    var sources = pages.filter(function (page) { return depths.get(page.id) === start; });
    var parts = Math.ceil(sources.length / widestRow(pages, depths, start));
    if (parts < 2) return;
    pages.forEach(function (page) {
      if (depths.get(page.id) !== start) depths.set(page.id, depths.get(page.id) + parts - 1);
    });
    sources.sort(function (a, b) { return a.order - b.order; });
    sources.forEach(function (page, i) { depths.set(page.id, start + Math.floor(i * parts / sources.length)); });
  }

  /* 과정 보기에서 앞 과정의 장(점선 칸)은 맨 위에 차례대로 모으고, 가장 긴 아래 줄의 폭으로 여러 줄에 나눠 놓는다.
     이 칸에서 나가는 화살표는 장을 살필 때만 보이므로, 아래 줄의 깊이와 자리를 정하는 데 쓰지 않는다. */
  function shelve(upper, lower, depths, start) {
    var parts = Math.ceil(upper.length / widestRow(lower, depths));
    lower.forEach(function (page) { depths.set(page.id, depths.get(page.id) + parts); });
    upper.sort(function (a, b) { return a.order - b.order; });
    upper.forEach(function (page, i) { depths.set(page.id, start + Math.floor(i * parts / upper.length)); });
  }

  function layout(groups, prerequisites, edges, shelf) {
    var depths = new Map();
    var rows = [];
    var headings = [];
    var y = PAD;
    groups.forEach(function (group) {
      var start = rows.length;
      var lower = group.pages.filter(function (page) { return !shelf.has(page.id); });
      var upper = group.pages.filter(function (page) { return shelf.has(page.id); });
      var ids = new Set(lower.map(function (page) { return page.id; }));
      function depth(id) {
        if (!depths.has(id)) {
          depths.set(id, start);
          var before = prerequisites.get(id).filter(function (dep) { return ids.has(dep); });
          if (before.length) depths.set(id, Math.max.apply(null, before.map(depth)) + 1);
        }
        return depths.get(id);
      }
      lower.forEach(function (page) { depth(page.id); });
      wrapSources(lower, depths, start);
      if (upper.length) shelve(upper, lower, depths, start);
      var end = Math.max.apply(null, group.pages.map(function (page) { return depths.get(page.id); }));
      if (group.title) {
        headings.push({ title: group.title, y: y - PAD });
        y += BAND_GAP;
      }
      for (var i = start; i <= end; i++) {
        rows.push({ y: y, items: [] });
        y += NODE_H + ROW_GAP;
      }
    });

    var positions = new Map();
    function add(id, row, width, order) {
      var item = { y: rows[row].y, width: width, order: order, from: [] };
      rows[row].items.push(item);
      positions.set(id, item);
      return item;
    }
    groups.forEach(function (group) {
      group.pages.forEach(function (page) { add(page.id, depths.get(page.id), NODE_W, page.order); });
    });
    var routes = edges.map(function (edge) {
      var source = edge.from, target = edge.to;
      var chain = [positions.get(source)];
      var quiet = shelf.has(source);
      // 여러 줄을 건너는 화살표는 장 사이의 좁은 자리를 지난다. 점선 칸에서 나가는 화살표는 살필 때만 보이므로 좁은 자리 없이 한 번에 잇는다.
      if (!quiet) {
        for (var row = depths.get(source) + 1; row < depths.get(target); row++) {
          var via = add(source + '>' + target + '@' + row, row, 7, positions.get(target).order);
          via.from.push(chain[chain.length - 1]);
          chain.push(via);
        }
        positions.get(target).from.push(chain[chain.length - 1]);
      }
      chain.push(positions.get(target));
      return { from: source, to: target, shortcut: edge.shortcut, quiet: quiet, chain: chain };
    });

    function gap(a, b) { return a.width === NODE_W && b.width === NODE_W ? 20 : 5; }
    var width = Math.max.apply(null, rows.map(function (row) {
      return row.items.reduce(function (sum, item, i) {
        return sum + item.width + (i ? gap(row.items[i - 1], item) : 0);
      }, 2 * PAD);
    }));
    rows.forEach(function (row) {
      // 선행 장이 없는 칸은 차례대로 붙여 놓았을 때의 자리를 기준으로 삼아, 윗줄에서 내려오는 화살표가 칸 사이로 지나게 한다.
      var roots = row.items.filter(function (item) { return !item.from.length; });
      roots.sort(function (a, b) { return a.order - b.order; });
      var left = (width - roots.length * (NODE_W + 20) + 20) / 2;
      roots.forEach(function (item, i) { item.anchor = left + i * (NODE_W + 20) + NODE_W / 2; });
      row.items.forEach(function (item) {
        if (item.from.length) item.anchor = item.from.reduce(function (sum, parent) { return sum + parent.cx; }, 0) / item.from.length;
      });
      row.items.sort(function (a, b) { return a.anchor - b.anchor || a.order - b.order; });
      var rowWidth = row.items.reduce(function (sum, item, i) {
        return sum + item.width + (i ? gap(row.items[i - 1], item) : 0);
      }, 0);
      var x = (width - rowWidth) / 2;
      row.items.forEach(function (item, i) {
        if (i) x += gap(row.items[i - 1], item);
        item.x = x;
        item.cx = x + item.width / 2;
        x += item.width;
      });
    });
    return { positions: positions, routes: routes, headings: headings, width: width, height: y - ROW_GAP + PAD };
  }

  function drawEdges(graph, stage) {
    var layer = svg('svg', { class: 'map-edges', width: graph.width, height: graph.height, 'aria-hidden': 'true' }, stage);
    var markers = svg('defs', {}, layer);
    ['normal', 'before', 'after'].forEach(function (kind) {
      var marker = svg('marker', {
        id: 'map-arrow-' + kind, viewBox: '0 0 8 8', refX: 7, refY: 4,
        markerWidth: 7, markerHeight: 7, markerUnits: 'userSpaceOnUse', orient: 'auto', class: 'map-arrow-' + kind
      }, markers);
      svg('path', { d: 'M1 1l5 3-5 3' }, marker);
    });
    graph.headings.forEach(function (heading, i) {
      if (i) svg('path', { class: 'map-band-rule', d: 'M0 ' + heading.y + 'H' + graph.width }, layer);
    });
    var lines = svg('g', { class: 'map-lines' }, layer);
    var highlighted = svg('g', {}, layer);
    return graph.routes.map(function (route) {
      var first = route.chain[0];
      var path = 'M' + first.cx + ' ' + (first.y + NODE_H);
      for (var i = 1; i < route.chain.length; i++) {
        var previous = route.chain[i - 1], step = route.chain[i];
        var last = i === route.chain.length - 1;
        var fromY = previous.y + NODE_H;
        var toY = step.y - (last ? 2 : 0);
        var bend = (toY - fromY) / 2;
        path += 'C' + previous.cx + ' ' + (fromY + bend) + ' ' + step.cx + ' ' + (toY - bend) + ' ' + step.cx + ' ' + toY;
        if (!last) path += 'V' + (step.y + NODE_H);
      }
      if (!route.shortcut && !route.quiet) svg('path', { class: 'map-edge', d: path, 'marker-end': 'url(#map-arrow-normal)' }, lines);
      return { from: route.from, to: route.to, shortcut: route.shortcut, lit: svg('path', { d: path, hidden: '' }, highlighted) };
    });
  }

  function mapViewport(view, stage, art, labels) {
    var zoom = 1, width = 0, height = 0, viewId = '';
    var padX = 0, padY = 0;
    var place = { x: 0, y: 0 };
    var opened = null; // 연 뒤 독자가 아직 움직이지 않은 지도의 첫 장과 배율. 움직이면 null이다.
    var drag = null, pinch = null, suppressClick = false, wheelTimer = 0;

    function point(event) {
      var rect = view.getBoundingClientRect();
      return { x: event.clientX - rect.left - view.clientLeft, y: event.clientY - rect.top - view.clientTop };
    }
    function viewCenter() { return { x: view.clientWidth / 2, y: view.clientHeight / 2 }; }

    function redraw() {
      padX = view.clientWidth / 2;
      padY = view.clientHeight / 2;
      stage.style.width = Math.ceil(width * zoom + 2 * padX) + 'px';
      stage.style.height = Math.ceil(height * zoom + 2 * padY) + 'px';
      art.style.left = padX + 'px';
      art.style.top = padY + 'px';
      art.style.transform = 'scale(' + zoom + ')';
      labels.forEach(function (item) {
        item.element.style.cssText = 'left:' + padX + 'px;top:' + (padY + item.y * zoom) + 'px;width:' + width * zoom + 'px';
      });
    }

    function keepPlace() { place = { x: view.scrollLeft, y: view.scrollTop }; }
    function putAt(x, y) {
      view.scrollTo(x, y);
      keepPlace();
    }
    function moveTo(x, y) {
      opened = null;
      putAt(x, y);
    }

    function showFirst() {
      var first = opened.first;
      zoom = opened.zoom || Math.max(0.86, Math.min(1, view.clientWidth / width));
      redraw();
      // 첫 장이 든 줄이 창에 다 들어가면 가운데에, 더 길면 첫 장부터 보인다.
      var left = Math.min(width * zoom / 2, padX + first.x * zoom - PAD);
      // 첫 장 위에 점선 칸이 있으면, 첫 장이 화면 위쪽 3분의 1에 오도록 내려서 보인다. 지도의 아래 끝보다 더 내리지 않는다.
      var top = Math.min(first.y * zoom - view.clientHeight / 3, height * zoom - view.clientHeight);
      putAt(left, padY + Math.max(0, top));
    }

    function zoomAt(value, from, to) {
      var worldX = (view.scrollLeft + from.x - padX) / zoom;
      var worldY = (view.scrollTop + from.y - padY) / zoom;
      zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
      redraw();
      moveTo(padX + worldX * zoom - to.x, padY + worldY * zoom - to.y);
    }

    function rememberZoom() { Book.store.set('map.zoom', { view: viewId, zoom: zoom }); }

    view.addEventListener('wheel', function (event) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      var at = point(event);
      var delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.clientHeight : 1);
      zoomAt(zoom * Math.exp(-delta * 0.008), at, at);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(rememberZoom, 150);
    }, { passive: false });

    view.addEventListener('pointerdown', function (event) {
      suppressClick = false;
      if (event.pointerType === 'touch' || event.button !== 0 || !event.isPrimary) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: view.scrollLeft, top: view.scrollTop };
    });
    view.addEventListener('pointermove', function (event) {
      if (!drag || event.pointerId !== drag.id) return;
      var dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!suppressClick && Math.hypot(dx, dy) < 5) return;
      if (!suppressClick) {
        suppressClick = true;
        view.classList.add('is-moving');
        view.setPointerCapture(drag.id);
      }
      moveTo(drag.left - dx, drag.top - dy);
    });
    function finishDrag(event) {
      if (drag && event.pointerId === drag.id) {
        drag = null;
        view.classList.remove('is-moving');
      }
    }
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    view.addEventListener('click', function (event) {
      if (suppressClick && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);

    function fingers(event) {
      var a = point(event.touches[0]), b = point(event.touches[1]);
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    }
    view.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 2) return;
      event.preventDefault();
      pinch = fingers(event);
      view.classList.add('is-moving');
    }, { passive: false });
    view.addEventListener('touchmove', function (event) {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      var next = fingers(event);
      zoomAt(zoom * next.span / pinch.span, pinch, next);
      pinch = next;
    }, { passive: false });
    function finishPinch() {
      if (pinch) rememberZoom();
      pinch = null;
      view.classList.remove('is-moving');
    }
    view.addEventListener('touchend', finishPinch);
    view.addEventListener('touchcancel', finishPinch);

    // 키보드로 장을 옮기면 브라우저가 지도를 움직인다. 창 크기가 바뀌고 아직 다시 그리지 않았으면 브라우저가 줄인 자리이므로 적지 않는다.
    view.addEventListener('scroll', function () {
      var resized = padX !== view.clientWidth / 2 || padY !== view.clientHeight / 2;
      if (resized || Math.hypot(view.scrollLeft - place.x, view.scrollTop - place.y) < 1) return;
      opened = null;
      keepPlace();
    }, { passive: true });
    new ResizeObserver(function () {
      if (opened) {
        showFirst();
      } else {
        // 지도 가운데에 있던 자리를 창 크기가 바뀐 뒤에도 가운데에 둔다. 창이 넓어지면 브라우저가 이보다 먼저 스크롤 자리를 줄이므로 적어 둔 자리를 쓴다.
        var x = place.x, y = place.y;
        redraw();
        putAt(x, y);
      }
      // 키보드로 옮겨 간 장은 창이 좁아져도 보이게 한다. scrollIntoView는 페이지까지 움직이므로 지도만 옮긴다.
      var focused = view.querySelector(':focus-visible');
      if (focused) {
        var box = focused.getBoundingClientRect(), edge = view.getBoundingClientRect();
        view.scrollBy(
          Math.max(0, box.right + 8 - edge.right) + Math.min(0, box.left - 8 - edge.left),
          Math.max(0, box.bottom + 8 - edge.bottom) + Math.min(0, box.top - 8 - edge.top)
        );
      }
    }).observe(view);

    return {
      load: function (graph, first, id, restoreZoom) {
        width = graph.width;
        height = graph.height;
        viewId = id;
        // 다른 보기에서 정한 크기는 쓰지 않는다.
        var saved = restoreZoom && Book.store.get('map.zoom', null);
        var usable = saved && saved.view === id && saved.zoom >= MIN_ZOOM && saved.zoom <= MAX_ZOOM;
        opened = { first: first, zoom: usable ? saved.zoom : 0 };
        showFirst();
      },
      center: function (node) {
        zoom = Math.max(0.9, zoom);
        redraw();
        moveTo(node.cx * zoom, (node.y + NODE_H / 2) * zoom);
      },
      zoom: function (action) {
        var at = viewCenter();
        if (action === 'fit') {
          zoom = Math.max(MIN_ZOOM, Math.min(1, (view.clientWidth - 16) / width, (view.clientHeight - 16) / height));
          redraw();
          moveTo(width * zoom / 2, height * zoom / 2);
        } else {
          zoomAt(action === 'reset' ? 1 : zoom * (action === 'in' ? 1.25 : 0.8), at, at);
        }
        rememberZoom();
      }
    };
  }

  function render(index, subjectGroups) {
    var data = nodes.catalog(index);
    var states = Book.readerStates(index);
    var chapterIds = new Set(data.chapters.map(function (page) { return page.id; }));
    var view = document.getElementById('map');
    var stage = h('div', { class: 'map-stage' });
    var art = h('div', { class: 'map-art' });
    stage.appendChild(art);
    view.appendChild(stage);
    view.setAttribute('aria-label', TEXT.mapLabel);
    var labels = [];
    var viewport = mapViewport(view, stage, art, labels);
    var popup = nodes.popup(data);
    var courseHost = document.getElementById('course-switch');
    var subjectSelect = document.getElementById('subject-select');
    var subjectNote = document.getElementById('map-subject-note');
    var legend = document.getElementById('map-legend');
    var summary = document.getElementById('map-summary');
    var route = document.getElementById('route');
    var mapViews = document.querySelectorAll('.map-tools [data-view]');
    var recent = Book.getProgress().current;
    var recentButton = document.getElementById('map-recent');
    var mode = Book.store.get('map.view', 'reader') === 'author' ? 'author' : 'reader';
    var first = data.chapters.find(function (page) { return page.id === recent; }) ||
      data.chapters.find(function (page) { return states[page.id] === 'open'; }) || data.chapters[0];
    // 장이 하나도 없는 과정은 단추를 만들지 않는다(과정을 장보다 먼저 더한 경우).
    var courses = data.courses.filter(function (entry) {
      return data.chapters.some(function (page) { return data.courseOf(page).id === entry.id; });
    });
    function isCourse(id) { return id === 'all' || courses.some(function (entry) { return entry.id === id; }); }
    var course = Book.store.get('map.course', '');
    if (!isCourse(course)) course = data.courseOf(first).id;
    // 과정 대신 고른 학년이나 과목의 id. 고르지 않았으면 ''이고, 그때 course를 보인다.
    var subject = '';
    var subjects = new Map();

    var graph, edges, entryId;
    var links = new Map(), arrowsTo = new Map();
    var hovered = null, focused = null, located = null, dismissed = null, byPointer = false;
    var hoverTimer = 0;

    function stateOf(page) { return mode === 'author' ? page.status : states[page.id]; }
    function inView(page) {
      return subject ? subjects.get(subject).chapters.has(page.id) : course === 'all' || data.courseOf(page).id === course;
    }

    function targetAtHash() {
      try {
        var id = decodeURIComponent(location.hash.slice(1));
        return chapterIds.has(id) ? id : null;
      } catch (_) {
        return null;
      }
    }

    function chapterNames(ids) {
      return ids.map(function (id) {
        return (data.numbers.get(id) ? data.numbers.get(id) + ' ' : '') + data.byId.get(id).title;
      }).join(', ');
    }

    function relationships(page) {
      var next = data.following.get(page.id) || [];
      return [page.requires_pages.length ? TEXT.previous + ' · ' + chapterNames(page.requires_pages) : '',
        next.length ? TEXT.following + ' · ' + chapterNames(next) : ''].filter(Boolean).join('. ');
    }

    function showPaths(id) {
      var before = id ? reachable([id], arrowsTo) : new Set();
      var direct = new Set(id ? data.following.get(id) : []);
      art.classList.toggle('has-path', Boolean(id));
      links.forEach(function (link, chapter) {
        link.classList.toggle('is-preview', chapter === id);
        link.classList.toggle('is-before', chapter !== id && before.has(chapter));
        link.classList.toggle('is-after', direct.has(chapter));
      });
      edges.forEach(function (edge) {
        var kind = edge.from === id ? 'after'
          : !edge.shortcut && before.has(edge.from) && before.has(edge.to) ? 'before' : '';
        edge.lit.toggleAttribute('hidden', !kind);
        if (kind) {
          edge.lit.setAttribute('class', 'map-edge map-path-' + kind);
          edge.lit.setAttribute('marker-end', 'url(#map-arrow-' + kind + ')');
        }
      });
    }

    function previewId() { return byPointer ? hovered || focused : focused || hovered; }
    function refreshPreview() {
      var id = previewId();
      if (id === dismissed) id = null;
      showPaths(id || located);
      if (id) popup.show(links.get(id), data.byId.get(id), view);
      else popup.hide();
    }

    function clearPreview() {
      clearTimeout(hoverTimer);
      hovered = focused = dismissed = null;
      popup.hide();
    }

    function setEntry(id) {
      if (links.has(entryId)) links.get(entryId).tabIndex = -1;
      entryId = id;
      links.get(id).tabIndex = 0;
    }

    function setLocation(id) {
      if (links.has(located)) links.get(located).removeAttribute('aria-current');
      located = id;
      if (links.has(id)) {
        links.get(id).setAttribute('aria-current', 'location');
        setEntry(id);
        viewport.center(graph.positions.get(id));
      }
      refreshPreview();
    }

    function drawGraph(target, restoreZoom) {
      clearPreview();
      located = null;
      art.replaceChildren();
      labels.splice(0).forEach(function (item) { item.element.remove(); });
      links.clear();
      arrowsTo.clear();

      var whole = !subject && course === 'all';
      var own = data.chapters.filter(inView);
      var ownIds = new Set(own.map(function (page) { return page.id; }));
      var visible = new Set(ownIds);
      own.forEach(function (page) {
        page.requires_pages.forEach(function (id) { if (chapterIds.has(id)) visible.add(id); });
      });
      var shown = data.chapters.filter(function (page) { return visible.has(page.id); });
      var before = new Map(shown.map(function (page) {
        return [page.id, ownIds.has(page.id) ? page.requires_pages.filter(function (id) { return visible.has(id); }) : []];
      }));
      var groups = whole ? courses.map(function (entry) {
        return { title: entry.title, pages: shown.filter(function (page) { return data.courseOf(page).id === entry.id; }) };
      }) : [{ pages: shown }];
      var shelf = new Set(whole ? [] : shown.filter(function (page) {
        return !ownIds.has(page.id);
      }).map(function (page) { return page.id; }));
      graph = layout(groups, before, graphEdges(before), shelf);
      art.style.width = graph.width + 'px';
      art.style.height = graph.height + 'px';
      edges = drawEdges(graph, art);
      graph.headings.forEach(function (heading) {
        var element = h('div', { class: 'map-band-label', 'aria-hidden': 'true' }, [h('span', { text: heading.title })]);
        stage.appendChild(element);
        labels.push({ element: element, y: heading.y });
      });
      shown.forEach(function (page) {
        var pos = graph.positions.get(page.id);
        var link = nodes.chapterLink(data, page, stateOf(page), relationships(page));
        link.tabIndex = -1;
        link.style.cssText = 'left:' + pos.x + 'px;top:' + pos.y + 'px;width:' + NODE_W + 'px;height:' + NODE_H + 'px';
        link.classList.toggle('is-earlier', !ownIds.has(page.id));
        art.appendChild(link);
        links.set(page.id, link);
        arrowsTo.set(page.id, []);
      });
      edges.forEach(function (edge) {
        if (!edge.shortcut) arrowsTo.get(edge.to).push(edge.from);
      });
      var start = own[0].id;
      setEntry(start);
      viewport.load(graph, graph.positions.get(start), subject || course, restoreZoom);
      if (target) setLocation(target);
    }

    function drawLegend() {
      legend.replaceChildren.apply(legend, (mode === 'reader' ? READER_STATES : WRITING_STATES).map(function (state) {
        return h('li', {}, [Book.statusMark(state), h('span', { text: nodes.stateLabel(state) })]);
      }));
      var written = index.pages.filter(function (page) { return page.status !== 'planned'; });
      summary.textContent = mode === 'reader' ? TEXT.readerSummary(written.length, written.filter(function (page) {
        return states[page.id] === 'read';
      }).length) : TEXT.authorSummary(written.length, index.pages.length);
    }

    function routeItem(page) {
      var state = stateOf(page), supplement = page.kind === 'supplement';
      return h('li', supplement ? { class: 'is-supplement' } : {}, [
        h(page.path ? 'a' : 'div', page.path ? { class: 'route-item', href: Book.pageUrl(page) } : { class: 'route-item' }, [
          Book.statusMark(state),
          h('span', {}, [
            h('span', { class: 'route-title', text: (supplement ? TEXT.supplement + ' · ' : data.numbers.get(page.id) ? data.numbers.get(page.id) + ' · ' : '') + page.title }),
            h('span', { class: 'route-q', text: page.summary }),
            h('span', { class: 'visually-hidden', text: relationships(page) })
          ]),
          h('span', { class: 'route-state', text: nodes.stateLabel(state) })
        ])
      ]);
    }

    function drawRoute() {
      route.replaceChildren();
      var whole = !subject && course === 'all';
      if (!whole) {
        route.appendChild(h('p', { class: 'route-filter', text: subject ? TEXT.onlySubject(subjects.get(subject).name)
          : TEXT.onlyCourse(data.courses.find(function (entry) { return entry.id === course; }).title) }));
      }
      index.parts.forEach(function (part) {
        var own = data.chapters.filter(function (page) { return page.part === part.id && inView(page); });
        if (!own.length && !whole) return;
        var section = h('section', { class: 'route-part' }, [
          h('h3', {}, [h('span', { text: part.title }), h('span', { class: 'level', text: part.level })]),
          h('p', { text: part.summary })
        ]);
        if (own.length) {
          var list = h('ul', { class: 'route-list' });
          own.forEach(function (page) {
            list.appendChild(routeItem(page));
            page.supplements.forEach(function (id) { list.appendChild(routeItem(data.byId.get(id))); });
          });
          section.appendChild(list);
        } else {
          section.appendChild(h('p', { class: 'route-empty', text: TEXT.emptyPart }));
        }
        route.appendChild(section);
      });
    }

    function drawControls() {
      courseHost.querySelectorAll('button').forEach(function (button) {
        button.setAttribute('aria-pressed', String(!subject && button.dataset.course === course));
      });
      subjectSelect.value = subject;
      subjectSelect.classList.toggle('is-chosen', Boolean(subject));
      subjectNote.textContent = subject && (subjects.get(subject).plan ? TEXT.planNote : TEXT.subjectNote)(subjects.get(subject).name);
      mapViews.forEach(function (button) { button.setAttribute('aria-pressed', String(mode === button.dataset.view)); });
    }

    function show(nextSubject, nextCourse, target, restoreZoom) {
      subject = nextSubject;
      course = nextCourse;
      drawGraph(target, restoreZoom);
      drawControls();
      drawRoute();
    }

    function remember() {
      Book.store.set('map.subject', subject);
      Book.store.set('map.course', course);
    }

    /* 고른 것을 주소에 적고 보인다. 이 브라우저에도 남긴다. */
    function choose(nextSubject, nextCourse, replace) {
      var address = location.pathname + (nextSubject && '?course=' + nextSubject);
      history[replace ? 'replaceState' : 'pushState']({ course: nextCourse }, '', address);
      followAddress(false);
      remember();
    }

    function askedSubject() { return new URLSearchParams(location.search).get('course') || ''; }

    /* 주소가 가리키는 것을 보인다. 장의 주소(#similarity)는 그 장이 주소의 과목에 있으면 그 과목에서, 없으면 그 장이 속한 과정에서 연다. */
    function followAddress(opening) {
      var target = targetAtHash();
      var nextSubject = subjects.has(askedSubject()) ? askedSubject() : '';
      var nextCourse = history.state && isCourse(history.state.course) ? history.state.course : course;
      if (target && !(nextSubject && subjects.get(nextSubject).chapters.has(target))) {
        nextSubject = '';
        nextCourse = data.courseOf(data.byId.get(target)).id;
      }
      if (nextSubject) Book.store.set('map.subject', nextSubject);
      if (opening || nextSubject !== subject || nextCourse !== course) {
        show(nextSubject, nextCourse, target, opening);
      } else {
        clearPreview();
        setLocation(target);
      }
      if (target) links.get(target).scrollIntoView({ block: 'nearest', inline: 'nearest' });
      history.replaceState({ course: course }, '');
      var otherEdition = document.querySelector('.lang-switch');
      otherEdition.search = location.search;
      otherEdition.hash = location.hash;
    }

    courses.map(function (entry) { return [entry.id, entry.title]; }).concat([['all', TEXT.all]]).forEach(function (item) {
      var button = h('button', { type: 'button', 'data-course': item[0], text: item[1] });
      button.addEventListener('click', function () {
        if (subject || item[0] !== course) choose('', item[0]);
      });
      courseHost.appendChild(button);
    });
    subjectSelect.appendChild(h('option', { value: '', text: TEXT.noSubject }));
    subjectGroups.forEach(function (group) {
      var list = h('optgroup', { label: group.title });
      group.subjects.forEach(function (entry) {
        if (!data.chapters.some(function (page) { return entry.chapters.has(page.id); })) return;
        subjects.set(entry.id, { name: group.plan ? entry.title : TEXT.subjectName(group.title, entry.title), plan: group.plan, chapters: entry.chapters });
        list.appendChild(h('option', { value: entry.id, text: entry.title }));
      });
      subjectSelect.appendChild(list);
    });
    subjectSelect.parentNode.hidden = !subjects.size;
    // 목록을 열지 않고 방향키로 훑으면 지나는 것마다 보인다. 이어서 훑은 것은 방문 기록 하나로 남겨, 뒤로 가기 한 번에 돌아간다.
    // 훑을 때는 키를 누른 바로 그때 값이 바뀐다. 열린 목록에서 고를 때는 나중에 바뀐다.
    var keyDown = false, stepped = false;
    ['keydown', 'keypress'].forEach(function (type) {
      subjectSelect.addEventListener(type, function () {
        keyDown = true;
        setTimeout(function () { keyDown = false; });
      });
    });
    subjectSelect.addEventListener('blur', function () { stepped = false; });
    subjectSelect.addEventListener('change', function () {
      choose(subjectSelect.value, course, keyDown && stepped);
      stepped = keyDown;
    });
    mapViews.forEach(function (button) {
      button.addEventListener('click', function () {
        mode = button.dataset.view;
        Book.store.set('map.view', mode);
        links.forEach(function (link, id) { nodes.setState(link, stateOf(data.byId.get(id))); });
        drawControls();
        drawLegend();
        drawRoute();
      });
    });
    document.querySelectorAll('.map-zoom button').forEach(function (button) {
      button.addEventListener('click', function () {
        clearPreview();
        refreshPreview();
        viewport.zoom(button.dataset.zoom);
      });
    });
    recentButton.textContent = TEXT.recent;
    recentButton.disabled = !chapterIds.has(recent);
    recentButton.hidden = false;
    if (recentButton.disabled) recentButton.title = TEXT.noRecent;
    recentButton.addEventListener('click', function () {
      if (location.hash !== '#' + recent) history.pushState(null, '', '#' + recent);
      followAddress(false);
    });
    document.getElementById('map-help').textContent = matchMedia('(pointer: coarse)').matches ? TEXT.touchHelp : TEXT.mouseHelp;
    document.getElementById('map-path-key').replaceChildren(
      h('li', {}, [h('span', { class: 'map-key-before', 'aria-hidden': 'true' }), h('span', { text: TEXT.previous })]),
      h('li', {}, [h('span', { class: 'map-key-after', 'aria-hidden': 'true' }), h('span', { text: TEXT.following })])
    );

    function fromNode(target) { return target instanceof Element ? target.closest('.map-node') : null; }
    function endHover() {
      clearTimeout(hoverTimer);
      // 장과 안내 창 사이의 작은 틈을 마우스로 건널 시간을 둔다.
      hoverTimer = setTimeout(function () {
        hovered = null;
        refreshPreview();
      }, 160);
    }
    view.addEventListener('pointerover', function (event) {
      var link = fromNode(event.target);
      if (!link || event.pointerType === 'touch' || view.classList.contains('is-moving') || link === fromNode(event.relatedTarget)) return;
      clearTimeout(hoverTimer);
      if (link.dataset.id !== hovered) dismissed = null;
      hovered = link.dataset.id;
      byPointer = true;
      refreshPreview();
    });
    // 페이지가 없는 장은 누르면 질문을 보인다. 휴대폰에서는 마우스를 올릴 수 없다.
    view.addEventListener('click', function (event) {
      var link = fromNode(event.target);
      if (!link || link.hasAttribute('href')) return;
      clearTimeout(hoverTimer);
      hovered = link.dataset.id;
      dismissed = null;
      byPointer = true;
      refreshPreview();
    });
    view.addEventListener('pointerout', function (event) {
      var link = fromNode(event.target);
      if (link && link !== fromNode(event.relatedTarget)) endHover();
    });
    view.addEventListener('pointermove', function () {
      if (hovered && view.classList.contains('is-moving')) {
        hovered = null;
        refreshPreview();
      }
    });
    popup.element.addEventListener('pointerenter', function () { clearTimeout(hoverTimer); });
    popup.element.addEventListener('pointerleave', endHover);

    view.addEventListener('focusin', function (event) {
      var link = fromNode(event.target);
      if (!link) return;
      setEntry(link.dataset.id);
      if (!link.matches(':focus-visible')) return;
      focused = link.dataset.id;
      dismissed = null;
      byPointer = false;
      refreshPreview();
    });
    view.addEventListener('focusout', function (event) {
      if (fromNode(event.relatedTarget)) return;
      focused = null;
      refreshPreview();
    });
    view.addEventListener('keydown', function (event) {
      var link = fromNode(event.target);
      var directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      var direction = directions[event.key];
      if (!link || !direction || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      var from = graph.positions.get(link.dataset.id);
      var closest = null, best = Infinity;
      links.forEach(function (candidate, id) {
        var point = graph.positions.get(id);
        var x = point.cx - from.cx, y = point.y - from.y;
        var forward = x * direction[0] + y * direction[1];
        var across = x * direction[1] - y * direction[0];
        if (forward <= 0) return;
        var distance = forward + Math.abs(across) * 2;
        if (distance < best) { best = distance; closest = candidate; }
      });
      if (closest) closest.focus();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (!previewId() || previewId() === dismissed) return;
      event.preventDefault();
      dismissed = previewId();
      refreshPreview();
    });
    window.addEventListener('hashchange', function () { followAddress(false); });
    window.addEventListener('popstate', function (event) {
      stepped = false;
      followAddress(false);
      // 뒤로 가기로 돌아온 보기도 이 브라우저에 남긴다. 장의 주소나 목록에 없는 이름으로 연 보기는 고른 것이 아니므로 남기지 않는다.
      if (event.state && !targetAtHash() && askedSubject() === subject) remember();
    });

    // 주소에 과목이 없으면 이 브라우저에 남은 과목을 주소에 적고 연다. 새로고침이나 뒤로 가기로 온 주소는 그대로 따른다.
    var kept = Book.store.get('map.subject', '');
    var target = targetAtHash();
    if (!history.state && !askedSubject() && subjects.has(kept) && (!target || subjects.get(kept).chapters.has(target))) {
      history.replaceState(null, '', '?course=' + kept + location.hash);
    }
    followAddress(true);
    drawLegend();
  }

  /* 학년이나 과목마다 그 내용을 가르치는 장의 목록. 두 언어판이 함께 쓴다. 파일이 없거나 꼴이 틀리면 학년이나 과목을 고르는 칸만 없다. */
  function loadSubjectGroups() {
    return fetch(Book.root + 'data/courses.json').then(function (res) {
      if (!res.ok) throw new Error('data/courses.json: HTTP ' + res.status);
      return res.json();
    }).then(function (list) {
      return list.groups.map(function (group) {
        return {
          title: group.title[Book.lang],
          subjects: group.courses.map(function (entry) {
            return { id: entry.id, title: entry.title[Book.lang], chapters: new Set(entry.chapters) };
          })
        };
      });
    }).catch(function (err) {
      console.warn('학년이나 과목의 목록을 읽지 못했습니다.', err);
      return [];
    });
  }

  /* 과목별 장 목록에서 만든, 아직 쓰지 않은 장의 자료. 제목이 한국어뿐이라 한국어판에서만 읽는다. 없으면 색인의 장만 보인다. */
  function loadPlan() {
    if (Book.lang !== 'ko') return Promise.resolve(null);
    return fetch(Book.root + 'data/plan.json').then(function (res) {
      if (!res.ok) throw new Error('data/plan.json: HTTP ' + res.status);
      return res.json();
    }).catch(function (err) {
      console.warn('쓸 장의 목록을 읽지 못했습니다.', err);
      return null;
    });
  }

  /* 색인에 쓸 장을 더한 사본을 만든다. 쓴 장은 색인의 것을 그대로 둔다. */
  function withPlan(index, plan) {
    var numbers = nodes.catalog(index).numbers;
    var hidden = new Set(plan.hidden);
    var pages = new Map();
    index.pages.forEach(function (page) {
      if (hidden.has(page.id) && page.status === 'planned') return;
      pages.set(page.id, page.kind === 'chapter' ? Object.assign({}, page, { number: numbers.get(page.id) }) : page);
    });
    plan.chapters.forEach(function (entry) {
      var page = pages.get(entry.id);
      if (page && page.status !== 'planned') return;
      pages.set(entry.id, page
        ? Object.assign(page, { title: entry.title, summary: entry.summary, course: entry.course, requires_pages: entry.requires_pages })
        : Object.assign({ kind: 'chapter', status: 'planned', path: null, number: null, parent: null, supplements: [] }, entry));
    });
    pages.forEach(function (page) {
      if (page.kind === 'chapter') page.requires_pages = page.requires_pages.filter(function (id) { return pages.has(id); });
    });
    return Object.assign({}, index, { pages: Array.from(pages.values()) });
  }

  document.addEventListener('DOMContentLoaded', function () {
    Promise.all([Book.loadIndex(), loadSubjectGroups(), loadPlan()]).then(function (loaded) {
      var plan = loaded[2];
      if (!plan) {
        render(loaded[0], loaded[1]);
        return;
      }
      render(withPlan(loaded[0], plan), loaded[1].concat({
        title: '과목별 장 목록 (쓸 장까지)',
        plan: true,
        subjects: plan.subjects.map(function (entry) {
          return { id: entry.id, title: entry.title, chapters: new Set(entry.chapters) };
        })
      }));
    }).catch(function (err) {
      document.getElementById('map-summary').textContent = TEXT.failed;
      console.error(err);
    });
  });
})();
