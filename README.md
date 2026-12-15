# Golf Swing Coach

Auto-capture swing analyzer and voice coach. Work in progress.

## 🎯 Putting coach (v2.0)

A Putting tab with the same flow as the swing: capture → measure → faults → plain-language voice coach (EN/BG).

- **Face-on (no accessories)**: body tracking. Measures rhythm (back : through), time to impact, stroke length, through/back ratio, speed at impact (deceleration), head movement and lift, shoulders vs hands, hip sway. Live auto-capture or Import.
- **Overhead (tripod / overhead arm)**: pixel tracking with no AI model. Finds the ball (scale from 42.67 mm), the putter head and the stroke line. Measures rhythm, stroke length in cm, acceleration, path, ball start direction vs the stroke, ball speed, and roll distance from the green speed (Stimp). Works on live camera, iPhone Slo-Mo (speed found by itself) and **exported videos from other apps such as PuttrLab** (Import).
- **Face angle**: print `marker.html` (ArUco 4×4, id 7) and tape it on top of the putter head. Sub-pixel edge fitting reads the face rotation from address to impact. Use Slo-Mo (≥120 fps) for exact values.
- **Session**: distance chips, result buttons (In / Short / Long / Left / Right), make %, rhythm consistency, the most common fault + drill, 🎵 metronome (3 beeps: start, top, ball), send new putts to Claude.

Code: `js/putt-engine.js` (face-on), `js/topdown.js` (overhead + stream + marker face), `js/marker.js`, `js/putt-coach.js` (faults, texts), `js/live-putt.js`, `js/putt-app.js` (UI). Tests: `node tests/putt.test.mjs`, `tests/overhead.test.mjs`, `tests/marker.test.mjs`.
Vendored: js-aruco2 (MIT) and the OpenCV ArUco 4×4 dictionary (BSD), see `vendor/aruco/LICENSE.txt`.

## Live clips (v2.1)
Live swings are cut from the camera frames kept in memory (last 15 s, 30 fps JPEG) and encoded to MP4 with WebCodecs (`js/framecap.js`, vendored `mp4-muxer`, MIT). iPhone Safari's MediaRecorder gave empty or broken files after a restart, so it is only the fallback.

### Putting has its own library and sharing (v2.5)
- **🎯 Practice | ▤ Putt library** switch at the top of the Putting tab. The library has filters (face-on, overhead, saved, holed, missed, today), a holed-% and rhythm summary.
- **Import finds the view by itself**: a standing golfer = face-on; ball seen, or a golfer seen from above (upside-down body), = overhead. If one view finds no putt, the other is tried. Only a clear full swing (hands above the shoulders of a standing golfer) is passed to the swing importer.
- **Share video + advice** for putts, and for swings and putts a **full analysis sheet (.txt)** goes with the video: positions, faults with cue and drill, every measurement with the ideal range, and a **coach review** form (agree?, real main fault, score, rate the analysis 1–10).
- **Putting report** (its own file `putt-report-DATE.json`): view votes, each tracking pass, 3 small pictures from each imported video, the last 30 s of live tracking.
- **v2.5.1 ball finder**: finds the ball even with a drawn aim line through it and the putter touching it (other apps' replays such as PuttMotion), skips long white shapes (shoes) and screen buttons; on imports it watches every ball-like spot and takes the one that rolls. A putt counts only if the ball really left its spot (a foot or the putter passing over the ball is not a putt).
- **v2.6 overhead setup (like the pro systems)**: 📐 Level (phone tilt from the motion sensor), ⊙ Ball spot (the ball is searched only in that circle, so shoes and feet are ignored), 🎯 Target line (tap the hole or the far end of an alignment stick). Each putt then gets aim, start line and path **vs the target** (new faults: stroke aimed right/left of the target). Ball finder tries darker levels (pale or drawn balls) and uses the median change, so a drawn line over the ball that changes colour is not "the ball moved". Imported clips keep 1 s before and 1.2 s after the stroke.
- **v2.6.1 battery + library**: battery saver (no one in the picture for 4 s → the AI looks 4 times a second and keeps no video frames; full speed again as soon as you step in; camera stops after 3 minutes with nobody and when the app goes to the background); the viewers redraw only when something changes. Every swing and putt has a fixed number (#1 = first saved); the viewers have ◀ ▶ to go to the previous / next video in the list ("#12 · 3 of 27"), and the library marks and scrolls to the last video you watched.
- **v2.7 Claude's analysis inside the app**: send swings/putts to Claude; Claude answers with a `claude-review-DATE.json`. Library › **📥 Add Claude's analysis** puts Claude's notes on each swing (🧠 card in the viewer: headline, points, the fix with cue and drill, tap-to-jump moments, 🔊 Listen; 🧠 badge in the library), a session review on the Coach tab, and the notes go into the shared analysis sheet. Only text and numbers are read from the file. Also fixed: a missing record/thumbnail no longer returns the database request object.
- **v2.7.1 imports**: the overhead tracker follows every ball-like spot and takes the first that lies still (before, it lost the ball when the ball and the putter head took turns being "best" — the PuttMotion failures); a video already imported (same name and date) is skipped; a short one-putt export (≤ 12 s) is kept whole, so nothing is cut off.
- **v2.7.3**: imports — when the watched spot "moves" but nothing rolls (it was the putter head), the tracker switches to the other still spots and finds the real ball; a short one-putt export keeps only the putt where the ball really rolled; importing a video again replaces putts saved before v2.7.3 (they may be cut short) and skips newer ones. The swing coach card says the rhythm in words ("your backswing takes 5 times as long as your downswing; good is 3 times").
