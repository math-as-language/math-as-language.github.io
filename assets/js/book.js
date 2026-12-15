/* 모든 페이지가 공유하는 스크립트.
 * - 읽기 설정(화면 밝기, 본문 글꼴, 글자 크기)을 적용한다.
 * - 글꼴과 KaTeX를 고정된 버전으로 불러와 $...$, $$...$$ 수식을 렌더링한다.
 * - data/index.json을 읽어 상단 바, 선행 장 목록, 이전/다음 장 이동을 만든다.
 * - 읽은 장을 localStorage에 기록한다.
 * - 같은 페이지의 다른 언어판(한국어판 site/, 영어판 site/en/)으로 가는 링크를 단다. 두 판은 파일 이름이 같다.
 * <head>에서 defer 없이 불러야 한다. 화면이 그려지기 전에 밝기 설정을 적용하기 위해서다.
 */
(function () {
  'use strict';

  var ROOT = new URL('../../', document.currentScript.src).href;
  /* 영어판 페이지는 <html lang="en">이다. 표지, 지도, 색인은 그 언어판의 폴더(HOME)에 있다. */
  var LANG = /^en\b/i.test(document.documentElement.lang) ? 'en' : 'ko';
  var HOME = ROOT + (LANG === 'en' ? 'en/' : '');

  var KATEX_BASE = 'https://cdn.jsdelivr.net/npm/katex@0.16.47/dist/';
  var KATEX_FILES = {
    css: ['katex.min.css', 'sha384-nH0MfJ44wi1dd7w6jinlyBgljjS8EJAh2JBoRad8a3VDw2K69vfaaqm4WnR+gXtA'],
    js: ['katex.min.js', 'sha384-CwjPRVHTvLiMBFjEoij+QZViMV5rhTOIp7CJzl24JEqpRDA1sJFHVXXLURktbYYp'],
    auto: ['contrib/auto-render.min.js', 'sha384-bjyGPfbij8/NDKJhSGZNP/khQVgtHUE5exjm4Ydllo42FwIgYsdLO2lXGmRBf5Mz']
  };
  var FONT_CSS = [
    'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
    'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;600;700&display=swap'
  ];

  /* 책 전체가 함께 쓰는 수식 매크로. 뜻은 docs/glossary.md의 "표기" 절에 적는다. */
  var MACROS = {
    '\\R': '\\mathbb{R}',
    '\\N': '\\mathbb{N}',
    '\\Z': '\\mathbb{Z}',
    '\\Q': '\\mathbb{Q}',
    '\\eps': '\\varepsilon',
    '\\abs': '\\left|#1\\right|'
  };

  /* 화면에 보이는 글자. */
  var TEXT = {
    ko: {
      book: '수학이라는 언어',
      status: { planned: '준비 중', draft: '초안', review: '검토 중', verified: '검증 완료', published: '공개' },
      prefs: {
        theme: { label: '화면', options: [['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']] },
        font: { label: '본문 글꼴', options: [['sans', '고딕'], ['serif', '명조']] },
        size: { label: '글자 크기', options: [['s', '작게'], ['m', '보통'], ['l', '크게']] }
      },
      settings: '읽기 설정',
      nav: '책 전체',
      map: '지도',
      other: { lang: 'en', label: 'English' },
      supplement: '보충',
      readerOf: '읽는 사람: ',
      parentChapter: '이 보충이 딸린 장',
      readFirst: '먼저 읽으면 좋은 장',
      plannedNote: ' (준비 중)',
      readNote: ' (읽음)',
      marked: '읽음으로 표시했습니다 (누르면 취소)',
      mark: '여기까지 읽었습니다',
      goNext: '다음에 갈 곳',
      backToChapter: '본문으로 돌아가기',
      prevChapter: '이전 장',
      nextChapter: '다음 장',
      wholeBook: '전체 보기',
      whereAmI: '지도에서 내 위치 보기'
    },
    en: {
      book: 'Math as Language',
      status: { planned: 'In preparation', draft: 'Draft', review: 'In review', verified: 'Verified', published: 'Published' },
      prefs: {
        theme: { label: 'Theme', options: [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']] },
        font: { label: 'Body font', options: [['sans', 'Sans-serif'], ['serif', 'Serif']] },
        size: { label: 'Text size', options: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']] }
      },
      settings: 'Settings',
      nav: 'Whole book',
      map: 'Map',
      other: { lang: 'ko', label: '한국어' },
      supplement: 'Supplement',
      readerOf: 'Written for: ',
      parentChapter: 'This supplement belongs to',
      readFirst: 'Good to read first',
      plannedNote: ' (in preparation)',
      readNote: ' (read)',
      marked: 'Marked as read (tap to undo)',
      mark: 'I have read this far',
      goNext: 'Where to go next',
      backToChapter: 'Back to the chapter',
      prevChapter: 'Previous chapter',
      nextChapter: 'Next chapter',
      wholeBook: 'Whole book',
      whereAmI: 'See where you are on the map'
    }
  }[LANG];
  var STATUS_LABEL = TEXT.status;

  /* ---------- 저장소 ---------- */

  var store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem('mathbook.' + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try {
        localStorage.setItem('mathbook.' + key, JSON.stringify(value));
      } catch (e) { /* 저장할 수 없는 환경에서는 설정이 유지되지 않을 뿐이다 */ }
    }
  };

  /* ---------- 읽기 설정 ---------- */

  var PREFS = TEXT.prefs;
  var PREF_DEFAULT = { theme: 'auto', font: 'sans', size: 'm' };

  function getPref(name) {
    return store.get('pref.' + name, PREF_DEFAULT[name]);
  }

  function applyPrefs() {
    var el = document.documentElement;
    Object.keys(PREFS).forEach(function (name) {
      var value = getPref(name);
      if (value === PREF_DEFAULT[name]) el.removeAttribute('data-' + name);
      else el.setAttribute('data-' + name, value);
    });
  }

  /* ---------- 외부 자원 ---------- */

  function addStylesheet(href, integrity) {
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    if (integrity) {
      link.integrity = integrity;
      link.crossOrigin = 'anonymous';
    }
    document.head.appendChild(link);
  }

  function loadScript(src, integrity) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.integrity = integrity;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = function () { reject(new Error('불러오지 못함: ' + src)); };
      document.head.appendChild(s);
    });
  }

  function renderMath() {
    return loadScript(KATEX_BASE + KATEX_FILES.js[0], KATEX_FILES.js[1])
      .then(function () { return loadScript(KATEX_BASE + KATEX_FILES.auto[0], KATEX_FILES.auto[1]); })
      .then(function () {
        window.renderMathInElement(document.body, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          macros: MACROS,
          throwOnError: false
        });
        glueParticles();
        document.documentElement.setAttribute('data-math', 'done');
      })
      .catch(function (err) {
        document.documentElement.setAttribute('data-math', 'failed');
        console.error(err);
      });
  }

  /* "$h$는"처럼 수식 바로 뒤에 붙은 조사가 다음 줄로 떨어지지 않게 수식과 묶는다. */
  function glueParticles() {
    document.querySelectorAll('span.katex').forEach(function (inner) {
      if (inner.parentNode.classList.contains('katex-display')) return;
      // 긴 수식은 연산자 자리에서 줄이 바뀔 수 있어야 하므로, 한 덩어리로 된 짧은 수식만 묶는다.
      if (inner.querySelectorAll('.katex-html > .base').length !== 1) return;
      // auto-render는 수식을 이름 없는 span으로 한 번 더 감싼다. 그 바깥 span의 뒤를 본다.
      var math = inner.parentNode.childNodes.length === 1 && inner.parentNode.tagName === 'SPAN' ? inner.parentNode : inner;
      var next = math.nextSibling, prev = math.previousSibling;
      var lead = next && next.nodeType === 3 ? /^[^\s]{1,6}/.exec(next.nodeValue) : null;
      var open = prev && prev.nodeType === 3 ? /["'(]$/.exec(prev.nodeValue) : null; // 수식 앞의 여는 따옴표와 괄호
      if (!lead && !open) return;
      var glue = document.createElement('span');
      glue.className = 'math-glue';
      math.parentNode.insertBefore(glue, math);
      if (open) {
        glue.appendChild(document.createTextNode(open[0]));
        prev.nodeValue = prev.nodeValue.slice(0, -1);
      }
      glue.appendChild(math);
      if (lead) {
        glue.appendChild(document.createTextNode(lead[0]));
        next.nodeValue = next.nodeValue.slice(lead[0].length);
      }
    });
  }

  /* ---------- 책의 색인과 진도 ---------- */

  var indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch(HOME + 'data/index.json').then(function (res) {
        if (!res.ok) throw new Error('data/index.json: HTTP ' + res.status);
        return res.json();
      });
    }
    return indexPromise;
  }

  function getProgress() {
    return store.get('progress', { read: {}, current: null });
  }

  function setRead(pageId, isRead) {
    var p = getProgress();
    if (isRead) p.read[pageId] = new Date().toISOString().slice(0, 10);
    else delete p.read[pageId];
    store.set('progress', p);
  }

  function setCurrent(pageId) {
    var p = getProgress();
    p.current = pageId;
    store.set('progress', p);
  }

  /* 독자 기준으로 장의 상태를 정한다.
   * planned: 아직 쓰지 않은 장 / read: 읽음 / current: 마지막으로 펼친 장
   * open: 선행 장을 모두 읽어 지금 읽을 수 있는 장 / later: 선행 장이 남은 장
   * 선행 장이 아직 준비 중이면 읽을 수 없으므로, 읽은 것으로 보고 넘어간다. */
  function readerStates(index) {
    var progress = getProgress();
    var byId = {};
    index.pages.forEach(function (p) { byId[p.id] = p; });
    var states = {};
    index.pages.forEach(function (p) {
      if (p.status === 'planned') { states[p.id] = 'planned'; return; }
      if (progress.read[p.id]) { states[p.id] = 'read'; return; }
      if (progress.current === p.id) { states[p.id] = 'current'; return; }
      var needs = p.kind === 'supplement' ? [p.parent] : p.requires_pages;
      var ready = needs.every(function (id) {
        return progress.read[id] || byId[id].status === 'planned';
      });
      states[p.id] = ready ? 'open' : 'later';
    });
    return states;
  }

  /* ---------- 화면 조각 ---------- */

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }

  function pageUrl(page) {
    return ROOT + page.path;
  }

  function buildSettings() {
    var panel = h('div', { class: 'settings-panel', hidden: '' });
    Object.keys(PREFS).forEach(function (name) {
      var group = h('div', { class: 'settings-group', role: 'group', 'aria-label': PREFS[name].label }, [
        h('span', { class: 'settings-label', text: PREFS[name].label })
      ]);
      PREFS[name].options.forEach(function (opt) {
        var btn = h('button', { type: 'button', text: opt[1], 'aria-pressed': String(getPref(name) === opt[0]) });
        btn.addEventListener('click', function () {
          store.set('pref.' + name, opt[0]);
          applyPrefs();
          group.querySelectorAll('button').forEach(function (b) {
            b.setAttribute('aria-pressed', String(b === btn));
          });
        });
        group.appendChild(btn);
      });
      panel.appendChild(group);
    });
    var toggle = h('button', { type: 'button', class: 'settings-toggle', 'aria-expanded': 'false', text: TEXT.settings });
    toggle.addEventListener('click', function () {
      var open = panel.hasAttribute('hidden');
      if (open) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', function (e) {
      if (!panel.hasAttribute('hidden') && !panel.contains(e.target) && e.target !== toggle) {
        panel.setAttribute('hidden', '');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    return h('div', { class: 'settings' }, [toggle, panel]);
  }

  /* 지금 페이지의 다른 언어판 주소. */
  function otherLanguageUrl() {
    var path = location.href.split(/[?#]/)[0].slice(ROOT.length);
    if (path === '' || path.slice(-1) === '/') path += 'index.html';
    return ROOT + (LANG === 'en' ? path.replace(/^en\//, '') : 'en/' + path);
  }

  function buildTopbar() {
    var bar = h('header', { class: 'topbar' }, [
      h('a', { class: 'brand', href: HOME + 'index.html', text: TEXT.book }),
      h('nav', { class: 'topnav', 'aria-label': TEXT.nav }, [
        h('a', { href: HOME + 'map.html', text: TEXT.map }),
        buildSettings(),
        h('a', { class: 'lang-switch', href: otherLanguageUrl(), hreflang: TEXT.other.lang, lang: TEXT.other.lang, text: TEXT.other.label })
      ])
    ]);
    var meter = h('div', { class: 'read-meter', 'aria-hidden': 'true' }, [h('span')]);
    document.body.insertBefore(meter, document.body.firstChild);
    document.body.insertBefore(bar, document.body.firstChild);
    var fill = meter.firstChild;
    function update() {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      fill.style.width = (max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0) + '%';
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* 본문 페이지(장, 보충)에 색인에서 온 정보를 붙인다. */
  function decoratePage(index, page) {
    var article = document.querySelector('article');
    var head = article.querySelector('.chapter-head');
    var byId = {};
    index.pages.forEach(function (p) { byId[p.id] = p; });
    var part = index.parts.filter(function (x) { return x.id === page.part; })[0];
    var course = (index.courses || []).filter(function (c) {
      return page.order != null && page.order >= c.first_order && page.order <= c.last_order;
    })[0];

    var eyebrow = h('p', { class: 'eyebrow' }, [
      h('span', { text: (part ? part.title : '') + (page.kind === 'supplement' ? ' · ' + TEXT.supplement : '') }),
      course ? h('span', { class: 'course', title: TEXT.readerOf + course.reader, text: course.title }) : null,
      page.status !== 'published'
        ? h('span', { class: 'status status-' + page.status, text: STATUS_LABEL[page.status] })
        : null
    ]);
    head.insertBefore(eyebrow, head.firstChild);

    if (page.kind === 'supplement') {
      var parent = byId[page.parent];
      head.appendChild(h('p', { class: 'prereq' }, [
        h('span', { class: 'prereq-label', text: TEXT.parentChapter }),
        h('a', { href: pageUrl(parent), text: parent.title })
      ]));
    } else if (page.requires_pages.length) {
      var progress = getProgress();
      var box = h('p', { class: 'prereq' }, [h('span', { class: 'prereq-label', text: TEXT.readFirst })]);
      page.requires_pages.forEach(function (id) {
        var dep = byId[id];
        var cls = dep.status === 'planned' ? 'planned' : (progress.read[id] ? 'read' : 'unread');
        var note = cls === 'planned' ? TEXT.plannedNote : (cls === 'read' ? TEXT.readNote : '');
        box.appendChild(h('a', { class: 'chip chip-' + cls, href: pageUrl(dep), text: dep.title + note }));
      });
      head.appendChild(box);
    }

    if (page.status === 'planned') return;

    var foot = h('footer', { class: 'chapter-foot' });
    var readBtn = h('button', { type: 'button', class: 'read-toggle' });
    function paint() {
      var isRead = Boolean(getProgress().read[page.id]);
      readBtn.textContent = isRead ? TEXT.marked : TEXT.mark;
      readBtn.setAttribute('aria-pressed', String(isRead));
    }
    readBtn.addEventListener('click', function () {
      setRead(page.id, !getProgress().read[page.id]);
      paint();
    });
    paint();
    foot.appendChild(readBtn);

    var links = h('nav', { class: 'foot-links', 'aria-label': TEXT.goNext });
    if (page.kind === 'supplement') {
      links.appendChild(footLink(TEXT.backToChapter, byId[page.parent]));
    } else {
      var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
      var i = chapters.map(function (p) { return p.id; }).indexOf(page.id);
      if (i > 0) links.appendChild(footLink(TEXT.prevChapter, chapters[i - 1]));
      if (i < chapters.length - 1) links.appendChild(footLink(TEXT.nextChapter, chapters[i + 1]));
      page.supplements.forEach(function (id) { links.appendChild(footLink(TEXT.supplement, byId[id])); });
    }
    links.appendChild(h('a', { class: 'foot-link', href: HOME + 'map.html' }, [
      h('span', { class: 'foot-kind', text: TEXT.wholeBook }),
      h('span', { class: 'foot-title', text: TEXT.whereAmI })
    ]));
    foot.appendChild(links);
    article.appendChild(foot);

    if (page.kind === 'chapter') setCurrent(page.id);
  }

  function footLink(kind, page) {
    var planned = page.status === 'planned';
    return h('a', { class: 'foot-link' + (planned ? ' is-planned' : ''), href: pageUrl(page) }, [
      h('span', { class: 'foot-kind', text: kind + (planned ? ' · ' + STATUS_LABEL.planned : '') }),
      h('span', { class: 'foot-title', text: page.title })
    ]);
  }

  function init() {
    buildTopbar();
    var mathDone = renderMath();
    var path = location.href.split(/[?#]/)[0].slice(ROOT.length) || 'index.html';
    loadIndex().then(function (index) {
      var page = index.pages.filter(function (p) { return p.path === path; })[0];
      if (page && document.querySelector('article .chapter-head')) {
        decoratePage(index, page);
      }
    }).catch(function (err) {
      // file://로 열면 fetch가 막힌다. 본문은 그대로 읽을 수 있으므로 안내만 남긴다.
      console.warn('색인을 읽지 못해 장 사이 이동을 만들지 못했습니다. 로컬 서버로 여세요.', err);
    });
    return mathDone;
  }

  applyPrefs();
  var icon = document.createElement('link');
  icon.rel = 'icon';
  icon.href = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0d6a61"/>' +
    '<text x="32" y="47" font-size="42" font-family="Georgia,serif" text-anchor="middle" fill="#fffdf8">∀</text></svg>');
  document.head.appendChild(icon);
  FONT_CSS.forEach(function (href) { addStylesheet(href); });
  addStylesheet(KATEX_BASE + KATEX_FILES.css[0], KATEX_FILES.css[1]);

  window.Book = {
    root: ROOT,
    lang: LANG,
    home: HOME,
    loadIndex: loadIndex,
    getProgress: getProgress,
    readerStates: readerStates,
    statusLabel: STATUS_LABEL,
    store: store,
    h: h,
    pageUrl: pageUrl
  };

  document.addEventListener('DOMContentLoaded', init);
})();
