BRAIN TRAINER - GUIDE (v0.4.3 "iPhone Test Release")
=====================================================

WHAT THIS IS
  Brain Trainer is a small personal brain-training app:
  Number Recall, Quick Maths and Times Tables.
  It runs in a web browser. No account, no internet service,
  no tracking. Your progress stays on the device you play on.

  This folder is the COMPLETE app. Nothing from an older
  version is needed.


HOW TO RUN ON WINDOWS
  1. Extract BrainTrainer_v0.4.3.zip.
  2. Open the BrainTrainer folder.
  3. Double-click START-BRAIN-TRAINER.bat
  4. Your browser opens Brain Trainer. Keep the black window
     open while you play.
  To close: close the browser tab, then close the black window.

  If Windows shows "Windows protected your PC":
  click "More info", then "Run anyway".

  If the launcher is blocked on your PC:
  double-click index.html instead. It works, but progress saved
  that way is kept separately, and offline mode is not available.


HOW SAVED PROGRESS WORKS
  - Progress saves automatically inside the browser you use.
  - It is NOT stored in this folder. Replacing or deleting this
    folder does not delete your progress.
  - A different browser, a different device, or opening the app
    a different way (launcher vs index.html) has separate progress.
  - Clearing your browser history / site data CAN delete progress.


HOW TO EXPORT A BACKUP
  Settings -> Data & Backup -> Export progress
  - Windows: a file like BrainTrainer_Backup_2026-11-04.json is
    saved to your Downloads folder.
  - iPhone: a Share sheet opens. Choose "Save to Files".
  Keep the file somewhere safe (OneDrive, Files, email to yourself).


HOW TO IMPORT A BACKUP
  Settings -> Data & Backup -> Import progress -> choose the file.
  - Brain Trainer checks the file first. If it is not a valid
    Brain Trainer backup, nothing is changed.
  - If it is valid, you are asked to confirm, because importing
    REPLACES the progress on this device.
  - A safety copy of your current progress is kept first.
  Moving to iPhone: Export on Windows -> put the file on the
  iPhone (OneDrive / email / AirDrop) -> Import on the iPhone.


WHAT THE PWA FILES DO
  (PWA = a website that can be installed like an app)
  manifest.json   The app's name, icon and colours for the
                  Home Screen.
  sw.js           The "service worker": keeps a copy of the app
                  files so the app opens without internet, and
                  quietly fetches new versions when you publish one.
                  It never touches your saved progress.
  assets/icons    The Brain Trainer app icons.
  .nojekyll       A small, empty file that tells GitHub Pages to
                  publish every file exactly as it is. Keep it.

  When a new version is published, the app shows:
  "Brain Trainer has been updated." -> tap Refresh.


UPDATING ON WINDOWS
  1. Close Brain Trainer (browser tab and black window).
  2. Rename the old BrainTrainer folder (for example
     BrainTrainer_old) or delete it.
  3. Extract the new ZIP and run START-BRAIN-TRAINER.bat
     from the new folder.
  Your progress stays, because it lives in the browser.


IMPORTANT: DO NOT DELETE PROGRESS WITHOUT A BACKUP
  Before Reset progress, clearing browser data, or changing
  device: Export progress first.


-------------------------------------------------------------
TECHNICAL NOTES (only if needed)
  - Static app: HTML, CSS and JavaScript only. No server code,
    database, accounts, keys or secrets. Safe to host publicly.
  - Files: index.html, styles/, js/ (utilities, storage,
    game-kit, app), games/ (one file per game), assets/.
    The app name and version live at the top of js/utilities.js.
  - All paths are relative, so it works at the root of a site or
    inside a GitHub Pages project folder (for example
    https://yourname.github.io/brain-trainer/).
  - Saved data: browser localStorage key "trainerCore.save"
    (save format 3). Backups: JSON "brain-trainer-backup" v1.
  - Windows launcher: Python's built-in web server on
    http://127.0.0.1:8765 (same address in every version).
  - Fonts: Archivo, Inter, IBM Plex Mono (SIL Open Font License),
    see assets/fonts/FONTS-LICENSE.txt.
