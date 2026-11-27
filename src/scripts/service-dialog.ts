export function initServiceDialog() {
  const dialog = document.querySelector<HTMLDialogElement>('#service-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const close = dialog.querySelector<HTMLButtonElement>('button.close')!;
  const content = dialog.querySelector<HTMLElement>('[data-detail-content]')!;
  const loading = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const scroll = dialog.querySelector<HTMLElement>('.scroll')!;
  const homeTitle = document.title;
  const servicePage = document.querySelector<HTMLElement>('[data-service-page]');
  let opener: HTMLAnchorElement | null = null;
  let request: AbortController | undefined;

  function jumpTo(target: HTMLElement) {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }

  const show = async (url: URL) => {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    if (!dialog.open) dialog.showModal();
    if (!servicePage && url.pathname !== '/services/' + content.firstElementChild?.getAttribute('data-service-detail')) {
      loading.hidden = false;
      content.hidden = true;
      dialog.removeAttribute('aria-labelledby');
      scroll.scrollTop = 0;
      try {
        // Each canonical page contains the same server-rendered detail as the first card.
        const response = await fetch(url.pathname, { signal: controller.signal });
        if (!response.ok) throw new Error('Service page unavailable');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const article = page.querySelector('[data-service-detail]');
        if (!article) throw new Error('Service details missing');
        if (controller.signal.aborted) return;
        content.replaceChildren(article);
      } catch {
        if (!controller.signal.aborted) location.replace(url.href);
        return;
      }
    }
    loading.hidden = true;
    content.hidden = false;
    dialog.setAttribute('aria-labelledby', 'service-detail-title');
    document.title = content.querySelector('h1')!.textContent + ' · passkey.works';
    scroll.scrollTop = 0;
    const target = url.hash && document.getElementById(url.hash.slice(1));
    if (target && content.contains(target)) jumpTo(target);
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    let link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!link) {
      const row = event.target.closest('[data-directory] tbody tr');
      if (!row || event.target.closest('button, input, select, textarea') || window.getSelection()?.isCollapsed === false) return;
      link = row.querySelector<HTMLAnchorElement>('a.service');
    }
    if (!link || link.target || link.hasAttribute('download')) return;
    if (dialog.contains(link) && link.getAttribute('href')?.startsWith('#')) {
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      history.replaceState(history.state, '', link.hash);
      jumpTo(target);
    } else if (link.origin === location.origin && link.pathname.startsWith('/services/') && !dialog.open) {
      event.preventDefault();
      opener = link;
      history.pushState({ serviceDialog: true }, '', link.href);
      void show(new URL(link.href));
    }
  });

  function dismiss() {
    if (servicePage && !history.state?.serviceDialog) location.replace('/#sites');
    else history.back();
  }
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });
  window.addEventListener('popstate', () => {
    if (servicePage && !location.pathname.startsWith('/services/')) {
      location.reload();
    } else if (servicePage || history.state?.serviceDialog) {
      void show(new URL(location.href));
    } else if (dialog.open) {
      request?.abort();
      dialog.close();
      document.title = homeTitle;
      opener?.focus({ preventScroll: true });
    }
  });

  if (servicePage) {
    const overview = document.querySelector<HTMLTemplateElement>('#directory-overview')!;
    content.replaceChildren(servicePage.querySelector('[data-service-detail]')!);
    servicePage.replaceWith(overview.content);
    void show(new URL(location.href));
  }
}
