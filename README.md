# Errands
A phone-first daily errand planner. No build step.

## Publish with GitHub Pages
1. Create a repository named `errands` (public on a free plan).
2. Upload all these files to its root.
3. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.
4. Open `https://YOUR-USERNAME.github.io/errands/`. On iPhone: Share → Add to Home Screen.

## Data
Saved only in your browser. Use Settings → Export backup regularly.

## Services
OpenFreeMap (maps), Photon by Komoot (place search) and routing.openstreetmap.de (travel times). No keys; light personal use only. Map data © OpenStreetMap contributors.

## Reminders (iOS Shortcut)
A web page cannot write to Reminders, so Errands hands each stop to a Shortcut you create once. It sends a stop to the Shortcut when you tap **Send to Reminders**, and when you close the edit card after adding, changing or deleting a stop. Turn the automatic send off in Settings.

Create a shortcut named exactly `Errands Reminders` (or change the name in Errands Settings):

1. **Get Dictionary from Input** (the Shortcut Input).
2. **Get Dictionary Value** for each key: `action`, `marker`, `title`, `due`, `notes`. After each, add **Set Variable** named after the key.
3. **Find Reminders** where **Notes contains** `marker`. Limit to 1.
4. Add a **Text** action containing only the `action` variable. Shortcuts only offers "is" on text, so this step is needed.
5. **If** the Text **is** `delete`:
   - **If** Reminders **has any value**, use **Delete Reminders** if your iOS offers it, otherwise **Edit Reminder** and turn **Is Completed** on.
6. **Otherwise** (`upsert`):
   - **Get Dates from Input** on `due`.
   - **If** Reminders **has any value**: **Edit Reminder** with `title`, `notes` and the date as Due Date.
   - **Otherwise**: **Add New Reminder** with `title`, `notes` and the date as Due Date.

Each reminder's Notes start with `errands:<id>`. The Shortcut uses that line to find the same reminder again, so leave it in.

Checklist items appear as ☐ / ☑ lines in the Notes, because Shortcuts cannot create Reminders subtasks.
