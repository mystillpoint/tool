# Stillpoint 2.8

Stillpoint is a private, browser-based tracker with guided exercises, daily check-ins and appointment preparation. This release updates the 2.7 DBT skills guide and simplifies navigation across the app.

## Update an existing installation

1. **Before replacing anything**, save your work, download an encrypted JSON backup in Settings and verify it with the backup passphrase. Keep the verified file somewhere private, outside the website folder. Close the backup preview.
2. Extract the ZIP. Replace the app files together in the same GitHub Pages publishing folder. Keep `index.html` at its current level. Include the **new `dbt.js` file**, `app.js`, `style.css`, `pwa.js`, `sw.js`, `manifest.webmanifest` and the entire `icons` folder. Keep any custom domain configuration. Never upload personal exports or backups.
3. After deployment, open the same site address online using the same browser profile. Use **Check for updates** in Settings. Choose **Update app**, then **Reload app** when prompted. If the older version remains, close all Stillpoint tabs and app windows, then reopen online. **Do not clear site data.**
4. Check for **Stillpoint 2.8** in Settings. Confirm a familiar entry in History and check for a saved draft under Respond. Wait for **Ready for offline use** before relying on the app offline. Test reopening it without a connection on your device.

If the app unexpectedly asks you to create a vault, stop and check the URL, browser profile and installation you opened. Keep the original backup until you have confirmed your data. Earlier releases may omit newer fields if used to save an updated vault.

For a first installation, use an HTTPS static host such as [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site). No build or database is required. Load the site online first and use your browser’s **Install app** or **Add to Home screen** option if offered.

## DBT skills guide

Open **Home → DBT skills guide** or **Respond → DBT skills guide**.

- **I’m overwhelmed** opens STOP immediately. Use the coping skill menu to switch techniques without typing. This shortcut starts a separate session and leaves any encrypted draft alone.
- **Start with a draft** saves progress to the encrypted vault as you work. **Resume draft** continues a saved exercise. Older six-step emotion regulation drafts can still be finished in their original order.
- **Session only** keeps the exercise in memory. To keep a reflection, choose **Review and finish → Save reflection** before you exit, reload or lock. Finishing a draft without saving removes that draft after confirmation.
- Pause during a practice and return to it. You can use several skills in one reflection. Revisiting a skill edits its existing notes. The check-in lets you record what helped, even if the intensity stayed the same.

### How skills connect

This is one way to navigate the guide. You can go directly to a skill or finish early. If there is immediate danger or you cannot stay safe, seek emergency help now.

```mermaid
flowchart TD
    N["Notice the feeling and urge"] --> R{"What would help?"}
    R -->|Overwhelmed| P["Pause with STOP or another coping skill"]
    R -->|Ready to reflect| F["Check the Facts"]
    R -->|I know what I need| S["Choose a skill"]
    P -->|Ready| F
    P -->|Enough for now| C["Check in again"]
    F -->|Unsafe urge| H["Prioritize safety and seek support"]
    F -->|Consider the urge and your goal| S
    S --> A["Practise one skill"]
    A -->|Need a pause| P
    A --> C
    C -->|Try another| S
    C -->|Revisit facts| F
    C -->|Finish| E["Review and decide what to save"]
```

### Review of the decision points

The earlier recommendation could suggest Opposite Action whenever the emotion did not fit the facts, even if following the urge would help. The revised guide asks about the emotion and its intensity separately from the safety and usefulness of the action. The suggestions are optional.

| What you notice | What the guide offers |
| --- | --- |
| Acting on the urge feels unsafe | Pause, prioritize safety and find support. The guide skips the question about changing the situation. |
| The facts or likely effects are uncertain | Slow down, check assumptions and notice the feeling while keeping protective boundaries. Skipping a question leaves it unanswered. |
| The emotion fits and the urge would help | Act mindfully. Try Problem Solving for a changeable problem, acceptance for what cannot be changed, or combine them. |
| The emotion fits and the urge would get in the way | Consider a safe Opposite Action. You can still address the underlying problem. |
| The emotion seems out of proportion and the urge would get in the way | Revisit the interpretation. If the urge persists, consider a safe Opposite Action. |
| The emotion seems out of proportion and the urge would help | Notice the feeling and consider the action’s consequences. The guide avoids automatically recommending the opposite. |
| A conversation would help | Move from Problem Solving to DEAR MAN for a request, GIVE for the relationship or FAST for self-respect. These can work together. |
| You want to plan ahead | Choose a small ABC PLEASE practice or rehearse a difficult situation with Cope Ahead. |

For example, a friend cancels plans and you feel angry. The disappointment may make sense. Sending a hurtful message could still harm the relationship. Pause, soften your voice and decide whether to ask for more notice next time. You can accept tonight’s cancellation and make that request.

The guide offers brief educational prompts and selected skills. It includes paced breathing and paired muscle relaxation from TIP. It does not provide emergency care, diagnosis or a full DBT programme. The navigation and examples are Stillpoint’s own design. This review did not include clinical validation.

## What changed around the site

| Area | Finding and update |
| --- | --- |
| Home | Repeated information made the next action harder to find. The daily check-in and exercises come first. The seven-day snapshot appears when there are entries, and reminders appear when due. |
| Monitor | Check-ins, events, behaviour counts and questionnaires have distinct destinations. Open a saved behaviour log on its original date to edit it. |
| Respond | The DBT guide, CBT thought record and 4 Steps + 1 use the same draft and session controls. Examples and extra questions expand when needed. The behaviour log has its own page. |
| Reflect | One searchable History has **All entries** and **Reflections & logs** views. Editing a reflection brings you back to its history view. Trends use the selected period for the latest questionnaire results. |
| Appointment preparation | Find the discussion list and appointment summary together under Reflect. Choose categories or individual entries and check the live preview before printing. Reflections are excluded by default. Previously remembered categories still apply. |
| Settings | Backup download is visible first. Open separate sections to verify or restore, adjust privacy and reminders, change your passphrase or export CSV files. |

## Records and privacy

- The app keeps the existing local vault and encryption format. There is no account sync or analytics. Clearing site storage can permanently remove entries. Sites sharing a hostname can share browser storage, including project sites under the same GitHub Pages origin. A dedicated origin helps isolate the app.
- The vault and exported JSON backups use a key derived from your passphrase. Keep the passphrase safe. Stillpoint cannot recover it. Old backups still require the passphrase used at export. The app cannot protect an unlocked device or defend against malicious scripts on the same origin.
- **Verify or restore a backup** shows the record counts before any import. **Restore missing entries** adds absent records and preserves matching records, current drafts and current preferences. A backup export date records a download attempt. Verify the actual file.
- Automatic lock defaults to five minutes of inactivity. Background locking is optional. Save forms before switching apps. Locking attempts to preserve encrypted exercise drafts and discards session-only work and unsaved forms.
- Readable CSV files and printed or saved PDF summaries are unencrypted. Keep these private. Check individual selections after changing report dates. Only explicitly remembered categories persist across sessions.
- The PHQ-9 and GAD-7 use their existing score ranges of 0–27 and 0–21. The functioning question is stored separately. Scores are screening information for discussion with a care provider. The questionnaires were developed by Robert L. Spitzer, Janet B. W. Williams, Kurt Kroenke and colleagues with an educational grant from Pfizer Inc.

## Release checks

- Chrome ran 204 page and exercise layout checks across 320, 390, 768 and 1200 pixel widths with synthetic entries. No horizontal page overflow, duplicate IDs or app errors were detected in those checks.
- Browser tests created a 2.7 encrypted draft and resumed it in 2.8. They covered immediate help, changing skills, pausing, answer clearing, safety guidance, review, locking, editing, history, appointment summary selection, both questionnaires, check-ins, logs, events, topics and settings.
- Additional automated checks covered 100 answer combinations, seven skill paths, older draft completion, reading all eight data groups, backup verification and merge restoration, questionnaire score bands and CSV generation.
- Chrome reported the local preview ready for offline use. Simulated service worker tests checked cache revision 12, scoped cache cleanup, offline file retrieval and detection of a missing asset. Live GitHub Pages updates, physical Android touch behaviour and actual PDF printing still need device verification. These checks are not a security audit or a clinical evaluation.

## Sources for the DBT review

- Marsha M. Linehan, [DBT Skills Training Manual, second edition, emotion regulation teaching notes](https://www.guilford.com/add/linehan7_old/lin-p-3teaching.pdf?t=1), especially the discussion of Emotion Regulation Handout 9.
- Marsha M. Linehan, [Emotion regulation handouts](https://www.guilford.com/add/linehan6_old/lin-c-3.pdf?t=1), [distress tolerance handouts](https://www.guilford.com/add/linehan6_old/lin-c-4.pdf?t=1) and [interpersonal effectiveness teaching notes](https://www.guilford.com/add/linehan7_old/lin-p-2-5.11.2017.pdf?t=1), Guilford Press.
- Yale Medicine, [Dialectical Behavior Therapy](https://www.yalemedicine.org/conditions/dialectical-behavior-therapy-dbt), for the broader treatment context.
