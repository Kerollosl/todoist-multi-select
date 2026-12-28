# Todoist Task Toolkit

Chrome extension that adds two things to Todoist in your browser. No build step or API key. Unofficial; not affiliated with Todoist or Anthropic.

| Feature | Default | What it does |
|---|---|---|
| Copy selected tasks | On | Copies a selection as a clean numbered list, then offers to mark the tasks complete |
| Sort with Claude | Off | Prepares three board sections and opens a sorting prompt in Claude |

Turn either one on or off in the toolbar popup. Changes apply right away. **Settings and help** in the popup shows the steps for each feature and the version.

## Install or update

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder. Needs Chrome 111 or later.
3. After updating, click **Reload** on **Todoist Task Toolkit**, then refresh your Todoist tabs.

## Copy selected tasks

1. Select tasks in Todoist.
2. Click **Copy N tasks**, centered above Todoist's selection toolbar, or press **Cmd/Ctrl + Shift + C**.
3. Choose **Keep** or **Mark complete** on the small card. It does not block the page. Ignoring it, or pressing Esc after using the shortcut, keeps the tasks.

The list has each task's title and description, with links kept as Markdown:

```text
1. Call the dentist
    - Ask about [the new form](https://example.com)

2. Buy milk
```

- Todoist only draws the tasks near the screen, so for a large selection the extension scrolls through the board to read the rest. The button shows its progress.
- If some tasks cannot be read, the card says how many were copied.
- A **Priority** button is added next to **Labels** in the selection toolbar. It opens Todoist's own **More actions** menu, where priority is set.

## Sort with Claude

Turn on the Todoist connector in Claude first, so it can make the changes.

1. Open the Inbox or a project in **board view**.
2. Click **Sort with Claude** in the sidebar, below the main navigation links.
3. The extension adds any missing **Group 1**, **Group 2** and **Group 3** sections, copies the prompt and opens it in a new claude.ai chat.
4. Review the prompt and press **Send**. If the chat opens empty, paste the prompt.

The prompt asks Claude to move active No Section tasks into the three groups and order each from quickest to hardest, with prerequisites first. The exact text is in `buildPrompt()` in `background.js`.

- Existing groups are reused, and existing sections are not reordered. Group 1 goes after No Section, and each other group after the one before it.
- If two sections share a group name, nothing is created until you rename one.
- If creating a section times out, check your board before trying again.

## Privacy

There are no servers, tracking or accounts. Copied tasks go only to your clipboard. The sorting prompt holds fixed instructions and your Todoist project link, not your tasks, and reaches claude.ai in the address of the new tab. The two on/off settings are kept in Chrome sync storage.

## Development

| Path | Purpose |
|---|---|
| `content.js`, `styles.css` | Copy button, message card and Priority button |
| `groups.js` | Sort with Claude button and section creation |
| `background.js` | Sorting prompt and the Claude tab |
| `selectors.js` | Every Todoist page selector. Start here if Todoist changes its page and something stops working |
| `popup.html`, `options.html`, `ui.js`, `ui.css` | Popup and settings page |
| `docs/STORE-LISTING.md` | Draft Chrome Web Store text |

```sh
npm ci
npm run typecheck
./package.sh   # builds the store zip in dist/
```
