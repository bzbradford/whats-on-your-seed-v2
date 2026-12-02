<script lang="ts">
  // Master-era footer text and draft disclaimer, plus (4a.5) the catalog details that the
  // Oct 19 "EPA workbook loaded" notice used to show.
  import { getApp } from '../lib/context';
  import { loadedNotice } from '../lib/currency';

  const app = getApp();
  const details = $derived(
    app.loadState === 'ready'
      ? loadedNotice(app.catalog, app.status, app.flags.usingEmbeddedSnapshot)
      : null,
  );
</script>

<!-- Full-width band below the page (like the hero above it); the text keeps a readable
     measure in a grid: the notices side by side, the draft disclaimer in two columns. -->
<footer class="disclaimer site-footer">
  <div class="shell">
    <div class="footer-top">
      <section class="footer-section" aria-labelledby="about-data-title">
        <h3 id="about-data-title">About these data</h3>
        {#if details}<p id="catalog-details">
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
      <section class="footer-section" aria-labelledby="label-links-title">
        <h3 id="label-links-title">About label links</h3>
        <p id="label-help" class="label-help">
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
      </section>
    </div>
    <section id="tool-disclaimer" class="footer-section" aria-labelledby="tool-disclaimer-title">
      <h3 id="tool-disclaimer-title">
        Draft disclaimer &amp; limitation of liability <br />
        <strong> [Proposed language — pending CPN legal review.] </strong>
      </h3>
      <div class="guide-copy">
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
  .disclaimer {
    font-size: 12px;
    color: var(--muted);
    padding: 24px 0 110px;
    max-width: 1000px;
  }
  .disclaimer strong {
    color: var(--ink);
  }
  @media print {
    .disclaimer {
      display: none !important;
    }
  }
  .disclaimer {
    font-size: 0.875rem;
  }
  @media screen {
    .disclaimer {
      line-height: 1.8;
      padding-top: 30px;
    }
    .disclaimer strong {
      color: var(--green-dark);
    }
  }
  .label-help {
    margin: 12px 0 0;
    line-height: 1.6;
  }
  @media print {
    .label-help {
      display: none;
    }
  }
  .site-footer {
    max-width: none;
    margin-top: 48px;
    padding: 32px 0 calc(48px + var(--comparison-clearance, 0px));
    --footer-rule: #e2dfd2;
    background: var(--cream);
    border-top: 1px solid var(--footer-rule);
  }
  /* Phones: clear the pinned "Show filters" button. */
  @media screen and (max-width: 700px) {
    .site-footer {
      padding-bottom: calc(96px + var(--comparison-clearance, 0px));
    }
  }
  .footer-top {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 8px 48px;
  }
  .footer-section {
    max-width: 75ch;
  }
  .footer-top .footer-section > :global(:first-child) {
    margin-top: 0;
  }
  #tool-disclaimer {
    max-width: none;
    margin-top: 24px;
    padding-top: 20px;
    border-top: 1px solid var(--footer-rule);
  }
  /* The long legal text reads in two columns on wide screens. */
  #tool-disclaimer :global(.guide-copy) {
    columns: 2 22rem;
    column-gap: 48px;
  }
  #tool-disclaimer :global(.guide-copy p) {
    break-inside: avoid;
  }
  .footer-section h3 {
    margin: 0 0 6px;
    color: var(--ink);
    font: 700 1rem/1.4 var(--font-heading);
  }
  .footer-section p {
    margin: 0 0 8px;
  }
  /* Printed views keep the disclaimer (the Oct 19 print CSS hid it). */
  @media print {
    .disclaimer {
      display: block !important;
      margin: 0;
      padding: 12pt 0 0;
      background: none;
    }
    #tool-disclaimer :global(.guide-copy) {
      columns: auto;
    }
    /* Printing a product dialog prints the dialog only (as base.css does for the page). */
    :global(body:has(dialog[open])) .disclaimer {
      display: none !important;
    }
  }
</style>
