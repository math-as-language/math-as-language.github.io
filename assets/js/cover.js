/* 표지: 이어 읽을 곳과 분야별 과목 목록을 채운다. 두 언어판이 같이 쓴다. */
(function () {
  'use strict';

  var TEXT = {
    ko: {
      status: function (all, ready) { return '계획한 ' + all + '장 가운데 지금 ' + ready + '장을 읽을 수 있다.'; },
      resume: '이어 읽기 · ', start: '읽기 시작 · ', pick: '과목 고르기',
      plan: '내 학습', planCount: function (ready, read) { return '본문이 있는 장 ' + ready + '개 가운데 ' + read + '개 읽음'; },
      manage: '학습 관리', chapters: '{n}장'
    },
    en: {
      status: function (all, ready) {
        return 'Of the ' + all + ' planned chapters, ' + ready + (ready === 1 ? ' is' : ' are') + ' ready to read in English.';
      },
      resume: 'Continue · ', start: 'Start reading · ', pick: 'Choose a course',
      plan: 'My study', planCount: function (ready, read) { return read + ' of ' + ready + ' ready chapters read'; },
      manage: 'Manage', chapters: '{n} ch.'
    }
  }[Book.lang];
  var h = Book.h;

  function shortTitle(page) { return page.title.split(':')[0]; }

  function fill(index, catalog) {
    var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
    var written = chapters.filter(function (p) { return p.status !== 'planned'; });
    written.sort(function (a, b) { return a.order - b.order; });
    var byId = new Map(index.pages.map(function (p) { return [p.id, p]; }));
    var states = Book.readerStates(index);
    var progress = Book.getProgress();
    document.getElementById('cover-status').textContent = TEXT.status(chapters.length, written.length);

    /* 이어 읽을 곳: 지금 학습하는 계획의 다음 장, 없으면 마지막으로 펼친 장, 없으면 지금 읽을 수 있는 첫 장. */
    var plan = Book.plans.active();
    var planIds = plan ? Book.plans.chapters(index, catalog, plan) : [];
    var planNext = planIds.length ? Book.plans.next(index, planIds) : null;
    var current = byId.get(progress.current);
    if (current && (current.status === 'planned' || current.kind !== 'chapter')) current = null;
    var next = planNext || current || written.filter(function (p) { return states[p.id] === 'open'; })[0] || written[0];
    var link = document.getElementById('continue');
    document.getElementById('cover-map').hidden = !next;
    if (next) {
      link.href = Book.pageUrl(next);
      link.textContent = (planNext || current ? TEXT.resume : TEXT.start) + shortTitle(next);
    } else {
      link.href = Book.home + 'map.html';
      link.textContent = TEXT.pick;
    }

    if (plan && planIds.length) {
      var ready = planIds.filter(function (id) { return byId.get(id).status !== 'planned'; });
      var read = ready.filter(function (id) { return progress.read[id]; }).length;
      var share = ready.length ? Math.round(100 * read / ready.length) : 0;
      var card = document.getElementById('cover-plan');
      card.replaceChildren(
        h('span', { class: 'cover-plan-kicker', text: TEXT.plan }),
        h('span', { class: 'cover-plan-name', text: Book.plans.name(index, catalog, plan) }),
        h('span', { class: 'study-bar', 'aria-hidden': 'true' }, [h('span', { style: 'width:' + share + '%' })]),
        h('span', { class: 'cover-plan-meta', text: TEXT.planCount(ready.length, read) + ' · ' + TEXT.manage })
      );
      card.hidden = false;
    }

    /* 분야마다 과목을 한 줄로 놓는다. 과목을 누르면 그 과목의 지도가 열린다. */
    var grid = document.getElementById('cover-areas');
    grid.replaceChildren.apply(grid, catalog.areas.map(function (area) {
      var links = [];
      area.courses.forEach(function (course, i) {
        if (i) links.push(h('span', { class: 'cover-area-sep', 'aria-hidden': 'true', text: ' · ' }));
        links.push(h('a', {
          href: Book.home + 'map.html?course=' + encodeURIComponent(course.id),
          title: TEXT.chapters.replace('{n}', course.chapters.length), text: course.title
        }));
      });
      return h('li', { class: 'cover-area' }, [
        h('h3', { text: area.title }),
        h('p', { class: 'cover-area-courses' }, links)
      ]);
    }));
  }

  document.addEventListener('DOMContentLoaded', function () {
    Promise.all([Book.loadIndex(), Book.ready().then(function () { return Book.loadCatalog(); })]).then(function (loaded) {
      fill(loaded[0], loaded[1]);
    }).catch(function (err) { console.error(err); });
  });
})();
