/* 과목 지도: 왼쪽 2단 창에서 분야와 과목을 고르면, 그 과목의 장과 바로 앞의 선행 장을 그래프나 목록으로 보인다.
 * 장을 누르면 안내 칸이 열리고, 거기서 읽기, 학습 경로 보기, 내 학습에 담기를 한다.
 * 주소: ?course=과목id, ?path=장id(그 장까지의 경로), ?plan=계획id, #장id(고른 장), &view=list */
(function () {
  'use strict';

  var TEXT = {
    ko: {
      mapLabel: '장 사이의 관계. 방향키로 옮기고 Enter로 고릅니다.',
      mouseHelp: '휠이나 끌기로 이동, Ctrl(⌘)+휠로 확대', touchHelp: '밀어서 이동, 두 손가락으로 확대',
      own: '이 과목', pathOwn: '경로', external: '과목 밖의 선행 장', pathExternal: '경로 밖의 선행 장', read: '읽음', planned: '준비 중',
      pathTitle: '{title}까지의 학습 경로', planKicker: '내 학습',
      tier: '{n}단계', shelf: '선행', shelfHelp: '과목 밖에서 먼저 알아야 할 장입니다. 장을 가리키거나 누르면 어느 장에 쓰이는지 화살표로 보입니다.',
      supplement: '보충',
      shelfOpen: '과목 밖에서 먼저 알아야 할 장 {n}개 펼치기', shelfClose: '과목 밖의 선행 장 접기',
      outside: '과목 밖 선행 {n}', outsideKey: '과목 밖에서 바로 필요한 장의 수',
      tierHelp: '단계는 그림 안에서 먼저 읽을 장이 몇 겹 쌓였는지를 뜻합니다. 대략의 난이도이고 정확한 값은 아닙니다.',
      open: '지금 읽을 수 있음', tierKey: '단계 = 먼저 읽을 장이 쌓인 겹(대략의 난이도)',
      meta: function (n, ready, read) { return n + '장 · 지금 읽을 수 있는 장 ' + ready + ' · 읽음 ' + read; },
      metaExternal: function (n) { return '선행 장 ' + n + ' · '; },
      start: '이 과목 학습 시작', startPath: '이 경로로 학습 시작', add: '내 학습에 더하기', added: '내 학습에 담김',
      studying: '학습 중 · 관리', noMatch: '맞는 과목이 없습니다.', ready: '{n}장', none: '{n}장 · 준비 중',
      readNow: '읽기', notReady: '아직 준비 중인 장입니다', path: '여기까지의 학습 경로', addChapter: '이 장만 내 학습에 담기',
      startHere: '이 장까지 학습 시작', before: '먼저 읽으면 좋은 장', after: '이 장 다음에', close: '닫기',
      noBefore: '없습니다. 바로 시작할 수 있습니다.', markRead: '이미 아는 장으로 표시', unmarkRead: '읽음 표시 취소',
      externalHead: '먼저 알아야 할 장', failed: '지도를 불러오지 못했습니다.', planGone: '그 학습 계획이 없습니다.'
    },
    en: {
      mapLabel: 'Chapter connections. Use the arrow keys to move and Enter to select.',
      mouseHelp: 'Scroll or drag to move, Ctrl (⌘) + wheel to zoom', touchHelp: 'Swipe to move, pinch to zoom',
      own: 'This course', pathOwn: 'Path', external: 'Prerequisite from outside', pathExternal: 'Prerequisite outside the path', read: 'Read', planned: 'In preparation',
      pathTitle: 'Learning path to {title}', planKicker: 'My study',
      tier: 'Level {n}', shelf: 'Before', shelfHelp: 'Chapters from outside this course that you need first. Point at or select a chapter to see where it is used.',
      supplement: 'Supplement',
      shelfOpen: 'Show {n} chapters needed first from outside', shelfClose: 'Hide chapters from outside',
      outside: '{n} from outside', outsideKey: 'Chapters needed directly from outside',
      tierHelp: 'A level counts how many layers of earlier chapters lie below a chapter in this picture. It is a rough guide to difficulty, not an exact one.',
      open: 'Ready to read', tierKey: 'Level = layers of earlier chapters (rough difficulty)',
      meta: function (n, ready, read) { return n + ' chapters · ' + ready + ' ready to read · ' + read + ' read'; },
      metaExternal: function (n) { return n + ' prerequisites · '; },
      start: 'Study this course', startPath: 'Study this path', add: 'Add to my study', added: 'In my study',
      studying: 'Studying · manage', noMatch: 'No course matches.', ready: '{n} ch.', none: '{n} ch. · soon',
      readNow: 'Read', notReady: 'This chapter is in preparation', path: 'Learning path to here', addChapter: 'Add only this chapter',
      startHere: 'Study up to this chapter', before: 'Good to read first', after: 'Comes next', close: 'Close',
      noBefore: 'None. You can start here.', markRead: 'Mark as already known', unmarkRead: 'Unmark as read',
      externalHead: 'What you need first', failed: 'Could not load the map.', planGone: 'That study plan no longer exists.'
    }
  }[Book.lang];
  var h = Book.h;
  var LAYOUT = Book.mapLayout;
  var NODE_W = LAYOUT.NODE_W, NODE_H = LAYOUT.NODE_H, PAD = 24;
  /* 한 줄에 놓을 가장 많은 장 수. 좁은 화면에서는 옆으로 덜 밀게 줄인다. */
  var NARROW = matchMedia('(max-width: 599px)').matches;
  var MIN_ZOOM = 0.08, MAX_ZOOM = 1.6;
  /* 주소가 옛 지도의 과목 id일 때 옮겨 갈 과목 */
  var OLD_IDS = {
    'uni-calculus-1': 'calculus-1', 'uni-calculus-2': 'calculus-2', 'uni-calculus-3': 'multivariable-calculus',
    'uni-vector-calculus': 'vector-calculus', 'uni-linear-algebra': 'linear-algebra-1',
    'subject-calculus': 'calculus-1', 'subject-linear-algebra': 'linear-algebra-1', 'subject-logic-discrete': 'discrete-mathematics',
    'subject-probability': 'probability-1', 'subject-statistics': 'mathematical-statistics',
    'subject-stochastic-processes': 'stochastic-processes-1', 'subject-optimization': 'linear-programming',
    'subject-machine-learning': 'machine-learning', 'subject-reinforcement-learning': 'reinforcement-learning',
    'subject-computing': 'algorithms-course', 'subject-differential-equations': 'ordinary-differential-equations',
    'subject-analysis': 'real-analysis', 'subject-algebra': 'abstract-algebra-1', 'subject-geometry-topology': 'general-topology'
  };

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

  /* 지도 창. 이동은 브라우저의 스크롤(휠, 트랙패드, 손가락)을 그대로 쓰고, 끌기와 확대만 더한다. */
  function viewport(view, stage, art, onZoom) {
    var zoom = 1, width = 0, height = 0, offX = PAD, offY = 0, drag = null, pinch = null, suppressClick = false;
    var SIDE = 40;

    function redraw() {
      var w = width * zoom, hh = height * zoom;
      offX = Math.max(SIDE, (view.clientWidth - w) / 2);
      offY = 0;
      stage.style.width = Math.ceil(Math.max(view.clientWidth, w + 2 * SIDE)) + 'px';
      stage.style.height = Math.ceil(Math.max(view.clientHeight, hh + SIDE)) + 'px';
      art.style.left = offX + 'px';
      art.style.top = offY + 'px';
      art.style.transform = 'scale(' + zoom + ')';
      onZoom(zoom, offX, offY);
    }
    function local(event) {
      var rect = view.getBoundingClientRect();
      return { x: event.clientX - rect.left - view.clientLeft, y: event.clientY - rect.top - view.clientTop };
    }
    function zoomAt(value, from, to) {
      var x = (view.scrollLeft + from.x - offX) / zoom;
      var y = (view.scrollTop + from.y - offY) / zoom;
      zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));
      redraw();
      view.scrollLeft = offX + x * zoom - to.x;
      view.scrollTop = offY + y * zoom - to.y;
    }

    view.addEventListener('wheel', function (event) {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        var at = local(event);
        var delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
        zoomAt(zoom * Math.exp(-delta * 0.006), at, at);
        return;
      }
      // 세로로 더 밀 곳이 없는 낮고 넓은 지도는 세로 휠로 옆을 본다.
      if (view.scrollHeight <= view.clientHeight + 1 && !event.deltaX && view.scrollWidth > view.clientWidth) {
        event.preventDefault();
        view.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      }
    }, { passive: false });

    view.addEventListener('pointerdown', function (event) {
      suppressClick = false;
      if (event.pointerType === 'touch' || event.button !== 0) return;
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
      view.scrollLeft = drag.left - dx;
      view.scrollTop = drag.top - dy;
    });
    function finishDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      drag = null;
      view.classList.remove('is-moving');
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
      var a = local(event.touches[0]), b = local(event.touches[1]);
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    }
    view.addEventListener('touchstart', function (event) {
      if (event.touches.length !== 2) return;
      event.preventDefault();
      pinch = fingers(event);
    }, { passive: false });
    view.addEventListener('touchmove', function (event) {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      var next = fingers(event);
      zoomAt(zoom * next.span / pinch.span, pinch, next);
      pinch = next;
    }, { passive: false });
    view.addEventListener('touchend', function () { pinch = null; });
    view.addEventListener('touchcancel', function () { pinch = null; });

    new ResizeObserver(function () { if (width && view.clientWidth) redraw(); }).observe(view);

    function reveal(node) {
      var left = offX + node.x * zoom, top = offY + node.y * zoom;
      view.scrollTo({
        left: left + node.width * zoom / 2 - view.clientWidth / 2,
        top: top + NODE_H * zoom / 2 - view.clientHeight / 2
      });
    }

    return {
      load: function (graph, first) {
        width = graph.width;
        height = graph.height;
        // 과목 전체가 창 폭에 조금 넘치는 정도면 줄여서 한눈에 보이고, 더 크면 읽을 수 있는 크기를 지킨다.
        zoom = Math.max(0.85, Math.min(1, (view.clientWidth - 2 * SIDE) / width));
        redraw();
        view.scrollTop = 0;
        // 첫 장이 왼쪽 끝에서 보이면 왼쪽 끝부터 보여 열이 잘리지 않게 하고, 멀면 첫 장을 가운데에 둔다.
        var right = offX + (first.x + first.width) * zoom + SIDE;
        view.scrollLeft = right <= view.clientWidth ? 0 : offX + first.cx * zoom - view.clientWidth / 2;
      },
      reveal: reveal,
      zoom: function (action) {
        var at = { x: view.clientWidth / 2, y: view.clientHeight / 2 };
        if (action === 'reset') {
          zoomAt(1, at, at);
        } else if (action === 'fit') {
          zoom = Math.max(MIN_ZOOM, Math.min(1, (view.clientWidth - 2 * SIDE) / width, (view.clientHeight - SIDE) / height));
          redraw();
          view.scrollTo(0, 0);
        } else {
          zoomAt(zoom * (action === 'in' ? 1.25 : 0.8), at, at);
        }
      }
    };
  }

  function render(index, catalog) {
    var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
    chapters.sort(function (a, b) { return a.order - b.order; });
    var byId = new Map(index.pages.map(function (p) { return [p.id, p]; }));
    var numbers = new Map(chapters.map(function (p, i) { return [p.id, i + 1]; }));
    var following = new Map(chapters.map(function (p) { return [p.id, []]; }));
    chapters.forEach(function (p) {
      p.requires_pages.forEach(function (id) { if (following.has(id)) following.get(id).push(p.id); });
    });

    function el(id) { return document.getElementById(id); }
    // 보충도 선행 장이 될 수 있다(영어판 Pre-Algebra의 Ratios). 보충에는 번호가 없어 '보충'이라 적는다.
    function numberOf(page) { return numbers.has(page.id) ? String(numbers.get(page.id)) : TEXT.supplement; }
    var atlas = el('atlas'), view = el('map'), listHost = el('map-list'), detail = el('detail');
    var areaHost = el('area-list'), courseHost = el('course-list'), filter = el('course-filter');
    var stage = h('div', { class: 'map-stage' }), art = h('div', { class: 'map-art' });
    stage.appendChild(art);
    view.appendChild(stage);
    view.setAttribute('aria-label', TEXT.mapLabel);
    var tiers = h('div', { class: 'map-tiers', 'aria-hidden': 'true' });
    stage.prepend(tiers);
    // 단계 이름은 지도를 옆으로 밀어도 왼쪽에 붙어 있다. 배율이 바뀌면 자리를 다시 잡는다.
    function placeTiers(zoom, offX, offY) {
      el('zoom-reset').textContent = Math.round(zoom * 100) + '%';
      // 크게 줄이면 이름끼리 겹치므로, 앞 이름과 22px 넘게 떨어진 이름만 보인다.
      var last = -Infinity;
      Array.from(tiers.children).forEach(function (label) {
        var top = offY + Number(label.dataset.top) * zoom;
        label.style.top = top + 'px';
        label.hidden = top - last < 22;
        if (!label.hidden) last = top;
      });
    }
    var port = viewport(view, stage, art, placeTiers);

    var current = null;   // { type: 'course'|'path'|'plan', id }
    var shownArea = null; // 왼쪽 창에서 펼친 분야
    var selected = null;  // 고른 장
    // 휴대폰에서는 그래프가 화면보다 넓어 처음에는 목록으로 본다. 고른 보기는 기억한다.
    var mode = Book.store.get('map.mode', NARROW ? 'list' : 'graph') === 'list' ? 'list' : 'graph';
    // 과목 밖의 장이 많은 과목은 '선행' 띠를 접어 두고 시작한다. 편 상태는 기억한다.
    var shelf = Book.store.get('map.shelf', 'closed') === 'open' ? 'open' : 'closed';
    var own = [], external = [], graph = null, edges = [], links = new Map(), arrowsTo = new Map();
    var states = Book.readerStates(index);
    var skipSchool = Book.store.get('map.skipSchool', true);

    function name(page) { return page.title.split(':')[0]; }
    function written(ids) { return ids.filter(function (id) { return byId.get(id).status !== 'planned'; }); }
    function readCount(ids) {
      var read = Book.getProgress().read;
      return ids.filter(function (id) { return read[id]; }).length;
    }
    function planById(id) { return Book.plans.get().list.filter(function (p) { return p.id === id; })[0]; }

    /* ---- 왼쪽 2단 창 ---- */

    function courseButton(course, withArea) {
      var ready = written(course.chapters).length, n = course.chapters.length;
      var done = readCount(course.chapters);
      var button = h('button', { type: 'button', class: 'course-option', 'data-course': course.id }, [
        h('span', { class: 'course-option-name', text: course.title }),
        h('span', { class: 'course-option-meta', text: (withArea ? course.area.title + ' · ' : '') +
          (ready ? TEXT.ready : TEXT.none).replace('{n}', n) + (done ? ' · ' + TEXT.read + ' ' + done : '') })
      ]);
      if (!ready) button.classList.add('is-planned');
      if (current && current.type === 'course' && current.id === course.id) button.setAttribute('aria-current', 'true');
      button.addEventListener('click', function () {
        setPanel(false);
        go({ type: 'course', id: course.id });
      });
      return h('li', {}, [button]);
    }

    function drawPanel() {
      var words = filter.value.trim().toLowerCase();
      areaHost.replaceChildren.apply(areaHost, catalog.areas.map(function (area) {
        var button = h('button', { type: 'button', class: 'area-option', 'data-area': area.id, text: area.title });
        button.setAttribute('aria-pressed', String(!words && area === shownArea));
        button.addEventListener('click', function () {
          filter.value = '';
          shownArea = area;
          drawPanel();
          courseHost.scrollTop = 0;
        });
        return h('li', {}, [button]);
      }));
      var list = words ? catalog.courses.filter(function (c) {
        return (c.title + ' ' + c.area.title).toLowerCase().indexOf(words) >= 0;
      }) : shownArea.courses;
      courseHost.replaceChildren.apply(courseHost, list.length
        ? list.map(function (c) { return courseButton(c, Boolean(words)); })
        : [h('li', { class: 'panel-empty', text: TEXT.noMatch })]);
    }

    function setPanel(open) {
      atlas.classList.toggle('is-picking', open);
      el('panel-open').setAttribute('aria-expanded', String(open));
      if (open) filter.focus({ preventScroll: true });
    }

    /* ---- 머리 ---- */

    function actionButton(label, primary, onClick, action) {
      var button = h('button', { type: 'button', class: primary ? 'button primary' : 'button', 'data-action': action || '', text: label });
      button.addEventListener('click', onClick);
      return button;
    }

    function drawHead() {
      var title = '', kicker = '';
      var actions = el('atlas-actions');
      actions.replaceChildren();
      var item = current.type === 'plan' ? null : { type: current.type, id: current.id };
      if (current.type === 'course') {
        var course = catalog.byId.get(current.id);
        title = course.title;
        kicker = course.area.title;
      } else if (current.type === 'path') {
        title = TEXT.pathTitle.replace('{title}', name(byId.get(current.id)));
      } else {
        title = Book.plans.name(index, catalog, planById(current.id));
        kicker = TEXT.planKicker;
      }
      el('atlas-area').textContent = kicker;
      el('atlas-title').textContent = title;
      el('atlas-meta').textContent = (external.length ? TEXT.metaExternal(external.length) : '') +
        TEXT.meta(own.length, written(own).length, readCount(own));
      if (current.type === 'path') {
        var box = h('input', { type: 'checkbox' });
        box.checked = skipSchool;
        box.addEventListener('change', function () {
          skipSchool = box.checked;
          Book.store.set('map.skipSchool', skipSchool);
          show();
        });
        if (byId.get(current.id).order >= Book.schoolEnd) {
          actions.appendChild(h('label', { class: 'check' }, [box, h('span', { text: Book.lang === 'en' ? 'Leave out school chapters' : '학교 과정 제외' })]));
        }
      }
      if (!item) return;
      var active = Book.plans.active();
      var has = active && active.items.some(function (x) { return x.type === item.type && x.id === item.id; });
      if (has) {
        actions.appendChild(h('a', { class: 'button', href: Book.home + 'study.html', text: TEXT.studying }));
        return;
      }
      actions.appendChild(actionButton(current.type === 'path' ? TEXT.startPath : TEXT.start, true, function () {
        Book.plans.start(item, current.type === 'path' && skipSchool);
        location.href = Book.home + 'study.html';
      }, 'start'));
      if (active) {
        actions.appendChild(actionButton(TEXT.add, false, function () {
          Book.plans.add(item);
          drawHead();
        }, 'add'));
      }
    }

    /* ---- 그래프와 목록 ---- */

    function compute() {
      var ids;
      if (current.type === 'course') ids = catalog.byId.get(current.id).chapters.filter(function (id) { return byId.has(id); });
      else if (current.type === 'path') ids = Book.pathTo(index, current.id, skipSchool);
      else ids = Book.plans.chapters(index, catalog, planById(current.id));
      own = ids.slice();
      var mine = new Set(own), outside = new Set();
      own.forEach(function (id) {
        byId.get(id).requires_pages.forEach(function (dep) { if (!mine.has(dep) && byId.has(dep)) outside.add(dep); });
      });
      external = Array.from(outside).sort(function (a, b) { return byId.get(a).order - byId.get(b).order; });
    }

    function nodeLink(page, isExternal) {
      var state = states[page.id];
      // 과목의 장에는 과목 밖에서 바로 필요한 장의 수를 적는다. 그 장들은 위의 '선행' 띠에 있다.
      var needs = isExternal ? 0 : page.requires_pages.filter(function (id) { return external.indexOf(id) >= 0; }).length;
      var needText = TEXT.outside.replace('{n}', needs);
      var link = h('a', { class: 'map-node', href: Book.pageUrl(page), draggable: 'false', 'data-id': page.id, 'data-state': state }, [
        h('span', { class: 'map-node-top' }, [
          h('span', { class: 'map-node-number', text: numberOf(page) }),
          needs ? h('span', { class: 'map-node-outside', title: needText, 'aria-hidden': 'true', text: '+' + needs }) : null,
          state === 'planned' ? h('span', { class: 'map-node-tag', text: TEXT.planned }) : null,
          state === 'read' || state === 'current' || state === 'open' ? Book.statusMark(state) : null,
          h('span', { class: 'visually-hidden', text: (isExternal ? TEXT.external + ', ' : needs ? needText + ', ' : '') + (Book.readerLabel[state] || '') })
        ]),
        h('span', { class: 'map-node-title', text: name(page) })
      ]);
      link.title = page.title;
      if (isExternal) link.classList.add('is-external');
      if (current.type === 'path' && page.id === current.id) link.classList.add('is-target');
      return link;
    }

    function drawGraph() {
      var outside = new Set(external);
      var pages = own.concat(external).map(function (id) { return byId.get(id); });
      var visible = new Set(own.concat(external));
      var before = new Map(pages.map(function (page) {
        return [page.id, outside.has(page.id) ? [] : page.requires_pages.filter(function (id) { return visible.has(id); })];
      }));
      var maxCols = NARROW ? 4 : Math.max(6, Math.min(12, Math.ceil(Math.sqrt(own.length))));
      graph = LAYOUT.layout(pages, before, graphEdges(before), outside, maxCols, shelf);
      pages = pages.filter(function (page) { return graph.positions.has(page.id); });
      art.replaceChildren();
      art.style.width = graph.width + 'px';
      art.style.height = graph.height + 'px';
      // 단계의 띠: 번갈아 옅게 칠하고 왼쪽에 '1단계', '2단계'를 적는다.
      tiers.replaceChildren();
      var level = 0;
      graph.bands.forEach(function (band, i) {
        art.appendChild(h('div', {
          class: 'map-band' + (band.shelf ? ' is-shelf' : i % 2 ? ' is-odd' : ''), 'aria-hidden': 'true',
          style: 'top:' + band.top + 'px;height:' + (band.bottom - band.top) + 'px;width:' + graph.width + 'px'
        }));
        tiers.appendChild(h('span', {
          class: 'map-band-label' + (band.shelf ? ' is-shelf' : ''), title: band.shelf ? TEXT.shelfHelp : TEXT.tierHelp,
          'data-top': band.label, text: band.shelf ? TEXT.shelf : TEXT.tier.replace('{n}', ++level)
        }));
      });
      if (graph.toggle) {
        var closed = shelf === 'closed';
        var toggle = h('button', {
          type: 'button', class: 'map-shelf-toggle', 'aria-expanded': String(!closed),
          style: 'left:' + graph.toggle.x + 'px;top:' + graph.toggle.y + 'px;height:' + graph.toggle.height + 'px',
          text: (closed ? TEXT.shelfOpen.replace('{n}', external.length) : TEXT.shelfClose)
        });
        toggle.addEventListener('click', function () { setShelf(closed ? 'open' : 'closed'); });
        art.appendChild(toggle);
      }
      edges = LAYOUT.drawEdges(graph, art);
      links.clear();
      arrowsTo.clear();
      pages.forEach(function (page) {
        var pos = graph.positions.get(page.id);
        var link = nodeLink(page, outside.has(page.id));
        link.tabIndex = -1;
        link.style.cssText = 'left:' + pos.x + 'px;top:' + pos.y + 'px;width:' + NODE_W + 'px;height:' + pos.height + 'px';
        art.appendChild(link);
        links.set(page.id, link);
        arrowsTo.set(page.id, []);
      });
      edges.forEach(function (edge) { arrowsTo.get(edge.to).push(edge.from); });
      var first = own[0] || external[0];
      links.get(first).tabIndex = 0;
      port.load(graph, graph.positions.get(first));
    }

    /* '선행' 띠를 접거나 편다. 고른 장은 그대로 둔다. */
    function setShelf(value) {
      shelf = value;
      Book.store.set('map.shelf', value);
      var top = view.scrollTop;
      drawGraph();
      view.scrollTop = top;
      if (selected && links.has(selected)) showPaths(selected);
    }

    function listRow(page, isExternal) {
      var state = states[page.id];
      var link = h('a', { class: 'route-item', href: Book.pageUrl(page), 'data-id': page.id }, [
        Book.statusMark(state),
        h('span', {}, [
          h('span', { class: 'route-title', text: numberOf(page) + ' · ' + page.title }),
          h('span', { class: 'route-q', text: page.summary })
        ]),
        h('span', { class: 'route-state', 'data-state': state, text: state === 'planned' ? TEXT.planned : state === 'read' ? TEXT.read : '' })
      ]);
      return h('li', isExternal ? { class: 'is-external' } : {}, [link]);
    }

    function drawList() {
      listHost.replaceChildren();
      function section(label, ids, isExternal) {
        if (!ids.length) return;
        if (label) listHost.appendChild(h('h2', { class: 'list-head', text: label }));
        listHost.appendChild(h('ol', { class: 'route-list', role: 'list' },
          ids.map(function (id) { return listRow(byId.get(id), isExternal); })));
      }
      section(external.length ? TEXT.externalHead : '', external, true);
      section(external.length ? (current.type === 'course' ? TEXT.own : TEXT.pathOwn) : '', own, false);
    }

    function paintMode() {
      var list = mode === 'list';
      view.hidden = list;
      listHost.hidden = !list;
      el('zoom-tools').hidden = list;
      document.querySelectorAll('[data-mode]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
      });
    }

    function drawBody() {
      paintMode();
      if (mode === 'list') drawList();
      else drawGraph();
      el('map-legend').replaceChildren.apply(el('map-legend'), [
        ['own', current.type === 'course' ? TEXT.own : TEXT.pathOwn],
        external.length ? ['external', current.type === 'course' ? TEXT.external : TEXT.pathExternal] : null,
        external.length && mode === 'graph' ? ['outside', TEXT.outsideKey] : null,
        ['read', TEXT.read],
        ['open', TEXT.open],
        ['planned', TEXT.planned]
      ].filter(Boolean).map(function (x) {
        var mark = x[0] === 'open' ? Book.statusMark('open')
          : x[0] === 'outside' ? h('span', { class: 'map-node-outside', 'aria-hidden': 'true', text: '+2' })
          : h('span', { class: 'key-box is-' + x[0], 'aria-hidden': 'true' });
        return h('li', {}, [mark, h('span', { text: x[1] })]);
      }).concat(mode === 'graph' ? [h('li', { class: 'legend-note', title: TEXT.tierHelp, text: TEXT.tierKey })] : []));
    }

    /* 고른 장에 이르는 길과 그 장이 여는 길을 또렷하게 한다. */
    function showPaths(id) {
      var before = id ? reachable([id], arrowsTo) : new Set();
      var direct = new Set(id ? following.get(id) : []);
      art.classList.toggle('has-path', Boolean(id));
      links.forEach(function (link, chapter) {
        link.classList.toggle('is-preview', chapter === id);
        link.classList.toggle('is-before', chapter !== id && before.has(chapter));
        link.classList.toggle('is-after', direct.has(chapter));
      });
      edges.forEach(function (edge) {
        // 과목 밖의 장에서 오는 화살표는 그 장이나 화살표를 받는 장을 살필 때만 그린다. 먼 길까지 그리면 선이 너무 많다.
        var inner = !edge.shortcut && before.has(edge.from) && before.has(edge.to) && (!edge.external || edge.to === id);
        var kind = !id ? '' : edge.from === id ? 'after' : inner ? 'before' : '';
        edge.lit.toggleAttribute('hidden', !kind);
        if (kind) {
          edge.lit.setAttribute('class', 'map-edge map-path-' + kind);
          edge.lit.setAttribute('marker-end', 'url(#map-arrow-' + kind + ')');
        }
      });
    }

    /* ---- 안내 칸 ---- */

    function chips(ids) {
      return h('ul', { class: 'detail-chips', role: 'list' }, ids.map(function (id) {
        var page = byId.get(id);
        var button = h('button', {
          type: 'button', text: name(page),
          class: 'chip' + (page.status === 'planned' ? ' chip-planned' : '') + (external.indexOf(id) >= 0 ? ' chip-external' : '')
        });
        button.addEventListener('click', function () { select(id, true); });
        return h('li', {}, [button]);
      }));
    }

    function drawDetail() {
      var page = byId.get(selected);
      var read = Boolean(Book.getProgress().read[page.id]);
      var ready = page.status !== 'planned';
      var course = catalog.primary(page);
      var close = h('button', { type: 'button', class: 'detail-close', 'aria-label': TEXT.close, text: '×' });
      close.addEventListener('click', function () { select(null); });
      var actions = [
        ready ? h('a', { class: 'button primary', href: Book.pageUrl(page), text: TEXT.readNow })
          : h('p', { class: 'detail-note', text: TEXT.notReady }),
        page.requires_pages.length && !(current.type === 'path' && current.id === page.id)
          ? actionButton(TEXT.path, false, function () { go({ type: 'path', id: page.id }); }, 'path') : null,
        actionButton(TEXT.startHere, false, function () {
          Book.plans.start({ type: 'path', id: page.id }, page.order >= Book.schoolEnd && skipSchool);
          location.href = Book.home + 'study.html';
        }, 'start-path'),
        actionButton(TEXT.addChapter, false, function (event) {
          Book.plans.add({ type: 'chapter', id: page.id });
          event.target.textContent = TEXT.added;
          event.target.disabled = true;
          drawHead();
        }, 'add-chapter')
      ];
      var mark = h('button', { type: 'button', class: 'detail-mark', 'aria-pressed': String(read), text: read ? TEXT.unmarkRead : TEXT.markRead });
      mark.addEventListener('click', function () { Book.setRead(page.id, !read); });
      var next = following.get(page.id) || [];
      detail.replaceChildren.apply(detail, [
        close,
        h('p', { class: 'detail-kicker', text: numberOf(page) + (course ? ' · ' + course.title : '') }),
        h('h2', { text: page.title }),
        h('p', { class: 'detail-question', text: page.summary }),
        h('div', { class: 'detail-actions' }, actions),
        h('h3', { text: TEXT.before }),
        page.requires_pages.length ? chips(page.requires_pages) : h('p', { class: 'detail-note', text: TEXT.noBefore }),
        next.length ? h('h3', { text: TEXT.after }) : null,
        next.length ? chips(next) : null,
        ready ? mark : null
      ].filter(Boolean));
    }

    /* 장을 고른다. 지금 그림에 없는 장이면 그 장의 대표 과목을 연다. */
    function select(id, reveal) {
      if (id && own.indexOf(id) < 0 && external.indexOf(id) < 0) {
        var course = catalog.primary(byId.get(id));
        if (course) {
          go({ type: 'course', id: course.id }, id);
          return;
        }
      }
      // 접힌 '선행' 띠의 장을 고르면 이번에만 띠를 편다. 기억하는 상태는 단추로 바꿀 때만 바뀐다.
      if (id && mode === 'graph' && links.size && !links.has(id) && external.indexOf(id) >= 0) {
        shelf = 'open';
        drawGraph();
      }
      selected = id;
      detail.hidden = !id;
      atlas.classList.toggle('has-detail', Boolean(id));
      if (id) {
        drawDetail();
        detail.scrollTop = 0;
      }
      history.replaceState(history.state, '', location.pathname + location.search + (id ? '#' + id : ''));
      if (mode === 'graph' && links.size) {
        showPaths(links.has(id) ? id : null);
        if (links.has(id) && reveal) requestAnimationFrame(function () { port.reveal(graph.positions.get(id)); });
      }
      syncLanguageLink();
    }

    function syncLanguageLink() {
      // 계획은 두 언어판이 함께 쓰는 저장소에 있고, 과목 id도 같다. 다른 판에 없는 학교 과목은 그 판의 첫 화면이 열린다.
      document.querySelectorAll('.lang-switch').forEach(function (other) {
        other.search = location.search;
        other.hash = location.hash;
      });
    }

    /* ---- 보기 바꾸기 ---- */

    function show(chapter) {
      states = Book.readerStates(index);
      compute();
      if (current.type === 'course') shownArea = catalog.byId.get(current.id).area;
      else if (!shownArea) {
        // 경로나 계획으로 바로 들어오면 왼쪽 창에는 경로의 장이나 계획의 첫 항목이 든 분야를 펼친다.
        var first = current.type === 'path' ? { type: 'path', id: current.id } : planById(current.id).items[0];
        var home = first.type === 'course' ? catalog.byId.get(first.id) : byId.has(first.id) ? catalog.primary(byId.get(first.id)) : null;
        shownArea = home ? home.area : catalog.areas[0];
      }
      drawPanel();
      drawHead();
      drawBody();
      var picked = courseHost.querySelector('[aria-current]');
      if (picked) picked.scrollIntoView({ block: 'nearest' });
      selected = null;
      detail.hidden = true;
      atlas.classList.remove('has-detail');
      if (chapter) select(chapter, true);
      else syncLanguageLink();
    }

    function address(view) { return location.pathname + '?' + view.type + '=' + encodeURIComponent(view.id); }

    function go(next, chapter) {
      current = next;
      history.pushState(null, '', address(next));
      if (next.type === 'course') Book.store.set('map.course', next.id);
      show(chapter);
    }

    /* 주소에 적힌 보기. 없거나 틀리면 마지막에 본 과목, 지금 학습, 첫 과목의 차례로 고른다. */
    function follow() {
      var query = new URLSearchParams(location.search);
      var id = query.get('course');
      var chapter = '';
      try { chapter = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* 깨진 주소 */ }
      if (!byId.has(chapter) || byId.get(chapter).kind !== 'chapter') chapter = '';
      var next = null;
      if (id && (catalog.byId.has(id) || catalog.byId.has(OLD_IDS[id]))) next = { type: 'course', id: catalog.byId.has(id) ? id : OLD_IDS[id] };
      else if (byId.has(query.get('path'))) next = { type: 'path', id: query.get('path') };
      else if (planById(query.get('plan'))) next = { type: 'plan', id: query.get('plan') };
      if (!next && chapter) {
        var home = catalog.primary(byId.get(chapter));
        if (home) next = { type: 'course', id: home.id };
      }
      if (!next) {
        var kept = Book.store.get('map.course', '');
        var recent = byId.get(Book.getProgress().current);
        var course = catalog.byId.get(kept) || (recent && catalog.primary(recent)) || catalog.areas[0].courses[0];
        next = { type: 'course', id: course.id };
      }
      current = next;
      history.replaceState(null, '', address(next) + (chapter ? '#' + chapter : ''));
      show(chapter);
    }

    /* ---- 사건 ---- */

    filter.addEventListener('input', drawPanel);
    el('panel-open').addEventListener('click', function () { setPanel(!atlas.classList.contains('is-picking')); });
    el('panel-close').addEventListener('click', function () { setPanel(false); el('panel-open').focus(); });
    document.querySelectorAll('[data-mode]').forEach(function (button) {
      button.addEventListener('click', function () {
        mode = button.dataset.mode;
        Book.store.set('map.mode', mode);
        drawBody();
        if (selected) showPaths(mode === 'graph' && links.has(selected) ? selected : null);
      });
    });
    document.querySelectorAll('[data-zoom]').forEach(function (button) {
      button.addEventListener('click', function () { port.zoom(button.dataset.zoom); });
    });
    el('map-help').textContent = matchMedia('(pointer: coarse)').matches ? TEXT.touchHelp : TEXT.mouseHelp;

    // 장을 누르면 안내 칸을 연다. Ctrl·⌘·가운데 단추로 누르거나 두 번 누르면 장이 열린다.
    function plainClick(event) { return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey; }
    [view, listHost].forEach(function (host) {
      host.addEventListener('click', function (event) {
        var link = event.target.closest('a[data-id]');
        if (link && plainClick(event)) {
          event.preventDefault();
          if (event.detail > 1 && byId.get(link.dataset.id).status !== 'planned') location.href = link.href;
          else select(link.dataset.id);
        } else if (!link && host === view && selected) {
          select(null);
        }
      });
    });
    view.addEventListener('pointerover', function (event) {
      var link = event.target.closest('.map-node');
      if (link && event.pointerType === 'mouse' && !view.classList.contains('is-moving')) showPaths(link.dataset.id);
    });
    view.addEventListener('pointerout', function (event) {
      if (event.target.closest('.map-node')) showPaths(links.has(selected) ? selected : null);
    });
    view.addEventListener('keydown', function (event) {
      var link = event.target.closest('.map-node');
      var direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
      if (!link || !direction || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      var from = graph.positions.get(link.dataset.id);
      var closest = null, best = Infinity;
      links.forEach(function (candidate, id) {
        var point = graph.positions.get(id);
        var x = point.cx - from.cx, y = point.y - from.y;
        var forward = x * direction[0] + y * direction[1];
        if (forward <= 0) return;
        var distance = forward + Math.abs(x * direction[1] - y * direction[0]) * 2;
        if (distance < best) { best = distance; closest = candidate; }
      });
      if (closest) {
        link.tabIndex = -1;
        closest.tabIndex = 0;
        closest.focus();
        showPaths(closest.dataset.id);
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (atlas.classList.contains('is-picking')) setPanel(false);
      else if (selected) select(null);
      else return;
      event.preventDefault();
    });
    window.addEventListener('popstate', follow);
    window.addEventListener('hashchange', follow);
    window.addEventListener('book:progress', function () {
      states = Book.readerStates(index);
      links.forEach(function (link, id) {
        var fresh = nodeLink(byId.get(id), external.indexOf(id) >= 0);
        link.dataset.state = states[id];
        link.replaceChildren.apply(link, Array.from(fresh.childNodes));
      });
      if (mode === 'list') drawList();
      if (selected) drawDetail();
      drawPanel();
      drawHead();
    });

    follow();
  }

  document.addEventListener('DOMContentLoaded', function () {
    Promise.all([Book.loadIndex(), Book.ready().then(function () { return Book.loadCatalog(); })]).then(function (loaded) {
      render(loaded[0], loaded[1]);
    }).catch(function (err) {
      document.getElementById('atlas-meta').textContent = TEXT.failed;
      console.error(err);
    });
  });
})();
