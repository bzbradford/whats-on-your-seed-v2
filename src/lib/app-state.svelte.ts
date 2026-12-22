// Application state (Svelte 5 runes). Thin glue: all rules live in the
// framework-free modules it calls (the URL and history in `url-sync.ts`, the DOM side of
// navigation in `page-dom.ts`). Components read this and call its methods.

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
  describesCatalog,
  fetchCatalogOrNull,
  fetchPublished,
  fetchStatus,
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
  activeElement,
  closeDialogElement,
  focusById,
  focusFollowsTab,
  restoreFocus,
  revealTab,
  scrollToTabBar,
  tabBarScrollTarget,
} from './page-dom';
import {
  VIEWS,
  keepEdits,
  parseState,
  serializeState,
  type DialogContent,
  type ParsedUrl,
  type View,
} from './url-state';
import { pageLabel, printScope } from './print';
import { browserHost, UrlSync, type UrlHost } from './url-sync';
import type { Catalog, SyncStatus, UpdateHistory } from './types';
import { getViewMode } from './view-mode';

export { type View, type DialogContent };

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
  /** The published status of the displayed catalog (null when unknown). */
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
  /** Ingredient guide: search, filters and order. */
  ingredientFilters = $state<IngredientFilters>(emptyIngredientFilters());
  /** Cards or List on the Ingredient guide; remembered per viewer. */
  ingredientView = $state<ProductView>(ingredientViewPref.load());

  /**
   * Today (America/Chicago) for date-dependent views (the matrix's label-review status and
   * "prepared" date). Refreshed on every poll and tab switch, so an open page crosses midnight.
   */
  today = $state(localDate());

  /** While the page prints (`print.ts`): Explore lists every match if few enough, and all ingredients. */
  printing = $state(false);

  #pageState = $state({ key: '', page: 1 });
  #toastTimer: ReturnType<typeof setTimeout> | undefined;
  #polling = false;
  readonly announcer: Announcer;
  /** The remembered views at startup, to tell a choice made while the catalog loads. */
  readonly #startViews = { products: this.productView, ingredients: this.ingredientView };
  readonly #host: UrlHost | null;
  readonly #sync: UrlSync | null;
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
  /** Any filter or catalog change returns to page 1. */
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
  /** What Explore prints: every match, or the current page of a long list. */
  printScope = $derived(
    printScope(this.#listed, this.pageInfo, this.count, this.#listed > this.result.products.length),
  );
  /**
   * What the printed page says it holds. Until `printing` is on, only the current page is
   * drawn, so a list of several pages is labelled as one page of it.
   */
  printLabel = $derived(
    this.printing || this.pageInfo.pages === 1
      ? this.printScope.label
      : pageLabel(this.#listed, this.pageInfo, this.#listed > this.result.products.length),
  );
  #printsAll = $derived(this.printing && this.printScope.all);
  /** Grouped: the sections (or parts of them) the current page shows; null when not grouped. */
  pageGroups = $derived(
    !this.productSections
      ? null
      : this.#printsAll
        ? pageSections(this.productSections, 1, this.#listed)
        : pageSections(this.productSections, this.pageInfo.page, PAGE_SIZE),
  );
  /**
   * The products the current page shows, each once. Grouped, paging counts listings (a
   * product under each of its groups), so these come from `pageGroups`, not a slice of the
   * ungrouped results (which runs out pages before the listings do).
   */
  pageProducts = $derived(
    this.pageGroups
      ? this.pageGroups.flatMap((part) => part.items).filter((p, i, all) => all.indexOf(p) === i)
      : this.#printsAll
        ? this.result.products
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
    this.#sync = this.#host
      ? new UrlSync(this.#host, {
          embed: this.embed,
          shown: () => ({ tab: this.view, dialog: this.dialog !== null }),
        })
      : null;
    // The tab needs no catalog: show it from the first paint. The rest waits for the data.
    this.view = parseState(search, this.catalog).tab;
  }

  // ---- loading and refresh -------------------------------------------------

  async load(): Promise<void> {
    const embedded = await loadEmbedded();
    if (embedded) {
      this.flags.usingEmbeddedSnapshot = true;
      this.history = embedded.history;
      this.#setup(embedded.catalog);
      this.#settleStatus(embedded.status);
      await this.poll();
    } else await this.#loadPublished();
    setInterval(() => void this.poll(), POLL_INTERVAL_MS);
  }

  /** The first catalog: at startup, or from a later poll when none could be loaded then. */
  async #loadPublished(): Promise<void> {
    const { catalog, status, history } = await fetchPublished(this.dataBase);
    this.flags.catalogPollFailed = !catalog;
    this.flags.statusPollFailed = !status;
    if (history) this.history = history;
    if (catalog) this.#setup(catalog);
    else this.loadState = 'unavailable';
    this.#settleStatus(status);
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

  /**
   * Show a fetched status only with the catalog it describes: the files can arrive from
   * different publications while one is being deployed. Without one, the dates shown are
   * the catalog's own.
   */
  #settleStatus(fetched: SyncStatus | null): void {
    if (fetched && describesCatalog(fetched, this.catalog)) this.status = fetched;
    else if (this.status && !describesCatalog(this.status, this.catalog)) this.status = null;
  }

  /**
   * The five-minute check. Fetches the small sync-status.json (and history) and only
   * re-downloads catalog.json when the status isn't about the displayed catalog, or when
   * none is displayed yet. So a catalog that lags its status is asked for again on every
   * poll until they agree. A newer catalog keeps the user's filters and selection.
   */
  async poll(): Promise<void> {
    this.today = localDate();
    if (this.#polling) return;
    this.#polling = true;
    try {
      if (!this.catalog.products.length) {
        await this.#loadPublished();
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
      if (!describesCatalog(status, this.catalog)) {
        const next = await fetchCatalogOrNull(this.dataBase);
        if (!next) {
          // Keep the displayed catalog and its status; retry on the next poll.
          this.flags.catalogPollFailed = true;
          return;
        }
        if (catalogChanged(this.catalog, next)) this.#replaceCatalog(next);
      }
      // The displayed catalog is the published one.
      this.flags.catalogPollFailed = false;
      this.flags.usingEmbeddedSnapshot = false;
      this.#settleStatus(status);
    } finally {
      this.#polling = false;
    }
  }

  #replaceCatalog(next: Catalog): void {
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

  // ---- printing ------------------------------------------------------------

  /** Printing starts or ends (`watchPrinting`): the caller draws the change at once (flushSync). */
  setPrinting(on: boolean): void {
    if (on) this.today = localDate();
    this.printing = on;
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

  /** Switch tab; the ingredient guide announces its count on arrival. */
  async goTo(id: string, moveFocus = false): Promise<void> {
    if (!(VIEWS as readonly string[]).includes(id)) return;
    if (this.dialog) this.closeDialog(false);
    // A new tab starts at the top of its content (measured before the content swaps).
    const barTop = this.view !== id ? tabBarScrollTarget() : null;
    this.today = localDate();
    this.view = id as View;
    await tick();
    if (barTop !== null) scrollToTabBar(barTop);
    revealTab(id);
    // preventScroll: the tab is already visible, and focusing it would otherwise nudge the
    // page down past the pinned header's scroll-padding.
    if (moveFocus) focusById('tab-' + id, { preventScroll: true });
  }

  async compare(): Promise<void> {
    await this.goTo('matrix');
    focusById('matrix-title');
  }

  #dialogTrigger: Element | null = null;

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
      this.#sync?.leaveDialogEntry();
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
    if (!this.dialog) this.#dialogTrigger = activeElement();
    this.dialog = content;
  }

  closeDialog(restore = true): void {
    closeDialogElement();
    this.dialog = null;
    if (restore) restoreFocus(this.#dialogTrigger, this.view);
    this.#dialogTrigger = null;
  }

  // ---- URL state -----------------------------------------------------------
  //
  // `url-sync.ts` decides push vs replace (its header has the history rules); this glue
  // feeds it the serialized state and applies Back/Forward.

  /** Keep the URL in step with the state, and follow Back/Forward. Returns a stop function. */
  startUrlSync(): () => void {
    const host = this.#host;
    const sync = this.#sync;
    if (!host || !sync) return () => {};
    const stopEffect = $effect.root(() => {
      $effect(() => sync.write(this.urlQuery));
    });
    const stopListening = host.listen(() => this.#onPopState(host, sync));
    return () => {
      stopEffect();
      stopListening();
      sync.cancel();
    };
  }

  /** Back/Forward: show what the entry's URL describes. */
  #onPopState(host: UrlHost, sync: UrlSync): void {
    sync.cancel();
    if (this.loadState !== 'ready') return;
    this.#applyUrl(parseState(host.search(), this.catalog), false);
    sync.popped(this.urlQuery ?? '');
  }

  /**
   * Apply a parsed URL. `initial`: the first catalog, where an absent value keeps the
   * viewer's saved preference (view pill, comparison), the tab was already set, and what
   * the viewer typed or chose while it loaded (minutes, if it was unavailable) wins over
   * the link's value for that control. A link's comparison is only taken then: later
   * entries differ from it because the viewer changed it, and Back shouldn't undo that.
   */
  #applyUrl(parsed: ParsedUrl, initial: boolean): void {
    const tabChanges = !initial && parsed.tab !== this.view;
    const sameDialog = dialogKey(parsed.dialog) === dialogKey(this.dialog);
    // Back out of a dialog: focus returns to what opened it (or follows the tab switch).
    if (this.dialog && !parsed.dialog) this.closeDialog(!tabChanges);
    if (tabChanges) void this.goTo(parsed.tab, focusFollowsTab(this.view));
    if (parsed.products) {
      const described = parsed.products.filters;
      this.filters = initial
        ? keepEdits(described, this.filters, { ...emptyFilters(), end: this.filters.end })
        : described;
      // The link's page is a page of the link's results.
      const edited = initial && JSON.stringify(this.filters) !== JSON.stringify(described);
      this.page = edited ? 1 : parsed.products.page;
      const view = parsed.products.productView;
      const chosen = initial && this.productView !== this.#startViews.products;
      if (view && !chosen) this.productView = view;
      else if (!initial) this.productView = 'cards';
    }
    if (parsed.ingredients) {
      const described = parsed.ingredients.filters;
      this.ingredientFilters = initial
        ? keepEdits(described, this.ingredientFilters, emptyIngredientFilters())
        : described;
      const view = parsed.ingredients.view;
      const chosen = initial && this.ingredientView !== this.#startViews.ingredients;
      if (view && !chosen) this.ingredientView = view;
      else if (!initial) this.ingredientView = 'cards';
    }
    if (parsed.compare && initial) {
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
