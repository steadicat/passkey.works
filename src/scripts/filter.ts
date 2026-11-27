/** Directory rows are rendered in descending score order. Filters and sort order can be shared by URL. */
function sortByScore(body: HTMLTableSectionElement, ascending: boolean) {
  const rows = [...body.rows];
  rows.sort((a, b) => {
    const unscoredLast = Number(a.dataset.score === undefined) - Number(b.dataset.score === undefined);
    const byScore = Number(a.dataset.score ?? -1) - Number(b.dataset.score ?? -1);
    const byCoverage = Number(b.dataset.coverage) - Number(a.dataset.coverage);
    const byName = (a.dataset.label ?? '').localeCompare(b.dataset.label ?? '');
    return unscoredLast || (ascending ? byScore : -byScore) || byCoverage || byName;
  });
  body.append(...rows);
}

export function initFilters() {
  const form = document.querySelector<HTMLFormElement>('#filters');
  if (!form) return;
  const search = form.querySelector<HTMLInputElement>('[name="q"]')!;
  const toggle = form.querySelector<HTMLButtonElement>('#choose-filters')!;
  const panel = form.querySelector<HTMLElement>('#filter-options')!;
  const directory = document.querySelector<HTMLElement>('[data-directory]')!;
  const body = directory.querySelector('tbody')!;
  const scoreHeading = directory.querySelector<HTMLTableCellElement>('[data-score-heading]')!;
  const scoreButton = scoreHeading.querySelector<HTMLButtonElement>('[data-sort-score]')!;
  const empty = document.querySelector<HTMLElement>('[data-empty]')!;

  const initial = new URLSearchParams(location.search);
  search.value = initial.get('q') ?? '';
  for (const box of panel.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
    box.checked = !!initial.get(box.name)?.split(',').includes(box.value);
  }

  function expandFilters(expanded: boolean) {
    panel.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
  }

  let ascending = false;
  function setSort(lowestFirst: boolean) {
    if (ascending !== lowestFirst) sortByScore(body, lowestFirst);
    ascending = lowestFirst;
    scoreHeading.setAttribute('aria-sort', ascending ? 'ascending' : 'descending');
    scoreButton.setAttribute('aria-label', ascending ? 'Sort by highest score first' : 'Sort by lowest score first');
  }

  const applyFilters = (updateUrl: boolean) => {
    const query = search.value.trim().toLowerCase();
    const data = new FormData(form);
    const must = data.getAll('must').map(String);
    const scenarios = data.getAll('scenario').map(String);
    let visible = 0;
    for (const row of body.rows) {
      const matches = (row.dataset.name ?? '').includes(query)
        && must.every((id) => row.getAttribute(`data-c-${id}`) === 'yes')
        && scenarios.every((id) => row.getAttribute(`data-s-${id}`) === 'pass');
      row.hidden = !matches;
      if (matches) visible++;
    }
    directory.hidden = visible === 0;
    empty.hidden = visible > 0;
    const count = must.length + scenarios.length;
    toggle.textContent = count ? `Choose filters (${count})` : 'Choose filters';

    if (updateUrl) {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (must.length) params.set('must', must.join(','));
      if (scenarios.length) params.set('scenario', scenarios.join(','));
      if (ascending) params.set('sort', 'score-asc');
      history.replaceState(history.state, '', params.size ? `?${params}#sites` : location.pathname);
    }
  };

  setSort(initial.get('sort') === 'score-asc');
  applyFilters(false);
  expandFilters(!!panel.querySelector(':checked'));
  toggle.hidden = false;
  toggle.addEventListener('click', () => expandFilters(panel.hasAttribute('hidden')));
  form.addEventListener('input', () => applyFilters(true));
  form.addEventListener('reset', () => {
    setSort(false);
    setTimeout(() => applyFilters(true));
  });
  scoreButton.addEventListener('click', () => {
    setSort(!ascending);
    applyFilters(true);
  });
}
