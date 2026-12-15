<script lang="ts">
  import logo from '../assets/cpn-logo-2022.png';
  import { eyebrow } from './ui/variants';

  // The CPN page header: the logo (linking to the CPN site) and the tool's name. Its own
  // component so it can become the CPN tools' shared header (the ROI app's too). Printed
  // as the green rule only; hidden in ?embed (embed.css).
  let { toolName }: { toolName: string } = $props();
</script>

<header class="border-t-4 border-b border-t-brand-600 border-b-line bg-surface-raised">
  <div
    class="shell flex min-h-27 items-center justify-between gap-6 py-3 print:hidden phone:min-h-24 phone:gap-3"
  >
    <a
      class="inline-flex min-w-0 flex-[0_1_240px] items-center phone:flex-[0_1_210px] narrow:flex-[0_1_185px]"
      target="_blank"
      rel="noopener noreferrer"
      href="https://cropprotectionnetwork.org/"
      aria-label="Crop Protection Network home (opens in a new tab)"
    >
      <img
        class="block h-auto w-60 max-w-full phone:w-52.5 narrow:w-46.25"
        src={logo}
        width="678"
        height="272"
        alt="Crop Protection Network — A Product of Land Grant Universities"
      />
    </a><span
      class={eyebrow({ class: 'py-2 text-center phone:max-w-32 phone:text-right' })}
      id="build-label"
    >
      {toolName}
    </span>
  </div>
</header>
