(() => {
  const toggle = document.getElementById('du-more-toggle');
  const dialog = document.getElementById('du-mobile-more');
  const narrow = matchMedia('(max-width: 1099px)');
  const lists = [...dialog.querySelectorAll('[data-du-list]')].map(slot => {
    const list = document.getElementById(slot.dataset.duList);
    const marker = document.createComment('posição da lista no menu lateral');
    list.before(marker);
    return {slot, list, marker};
  });
  function placeLists() {
    if (!narrow.matches && dialog.open) dialog.close();
    for (const {slot, list, marker} of lists) {
      if (narrow.matches) slot.append(list);
      else marker.after(list);
    }
  }
  narrow.addEventListener('change', placeLists);
  placeLists();
  toggle.addEventListener('click', () => {
    dialog.showModal();
    toggle.setAttribute('aria-expanded', 'true');
  });
  dialog.addEventListener('close', () => toggle.setAttribute('aria-expanded', 'false'));
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (event.target === dialog) {
      const {left, right, top, bottom} = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
    }
    if (!button) return;
    if (!button.matches('.du-more-close, [data-du-action], [data-cat], [data-act]')) return;
    dialog.close();
    if (button.dataset.duAction) document.querySelector(button.dataset.duAction)?.click();
  });
})();
