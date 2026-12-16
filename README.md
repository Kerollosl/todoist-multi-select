# Todoist Task Toolkit

Chrome extension for copying selected Todoist tasks, plus an optional (off by default) helper that prepares board sections and hands a sorting prompt to Claude. No build step or API key is required. Unofficial; not affiliated with Todoist or Anthropic.

## Install or update

Load this folder as an unpacked extension in `chrome://extensions`. After updating, click **Reload** on **Todoist Task Toolkit**, then refresh your Todoist tabs. The version is shown in the toolbar popup. Run `./package.sh` to build the store zip.

## Groups + Claude

Off by default. Turn it on under the extension options (toolbar icon, then Open options). In an Inbox or project **board view**, click **Groups + Claude** in the sidebar below the main navigation links. Open the sidebar if it is collapsed.

The extension creates missing **Group 1**, **Group 2**, and **Group 3** sections, verifies them, copies the sorting prompt to your clipboard, and opens a new claude.ai chat with the prompt filled in. Review it and press **Send**. If the chat opens empty, paste the prompt. Enable the Todoist connector in Claude so it can make the changes.

The prompt asks Claude to move active No Section tasks into the three groups and order each from quickest to hardest while respecting prerequisites. The exact text is in `buildPrompt()` in `background.js`.

Existing groups and tasks are reused. Missing groups are inserted after the preceding group; Group 1 goes after No Section. Existing sections are not reordered. Duplicate group prefixes stop the action for review. Virtualized board columns are scanned before creation and each creation is verified. If creation times out, inspect Todoist before retrying.

## Copy selected tasks

Select Todoist tasks, then use the floating **Copy** button or **Cmd/Ctrl + Shift + C**. The button sits above the native selection toolbar, including in narrow windows. Copying offers the existing choice to keep the tasks or mark them complete.

The selection toolbar replaces **Labels** with **Priority**, which opens Todoist's native bulk priority picker. Other actions remain in **More actions**.
