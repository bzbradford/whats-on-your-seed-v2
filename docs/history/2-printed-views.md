# 2. Printed views

_Status: done 2026-12-22, all five suggestions accepted. Lasting decisions are in `docs/decisions.md`._

## What printed before

Letter paper, Chromium, no filters:

| View                    | Pages | Prints                      |
| ----------------------- | ----- | --------------------------- |
| Explore, Cards          | 9     | 25 of 876 products          |
| Explore, List           | 6     | 25 of 876 products          |
| Ingredient guide, Cards | 33    | every match                 |
| Ingredient guide, List  | 21    | every match                 |
| Treatment guide         | 9     | everything (whole glossary) |
| Sources & updates       | 8     | everything                  |

The footer adds one page to each.

**Problems**

- Explore says "876 products" above the 25 it prints.
- Nothing says what the printout is, when it was printed, or how old the data is.
- **Ingredients are cut off.** Both Explore views print "+4 more" for products with more than four ingredients (40 products).
- **Explore's List loses column headings.** From the second page, Product, Active ingredients, Purpose and Signal / RUP are blank. On every page the headings are pale grey.
- "About label links" prints as a heading with nothing under it.

## Recommendation

One print header and one short footer for every tab, and Explore prints every match when there are 100 or fewer. It follows the glossary's pattern (change the page on `beforeprint`, restore it on `afterprint`), so the browser's own Print command works the same way as ours.

## Questions

1. **What does Explore print?** _Suggested: every match up to 100 products (roughly 25 pages as a List, 35 as Cards). Above that, the current page, labelled "Products 1–25 of 876", with a line saying to filter to 100 or fewer to print them all. The Download menu's print item says which one you'll get._
2. **All ingredients in print?** _Suggested: yes, in both views. Paper has no "more" to click._
3. **What goes in the header?** _Suggested: tool name and CPN, tab name, date printed, EPA data date, filters in use, and a link that reopens the view. The link always points to the website, including from an embed or the offline file._
4. **What stays in the footer?** _Suggested: the EPA credit, "Educational reference only", the funding line, the citation, and a link to the full disclaimer in place of its text. A printed product dialog already carries only the short notice. The disclaimer is legal wording, so check with CPN if they expect it in full on paper._
5. **Tighten the Ingredient guide's cards,** as the product cards were? _Suggested: yes. It still prints every match._

## Steps

1. Fix the List's column headings, the empty footer heading and the cut-off ingredients.
2. Print header and short footer, on every tab.
3. Explore's scope: the 100-product rule, its label and the menu hint. Logic and unit tests in `src/lib/print.ts`.
4. Ingredient cards.
5. E2e tests (`tests/e2e/print.spec.ts`) and README.

Also fixed on the way: long ingredient names clipped with "…", List rows split across pages, and an empty column in the grouped List.

## Already settled

- Pages print portrait on the reader's paper. The List views and a filled matrix print landscape.
- Popups never print, and an open dialog prints portrait.
- The missing-ingredient warning prints with its product.
- The glossary prints whole, even when filtered.
