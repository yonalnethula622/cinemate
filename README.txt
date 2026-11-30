CINEMATE — PROJECT FILES

Files:
- index.html       Main page and layout
- style.css        Complete responsive design
- app.js           Firebase authentication and room functionality
- firebase.js      Firebase connection
- firestore.rules  Firestore security rules

INSTALL:
1. Replace the contents of your existing files with the matching files in this package.
2. Keep all five files in the same GitHub repository folder.
3. In Firebase Console, open Firestore Database > Rules.
4. Replace the rules with the contents of firestore.rules and click Publish.
5. Confirm Email/Password sign-in is enabled in Firebase Authentication.
6. Open your GitHub Pages website and test with two accounts / two browsers.

FEATURES IN THIS BUILD:
- Email/password registration and sign in
- Display names
- Create private rooms
- Join by 6-character room code
- Invitation links
- Live member list with participant names
- Up to 20 members per room
- Participants can leave
- Host can close the room for everyone
- Responsive desktop and mobile layout

IMPORTANT:
- This build preserves your existing Firebase project and configuration.
- It does not use Firebase Storage.
- The cinema screen is currently a styled placeholder. Live video playback and chat are not included in this build yet.
- Existing rooms created with the earlier code may not have memberNames. They remain readable; older participants without saved names display as Member N.
- Never publish private service-account keys. The Firebase web config is intended to be included in a website; protect your data with Firestore rules and Firebase Authentication.
