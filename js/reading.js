// Reading position is local to this browser and article. Never redirect on load.
(function () {
  'use strict';
  const article = document.querySelector('.post-content .markdown-body');
  if (!article) return;
  const key = 'roy-reading:v1:' + location.pathname.replace(/\/index\.html$/, '/');
  const headingSelector = 'h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]';
  const headings = Array.from(article.querySelectorAll(headingSelector));
  const top = el => el.getBoundingClientRect().top + window.scrollY;
  const clamp = n => Math.max(0, Math.min(1, n));
  const threshold = () => Math.max(300, window.innerHeight * 0.65);
  const node = (tag, className, label) => {
    const el = document.createElement(tag);
    el.className = className;
    if (label) el.textContent = label;
    if (tag === 'button') el.type = 'button';
    return el;
  };

  // Store a fraction within a section: a font size or screen change can move it.
  function currentSection(y) {
    let index = -1;
    for (let i = 0; i < headings.length && top(headings[i]) <= y; i++) index = i;
    return index;
  }

  function position() {
    const y = window.scrollY + 80;
    const start = top(article);
    const end = start + article.offsetHeight;
    const i = currentSection(y);
    const from = i < 0 ? start : top(headings[i]);
    const to = headings[i + 1] ? top(headings[i + 1]) : end;
    return {
      id: i < 0 ? '' : headings[i].id,
      section: clamp((y - from) / Math.max(1, to - from)),
      progress: clamp((y - start) / Math.max(1, end - start))
    };
  }

  let dirty = false;
  let timer;
  function save() {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    if (window.scrollY - top(article) < threshold()) return;
    try {
      localStorage.setItem(key, JSON.stringify(position()));
    } catch { /* Browsing without storage still supports section navigation. */ }
  }

  function read() {
    try {
      const point = JSON.parse(localStorage.getItem(key));
      if (point && typeof point.id === 'string' && [point.section, point.progress]
        .every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return point;
    } catch { /* Unavailable or invalid storage. */ }
    return null;
  }

  const tools = node('div', 'reading-float');
  const back = node('button', 'reading-back', '返回原处');
  back.hidden = true;
  tools.append(back);
  document.body.append(tools);
  let origin;
  function rememberJump() {
    origin = { y: window.scrollY, url: location.href };
    back.hidden = false;
  }
  back.addEventListener('click', () => {
    if (!origin) return;
    const previous = origin;
    origin = null;
    back.hidden = true;
    history.replaceState(history.state, '', previous.url);
    window.scrollTo(0, previous.y);
  });

  const saved = read();
  if (saved) {
    const i = headings.findIndex(h => h.id === saved.id);
    const label = i < 0 ? '' : headings[i].textContent.trim().replace(/\s+/g, ' ').slice(0, 36);
    const resume = node('div', 'reading-resume');
    const go = node('button', 'reading-go', '继续阅读 · ' + Math.round(saved.progress * 100) + '%');
    const clear = node('button', 'reading-clear', '清除记录');
    resume.append(go, node('span', 'reading-chapter', label), clear);
    article.prepend(resume);
    go.addEventListener('click', () => {
      rememberJump();
      resume.remove();
      const end = top(article) + article.offsetHeight;
      const y = i < 0
        ? top(article) + saved.progress * article.offsetHeight
        : top(headings[i]) + saved.section *
          ((headings[i + 1] ? top(headings[i + 1]) : end) - top(headings[i]));
      window.scrollTo(0, y - 80);
    });
    clear.addEventListener('click', () => {
      try { localStorage.removeItem(key); } catch { /* storage blocked */ }
      dirty = false;
      resume.remove();
    });
  }

  // Keep the in-flow <details> as the no-JS fallback. The dialog reuses its links.
  const list = article.querySelector('.mobile-toc nav');
  let menu;
  let open;
  if (list && typeof HTMLDialogElement !== 'undefined') {
    menu = node('dialog', 'reading-dialog');
    menu.setAttribute('aria-label', '本文目录');
    menu.id = 'reading-dialog';
    const bar = node('div', 'reading-dialog-head');
    const close = node('button', 'reading-close', '关闭');
    bar.append(node('strong', '', '本文目录'), close);
    const nav = list.cloneNode(true);
    menu.append(bar, nav);
    document.body.append(menu);
    open = node('button', 'reading-open', '目录');
    open.setAttribute('aria-haspopup', 'dialog');
    open.setAttribute('aria-controls', menu.id);
    open.hidden = true;
    tools.append(open);
    open.addEventListener('click', () => {
      const y = window.scrollY + 90;
      let active;
      for (const a of nav.querySelectorAll('a[href^="#"]')) {
        a.removeAttribute('aria-current');
        const h = document.getElementById(decodeURIComponent(a.hash.slice(1)));
        if (h && top(h) <= y) active = a;
      }
      menu.showModal();
      if (active) {
        active.setAttribute('aria-current', 'location');
        nav.scrollTop = active.offsetTop - nav.clientHeight / 3;
      } else nav.scrollTop = 0;
    });
    close.addEventListener('click', () => menu.close());
    menu.addEventListener('click', e => {
      if (e.target === menu) menu.close();
    });
  }

  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    if (link.id === 'scroll-top-button') {
      rememberJump();
    } else if (link.hash && link.closest('.markdown-body, .reading-dialog, #toc-body')) {
      if (menu && menu.contains(link)) menu.close();
      rememberJump();
    }
  }, true);

  function updateButton() {
    if (open) open.hidden = window.scrollY < top(article) + 80;
  }
  updateButton();
  window.addEventListener('scroll', () => {
    updateButton();
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(save, 350);
  }, { passive: true });
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
})();
