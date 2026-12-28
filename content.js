(() => {
  "use strict";

  const SEL = self.TMS_SELECTORS;
  const firstMatch = (root, list) => {
    for (const selector of list) {
      const found = root.querySelector(selector);
      if (found) return found;
    }
    return null;
  };

  // --- Settings (Copy is on unless the user turns it off in Options) ---
  let copyEnabled = true;
  chrome.storage.sync.get({ copyEnabled: true }).then((v) => { copyEnabled = /** @type {boolean} */ (v.copyEnabled); schedule(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.copyEnabled) { copyEnabled = changes.copyEnabled.newValue !== false; schedule(); }
  });

  // --- Cached selection (captured BEFORE click can deselect) ---
  let cachedTasks = [];

  // --- Dock: the one place this extension shows anything, just above Todoist's
  // selection toolbar. It holds the Copy button and, above it, a message card. ---
  const mk = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  function icon(d) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", class: "tms-icon", "aria-hidden": "true" })) svg.setAttribute(k, v);
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
  }
  const ICONS = {
    copy: "M9 9h10v11H9zM5 15V4h10",
    done: "M5 12.5l4.5 4.5L19 7.5",
    info: "M12 11v6M12 7v.5",
  };
  const isMac = /mac/i.test(navigator.platform);

  const dock = mk("div", "tms-dock");
  // Todoist's own opt-out: clicking the dock must not clear the selection
  // while off-screen tasks are still being collected.
  dock.setAttribute("data-selection-clear-disabled", "");
  for (const type of ["mousedown", "click"]) dock.addEventListener(type, (e) => e.stopPropagation());
  const card = mk("div", "tms-card");
  card.hidden = true;
  const cardIcon = mk("span", "tms-card-icon");
  const cardText = mk("div", "tms-card-text");
  cardText.setAttribute("role", "status");
  const cardActions = mk("div", "tms-card-actions");
  card.append(cardIcon, cardText, cardActions);
  dock.appendChild(card);
  document.body.appendChild(dock);

  // The open "Mark complete?" offer, or null while the card is a plain message.
  /** @type {{ url: string, returnFocus: HTMLElement | null, cleared: boolean } | null} */
  let offer = null;
  let cardTimer;
  function hideCard() {
    clearTimeout(cardTimer);
    const back = card.contains(document.activeElement) ? offer?.returnFocus : null;
    offer = null;
    card.hidden = true;
    if (back?.isConnected) back.focus();
  }
  function hideCardAfter(ms) {
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => {
      // Never take the card away while someone is on it.
      if (offer && card.matches(":hover, :focus-within")) hideCardAfter(2000);
      else hideCard();
    }, ms);
  }
  function showCard(title, detail, kind, ms) {
    hideCard();
    cardIcon.replaceChildren(icon(ICONS[kind]));
    card.dataset.kind = kind;
    card.hidden = false;
    cardText.replaceChildren(mk("strong", "", title));
    if (detail) cardText.append(mk("span", "", detail));
    cardActions.replaceChildren();
    hideCardAfter(ms);
  }
  const showToast = (msg, ms = 2500, kind = "info") => showCard(msg, "", kind, ms);
  // Shared with groups.js (same content-script world) so errors use the card, not alert().
  self.TMS_TOAST = showToast;
  self.TMS_ICON = icon;

  // Sit centered above Todoist's toolbar. Once it closes, keep the last position.
  function placeDock() {
    const bar = document.querySelector(SEL.selectionToolbar)?.getBoundingClientRect();
    if (!bar || !bar.width || bar.top < innerHeight / 2) return;
    const center = Math.min(Math.max(bar.left + bar.width / 2, 220), innerWidth - 220);
    dock.style.setProperty("--tms-bottom", `${Math.round(innerHeight - bar.top + 10)}px`);
    dock.style.setProperty("--tms-left", `${Math.round(center)}px`);
  }

  // --- Theme: follow Todoist's own background, not just the OS setting ---
  function updateTheme() {
    let bg = "";
    for (const el of [document.body, document.documentElement]) {
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== "transparent" && !/rgba\(.*,\s*0\)$/.test(c)) { bg = c; break; }
    }
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bg);
    const dark = m
      ? (0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3]) < 128
      : matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.tmsTheme = dark ? "dark" : "light";
  }

  // --- Walk a DOM subtree, preserving anchor URLs ---
  function extractTextWithUrls(el) {
    if (!el) return "";

    function walk(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent;
      if (node.nodeType !== Node.ELEMENT_NODE) return "";

      const tag = node.tagName.toUpperCase();

      if (tag === "A") {
        const href = node.href || ""; // node.href resolves to absolute URL
        const inner = Array.from(node.childNodes).map(walk).join("").trim();
        const text = inner || node.textContent.trim();
        // Use markdown link syntax to keep URL bound to its text
        if (href && !href.startsWith("javascript:") && href !== "#" && href !== text) {
          return `[${text}](${href})`;
        }
        return text || href;
      }

      if (tag === "BR") return "\n";
      if (["P", "DIV", "LI"].includes(tag)) {
        return Array.from(node.childNodes).map(walk).join("") + "\n";
      }

      return Array.from(node.childNodes).map(walk).join("");
    }

    return walk(el).replace(/\n+$/, "").trim();
  }

  // --- Extract task content from a board_task element ---
  function extractFromElement(el) {
    // Title: inner_content class holds the task name
    const titleEl = firstMatch(el, SEL.taskTitle);
    const title = titleEl ? extractTextWithUrls(titleEl) : "Untitled";

    // Description
    const descEl = firstMatch(el, SEL.taskDescription);
    const description = descEl ? extractTextWithUrls(descEl) : "";

    // Due date
    const dueEl = firstMatch(el, SEL.taskDue);
    const dueDate = dueEl?.textContent?.trim() || "";

    // Subtasks
    const subItems = el.querySelectorAll(SEL.taskSubtasks);
    const subtasks = Array.from(subItems).map((s) => s.textContent.trim()).filter(Boolean);

    // Task ID from id attribute
    const taskId = el.id?.replace("task-", "") || "";

    // The same task can appear twice in one view; the selection ID tells them apart.
    const key = el.getAttribute("data-selection-id") || el.id;

    return { title, description, dueDate, subtasks, taskId, key, el };
  }

  // --- Mark a task complete by clicking its native checkbox ---
  function completeTask(el) {
    if (!el || !document.body.contains(el)) return false;
    const checkbox = firstMatch(el, SEL.taskCheckbox);
    if (!checkbox) return false;
    // Already completed by hand since it was copied: a click would reopen it.
    if (checkbox.getAttribute("aria-checked") === "true" || /incomplete/i.test(checkbox.getAttribute("aria-label") || "")) return true;
    checkbox.click();
    return true;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Each task is clicked at most once, looked up by ID because Todoist may have
  // unmounted or replaced the element since it was copied.
  async function completeTasks(tasks) {
    const pending = new Set(tasks.map((t) => t.taskId).filter(Boolean));
    let done = 0;
    const completeRendered = async () => {
      let acted = true;
      // Completed cards leave the list and pull later ones into view, so look again.
      while (acted) {
        acted = false;
        for (const id of [...pending]) {
          const el = document.getElementById(`task-${id}`);
          if (!el) continue;
          pending.delete(id);
          if (completeTask(el)) { done++; acted = true; }
          await sleep(80); // let Todoist process each click
        }
        if (acted) await sleep(200);
      }
      return pending.size === 0;
    };
    if (!(await completeRendered())) await walkTasks(completeRendered);
    return done;
  }

  // --- Todoist only renders the cards near the viewport. Scroll through every
  // column, calling visit(column) at each stop until it returns true, then restore. ---
  function scrollParent(el, axis) {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const overflow = getComputedStyle(p)[axis === "x" ? "overflowX" : "overflowY"];
      const extra = axis === "x" ? p.scrollWidth - p.clientWidth : p.scrollHeight - p.clientHeight;
      if (extra > 1 && /auto|scroll/.test(overflow)) return p;
    }
    return null;
  }

  async function walkTasks(visit) {
    const url = location.href;
    const active = (el) => el.isConnected && location.href === url;

    async function walkDown(list, root = list) {
      const scroll = scrollParent(list, "y");
      if (!scroll) return visit(root);
      const original = scroll.scrollTop;
      try {
        scroll.scrollTop = 0;
        for (let page = 0; page < 300 && active(scroll); page++) {
          await sleep(120);
          if (await visit(root)) return true;
          if (scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2) return false;
          scroll.scrollTop += Math.max(100, scroll.clientHeight * 0.8);
        }
        return false;
      } finally {
        if (active(scroll)) scroll.scrollTop = original;
      }
    }

    const lists = () => [...document.querySelectorAll(SEL.taskList)];
    const first = lists()[0];
    if (!first) {
      const row = document.querySelector(SEL.selectionIdTask);
      if (row) await walkDown(row, document);
      return;
    }
    const board = scrollParent(first.parentElement, "x");
    const original = board?.scrollLeft || 0;
    const seen = new Set();
    try {
      if (board) board.scrollLeft = 0;
      for (let page = 0; page < 100; page++) {
        await sleep(120);
        for (const list of lists()) {
          const id = list.getAttribute("aria-labelledby") || list;
          if (seen.has(id) || !list.isConnected) continue;
          seen.add(id);
          if (await walkDown(list)) return;
        }
        if (!board || !active(board) || board.scrollLeft + board.clientWidth >= board.scrollWidth - 2) return;
        board.scrollLeft += Math.max(100, board.clientWidth / 2);
      }
    } finally {
      if (board && active(board)) board.scrollLeft = original;
    }
  }

  // Todoist's own "N selected" count, which includes cards that are not rendered.
  function nativeSelectedCount() {
    const match = /\d+/.exec(document.querySelector(SEL.selectionToolbar)?.textContent || "");
    return match ? Number(match[0]) : 0;
  }

  // Every selected task in board order, scrolling only when some are not rendered.
  async function collectSelectedTasks(expected, onProgress) {
    const rendered = scanSelectedTasks();
    if (rendered.length >= expected) return rendered;
    const found = new Map();
    // One column at a time, so the copied list keeps the board's order.
    await walkTasks((root) => {
      for (const t of scanSelectedTasks(root)) if (!found.has(t.key)) found.set(t.key, t);
      onProgress(found.size);
      return found.size >= expected;
    });
    return found.size >= rendered.length ? [...found.values()] : rendered;
  }

  // --- Scan DOM for currently selected tasks ---
  function scanSelectedTasks(root = document) {
    // board_task elements with aria-selected="true"
    const selected = root.querySelectorAll(SEL.selectedTask);

    const results = [];
    for (const el of selected) {
      results.push(extractFromElement(el));
    }

    // Fallback: also check for data-selection-id presence with selected state
    if (results.length === 0) {
      const withSelectionId = root.querySelectorAll(SEL.selectionIdTask);
      for (const el of withSelectionId) {
        if (el.getAttribute("aria-selected") === "true") {
          results.push(extractFromElement(el));
        }
      }
    }

    return results;
  }

  // --- Build formatted text ---
  function buildCopyText(tasks) {
    return tasks
      .map((t, i) => {
        const lines = [`${i + 1}. ${t.title}`];
        if (t.description) {
          t.description
            .split("\n")
            .filter((d) => d.trim())
            .forEach((d) => lines.push(`    - ${d.trim()}`));
        }
        return lines.join("\n");
      })
      .join("\n\n");
  }

  // --- Copy to clipboard ---
  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      ta.remove();
      return ok;
    }
  }

  self.TMS_COPY = copyToClipboard;

  // --- After copying: offer to mark the copied tasks complete. This does not block
  // the page, and ignoring it keeps the tasks. ---
  function offerToComplete(tasks, expected, viaKeyboard) {
    const count = tasks.length;
    const missing = expected - count;
    const them = count > 1 ? "them" : "it";
    const returnFocus = /** @type {HTMLElement | null} */ (document.activeElement);
    if (missing > 0) showCard(`Copied ${count} of ${expected} tasks`, `${missing} could not be read. Mark the copied ${count > 1 ? "ones" : "one"} complete?`, "info", 15000);
    else showCard(`Copied ${count} task${count === 1 ? "" : "s"}`, `Mark ${them} complete too?`, "done", 12000);
    offer = { url: location.href, returnFocus, cleared: false };
    const keep = mk("button", "tms-btn", "Keep");
    const complete = mk("button", "tms-btn tms-btn-primary", "Mark complete");
    keep.type = complete.type = "button";
    keep.addEventListener("click", hideCard);
    complete.addEventListener("click", () => markComplete(tasks));
    cardActions.replaceChildren(keep, complete);
    // Mouse users keep their focus in Todoist; keyboard users land on the safe choice.
    if (viaKeyboard) keep.focus();
  }

  async function markComplete(tasks) {
    if (copying) return;
    copying = true;
    try {
      // Clear first, so completing one task can never act on a whole selection.
      document.querySelector(SEL.clearSelectionButton)?.click();
      showToast(`Completing ${tasks.length} task${tasks.length === 1 ? "" : "s"}…`, 60000);
      const done = await completeTasks(tasks);
      if (done < tasks.length) showCard(`Completed ${done} of ${tasks.length} tasks`, "Check the rest in Todoist.", "info", 6000);
      else showToast(`Completed ${done} task${done === 1 ? "" : "s"}`, 2500, "done");
    } finally {
      copying = false;
      schedule();
    }
  }

  // Keep Todoist's own shortcuts from firing while the card has focus. Enter and
  // Space still activate the focused button.
  document.addEventListener("keydown", (e) => {
    if (!offer || !card.contains(document.activeElement)) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hideCard(); }
    else if (["Enter", " ", "Tab"].includes(e.key)) e.stopPropagation();
  }, true);

  // --- Copy button ---
  const copyBtn = mk("button", "tms-copy");
  copyBtn.type = "button";
  copyBtn.hidden = true;
  copyBtn.setAttribute("aria-keyshortcuts", isMac ? "Meta+Shift+C" : "Control+Shift+C");
  const copyLabel = mk("span", "", "Copy tasks");
  const copyKeys = mk("kbd", "tms-keys", isMac ? "⌘⇧C" : "Ctrl+Shift+C");
  copyKeys.setAttribute("aria-hidden", "true");
  copyBtn.append(icon(ICONS.copy), copyLabel, copyKeys);
  dock.appendChild(copyBtn);

  let copying = false;
  async function copySelection(viaKeyboard) {
    if (!copyEnabled || copying) return;
    copying = true;
    try {
      await runCopy(viaKeyboard);
    } finally {
      copying = false;
      copyBtn.classList.remove("busy");
      lastLabelCount = 0;
      schedule();
    }
  }

  async function runCopy(viaKeyboard) {
    hideCard();
    const expected = nativeSelectedCount();
    if (expected > document.querySelectorAll(SEL.selectedTask).length) {
      copyBtn.classList.add("busy");
      copyLabel.textContent = `Reading ${expected} tasks…`;
    }
    let tasks = await collectSelectedTasks(expected, (n) => { copyLabel.textContent = `Reading ${n} of ${expected}…`; });
    // Fall back to the tasks captured while they were still selected.
    if (tasks.length === 0) tasks = cachedTasks;

    if (tasks.length === 0) {
      showToast("No tasks found. Select some tasks first.");
      return;
    }

    const text = buildCopyText(tasks);
    if (!(await copyToClipboard(text))) {
      showCard("Could not copy", "Your browser blocked clipboard access.", "info", 4000);
      return;
    }
    const snapshot = tasks.slice();
    cachedTasks = [];
    document.querySelector(SEL.clearSelectionButton)?.click();
    offerToComplete(snapshot, Math.max(expected, snapshot.length), viaKeyboard);
  }

  // Mouse: use mousedown, which fires BEFORE Todoist's click handler deselects.
  copyBtn.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.button === 0) copySelection(false);
  });

  // Keyboard activation (Enter/Space) arrives as a click with detail 0.
  copyBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.detail === 0) copySelection(true);
  }, true);

  // --- Watch for selection bar & cache selected tasks ---
  let lastSelectedCount = 0;
  let lastLabelCount = 0;

  // Add a Priority button beside Todoist's native Labels button (Labels stays visible).
  // It opens Todoist's own bulk-action menu.
  function updateSelectionToolbar() {
    const matchesName = (el, pattern) =>
      [el.getAttribute("aria-label"), el.getAttribute("title"), el.textContent]
        .some((value) => pattern.test((value || "").trim()));
    const labels = document.querySelector(SEL.labelsToolbarButton);
    if (!labels) return;

    let bar = labels.parentElement;
    while (bar && bar !== document.body) {
      const buttons = Array.from(bar.querySelectorAll('button, [role="button"]'));
      // The final icon-only control is Todoist's More actions button. Its
      // accessible name can vary, so use the toolbar structure as a fallback.
      const nativeButtons = buttons.filter((el) => !el.classList.contains("tms-priority-button"));
      const more = nativeButtons.find((el) => matchesName(el, /more actions/i)) || nativeButtons.at(-1);
      const deleteButton = nativeButtons.find((el) => matchesName(el, /^delete(?:\s|$)/i));
      const isToolbar = nativeButtons.length >= 3 && nativeButtons.length <= 12 &&
        deleteButton && more !== deleteButton && nativeButtons.indexOf(more) > nativeButtons.indexOf(deleteButton);
      if (isToolbar && more && more !== labels) {
        if (bar.querySelector(".tms-priority-button")) return;
        const priority = document.createElement("button");
        priority.type = "button";
        // Preserve Todoist's button and inner text classes so typography,
        // spacing, hover and focus states match the neighboring controls.
        priority.className = `${labels.className} tms-priority-button`;
        priority.setAttribute("aria-label", "Priority");
        priority.setAttribute("aria-haspopup", "true");
        priority.append(...Array.from(labels.childNodes, (node) => node.cloneNode(true)));
        const icon = priority.querySelector("svg");
        if (icon) {
          icon.setAttribute("aria-hidden", "true");
          icon.innerHTML = '<path d="M5.5 20V4.5c4-3 8 3 13 0v10c-5 3-9-3-13 0" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>';
        }
        const textNodes = document.createTreeWalker(priority, NodeFilter.SHOW_TEXT);
        while (textNodes.nextNode()) {
          if (/** @type {string} */ (textNodes.currentNode.textContent).trim() === "Labels") {
            textNodes.currentNode.textContent = "Priority";
          }
        }
        priority.addEventListener("click", () => more.click());
        labels.insertAdjacentElement("afterend", priority);
        return;
      }
      bar = bar.parentElement;
    }
  }

  function checkForSelectionBar() {
    updateTheme();
    if (offer && offer.url !== location.href) hideCard(); // the copied tasks are on another page
    if (!copyEnabled) {
      copyBtn.hidden = true;
      return;
    }
    updateSelectionToolbar();
    if (copying) return; // scrolling through columns changes what is rendered
    const selectedCount = document.querySelectorAll(SEL.selectedTask).length;

    // Also check for the native "N selected" action bar (Todoist renders it
    // as a fixed bar with role or specific data attributes near the bottom)
    let nativeBarVisible = false;
    if (selectedCount === 0) {
      nativeBarVisible = !!document.querySelector(SEL.nativeSelectionBar);
    }

    const hasSelection = selectedCount > 0 || nativeBarVisible;

    // A new selection replaces the offer about the previous one.
    if (offer && !hasSelection) offer.cleared = true;
    if (offer?.cleared && hasSelection) hideCard();

    if (hasSelection) {
      placeDock();
      // Only re-scan if count changed to avoid redundant DOM walks
      if (selectedCount !== lastSelectedCount) {
        const found = scanSelectedTasks();
        if (found.length > 0) {
          cachedTasks = found;
        }
        lastSelectedCount = selectedCount;
      }
      const total = Math.max(nativeSelectedCount(), selectedCount);
      if (total > 0 && total !== lastLabelCount) {
        lastLabelCount = total;
        copyLabel.textContent = `Copy ${total} task${total > 1 ? "s" : ""}`;
      }
      copyBtn.hidden = false;
    } else {
      if (lastSelectedCount > 0) lastSelectedCount = 0;
      cachedTasks = [];
      copyBtn.hidden = true;
    }
  }

  // One throttled MutationObserver replaces the old 300ms polling. The first
  // change runs a check at once (so selection is cached before a click can
  // deselect it); further changes within 120ms are coalesced into one more check.
  let lastRun = 0;
  let pending = 0;
  function schedule() {
    const wait = 120 - (performance.now() - lastRun);
    if (wait <= 0) { lastRun = performance.now(); checkForSelectionBar(); return; }
    if (!pending) pending = setTimeout(() => { pending = 0; schedule(); }, wait);
  }
  const ours = (node) => {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!el && el.closest(".tms-dock, .tms-priority-button") !== null;
  };
  // Class changes anywhere on the page (hover, focus, animations) are noise; only
  // class changes on task rows or the native selection toolbar can affect selection.
  const CLASS_TARGETS = `.board_task, [data-testid="task-card"], ${SEL.selectionIdTask}, ${SEL.nativeSelectionBar}`;
  const relevant = (r) => {
    if (ours(r.target)) return false; // ignore our own UI so we never trigger ourselves
    if (r.type !== "attributes" || r.attributeName !== "class") return true;
    return r.target.nodeType === 1 && r.target.matches(CLASS_TARGETS);
  };
  new MutationObserver((records) => {
    if (records.some(relevant)) schedule();
  }).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-selected", "class"], // selection is aria-selected; style churns on hover/drag
  });
  addEventListener("resize", schedule);
  schedule();

  // --- Keyboard shortcut: Cmd/Ctrl + Shift + C (e.code works on every layout) ---
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "KeyC" && copyEnabled) {
      if (nativeSelectedCount() > 0 || cachedTasks.length > 0 || scanSelectedTasks().length > 0) {
        e.preventDefault();
        copySelection(true);
      }
    }
  });

})();
