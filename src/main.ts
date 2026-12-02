import { mount } from 'svelte';
import './styles/fonts.css';
import './styles/base.css';
import './styles/legacy.css';
import './styles/tokens.css';
import './styles/field-controls.css';
import './styles/tags.css';
import './styles/list-table.css';
import './styles/doc.css';
import './styles/embed.css';
import App from './App.svelte';
import { getViewMode } from './lib/view-mode';

document.documentElement.dataset.view = getViewMode(window.location.search);

// Mount straight into <body>: legacy print rules select `body > header` / `body > main`.
const app = mount(App, { target: document.body });

export default app;
