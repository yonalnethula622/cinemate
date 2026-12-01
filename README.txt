CINEMATE — WEB + WINDOWS DESKTOP UPDATE
======================================

PROJECT STRUCTURE
- web/                 Existing CineMate website source (same Firebase project)
- desktop/main.cjs    Electron main process
- desktop/preload.cjs Secure minimal preload
- assets/cinemate.ico Windows application icon
- assets/cinemate.png Icon preview
- package.json        Electron + Windows NSIS installer configuration

PRESERVED
- Existing Firebase project: cinemate-7f4bd
- Existing Firebase Authentication
- Existing Firestore room documents and room-code structure
- Existing sign-in, registration, room creation/join, invites, members and chat
- Existing visual design
- Google Drive preview workflow

HOW THE DESKTOP APP WORKS
The Electron desktop application opens the existing hosted CineMate website:
https://yonalnethula622.github.io/cinemate/

It does not create another user system or database. Desktop and browser clients connect
to the same Firebase project and same Firestore room documents. Deploying an updated
website updates what the desktop app loads the next time it opens.

VIDEO SYNCHRONIZATION
- Direct MP4/WebM: host play/pause/seek events are written to the existing room document's
  playback field. Other clients listen to that field, seek to the host position, and follow
  play/pause. A five-second host heartbeat corrects playback drift.
- YouTube: uses the official YouTube IFrame Player API. Host playback changes and periodic
  position updates are synchronized through the same Firestore room document.
- Google Drive: Drive's preview iframe does not expose a supported cross-origin playback
  control API. CineMate can load the shared Drive preview for everyone, but cannot reliably
  read/control its internal play/pause/seek state. Drive playback synchronization cannot be
  guaranteed. This is a Google Drive player limitation, not an Electron limitation.
- Browser autoplay restrictions may require a participant to click "Sync to host" once.

GOOGLE DRIVE WORKFLOW
Upload the original video to Google Drive. Set General access to "Anyone with the link —
Viewer" (or share it with every invited viewer), then paste its Drive sharing URL in CineMate.
The file is played using Drive's preview. Uploading does not improve source quality or
guarantee original-resolution playback. No compression is performed by CineMate.

WINDOWS INSTALLER BUILD
The .exe must be built on Windows (or a properly configured Windows build environment).
This workspace is Linux and does not have Wine, so a Windows installer executable could
not be built here. The source and installer configuration are included.

On a Windows 10/11 computer:
1. Install Node.js 22 LTS (or a newer supported LTS).
2. Extract this project ZIP.
3. Open Command Prompt in the extracted project folder.
4. Run: npm install
5. Run: npm run dist:win
6. Find the installer in: release/CineMate-Setup.exe

The NSIS installer creates a Windows desktop shortcut and Start Menu shortcut.

AUTOMATIC WINDOWS BUILD WITH GITHUB ACTIONS
The project includes .github/workflows/build-windows.yml. Add this workflow to the root
of the GitHub repository that contains package.json, desktop/ and assets/. Open the
repository's Actions tab, select "Build CineMate Windows Installer", and run the workflow.
When it finishes, download the "CineMate-Windows-Installer" artifact. It contains
CineMate-Setup.exe.

The app requires an internet connection because it loads the hosted website and Firebase.

WEBSITE DEPLOYMENT
Upload the contents of web/ to the root of the existing GitHub Pages repository:
yonalnethula622/cinemate
Commit and push. Keep the existing GitHub Pages hosting setting.
Do not upload the desktop/ folder as website files.

FIRESTORE RULES
The existing firestore.rules file is included unchanged. The synchronization feature uses
the room document's existing playback field and the existing host-only update permission.
If your live Firestore rules differ from this file, inspect them before replacing them.
No second Firebase project, database, Firebase Admin credential or Storage bucket is added.

SECURITY
Electron has nodeIntegration disabled, contextIsolation enabled, sandbox enabled, and
webSecurity enabled. The preload exposes only a small desktop marker. No Firebase Admin
credentials or private secrets are included.
