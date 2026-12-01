# Stillpoint 2.1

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

## 2.1 — Privacy and data foundations

- Open **History → Manage backup** for privacy preferences, passphrase changes, backup export, verification and merge-only restoration. The navigation redesign is reserved for v2.2.
- Defaults: automatic lock after five minutes of inactivity, background locking off, and in-app backup reminders every 30 days. All are adjustable. Browser suspension may delay a lock until the app resumes. Automatic locking attempts to preserve current exercise edits as an encrypted draft; unsaved daily check-ins, questionnaires and behaviour logs may be discarded. Save forms before leaving the app.
- Passphrase inputs are masked by default with an explicit Show/Hide button. Changing the passphrase verifies the current one, encrypts with a fresh salt and verifies the new ciphertext before replacing the existing vault. Old backups retain their original passphrase.
- Backup exports are encrypted and verified before download. The displayed last export time means a download was initiated; the browser cannot confirm that you retained the file. Select the downloaded file and verify it to check recoverability. The verification preview shows record counts and does not write to the vault; restoration adds missing records only, keeping matching entries and current device preferences. Legacy plaintext Stillpoint backups remain supported; keep those private.
- The encrypted envelope, storage key, and six record groups are unchanged. Optional privacy preferences are stored inside the encrypted vault. The separate Addiction Urge Response migration is intentionally excluded. No remote services or phone notifications have been added.
- Service worker cache revision v5. Before updating, download and retain an encrypted backup with its original passphrase. Deploy to the same site address and browser profile; do not clear site data. Close all Stillpoint tabs and installed app windows after loading online to activate the new worker.

Validation for v2.1: Node Web Crypto and simulated-DOM tests passed for loading an existing v2.0.1 vault with all six record groups, encrypted preferences, encrypted backup export and verification, incorrect backup passphrase handling, legacy merge-only restoration, passphrase rotation, old backup decryption after rotation, malformed envelope rejection, and inactivity/background lock followed by unlock. Chromium navigation was blocked in the test environment; on-device visual controls, actual file downloads, timer behavior during Android suspension, and PWA/offline operation still require device verification.
