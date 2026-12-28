// Shared by the popup and the settings page.
const inputs = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll("[data-setting]"));

const version = document.getElementById("version");
if (version) version.textContent = "Version " + chrome.runtime.getManifest().version;

if (/mac/i.test(navigator.platform)) {
  for (const el of document.querySelectorAll("[data-shortcut]")) el.textContent = "⌘⇧C";
}

chrome.storage.sync.get({ copyEnabled: true, groupsEnabled: false }).then((values) => {
  for (const input of inputs) input.checked = values[/** @type {string} */ (input.dataset.setting)] === true;
});

for (const input of inputs) {
  input.addEventListener("change", () => chrome.storage.sync.set({ [/** @type {string} */ (input.dataset.setting)]: input.checked }));
}

// The popup and the settings page can be open together.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  for (const input of inputs) {
    const change = changes[/** @type {string} */ (input.dataset.setting)];
    if (change) input.checked = change.newValue === true;
  }
});
