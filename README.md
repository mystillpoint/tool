# Stillpoint 2.6

Stillpoint is a static, browser-local tracker for depression, anxiety, symptom interference, sleep, and overwhelm. It also includes guided 4 Steps + 1, CBT thought records and DBT emotion regulation exercises, optional behaviour logs, and reflection history. It includes daily notes, motivation examples, PHQ-9 and GAD-7 questionnaires, seven-day rolling averages, and downloadable CSV histories.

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

For the first update from v2.5, close all open Stillpoint tabs and app windows once the new files have been deployed and loaded online, then reopen. Future v2.6-compatible updates display an update notice; select Update app and then Reload app when ready. The app refuses these actions while an exercise, unsaved form, save operation or backup preview is active. Settings → About Stillpoint → Check for updates checks for a new app shell. Offline readiness is based on a complete cached shell and an active controlling worker; the offline indicator reflects browser connectivity, not a guarantee of internet reachability. Increment the service-worker cache version whenever changing shell files.

## Appointment summary, backup, and reminders

- **Reflect → Appointment summary** opens an appointment report for the past 30 days by default. Apply your dates, select the notes, motivation examples or reflections you want to share, and use **Print / Save as PDF**.
- **Settings → Download encrypted backup** exports a full encrypted JSON copy, including drafts and reflections. On another browser, select the backup, enter its original passphrase, review the counts, and choose **Restore entries**. Matching daily and questionnaire dates, reflection IDs, and tool drafts are kept. Earlier Stillpoint plaintext backups can also be restored. Use the JSON backup for restoration. CSV exports are for reading and sharing.
- **Home** shows suggested questionnaire dates and latest scores, highlights the card when a questionnaire is due, and displays a seven-day wellbeing snapshot. Due dates remain 14 days after each form's latest completion. Reminders appear inside Stillpoint.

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

## 2.2 — Interface and design

- Five-section navigation: Home, Monitor, Respond, Reflect and Settings. Desktop sidebar and fixed mobile bottom navigation use the same destinations. Monitor and Reflect have contextual links to their child pages. Existing hashes, including `#backup`, remain supported.
- Home prioritizes today’s check-in, individual therapeutic tool shortcuts, unfinished drafts, questionnaires and a seven-calendar-day wellbeing snapshot with observation counts. Full charts are in Reflect → Trends.
- Settings brings together v2.1 privacy preferences, passphrase changes, encrypted backup/verification/restoration, CSV exports, version and installation guidance.
- Consistent lavender design, spacing, typography, buttons and icons; larger controls, responsive ratings, safe-area-aware bottom navigation, keyboard focus indicators and reduced-motion support. Report tables scroll within their card on narrow screens.
- Fixed a pre-existing global `history` function naming conflict with the browser History API, which could break date switching and cancelled navigation. Privacy preference edits are included in the unsaved-form navigation warning.
- No migration, new record schema, vault key change, exercise content change, or new tracking measures. v2.3 will address therapeutic workflows; later releases will improve tracking, reflection and PWA status.
- Service worker cache revision v6. Update the same deployed URL, retain the original encrypted backup and do not clear storage.

### v2.2 validation

Chromium rendered the app with synthetic data and simulated local storage using inline HTML/CSS/JS (normal browser URL navigation was blocked by the environment). Tested 15 routes at 320, 390, 650, 768, 1024 and 1440 px: 90 route/viewport combinations, no horizontal document overflow or JavaScript page errors. Click tests verified navigation, date switching, cancellation/confirmation of unsaved form navigation, draft resume, and hiding navigation when locking. Separately, Node Web Crypto created a v2.1 encrypted fixture, then unlocked it using v2.2 and checked that all six record groups and preferences were identical and navigation did not rewrite the vault. JavaScript syntax and ZIP integrity checks passed. Actual Android keyboard behavior, secure-origin storage integration, installed PWA updates, real offline caching and device-specific accessibility remain to be verified.

## 2.3 — Therapeutic experience

- Stillpoint keeps exactly three guided tools (five urge-response stages, seven CBT thought-record stages, six DBT emotion-regulation stages). Every stage includes explanatory guidance and a practical example. CBT has optional belief-strength ratings; DBT has optional emotion, facts-fit and action-effectiveness selections to guide response suggestions. All responses remain optional.
- Start with an **encrypted draft** or choose **Session only**. An encrypted draft is created on the first edit or stage change, and saves about half a second after editing and during navigation. The save-status message confirms success; use **Save now** to retry if saving fails. The app attempts to flush pending draft changes before exit or vault locking. Abrupt termination can interrupt an unfinished save.
- Session-only answers do not write to persistent storage unless you explicitly select **Save reflection**. They are discarded when leaving, reloading or locking the app. Existing drafts for that same exercise remain unchanged, even if a session-only reflection is explicitly saved.
- Focus mode is enabled at the beginning of each exercise; select **Show navigation** to restore the normal navigation. Review answers by stage, edit them before completion, and save a reflection or finish without saving. Empty reflections cannot be saved.
- In Refocus, expand **Ideas for meeting a need** or the optional timer (5, 10 or 15 minutes). A running timer uses an absolute deadline, so it can recover elapsed time when the draft is resumed. Pause, resume or clear it at any time. There is no alarm or external notification. Automatic vault locking remains active during the timer: unlock and resume an encrypted draft to continue; session-only timers are lost on locking.
- Existing vault keys, AES-GCM envelope and original answer identifiers are unchanged. New answer fields, draft review state and timer metadata are optional and additive. Older v2.2 vaults and backups are accepted. **Back up before updating. Do not downgrade the app using an active v2.3 vault: older versions may reject the new answer fields.** Keep the pre-update encrypted backup for rollback if necessary. Addiction Urge Response migration remains excluded.
- Service worker shell cache version is v7. No new dependencies or external services were added.

### v2.3 validation

Chromium (inline HTML/CSS/JS, synthetic data and simulated storage commits; the browser test context was not a secure origin) exercised all three tools, encrypted-draft UI autosave and resume, timer start/pause/resume/clear, focus toggling, review and edit, explicit session-only save, session-only discard, preservation of an existing draft, manual lock and 84 stage/review viewport combinations at 320, 390, 768 and 1440 px. No page errors or horizontal overflow were observed in these checks. Separately, Node Web Crypto verified an actual encrypted v2.2 fixture, preservation of all six existing record groups and privacy preferences, encrypted autosave, session-only no-write and explicit save, timer metadata and expanded answer validation, automatic-lock flush and subsequent unlock. JavaScript syntax and archive integrity were checked. Physical Android behavior, real secure-origin browser storage, installed service-worker update and offline operation, and device-specific accessibility remain unverified. These are technical tests, not a clinical validation or independent security audit.

## 2.4 — Monitoring and insights

- Daily ratings keep the same 0–10 values and field keys. Measure-specific anchors provide subjective examples at 0, 5 and 10. Daily functioning is now called Symptom interference (higher still means greater interference). The daily CSV column label changes accordingly.
- Monitor → Events supports multiple significant events per day, creating/editing/deleting each separately. Events have date, category, title and optional notes. Event dates cannot be in the future. The Events CSV is optional and unencrypted. Events are encrypted in the existing vault and included in backup verification/restore counts. Select individual events under appointment summary notes to share them; they are not automatically included.
- Reflect → Trends supports Daily ratings, 7-day average, and Both. The solid line is the rolling mean and the dashed line is raw data in Both view. A mean uses available observations in the current and six preceding calendar days; averages are shown only on a day with that metric recorded. Missing values remain missing. Summary values refer to the latest recorded date in range, not necessarily today. All charts use the selected 14/30/60/90-day range. Green dashed markers indicate significant events, with a corresponding list; switch them off if desired. Events do not establish causation.
- Questionnaire prompts and scores are unchanged. Results show score, standard severity band, preceding score and change, and current reminder. PHQ-9: 0–4 minimal, 5–9 mild, 10–14 moderate, 15–19 moderately severe, 20–27 severe. GAD-7: 0–4 minimal, 5–9 mild, 10–14 moderate, 15–21 severe. Screening scores are not diagnoses. The supportive message for PHQ-9 item 9 is retained on the questionnaire and results page. Reminders show days until/since suggested assessment, calculated from the latest recorded assessment. They are in-app, not push notifications.
- Removed redundant Skip to next step / Skip to review buttons from all three tools. Continue and Review reflection work even with blank responses. Back and exit remain available; session-only and encrypted drafts retain their existing behaviour.
- Behaviour logs prefill previously saved entries on date selection and retain selected date after saving. Switching away from an edited log asks for confirmation. Existing log replacement confirmation remains.
- Existing encrypted vault key/envelope unchanged. The optional events group is initialized empty when opening older vaults/backups. Older versions do not understand this group and may discard it on save: do not downgrade after recording events without preserving a v2.4 backup. No Addiction Urge Response migration. Service worker cache v8.
- Standard questionnaire severity bands reference: https://www.ncbi.nlm.nih.gov/books/NBK576399/table/article-131527.table24/ and https://www.ncbi.nlm.nih.gov/books/NBK592808/table/ch1.tab5/.

### v2.4 validation

JavaScript syntax checks; Chromium interaction tests with simulated storage and synthetic records (event create/edit, chart modes, gaps and date range, PHQ-9 progress and result, behaviour log prefill/update, opt-in report events, all 18 exercise stages and review/finish with no Skip button); 44 page/viewport checks at 320/390/768/1440 px without horizontal overflow or page errors. Separate Node Web Crypto tests unlocked a v2.3 encrypted fixture without writing, preserved original groups and preferences, saved and reopened encrypted events, validated event backup data and duplicate counts, rejected an invalid event category, and checked questionnaire score boundaries. Not tested: physical device, real-origin browser storage, full interactive backup download/restore, live deployment or offline service worker update. No security audit or clinical validation. Back up before updating.

## 2.5 — Reflection and therapy preparation

- **Reflect → Appointment summary:** choose a date range, select whole categories with one checkbox, expand to refine subtypes or individual records, and review the live printable preview. Individual choices apply to notes, events, questionnaire results, therapeutic reflections, behaviour logs and discussion topics. Aggregates and charts are selected as sections. Changing dates clears individual overrides but keeps type choices. Select all includes private content; review before exporting. Default selections include symptom summaries, questionnaires and outstanding discussion topics; daily notes, events, reflections and behaviour logs are excluded until selected. Outstanding topics are included across dates when selected; previously discussed topics use their discussion date.
- Remember type choices explicitly to retain them in the encrypted vault; individual overrides are not saved. Restoring a backup merges missing records and keeps current preferences. Print/PDF and CSV files are unencrypted.
- **Reflect → History:** search locally, filter by type and optional date range, and view results in pages of 20. Dedicated reflection history retains paired urge-intensity averages. Edit saved reflections without changing the original timestamp or unfinished drafts; copying requires confirmation, with manual text selection if clipboard access fails.
- **Reflect → Discussion list:** add, edit, delete, mark discussed or reopen topics. Topics are included in encrypted backup verification and merge restoration.
- Settings offers separate reflection and behaviour CSV exports. Reflections retain stable IDs, creation timestamps and optional modification timestamps.
- The vault key, encryption envelope and prior record groups are unchanged. The new optional `topics` group and `privacy.reportTypes` preference default safely when an older vault opens; `modifiedAt` is optional. Older releases may drop these new fields on save. Back up before updating and avoid downgrading. Addiction Urge Response migration remains excluded. Service worker cache v9.
- Fixed notification overlays intercepting button taps. The previous three therapeutic exercises are unchanged.

### v2.5 validation

Chromium with synthetic data and simulated storage: category and subtype selection, individual overrides, range changes, report preference saving, select all/none, print visibility, history search/filter/pagination, reflection edits and draft preservation, simulated clipboard copying, topic creation/edit/status and report inclusion; 48 layout checks from 320 to 1440 px with no page errors. Actual Web Crypto test: unlock of encrypted v2.4 fixture without rewriting, preservation of seven previous record groups and privacy preferences, encrypted new topic/edit/preference save and reopen, backup verification, duplicate counting and invalid topic rejection. Physical Android operation, real clipboard integration, actual print/PDF output and live installed PWA update/offline caching remain unverified.


## v2.6 — Reliability and final refinement

- Visible offline setup, readiness, connection and update states; manual update checking in Settings.
- Explicit waiting-worker activation and a separate reload action; no automatic reload during exercises or unsaved forms. Cache cleanup is scoped to Stillpoint's shell, not its vault or unrelated applications.
- Previous day / Today / Next day shortcuts for check-ins and questionnaires; existing records clearly identified.
- Cross-form unsaved-edit protection for Settings/backup actions and report date presets; guards around log/reflection deletion.
- Added defensive validation for daily/questionnaire form saves; storage-unavailable and insecure-origin messaging; lock when the vault is changed or cleared in another tab.
- Improved keyboard skip link, visible focus, rating touch targets, expandable summaries, mobile forms, safe navigation and status layout.
- Vault key, encryption envelope, record groups and field identifiers unchanged. No Addiction Urge Response migration. Automatic locking may still discard unsubmitted non-exercise forms and session-only responses; save before leaving. Backups and report sharing retain their existing privacy rules.

### Verification

Chromium DOM/interaction regression tests with simulated storage: 48 history/report/layout combinations, 84 exercise/review layout combinations, and 44 monitoring/layout combinations (176 checks, including overlapping pages). Tested report selection, exercise drafts, session-only flows, events, questionnaires, history, discussion lists, date shortcuts, keyboard skip and cross-form guards. PWA UI and service-worker cache logic tested with mocked browser APIs. Actual Web Crypto separately verified opening a v2.5 encrypted fixture containing all eight record groups and preferences without rewriting it; saving, reopening and backup validation passed. JavaScript syntax and archive integrity checked.

Live local browser navigation returned ERR_BLOCKED_BY_ADMINISTRATOR. Therefore actual service-worker registration, real offline reload, real installed update activation/reload, device clipboard/printing, Android keyboard and screen-reader behaviour remain unverified. This is not a security audit or clinical validation.

### Device acceptance checklist

1. Export and verify an encrypted backup in v2.5. Keep it outside GitHub.
2. Deploy v2.6 at the same URL and close/reopen all old instances. Confirm Settings shows 2.6, and history and preferences remain intact.
3. Wait for Settings to show Ready for offline use. Turn off connectivity, close/reopen, unlock, test a check-in or draft, then reconnect.
4. Test date changes, navigating away from an edited form, draft resumption, and the report preview/print.
5. A future release should display Update app, then Reload app; verify with a subsequent deployed version.

Never clear site data, uninstall as a troubleshooting step, or upload personal backups to GitHub.

## v2.7 — Integrated DBT skills guide

The DBT emotion regulation tool is replaced by a flexible guide with a short awareness/readiness check, distress tolerance when needed, Check the Facts, skill selection, and reassessment. The guide covers STOP, paced breathing/relaxation (selected TIPP strategies), ACCEPTS, Self-Soothe, IMPROVE, Pros and Cons, Opposite Action, Problem Solving, Radical Acceptance/Turning the Mind/Willingness, DEAR MAN/GIVE/FAST, Mindfulness of Current Emotions, and ABC PLEASE/Cope Ahead. The initial screen also allows direct skill selection. These are original, concise educational prompts; the guide is not a complete DBT curriculum, a clinical assessment, or crisis care.

- Choose a skill based on the situation, return to distress tolerance if needed, revisit facts, or choose another skill. The guide suggests rather than prescribes a response. All questions remain optional; a review is available at any stage.
- Answers from different skill sections remain in the same reflection when changing direction. Revisiting the same skill allows editing its existing responses; separate repetitions of that skill are not individual log entries.
- Encrypted autosave, session-only operation, focus mode, review/edit, before/after ratings, reflection history, CSV export and appointment summary compatibility are retained. The DBT filter includes both legacy and new DBT reflections.
- Older DBT reflections retain their original prompts and answers; existing unfinished emotion-regulation drafts can be resumed through their original six stages. A new session-only exercise starts the new guide without replacing an older draft. Finish or delete a legacy draft before starting a new encrypted DBT guide.
- The original vault key and format are unchanged; new fields, draft navigation history and a DBT reflection format marker are additive. Do not downgrade with an active v2.7 vault: an older build may reject new fields. Keep an encrypted backup from before the update.
- Service worker cache v11. Deploy to the same URL, do not clear site storage, and confirm version 2.7 in Settings.

### Verification
JavaScript syntax checks and Node-based simulated-DOM/actual Web Crypto tests checked legacy DBT draft and reflection compatibility, all skill routes and markup generation, the readiness loop, back navigation, sequential skills, review, session-only saving without modifying a pre-existing draft, encryption/decryption/backup validation, new draft resume and the unchanged urge and CBT entry points. A browser interaction test could not launch because the local Chromium executable was unavailable, so visual/mobile layout, touch interaction, live PWA update and offline caching require verification on a device. This is not a clinical validation or security audit.

### Skill references
- Yale Medicine, Dialectical Behavior Therapy (DBT): https://www.yalemedicine.org/conditions/dialectical-behavior-therapy-dbt
- Marsha M. Linehan, DBT Skills Training Manual, 2nd ed. (Guilford): https://www.guilford.com/books/DBT-Skills-Training-Manual/Marsha-Linehan/9781462516995
