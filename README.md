# Question Authoring Tool

A browser-based editor for browsing, adding, editing, and removing exam questions
stored as JSON files in a local folder.

There is no backend and no build step. The app reads your folder directly through
the browser's File System Access API, stages every change in memory, and writes
back to your files only when you explicitly ask it to.

## Requirements

- Chrome or Edge (the File System Access API is required; Firefox and Safari are not supported)
- A local folder of question JSON files

## Running locally

Serve the project over HTTP — opening `index.html` from the filesystem will not work:

```bash
python3 -m http.server 3000
```

Then open <http://localhost:3000>.

Any static server works; `localhost` counts as a secure context, which the
File System Access API requires.

## Opening a repository

Click **Open Project Folder** and pick the folder containing your questions. The app
scans it recursively for `.json` files (skipping `package.json` and `package-lock.json`).

Domain and objective are read from the folder path, so a layout like this works well:

```
N10-009/en/1.0-Networking-Concepts/1.1-OSI-Reference-Model/Layer1.json
             └── domain 1.0 ─────┘ └── objective 1.1 ──┘
```

Folder names may carry a descriptive suffix (`1.1-OSI-Reference-Model`); anything
before the dash is treated as the ID.

## Supported question files

The schema of question files is documented in https://github.com/Open-Certification-Training/template

## Workflow

1. **Browse and search** the question library by text, topic, domain, or objective,
   and filter by status.
2. **Add, edit, or mark for removal.** Every change is staged in the Changeset panel;
   your files are untouched at this point.
3. **Review the changeset** and discard anything you don't want.
4. **Write Changes to Files.** The app asks for write permission, shows a summary of
   every file it will touch, and writes only after you confirm.

### Where new questions go

A new question is appended to a file in the same domain and objective that can hold a
list of questions, preferring one with the same topic. If none can take it, the app
creates a file named after the topic (`SubnetMaskPurpose.json`, or
`SubnetMaskPurpose2.json` if that name is taken).

If the domain or objective folder does not exist yet, the app asks for its name —
prefilled as `<id>-<topic>` — and creates the folders when it writes. New files use the
indentation the repository already uses.

Removing the only question in a single-question file deletes that file; the confirmation
dialog marks it `(delete file)`.
