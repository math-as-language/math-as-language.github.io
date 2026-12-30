/* 모든 페이지가 공유하는 스크립트.
 * - 읽기 설정(화면 밝기, 본문 글꼴, 글자 크기)을 적용한다.
 * - 글꼴과 KaTeX를 고정된 버전으로 불러와 $...$, $$...$$ 수식을 렌더링한다.
 * - data/index.json을 읽어 차례, 선행 장 목록, 장 끝의 지도와 이전/다음 장 이동을 만든다.
 * - 장과 딸린 페이지의 소제목에 절 번호(1, 1.1, …)를 붙인다.
 * - 읽은 장을 localStorage에 기록한다.
 * - 같은 페이지의 다른 언어판(한국어판 site/, 영어판 site/en/)으로 가는 링크를 단다. 두 판은 파일 이름이 같다.
 * <head>에서 defer 없이 불러야 한다. 화면이 그려지기 전에 밝기 설정을 적용하기 위해서다.
 */
(function () {
  'use strict';

  var ROOT = new URL('../../', document.currentScript.src).href;
  /* 영어판 페이지는 <html lang="en">이다. 표지, 지도, 색인은 그 언어판의 폴더(HOME)에 있다. */
  var LANG = /^en\b/i.test(document.documentElement.lang) ? 'en' : 'ko';
  var EDITION = LANG === 'en' ? 'en/' : '';
  var HOME = ROOT + EDITION;
  var PATH = location.href.split(/[?#]/)[0].slice(ROOT.length);
  if (!PATH || PATH.endsWith('/')) PATH += 'index.html';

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

  /* 책 전체가 함께 쓰는 수식 매크로. */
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
      map: '과목',
      study: '내 학습',
      cover: '표지',
      contents: '목록',
      closeContents: '목록 닫기',
      contentsLoading: '목록을 불러오는 중입니다.',
      contentsFailed: '목록을 불러오지 못했습니다.',
      allCourses: '전체 과목',
      manageStudy: '학습 관리',
      planBar: '내 학습 {n} / {total}',
      planPrev: '학습 순서의 이전 장',
      planNext: '학습 순서의 다음 장',
      pathHere: '이 장까지의 학습 경로',
      onMap: '과목 지도에서 보기',
      skipSchool: '학교 과정 제외',
      contentsKey: '표시의 뜻',
      skip: '본문으로 바로 가기',
      reader: { read: '읽음', current: '읽는 중', open: '지금 읽을 수 있음', later: '먼저 읽을 장이 남음', planned: '준비 중' },
      other: { lang: 'en', label: 'English', short: 'EN' },
      language: '언어',
      supplement: '보충',
      exercises: '연습문제',
      answers: '정답',
      readerOf: '읽는 사람: ',
      parentChapter: '이 보충이 딸린 장',
      practiceChapter: '이 문제가 딸린 장',
      readFirst: '먼저 읽으면 좋은 장',
      plannedNote: ' (준비 중)',
      readNote: ' (읽음)',
      marked: '읽음으로 표시했습니다 (누르면 취소)',
      mark: '여기까지 읽었습니다',
      goNext: '다음에 갈 곳',
      following: '이 장이 여는 장',
      noBefore: '없습니다. 이 장부터 읽어도 됩니다.',
      noAfter: '아직 없습니다.',
      backToChapter: '본문으로 돌아가기',
      prevChapter: '이전 장',
      nextChapter: '다음 장',
      fullMap: '지도 전체에서 보기',
      chapterContents: '이 장의 목차',
      supplementContents: '이 보충의 목차',
      toTop: '맨 위로',
      headingLink: '이 소제목의 주소',
      courseProgress: '본문이 있는 장 {total}개 가운데 {read}개를 읽었습니다.',
      search: '찾기',
      searchTitle: '책에서 찾기',
      searchShortcut: '찾기 (/ 또는 {key})',
      searchPlaceholder: '장 번호, 제목, 질문, 본문의 낱말',
      searchHint: '띄어쓰기와 대소문자는 가리지 않습니다. 낱말을 띄어 여러 개 쓰면 모두 들어 있는 곳을 찾습니다.',
      searchClose: '찾기 닫기',
      searchResults: '찾은 것',
      searchPages: '장과 보충',
      searchBody: '본문',
      searchCount: '장과 보충 {pages}개, 본문 {places}곳',
      searchNone: '찾은 것이 없습니다.',
      searchMore: '본문은 앞의 {shown}곳만 보입니다. 낱말을 더 쓰면 좁혀집니다.',
      searchLoading: '본문을 불러오는 중입니다. 그동안은 장 번호, 제목, 질문만 찾습니다.',
      searchLocal: '이 사본에서는 장 번호, 제목, 질문만 찾습니다. 본문까지 찾으려면 공개 사이트에서 찾으세요.',
      searchFailed: '본문을 불러오지 못해 장 번호, 제목, 질문만 찾습니다.',
      searchNoIndex: '색인을 읽지 못해 찾을 수 없습니다.',
      chapterNumber: /^(\d{1,3})\s*장?$/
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
      map: 'Courses',
      study: 'My study',
      cover: 'Cover',
      contents: 'Browse',
      closeContents: 'Close the list',
      contentsLoading: 'Loading the list.',
      contentsFailed: 'Could not load the list.',
      allCourses: 'All courses',
      manageStudy: 'Manage study plans',
      planBar: 'My study {n} / {total}',
      planPrev: 'Previous in your plan',
      planNext: 'Next in your plan',
      pathHere: 'Learning path to this chapter',
      onMap: 'See on the course map',
      skipSchool: 'Leave out school chapters',
      contentsKey: 'Status marks',
      skip: 'Skip to content',
      reader: { read: 'Read', current: 'Reading', open: 'Ready to read', later: 'Read earlier chapters first', planned: 'In preparation' },
      other: { lang: 'ko', label: '한국어', short: 'KO' },
      language: 'Language',
      supplement: 'Supplement',
      exercises: 'Exercises',
      answers: 'Answers',
      readerOf: 'Written for: ',
      parentChapter: 'This supplement belongs to',
      practiceChapter: 'These exercises belong to',
      readFirst: 'Good to read first',
      plannedNote: ' (in preparation)',
      readNote: ' (read)',
      marked: 'Marked as read (tap to undo)',
      mark: 'I have read this far',
      goNext: 'Where to go next',
      following: 'Chapters this one opens',
      noBefore: 'None. You can start here.',
      noAfter: 'None yet.',
      backToChapter: 'Back to the chapter',
      prevChapter: 'Previous chapter',
      nextChapter: 'Next chapter',
      fullMap: 'See it on the full map',
      chapterContents: 'In this chapter',
      supplementContents: 'In this supplement',
      toTop: 'Back to top',
      headingLink: 'Link to this section',
      courseProgress: '{read} of {total} written chapters read.',
      search: 'Search',
      searchTitle: 'Search the book',
      searchShortcut: 'Search (/ or {key})',
      searchPlaceholder: 'Chapter number, title, question or words',
      searchHint: 'Capital letters and spacing do not matter. With several words, you get the places that have all of them.',
      searchClose: 'Close search',
      searchResults: 'Results',
      searchPages: 'Chapters and supplements',
      searchBody: 'In the text',
      searchCount: 'Chapters and supplements: {pages}. Places in the text: {places}.',
      searchNone: 'No results.',
      searchMore: 'Showing the first {shown} places in the text. Add words to narrow it down.',
      searchLoading: 'Loading the text. Until then, only chapter numbers, titles and questions are searched.',
      searchLocal: 'This copy searches only chapter numbers, titles and questions. Use the public site to search the text too.',
      searchFailed: 'Could not load the text, so only chapter numbers, titles and questions are searched.',
      searchNoIndex: 'Could not load the index, so search does not work here.',
      chapterNumber: /^(?:chapter|ch\.?)?\s*(\d{1,3})$/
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

  /* book.css와 같은 폭에서 본문 옆에 차례를 둔다. */
  var WIDE_CONTENTS = window.matchMedia('(min-width: 1120px)');
  /* 지도와 내 학습 페이지는 화면에 과목 목록이 따로 있어 왼쪽 목록을 두지 않는다. */
  var standalone = PATH === EDITION + 'map.html' || PATH === EDITION + 'study.html';
  var contentsPref = 'contents.shown';
  var contentsShown = !standalone && store.get(contentsPref, true);

  function applyContentsPref() {
    document.documentElement.setAttribute('data-contents', contentsShown ? 'shown' : 'hidden');
  }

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
      if (integrity) {
        s.integrity = integrity;
        s.crossOrigin = 'anonymous';
      }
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
        fitDisplayMath();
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

  /* 칸보다 조금 넓은 따로 놓은 식은 칸 폭에 맞게 줄인다. 둘레 글자보다 작게는 줄이지 않으므로,
     그보다 넓은 식은 지금처럼 그 자리에서 가로로 밀어 본다. */
  var refitDisplayMath = function () {};
  function fitDisplayMath() {
    // 표 칸은 안의 식에 따라 폭이 바뀌어, 식을 줄이면 칸이 다시 좁아진다. 표 안의 식은 표와 함께 밀어 본다.
    var boxes = Array.prototype.slice.call(document.querySelectorAll('.katex-display'))
      .filter(function (box) { return !box.closest('td, th'); });
    if (!boxes.length) return;
    function keyOf(box) {
      return box.clientWidth + '/' + getComputedStyle(box.parentElement).fontSize;
    }
    function fit(list) {
      list.forEach(function (box) { box.style.fontSize = ''; });
      var sizes = list.map(function (box) {
        var math = box.querySelector('.katex');
        return {
          key: keyOf(box), have: box.clientWidth, need: box.scrollWidth,
          least: math ? parseFloat(getComputedStyle(box.parentElement).fontSize) / parseFloat(getComputedStyle(math).fontSize) : 1
        };
      });
      list.forEach(function (box, i) {
        var s = sizes[i];
        box.fitKey = s.key;
        if (!s.have || s.need <= s.have || s.least >= 1) return;
        // 식의 폭은 글자 크기에 꼭 비례하지 않는다(글자 폭을 픽셀에 맞추는 화면이 있다). 그래서 비율로 한 번에 정하지 않고
        // 들어갈 때까지 조금씩 더 줄여 본다. 둘레 글자 크기까지 줄여도 넘치면 원래 크기로 두고 밀어 보게 한다.
        var scale = Math.max(s.least, s.have / s.need);
        for (var n = 0; n < 20; n++) {
          box.style.fontSize = Math.floor(scale * 1000) / 10 + '%';
          var need = box.scrollWidth;
          if (need <= s.have) return;
          if (scale <= s.least) break;
          scale = Math.max(s.least, Math.min(scale - 0.005, scale * s.have / need));
        }
        box.style.fontSize = '';
      });
    }
    fit(boxes);
    // 읽기 설정의 글꼴은 자간을 바꾸어 칸의 크기는 그대로 둔 채 식의 폭을 바꾼다.
    refitDisplayMath = function () { requestAnimationFrame(function () { fit(boxes); }); };
    // 창 폭, 읽기 설정의 글자 크기, 접힌 칸이 바뀌면 다시 맞춘다. 다음 화면에서 맞춰야 관찰이 끝없이 되풀이되지 않는다.
    var pending = new Set(), frame = 0;
    var observer = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        if (keyOf(entry.target) !== entry.target.fitKey) pending.add(entry.target);
      });
      if (pending.size && !frame) {
        frame = requestAnimationFrame(function () {
          frame = 0;
          var list = Array.from(pending);
          pending.clear();
          fit(list);
        });
      }
    });
    boxes.forEach(function (box) { observer.observe(box); });
    // KaTeX 글꼴이 늦게 오면 식의 폭이 바뀐다.
    if (document.fonts) {
      document.fonts.ready.then(function () { fit(boxes); });
      document.fonts.addEventListener('loadingdone', function () { fit(boxes); });
    }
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
    window.dispatchEvent(new Event('book:progress'));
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
    // 준비 중인 선행 장은 읽을 수 없으므로 건너뛰되, 그 장의 선행 장은 읽어야 한다.
    // A -> B(준비 중) -> C에서 A를 읽지 않았으면 C는 아직 읽을 수 없다.
    var done = {};
    function satisfied(id) {
      if (progress.read[id]) return true;
      if (byId[id].status !== 'planned') return false;
      if (!(id in done)) {
        done[id] = false;
        done[id] = byId[id].requires_pages.every(satisfied);
      }
      return done[id];
    }
    index.pages.forEach(function (p) {
      if (p.status === 'planned') { states[p.id] = 'planned'; return; }
      if (progress.read[p.id]) { states[p.id] = 'read'; return; }
      if (progress.current === p.id) { states[p.id] = 'current'; return; }
      var needs = p.kind === 'supplement' ? [p.parent] : p.requires_pages;
      var ready = needs.every(satisfied);
      states[p.id] = ready ? 'open' : 'later';
    });
    return states;
  }

  /* 과목 목록과 학습 계획(library.js)을 불러온다. 불러온 뒤에는 Book.loadCatalog와 Book.plans를 쓸 수 있다. */
  var libraryPromise = null;
  function ready() {
    if (!libraryPromise) libraryPromise = loadScript(ROOT + 'assets/js/library.js');
    return libraryPromise;
  }

  function pageMap(index) {
    if (!index.byId) index.byId = new Map(index.pages.map(function (p) { return [p.id, p]; }));
    return index.byId;
  }

  /* ---------- 화면 조각 ---------- */

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function pageUrl(page) {
    return ROOT + page.path;
  }

  function icon(path, className) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', className);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var line = document.createElementNS(ns, 'path');
    line.setAttribute('d', path);
    svg.appendChild(line);
    return svg;
  }

  function buildSettings() {
    var panel = h('div', { class: 'settings-panel', id: 'book-settings', role: 'dialog', 'aria-label': TEXT.settings, hidden: '' });
    Object.keys(PREFS).forEach(function (name) {
      var group = h('div', { class: 'settings-group', role: 'group', 'aria-label': PREFS[name].label }, [
        h('span', { class: 'settings-label', text: PREFS[name].label })
      ]);
      PREFS[name].options.forEach(function (opt) {
        var btn = h('button', { type: 'button', text: opt[1], 'aria-pressed': String(getPref(name) === opt[0]) });
        btn.addEventListener('click', function () {
          store.set('pref.' + name, opt[0]);
          applyPrefs();
          refitDisplayMath();
          group.querySelectorAll('button').forEach(function (b) {
            b.setAttribute('aria-pressed', String(b === btn));
          });
        });
        group.appendChild(btn);
      });
      panel.appendChild(group);
    });
    // 좁은 휴대폰 화면에서는 상단 바에서 언어 링크를 빼고 여기에 둔다(book.css).
    panel.appendChild(h('div', { class: 'settings-group is-language' }, [
      h('span', { class: 'settings-label', text: TEXT.language }),
      h('a', { class: 'lang-switch', href: otherLanguageUrl(), hreflang: TEXT.other.lang, lang: TEXT.other.lang, text: TEXT.other.label })
    ]));
    var toggle = h('button', {
      type: 'button', class: 'settings-toggle', 'aria-expanded': 'false',
      'aria-controls': panel.id, 'aria-haspopup': 'dialog'
    }, [
      icon('M4 7h16M4 17h16M9 4v6m6 4v6', 'control-icon'),
      h('span', { class: 'settings-text', text: TEXT.settings })
    ]);
    function setOpen(open) {
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    }
    toggle.addEventListener('click', function () {
      var open = panel.hidden;
      setOpen(open);
      if (open) (panel.querySelector('button[aria-pressed="true"]') || panel.querySelector('button')).focus();
    });
    var settings = h('div', { class: 'settings' }, [toggle, panel]);
    document.addEventListener('click', function (e) {
      if (!panel.hidden && !settings.contains(e.target)) setOpen(false);
    });
    settings.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !settings.contains(e.relatedTarget)) setOpen(false);
    });
    settings.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) {
        e.preventDefault();
        setOpen(false);
        toggle.focus({ preventScroll: true });
      }
    });
    return settings;
  }

  function makeContentsLink(path, attrs, children) {
    attrs.href = ROOT + path;
    if (PATH === path) attrs['aria-current'] = 'page';
    return h('a', attrs, children);
  }

  var STATUS_MARKS = {
    read: 'm5 12 4 4L19 6',
    current: 'M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
    open: 'M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
    later: 'M6 12h12',
    planned: 'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
    draft: 'm7 17 10-10',
    review: 'M7 7h10v10H7z',
    verified: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM8 12l3 3 5-6',
    published: 'M7 7h10v10H7z'
  };

  function statusMark(state, tooltip) {
    var attrs = { class: 'status-mark', 'data-state': state, 'aria-hidden': 'true' };
    if (tooltip) attrs.title = TEXT.reader[state] || STATUS_LABEL[state];
    return h('span', attrs, [icon(STATUS_MARKS[state], 'control-icon')]);
  }

  function contentsPageLink(page, number, state) {
    // 목록에는 제목의 앞부분만 한 줄로 보이고, 부제까지의 전체 제목은 마우스를 올리면 보인다.
    return makeContentsLink(page.path, { class: 'contents-link', 'data-id': page.id, 'data-state': state, title: page.title }, [
      page.parent ? null : h('span', { class: 'contents-number', text: String(number) }),
      h('span', { class: 'contents-label' }, [
        page.kind === 'supplement' ? h('span', { class: 'contents-supplement-label', text: TEXT.supplement }) : null,
        h('span', { class: 'contents-title', text: page.kind === 'chapter' ? shortTitle(page) : page.title }),
        h('span', { class: 'contents-state visually-hidden', text: TEXT.reader[state] })
      ]),
      statusMark(state, true)
    ]);
  }

  function buildContents(toggle, main) {
    var courses = h('div', { class: 'contents-courses' }, [
      h('p', { class: 'contents-message', role: 'status', text: TEXT.contentsLoading })
    ]);
    var key = h('ul', { class: 'contents-key', role: 'list', 'aria-label': TEXT.contentsKey, hidden: '' },
      Object.keys(TEXT.reader).map(function (state) {
        return h('li', {}, [statusMark(state), h('span', { text: TEXT.reader[state] })]);
      }));
    var nav = h('nav', { 'aria-label': TEXT.contents, class: 'contents-nav' }, [
      h('div', { class: 'contents-home' }, [
        makeContentsLink(EDITION + 'index.html', { text: TEXT.cover }),
        makeContentsLink(EDITION + 'map.html', { text: TEXT.map }),
        makeContentsLink(EDITION + 'study.html', { text: TEXT.study })
      ]),
      courses, key
    ]);
    var close = h('button', { class: 'contents-close', type: 'button', 'aria-label': TEXT.closeContents }, [
      icon('m6 6 12 12M18 6 6 18', 'control-icon')
    ]);
    var panel = h('div', { class: 'contents-panel', id: 'book-contents' }, [
      h('div', { class: 'contents-heading' }, [
        h('h2', { id: 'contents-title', text: TEXT.contents }), close
      ]),
      nav
    ]);
    var drawer = h('dialog', { class: 'contents-drawer', id: 'contents-drawer', 'aria-labelledby': 'contents-title' });
    main.before(drawer);

    /* 목록 위에 붙어 있는 분야와 과목 줄의 높이. 그 아래로 가려지지 않게 장을 보인다. */
    function stickyHeight(el) {
      var total = 0;
      for (var body = el.closest('.contents-fold-body'); body; body = body.parentElement.closest('.contents-fold-body')) {
        var toggle = body.previousElementSibling;
        if (toggle && toggle.classList.contains('contents-course-toggle')) total += toggle.offsetHeight;
      }
      return total;
    }

    function revealCurrent() {
      var current = nav.querySelector('[aria-current="page"]');
      if (!current || !current.getClientRects().length) return;
      var bounds = nav.getBoundingClientRect();
      var row = current.getBoundingClientRect();
      var headingHeight = stickyHeight(current);
      if (row.top < bounds.top + headingHeight + 8 || row.bottom > bounds.bottom - 8) {
        nav.scrollTop += row.top - bounds.top - (nav.clientHeight + headingHeight - row.height) / 2;
      }
      revealItem(nav.querySelector('.contents-section[aria-current]'));
    }

    /* 지금 읽는 소제목이 차례 창 밖에 있으면 차례를 조금만 움직여 보이게 한다. */
    function revealItem(el) {
      if (!el || !el.getClientRects().length) return;
      var bounds = nav.getBoundingClientRect();
      var row = el.getBoundingClientRect();
      var top = bounds.top + stickyHeight(el) + 4;
      if (row.top < top) nav.scrollTop -= top - row.top;
      else if (row.bottom > bounds.bottom - 4) nav.scrollTop += row.bottom - bounds.bottom + 4;
    }

    function closeDrawer() {
      drawer.close();
      document.documentElement.removeAttribute('data-contents-drawer');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus({ preventScroll: true });
    }

    function placePanel() {
      var focused = document.activeElement;
      var insidePanel = panel.contains(focused);
      if (WIDE_CONTENTS.matches) {
        if (drawer.open) closeDrawer();
        drawer.before(panel);
        panel.hidden = !contentsShown;
        toggle.removeAttribute('aria-haspopup');
        toggle.setAttribute('aria-controls', panel.id);
        toggle.setAttribute('aria-expanded', String(contentsShown));
        if (insidePanel && !panel.hidden && focused !== close) focused.focus({ preventScroll: true });
        revealCurrent();
      } else {
        drawer.appendChild(panel);
        panel.hidden = false;
        toggle.setAttribute('aria-haspopup', 'dialog');
        toggle.setAttribute('aria-controls', drawer.id);
        toggle.setAttribute('aria-expanded', 'false');
        if (insidePanel) toggle.focus({ preventScroll: true });
      }
    }

    toggle.addEventListener('click', function () {
      if (WIDE_CONTENTS.matches) {
        contentsShown = !contentsShown;
        store.set(contentsPref, contentsShown);
        applyContentsPref();
        panel.hidden = !contentsShown;
        toggle.setAttribute('aria-expanded', String(contentsShown));
      } else {
        drawer.showModal();
        document.documentElement.setAttribute('data-contents-drawer', '');
        toggle.setAttribute('aria-expanded', 'true');
        close.focus({ preventScroll: true });
      }
      revealCurrent();
    });
    close.addEventListener('click', closeDrawer);
    nav.addEventListener('click', function (e) {
      var link = e.target.closest('a.contents-section');
      if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var isTop = link.classList.contains('is-top');
      // 넓은 화면의 소제목 링크는 브라우저가 옮긴다. 차례 창은 먼저 닫아야 본문이 움직인다.
      if (!drawer.open && !isTop) return;
      e.preventDefault();
      if (drawer.open) closeDrawer();
      if (isTop) {
        window.scrollTo(0, 0);
        main.focus({ preventScroll: true });
        if (location.hash) history.replaceState(null, '', location.href.split('#')[0]);
        return;
      }
      var id = link.getAttribute('href').slice(1);
      if (location.hash === '#' + id) document.getElementById(id).scrollIntoView();
      else location.hash = id;
    });
    drawer.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeDrawer();
    });
    drawer.addEventListener('click', function (e) {
      if (e.target === drawer) closeDrawer();
    });
    drawer.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var last = Array.from(panel.querySelectorAll('a[href], button')).reverse().find(function (el) {
        return !el.closest('[hidden]');
      });
      if (e.shiftKey ? document.activeElement === close : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : close).focus();
      }
    });
    WIDE_CONTENTS.addEventListener('change', placePanel);
    placePanel();

    /* 읽기 상태가 바뀌면 목록의 표시와 과목마다 읽은 장 수를 다시 칠한다. */
    var filled = null;
    function paintProgress() {
      if (!filled) return;
      var states = readerStates(filled.index);
      var read = getProgress().read;
      nav.querySelectorAll('.contents-link[data-id]').forEach(function (link) {
        var state = states[link.dataset.id];
        if (!state || link.dataset.state === state) return;
        link.dataset.state = state;
        link.querySelector('.status-mark').replaceWith(statusMark(state, true));
        link.querySelector('.contents-state').textContent = TEXT.reader[state];
      });
      var byId = pageMap(filled.index);
      filled.counts.forEach(function (row) {
        var written = row.ids.filter(function (id) { return byId.get(id).status !== 'planned'; });
        var done = written.filter(function (id) { return read[id]; }).length;
        row.count.hidden = !written.length;
        row.count.textContent = done + '/' + written.length;
        row.count.title = TEXT.courseProgress.replace('{total}', written.length).replace('{read}', done);
      });
    }
    window.addEventListener('book:progress', paintProgress);
    window.addEventListener('storage', function (e) {
      if (e.key === 'mathbook.progress') paintProgress();
    });

    /* 접었다 펴는 줄. 안의 목록은 처음 펼 때 만든다(장이 천 개가 넘는다). */
    function fold(title, className, open, extra, build) {
      var body = h('div', { class: 'contents-fold-body', hidden: '' });
      var button = h('button', { class: 'contents-course-toggle ' + className, type: 'button', 'aria-expanded': 'false' }, [
        h('span', { text: title }), extra, icon('m7 10 5 5 5-5', 'control-icon')
      ]);
      function setOpen(value) {
        if (value && !body.firstChild) build(body);
        body.hidden = !value;
        button.setAttribute('aria-expanded', String(value));
      }
      button.addEventListener('click', function () {
        setOpen(body.hidden);
        paintProgress();
      });
      setOpen(open);
      return [button, body];
    }

    return {
      fill: function (index, page, catalog) {
        var byId = pageMap(index);
        var current = page && (page.parent ? byId.get(page.parent) : page);
        var states = readerStates(index);
        var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
        chapters.sort(function (a, b) { return a.order - b.order; });
        var numbers = new Map(chapters.map(function (p, i) { return [p.id, i + 1]; }));
        var counts = [];
        filled = { index: index, counts: counts };

        function chapterList(ids) {
          return h('ol', { class: 'contents-list', role: 'list' }, ids.map(function (id) {
            var p = byId.get(id);
            var item = h('li', {}, [contentsPageLink(p, numbers.get(id), states[id])]);
            if (p !== current) return item;
            var below = p.supplements.map(function (x) { return contentsPageLink(byId.get(x), null, states[x]); });
            // 연습문제와 정답은 지금 그 페이지를 볼 때만 딸린 장 아래에 보인다.
            if (isPractice(page)) below.push(contentsPageLink(page, null, 'current'));
            if (below.length) {
              item.appendChild(h('ul', { class: 'contents-supplements' }, below.map(function (link) { return h('li', {}, [link]); })));
            }
            return item;
          }));
        }
        function counter(ids) {
          var count = h('span', { class: 'contents-progress', hidden: '' });
          counts.push({ ids: ids, count: count });
          return count;
        }

        courses.replaceChildren();
        var plan = window.Book.plans.active();
        var planIds = plan ? window.Book.plans.chapters(index, catalog, plan) : [];
        var inPlan = Boolean(current) && planIds.indexOf(current.id) >= 0;
        if (planIds.length) {
          courses.appendChild(h('section', { class: 'contents-course contents-study' }, [
            h('p', { class: 'contents-kicker', text: TEXT.study })
          ].concat(fold(window.Book.plans.name(index, catalog, plan), '', inPlan || !current, counter(planIds), function (body) {
            body.appendChild(chapterList(planIds));
            body.appendChild(h('a', { class: 'contents-more', href: HOME + 'study.html', text: TEXT.manageStudy }));
          }))));
        }
        var here = current ? catalog.primary(current) : null;
        courses.appendChild(h('p', { class: 'contents-kicker', text: TEXT.allCourses }));
        catalog.areas.forEach(function (area) {
          var open = Boolean(here) && !inPlan && here.area === area;
          courses.appendChild(h('section', { class: 'contents-course' }, fold(area.title, 'is-area', open, null, function (body) {
            area.courses.forEach(function (course) {
              var mine = here === course && !inPlan;
              fold(course.title, 'is-subject', mine, counter(course.chapters), function (inner) {
                inner.appendChild(chapterList(course.chapters));
              }).forEach(function (el) { body.appendChild(el); });
            });
          })));
        });
        key.hidden = false;
        paintProgress();
        revealCurrent();
        if (document.fonts) document.fonts.ready.then(revealCurrent);
      },
      showSections: function (items, label) {
        var link = nav.querySelector('.contents-link[aria-current="page"]');
        if (!link) return;
        link.after(h('ol', { class: 'contents-sections', role: 'list', 'aria-label': label }, items));
        revealCurrent();
      },
      revealItem: revealItem,
      fail: function () {
        courses.replaceChildren(h('p', { class: 'contents-message', role: 'status', text: TEXT.contentsFailed }));
      }
    };
  }

  /* ---------- 찾기 ---------- */

  var SEARCH_ICON = 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Zm5-2 4.5 4.5';
  var PAGE_LIMIT = 12;
  var PLACE_LIMIT = 30;
  var SNIPPET_MAX = 180;
  var INLINE_MATH = /\$[^$]*\$/g;
  var SENTENCE_END = /[.?!。][”"'’)\]]*(?=\s|$)/g;

  /* 찾을 때 비교하는 꼴. 수식($...$)은 글자 하나(\u0001)로 줄이고, 띄어쓰기를 지우고, 소문자로 쓴다.
   * 그래서 띄어쓰기와 대소문자는 결과를 바꾸지 않고, 수식 안의 글자나 수식을 가로지르는 말은 맞지 않는다. */
  function foldText(text) {
    return text.normalize('NFC').replace(INLINE_MATH, '\u0001').replace(/\s+/g, '').toLowerCase();
  }

  /* 찾는 말을 띄어 쓴 낱말로 나눈다. 결과는 낱말이 모두 들어 있는 곳이다. */
  function searchTerms(query) {
    return query.normalize('NFC').toLowerCase().split(/\s+/).map(function (term) {
      return term.replace(/[$\u0001]/g, '');
    }).filter(Boolean);
  }

  function mathSpans(text) {
    var spans = [], m;
    INLINE_MATH.lastIndex = 0;
    while ((m = INLINE_MATH.exec(text))) spans.push([m.index, m.index + m[0].length]);
    return spans;
  }

  /* text에서 낱말이 맞는 자리 [시작, 끝)들. foldText와 같은 꼴로 비교하고, 그 꼴의 글자마다 text의 자리를 적어 되돌린다. */
  function matchRanges(text, terms) {
    var math = mathSpans(text);
    var folded = '', at = [], k = 0;
    for (var i = 0; i < text.length; i++) {
      if (k < math.length && i === math[k][0]) {
        folded += '\u0001';
        at.push(i);
        i = math[k][1] - 1;
        k++;
        continue;
      }
      if (/\s/.test(text[i])) continue;
      var low = text[i].toLowerCase();
      for (var j = 0; j < low.length; j++) { folded += low[j]; at.push(i); }
    }
    var ranges = [];
    terms.forEach(function (term) {
      for (var from = 0, n; (n = folded.indexOf(term, from)) >= 0; from = n + term.length) {
        ranges.push([at[n], at[n + term.length - 1] + 1]);
      }
    });
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    ranges.forEach(function (r) {
      var last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else merged.push(r);
    });
    return { ranges: merged, math: math };
  }

  /* el에 text를 넣고 맞는 자리를 <mark>로 둘러싼 뒤 수식을 그린다. 맞는 자리는 수식 가운데에서 시작하거나 끝나지 않는다. */
  function fillMarked(el, text, ranges) {
    var pos = 0;
    ranges.forEach(function (r) {
      if (r[0] > pos) el.appendChild(document.createTextNode(text.slice(pos, r[0])));
      el.appendChild(h('mark', { text: text.slice(r[0], r[1]) }));
      pos = r[1];
    });
    if (pos < text.length) el.appendChild(document.createTextNode(text.slice(pos)));
    if (text.indexOf('$') >= 0 && window.renderMathInElement) {
      window.renderMathInElement(el, {
        delimiters: [{ left: '$', right: '$', display: false }], macros: MACROS, throwOnError: false
      });
    }
    return el;
  }

  function marked(attrs, text, terms) {
    return fillMarked(h('span', attrs), text, matchRanges(text, terms).ranges);
  }

  /* 단위(문단, 목록 항목 등) 하나에서 처음 맞는 곳이 든 문장을 고른다. 그 문장이 짧으면 앞 문장을 붙이고, 길면 맞는 곳
   * 앞뒤만 남긴다. 수식은 자르지 않고, '…'는 문장 가운데를 자른 쪽에만 붙인다. */
  function snippet(block, terms) {
    var found = matchRanges(block, terms);
    var math = found.math;
    var first = found.ranges.length ? found.ranges[0][0] : 0;
    function inMath(i) { return math.some(function (s) { return i > s[0] && i < s[1]; }); }
    var start = 0, end = block.length, m;
    SENTENCE_END.lastIndex = 0;
    while ((m = SENTENCE_END.exec(block))) {
      if (inMath(m.index)) continue;
      var cut = m.index + m[0].length;
      if (cut <= first) start = cut;
      else { end = cut; break; }
    }
    if (end - start < 70 && start > 0) {
      var before = 0;
      SENTENCE_END.lastIndex = 0;
      while ((m = SENTENCE_END.exec(block)) && m.index + m[0].length < start) {
        if (!inMath(m.index)) before = m.index + m[0].length;
      }
      if (end - before <= SNIPPET_MAX) start = before;
    }
    while (start < end && /\s/.test(block[start])) start++;
    var sentenceStart = start, sentenceEnd = end;
    if (end - start > SNIPPET_MAX) {
      var from = Math.max(start, first - 60);
      // 영어에서 낱말 가운데를 자르지 않도록 다음 띄어쓰기까지 민다.
      var space = block.slice(from, first).search(/\s/);
      if (from > start && space >= 0) from += space + 1;
      start = from;
      end = Math.min(end, start + SNIPPET_MAX);
      var back = block.slice(first, end).search(/\s\S*$/);
      if (end < block.length && back > 0) end = first + back;
    }
    math.forEach(function (s) {
      if (start > s[0] && start < s[1]) start = s[0];
      if (end > s[0] && end < s[1]) end = s[1];
    });
    while (start < end && /\s/.test(block[start])) start++;
    var lead = start > sentenceStart ? '…' : '', tail = end < sentenceEnd ? '…' : '';
    var ranges = found.ranges.filter(function (r) { return r[1] > start && r[0] < end; }).map(function (r) {
      return [Math.max(r[0], start) - start + lead.length, Math.min(r[1], end) - start + lead.length];
    });
    return fillMarked(h('span', { class: 'search-result-text' }), lead + block.slice(start, end).trimEnd() + tail, ranges);
  }

  /* 낱말이 가장 잘 맞는 단위. 낱말을 이은 말이 그대로 든 단위, 낱말이 모두 든 단위, 가장 많이 든 단위 순으로 고른다. */
  function bestBlock(place, terms) {
    var joined = terms.join('');
    var best = 0, bestScore = -1;
    place.folds.forEach(function (f, i) {
      var score = f.indexOf(joined) >= 0 ? terms.length + 1
        : terms.filter(function (t) { return f.indexOf(t) >= 0; }).length;
      if (score > bestScore) { best = i; bestScore = score; }
    });
    return place.blocks[best] || '';
  }

  function buildSearch() {
    var input = h('input', {
      type: 'text', class: 'search-input', id: 'book-search-input', role: 'combobox', autocomplete: 'off',
      autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'search', placeholder: TEXT.searchPlaceholder,
      'aria-labelledby': 'book-search-title', 'aria-describedby': 'book-search-hint', 'aria-autocomplete': 'list',
      'aria-expanded': 'false', 'aria-controls': 'book-search-results'
    });
    var close = h('button', { type: 'button', class: 'search-close', 'aria-label': TEXT.searchClose }, [
      icon('m6 6 12 12M18 6 6 18', 'control-icon')
    ]);
    var hint = h('p', { class: 'search-hint', id: 'book-search-hint', text: TEXT.searchHint });
    var status = h('p', { class: 'search-status', role: 'status' });
    var results = h('div', { class: 'search-results', id: 'book-search-results', role: 'listbox', 'aria-label': TEXT.searchResults });
    var note = h('p', { class: 'search-note', hidden: '' });
    var body = h('div', { class: 'search-body' }, [hint, status, results, note]);
    var dialog = h('dialog', { class: 'search-dialog', 'aria-labelledby': 'book-search-title' }, [
      h('div', { class: 'search-box' }, [
        h('div', { class: 'search-head' }, [
          h('h2', { class: 'visually-hidden', id: 'book-search-title', text: TEXT.searchTitle }),
          icon(SEARCH_ICON, 'control-icon'), input, close
        ]),
        body
      ])
    ]);
    document.body.appendChild(dialog);
    var toggle = h('button', {
      type: 'button', class: 'search-toggle', 'aria-haspopup': 'dialog',
      title: TEXT.searchShortcut.replace('{key}', /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl+K'),
      'aria-expanded': 'false', 'aria-keyshortcuts': '/ Control+K Meta+K'
    }, [icon(SEARCH_ICON, 'control-icon'), h('span', { class: 'search-text', text: TEXT.search })]);

    // 찾을 거리: 색인의 페이지(번호, 제목, 질문)와, 공개본에만 있는 본문(data/search.json).
    var pages = null, places = null, placesState = 'idle', prepared = null;
    var options = [], active = -1, timer = 0, opener = null;

    function prepare() {
      if (prepared) return prepared;
      prepared = Promise.all([loadIndex(), mapNodes()]).then(function (r) {
        var data = r[1].catalog(r[0]);
        function where(page) {
          var parent = page.kind === 'supplement' ? data.byId.get(page.parent) : null;
          return { number: data.numbers.get(page.id) || null, order: (parent || page).order + (parent ? .5 : 0) };
        }
        pages = r[0].pages.map(function (page) {
          var w = where(page);
          return { page: page, number: w.number, order: w.order, title: foldText(page.title), summary: foldText(page.summary) };
        });
        var meta = document.querySelector('meta[name="search-data"]');
        if (!meta) {
          placesState = 'local';
          return;
        }
        placesState = 'loading';
        fetch(HOME + meta.content).then(function (res) {
          if (!res.ok) throw new Error(meta.content + ': HTTP ' + res.status);
          return res.json();
        }).then(function (json) {
          var list = [];
          json.pages.forEach(function (item) {
            var page = data.byId.get(item.id);
            if (!page) return;
            var w = where(page);
            item.sections.forEach(function (s, i) {
              var blocks = s[2] ? s[2].split('\n') : [];
              var folds = blocks.map(foldText);
              list.push({
                page: page, number: w.number, order: w.order + i / 1000, id: s[0], heading: s[1],
                headingFold: foldText(s[1]), blocks: blocks, folds: folds, fold: folds.join('\n')
              });
            });
          });
          places = list;
          placesState = 'ready';
        }).catch(function (err) {
          placesState = 'failed';
          console.warn('찾기에 쓸 본문을 불러오지 못했습니다.', err);
        }).then(render);
      }).catch(function (err) {
        pages = false;
        console.warn('찾기에 쓸 색인을 읽지 못했습니다.', err);
      }).then(render);
      return prepared;
    }

    function findPages(terms, query) {
      var joined = terms.join('');
      var number = TEXT.chapterNumber.exec(query.trim().toLowerCase());
      number = number ? Number(number[1]) : null;
      var hits = [];
      pages.forEach(function (p) {
        function all(f) { return terms.every(function (t) { return f.indexOf(t) >= 0; }); }
        var score = 0;
        if (number !== null && p.number === number) score = 100;
        else if (all(p.title)) score = p.title.indexOf(joined) === 0 ? 60 : p.title.indexOf(joined) > 0 ? 50 : 40;
        else if (all(p.summary)) score = p.summary.indexOf(joined) >= 0 ? 20 : 15;
        else if (terms.every(function (t) { return p.title.indexOf(t) >= 0 || p.summary.indexOf(t) >= 0; })) score = 10;
        if (score) hits.push({ item: p, score: score + (p.page.status === 'planned' ? 0 : 1) });
      });
      hits.sort(function (a, b) { return b.score - a.score || a.item.order - b.item.order; });
      return hits.map(function (x) { return x.item; });
    }

    /* 본문의 절. 소제목에 맞는 절, 이은 말이 그대로 든 절, 낱말이 흩어져 든 절 순으로 놓는다.
     * 제목에 낱말이 든 장의 절을 조금 앞에 두고, 같은 자리에서는 이은 말이 여러 번 나오는 절을 앞에 둔다. */
    function findPlaces(terms) {
      var joined = terms.join('');
      var titles = new Map(pages.map(function (p) { return [p.page.id, p.title]; }));
      var hits = [];
      places.forEach(function (s) {
        if (!terms.every(function (t) { return s.fold.indexOf(t) >= 0 || s.headingFold.indexOf(t) >= 0; })) return;
        var score = s.headingFold.indexOf(joined) >= 0 ? 30
          : terms.every(function (t) { return s.headingFold.indexOf(t) >= 0; }) ? 20
            : s.fold.indexOf(joined) >= 0 ? 10 : 1;
        var title = titles.get(s.page.id) || '';
        if (terms.every(function (t) { return title.indexOf(t) >= 0; })) score += 5;
        score += Math.min(9, s.fold.split(joined).length - 1) / 10;
        hits.push({ item: s, score: score });
      });
      hits.sort(function (a, b) { return b.score - a.score || a.item.order - b.item.order; });
      return hits.map(function (x) { return x.item; });
    }

    function option(href, children) {
      var el = h('div', { class: 'search-option', role: 'option', id: 'book-search-option-' + options.length, 'aria-selected': 'false' }, [
        h('a', { class: 'search-result', href: href, tabindex: '-1' }, children)
      ]);
      options.push(el);
      return el;
    }

    function pageOption(p, terms) {
      return option(pageUrl(p.page), [
        h('span', { class: 'search-result-head' }, [
          p.page.kind === 'supplement'
            ? h('span', { class: 'search-result-kind', text: TEXT.supplement })
            : h('span', { class: 'search-result-number', text: String(p.number) }),
          marked({ class: 'search-result-title' }, p.page.title, terms),
          p.page.status === 'planned' ? h('span', { class: 'search-result-label', text: STATUS_LABEL.planned }) : null
        ]),
        marked({ class: 'search-result-text' }, p.page.summary, terms)
      ]);
    }

    function placeOption(s, terms) {
      return option(pageUrl(s.page) + (s.id ? '#' + encodeURIComponent(s.id) : ''), [
        h('span', { class: 'search-result-where' }, [
          s.page.kind === 'supplement'
            ? h('span', { class: 'search-result-kind', text: TEXT.supplement })
            : h('span', { class: 'search-result-number', text: String(s.number) }),
          h('span', { class: 'search-result-page', text: s.page.title })
        ]),
        s.heading ? marked({ class: 'search-result-title' }, s.heading, terms) : null,
        s.blocks.length ? snippet(bestBlock(s, terms), terms) : null
      ]);
    }

    function group(name, items) {
      return h('div', { class: 'search-group', role: 'group', 'aria-label': name }, [
        h('p', { class: 'search-group-label', 'aria-hidden': 'true', text: name })
      ].concat(items));
    }

    function setActive(i, scroll) {
      if (options[active]) options[active].setAttribute('aria-selected', 'false');
      active = options[i] ? i : -1;
      if (active < 0) {
        input.removeAttribute('aria-activedescendant');
        return;
      }
      options[active].setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', options[active].id);
      if (scroll !== false) options[active].scrollIntoView({ block: 'nearest' });
    }

    function render() {
      clearTimeout(timer);
      timer = 0;
      var query = input.value;
      var terms = searchTerms(query);
      options = [];
      active = -1;
      input.removeAttribute('aria-activedescendant');
      results.replaceChildren();
      hint.hidden = Boolean(terms.length);
      var noteText = { loading: TEXT.searchLoading, local: TEXT.searchLocal, failed: TEXT.searchFailed }[placesState];
      note.textContent = noteText || '';
      note.hidden = !noteText;
      if (pages === false) {
        status.textContent = TEXT.searchNoIndex;
        note.hidden = true;
        return;
      }
      if (!pages || !terms.length) {
        status.textContent = '';
        input.setAttribute('aria-expanded', 'false');
        return;
      }
      var foundPages = findPages(terms, query);
      var foundPlaces = places ? findPlaces(terms) : [];
      if (foundPages.length) {
        results.appendChild(group(TEXT.searchPages, foundPages.slice(0, PAGE_LIMIT).map(function (p) { return pageOption(p, terms); })));
      }
      if (foundPlaces.length) {
        results.appendChild(group(TEXT.searchBody, foundPlaces.slice(0, PLACE_LIMIT).map(function (s) { return placeOption(s, terms); })));
        if (foundPlaces.length > PLACE_LIMIT) {
          results.appendChild(h('p', { class: 'search-more', text: TEXT.searchMore.replace('{shown}', PLACE_LIMIT) }));
        }
      }
      status.textContent = options.length
        ? TEXT.searchCount.replace('{pages}', foundPages.length).replace('{places}', foundPlaces.length)
        : TEXT.searchNone;
      input.setAttribute('aria-expanded', String(options.length > 0));
      body.scrollTop = 0;
    }

    function open() {
      if (dialog.open) return;
      opener = document.activeElement;
      dialog.showModal();
      document.documentElement.setAttribute('data-search-open', '');
      toggle.setAttribute('aria-expanded', 'true');
      input.focus();
      input.select();
      render();
      prepare();
    }

    function closeSearch(restoreFocus) {
      if (!dialog.open) return;
      dialog.close();
      document.documentElement.removeAttribute('data-search-open');
      toggle.setAttribute('aria-expanded', 'false');
      if (!restoreFocus) return;
      var back = opener && opener !== document.body && opener.isConnected && opener.getClientRects().length ? opener : toggle;
      back.focus({ preventScroll: true });
    }

    /* 결과를 연다. 같은 페이지의 절이면 창만 닫고 그 절로 옮긴다. */
    function go(link) {
      var url = new URL(link.href);
      closeSearch(false);
      if (url.href.split('#')[0] !== location.href.split('#')[0]) {
        location.href = url.href;
        return;
      }
      if (!url.hash) window.scrollTo(0, 0);
      else if (url.hash === location.hash) {
        var target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (target) target.scrollIntoView();
      } else location.hash = url.hash;
    }

    toggle.addEventListener('click', open);
    close.addEventListener('click', function () { closeSearch(true); });
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(render, 60);
    });
    input.addEventListener('keydown', function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!options.length) return;
        var step = e.key === 'ArrowDown' ? 1 : -1;
        setActive(active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (timer) render();
        var chosen = options[active] || options[0];
        if (chosen) go(chosen.querySelector('a'));
      }
    });
    results.addEventListener('click', function (e) {
      var link = e.target.closest('a.search-result');
      if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(link);
    });
    results.addEventListener('mousemove', function (e) {
      var opt = e.target.closest('.search-option');
      if (opt && options.indexOf(opt) !== active) setActive(options.indexOf(opt), false);
    });
    dialog.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeSearch(true);
    });
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) closeSearch(true);
    });
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.isComposing || e.altKey) return;
      var slash = e.key === '/' && !e.ctrlKey && !e.metaKey;
      var shortcut = (e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey) && !e.shiftKey;
      if (!slash && !shortcut) return;
      if (dialog.open) {
        if (shortcut) {
          e.preventDefault();
          input.select();
        }
        return;
      }
      // 글을 쓰는 칸과 다른 창(휴대폰의 차례 창 등)이 열려 있을 때는 '/'를 그대로 둔다.
      if (slash && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      open();
    });
    return toggle;
  }

  /* 지금 페이지의 다른 언어판 주소. */
  function otherLanguageUrl() {
    return ROOT + (LANG === 'en' ? PATH.slice(EDITION.length) : 'en/' + PATH);
  }

  function buildTopbar(contentsToggle, main) {
    main.id = main.id || 'main-content';
    main.setAttribute('tabindex', '-1');
    var skip = h('a', { class: 'skip-to-content', href: '#' + main.id, text: TEXT.skip });
    var bar = h('header', { class: 'topbar' }, [
      h('div', { class: 'topbar-start' }, [contentsToggle, h('a', { class: 'brand', href: HOME + 'index.html', text: TEXT.book })]),
      h('nav', { class: 'topnav', 'aria-label': TEXT.nav }, [
        buildSearch(),
        makeContentsLink(EDITION + 'map.html', { class: 'nav-map', text: TEXT.map }),
        makeContentsLink(EDITION + 'study.html', { class: 'nav-study', text: TEXT.study }),
        buildSettings(),
        // 휴대폰에서는 짧은 이름(EN, KO)을 보이고, 화면 읽기 도구는 긴 이름을 읽는다.
        h('a', { class: 'lang-switch', href: otherLanguageUrl(), hreflang: TEXT.other.lang, lang: TEXT.other.lang }, [
          h('span', { class: 'label-full', text: TEXT.other.label }),
          h('span', { class: 'label-short', 'aria-hidden': 'true', text: TEXT.other.short })
        ])
      ])
    ]);
    var meter = h('div', { class: 'read-meter', 'aria-hidden': 'true' }, [h('span')]);
    document.body.prepend(skip, bar, meter);
    document.body.classList.add('has-topbar');
    var fill = meter.firstChild;
    var frame = 0;
    function update() {
      frame = 0;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      fill.style.width = (max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0) + '%';
    }
    function queueUpdate() {
      if (!frame) frame = window.requestAnimationFrame(update);
    }
    window.addEventListener('scroll', queueUpdate, { passive: true });
    window.addEventListener('resize', queueUpdate);
    update();
  }

  function isPractice(page) {
    return Boolean(page) && (page.kind === 'exercises' || page.kind === 'answers');
  }

  /* 연습문제와 정답 페이지는 색인에 없다. 딸린 장은 파일 이름에서, 상태는 meta 태그에서 읽는다. */
  function practicePage(index) {
    var match = PATH.match(/^(?:en\/)?(exercises|answers)\/\d{3,4}-([a-z0-9-]+)-\1\.html$/);
    var parent = match && index.pages.find(function (p) { return p.id === match[2]; });
    if (!parent) return undefined;
    return {
      id: match[2] + '-' + match[1], path: PATH, kind: match[1], parent: parent.id, part: parent.part, order: null,
      status: document.querySelector('meta[name="book:status"]').content,
      title: document.querySelector('h1').textContent
    };
  }

  /* 연습문제와 정답 페이지의 끝: 장으로 돌아가는 링크와, 연습문제와 정답을 오가는 링크.
     준비 중이면 짝도 준비 중이므로 장으로 돌아가는 링크만 둔다. */
  function practiceFoot(page, parent) {
    var other = page.kind === 'exercises' ? 'answers' : 'exercises';
    return h('p', { class: 'foot-line' }, [
      footLink('prev', pageUrl(parent), TEXT.backToChapter, [shortTitle(parent)]),
      page.status === 'planned' ? null : footLink('next', ROOT + page.path.split(page.kind).join(other), TEXT[other], [shortTitle(parent)])
    ]);
  }

  /* 본문 페이지(장, 보충, 연습문제, 정답)에 색인에서 온 정보를 붙인다. */
  function decoratePage(index, page, catalog) {
    var article = document.querySelector('article');
    var head = article.querySelector('.chapter-head');
    var byId = {};
    index.pages.forEach(function (p) { byId[p.id] = p; });
    var part = index.parts.filter(function (x) { return x.id === page.part; })[0];
    var course = page.order != null ? catalog.primary(page.parent ? byId[page.parent] : page) : null;

    var eyebrow = h('p', { class: 'eyebrow' }, [
      h('span', { text: (part ? part.title : '') + (page.parent ? ' · ' + TEXT[page.kind] : '') }),
      course ? h('a', { class: 'course', href: HOME + 'map.html?course=' + course.id, text: course.title }) : null,
      page.status !== 'published'
        ? h('span', { class: 'status status-' + page.status, text: STATUS_LABEL[page.status] })
        : null
    ]);
    head.insertBefore(eyebrow, head.firstChild);

    if (page.parent) {
      var parent = byId[page.parent];
      head.appendChild(h('p', { class: 'prereq' }, [
        h('span', { class: 'prereq-label', text: isPractice(page) ? TEXT.practiceChapter : TEXT.parentChapter }),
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

    var plan = window.Book.plans.active();
    var planIds = plan ? window.Book.plans.chapters(index, catalog, plan) : [];
    var place = planIds.indexOf(page.id);
    if (page.kind === 'chapter') {
      head.appendChild(h('p', { class: 'chapter-actions' }, [
        place >= 0 ? h('a', { class: 'plan-bar', href: HOME + 'study.html' }, [
          h('strong', { text: TEXT.planBar.replace('{n}', place + 1).replace('{total}', planIds.length) }),
          h('span', { text: window.Book.plans.name(index, catalog, plan) })
        ]) : null,
        page.requires_pages.length ? h('a', { href: HOME + 'map.html?path=' + page.id, text: TEXT.pathHere }) : null,
        h('a', { href: HOME + 'map.html#' + page.id, text: TEXT.onMap })
      ]));
    }

    var foot = h('footer', { class: 'chapter-foot' });
    if (isPractice(page)) {
      foot.appendChild(h('nav', { class: 'foot-nav', 'aria-label': TEXT.goNext }, [practiceFoot(page, parent)]));
      article.appendChild(foot);
      return;
    }
    var footMap = null;
    if (page.status !== 'planned') {
      var readBtn = h('button', { type: 'button', class: 'read-toggle' });
      var paint = function () {
        var isRead = Boolean(getProgress().read[page.id]);
        readBtn.textContent = isRead ? TEXT.marked : TEXT.mark;
        readBtn.setAttribute('aria-pressed', String(isRead));
      };
      readBtn.addEventListener('click', function () {
        setRead(page.id, !getProgress().read[page.id]);
        paint();
        if (footMap) footMap.refresh();
      });
      paint();
      foot.appendChild(readBtn);
      if (page.kind === 'chapter') setCurrent(page.id);
    }

    var center = page.kind === 'supplement' ? byId[page.parent] : page;
    var mapHost = h('div', { class: 'foot-map' });
    foot.appendChild(h('nav', { class: 'foot-nav', 'aria-label': TEXT.goNext }, [mapHost, footLine(index, page, center, catalog)]));
    article.appendChild(foot);
    mapNodes().then(function (nodes) {
      footMap = drawFootMap(nodes, index, page, center, mapHost, catalog);
    }).catch(function (err) {
      console.warn('장 끝의 지도를 그리지 못했습니다.', err);
    });
  }

  /* 장 칸과 안내 창(map-nodes.js). 지도 페이지는 이 파일을 직접 불러 둔다. */
  function mapNodes() {
    if (window.Book.mapNodes) return Promise.resolve(window.Book.mapNodes);
    return loadScript(ROOT + 'assets/js/map-nodes.js').then(function () { return window.Book.mapNodes; });
  }

  /* 제목에서 쌍점 앞부분. "거듭제곱: 같은 수를 거듭 곱하는 말"이면 "거듭제곱". */
  function shortTitle(page) {
    return page.title.split(':')[0];
  }

  /* 장 끝의 이전·다음 링크 하나. 윗줄에 종류(이전 장, 다음 장)와 화살표, 아랫줄에 제목을 둔다. */
  function footLink(side, href, kind, title) {
    var arrow = h('span', { class: 'foot-line-arrow', 'aria-hidden': 'true', text: side === 'prev' ? '←' : '→' });
    return h('a', { class: 'foot-line-link is-' + side, href: href }, [
      h('span', { class: 'foot-line-kind' }, side === 'prev' ? [arrow, ' ' + kind] : [kind + ' ', arrow]),
      h('span', { class: 'foot-line-title' }, title)
    ]);
  }

  /* 지도 아래의 한 줄: 이전 장과 다음 장, 과목 지도로 가는 링크.
     내 학습에 든 장이면 학습 순서를, 아니면 대표 과목의 순서를 따른다. */
  function footLine(index, page, center, catalog) {
    var byId = pageMap(index);
    var chapters = index.pages.filter(function (p) { return p.kind === 'chapter'; });
    chapters.sort(function (a, b) { return a.order - b.order; });
    var numbers = new Map(chapters.map(function (p, i) { return [p.id, i + 1]; }));
    function link(kind, target, side) {
      var planned = target.status === 'planned';
      var el = footLink(side, pageUrl(target), kind, [
        h('span', { class: 'foot-line-number', text: String(numbers.get(target.id)) }),
        ' ' + shortTitle(target),
        planned ? statusMark('planned') : null,
        planned ? h('span', { class: 'visually-hidden', text: STATUS_LABEL.planned }) : null
      ]);
      el.title = target.title;
      if (planned) el.classList.add('is-planned');
      return el;
    }
    var items = [];
    if (page.kind === 'supplement') {
      items.push(link(TEXT.backToChapter, center, 'prev'));
    } else {
      var plan = window.Book.plans.active();
      var sequence = plan ? window.Book.plans.chapters(index, catalog, plan) : [];
      var inPlan = sequence.indexOf(page.id) >= 0;
      if (!inPlan) {
        var course = catalog.primary(page);
        sequence = course ? course.chapters.filter(function (id) { return byId.has(id); }) : chapters.map(function (p) { return p.id; });
      }
      var i = sequence.indexOf(page.id);
      if (i > 0) items.push(link(inPlan ? TEXT.planPrev : TEXT.prevChapter, byId.get(sequence[i - 1]), 'prev'));
      if (i >= 0 && i < sequence.length - 1) items.push(link(inPlan ? TEXT.planNext : TEXT.nextChapter, byId.get(sequence[i + 1]), 'next'));
    }
    items.push(h('a', { class: 'foot-line-link is-map', href: HOME + 'map.html#' + encodeURIComponent(center.id), text: TEXT.fullMap }));
    return h('p', { class: 'foot-line' }, items);
  }

  /* 이 장이 여는 장 가운데, 목록의 다른 장에서 길을 따라 닿는 장을 뺀 목록. */
  function readableNext(data, id) {
    var direct = data.following.get(id) || [];
    var later = new Set();
    var stack = [];
    direct.forEach(function (x) { stack.push.apply(stack, data.following.get(x) || []); });
    while (stack.length) {
      var y = stack.pop();
      if (!later.has(y)) {
        later.add(y);
        stack.push.apply(stack, data.following.get(y) || []);
      }
    }
    return direct.filter(function (x) { return !later.has(x); });
  }

  /* 장 끝의 지도. 가운데에 지금 장, 한쪽에 먼저 읽으면 좋은 장, 다른 쪽에 이 장이 여는 장을 두고 화살표로 잇는다.
   * 넓은 화면에서는 세 부분을 나란히, 좁은 화면에서는 위에서 아래로 놓는다(book.css). */
  function drawFootMap(nodes, index, page, center, host, courses) {
    var SVG = 'http://www.w3.org/2000/svg';
    var data = nodes.catalog(index, courses);
    var popup = nodes.popup(data);
    var states = readerStates(index);
    var all = [];

    function rank(p) { return p.kind === 'supplement' ? data.byId.get(p.parent).order + 0.5 : p.order; }
    function pagesOf(ids) {
      return ids.filter(function (id) { return data.byId.has(id); })
        .map(function (id) { return data.byId.get(id); })
        .sort(function (a, b) { return rank(a) - rank(b); });
    }
    function node(p) {
      var link = nodes.chapterLink(data, p, states[p.id], '');
      if (p === page) {
        // 지금 읽는 페이지는 링크가 아니라 표시다.
        link.removeAttribute('href');
        link.removeAttribute('aria-describedby');
        link.setAttribute('aria-current', 'page');
        link.classList.add('is-here');
      }
      all.push(link);
      return link;
    }
    function side(kind, label, pages, empty) {
      var id = 'foot-map-' + kind;
      return h('div', { class: 'foot-map-side is-' + kind }, [
        h('p', { class: 'foot-map-label', id: id }, [
          h('span', { class: 'map-key-' + kind, 'aria-hidden': 'true' }), h('span', { text: label })
        ]),
        pages.length
          ? h('ul', { class: 'foot-map-list', role: 'list', 'aria-labelledby': id }, pages.map(function (p) {
            return h('li', {}, [node(p)]);
          }))
          : h('p', { class: 'foot-map-empty', text: empty })
      ]);
    }

    var before = side('before', TEXT.readFirst, pagesOf(center.requires_pages), TEXT.noBefore);
    var after = side('after', TEXT.following, pagesOf(readableNext(data, center.id)), TEXT.noAfter);
    var hub = node(center);
    var supplements = pagesOf(center.supplements);
    var middle = h('div', { class: 'foot-map-center' }, [hub, supplements.length
      ? h('ul', { class: 'foot-map-supplements', role: 'list' }, supplements.map(function (p) { return h('li', {}, [node(p)]); }))
      : null]);
    var lines = document.createElementNS(SVG, 'svg');
    lines.setAttribute('class', 'foot-map-lines');
    lines.setAttribute('aria-hidden', 'true');
    var grid = h('div', { class: 'foot-map-grid' }, [before, middle, after]);
    grid.appendChild(lines);
    host.appendChild(grid);

    function svg(tag, attrs, parent) {
      var el = document.createElementNS(SVG, tag);
      Object.keys(attrs).forEach(function (key) { el.setAttribute(key, attrs[key]); });
      parent.appendChild(el);
      return el;
    }
    function drawLines() {
      var box = grid.getBoundingClientRect();
      lines.replaceChildren();
      if (!box.width) return;
      lines.setAttribute('width', box.width);
      lines.setAttribute('height', box.height);
      lines.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
      var defs = svg('defs', {}, lines);
      ['before', 'after'].forEach(function (kind) {
        var marker = svg('marker', {
          id: 'foot-arrow-' + kind, class: 'foot-arrow is-' + kind, viewBox: '0 0 8 8', refX: 7, refY: 4,
          markerWidth: 7, markerHeight: 7, markerUnits: 'userSpaceOnUse', orient: 'auto'
        }, defs);
        svg('path', { d: 'M1 1l5 3-5 3' }, marker);
      });
      function at(el) {
        var r = el.getBoundingClientRect();
        return {
          left: r.left - box.left, right: r.right - box.left, top: r.top - box.top, bottom: r.bottom - box.top,
          x: (r.left + r.right) / 2 - box.left, y: (r.top + r.bottom) / 2 - box.top
        };
      }
      function line(kind, d, arrow) {
        var attrs = { class: 'foot-map-line is-' + kind, d: d };
        if (arrow) attrs['marker-end'] = 'url(#foot-arrow-' + kind + ')';
        svg('path', attrs, lines);
      }
      var c = at(hub);
      var befores = Array.from(before.querySelectorAll('.map-node'));
      var afters = Array.from(after.querySelectorAll('.map-node'));
      if (at(before).right <= c.left) {
        // 나란히 놓였을 때: 장마다 짧은 가지를 세로줄 하나에 모아 지금 장으로 잇고, 지금 장에서 나온 세로줄을 여는 장마다 나눈다.
        var r = 8;
        var spine = (at(before).right + c.left) / 2;
        befores.forEach(function (el) {
          var p = at(el), dy = c.y - p.y, turn = Math.min(r, Math.abs(dy)) * Math.sign(dy);
          line('before', 'M' + (p.right + 4) + ' ' + p.y + 'H' + (spine - Math.abs(turn)) +
            'Q' + spine + ' ' + p.y + ' ' + spine + ' ' + (p.y + turn) + 'V' + c.y);
        });
        if (befores.length) line('before', 'M' + spine + ' ' + c.y + 'H' + (c.left - 3), true);
        spine = (c.right + at(after).left) / 2;
        if (afters.length) line('after', 'M' + (c.right + 3) + ' ' + c.y + 'H' + spine);
        afters.forEach(function (el) {
          var p = at(el), dy = p.y - c.y, turn = Math.min(r, Math.abs(dy)) * Math.sign(dy);
          line('after', 'M' + spine + ' ' + c.y + 'V' + (p.y - turn) +
            'Q' + spine + ' ' + p.y + ' ' + (spine + Math.abs(turn)) + ' ' + p.y + 'H' + (p.left - 4), true);
        });
      } else {
        // 위에서 아래로 놓였을 때: 묶음 사이에 화살표 하나씩.
        if (befores.length) line('before', 'M' + c.x + ' ' + (at(before).bottom + 6) + 'V' + (c.top - 4), true);
        if (afters.length) line('after', 'M' + c.x + ' ' + (at(middle).bottom + 6) + 'V' + (at(after).top - 4), true);
      }
    }
    var frame = 0;
    function queueLines() {
      if (!frame) frame = requestAnimationFrame(function () { frame = 0; drawLines(); });
    }
    new ResizeObserver(queueLines).observe(grid);
    if (document.fonts) document.fonts.ready.then(queueLines);

    // 마우스를 올리거나 키보드로 옮기면 안내 창을 띄운다. 휴대폰에서는 누르면 바로 열린다.
    var shown = null, timer = 0;
    function linkOf(target) {
      var link = target instanceof Element ? target.closest('a.map-node[href]') : null;
      return link && host.contains(link) ? link : null;
    }
    function show(link) {
      clearTimeout(timer);
      shown = link;
      popup.show(link, data.byId.get(link.dataset.id), null);
    }
    function hide() {
      clearTimeout(timer);
      shown = null;
      popup.hide();
    }
    function hideSoon() {
      clearTimeout(timer);
      // 장과 안내 창 사이의 작은 틈을 마우스로 건널 시간을 둔다.
      timer = setTimeout(hide, 160);
    }
    host.addEventListener('pointerover', function (event) {
      var link = linkOf(event.target);
      if (link && event.pointerType !== 'touch' && link !== linkOf(event.relatedTarget)) show(link);
    });
    host.addEventListener('pointerout', function (event) {
      var link = linkOf(event.target);
      if (link && link !== linkOf(event.relatedTarget)) hideSoon();
    });
    popup.element.addEventListener('pointerenter', function () { clearTimeout(timer); });
    popup.element.addEventListener('pointerleave', hideSoon);
    host.addEventListener('focusin', function (event) {
      var link = linkOf(event.target);
      if (link && link.matches(':focus-visible')) show(link);
    });
    host.addEventListener('focusout', function (event) {
      if (!linkOf(event.relatedTarget)) hide();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !shown || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      hide();
    });

    return {
      // 읽음을 바꾸면 이 장과 이어진 장의 상태가 바뀐다.
      refresh: function () {
        states = readerStates(index);
        all.forEach(function (link) { nodes.setState(link, states[link.dataset.id]); });
      }
    };
  }

  /* 이 장의 차례. 소제목(h2)마다 주소 링크를 달고, 왼쪽 차례의 지금 장 아래와 장 머리에 소제목 목록을 둔다.
   * 장 머리의 목록은 왼쪽 차례가 옆에 없을 때만 보인다(book.css). */
  function buildPageContents(page, contents) {
    var article = document.querySelector('article');
    var head = article && article.querySelector('.chapter-head');
    if (!head) return;
    var headings = Array.from(article.querySelectorAll('h2[id]')).filter(function (el) {
      return !el.closest('.chapter-head, .chapter-foot, details');
    });
    if (headings.length < 2) return;
    var label = isPractice(page) ? TEXT.contents : page.kind === 'supplement' ? TEXT.supplementContents : TEXT.chapterContents;

    // 소제목의 글을 그대로 옮긴다. 수식은 KaTeX가 본문 전체를 그릴 때 함께 그려진다.
    // 링크는 flex라서, 글과 수식을 한 span에 묶어야 한 줄의 글로 흐른다. 절 번호는 그 앞에 따로 둔다.
    function sectionLink(heading, attrs) {
      attrs.href = '#' + heading.id;
      var link = h('a', attrs);
      var text = h('span', { class: 'section-title' });
      heading.childNodes.forEach(function (node) {
        var copy = node.cloneNode(true);
        if (node.nodeType === 1 && node.classList.contains('section-number')) link.appendChild(copy);
        else text.appendChild(copy);
      });
      link.appendChild(text);
      return link;
    }
    var main = document.querySelector('main');
    var toTop = h('a', { class: 'contents-section is-top', href: '#' + main.id }, [
      icon('M12 19V5m-6 6 6-6 6 6', 'control-icon'), h('span', { text: TEXT.toTop })
    ]);
    var panelLinks = headings.map(function (heading) { return sectionLink(heading, { class: 'contents-section' }); });
    contents.showSections([toTop].concat(panelLinks).map(function (link) { return h('li', {}, [link]); }), label);

    var headLinks = headings.map(function (heading) { return sectionLink(heading, {}); });
    head.appendChild(h('details', { class: 'page-toc' }, [
      h('summary', {}, [h('span', { text: label }), icon('m7 10 5 5 5-5', 'control-icon')]),
      h('ol', { class: 'page-toc-list', role: 'list' }, headLinks.map(function (link) { return h('li', {}, [link]); }))
    ]));

    // 소제목 옆의 주소 링크는 마우스로 쓰는 것이다. 키보드와 화면 읽기 도구는 위의 목록으로 같은 주소에 간다.
    headings.forEach(function (heading) {
      heading.appendChild(h('a', {
        class: 'heading-link', href: '#' + heading.id, title: TEXT.headingLink, 'aria-hidden': 'true', tabindex: '-1'
      }, [icon('M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71', 'control-icon')]));
    });

    // 지금 읽는 소제목은 화면 위쪽 30% 선을 지난 마지막 소제목이다.
    var active = -1, frame = 0;
    function mark() {
      frame = 0;
      var line = Math.max(100, window.innerHeight * 0.3);
      var next = -1;
      for (var i = 0; i < headings.length && headings[i].getBoundingClientRect().top <= line; i++) next = i;
      if (next === active) return;
      [panelLinks, headLinks].forEach(function (links) {
        if (active >= 0) links[active].removeAttribute('aria-current');
        if (next >= 0) links[next].setAttribute('aria-current', 'location');
      });
      active = next;
      if (active >= 0) contents.revealItem(panelLinks[active]);
    }
    function queueMark() {
      if (!frame) frame = requestAnimationFrame(mark);
    }
    window.addEventListener('scroll', queueMark, { passive: true });
    window.addEventListener('resize', queueMark);
    mark();
  }

  /* 탭 아이콘. 공개본은 <head> 끝(이 스크립트 뒤)에 아이콘 링크를 넣으므로, 문서를 다 읽은 뒤에 없을 때만 더한다. */
  function addIcon() {
    if (document.querySelector('link[rel~="icon"]')) return;
    document.head.appendChild(h('link', { rel: 'icon', type: 'image/svg+xml', href: ROOT + 'assets/icon.svg' }));
  }

  /* 장과 보충의 소제목에 번호를 붙인다. h2는 1, 2, …, h3은 그 h2 아래에서 1.1, 1.2, …다.
   * 장 머리 안의 소제목과 펼쳐 보기 안의 소제목은 세지 않는다. 이 장의 차례는 소제목을 그대로 옮기므로 번호도 함께 보인다. */
  function numberSections() {
    var article = document.querySelector('article');
    if (!article || !article.querySelector('.chapter-head')) return;
    var major = 0, minor = 0;
    article.querySelectorAll('h2, h3').forEach(function (heading) {
      if (heading.closest('.chapter-head, .chapter-foot, details, aside, figure')) return;
      var number;
      if (heading.tagName === 'H2') {
        major += 1; minor = 0; number = String(major);
      } else {
        if (!major) return;
        minor += 1; number = major + '.' + minor;
      }
      heading.insertBefore(h('span', { class: 'section-number', text: number }), heading.firstChild);
    });
  }

  function init() {
    addIcon();
    numberSections();
    var main = document.querySelector('main');
    var toggle = h('button', { type: 'button', class: 'contents-toggle' }, [
      icon('M3 5h18v14H3zM9 5v14', 'control-icon'), h('span', { text: TEXT.contents })
    ]);
    buildTopbar(toggle, main);
    var contents = buildContents(toggle, main);
    if (standalone) toggle.hidden = true;
    var mathDone = renderMath();
    Promise.all([loadIndex(), ready().then(function () { return window.Book.loadCatalog(); })]).then(function (loaded) {
      var index = loaded[0], catalog = loaded[1];
      var page = index.pages.find(function (p) { return p.path === PATH; }) || practicePage(index);
      if (page && document.querySelector('article .chapter-head')) {
        decoratePage(index, page, catalog);
      }
      if (standalone) return;
      contents.fill(index, page, catalog);
      if (page) buildPageContents(page, contents);
    }).catch(function (err) {
      contents.fail();
      // file://로 열면 fetch가 막힌다. 본문은 그대로 읽을 수 있으므로 안내만 남긴다.
      console.warn('색인을 읽지 못해 장 사이 이동을 만들지 못했습니다. 로컬 서버로 여세요.', err);
    });
    return mathDone;
  }

  applyPrefs();
  applyContentsPref();
  FONT_CSS.forEach(function (href) { addStylesheet(href); });
  addStylesheet(KATEX_BASE + KATEX_FILES.css[0], KATEX_FILES.css[1]);

  window.Book = {
    root: ROOT,
    lang: LANG,
    home: HOME,
    loadIndex: loadIndex,
    getProgress: getProgress,
    readerStates: readerStates,
    setRead: setRead,
    readerLabel: TEXT.reader,
    statusLabel: STATUS_LABEL,
    statusMark: statusMark,
    store: store,
    h: h,
    pageUrl: pageUrl,
    ready: ready
  };

  document.addEventListener('DOMContentLoaded', init);
})();
