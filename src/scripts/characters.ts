// Cliente de personajes: inicializa la UI de Characters.astro cuando está presente en la página
import { apiGet } from '../lib/api.ts';

(() => {
  const start = () => {
    const root = document.querySelector('[data-component="characters"]') as HTMLElement | null;
    if (!root) return;

    const gridEl = root.querySelector('[data-grid]') as HTMLElement | null;
    const statusEl = root.querySelector('[data-status]') as HTMLElement | null;
    const infoEls = root.querySelectorAll('[data-info]') as NodeListOf<HTMLElement>;
    const btnPrevEls = root.querySelectorAll('[data-action="prev"]') as NodeListOf<HTMLButtonElement>;
    const btnNextEls = root.querySelectorAll('[data-action="next"]') as NodeListOf<HTMLButtonElement>;
    const perPageSelect = root.querySelector('[data-per-page]') as HTMLSelectElement | null;
    const genderSelect = root.querySelector('[data-gender]') as HTMLSelectElement | null;
    const gotoInput = root.querySelector('[data-goto]') as HTMLInputElement | null;
    const searchInput = document.getElementById('site-search') as HTMLInputElement | null;

    const urlParams = new URLSearchParams(window.location.search);
    let currentPage = Number(urlParams.get('page')) || Number(root.getAttribute('data-initial-page')) || 1;
    const limitDefault = Number(root.getAttribute('data-limit')) || 12;
    let limit = Number(urlParams.get('limit')) || limitDefault;
    let filterText = (urlParams.get('q') || '').trim();
    let gender = (urlParams.get('gender') || '').toLowerCase();
    let total = 0; // total del conjunto filtrado
    let isLoading = false;
    let allItems: any[] | null = null;

    // Inicializar UI con valores de la URL
    if (searchInput) searchInput.value = filterText;
    if (perPageSelect) {
      const option = Array.from(perPageSelect.options).find(o => Number(o.value) === limit);
      if (option) {
        perPageSelect.value = option.value;
      } else {
        const opt = document.createElement('option');
        opt.value = String(limit);
        opt.textContent = String(limit);
        perPageSelect.appendChild(opt);
        perPageSelect.value = opt.value;
      }
    }
    if (genderSelect) {
      const valid = new Set(['', 'male', 'female', 'na', 'unknown']);
      genderSelect.value = valid.has(gender) ? gender : '';
    }

    const setButtonsDisabled = (disabledPrev: boolean, disabledNext: boolean) => {
      btnPrevEls.forEach((b) => (b.disabled = disabledPrev));
      btnNextEls.forEach((b) => (b.disabled = disabledNext));
    };

    const setLoading = (loading: boolean) => {
      isLoading = loading;
      const prevDisabled = loading || currentPage <= 1;
      const hasMore = total === 0 ? true : currentPage * limit < total;
      const nextDisabled = loading || !hasMore;
      setButtonsDisabled(prevDisabled, nextDisabled);
      if (statusEl) statusEl.textContent = loading ? 'Cargando…' : '';
    };

    const renderInfo = () => {
      const totalPages: number | '—' = total ? Math.ceil(total / limit) : '—';
      const base = total
        ? `Página ${currentPage} de ${totalPages} • ${total.toLocaleString()} resultados`
        : `Página ${currentPage}`;
      const parts = [base];
      if (filterText) parts.push(`filtro: "${filterText}"`);
      if (gender) parts.push(`género: ${gender}`);
      const text = parts.join(' • ');
      infoEls.forEach((el) => (el.textContent = text));
      if (gotoInput && typeof totalPages === 'number') {
        gotoInput.placeholder = `1–${totalPages}`;
        gotoInput.value = String(currentPage);
        gotoInput.max = String(totalPages);
        gotoInput.min = '1';
      }
    };

    const updateUrl = () => {
      const sp = new URLSearchParams(window.location.search);
      sp.set('page', String(currentPage));
      sp.set('limit', String(limit));
      if (filterText) sp.set('q', filterText); else sp.delete('q');
      if (gender) sp.set('gender', gender); else sp.delete('gender');
      const newUrl = `${window.location.pathname}?${sp.toString()}`;
      window.history.replaceState({}, '', newUrl);
    };

    const renderError = (message: string) => {
      if (!statusEl) return;
      statusEl.innerHTML = '';
      const div = document.createElement('div');
      div.className = 'mx-auto max-w-md rounded-md border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300';
      div.innerHTML = `Error: ${message} <button class="ml-2 underline" data-retry>Reintentar</button>`;
      statusEl.appendChild(div);
      const retry = div.querySelector('[data-retry]') as HTMLButtonElement | null;
      retry?.addEventListener('click', () => load(currentPage));
    };

    const skeleton = () => {
      const card = `
      <div class="items-center bg-gray-50 rounded-lg shadow-sm sm:flex dark:bg-gray-800">
        <div class="sm:w-40 sm:shrink-0 flex items-center justify-center p-4">
          <div class="h-16 w-16 rounded-full bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
        </div>
        <div class="p-5 w-full">
          <div class="h-6 w-2/3 rounded bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
          <div class="mt-2 h-4 w-1/2 rounded bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
          <div class="mt-3 h-3 w-1/3 rounded bg-gray-200 dark:bg-gray-700 animate-pulse"></div>
        </div>
      </div>`;
      return card;
    };

    const renderSkeletons = (count = limit) => {
      if (!gridEl) return;
      gridEl.innerHTML = '';
      const frag = document.createDocumentFragment();
      for (let i = 0; i < count; i++) {
        const wrap = document.createElement('div');
        wrap.innerHTML = skeleton();
        const child = wrap.firstElementChild as Element | null;
        if (child) frag.appendChild(child);
      }
      gridEl.appendChild(frag);
    };

    const avatar = (name?: string) => {
      const letter = (name || '?').trim().charAt(0).toUpperCase();
      return `
      <div class="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white text-xl font-bold shadow-sm">
        ${letter}
      </div>
    `;
    };

    const toSubtitle = (c: any) => {
      const genderStr = c?.gender || '';
      const genderNice = genderStr && genderStr !== 'Unknown' ? `Género: ${genderStr}` : '';
      const age = c?.age && c.age !== 'NA' && c.age !== 'Unknown' ? `Edad: ${c.age}` : '';
      const pieces = [genderNice, age].filter(Boolean);
      return pieces.join(' • ');
    };

    const card = (c: any) => {
      const subtitle = toSubtitle(c);
      const films = Array.isArray(c?.films) ? c.films.length : 0;

      return `
      <div class="items-center bg-gray-50 rounded-lg shadow-sm sm:flex dark:bg-gray-800 dark:border-gray-700">
        <div class="sm:w-40 sm:shrink-0 flex items-center justify-center p-4">
          ${avatar(c?.name)}
        </div>
        <div class="p-5">
          <h3 class="text-xl font-bold tracking-tight text-gray-900 dark:text-white">${c?.name ?? '—'}</h3>
          ${subtitle ? `<span class="text-gray-600 dark:text-gray-300">${subtitle}</span>` : ''}
          ${films ? `<p class="mt-2 text-xs text-gray-500 dark:text-gray-400">Aparece en ${films} película(s)</p>` : ''}
        </div>
      </div>
    `;
    };

    const renderGrid = (items: any[]) => {
      if (!gridEl) return;
      gridEl.innerHTML = '';
      if (!items?.length) {
        const empty = document.createElement('div');
        empty.className = 'mx-auto max-w-2xl rounded-md border border-gray-200 p-6 text-center text-gray-700 dark:border-gray-700 dark:text-gray-300';
        empty.textContent = 'Sin resultados';
        gridEl.appendChild(empty);
        return;
      }

      const frag = document.createDocumentFragment();
      for (const c of items) {
        const wrap = document.createElement('div');
        wrap.innerHTML = card(c);
        const child = wrap.firstElementChild as Element | null;
        if (child) frag.appendChild(child);
      }
      gridEl.appendChild(frag);
    };

    const getFiltered = (items: any[]) => {
      const q = filterText.toLowerCase();
      const g = gender.toLowerCase();
      let out = items;
      if (q) out = out.filter((c) => String(c?.name || '').toLowerCase().includes(q));
      if (g) out = out.filter((c) => String(c?.gender || '').toLowerCase() === g);
      return out;
    };

    async function ensureData(): Promise<any[]> {
      if (allItems) return allItems as any[];
      const data: any = await apiGet('/people');
      const out: any[] = Array.isArray(data) ? data : (data?.people || data?.data || []);
      allItems = out;
      return out;
    }

    async function load(page: number) {
      if (isLoading) return;
      setLoading(true);
      renderSkeletons();
      try {
        const items = await ensureData();
        const filtered = getFiltered(items);
        total = Number(filtered?.length || 0);
        currentPage = Math.max(1, Number(page) || 1);
        const start = (currentPage - 1) * limit;
        const end = start + limit;
        const pageItems = filtered.slice(start, end);
        updateUrl();
        renderGrid(pageItems);
        renderInfo();
        if (statusEl) statusEl.textContent = '';
      } catch (err: any) {
        console.error(err);
        renderError(err?.message || 'No se pudo cargar');
      } finally {
        setLoading(false);
      }
    }

    btnPrevEls.forEach((b) => b.addEventListener('click', () => {
      if (currentPage > 1) load(currentPage - 1);
    }));
    btnNextEls.forEach((b) => b.addEventListener('click', () => {
      const hasMore = total === 0 ? true : currentPage * limit < total;
      if (hasMore) load(currentPage + 1);
    }));

    perPageSelect?.addEventListener('change', (e) => {
      const v = Number((e.target as HTMLSelectElement).value) || limitDefault;
      limit = v;
      currentPage = 1;
      load(currentPage);
    });

    genderSelect?.addEventListener('change', (e) => {
      gender = (e.target as HTMLSelectElement).value.toLowerCase();
      currentPage = 1;
      load(currentPage);
    });

    gotoInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const n = Number(gotoInput.value) || 1;
        const totalPages = total ? Math.ceil(total / limit) : 1;
        const target = Math.min(Math.max(1, n), totalPages);
        load(target);
      }
    });

    gotoInput?.addEventListener('blur', () => {
      const n = Number(gotoInput.value) || currentPage;
      const totalPages = total ? Math.ceil(total / limit) : 1;
      const target = Math.min(Math.max(1, n), totalPages);
      if (target !== currentPage) load(target); else gotoInput.value = String(currentPage);
    });

    searchInput?.addEventListener('input', (e) => {
      filterText = (e.target as HTMLInputElement).value.trim();
      currentPage = 1;
      load(currentPage);
    });

    // Cargar inicial
    load(currentPage);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
