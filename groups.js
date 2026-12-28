(() => {
  "use strict";
  const SEL = self.TMS_SELECTORS;
  const names = ["Group 1", "Group 2", "Group 3"];
  let busy = false;
  let enabled = false; // Sort with Claude is opt-in; see the popup or Settings.
  const sections = () => [...document.querySelectorAll(SEL.boardSection)];
  const title = el => el.querySelector(SEL.boardSectionTitle)?.textContent.trim();
  const notify = (message, ms = 6000) => (self.TMS_TOAST ? self.TMS_TOAST(message, ms) : console.warn('Todoist Task Toolkit:', message));
  const groupName = name => {
    const match = /^Group ([123])(?:$|\s|[—–:|\-])/i.exec(name || '');
    return match ? `Group ${match[1]}` : null;
  };
  const noSection = () => sections().find(el => el.getAttribute('data-column-navigation-element') === 'null');
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function waitFor(fn) {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const result = fn();
      if (result) return result;
      await sleep(100);
    }
    throw new Error('Todoist did not confirm the change. Check your sections before retrying.');
  }
  function projectUrl() {
    const url = new URL(location.href);
    return /^\/app\/(inbox|project\/[^/]+)\/?$/.test(url.pathname)
      ? url.origin + url.pathname : null;
  }
  function checkContext(url) {
    if (projectUrl() !== url) throw new Error('The project changed. Return to the original board and retry.');
  }
  function scroller() {
    let el = (noSection() || sections()[0])?.parentElement;
    while (el && el !== document.body) {
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return el;
      el = el.parentElement;
    }
    return null;
  }
  // Todoist virtualizes wide boards. Scan every column before deciding a group is missing.
  async function scanBoard(url) {
    const found = new Map();
    const scroll = scroller();
    const original = scroll?.scrollLeft || 0;
    try {
      if (scroll) scroll.scrollLeft = 0;
      for (let page = 0; page < 100; page++) {
        await sleep(120);
        checkContext(url);
        for (const section of sections()) {
          const name = groupName(title(section));
          if (name) {
            const id = section.getAttribute('data-column-navigation-element');
            if (found.has(name) && found.get(name) !== id) throw new Error(`There are multiple ${name} sections. Rename duplicates before sorting.`);
            found.set(name, id);
          }
        }
        if (!scroll || scroll.scrollLeft + scroll.clientWidth >= scroll.scrollWidth - 2) return found;
        scroll.scrollLeft += Math.max(100, scroll.clientWidth / 2);
      }
      throw new Error('This board is too wide to check safely. No groups were created.');
    } finally {
      if (scroll?.isConnected) scroll.scrollLeft = original;
      await sleep(120);
    }
  }
  async function createGroup(name, anchorName, url) {
    checkContext(url);
    if (document.querySelector(SEL.sectionForm)) throw new Error('Finish or cancel the open section form first.');
    let column = anchorName ? sections().find(el => groupName(title(el)) === anchorName) : noSection();
    const scroll = scroller();
    if (!column && scroll) { scroll.scrollLeft = 0; await sleep(120); }
    for (let page = 0; !column && scroll && page < 100; page++) {
      checkContext(url);
      column = anchorName ? sections().find(el => groupName(title(el)) === anchorName) : noSection();
      if (column) break;
      scroll.scrollLeft += Math.max(100, scroll.clientWidth / 2);
      await sleep(120);
      column = anchorName ? sections().find(el => groupName(title(el)) === anchorName) : noSection();
    }
    // Named sections have an extra sortable wrapper that No Section does not.
    // Scope insertion to the column's stable outer wrapper, not its direct parent.
    const wrapper = column?.closest(SEL.dragScrollTarget);
    const trigger = wrapper?.querySelector(SEL.addSectionButton);
    if (!trigger) throw new Error(`Cannot find Add section after ${anchorName || 'No Section'}. No further sections were created; reload Todoist and retry.`);
    trigger.click();
    const input = await waitFor(() => document.querySelector(SEL.sectionNameInput));
    checkContext(url);
    /** @type {(this: HTMLInputElement, v: string) => void} */ (/** @type {PropertyDescriptor} */ (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')).set).call(input, name);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const submit = await waitFor(() => {
      const button = input.closest('form')?.querySelector('button[type="submit"]');
      return button && !button.disabled && button.getAttribute('aria-disabled') !== 'true' && button;
    });
    checkContext(url);
    submit.click();
    // Never retry a timed-out submission: it may already have succeeded remotely.
    await waitFor(() => sections().find(el => groupName(title(el)) === name));
    await waitFor(() => !document.querySelector(SEL.sectionForm));
  }
  const LABEL = 'Sort with Claude';
  let resetTimer = 0;
  async function run(button) {
    if (busy) return;
    busy = true;
    clearTimeout(resetTimer);
    const label = /** @type {HTMLElement} */ (button.querySelector('span'));
    button.disabled = true;
    label.textContent = 'Preparing groups…';
    try {
      const url = projectUrl();
      if (!url) throw new Error('Open an Inbox or project board first.');
      // A tab left open across an extension reload loses chrome.runtime.
      if (!chrome.runtime?.id) throw new Error('The extension was updated. Refresh this page, then try again.');
      const existing = await scanBoard(url);
      for (let index = 0; index < names.length; index++) {
        if (!existing.has(names[index])) await createGroup(names[index], names[index - 1], url);
      }
      checkContext(url);
      const confirmed = await scanBoard(url);
      if (!names.every(name => confirmed.has(name))) throw new Error('Could not verify all three groups. Claude was not opened.');
      const ask = async type => {
        const response = await chrome.runtime.sendMessage({ type, projectUrl: url });
        if (!response?.ok) throw new Error(response?.error || 'Could not reach the extension. Reload this page and try again.');
        return response;
      };
      const { prompt } = await ask('tms-claude-prompt');
      // Copy before the new tab takes focus away from this page.
      const copied = !!(await self.TMS_COPY?.(prompt));
      await ask('tms-open-claude');
      notify(copied ? 'Prompt opened in Claude and copied. Review it, then press Send.' : 'Claude opened, but the prompt could not be copied.');
      label.textContent = 'Opened in Claude';
      resetTimer = setTimeout(() => { label.textContent = LABEL; }, 6000);
    } catch (error) {
      label.textContent = LABEL;
      notify(/** @type {Error} */ (error).message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  }
  function mount() {
    const existingItem = /** @type {HTMLElement | null} */ (document.querySelector('.tms-group-nav-item'));
    if (!enabled) {
      existingItem?.remove();
      return;
    }
    const navigation = document.querySelector(SEL.sidebarMenu);
    const available = !!projectUrl() && sections().length > 0;
    if (existingItem) {
      existingItem.hidden = !available;
      /** @type {HTMLButtonElement} */ (existingItem.querySelector('button')).disabled = busy;
      return;
    }
    // Fail soft: without the sidebar menu or any board section, add nothing.
    if (!navigation || !available) return;
    const item = document.createElement('li');
    item.className = 'tms-group-nav-item';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tms-group-btn';
    const label = document.createElement('span');
    label.textContent = LABEL;
    if (self.TMS_ICON) button.append(self.TMS_ICON('M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z'));
    button.append(label);
    button.title = 'Prepare Group 1, 2 and 3 sections, then copy the sorting prompt and open it in Claude';
    button.disabled = busy;
    button.addEventListener('mousedown', event => event.stopPropagation());
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      run(button);
    });
    item.appendChild(button);
    navigation.appendChild(item);
  }
  // One throttled observer instead of a 500ms interval.
  let timer = 0;
  const schedule = () => { if (!timer) timer = setTimeout(() => { timer = 0; mount(); }, 250); };
  const observer = new MutationObserver(records => {
    if (records.some(r => !(r.target.nodeType === 1 ? /** @type {Element} */ (r.target) : r.target.parentElement)?.closest('.tms-group-nav-item'))) schedule();
  });
  // Groups is off by default: only watch the page while it is switched on.
  const setEnabled = value => {
    enabled = value;
    if (enabled) observer.observe(document.body, { childList: true, subtree: true });
    else { observer.disconnect(); clearTimeout(timer); timer = 0; }
    mount();
  };
  chrome.storage.sync.get({ groupsEnabled: false }).then(v => setEnabled(v.groupsEnabled === true));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.groupsEnabled) setEnabled(changes.groupsEnabled.newValue === true);
  });
})();
