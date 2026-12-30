/* 과목 목록(data/courses.json)과 '내 학습' 계획. 화면은 그리지 않는다. book.js의 Book.ready()가 불러온다.
 * 학습 기록은 모두 store를 거쳐 읽고 쓴다. 계정과 DB를 붙일 때는 store만 바꾸면 된다. */
(function () {
  'use strict';

  var ROOT = Book.root;
  var LANG = Book.lang;
  var TEXT = {
    ko: { study: '내 학습', pathName: '{title}까지', moreNames: '{name} 외 {n}' },
    en: { study: 'My study', pathName: 'Up to {title}', moreNames: '{name} and {n} more' }
  }[LANG];
  var store = Book.store;
  var getProgress = Book.getProgress;

  /* ---------- 과목 목록 ---------- */

  /* 고교까지의 장은 번호가 이보다 작다(data/book.json의 대학 과정 first_order). */
  var SCHOOL_END = 600;

  var catalogPromise = null;
  function loadCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch(ROOT + 'data/courses.json').then(function (res) {
        if (!res.ok) throw new Error('data/courses.json: HTTP ' + res.status);
        return res.json();
      }).then(function (data) {
        var areas = [], byId = new Map();
        data.groups.forEach(function (group) {
          // lang이 있는 분야(나라별 학교 과정)는 그 언어판에만 보인다.
          if (group.lang && group.lang !== LANG) return;
          var area = { id: group.id, title: group.title[LANG], school: Boolean(group.lang), courses: [] };
          group.courses.forEach(function (c) {
            var course = { id: c.id, title: c.title[LANG], chapters: c.chapters, area: area };
            area.courses.push(course);
            byId.set(course.id, course);
          });
          areas.push(area);
        });
        var courses = Array.from(byId.values());
        /* 한 장이 여러 과목에 들 때 대표로 보일 과목. 고교까지의 장은 학교 과목, 그 뒤의 장은 대학 과목을 먼저 고른다. */
        function primary(page) {
          var school = page.order < SCHOOL_END;
          var own = courses.filter(function (c) { return c.chapters.indexOf(page.id) >= 0; });
          return own.filter(function (c) { return c.area.school === school; })[0] || own[0] || null;
        }
        return { areas: areas, byId: byId, courses: courses, primary: primary };
      });
    }
    return catalogPromise;
  }

  /* ---------- 내 학습 ----------
   * 학습 계획 하나는 과목(course), 어떤 장까지의 경로(path), 장 하나(chapter)를 모은 것이다. 이 브라우저에만 남는다. */

  var PLAN_VERSION = 1;
  var ITEM_TYPES = ['course', 'path', 'chapter'];

  /* 저장한 값이 손상되었거나 다른 버전이면 읽을 수 있는 계획만 남긴다. */
  function getPlans() {
    var saved = store.get('plans', null);
    var list = saved && saved.version === PLAN_VERSION && Array.isArray(saved.list) ? saved.list : [];
    list = list.filter(function (p) { return p && typeof p.id === 'string' && Array.isArray(p.items); });
    list.forEach(function (p) {
      p.items = p.items.filter(function (x) { return x && ITEM_TYPES.indexOf(x.type) >= 0 && typeof x.id === 'string'; });
    });
    list = list.filter(function (p) { return p.items.length; });
    var active = list.some(function (p) { return p.id === (saved && saved.active); }) ? saved.active : null;
    return { version: PLAN_VERSION, active: active, list: list };
  }

  function savePlans(plans) {
    store.set('plans', plans);
    window.dispatchEvent(new Event('book:plans'));
  }

  function activePlan() {
    var plans = getPlans();
    return plans.list.filter(function (p) { return p.id === plans.active; })[0] || null;
  }

  function hasItem(plan, item) {
    return plan.items.some(function (x) { return x.type === item.type && x.id === item.id; });
  }

  /* 새 계획을 만들어 지금 학습하는 계획으로 삼는다. 같은 것 하나로 만든 계획이 있으면 그것을 다시 쓴다. */
  function startPlan(item, skipSchool) {
    var plans = getPlans();
    var plan = plans.list.filter(function (p) { return p.items.length === 1 && hasItem(p, item); })[0];
    if (!plan) {
      plan = { id: 'p' + Date.now().toString(36), items: [item] };
      plans.list.push(plan);
    }
    plan.skipSchool = Boolean(skipSchool);
    plans.active = plan.id;
    savePlans(plans);
    return plan;
  }

  /* 지금 학습하는 계획에 더한다. 계획이 없으면 새로 만든다. */
  function addToPlan(item) {
    var plans = getPlans();
    var plan = plans.list.filter(function (p) { return p.id === plans.active; })[0];
    if (!plan) return startPlan(item, false);
    if (!hasItem(plan, item)) plan.items.push(item);
    savePlans(plans);
    return plan;
  }

  function updatePlan(id, change) {
    var plans = getPlans();
    var plan = plans.list.filter(function (p) { return p.id === id; })[0];
    if (!plan) return;
    change(plan);
    savePlans(plans);
  }

  function setActivePlan(id) {
    var plans = getPlans();
    plans.active = id;
    savePlans(plans);
  }

  function removePlan(id) {
    var plans = getPlans();
    plans.list = plans.list.filter(function (p) { return p.id !== id; });
    if (plans.active === id) plans.active = plans.list.length ? plans.list[plans.list.length - 1].id : null;
    savePlans(plans);
  }

  /* 지운 계획을 되살릴 때 쓴다. getPlans()로 받아 둔 값을 그대로 다시 저장한다. */
  function restorePlans(saved) {
    savePlans(saved);
  }

  function pageMap(index) {
    if (!index.byId) index.byId = new Map(index.pages.map(function (p) { return [p.id, p]; }));
    return index.byId;
  }

  /* id 장과, 그 장을 읽기 전에 거쳐야 하는 모든 장. 책의 차례로 준다. */
  function pathTo(index, id, skipSchool) {
    var byId = pageMap(index);
    var seen = new Set([id]), queue = [id];
    for (var i = 0; i < queue.length; i++) {
      var page = byId.get(queue[i]);
      (page ? page.requires_pages : []).forEach(function (dep) {
        if (seen.has(dep) || !byId.has(dep)) return;
        seen.add(dep);
        queue.push(dep);
      });
    }
    return queue.filter(function (x) { return byId.has(x) && (x === id || !skipSchool || byId.get(x).order >= SCHOOL_END); })
      .sort(function (a, b) { return byId.get(a).order - byId.get(b).order; });
  }

  function itemTitle(index, catalog, item) {
    if (item.type === 'course') {
      var course = catalog.byId.get(item.id);
      return course ? course.title : '';
    }
    var page = pageMap(index).get(item.id);
    if (!page) return '';
    var title = page.title.split(':')[0];
    return item.type === 'path' ? TEXT.pathName.replace('{title}', title) : title;
  }

  function planName(index, catalog, plan) {
    var names = plan.items.map(function (item) { return itemTitle(index, catalog, item); }).filter(Boolean);
    if (!names.length) return TEXT.study;
    return names.length === 1 ? names[0] : TEXT.moreNames.replace('{name}', names[0]).replace('{n}', names.length - 1);
  }

  /* 계획에 든 장의 id를 책의 차례(선행 장이 늘 앞)로 준다. */
  function planChapters(index, catalog, plan) {
    var byId = pageMap(index);
    var ids = new Set();
    plan.items.forEach(function (item) {
      if (item.type === 'course') (catalog.byId.get(item.id) || { chapters: [] }).chapters.forEach(function (x) { ids.add(x); });
      else if (item.type === 'path' && byId.has(item.id)) pathTo(index, item.id, plan.skipSchool).forEach(function (x) { ids.add(x); });
      else ids.add(item.id);
    });
    return Array.from(ids).filter(function (x) { return byId.has(x); })
      .sort(function (a, b) { return byId.get(a).order - byId.get(b).order; });
  }

  /* 계획에서 다음에 읽을 장: 아직 읽지 않은, 본문이 있는 첫 장. */
  function planNext(index, ids) {
    var byId = pageMap(index), read = getProgress().read;
    var id = ids.filter(function (x) { return byId.get(x).status !== 'planned' && !read[x]; })[0];
    return id ? byId.get(id) : null;
  }

  Book.loadCatalog = loadCatalog;
  Book.pathTo = pathTo;
  Book.schoolEnd = SCHOOL_END;
  Book.plans = {
    get: getPlans, active: activePlan, start: startPlan, add: addToPlan, update: updatePlan,
    setActive: setActivePlan, remove: removePlan, restore: restorePlans, chapters: planChapters, name: planName,
    itemTitle: itemTitle, next: planNext
  };
})();
