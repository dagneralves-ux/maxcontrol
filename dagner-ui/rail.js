/* Dagner UI 3.0 - isolated, local menu preference. */
(function () {
  'use strict';
  const root = document.documentElement;
  const key = 'dagner_ui_rail_' + root.dataset.app;
  let open = false;
  try { open = root.dataset.app !== 'maxcontrol' && localStorage.getItem(key) === 'open'; } catch (_) {}
  function reflect() { root.dataset.dagnerRail = open ? 'open' : 'closed'; }
  reflect();
  function init() {
    const button = document.getElementById('du-rail-toggle');
    if (!button) return;
    const label = button.querySelector('.du-rail-label');
    const glyph = button.querySelector('.du-toggle-chevron.ti');
    function apply(next, persist) {
      open = next; reflect();
      const text = open ? 'Recolher menu' : 'Expandir menu';
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', text);
      button.title = text;
      if (glyph) {
        glyph.classList.toggle('ti-layout-sidebar-left-expand', !open);
        glyph.classList.toggle('ti-layout-sidebar-left-collapse', open);
      }
      if (label) label.textContent = text;
      if (persist) { try { localStorage.setItem(key, open ? 'open' : 'closed'); } catch (_) {} }
    }
    apply(open, false);
    button.addEventListener('click', () => apply(!open, true));
    document.querySelectorAll('[data-du-expand]').forEach(el => {
      el.addEventListener('click', () => {
        apply(true, true);
        const target = document.getElementById(el.dataset.duExpand);
        if (!target) { button.focus(); return; }
        requestAnimationFrame(() => {
          const focusable = target.matches('input,button,a') ? target : target.querySelector('button,a,input');
          if (focusable) focusable.focus({preventScroll:true}); else button.focus({preventScroll:true});
          target.scrollIntoView({block:'nearest',inline:'nearest'});
        });
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once:true}); else init();
})();
