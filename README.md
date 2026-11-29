# Stillpoint 2.0.1

Stillpoint is a static, browser-local tracker for depression, anxiety, daily functioning, sleep, and overwhelm. It also includes guided 4 Steps + 1, CBT thought records and DBT emotion regulation exercises, optional behaviour logs, and reflection history. It includes daily notes, motivation examples, PHQ-9 and GAD-7 questionnaires, seven-day rolling averages, and downloadable CSV histories.

## Publish with GitHub Pages

1. Extract the ZIP.
2. Create a GitHub repository and upload the extracted contents to the root of the `main` branch. Keep the `icons/` folder and its files together. The ZIP file itself is for downloading.
3. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select **main** and **/(root)**, then click **Save**. After deployment, open the site URL displayed in **Settings → Pages**.

[GitHub Pages publishing documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Update or install Stillpoint

If you already published Stillpoint, replace the site files in the same repository and folder. Keep the same GitHub Pages URL and browser profile to retain your existing entries. Let GitHub Pages finish deploying before opening the site.

1. Open the deployed HTTPS URL in Chrome on your Pixel while online.
2. Tap **Install app** on the page if it appears, or open the Chrome menu and choose **Add to Home screen → Install**. The wording can vary by Chrome version.
3. Launch **Stillpoint** from your home screen. After the first successful online load and offline cache installation, daily check-ins, questionnaires, exercises, history, and trends are designed to be available offline.

[Install a web app in Chrome on Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en)

For future code updates, increment the cache version in `sw.js` whenever you change cached app files. Chrome checks for the new worker online. After it downloads the update, close all open Stillpoint tabs and app windows and reopen the app to use the new version.

## Appointment summary, backup, and reminders

- **Summary** opens an appointment report for the past 30 days by default. Apply your dates, select the notes, motivation examples or reflections you want to share, and use **Print / Save as PDF**.
- **History → Manage backup** exports a full encrypted JSON copy, including drafts and reflections. On another browser, select the backup, enter its original passphrase, review the counts, and choose **Restore entries**. Matching daily and questionnaire dates, reflection IDs, and tool drafts are kept. Earlier Stillpoint plaintext backups can also be restored. Use the JSON backup for restoration. CSV exports are for reading and sharing.
- **Overview** moves the questionnaire card above the charts when either form is due. Due dates are 14 days after each form's latest completion. The reminder appears inside Stillpoint.

## Where your entries live

The repository contains the app code. Entries are stored in the current browser profile on the site's web origin, with no server storage, account sync, or analytics in the app. Use the same browser profile and site address to see your history. Clearing site data deletes your entries. CSV files contain the information shown in History, including daily notes, and should be stored privately. Keep exports out of the repository.

Current vault entries and JSON backups are encrypted using AES-GCM with a key derived from your passphrase. The app cannot recover a lost passphrase. CSV and printed summaries are not encrypted. Encryption protects stored entries, not an unlocked session or malicious scripts running on the same origin. Sites that share an origin can access the same browser storage. GitHub Pages project sites published under the same `username.github.io` hostname share an origin even if their repository paths differ. A dedicated hostname provides isolation from other project sites.

## Questionnaires

The PHQ-9 and GAD-7 were developed by Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke, and colleagues, with an educational grant from Pfizer Inc. They are public-domain measures. The app sums item scores, producing totals of 0–27 for the PHQ-9 and 0–21 for the GAD-7. The additional functioning question is recorded separately. Use your scores to support a conversation with your care team.

[PHQ and GAD-7 instructions](https://www.hss.gov.nt.ca/professionals/en/instructions-patient-health-questionnaire-phq-and-gad-7-measures)

## 2.0.1 maintenance update

- Uniform overview card spacing (22 px on desktop, 16 px on mobile).
- Larger mobile rating controls, improved top bar and responsive cards, consistent password fields and equal questionnaire chart columns.
- Separate reflection history screen, accessible from Respond and History; clearer labels and empty states.
- Draft deletion, save feedback, unsaved-change protection and explicit lock handling.
- Local calendar dates for saved reflections and appointment report inclusion.
- Validation for all six backup groups, including older Stillpoint backups. The vault key and encrypted record format are unchanged.
- Service worker cache revision v4.

Before updating, download an encrypted backup. Replace the existing files at the same URL; do not clear browser storage. If the old layout appears, open the app online, close every Stillpoint window/tab, then reopen.

Verification: JavaScript syntax and Node-based simulated-DOM checks passed for core encryption, exercise navigation, backup validation, and lock/unlock. Browser rendering, touch interactions, and service-worker/offline behavior require testing on a real device. The separate Addiction Urge Response migration feature is not part of this patch.
