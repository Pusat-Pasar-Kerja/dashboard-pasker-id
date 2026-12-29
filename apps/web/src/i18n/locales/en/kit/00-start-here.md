# AI Kit: DashBoard oleh Pasker ID

- Workspace: {{workspace}} (`{{code}}`)
- Made: {{date}} WIB, application version {{version}}

This kit helps an AI build a dashboard that is ready to import into DashBoard oleh Pasker ID. Give every file of the kit
to the AI, then paste the prompt below. The kit holds no passwords, server addresses or data rows; only the names of
datasets and columns, and the rules.

## Prompt to Paste into the AI

```text
{{prompt}}
```

## Steps

1. Open a new conversation with the AI, attach every file of this kit (or its one combined file), then paste the prompt
   above and replace the Task part.
2. Copy the JSON code block of the AI's answer into Notepad, then save it with a name ending in `.json`, for example
   `vacancies-dashboard.json`. Choose the UTF-8 encoding.
3. In DashBoard, open the workspace {{workspace}}, the Dashboards menu, then press **Import from File** and pick the file.
4. Check the summary: every dataset must say Matches. Press **Import**. Everything comes in as a draft.
5. Open the dashboard, check it with 05-checklist.md, tidy it in the editor where needed, then **Request Publication**.

## When the Import Is Refused

1. In the import window, press **Copy Error Message**.
2. Paste the message into the same AI conversation and ask for the corrected file.
3. Save it again as `.json`, then pick that file in Import from File.

## Updating a Dashboard That Exists

1. In the Guide, under Starter Templates per Section, press **Download for AI** on that dashboard. The file leaves the
   picture contents out, so the AI can read it easily; the dashboard keeps its pictures.
2. Give that file and this kit to the AI and describe the changes. Ask the AI to keep the existing keys and not to change
   the `pictures` part.
3. In the list of dashboards, open the menu on that dashboard's card, choose **Update from File**, then pick the file
   from the AI.
4. Check the summary: charts that are the same stay, charts that changed are updated, and new charts are made. Press
   **Update**.
5. The result becomes the newest draft. Its address, links and embed codes stay the same, and the public keeps seeing the
   old version until the new one is approved.

## What the Kit Holds

- `00-start-here.md`: this file.
- `01-datasets-and-columns.md`: the datasets and columns of this workspace.
- `02-file-format.md`: the shape of the JSON file, an example ready to import, and its schemas.
- `03-charts-and-formulas.md`: chart types, ways to count, filters and formulas.
- `04-look-rules.md`: rules for titles, colours, texts and privacy.
- `05-checklist.md`: what to check before requesting publication.
