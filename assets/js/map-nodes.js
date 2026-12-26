/* 전체 지도와 장 끝에서 쓰는 장 링크와 안내 창. */
(function () {
  'use strict';

  var h = Book.h;
  var TEXT = {
    ko: { supplement: '보충' },
    en: { supplement: 'Supplement' }
  }[Book.lang];
  var descriptions = 0;

  function catalog(index) {
    var byId = new Map(index.pages.map(function (page) { return [page.id, page]; }));
    var parts = new Map(index.parts.map(function (part) { return [part.id, part.title]; }));
    var chapters = index.pages.filter(function (page) { return page.kind === 'chapter'; });
    chapters.sort(function (a, b) { return a.order - b.order; });
    var numbers = new Map();
    var following = new Map();
    chapters.forEach(function (page, i) {
      // 지도에 얹은 자료는 색인만으로 매긴 번호를 가지고 온다. 페이지가 없는 장은 번호가 없다.
      numbers.set(page.id, 'number' in page ? page.number : i + 1);
      following.set(page.id, []);
    });
    chapters.forEach(function (page) {
      page.requires_pages.forEach(function (id) { following.get(id)?.push(page.id); });
    });

    function courseOf(page) {
      var chapter = page.kind === 'supplement' ? byId.get(page.parent) : page;
      return index.courses.find(function (course) {
        if (chapter.course) return course.id === chapter.course;
        return chapter.order >= course.first_order && chapter.order <= course.last_order;
      });
    }

    return {
      byId: byId,
      chapters: chapters,
      courses: index.courses,
      numbers: numbers,
      following: following,
      courseOf: courseOf,
      details: function (page) {
        return [courseOf(page)?.title, parts.get(page.part), page.status === 'planned' ? Book.statusLabel.planned : '']
          .filter(Boolean).join(' · ');
      }
    };
  }

  function stateLabel(state) {
    return Book.readerLabel[state] || Book.statusLabel[state];
  }

  function setState(link, state) {
    link.dataset.state = state;
    link.querySelector('.status-mark').replaceWith(Book.statusMark(state));
    link.querySelector('.map-node-state').textContent = stateLabel(state);
  }

  function chapterLink(data, page, state, relationships) {
    var id = 'map-description-' + (++descriptions);
    var description = [data.details(page), page.summary, relationships].filter(Boolean).join(' · ');
    var number = page.kind === 'supplement' ? TEXT.supplement : String(data.numbers.get(page.id) || '');
    var target = page.path ? { href: Book.pageUrl(page) } : { role: 'link', 'aria-disabled': 'true' };
    return h('a', Object.assign({
      class: 'map-node', draggable: 'false',
      'data-id': page.id, 'data-state': state, 'aria-describedby': id
    }, target), [
      h('span', { class: 'map-node-top' }, [h('span', { class: 'map-node-number', text: number }), Book.statusMark(state)]),
      h('span', { class: 'map-node-title', text: page.title }),
      h('span', { class: 'map-node-state visually-hidden', text: stateLabel(state) }),
      h('span', { id: id, hidden: '', text: description })
    ]);
  }

  function popup(data) {
    var title = h('p', { class: 'map-popup-title' });
    var details = h('p', { class: 'map-popup-details' });
    var question = h('p', { class: 'map-popup-question' });
    var panel = h('div', { class: 'map-popup', role: 'tooltip', hidden: '' }, [title, details, question]);
    document.body.appendChild(panel);
    var anchor = null, clip = null, frame = 0;

    function place() {
      frame = 0;
      if (!anchor || !anchor.isConnected) { panel.hidden = true; return; }
      var gap = 8;
      var visible = window.visualViewport;
      var left = (visible?.offsetLeft || 0) + gap;
      var top = Math.max((visible?.offsetTop || 0) + gap, document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0);
      var right = left + (visible?.width || document.documentElement.clientWidth) - 2 * gap;
      var bottom = (visible?.offsetTop || 0) + (visible?.height || window.innerHeight) - gap;
      var box = anchor.getBoundingClientRect();
      var bounds = clip ? clip.getBoundingClientRect() : box;
      if (Math.max(box.left, bounds.left, left) >= Math.min(box.right, bounds.right, right) ||
          Math.max(box.top, bounds.top, top) >= Math.min(box.bottom, bounds.bottom, bottom)) {
        panel.hidden = true;
        return;
      }

      var width = Math.min(304, right - left);
      var side = Math.max(right - box.right, box.left - left) >= width + gap;
      var below = bottom - box.bottom >= box.top - top;
      var room = side ? bottom - top : (below ? bottom - box.bottom : box.top - top) - gap;
      if (room < 32) { panel.hidden = true; return; }
      panel.style.width = width + 'px';
      panel.style.maxHeight = room + 'px';
      panel.hidden = false;

      var height = panel.offsetHeight;
      var x = side ? (right - box.right >= box.left - left ? box.right + gap : box.left - gap - width)
        : Math.max(left, Math.min(right - width, (box.left + box.right - width) / 2));
      var y = side ? Math.max(top, Math.min(bottom - height, (box.top + box.bottom - height) / 2))
        : (below ? box.bottom + gap : box.top - gap - height);
      panel.style.left = x + 'px';
      panel.style.top = y + 'px';
    }

    function refresh() {
      if (anchor && !frame) frame = requestAnimationFrame(place);
    }

    window.addEventListener('resize', refresh, { passive: true });
    window.addEventListener('scroll', refresh, { passive: true, capture: true });
    if (window.visualViewport) {
      visualViewport.addEventListener('resize', refresh);
      visualViewport.addEventListener('scroll', refresh);
    }

    return {
      element: panel,
      show: function (link, page, viewport) {
        if (anchor !== link) {
          anchor = link;
          clip = viewport;
          title.textContent = page.title;
          details.textContent = data.details(page);
          question.textContent = page.summary;
          panel.scrollTop = 0;
        }
        refresh();
      },
      hide: function () {
        anchor = null;
        panel.hidden = true;
      },
      refresh: refresh
    };
  }

  Book.mapNodes = { catalog: catalog, chapterLink: chapterLink, stateLabel: stateLabel, setState: setState, popup: popup };
})();
