// Application state (Svelte 5 runes). Thin glue: all rules live in the
// framework-free modules it calls. Components read this and call its methods.

import { tick } from 'svelte';
import { Announcer, type LiveRegions } from './announcer';
import { dataBase, loadEmbedded } from './catalog';
import {
  CAP_MESSAGE,
  MAX_COMPARE,
  comparisonProducts,
  loadSelection,
  saveSelection,
  selectedInCatalogOrder,
  setSelection,
} from './compare';
import { PUBLISHED_DATA_URL, POLL_INTERVAL_MS, type SyncFlags } from './currency';
import { localDate } from './format';
import { scroller } from './sticky';
import { listedRows, pageSections } from './grouping';
import { ingredientDisplay } from './ingredient-identity';
import { groupProducts } from './product-groups';
import {
  PAGE_SIZE,
  categoryOptions,
  countText,
  defaultEnd,
  emptyFilters,
  facetCounts,
  filterOptions,
  filterProducts,
  pageInfo,
  resetFilters,
  type Filters,
  type ListFilter,
} from './filters';
import {
  carryOver,
  catalogChanged,
  fetchCatalogOrNull,
  fetchPublished,
  fetchStatus,
  publicationChanged,
} from './sync';
import { countFacets, keepValid, toggleValues } from './facets';
import {
  INGREDIENT_FACETS,
  INGREDIENT_FILTERS,
  emptyIngredientFilters,
  filterIngredients,
  ingredientEntries,
  ingredientFilterOptions,
  matchesIngredient,
  resetIngredientFilters,
  type IngredientFilter,
  type IngredientFilters,
} from './ingredients';
import { ingredientViewPref, viewPref, type ProductView } from './preferences';
import {
  VIEWS,
  onlySearchDiffers,
  ownedQuery,
  parseState,
  serializeState,
  withState,
  type DialogContent,
  type ParsedUrl,
  type View,
} from './url-state';
import type { Catalog, SyncStatus, UpdateHistory } from './types';
import { getViewMode } from './view-mode';

export { VIEWS, type View, type DialogContent };

/**
 * The page's location and history, injectable for tests. History calls may throw (some
 * browsers restrict them on file://); then the URL just isn't updated.
 */
export interface UrlHost {
  search(): string;
  /** Whether the current history entry is one a dialog pushed (`history.state` marker). */
  dialogEntry(): boolean;
  replace(search: string, dialogEntry: boolean): void;
  push(search: string, dialogEntry: boolean): void;
  back(): void;
  /** Subscribe to popstate; returns the unsubscribe function. */
  listen(onPop: () => void): () => void;
}

const DIALOG_MARK = 'cpnSeedDialog';

/** The real location/history, or null outside a browser (unit tests of other glue). */
export function browserHost(): UrlHost | null {
  if (typeof window === 'undefined' || !window.history) return null;
  const url = (search: string) => window.location.pathname + search + window.location.hash;
  const mark = (dialog: boolean) => (dialog ? { [DIALOG_MARK]: true } : null);
  const safely = (fn: () => void) => {
    try {
      fn();
    } catch {
      // History blocked (sandboxed frame, file:// restrictions): the URL stays as it is.
    }
  };
  return {
    search: () => window.location.search,
    dialogEntry: () => {
      const state: unknown = window.history.state;
      return !!(state && typeof state === 'object' && DIALOG_MARK in state);
    },
    replace: (search, dialog) =>
      safely(() => window.history.replaceState(mark(dialog), '', url(search))),
    push: (search, dialog) => safely(() => window.history.pushState(mark(dialog), '', url(search))),
    back: () => window.history.back(),
    listen: (onPop) => {
      window.addEventListener('popstate', onPop);
      return () => window.removeEventListener('popstate', onPop);
    },
  };
}

/** Search typing is written to the URL once the viewer pauses. */
export const SEARCH_URL_DELAY_MS = 400;

const EMPTY_CATALOG = {
  mode: 'loading',
  products: [],
  meta: {},
  scope: { sites: [] },
  ingredient_reference: {},
} as unknown as Catalog;

export class AppState {
  readonly standalone: boolean;
  readonly dataBase: string;
  /** `?embed`: inside someone else's page, so history entries are never pushed. */
  readonly embed: boolean;

  // Large immutable data: replaced wholesale, never deep-proxied.
  catalog = $state.raw<Catalog>(EMPTY_CATALOG);
  status = $state.raw<SyncStatus | null>(null);
  history = $state.raw<UpdateHistory | null>(null);
  loadState = $state<'loading' | 'ready' | 'unavailable'>('loading');
  flags = $state<SyncFlags>({
    usingEmbeddedSnapshot: false,
    catalogPollFailed: false,
    statusPollFailed: false,
  });

  filters = $state<Filters>(emptyFilters());
  selected = $state<string[]>([]);
  view = $state<View>('products');
  dialog = $state<DialogContent>(null);
  filtersOpen = $state(false);
  toast = $state({ message: '', visible: false });
  live = $state<LiveRegions>({ status: '', alert: '' });
  /** Cards or List on the products tab; remembered per viewer. */
  productView = $state<ProductView>(viewPref.load());
  matrixQuery = $state('');
  /** Ingredient guide: search, filters and order (PLAN 4e). */
  ingredientFilters = $state<IngredientFilters>(emptyIngredientFilters());
  /** Cards or List on the Ingredient guide; remembered per viewer. */
  ingredientView = $state<ProductView>(ingredientViewPref.load());

  /**
   * Today (America/Chicago) for date-dependent views (the matrix's label-review status and
   * "prepared" date). Refreshed on every poll and tab switch, so an open page crosses midnight.
   */
  today = $state(localDate());

  #pageState = $state({ key: '', page: 1 });
  #toastTimer: ReturnType<typeof setTimeout> | undefined;
  #polling = false;
  /** The sync status of the publication the displayed catalog came from. */
  #catalogStatus: SyncStatus | null = null;
  readonly announcer: Announcer;
  readonly #host: UrlHost | null;
  /** The state last written to (or read from) the URL. */
  #written: { query: string; tab: View; dialog: boolean } | null = null;
  #pendingSearch: { timer: ReturnType<typeof setTimeout>; query: string } | null = null;
  /**
   * The comparison came from a `compare=` link. It is shown, but not saved over the
   * viewer's own saved comparison (localStorage) until they change it themselves: opening
   * a colleague's link shouldn't silently discard the products you were comparing. The
   * first add/remove/clear saves the selection as it then stands.
   */
  #compareFromUrl = false;

  options = $derived(categoryOptions(this.catalog));
  /** Products per filter option, given the other filters (shown beside each option). */
  facets = $derived(facetCounts(this.catalog, this.filters));
  result = $derived(filterProducts(this.catalog, this.filters));
  count = $derived(countText(this.result));
  /** Any filter or catalog change returns to page 1 (legacy `render()`). */
  #pageKey = $derived(JSON.stringify(this.filters) + this.catalog.meta.last_successful_sync);
  /** The results in sections (Group by), or null when not grouped. */
  productSections = $derived(groupProducts(this.catalog, this.result.products, this.filters.group));
  /** Rows the results list: products, or (grouped) a product under each of its groups. */
  #listed = $derived(
    this.productSections ? listedRows(this.productSections) : this.result.products.length,
  );
  pageInfo = $derived(
    pageInfo(
      this.#listed,
      this.#pageState.key === this.#pageKey ? this.#pageState.page : 1,
      this.#listed > this.result.products.length ? 'listings' : '',
    ),
  );
  /** Grouped: the sections (or parts of them) the current page shows; null when not grouped. */
  pageGroups = $derived(
    this.productSections ? pageSections(this.productSections, this.pageInfo.page, PAGE_SIZE) : null,
  );
  /**
   * The products the current page shows, each once. Grouped, paging counts listings (a
   * product under each of its groups), so these come from `pageGroups`, not a slice of the
   * ungrouped results (which runs out pages before the listings do).
   */
  pageProducts = $derived(
    this.pageGroups
      ? this.pageGroups.flatMap((part) => part.items).filter((p, i, all) => all.indexOf(p) === i)
      : this.result.products.slice(
          (this.pageInfo.page - 1) * PAGE_SIZE,
          this.pageInfo.page * PAGE_SIZE,
        ),
  );
  /** Every ingredient of the catalog, its classification and products. */
  ingredients = $derived(ingredientEntries(this.catalog));
  ingredientOptions = $derived(ingredientFilterOptions(this.catalog));
  ingredientResult = $derived(filterIngredients(this.ingredients, this.ingredientFilters));
  /** Ingredients per guide filter option, given the other filters. */
  ingredientFacets = $derived(
    countFacets(INGREDIENT_FACETS, this.ingredients, this.ingredientFilters, matchesIngredient),
  );
  comparison = $derived(comparisonProducts(this.catalog, this.selected));
  selectedProducts = $derived(selectedInCatalogOrder(this.catalog, this.selected));
  /** The URL's query for the current state (`url-state.ts`); null until the catalog loads. */
  urlQuery = $derived(
    this.loadState === 'ready'
      ? serializeState(
          {
            tab: this.view,
            filters: this.filters,
            page: this.pageInfo.page,
            productView: this.productView,
            dialog: this.dialog,
            compare: this.selected,
            ingredients: { filters: this.ingredientFilters, view: this.ingredientView },
          },
          this.catalog,
        )
      : null,
  );

  constructor(opts: { standalone: boolean; baseUrl: string; host?: UrlHost | null }) {
    this.standalone = opts.standalone;
    this.dataBase = dataBase(opts.standalone, PUBLISHED_DATA_URL, opts.baseUrl);
    this.announcer = new Announcer(this.live);
    this.#host = opts.host === undefined ? browserHost() : opts.host;
    const search = this.#host?.search() ?? '';
    this.embed = getViewMode(search) === 'embed';
    // The tab needs no catalog: show it from the first paint. The rest waits for the data.
    this.view = parseState(search, this.catalog).tab;
  }

  // ---- loading and refresh -------------------------------------------------

  async load(): Promise<void> {
    const embedded = await loadEmbedded();
    if (embedded) {
      this.flags.usingEmbeddedSnapshot = true;
      this.status = embedded.status;
      this.#catalogStatus = embedded.status;
      this.history = embedded.history;
      this.#setup(embedded.catalog);
      await this.poll();
    } else {
      const r = await fetchPublished(this.dataBase);
      if (r.catalog) {
        this.flags.catalogPollFailed = false;
        this.#catalogStatus = r.status;
        this.#setup(r.catalog);
      } else {
        this.flags.catalogPollFailed = true;
        this.loadState = 'unavailable';
      }
      this.#applyStatus(r.status, r.history);
    }
    setInterval(() => void this.poll(), POLL_INTERVAL_MS);
  }

  #setup(catalog: Catalog): void {
    this.catalog = catalog;
    this.filters.end = defaultEnd(catalog);
    this.selected = loadSelection(catalog.products);
    saveSelection(this.selected);
    // A link's values win over the saved preferences (view pill, comparison).
    if (this.#host) this.#applyUrl(parseState(this.#host.search(), catalog), true);
    this.loadState = 'ready';
  }

  #applyStatus(status: SyncStatus | null, history: UpdateHistory | null): void {
    if (status) {
      this.status = status;
      this.flags.statusPollFailed = false;
    } else this.flags.statusPollFailed = true;
    if (history) this.history = history;
  }

  /**
   * The five-minute check. Fetches the small sync-status.json (and history) and only
   * re-downloads catalog.json when the status shows a new publication, or when no
   * catalog is displayed yet. A newer catalog keeps the user's filters and selection.
   */
  async poll(): Promise<void> {
    this.today = localDate();
    if (this.#polling) return;
    this.#polling = true;
    try {
      if (!this.catalog.products.length) {
        const r = await fetchPublished(this.dataBase);
        if (r.catalog) {
          this.flags.catalogPollFailed = false;
          this.#catalogStatus = r.status;
          this.#setup(r.catalog);
        } else this.flags.catalogPollFailed = true;
        this.#applyStatus(r.status, r.history);
        return;
      }
      const { status, history } = await fetchStatus(this.dataBase);
      if (history) this.history = history;
      if (!status) {
        // Offline or unpublished: nothing could be checked.
        this.flags.statusPollFailed = true;
        if (this.flags.usingEmbeddedSnapshot) this.flags.catalogPollFailed = true;
        return;
      }
      this.flags.statusPollFailed = false;
      if (!publicationChanged(this.#catalogStatus, status)) {
        // The displayed catalog is the published one.
        this.status = status;
        this.flags.catalogPollFailed = false;
        this.flags.usingEmbeddedSnapshot = false;
        return;
      }
      const next = await fetchCatalogOrNull(this.dataBase);
      if (!next) {
        // Keep the displayed catalog and its status; retry on the next poll.
        this.flags.catalogPollFailed = true;
        return;
      }
      this.flags.catalogPollFailed = false;
      this.flags.usingEmbeddedSnapshot = false;
      this.#catalogStatus = status;
      this.status = status;
      if (catalogChanged(this.catalog, next)) {
        const kept = carryOver(this.catalog, next, this.filters, this.selected);
        this.catalog = next;
        this.filters = kept.filters;
        this.selected = kept.selected;
        this.ingredientFilters = keepValid(
          this.ingredientFilters,
          INGREDIENT_FILTERS,
          ingredientFilterOptions(next),
        );
        if (!this.#compareFromUrl) saveSelection(this.selected);
        if (this.dialog) this.closeDialog();
        this.showToast('The published catalog has been updated.');
      }
    } finally {
      this.#polling = false;
    }
  }

  // ---- products ------------------------------------------------------------

  get page(): number {
    return this.pageInfo.page;
  }
  set page(n: number) {
    this.#pageState = { key: this.#pageKey, page: n };
  }

  reset(): void {
    this.filters = resetFilters(this.filters, this.catalog);
    this.#pageState = { key: '', page: 1 };
  }

  /**
   * A clicked tag: add its value(s) to a list filter, or remove them when they are all
   * chosen already (a crop family stands for several sites).
   */
  toggleFilter(field: ListFilter, values: readonly string[]): void {
    this.filters = toggleValues(this.filters, field, values, filterOptions(this.options)[field]);
  }

  setProductView(view: ProductView): void {
    this.productView = view;
    viewPref.save(view);
  }

  // ---- ingredient guide ----------------------------------------------------

  /** A clicked tag on an ingredient: add its value(s) to a guide filter, or remove them. */
  toggleIngredientFilter(field: IngredientFilter, values: readonly string[]): void {
    this.ingredientFilters = toggleValues(
      this.ingredientFilters,
      field,
      values,
      this.ingredientOptions[field],
    );
  }

  resetIngredientFilters(): void {
    this.ingredientFilters = resetIngredientFilters(this.ingredientFilters);
  }

  setIngredientView(view: ProductView): void {
    this.ingredientView = view;
    ingredientViewPref.save(view);
  }

  // ---- comparison ----------------------------------------------------------

  /** Add/remove a product. Returns false when refused (unknown id or four selected). */
  setComparison(id: string, checked: boolean): boolean {
    const { selected, result } = setSelection(this.selected, this.catalog.products, id, checked);
    if (result === 'unknown') return false;
    if (result === 'full') {
      this.showToast(CAP_MESSAGE);
      return false;
    }
    this.selected = selected;
    this.#compareFromUrl = false;
    saveSelection(this.selected);
    const name = this.catalog.products.find((p) => p.id === id)?.name;
    this.announcer.announce(
      `${name} ${checked ? 'added to' : 'removed from'} comparison. ${selected.length} of ${MAX_COMPARE} selected.`,
    );
    return true;
  }

  clearComparison(): void {
    this.selected = [];
    this.#compareFromUrl = false;
    saveSelection(this.selected);
    focusById(this.view === 'matrix' ? 'matrix-search' : 'query');
    this.announcer.announce('Comparison cleared.');
  }

  // ---- navigation, dialog, toast -------------------------------------------

  /** Switch tab (legacy `tabs`); the ingredient guide announces its count on arrival. */
  async goTo(id: string, moveFocus = false): Promise<void> {
    if (!(VIEWS as readonly string[]).includes(id)) return;
    if (this.dialog) this.closeDialog(false);
    // A new tab starts at the top of its content: if the page is scrolled past the tab
    // bar (so it's pinned), jump back to where the bar sits; in the hero, stay put.
    // Measure before swapping content: the browser's scroll anchoring moves the page as
    // the old tab hides, so measuring afterwards misses the case.
    const sentinel = globalThis.document?.querySelector('.tabs-sentinel');
    const page = sentinel ? scroller() : null;
    const barTop = sentinel && page ? sentinel.getBoundingClientRect().top + page.scrollTop : null;
    const pastBar = this.view !== id && barTop !== null && page!.scrollTop > barTop;
    this.today = localDate();
    this.view = id as View;
    await tick();
    // Floor: scrollTo rounds, and landing a fraction past the sentinel would pin the bar.
    if (pastBar) page!.scrollTo({ top: Math.floor(barTop!), behavior: 'instant' });
    // Phones: the tab row scrolls sideways; keep the active tab in view. Only the row
    // scrolls: scrollIntoView would also move the page vertically (it honours the pinned
    // header's scroll-padding) and undo the jump above.
    const tab = globalThis.document?.getElementById('tab-' + id);
    const row = tab?.parentElement;
    if (tab && row && row.scrollWidth > row.clientWidth) {
      const left = tab.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft) row.scrollLeft = Math.max(0, left - 8);
      else if (left + tab.offsetWidth > row.scrollLeft + row.clientWidth)
        row.scrollLeft = left + tab.offsetWidth - row.clientWidth + 8;
    }
    // preventScroll: the tab is already visible, and focusing it would otherwise nudge the
    // page down past the pinned header's scroll-padding.
    if (moveFocus) focusById('tab-' + id, { preventScroll: true });
  }

  /** Hero shortcuts: open a tab and focus its search box. */
  async start(id: 'products' | 'ingredients'): Promise<void> {
    await this.goTo(id);
    focusById(id === 'products' ? 'query' : 'ingredient-search');
  }

  async compare(): Promise<void> {
    await this.goTo('matrix');
    focusById('matrix-title');
  }

  #dialogTrigger: Element | null = null;
  #leaveDialogEntry = false;

  /**
   * "Show these products": the Explore tab with every filter cleared, then `patch`
   * applied (so the count matches what the caller described), e.g. `{ frac: ['4'] }` from
   * a guide table or `{ ingredient: [...] }` from an ingredient. From a dialog, the
   * dialog's history entry is replaced rather than stepped back over.
   */
  async showProducts(patch: Partial<Filters>): Promise<void> {
    this.filters = { ...resetFilters(this.filters, this.catalog), ...patch };
    this.page = 1;
    if (this.dialog) {
      this.#leaveDialogEntry = true;
      this.closeDialog(false);
    }
    await this.goTo('products');
    focusById('count', { preventScroll: true });
  }

  /**
   * The Explore tab filtered to one ingredient (by any spelling), plus `patch` (the
   * Ingredient guide passes its crop and technology filters along).
   */
  showIngredientProducts(name: string, patch: Partial<Filters> = {}): Promise<void> {
    const display = ingredientDisplay(this.catalog, name);
    return this.showProducts({ ...patch, ingredient: [display] });
  }

  openDialog(content: Exclude<DialogContent, null>): void {
    if (!this.dialog) this.#dialogTrigger = globalThis.document?.activeElement ?? null;
    this.dialog = content;
  }

  closeDialog(restore = true): void {
    // Close the element now: focus can't move out of a modal dialog while it's open.
    (globalThis.document?.getElementById('dialog') as HTMLDialogElement | null)?.close();
    this.dialog = null;
    if (restore && globalThis.document) {
      const trigger = this.#dialogTrigger as HTMLElement | null;
      const valid =
        trigger?.isConnected &&
        trigger !== document.body &&
        !trigger.closest('[hidden]') &&
        trigger.getClientRects().length &&
        !(trigger as HTMLButtonElement).disabled;
      (valid ? trigger : document.getElementById('tab-' + this.view))?.focus();
    }
    this.#dialogTrigger = null;
  }

  // ---- URL state -----------------------------------------------------------
  //
  // History rules: switching tab or opening a dialog pushes an entry, so Back returns to
  // the previous tab or closes the dialog. Filters, search, sort, page, view and the
  // comparison replace the current entry (search typing after a pause). Closing a dialog
  // from the page steps back over the entry its opening pushed, so Back doesn't reopen
  // it. In `?embed` (someone else's page) every change replaces: the host page's Back
  // button stays theirs.

  /** Keep the URL in step with the state, and follow Back/Forward. Returns a stop function. */
  startUrlSync(): () => void {
    const host = this.#host;
    if (!host) return () => {};
    const stopEffect = $effect.root(() => {
      $effect(() => this.#writeUrl(host, this.urlQuery));
    });
    const stopListening = host.listen(() => this.#onPopState(host));
    return () => {
      stopEffect();
      stopListening();
      this.#cancelPendingSearch();
    };
  }

  #writeUrl(host: UrlHost, query: string | null): void {
    if (query === null) return;
    const before = this.#written;
    if (before?.query === query) return;
    const now = { query, tab: this.view, dialog: this.dialog !== null };
    this.#written = now;
    if (!before) {
      // First write after loading: tidy the link (drop invalid or default values).
      this.#replace(host, query);
      return;
    }
    const navigable = !this.embed;
    const inDialogEntry = before.dialog && host.dialogEntry();
    if (this.#leaveDialogEntry) {
      // The dialog led somewhere new (showIngredientProducts): its entry becomes that view,
      // so Back returns to where the dialog was opened.
      this.#leaveDialogEntry = false;
      this.#cancelPendingSearch();
      this.#replace(host, query);
      return;
    }
    if (navigable && inDialogEntry && !now.dialog && before.tab === now.tab) {
      // Closed from the page: go back over the dialog's entry (the previous entry is this
      // same view without the dialog), so Back doesn't reopen it. popstate re-applies it.
      this.#cancelPendingSearch();
      host.back();
      return;
    }
    const opened = !before.dialog && now.dialog;
    // A tab switch from inside a pushed dialog entry reuses that entry: Back then returns
    // to the page the dialog was opened from.
    const switched = before.tab !== now.tab && !inDialogEntry;
    if (navigable && (opened || switched)) {
      this.#flushPendingSearch(host);
      host.push(withState(host.search(), query), now.dialog);
      return;
    }
    if (onlySearchDiffers(before.query, query)) {
      this.#cancelPendingSearch();
      const timer = setTimeout(() => this.#flushPendingSearch(host), SEARCH_URL_DELAY_MS);
      this.#pendingSearch = { timer, query };
      return;
    }
    this.#cancelPendingSearch();
    this.#replace(host, query);
  }

  #replace(host: UrlHost, query: string): void {
    host.replace(withState(host.search(), query), this.dialog !== null && host.dialogEntry());
  }

  #flushPendingSearch(host: UrlHost): void {
    const pending = this.#pendingSearch;
    if (!pending) return;
    this.#cancelPendingSearch();
    this.#replace(host, pending.query);
  }

  #cancelPendingSearch(): void {
    if (this.#pendingSearch) clearTimeout(this.#pendingSearch.timer);
    this.#pendingSearch = null;
  }

  /** Back/Forward: show what the entry's URL describes. */
  #onPopState(host: UrlHost): void {
    this.#cancelPendingSearch();
    if (this.loadState !== 'ready') return;
    this.#applyUrl(parseState(host.search(), this.catalog), false);
    const query = this.urlQuery ?? '';
    this.#written = { query, tab: this.view, dialog: this.dialog !== null };
    // A catalog refresh may have dropped values the entry had: tidy it.
    if (ownedQuery(host.search()) !== query) this.#replace(host, query);
  }

  /**
   * Apply a parsed URL. `initial`: the first load, where an absent value keeps the
   * viewer's saved preference (view pill, comparison) and the tab was already set.
   */
  #applyUrl(parsed: ParsedUrl, initial: boolean): void {
    const tabChanges = !initial && parsed.tab !== this.view;
    const sameDialog = dialogKey(parsed.dialog) === dialogKey(this.dialog);
    // Back out of a dialog: focus returns to what opened it (or follows the tab switch).
    if (this.dialog && !parsed.dialog) this.closeDialog(!tabChanges);
    if (tabChanges) {
      const doc = globalThis.document;
      const active = doc?.activeElement;
      // Move focus to the new tab when it would otherwise be lost (in the closed dialog or
      // the hidden panel) or sit on the previous tab (the tab row's roving tabindex).
      const moveFocus =
        !!doc &&
        (!active ||
          active === doc.body ||
          active.getAttribute('role') === 'tab' ||
          !!active.closest('#' + this.view));
      void this.goTo(parsed.tab, moveFocus);
    }
    if (parsed.products) {
      this.filters = parsed.products.filters;
      this.page = parsed.products.page;
      const view = parsed.products.productView;
      if (view) this.productView = view;
      else if (!initial) this.productView = 'cards';
    }
    if (parsed.ingredients) {
      this.ingredientFilters = parsed.ingredients.filters;
      const view = parsed.ingredients.view;
      if (view) this.ingredientView = view;
      else if (!initial) this.ingredientView = 'cards';
    }
    if (parsed.compare) {
      this.selected = parsed.compare;
      this.#compareFromUrl = true;
    }
    if (parsed.dialog && !sameDialog) this.openDialog(parsed.dialog);
  }

  showToast(message: string): void {
    this.announcer.announce(message);
    this.toast = { message, visible: true };
    clearTimeout(this.#toastTimer);
    this.#toastTimer = setTimeout(() => (this.toast.visible = false), 6000);
  }
}

function dialogKey(dialog: DialogContent): string {
  return dialog ? dialog.kind + ':' + (dialog.kind === 'product' ? dialog.id : dialog.name) : '';
}

export function focusById(id: string, options?: FocusOptions): void {
  globalThis.document?.getElementById(id)?.focus(options);
}
