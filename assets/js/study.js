/* 내 학습 페이지: 담아 둔 학습 계획을 보이고, 지금 학습할 계획을 고르고, 순서대로 이어 읽게 한다.
 * 계획의 저장과 장 순서는 library.js(Book.plans)가 맡는다. 이 파일은 화면만 그린다. */
(function () {
  'use strict';

  var TEXT = {
    ko: {
      plans: '학습 계획', active: '지금 학습', choose: '이 계획으로 학습',
      count: function (n, read) { return n + '장 · 읽음 ' + read; },
      progress: function (ready, read, planned) {
        return '본문이 있는 장 ' + ready + '개 가운데 ' + read + '개를 읽었습니다.' +
          (planned ? ' 준비 중인 장 ' + planned + '개가 더 있습니다.' : '');
      },
      resume: '이어 읽기', start: '시작하기', done: '본문이 있는 장을 모두 읽었습니다.',
      onMap: '지도에서 보기', remove: '계획 지우기', removed: '‘{name}’ 계획을 지웠습니다.', undo: '되돌리기',
      items: '담은 것', type: { course: '과목', path: '경로', chapter: '장' }, drop: '빼기',
      dropLabel: '{name} 빼기', otherEdition: '이 판에는 없는 과목',
      skipSchool: '고등학교까지의 장은 빼기', skipHelp: '경로에 들어가는 중·고교 장을 이미 안다면 빼고 볼 수 있습니다.',
      addMore: '더 담으려면 과목 지도에서 과목이나 장을 고른 뒤 ‘내 학습에 더하기’를 누릅니다.', toMap: '과목 지도로',
      order: '읽을 순서', orderHelp: '이미 아는 장은 체크하면 읽은 장으로 치고 건너뜁니다.', hideRead: '읽은 장 숨기기',
      known: '{title}: 읽었거나 이미 앎', next: '다음', read: '읽음', planned: '준비 중', allHidden: '남은 장이 없습니다.',
      emptyTitle: '아직 담은 학습이 없습니다',
      emptyText: '과목 지도에서 과목을 고르고 ‘이 과목 학습 시작’을 누르면 여기에 담깁니다. 지도에서 장을 누르고 ‘이 장까지 학습 시작’을 누르면, 그 장에 필요한 장을 모두 모아 읽을 순서로 놓습니다.',
      pick: '과목 고르기', quick: '바로 시작하기', chapters: '{n}장', failed: '목록을 불러오지 못했습니다.'
    },
    en: {
      plans: 'Study plans', active: 'Studying now', choose: 'Study this plan',
      count: function (n, read) { return n + ' chapters · ' + read + ' read'; },
      progress: function (ready, read, planned) {
        return 'You have read ' + read + ' of the ' + ready + ' chapters that are ready.' +
          (planned ? ' ' + planned + ' more ' + (planned === 1 ? 'is' : 'are') + ' in preparation.' : '');
      },
      resume: 'Continue', start: 'Start', done: 'You have read every chapter that is ready.',
      onMap: 'See on the map', remove: 'Delete plan', removed: 'Deleted “{name}”.', undo: 'Undo',
      items: 'What this plan holds', type: { course: 'Course', path: 'Path', chapter: 'Chapter' }, drop: 'Remove',
      dropLabel: 'Remove {name}', otherEdition: 'A course of the other edition',
      skipSchool: 'Leave out school chapters', skipHelp: 'If you already know the school chapters on the path, you can leave them out.',
      addMore: 'To add more, choose a course or a chapter on the course map and press “Add to my study”.', toMap: 'Course map',
      order: 'Reading order', orderHelp: 'Tick the chapters you already know. They count as read and are skipped.', hideRead: 'Hide read chapters',
      known: '{title}: read or already known', next: 'Next', read: 'Read', planned: 'In preparation', allHidden: 'No chapters left.',
      emptyTitle: 'Nothing saved yet',
      emptyText: 'Choose a course on the course map and press “Study this course” to keep it here. Or press a chapter on the map and choose “Study up to this chapter”: every chapter it needs is gathered in reading order.',
      pick: 'Choose a course', quick: 'Start right away', chapters: '{n} ch.', failed: 'Could not load the list.'
    }
  }[Book.lang];
  /* 처음 오는 독자에게 보일 과목. 없는 id는 건너뛴다. */
  var QUICK = {
    ko: ['kr-m1-1', 'calculus-1', 'linear-algebra-1', 'probability-1', 'machine-learning', 'reinforcement-learning'],
    en: ['us-pre-algebra', 'calculus-1', 'linear-algebra-1', 'probability-1', 'machine-learning', 'reinforcement-learning']
  }[Book.lang];
  var h = Book.h;

  function render(index, catalog) {
    var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
    chapters.sort(function (a, b) { return a.order - b.order; });
    var byId = new Map(index.pages.map(function (p) { return [p.id, p]; }));
    var numbers = new Map(chapters.map(function (p, i) { return [p.id, i + 1]; }));
    var body = document.getElementById('study-body');
    var notice = document.getElementById('study-notice');
    var hideRead = Boolean(Book.store.get('study.hideRead', false));

    function shortTitle(page) { return page.title.split(':')[0]; }
    function chapterText(n) { return TEXT.chapters.replace('{n}', n); }

    function itemName(item) {
      return Book.plans.itemTitle(index, catalog, item) || TEXT.otherEdition;
    }

    /* 계획의 장, 읽은 장, 다음에 읽을 장. 마지막으로 펼친 장이 아직 읽지 않은 계획의 장이면 그 장을 다음으로 둔다. */
    function summary(plan) {
      var ids = Book.plans.chapters(index, catalog, plan);
      var read = Book.getProgress().read;
      var ready = ids.filter(function (id) { return byId.get(id).status !== 'planned'; });
      var current = Book.getProgress().current;
      var next = ready.indexOf(current) >= 0 && !read[current] ? byId.get(current) : Book.plans.next(index, ids);
      return {
        ids: ids, ready: ready.length, planned: ids.length - ready.length, next: next,
        read: ready.filter(function (id) { return read[id]; }).length
      };
    }

    function bar(done, total) {
      var share = total ? Math.round(100 * done / total) : 0;
      return h('span', { class: 'study-bar', 'aria-hidden': 'true' }, [h('span', { style: 'width:' + share + '%' })]);
    }

    function button(label, className, onClick) {
      var el = h('button', { type: 'button', class: className, text: label });
      el.addEventListener('click', onClick);
      return el;
    }

    function say(text, action) {
      notice.replaceChildren.apply(notice, [h('span', { text: text }), action].filter(Boolean));
      notice.hidden = false;
    }

    function hush() {
      notice.hidden = true;
      notice.replaceChildren();
    }

    /* ---- 담은 것이 없을 때 ---- */

    function empty() {
      var quick = QUICK.map(function (id) { return catalog.byId.get(id); }).filter(Boolean);
      return h('section', { class: 'study-empty' }, [
        h('h2', { text: TEXT.emptyTitle }),
        h('p', { text: TEXT.emptyText }),
        h('p', {}, [h('a', { class: 'button primary', href: Book.home + 'map.html', text: TEXT.pick })]),
        quick.length ? h('h3', { text: TEXT.quick }) : null,
        quick.length ? h('ul', { class: 'study-quick', role: 'list' }, quick.map(function (course) {
          var item = button('', 'study-quick-item', function () {
            Book.plans.start({ type: 'course', id: course.id }, false);
          });
          item.replaceChildren(
            h('span', { class: 'study-quick-name', text: course.title }),
            h('span', { class: 'study-quick-meta', text: course.area.title + ' · ' + chapterText(course.chapters.length) })
          );
          return h('li', {}, [item]);
        })) : null
      ]);
    }

    /* ---- 계획 고르기 ---- */

    function planList(plans, active) {
      return h('section', { class: 'study-plans', 'aria-labelledby': 'study-plans-title' }, [
        h('h2', { class: 'study-section-title', id: 'study-plans-title', text: TEXT.plans }),
        h('ul', { class: 'study-plan-list', role: 'list' }, plans.list.map(function (plan) {
          var s = summary(plan);
          var mine = active && plan.id === active.id;
          var card = button('', 'study-plan-card', function () { Book.plans.setActive(plan.id); });
          card.setAttribute('aria-pressed', String(Boolean(mine)));
          card.replaceChildren(
            h('span', { class: 'study-plan-name', text: Book.plans.name(index, catalog, plan) }),
            h('span', { class: 'study-plan-meta', text: (mine ? TEXT.active + ' · ' : '') + TEXT.count(s.ids.length, s.read) }),
            bar(s.read, s.ready)
          );
          return h('li', {}, [card]);
        }))
      ]);
    }

    /* ---- 지금 학습하는 계획 ---- */

    function itemsBlock(plan) {
      var skippable = plan.items.some(function (item) {
        return item.type === 'path' && byId.has(item.id) && byId.get(item.id).order >= Book.schoolEnd;
      });
      var box = h('input', { type: 'checkbox' });
      box.checked = Boolean(plan.skipSchool);
      box.addEventListener('change', function () {
        Book.plans.update(plan.id, function (p) { p.skipSchool = box.checked; });
      });
      return [
        h('h3', { text: TEXT.items }),
        h('ul', { class: 'study-items', role: 'list' }, plan.items.map(function (item) {
          var name = itemName(item);
          var href = item.type === 'course' ? Book.home + 'map.html?course=' + encodeURIComponent(item.id)
            : item.type === 'path' ? Book.home + 'map.html?path=' + encodeURIComponent(item.id)
            : byId.has(item.id) ? Book.pageUrl(byId.get(item.id)) : null;
          var drop = button(TEXT.drop, 'study-item-drop', function () { dropItem(plan, item, name); });
          drop.setAttribute('aria-label', TEXT.dropLabel.replace('{name}', name));
          return h('li', {}, [
            h('span', { class: 'study-item-type', text: TEXT.type[item.type] }),
            href ? h('a', { href: href, text: name }) : h('span', { class: 'study-item-gone', text: name }),
            drop
          ]);
        })),
        skippable ? h('label', { class: 'check' }, [box, h('span', { text: TEXT.skipSchool })]) : null,
        skippable ? h('p', { class: 'study-help', text: TEXT.skipHelp }) : null,
        h('p', { class: 'study-help' }, [TEXT.addMore + ' ', h('a', { href: Book.home + 'map.html', text: TEXT.toMap })])
      ];
    }

    function orderBlock(s, states) {
      var read = Book.getProgress().read;
      var shown = hideRead ? s.ids.filter(function (id) { return !read[id]; }) : s.ids;
      var toggle = h('input', { type: 'checkbox' });
      toggle.checked = hideRead;
      toggle.addEventListener('change', function () {
        hideRead = toggle.checked;
        Book.store.set('study.hideRead', hideRead);
        draw();
      });
      return [
        h('div', { class: 'study-order-head' }, [
          h('h3', { text: TEXT.order }),
          h('label', { class: 'check' }, [toggle, h('span', { text: TEXT.hideRead })])
        ]),
        h('p', { class: 'study-help', text: TEXT.orderHelp }),
        shown.length ? h('ol', { class: 'study-list', role: 'list' }, shown.map(function (id) {
          var page = byId.get(id);
          var state = states[id];
          var isNext = s.next && s.next.id === id;
          var box = h('input', { type: 'checkbox', 'data-id': id, 'aria-label': TEXT.known.replace('{title}', page.title) });
          box.checked = Boolean(read[id]);
          box.disabled = state === 'planned';
          box.addEventListener('change', function () { Book.setRead(id, box.checked); });
          var tag = isNext ? TEXT.next : state === 'planned' ? TEXT.planned : state === 'read' ? TEXT.read : '';
          return h('li', { class: 'study-row' + (isNext ? ' is-next' : ''), 'data-state': state }, [
            box,
            h('a', { class: 'study-row-link', href: Book.pageUrl(page) }, [
              h('span', { class: 'study-row-title' }, [
                h('span', { class: 'study-row-number', text: String(numbers.get(id)) }), ' ' + page.title
              ]),
              h('span', { class: 'study-row-q', text: page.summary })
            ]),
            tag ? h('span', { class: 'study-row-tag', text: tag }) : null
          ]);
        })) : h('p', { class: 'study-help', text: TEXT.allHidden })
      ];
    }

    function planDetail(plan, states) {
      var s = summary(plan);
      var name = Book.plans.name(index, catalog, plan);
      var progressed = s.read > 0;
      return h('section', { class: 'study-plan', 'aria-labelledby': 'study-plan-title' }, [
        h('p', { class: 'study-kicker', text: TEXT.active }),
        h('h2', { id: 'study-plan-title', text: name }),
        bar(s.read, s.ready),
        h('p', { class: 'study-count', text: TEXT.progress(s.ready, s.read, s.planned) }),
        h('div', { class: 'study-actions' }, [
          s.next ? h('a', { class: 'button primary', href: Book.pageUrl(s.next) }, [
            (progressed ? TEXT.resume : TEXT.start) + ' · ' + numbers.get(s.next.id) + ' ' + shortTitle(s.next)
          ]) : h('p', { class: 'study-done', text: TEXT.done }),
          h('a', { class: 'button', href: Book.home + 'map.html?plan=' + encodeURIComponent(plan.id), text: TEXT.onMap }),
          button(TEXT.remove, 'button study-remove', function () { removePlan(plan, name); })
        ])
      ].concat(itemsBlock(plan), orderBlock(s, states)));
    }

    /* ---- 고치기 ---- */

    function removePlan(plan, name) {
      var before = Book.plans.get();
      Book.plans.remove(plan.id);
      offerUndo(TEXT.removed.replace('{name}', name), before);
    }

    function dropItem(plan, item, name) {
      var before = Book.plans.get();
      Book.plans.update(plan.id, function (p) {
        p.items = p.items.filter(function (x) { return !(x.type === item.type && x.id === item.id); });
      });
      if (plan.items.length === 1) offerUndo(TEXT.removed.replace('{name}', name), before);
    }

    function offerUndo(text, before) {
      say(text, button(TEXT.undo, 'study-undo', function () {
        Book.plans.restore(before);
        hush();
      }));
    }

    /* ---- 그리기 ---- */

    function draw() {
      var focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.id : null;
      var plans = Book.plans.get();
      if (!plans.list.length) {
        body.replaceChildren(empty());
        return;
      }
      var active = plans.list.filter(function (p) { return p.id === plans.active; })[0];
      if (!active) {
        // 지금 학습하는 계획이 없으면 첫 계획을 보인다. 고르면 저장된다.
        active = plans.list[0];
      }
      var states = Book.readerStates(index);
      body.replaceChildren.apply(body, [
        plans.list.length > 1 ? planList(plans, active) : null,
        planDetail(active, states)
      ].filter(Boolean));
      if (focused) {
        var again = body.querySelector('input[data-id="' + focused + '"]');
        if (again) again.focus({ preventScroll: true });
      }
    }

    window.addEventListener('book:plans', draw);
    window.addEventListener('book:progress', draw);
    window.addEventListener('storage', function (e) {
      if (e.key === 'mathbook.plans' || e.key === 'mathbook.progress') draw();
    });
    draw();
  }

  document.addEventListener('DOMContentLoaded', function () {
    Promise.all([Book.loadIndex(), Book.ready().then(function () { return Book.loadCatalog(); })]).then(function (loaded) {
      render(loaded[0], loaded[1]);
    }).catch(function (err) {
      document.getElementById('study-body').replaceChildren(Book.h('p', { class: 'study-help', text: TEXT.failed }));
      console.error(err);
    });
  });
})();
