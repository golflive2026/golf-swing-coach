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
- **v2.8**: **Ball flight start** (down-the-line): like the phone shot-tracer apps — find the ball at address, follow it for the first frames after impact, draw a tracer and say "starts straight / right / far right (shank-like) / left"; 🎯 set the target once; 👆 tap the flying ball when the camera cannot find it (coloured foam balls, dark room, 30 fps). **🔬 Deep review**: the swings + 7 pictures each (address, top, transition, impact, 2 frames after impact, finish) so Claude can see the club, grip and ball. **↻ Send again**: when nothing is new, the send button re-sends the last batch (e.g. it went to the wrong chat).
- **v2.9 hand path (coach feedback)**: new down-the-line checks at P6 (delivery): **hands close to the body on the way down** (gap hands–hips vs address; the coaches' "hands pass the back pocket"), **downswing path vs backswing path** (over the top), **start of the downswing** (throw from the top). New faults: "hands go down far from the body" (shank chain) and "over the top". Viewer draws the hand path (up blue, down orange) and the back-pocket ring. "How to film" rewritten from coaches' standards (hand height, hand line, parallel to toes, ~3 m; face-on centred on the middle of the stance). Engine 1.13 re-analyses saved swings.
- **v2.9.1**: putting live — the ball must lie still ~1 s, the ball area must stay changed for 4 frames (a putter or a foot passing is not a putt), a short pause after each putt; **🪄 the line printed on the mat** is found by itself (Hough + line fit, only a clear line under the ball) and used as the target line (⇄ flips it, 🎯 overrides); the ball spot is set from the first ball. Swing texts: the hands pass the **right front pocket** (trail-side pocket), not the back pocket.
- **v2.9.2**: putting overhead live shows what it sees: dashed yellow rings fill up while a spot is checked, then a green ring on the ball; "putter ✓" when the putter is set down next to the ball; **"✅ Ready · putt" + a double beep** when everything is still. A missing page element can no longer stop the putting tab; the app repairs itself (clears the cache and reloads once) when the page and the code are different versions after an update.
- **v2.9.3**: putting live saves a putt only after the putter was set at the ball and the golfer was still ("Ready"); a ball that is moved by hand or foot is taken as a new ball, not a putt. The putter counts also when it was set before the ball was confirmed (compared with 3 s earlier). The ball spot follows where you put the ball. Each overhead putt shows its **measurement accuracy** (high / medium / low from frames per second, how often the ball was seen, ball size). The putting report lists the last 12 putts with their numbers.

## v2.14 — camera-aware checks, 3D points kept, result picture after the ball lands
- Each frame now keeps the tracker's 3D points (`w`, metres). From them the camera direction is found (face-on ≈ 90°, down the line ≈ 0°). Tested on his garage videos: face-on 87°, DTL 11–27°. Distances along the camera's depth are too short in single-camera 3D (stance 37 cm face-on vs 18–24 cm DTL), so 3D distances are not used for faults yet.
- When the camera is far off its ideal line, setup-distance checks (too close/far, hands out, stance) are skipped; motions are still measured. The viewer says so.
- Live: about 8 s after each swing the camera takes a sharp picture (the simulator shows THIS shot's numbers after the ball lands); it goes into the deep review as `result`.
- Engine 1.18.

## v2.13 — launch-monitor numbers in the score, calmer camera-sensitive checks
- Claude's review file can carry per-swing launch numbers (`launch`: heel mm, club path, face to path, loft, carry, offline) and the real club/shot. On import the swing is judged again.
- With launch numbers: new measured faults (heel/toe strike, face closed/open, path out-to-in); body guesses about the club (over the top, steep shaft, hands away) are dropped when the measured path says otherwise; the score is half body, half strike; shank risk = the measured strike on the face.
- Camera-sensitive checks softened (hands vs shoulders, hands to body), "rushed backswing" only under 0.5 s (fast-tempo pros take ~0.6 s).
- Personal shank model is used only when the camera stands where it stood for the shots it learned from; the viewer says when it moved.
- Deep review: black pictures are taken again (iPhone sometimes returns an empty frame).
- Engine 1.17.

## v2.12.1 — overlay sits exactly on the video
- On iPhone a tall (9:16) video was shown narrower than its box (the box height is capped), but the drawing layer filled the whole box: skeleton and lines were stretched sideways and the seat line looked far from the body. The box now keeps the video's shape (`--ar`), and the drawing layer letterboxes like the video. Only the drawing was wrong: the measures always used the video's own coordinates.

## v2.12 — learns from your tags, P1 baseline, visible re-analysis, club per day
- **Personal shank model**: from your own tagged shots (5 shanks + 8 others; untagged swings on a day with tags count as not-shank). Only measures with a known shank direction are used. Leave-one-out check shown on the Coach tab. Every swing's shank risk and score are judged again after each new tag.
- **P1 baseline**: lines and "change since address" measures start from the still moment just before the takeaway (the first still frame can be while the golfer still settles).
- **Re-analysis is visible**: a message says how many swings were judged again; the library refreshes.
- **Club for a whole day** in the library day header; shot type and shank-risk badge on the cards.
- Engine 1.16.

## v2.11 — club shaft, swing plane, wrist hinge, true seat line, camera angle
- **Club shaft found in the video** (js/club.js, no AI model): thin-line search along rays from the hands, followed frame by frame from address; straight lines of the room are removed by comparing with the address picture. Drawn in the viewer: cyan dashed shaft line from address (the "shaft plane"), magenta = the shaft at this moment.
- **New measures** (only when the shaft is clear): shaft angle at address, grip end at lead-arm-parallel vs the ball line, shaft at the top, shaft halfway down vs the address line (steep/shallow); face-on: wrist hinge at lead arm parallel / top, lag halfway down, shaft lean at address / impact. New faults: steep shaft (shank chain), little hinge, cast, flip.
- **Seat ("tush") line and face-on hip lines** now touch the body outline (found in the address picture, else 0.22 torso behind the back hip), not a fixed share of the picture width.
- **Hips toward the ball** now uses the back-most hip: the hip middle also moves toward the ball when the hips turn (old number kept as "hip middle").
- **Camera direction**: face-on / down the line from behind / from the target side, and how many degrees the camera is off the ideal line (from the feet).
- Deep review adds P2 and P3 pictures and sharp close-ups of the hands and club (P2, top) for club-face checks.
- Engine 1.15.

## v2.10 — shot types, club groups, new shank risk, lessons from top teachers
- **Shot type**: Auto / Full / Pitch / Chip / Bunker chips on the record tab and a select in the viewer. Auto uses the backswing length. Short shots skip full-swing faults and get their own checks (slowing down into the ball, rushing).
- **Club groups**: driver, wood, hybrid, iron, wedge. The setup limits move per group (driver: farther from the ball, more tilt, wider stance).
- **Shank risk v2**: weights fitted to the golfer's own tagged shanks (hands far from the body at P6, standing close, short backswing, thrown transition, more bent over). Small sample: it will be refit with more data.
- **📚 Lessons from top teachers**: per swing in the viewer (for its faults, shot and club) and by topic on the coach tab. Drills from GOLF Top 100 / Golf Digest / Golf Monthly teachers, retold in plain EN/BG with the teacher's name, plus a 🔊 button.
- Engine 1.14: saved swings are re-analysed automatically.
