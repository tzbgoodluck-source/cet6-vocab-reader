/* 六级点读本 · 前端逻辑 */
(function () {
  'use strict';

  const KEY = 'cet6.site.mastery.v1';
  const TABKEY = 'cet6.site.tab.v1';
  const HINTKEY = 'cet6.site.hint.v1';

  let DATA = [];
  let byWord = {};
  let state = {};
  let filter = 0;
  let tab = 0;
  let cur = null;

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mOf = (w) => (state[w] === undefined ? 0 : state[w]);

  function loadState() {
    try { state = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { state = {}; }
    try { tab = Number(localStorage.getItem(TABKEY) || 0) || 0; } catch (e) { tab = 0; }
  }
  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
  function saveTab() {
    try { localStorage.setItem(TABKEY, String(tab)); } catch (e) {}
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
  }

  function cardHTML(w) {
    const ex = (w.ex || '').split('\n');
    const m = mOf(w.w);
    const dot = m === 2 ? 'var(--done)' : m === 1 ? 'var(--fuzzy)' : 'var(--todo)';
    return `
    <article class="card${w.new ? ' is-new' : ''}" data-w="${esc(w.w)}" data-diff="${w.diff}" data-new="${w.new ? 1 : 0}">
      <div class="row">
        <div class="left">
          <button class="word" data-play="us" aria-label="播放 ${esc(w.w)} 的发音">${esc(w.w)}</button>${w.new ? '<span class="badge">新</span>' : ''}
          <div class="meta">
            <span class="dot" style="background:${dot}"></span>
            <span class="ipa">${esc(w.ipa)}</span>
            <span class="pos">${esc(w.pos)}</span>
            <span class="stars">${'★'.repeat(w.diff)}</span>
          </div>
        </div>
        <div class="plays">
          <button class="pbtn" data-play="us"><span class="ico">🔊</span><span class="tag">美</span></button>
          <button class="pbtn uk" data-play="uk"><span class="ico">🔊</span><span class="tag">英</span></button>
        </div>
      </div>
      <div class="body">
        <p class="mean">${esc(w.mean).replace(/　/g, ' · ')}</p>
        <p class="coll"><b>搭配</b>${esc(w.coll)}</p>
        <p class="ex"><b>例句</b><span class="en">${esc(ex[0] || '')}</span><span class="zh">${esc(ex[1] || '')}</span></p>
        ${w.extra ? `<p class="extra"><b>提示</b>${esc(w.extra)}</p>` : ''}
      </div>
      <div class="foot">
        <div class="mset" data-w="${esc(w.w)}">
          <button data-m="0" class="${m === 0 ? 'on' : ''}">未掌握</button>
          <button data-m="1" class="${m === 1 ? 'on' : ''}">模糊</button>
          <button data-m="2" class="${m === 2 ? 'on' : ''}">已掌握</button>
        </div>
      </div>
    </article>`;
  }

  function emptyHTML() {
    if (tab === 2) return '<div class="empty"><span class="big">🎉</span>还没有标记为「已掌握」的词<br>在待掌握里点右下角「已掌握」，它就会移到这里</div>';
    return '<div class="empty"><span class="big">✅</span>这一组清空了——都掌握啦<br>去「已掌握」里复习一遍吧</div>';
  }

  function jumpHTML() {
    const todoN = DATA.filter((w) => mOf(w.w) !== 2).length;
    const doneN = DATA.filter((w) => mOf(w.w) === 2).length;
    if (tab === 0) {
      if (!doneN) return '';
      return `<div class="jump" data-goto="2"><span>📗</span><span>已掌握的 <b>${doneN}</b> 个词在另一个分组里</span><span class="arrow">点此查看 →</span></div>`;
    }
    return `<div class="jump" data-goto="0"><span>📖</span><span>还有 <b>${todoN}</b> 个词待掌握</span><span class="arrow">← 回去继续</span></div>`;
  }

  function render() {
    const q = ($('#q').value || '').trim().toLowerCase();
    const inTab = DATA.filter((w) => (tab === 2 ? mOf(w.w) === 2 : mOf(w.w) !== 2));
    const visible = inTab.filter((w) => {
      const okQ = !q || (w.w.toLowerCase() + ' ' + w.mean).includes(q);
      const okF = !filter || (filter === 'new' ? w.new : w.diff === filter);
      return okQ && okF;
    });
    if (tab === 0) visible.sort((a, b) => mOf(a.w) - mOf(b.w));

    $('#list').innerHTML = visible.map(cardHTML).join('') || emptyHTML();
    $('#c-todo').textContent = DATA.filter((w) => mOf(w.w) !== 2).length;
    $('#c-done').textContent = DATA.filter((w) => mOf(w.w) === 2).length;

    const mastered = DATA.filter((w) => mOf(w.w) === 2).length;
    $('#pnum').textContent = '已掌握 ' + mastered + ' / ' + DATA.length;
    $('#pbar').style.width = (mastered / Math.max(1, DATA.length) * 100) + '%';
    $('#jump').innerHTML = jumpHTML();
  }

  function setTab(t) {
    tab = t;
    saveTab();
    $$('.tab').forEach((b) => b.classList.toggle('on', Number(b.dataset.tab) === t));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    render();
  }

  function play(card, accent, btn) {
    const w = card.dataset.w;
    const rec = byWord[w];
    if (!rec || !rec[accent]) return;
    if (cur) { try { cur.pause(); } catch (e) {} }
    const a = new Audio(rec[accent].f);
    a.setAttribute('playsinline', '');
    cur = a;
    $$('.pbtn.playing').forEach((x) => x.classList.remove('playing'));
    const target = btn || card.querySelector(accent === 'us' ? '.pbtn:not(.uk)' : '.pbtn.uk');
    if (target) target.classList.add('playing');
    a.addEventListener('ended', () => $$('.pbtn.playing').forEach((x) => x.classList.remove('playing')));
    a.addEventListener('error', () => toast('音频加载失败，请检查网络'));
    a.play().catch(() => toast('点一下再试：浏览器需要用户手势'));
  }

  function bind() {
    document.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-goto]');
      if (jump) { setTab(Number(jump.dataset.goto)); return; }

      const card = e.target.closest('.card');
      if (!card) return;

      const mb = e.target.closest('.mset button');
      if (mb) {
        const w = card.dataset.w;
        const m = Number(mb.dataset.m);
        state[w] = m;
        saveState();
        if (m === 2 && tab === 0) toast('已移入「已掌握」分组');
        if (m !== 2 && tab === 2) toast('已移回「待掌握」分组');
        render();
        return;
      }

      const pb = e.target.closest('[data-play]');
      if (pb) { play(card, pb.dataset.play, pb.classList.contains('pbtn') ? pb : null); return; }

      if (document.body.classList.contains('quiz')) card.classList.toggle('revealed');
    });

    $$('.tab').forEach((b) => b.addEventListener('click', () => setTab(Number(b.dataset.tab))));

    let t = null;
    $('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); });

    $$('.chip').forEach((c) => c.addEventListener('click', () => {
      $$('.chip').forEach((x) => x.classList.remove('on'));
      c.classList.add('on');
      filter = c.dataset.f === 'new' ? 'new' : Number(c.dataset.f);
      render();
    }));

    $('#quiz').addEventListener('change', (e) => {
      document.body.classList.toggle('quiz', e.target.checked);
      $$('.card').forEach((c) => c.classList.remove('revealed'));
    });

    $('#reset').addEventListener('click', () => {
      if (!confirm('确定把全部 ' + DATA.length + ' 个词的掌握度清空吗？')) return;
      state = {};
      saveState();
      setTab(0);
      toast('已重置');
    });
  }

  function addToHomeHint() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const standalone = window.navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    if (!isIOS || standalone) return;
    let shown = false;
    try { shown = localStorage.getItem(HINTKEY) === '1'; } catch (e) {}
    if (shown) return;
    setTimeout(() => {
      const h = $('#hint');
      h.innerHTML = '想当 App 用？点底部 <b>分享</b> 按钮 → <b>添加到主屏幕</b>，之后离线也能用。';
      h.classList.add('on');
      setTimeout(() => h.classList.remove('on'), 7000);
      try { localStorage.setItem(HINTKEY, '1'); } catch (e) {}
    }, 2500);
  }

  async function boot() {
    loadState();
    try {
      const res = await fetch('data/words.json', { cache: 'no-cache' });
      DATA = await res.json();
    } catch (e) {
      $('#list').innerHTML = '<div class="empty">词库加载失败，请刷新重试</div>';
      return;
    }
    DATA.forEach((w) => { byWord[w.w] = w; });
    $$('.tab').forEach((b) => b.classList.toggle('on', Number(b.dataset.tab) === tab));
    bind();
    render();
    addToHomeHint();

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
