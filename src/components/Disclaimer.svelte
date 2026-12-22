<script lang="ts">
  // The footer: where the data come from and which catalog is loaded, label links, funding
  // and the full disclaimer. On paper: the EPA credit, the short notice, funding, the citation
  // and where to read the full disclaimer. Its bottom padding also makes room for the compare tray.
  import { getApp } from '../lib/context';
  import { fmt } from '../lib/format';
  import { SITE_URL, citationText, loadedNotice } from '../lib/currency';

  const app = getApp();
  const details = $derived(
    app.loadState === 'ready'
      ? loadedNotice(app.catalog, app.status, app.flags.usingEmbeddedSnapshot)
      : null,
  );
</script>

<!-- Full-width band below the page (like the hero above it); the text keeps a readable
     measure in a grid: the notices side by side, the draft disclaimer in two columns. -->
<footer
  class="site-footer mt-12 border-t border-cream-line bg-cream pt-8 pb-[calc(48px+var(--comparison-clearance,0px))] text-sm/[1.8] text-ink-muted print:m-0 print:bg-transparent print:pt-[12pt] print:pb-0 print:text-[8.5pt]/[1.45] phone:pb-[calc(96px+var(--comparison-clearance,0px))] [&_h3]:mt-0 [&_h3]:mb-1.5 [&_h3]:font-heading [&_h3]:text-base/[1.4] [&_h3]:font-bold [&_h3]:text-ink [&_p]:mt-0 [&_p]:mb-2 [&_strong]:text-brand-700"
>
  <div class="shell">
    <div
      class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] gap-x-12 gap-y-2 print:grid-cols-2 print:gap-x-6"
    >
      <section class="max-w-[75ch]" aria-labelledby="about-data-title">
        <h3 id="about-data-title">About these data</h3>
        {#if details}<p id="catalog-details" class="print:hidden">
            <strong>{details.title}.</strong>
            {details.message}
          </p>{/if}
        <p>
          Pesticide registration data used in this work were obtained from the Active Pesticide
          Product Registration Informational Listing (APPRIL) database, developed and maintained by
          the U.S. Environmental Protection Agency (EPA), Office of Pesticide Programs (OPP). The
          views and conclusions expressed herein are those of the authors and do not necessarily
          reflect the official policies or endorsements of the U.S. Environmental Protection Agency.
        </p>
        <p>
          <strong>Educational reference only.</strong> Data may be incomplete, inaccurate, or out of date.
          Verify the exact product, current label, federal and state registration, and applicable restrictions
          before use. EPA ingredient percentages are not application rates; check the source concentration
          basis. Inclusion is not an endorsement or an efficacy rating.
        </p>
      </section>
      <section class="max-w-[75ch]" aria-labelledby="label-links-title">
        <h3 id="label-links-title" class="print:hidden">About label links</h3>
        <p id="label-help" class="print:hidden">
          <strong>EPA-accepted label (PDF)</strong> opens EPA’s file for that exact registration:
          EPA’s acceptance letter first, then the EPA-accepted master label, which can differ from
          the label on the container. <strong>Find product label</strong> opens EPA’s label search
          where there is no direct file (distributor products: search the full EPA number, or ask
          the registrant for the marketed label). Newer supplemental labeling is linked separately.
          Each product’s details give its file date. PDFs need an internet connection.
          <strong>Label links (CSV)</strong> (in the Download menu) saves the links for all matching products
          across every page.
        </p>
        <h3 id="funding-title">Funding sources</h3>
        <p>
          This work is supported by the Regional Integrated Pest Management Centers through the Crop
          Protection and Pest Management Program, project award nos. 2026-70006-46985,
          2026-70006-46996, 2026-70006-46995, and 2026-70006-46994 from the U.S. Department of
          Agriculture’s National Institute of Food and Agriculture.
        </p>
        <div class="hidden print:block" data-testid="print-citation">
          <h3>Citation</h3>
          {#if app.loadState === 'ready'}<p>{citationText(app.catalog, fmt(app.today))}</p>{/if}
          <p>
            <strong>Full disclaimer and limitation of liability:</strong> at the foot of the online
            tool, {SITE_URL}
          </p>
        </div>
      </section>
    </div>
    <!-- A focus target (tabindex -1): the hero's "Full disclaimer" link focuses it. -->
    <section
      id="tool-disclaimer"
      class="mt-6 border-t border-cream-line pt-5 print:hidden"
      aria-labelledby="tool-disclaimer-title"
      tabindex="-1"
    >
      <h3 id="tool-disclaimer-title">Disclaimer &amp; limitation of liability</h3>
      <div class="columns-[2_22rem] gap-x-12 *:break-inside-avoid">
        <p>
          “What’s on Your Seed?” is an educational reference for identifying and comparing seed
          treatment products. It is not legal advice, a product recommendation, or authorization to
          purchase, sell, apply, plant, or otherwise use a pesticide or treated seed.
        </p>
        <p>
          Information is compiled from external sources and may contain errors, omissions, or
          outdated material. Registration status, labels, restrictions, product formulations, and
          availability can change after a source is published or retrieved. Displayed dates describe
          the identified records; they do not guarantee that every field is current. A missing
          record does not establish that a product is prohibited, and a listed product does not
          establish that a particular use is permitted. Third-party information and linked websites
          are outside CPN’s control.
        </p>
        <p>
          Before acting, users are responsible for independently confirming the exact product and
          full EPA registration number, current labeling and seed-tag instructions, federal and
          state registration status, and all applicable use restrictions and requirements with the
          appropriate regulatory authority and product manufacturer. Always read and follow current
          labeling. This tool does not replace those requirements or professional advice appropriate
          to the situation.
        </p>
        <p>
          To the fullest extent permitted by applicable law, the Crop Protection Network (CPN), its
          participating institutions, contributors, and data managers provide this tool and its
          information “as is” and “as available,” without express or implied warranties, including
          warranties of accuracy, completeness, timeliness, merchantability, or fitness for a
          particular purpose. To that same extent, they disclaim liability for losses, damages,
          claims, or expenses arising from use of, inability to use, or reliance on the tool,
          including errors, omissions, delayed updates, or inaccurate third-party information, and
          resulting crop injury, reduced yield, or economic loss. Nothing in this notice excludes or
          limits liability that cannot lawfully be excluded or limited.
        </p>
        <p>
          Reference to a product, manufacturer, or service does not constitute endorsement.
          Inclusion or omission is not a finding of safety, efficacy, suitability, or legal
          authorization.
        </p>
      </div>
    </section>
  </div>
</footer>

<style>
  /* Printing a product dialog prints the dialog only (as base.css does for the page). */
  @media print {
    :global(body:has(dialog[open])) .site-footer {
      display: none;
    }
  }
</style>
