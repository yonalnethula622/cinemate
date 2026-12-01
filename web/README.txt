CINEMATE FINAL PROJECT
======================

FILES
- index.html
- style.css
- firebase.js
- app.js
- firestore.rules

FEATURES
- Email registration and sign in
- Create and join private rooms
- Share room code and invitation link
- Live room member list
- Host can set a video for everyone
- Supported video links: YouTube, Google Drive preview links, direct MP4/WebM links
- Live room chat
- Host closes the room; participants can leave

VIDEO SOURCES
1) YouTube: paste a YouTube watch/share URL.
2) Google Drive: upload the video to Google Drive from your computer. In Drive, open Share,
   set General access to "Anyone with the link" and role "Viewer", copy the link, and paste it
   into CineMate. CineMate embeds the Drive preview.
3) Direct MP4/WebM URL: paste a publicly reachable direct video URL.

IMPORTANT VIDEO LIMITATIONS
- Google Drive preview is not a dedicated streaming CDN and does not expose a reliable
  playback-control API. The Drive video appears for everyone, but each viewer may need to
  start/pause/seek their own player. CineMate cannot guarantee synchronized Drive playback.
- This build's synchronized playback controls are only basic for direct MP4/WebM URLs where
  the browser can access the video URL. YouTube/Drive iframe playback is controlled inside
  the embedded player and is not guaranteed to synchronize.
- Uploading a video to Drive does not increase its source quality. The file's original
  resolution/bitrate and Drive's playback processing determine what viewers receive.
- Do not paste private Drive links. All invited viewers need permission to view the file.
- Do not use a local computer file path (such as C:\\Videos\\movie.mp4); other users cannot
  access files on your computer.

FIREBASE SETUP
1. Replace the website files with these files in your GitHub Pages repository.
2. In Firebase Console > Firestore Database > Rules, replace the rules with firestore.rules
   and click Publish.
3. In Firebase Console > Authentication > Sign-in method, enable Email/Password.
4. In Firebase Console > Authentication > Settings > Authorized domains, make sure your
   GitHub Pages domain is allowed.
5. Commit and push the files to GitHub.

NO FIREBASE STORAGE IS USED.
