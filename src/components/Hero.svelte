<script lang="ts">
  import { TitleBand } from '@cpn/ui';
  import { getViewMode } from '../lib/view-mode';

  // The page hero: the CPN tools' shared title band with the kind of tool, its title and intro.
  // ?embed shrinks it to the title on a slim band. Not printed. The disclaimer and the data
  // line are below it (ToolNotes).
  const embedded = getViewMode(location.search) === 'embed';
  const TITLE = 'What’s on your seed?';
</script>

<section class="hero print:hidden" aria-label={TITLE}>
  {#if embedded}
    <div class="border-b-4 border-accent bg-brand-700">
      <h1 class="shell py-2 font-heading text-2xl font-bold text-white">{TITLE}</h1>
    </div>
  {:else}
    <TitleBand
      eyebrow="Seed treatment database"
      title={TITLE}
      intro="Get to know the ingredients in seed treatments. Explore their purpose, compare product facts, and connect every decision to the source."
    />
  {/if}
</section>

<style>
  /* The band's content lines up with this app's narrower page (.shell in base.css) */
  .hero {
    --container-page: 1320px;
    --page-gutter: 40px;
  }
  @media screen and (max-width: 1100px) {
    .hero {
      --page-gutter: 28px;
    }
  }
  @media screen and (max-width: 700px) {
    .hero {
      --page-gutter: 20px;
    }
  }
  @media screen and (max-width: 380px) {
    .hero {
      --page-gutter: 16px;
    }
  }
</style>
