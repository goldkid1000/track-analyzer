/* Track Analyzer — update system (v3.6.0)
 *
 * Tenno Vault-style: visible version, What's New panel, Check for updates,
 * and an update banner. The banner fires ONLY when version.json reports a
 * HIGHER version than the running build — never for content additions.
 * version.json + changelog.json live next to the app files on the host.
 * If they can't be fetched (offline, file://, host missing the files), the
 * check fails quietly on auto-check and shows a one-line note on manual check.
 *
 * v2.1.4 — update notice shows ONCE per version: when a new update
 * launches, the banner shows WHAT changed (the full changelog notes for
 * that version). Once the user taps Update now / Later / dismiss, that
 * version is recorded as SEEN in localStorage (survives tab close, reload,
 * revisits) and its auto-notice never shows again. It shows again only
 * when ANOTHER (newer) update launches. The What's New button still opens
 * the full history anytime — it never re-triggers the auto-notice and
 * never un-sees a version.
 *
 * v2.1.6 — skeleton rig on BOTH two-camera feeds with full body +
 * v2.1.7 — rig only draws joints the camera actually sees (no head blob
 * on the back, no tangled close-ups); face = one small head marker, hands
 * = small clean dots/lines, only when confidently detected; truthful
 * status lines (Skeleton on only when drawing, names the camera); hand
 * signs really work from BOTH cameras with hold grace; hands read on a
 * bigger frame; rig maps to the video's real on-screen shape.
 *
 * v2.1.8 — camera starts OFF (no auto-start, no permission prompt until
 * the user taps Camera: on); black-preview play fix; hand signs need no
 * face (any finger counts, same rule both); rig needs real torso
 * anchors and vanishes with the body; rig snaps to latest landmarks,
 * no smoothing lag.
 *
 * v2.1.9 — two cameras: ONLY the main camera (Camera 1) starts/stops
 * recording (Camera 2 signs no longer cancel Camera 1's hold); rig
 * step-down throttle removed (no more 'smooth mode' lag); voice
 * speaks on iPhone (toggle-on confirmation unlocks speech audio);
 * 'Waiting for Camera 2…' clears once Camera 2 connects.
 *
 * v2.2.0 — two cameras: no clip-length cap, no auto-stop, Stop really
 * stops BOTH recorders (retry + heartbeat + close-handler); arm swings
 * are a real scored activity; no-shape clips say 'Couldn't score'
 * instead of 0%; best frame auto-sends to AI Photo + manual send
 * button; scan-done voice + optional device notification; replay
 * slow-mo 0.25×/0.5×/1× + AI moment markers that seek; smooth rig
 * (interpolated at display refresh, up to 120Hz) + live fps line +
 * stale-feed clear + hands need torso anchors.
 */
(function(){
'use strict';
var VERSION = '4.11.9';
window.TRACK_ANALYZER_VERSION = VERSION;
var FALLBACK_HISTORY = [
  { version: "4.11.9", date: "2026-12-31", notes: ["Two cameras after recording now works like your uploaded-clip example: you watch the scan happen — the clip frame by frame with the skeleton and labels (Looks good / Needs work, lean, elbow) on the athlete and a progress bar (frame, pass 1 of 2 then the stricter double-check pass, athlete found count). When it finishes, each camera gets a measured breakdown with bars, Best/Worst moments you can tap to jump the split replay, and Best frame / Worst frame pictures — then the one split frame with both angles together below.", "Offline two-camera connect (no Wi-Fi, no internet): in Two cameras, tap “No Wi-Fi / no internet? Connect offline (QR)” on both devices. The cameras still need a radio link between them — turn ON Personal Hotspot on the iPhone (Settings → Personal Hotspot, works with no internet) and join the iPad to it, or put both on the same Wi-Fi. Camera 1 shows an offer QR, Camera 2 scans it (or paste the code), Camera 2 shows an answer QR, Camera 1 scans/pastes it and taps Connect. No internet server is used at all in this mode. With no link at all they cannot connect — a web app on iPhone/iPad cannot use Bluetooth for this. QR scanning inside the app depends on the browser; paste always works.", "After analyzing, the two-camera replay is now ONE combined split frame instead of separate Camera 1 and Camera 2 cards: Camera 1 on the left and Camera 2 on the right in a single frame, lined up on the same moment with the measured sync offset. One Play button, one slider, frame-step and speed move both angles together, tapping the frame plays or pauses, and the ⛶ button opens the split frame full screen. With only one clip it fills the whole frame.", "The app now says it out loud: “Recording” when recording really starts, “Analyzing” when the frame-by-frame scan begins, and “Done” when your results or the two-camera verdict show — Solo and Two cameras. Same loud built-in voice as the starter commands, phone speaker or AirPods, volume up and silent switch off.", "Recorded clips now analyze exactly like uploaded clips, everywhere: plain Solo Record and the hand sign now get the same paused frame-by-frame scan (up to 240 frames) and automatic double-check as an upload — before, only starter/voice recordings did, and a plain recording scored only quick live samples. Two cameras got the uploaded scan's tile search too, so a small or distant athlete is searched for in zoomed tiles instead of reading no score, plus the same seek retry so frames are not skipped. If a recorded clip cannot be re-read or the scan finds nobody, the live measurements from recording are shown instead of throwing the rep away. Camera 1 no longer waits forever for Camera 2 — its verdict shows after 20 seconds and upgrades when Camera 2 reports.", "Recording timer: while a camera is really recording you now see a red REC badge with the number counting up (REC 0:00, 0:01, 0:02…) on the video — Solo, Camera 1 and Camera 2 each show their own. It only appears when that camera's recorder is actually rolling, and it disappears the moment recording stops, so you can see at a glance that it is filming. It is just the recording length, not a race time.", "Camera 2 black box fixed: if Camera 2 connects but its video does not show (black box with a play button), the app now sets muted/playsinline the way iPhone/iPad require before the stream starts, attaches the feed only to the visible Camera 2 box, keeps retrying play, and tapping the black box plays it. The waiting line is honest now too: it says Camera 2 connected, waiting for its video, and only clears when Camera 2 is really playing. If the video call is lost while cameras start, it re-calls automatically.", "The starter gun now sounds like an actual track starter pistol: a loud sharp crack, the body thump behind it, and the echo bouncing back like outdoors at the track (about 1.6 seconds). It is a real sound clip built into the app, played loud through your phone speaker or AirPods — tap Hear voice + gun sample to check it. Volume up, silent switch off.", "Rotate camera button: tap ⟳ Rotate 90° to turn the view sideways or upside down — Solo and both Two-camera feeds each have their own. The video and skeleton rotate together, so the rig stays on the athlete. View only: recording and measurements do not change. Tap again for 180, 270, back to normal.", "Live skeleton now matches the uploaded clip skeleton and moves smooth: thick white bones with a dark outline, green joints, red joint to fix, and hip/knee angle + lean labels in readable pills, on Solo and both Two-camera feeds. The drawn rig eases toward each new measurement at screen rate (calm when you are still, tight when you sprint) instead of stepping and flickering at camera-check rate. Same measured joints and scores — only the drawing is smoother.", "Both cameras ask for 60 fps now (Solo too): exact 60 first, then ideal 60 on the same camera, then any camera — a camera that cannot do 60 still opens at its real rate. The line under the feeds shows each camera's actual measured fps (Camera 1 and Camera 2), never the requested number: if your device or browser gives 30, it says ~30.", "Camera cards hug their video now: Camera 1 no longer sits over a tall black box and portrait Camera 2 no longer has black sides — each card shrink-wraps its own feed shape, in preview and replay.", "Record and Start are separate voice toggles now, in Solo and Two cameras: Record command ON and say record = filming only, no starter commands. Start command ON and say start = starter commands (records first if needed, then On your marks, Set, gun). Turn on either one or both — a word whose toggle is OFF does nothing.", "Solo camera now works the same as Two cameras: the Starter commands panel is right under the camera-mode picker in both modes. Turn Voice activation ON and say record or start (or tap Starter) — the camera turns on and starts recording by itself first, then 5 seconds to get in your blocks, On your marks, Set, random hold, gun. If the camera cannot record, there is no starter and no gun.", "Solo auto-stop: after the gun, once the skeleton has clearly seen you and then you are gone from the camera for a full 2 seconds, recording stops by itself and the analysis runs. Stepping back in cancels it, walking to the blocks before the gun never cuts the rep, and Stop recording still works any time.", "Solo analysis is now like an uploaded clip: the recorded clip is scanned paused frame by frame (up to 240 frames, every seek must land), then the automatic double-check runs and says too close to call instead of pretending when the passes disagree. Takes longer than the old live-only scan — that is the frame-by-frame work.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. No score without a clear athlete."] },
  { version: "4.11.8", date: "2026-12-31", notes: ["Recording timer: while a camera is really recording you now see a red REC badge with the number counting up (REC 0:00, 0:01, 0:02…) on the video — Solo, Camera 1 and Camera 2 each show their own. It only appears when that camera's recorder is actually rolling, and it disappears the moment recording stops, so you can see at a glance that it is filming. It is just the recording length, not a race time.", "Camera 2 black box fixed: if Camera 2 connects but its video does not show (black box with a play button), the app now sets muted/playsinline the way iPhone/iPad require before the stream starts, attaches the feed only to the visible Camera 2 box, keeps retrying play, and tapping the black box plays it. The waiting line is honest now too: it says Camera 2 connected, waiting for its video, and only clears when Camera 2 is really playing. If the video call is lost while cameras start, it re-calls automatically.", "The starter gun now sounds like an actual track starter pistol: a loud sharp crack, the body thump behind it, and the echo bouncing back like outdoors at the track (about 1.6 seconds). It is a real sound clip built into the app, played loud through your phone speaker or AirPods — tap Hear voice + gun sample to check it. Volume up, silent switch off.", "Rotate camera button: tap ⟳ Rotate 90° to turn the view sideways or upside down — Solo and both Two-camera feeds each have their own. The video and skeleton rotate together, so the rig stays on the athlete. View only: recording and measurements do not change. Tap again for 180, 270, back to normal.", "Live skeleton now matches the uploaded clip skeleton and moves smooth: thick white bones with a dark outline, green joints, red joint to fix, and hip/knee angle + lean labels in readable pills, on Solo and both Two-camera feeds. The drawn rig eases toward each new measurement at screen rate (calm when you are still, tight when you sprint) instead of stepping and flickering at camera-check rate. Same measured joints and scores — only the drawing is smoother.", "Both cameras ask for 60 fps now (Solo too): exact 60 first, then ideal 60 on the same camera, then any camera — a camera that cannot do 60 still opens at its real rate. The line under the feeds shows each camera's actual measured fps (Camera 1 and Camera 2), never the requested number: if your device or browser gives 30, it says ~30.", "Camera cards hug their video now: Camera 1 no longer sits over a tall black box and portrait Camera 2 no longer has black sides — each card shrink-wraps its own feed shape, in preview and replay.", "Record and Start are separate voice toggles now, in Solo and Two cameras: Record command ON and say record = filming only, no starter commands. Start command ON and say start = starter commands (records first if needed, then On your marks, Set, gun). Turn on either one or both — a word whose toggle is OFF does nothing.", "Solo camera now works the same as Two cameras: the Starter commands panel is right under the camera-mode picker in both modes. Turn Voice activation ON and say record or start (or tap Starter) — the camera turns on and starts recording by itself first, then 5 seconds to get in your blocks, On your marks, Set, random hold, gun. If the camera cannot record, there is no starter and no gun.", "Solo auto-stop: after the gun, once the skeleton has clearly seen you and then you are gone from the camera for a full 2 seconds, recording stops by itself and the analysis runs. Stepping back in cancels it, walking to the blocks before the gun never cuts the rep, and Stop recording still works any time.", "Solo analysis is now like an uploaded clip: the recorded clip is scanned paused frame by frame (up to 240 frames, every seek must land), then the automatic double-check runs and says too close to call instead of pretending when the passes disagree. Takes longer than the old live-only scan — that is the frame-by-frame work.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. No score without a clear athlete."] },
  { version: "4.11.7", date: "2026-12-31", notes: ["Camera 2 black box fixed: if Camera 2 connects but its video does not show (black box with a play button), the app now sets muted/playsinline the way iPhone/iPad require before the stream starts, attaches the feed only to the visible Camera 2 box, keeps retrying play, and tapping the black box plays it. The waiting line is honest now too: it says Camera 2 connected, waiting for its video, and only clears when Camera 2 is really playing. If the video call is lost while cameras start, it re-calls automatically.", "The starter gun now sounds like an actual track starter pistol: a loud sharp crack, the body thump behind it, and the echo bouncing back like outdoors at the track (about 1.6 seconds). It is a real sound clip built into the app, played loud through your phone speaker or AirPods — tap Hear voice + gun sample to check it. Volume up, silent switch off.", "Rotate camera button: tap \u27f3 Rotate 90\u00b0 to turn the view sideways or upside down \u2014 Solo and both Two-camera feeds each have their own. The video and skeleton rotate together, so the rig stays on the athlete. View only: recording and measurements do not change. Tap again for 180, 270, back to normal.", "Live skeleton now matches the uploaded clip skeleton and moves smooth: thick white bones with a dark outline, green joints, red joint to fix, and hip/knee angle + lean labels in readable pills, on Solo and both Two-camera feeds. The drawn rig eases toward each new measurement at screen rate (calm when you are still, tight when you sprint) instead of stepping and flickering at camera-check rate. Same measured joints and scores — only the drawing is smoother.", "Both cameras ask for 60 fps now (Solo too): exact 60 first, then ideal 60 on the same camera, then any camera — a camera that cannot do 60 still opens at its real rate. The line under the feeds shows each camera's actual measured fps (Camera 1 and Camera 2), never the requested number: if your device or browser gives 30, it says ~30.", "Camera cards hug their video now: Camera 1 no longer sits over a tall black box and portrait Camera 2 no longer has black sides — each card shrink-wraps its own feed shape, in preview and replay.", "Record and Start are separate voice toggles now, in Solo and Two cameras: Record command ON and say record = filming only, no starter commands. Start command ON and say start = starter commands (records first if needed, then On your marks, Set, gun). Turn on either one or both — a word whose toggle is OFF does nothing.", "Solo camera now works the same as Two cameras: the Starter commands panel is right under the camera-mode picker in both modes. Turn Voice activation ON and say record or start (or tap Starter) — the camera turns on and starts recording by itself first, then 5 seconds to get in your blocks, On your marks, Set, random hold, gun. If the camera cannot record, there is no starter and no gun.", "Solo auto-stop: after the gun, once the skeleton has clearly seen you and then you are gone from the camera for a full 2 seconds, recording stops by itself and the analysis runs. Stepping back in cancels it, walking to the blocks before the gun never cuts the rep, and Stop recording still works any time.", "Solo analysis is now like an uploaded clip: the recorded clip is scanned paused frame by frame (up to 240 frames, every seek must land), then the automatic double-check runs and says too close to call instead of pretending when the passes disagree. Takes longer than the old live-only scan — that is the frame-by-frame work.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. No score without a clear athlete."] },
  { version: "4.11.6", date: "2026-12-31", notes: ["Live skeleton now matches the uploaded clip skeleton and moves smooth: thick white bones with a dark outline, green joints, red joint to fix, and hip/knee angle + lean labels in readable pills, on Solo and both Two-camera feeds. The drawn rig eases toward each new measurement at screen rate (calm when you are still, tight when you sprint) instead of stepping and flickering at camera-check rate. Same measured joints and scores — only the drawing is smoother.", "Both cameras ask for 60 fps now (Solo too): exact 60 first, then ideal 60 on the same camera, then any camera — a camera that cannot do 60 still opens at its real rate. The line under the feeds shows each camera's actual measured fps (Camera 1 and Camera 2), never the requested number: if your device or browser gives 30, it says ~30.", "Camera cards hug their video now: Camera 1 no longer sits over a tall black box and portrait Camera 2 no longer has black sides — each card shrink-wraps its own feed shape, in preview and replay.", "Record and Start are separate voice toggles now, in Solo and Two cameras: Record command ON and say record = filming only, no starter commands. Start command ON and say start = starter commands (records first if needed, then On your marks, Set, gun). Turn on either one or both — a word whose toggle is OFF does nothing.", "Solo camera now works the same as Two cameras: the Starter commands panel is right under the camera-mode picker in both modes. Turn Voice activation ON and say record or start (or tap Starter) — the camera turns on and starts recording by itself first, then 5 seconds to get in your blocks, On your marks, Set, random hold, gun. If the camera cannot record, there is no starter and no gun.", "Solo auto-stop: after the gun, once the skeleton has clearly seen you and then you are gone from the camera for a full 2 seconds, recording stops by itself and the analysis runs. Stepping back in cancels it, walking to the blocks before the gun never cuts the rep, and Stop recording still works any time.", "Solo analysis is now like an uploaded clip: the recorded clip is scanned paused frame by frame (up to 240 frames, every seek must land), then the automatic double-check runs and says too close to call instead of pretending when the passes disagree. Takes longer than the old live-only scan — that is the frame-by-frame work.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. No score without a clear athlete."] },
  { version: "4.11.5", date: "2026-12-31", notes: ["Two-camera analysis now works like an uploaded clip: when recording stops, each camera scans its own clip paused frame by frame (up to 240 frames, every seek must land), then automatically double-checks with a second stricter pass offset half a frame-step. The verdict shows both angles with their double-check result; if the passes disagree it says too close to call instead of pretending. Takes longer than the old quick scan — that is the frame-by-frame work.", "Say record OR start: both words now trigger auto-record + starter. Before only record worked, so saying start did nothing. The Starter panel now shows big clear steps: connect Camera 2, voice ON, say record or start, run out of both cameras.", "Auto-stop fixed: leaving both cameras now really stops and analyzes. Before, empty frames were not counted as skeleton checks, so the app thought the skeleton had stalled exactly when you left and the countdown reset forever.", "Skeleton steadier: one missed frame no longer erases the rig, and each camera does fewer heavy passes so both skeletons keep up instead of flickering.", "Camera 1 black bars fixed: each preview card now hugs its own video shape instead of stretching to match the taller Camera 2 card.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. Two views, not 3D. No score without a clear athlete."] },
  { version: "4.11.4", date: "2026-12-31", notes: ["Starter voice fixed: On your marks and Set are now recorded voice clips built into the app and played loud through the same audio as the gun (phone speaker or AirPods), unlocked the moment you tap Starter, Sample, or turn Voice activation ON. Before, the phone's text-to-speech could be silently swallowed on iPhone when the command came seconds after the tap, so you heard no voice. If you still hear nothing, turn the volume up and check the silent switch is off.", "Two-camera skeleton fixed: the rig now actually draws on both feeds. Hand tracking runs only on Camera 1 (where hand signs are read) so both cameras pose at full rate, portrait phone video is measured at portrait size instead of an oversized frame, the rig holds between fresh poses instead of vanishing, and a bent-over set position close to the camera is accepted when the person mask confirms it. If the skeleton cannot see you it now says searching instead of claiming it is on.", "Camera fit fixed on both views: Camera 2 portrait fills its frame with no black sides and Camera 1 landscape has no black bars \u2014 each preview takes its stream's real shape and keeps checking until it does.", "Starter commands moved into Two cameras: pick Two cameras at the top of Analyze and the Starter panel is right there under Connect a second camera / Join — Starter button, voice activation toggle, sample and Stop, all visible without hunting through Solo. Auto-record command: connect Camera 2, turn Voice activation ON and say record (or tap Starter) — both cameras start recording by themselves first, then the starter runs like solo: 5 seconds to get in your blocks, On your marks, settle, Set, random hold, gun, and recording keeps rolling after the gun until you leave both cameras (it then stops and analyzes by itself) or you tap Stop video / hold 2 fingers.", "Auto-stop + analyze: in Two cameras, once the skeleton has clearly seen you and then you are gone from BOTH cameras for a full 2 seconds, both recordings stop by themselves and the analysis runs — no walking back to tap Stop. Stepping back into either camera cancels it, an empty start never auto-stops, and if the skeleton model stalls it does not count as you leaving. Manual Stop video and the 2-finger hold still work.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. Two views, not 3D. No score without a clear athlete."] },
  { version: "4.11.3", date: "2026-12-31", notes: ["Camera 1 portrait fixed: the two-camera preview now takes your phone's real shape instead of a wide box with black sides, and the skeleton lines sit in that same frame. If the skeleton model fails to load, it now retries automatically instead of staying dead.", "Update loop fixed: if GitHub already has a newer version but the app host (GitHub Pages) is still serving the old one, the app now says the update is still publishing instead of offering Update now, reloading into the old version, and offering it again forever.", "Before reloading, Update now checks that the host really serves the new version file and the new app page. If either is still old, it stops, does not reload, and tells you to tap Check again later. A failed update attempt also will not re-show the banner on its own for 30 minutes.", "Your workouts, plan progress, settings and clips stay saved. Only old app-shell files are cleared, and the current shell is kept until the new version really boots. No workout changed. Verified marks stay 116; no stopwatch — use your own."] },
  { version: "4.11.2", date: "2026-12-31", notes: ["Two cameras is visible again at the top of Analyze. Pick Solo for one phone, or Two cameras for phone + iPad with QR / code, both sides of the body. Scanning the QR now switches Camera 2 into Two cameras mode and opens the Join panel with the code filled in.", "Starter voice activation is now a real ON/OFF toggle switch. Turn it ON and say start into your phone mic — no AirPods needed (AirPods mic works too if connected); listening pauses while the starter runs so it never hears its own commands, then comes back ON for the next rep until you turn it OFF. If the browser has no voice recognition or the mic is blocked, the toggle turns itself back OFF plainly and tap Starter still always works.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. Two views, not 3D. No score without a clear athlete."] },
  { version: "4.11.1", date: "2026-12-31", notes: ["PC full-screen header fixed: the search bar and the section pills (Break plan, Distance, Throws and the rest) no longer overlap. The header now stacks in order \u2014 title, search, pills, then the page \u2014 at every window size, and the pills wrap onto a second line on PC instead of covering the search box.", "The version pill at the top right now shows the real version. It was stuck showing v4.0.1 since that release; it now reads the running version, so what you see is what is installed.", "No workout changed. Verified marks stay 116; no stopwatch \u2014 use your own. No score without a clear athlete."] },
  { version: "4.11.0", date: "2026-12-31", notes: ["Two cameras pair by QR now: Camera 1 shows a QR code, Camera 2 (iPad or phone) scans it and lands in the app with the code filled in \u2014 tap Join. Typing the code still works.", "Both cameras now measure their clock gap (10 checks, shown honestly as sync plus-or-minus milliseconds) and start recording on the same scheduled moment. Replay lines up the measured start difference instead of assuming zero.", "Starter commands for block starts: tap Starter and get 5 seconds to get in your blocks, then On your marks, 1 to 2 seconds to settle after the command, Set, a random 1.5 to 2.5 second hold after the command, then a gun sound \u2014 with voice. The measured Set hold shows after the gun; reaction time is not measured. Hear voice + gun sample button included. Or tap Say start and say start into your AirPods mic to begin; if the browser has no voice recognition, tap Starter instead.", "No workout changed. Verified marks stay 116; no stopwatch \u2014 use your own. Two views, not 3D. No score without a clear athlete."] },
  { version: "4.10.0", date: "2026-12-31", notes: ["Analyzer honesty fix: a frame where none of the checks could really be measured used to count as 0 percent, so hidden joints could look like terrible form and even become your Worst frame. Now that frame reads not measured. It adds no score, no Worst frame, and does not count in the measured-frames line.", "A real measured 0 percent still shows as 0 percent. If the checks were really seen and scored zero, the app still says so plainly.", "No workout changed. Verified marks stay 116; no stopwatch — use your own. No score without a clear athlete."] },
  { version: "4.9.2", date: "2026-12-30", notes: ["Updates land properly now: the app clears its own old files when a new version arrives, instead of the phone or PC holding onto the old copy and still showing the old version number.", "Your workouts, plan progress, settings and clips are not touched — only old app files are cleared. If an update is ready while you are using the app, it asks you to reload instead of reloading on its own.", "Smoother everywhere: the skeleton stops redrawing when nothing changed, offscreen work pauses, scrolling skips offscreen workout cards, tab switches no longer jump or wait, and Compare no longer glitches when you scrub or switch apps. Same skeleton sync, same scores.", "Includes the v4.9.1 update-check fix and the v4.9.0 analyzer rig sync fix. No score without a clear athlete. Verified marks stay 116; no stopwatch."] },
  { version: "4.9.1", date: "2026-12-30", notes: ["Check for updates fixed: it now asks three places and trusts the newest version any of them reports, so a slow server copy can no longer hide a real update and say you are on the latest when you are not. Tapping Check shows Checking, then the result with the time it checked.", "Includes the v4.9.0 analyzer rig sync fix: skeleton lands on the frame it measured, labels vanish when no athlete is seen, no duplicate black panel on PC, Stop scan for clips.", "No score without a clear athlete. Verified marks stay 116; no stopwatch."] },
  { version: "4.9.0", date: "2026-12-30", notes: ["Analyzer rig sync fixed: the skeleton now lands on the frame it measured instead of lagging behind you. Late or old-clip results are thrown away, seeks must really land before a frame is scored, and labels vanish the moment no athlete is seen \u2014 no chips floating on an empty track.", "PC glitches fixed: no duplicate empty black panel beside the video, skeleton stays sharp and lined up when you resize or go full screen, and Stop says Stop scan for clips.", "A clip format this device cannot read now says so instead of pretending analysis finished. No score without a clear athlete. Verified marks stay 116; no stopwatch."] },
  { version: "4.8.0", date: "2026-12-30", notes: ["My Whole Plan now finds today for you. The day that matches your phone date gets a green TODAY mark, and a box at the top says what today is, which day of the plan it is, and how many days are left. Tap Jump to today to go straight to it.", "Days that already went by are faded and counted as passed \u2014 not done. The app does not know if you did them, so it does not pretend. If today is before the plan or after it ends, the box says that plainly instead of marking the wrong day.", "No workout changed. Coach Willy's days, guide times, effort and shoes are exactly as they were. Verified marks stay 116; no stopwatch \u2014 use your own."] },
  { version: "4.7.0", date: "2026-12-29", notes: ["Analyzer breakdown is now measured and plain: after a clip scan you see score, measured frames, athlete found, frame-score range and middle-half spread, joints seen, athlete size in frame, and film-better tips only when those measured numbers are weak.", "Every check now shows its middle value and how many frames really measured it, weakest first. Hidden checks add nothing and show a lower count \u2014 never filled in. Faults show count and percent of measured frames. Best frame, Worst frame and Copy measured report buttons jump to the real measured moments.", "Bug fixes: a measured 0% best frame keeps its labels, scrubbing detected frames keeps skeleton labels and measured score in sync, old scans cannot write into a new clip, and seek listeners clean up. Rule-based only \u2014 no fake learned model, no score without a clear athlete. Verified marks stay 116; no stopwatch."] },
  { version: "4.6.2", date: "2026-12-29", notes: ["Compare fixed: old vs new now plays at normal speed. Before, clips lined up by percent of their length, so a shorter clip got sped up. Now both clips play at the same real speed, lined up at the start.", "If one clip is shorter, it ends and holds its last frame while the longer clip keeps playing \u2014 nothing stretches. New -0.1s / +0.1s buttons line up the same moment, and Loop only repeats if you turn it on.", "New Full screen button in Compare: side by side and overlay (ghost) go full screen with the controls still showing. Compare is still visual only \u2014 no score. Verified marks stay 116; no stopwatch."] },
  { version: "4.6.1", date: "2026-12-29", notes: ["Overlay (ghost) fixed: the new clip on top was sitting on a solid black box, so it covered your old clip instead of letting it show through. Now your old clip really shows through the new one.", "Ghost slider now works the way it reads: slide right for more see-through, slide left for more solid. Play both also restarts from the beginning after the clips finish.", "Compare is still visual only — no score and no matching percent. Verified marks stay 116; no stopwatch."] },
  { version: "4.6.0", date: "2026-12-29", notes: ["New Compare old vs new in Analyze: pick your old clip and your new clip, watch them side by side with one Play button, or lay the new clip over the old one like a ghost and slide how see-through it is.", "Both clips move together. One slider scrubs both, frame-step buttons move both one frame, speed can be 0.25x, 0.5x or 1x, and Swap flips old and new. Clips stay on your phone — nothing uploads.", "Visual compare only — no score and no matching percent. The app does not judge which form is better. Verified marks stay 116; no stopwatch."] },
  { version: "4.5.0", date: "2026-12-29", notes: ["Analyzer score is more honest: a frame that was really measured and scored 0% now counts in your clip score instead of being dropped, so a bad stretch can no longer hide and lift the percent. Frames with no clear athlete still get no score and no skeleton.", "Joint labels fixed: if one check could not be measured, for example a hidden elbow, the Looks good and Needs work labels still show for the checks that were measured, instead of both labels going missing.", "Verified marks stay 116. Checked this round: javelin 7-step short-approach throws, discus full turns without reversing, standing discus throws and full glide shot put. None had strong enough proof in trained throwers, so they stay unmarked on purpose. No workout changed; no stopwatch."] },
  { version: "4.4.0", date: "2026-12-28", notes: ["Analyzer now stays synced with the athlete: once the skeleton locks on, the zoom crop follows you as you move across the frame instead of sitting still while you sprint out of it. When you are small or far away it zooms in harder, and if it loses you it zooms back out around your last place and searches again before giving up.", "Fast movement no longer breaks the lock between scanned frames, and the drawn skeleton keeps up with a fast step instead of lagging behind. Human-only check unchanged: background objects still get no skeleton and no score. Verified marks stay 116; no stopwatch."] },
  { version: "4.3.0", date: "2026-12-28", notes: ["Analyzer borrows the good parts of Claude's Rep Check: if a small athlete far away is not found in the full frame, the scan searches the frame in overlapping tiles, and you can tap the athlete in the video to pick them before scanning. Every tile still has to pass the same human-only check, so background objects still get no skeleton and no score.", "Truthful score gate: if the athlete was found in under 30% of scanned frames, the clip shows no score instead of a percent built on too little. After a scan you can scrub through the detected frames with the skeleton on each one. Verified marks stay 116; no stopwatch."] },
  { version: "4.2.0", date: "2026-12-28", notes: ["Analyzer now scans your whole clip frame by frame with progress (frame, time, athlete found), so it takes its time instead of rushing past. Small athlete far away gets a crop-zoom second look on the same frame.", "Skeleton labels point at what looks good and what needs work. Score is the middle of measured frames only \u2014 no clear athlete means no score. Results panel trimmed; Verified marks stay 116, no stopwatch."] },
  { version: "4.1.0", date: "2026-12-28", notes: ["Analyzer reworked simple: Upload a clip or Record, skeleton on the athlete, results and confidence. Clutter buttons, previous-session and deep-check panels removed from view.", "Truthful empty state: no athlete measured means no score and no skeleton. Small athlete far from camera gets crop-zoom second look. Verified marks stay 116; no stopwatch."] },
  { version: "4.0.2", date: "2026-12-28", notes: ["New clip or camera start now clears the old score and results first — it shows — and Scanning until a real athlete is measured. No athlete in frame means no score and no skeleton, never the last rep's percent.", "The confidence line tells the truth: measured frames and joints seen, and low confidence shows no score instead of a made-up one. A small athlete far from the camera gets a closer crop look so the skeleton locks on better. Verified marks stay 116; no workout changed and still no stopwatch."] },
  { version: "4.0.1", date: "2026-12-28", notes: ["Analyzer now scans the human athlete only. Person segmentation plus a confidence and body-proportions check run before anything is drawn or scored, so hurdles, cones, chairs, fences and other background objects no longer get a skeleton or a score.", "Hands only count at the athlete's own wrists, Camera 2 and photo checks use the same human-only gate, and photo skeletons draw only joints the camera really sees. Verified marks stay 116; no workout changed and still no stopwatch."] },
  { version: "4.0.0", date: "2026-12-28", notes: ["Full UI rework: five clear sections \u2014 Today, Train, Analyze, Progress, Guide. Everything else lives in the hub chips at the top, nothing was deleted from your workouts, coach plan, videos, or analyzer.", "Verified marks stay 116. Coach Willy plan, My Whole Plan, Break plan, skeleton rig and all 528 videos kept. No stopwatch added \u2014 your own effort and target time.", "Mobile opens on Today now, the chips row has no scrollbar, and the skeleton takes a second bigger look when you are far from the camera so your legs lock on better in wicket clips."] },
  { version: "3.102.0", date: "2026-12-28", notes: ["Verified marks stay at 116 this round. Dribble, run-through and wall drive drills, rotational shot put and discus position drills, single-leg Romanian deadlift and single-leg calf raise cards, and recovery run plus strides cards were checked against published studies, and none cleared the bar, so no new mark was added rather than borrowing proof. No mark still means not checked yet, not bad.", "Analyzer honesty: the hinge and sit-up knee checks no longer guess the hidden leg. A hinge means bending at the hips with soft, fairly straight knees, like a deadlift. Before, on a side view where the far leg was hidden, the one seen knee stood in for both, so a straight seen knee could pass a hinge even if the hidden knee was bent, and a bent seen knee could pass a sit-up even if the hidden leg was straight. Now those two knee checks only count when both knees are really seen. When both knees are seen, they score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: dribble, run-through and wall drive drills (coaching practice, and the closest trial mixed the wall drill into a speed and agility program for young footballers), rotational shot put and discus position drills (technique and body-position studies, not tested doses), single-leg Romanian deadlift and single-leg calf raise cards (the closest studies used a flywheel machine or heavy machine calf pushes, not bodyweight work), and recovery run plus strides cards (no trial tested strides on their own). No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.101.0", date: "2026-12-26", notes: ["Verified marks stay at 116 this round. Pole vault plant and swing drills, high jump scissor and J-approach cards, discus South African and half-turn drills, javelin crossover and hammer winds cards, and easy run plus drills cards were checked against published studies, and none cleared the bar, so no new mark was added rather than borrowing proof. No mark still means not checked yet, not bad.", "Analyzer honesty: the block-start knee checks no longer guess the hidden leg. In the set position, front knee bend means how bent your front knee is. On the drive out, rear-leg extension means how straight your back leg pushes. Before, on a side view where the far leg was hidden, the one seen knee stood in for both, so a bent front knee could fail rear-leg extension the camera never saw. Now those two checks only count when both knees are really seen. When both knees are seen, they score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: pole vault drills (the closest study was one vaulter, not these drills), high jump scissor and J-approach cards (children and school lessons, not trained jumpers), discus South African and half-turn drills and javelin crossover and hammer winds cards (coaching progressions, not tested doses), and easy run plus drills cards (drills added to interval training showed no performance gain in recreational runners). No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.100.0", date: "2026-12-24", notes: ["Verified marks stay at 116 this round. Sprint-float-sprint over hurdles, hurdle strength and mobility, hurdle lead-leg and trail-leg drill cards, short-approach jump phase cards and recovery mobility were checked against published studies, and none cleared the bar, so no new mark was added rather than borrowing proof. No mark still means not checked yet, not bad.", "Analyzer honesty: the foot-recovery check no longer guesses the hidden leg. Foot recovery means how fast your heel pulls up under the back of your leg. Before, on a side view where the far leg was hidden, the check copied the seen leg, so a straight pushing leg could fail you even when the hidden leg was folded up right. Now that fault only counts when both knees are really seen. When both knees are seen, it scores the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: sprint-float-sprint over hurdles (coaching practice, but no trial tested this exact workout in trained hurdlers), hurdle strength and mobility (the closest hurdler study used jump squats, not this split-squat and walkover mix), hurdle lead-leg and trail-leg drill cards (mixed programs, not these exact drills alone), short-approach jump phase cards (coaching progression, not a tested dose), and recovery mobility (stretching reviews show no clear recovery gain). No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.99.0", date: "2026-12-23", notes: ["Verified marks stay at 116 this round. Hurdle spacing drills, hurdle mobility and wall drills, jump technique drills and throws technique drills were checked against published studies, and none cleared the bar, so no new mark was added rather than borrowing proof. No mark still means not checked yet, not bad.", "Analyzer honesty: the photo check no longer guesses which way you are running. Before, if a single photo hid your nose — common in a head-down start — it guessed you were running right, so a leftward photo could pass a real overstride or fail a clean foot strike. Now that check is skipped and named as not measured, and the rest of the photo still scores. A photo where your nose is seen scores the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: hurdle spacing drills (the closest studies were mixed learning programs in young athletes, not these exact drills in trained hurdlers), hurdle mobility and wall drills (mixed exercises in PE students), jump technique drills (children, novices, or one athlete), and throws technique drills (student learning with undisclosed exercises). A heavy-hammer study was close, but its dose does not match the card. No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.98.0", date: "2026-12-22", notes: ["Verified marks stay at 116 this round. Trap-bar deadlift, long-hurdle race-pace reps, full-approach jumps, full throws and A/B skip drills were checked against published studies, and none cleared the bar, so no new mark was added rather than borrowing proof. No mark still means not checked yet, not bad.", "Analyzer honesty: the classic check now remembers which way you are running. Before, when the camera lost sight of your nose for a frame — common in a head-down start — it guessed you were running right, so a leftward clip could score with flipped shin and thigh readings. Now a seen nose sets the direction and it is kept while the nose is hidden, and shoulder travel sets it if the nose never shows. Frames where everything is seen score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: trap-bar deadlift (proof is mixed programs, other groups, or muscle activity only), long-hurdle race-pace reps (fast, but the studied speed-endurance work was mostly all-out reps without hurdles), full-approach jumps and full throws (standard practice, but the exact dose was not tested in trained athletes), and A/B skips (good drill form links to speed, but doing the drills was not shown to make runners faster). No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.97.0", date: "2026-12-21", notes: ["Verified marks 115 to 116: the Double Day card, where both runs are easy (Campos et al. 2022, review of 20 studies in middle- and long-distance runners). Programs with at least 70% easy running improved endurance more than threshold-heavy programs. Running twice in one day itself and the exact lengths were not tested. No mark still means not checked yet, not bad.", "Analyzer honesty: a hidden far shoulder or hip no longer throws away the whole frame in the classic and two-camera checks. The shoulder and hip the camera really sees carry the checks; a hidden side's elbow reads not measured, and hand crossing and side view read not measured when a shoulder is hidden, and block-start angles still need both legs seen. Frames where everything is seen score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: side plank with hip lift, farmers carry, hip mobility stretching and bodyweight circuit cards. Their proof is treatment-only, muscle-activity only, no clear sprint gain, or light loads with no running-economy gain, so they keep no mark rather than borrowing proof. No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.96.0", date: "2026-12-20", notes: ["Verified marks 113 to 115: speed endurance running (Bangsbo et al. 2025, review of speed endurance training in trained athletes). Fast reps above the pace where the body uses the most oxygen improved performance in events lasting 20 seconds to 60 minutes. This exact session and high-school runners were not tested. No mark still means not checked yet, not bad.", "Analyzer honesty: a hidden leg no longer throws away the whole frame in the classic and two-camera checks. The leg the camera really sees carries the thigh, knee and shin checks; a hidden knee or ankle reads not measured, and block-start angles still need both legs seen. Visible legs score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: foam rolling and heavy/light shot cards. Foam rolling proof for recovery is minor or mixed, and heavy/light shot proof is technique only, so those cards keep no mark rather than borrowing proof. No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.95.0", date: "2026-12-18", notes: ["Verified marks 109 to 113: easy aerobic running (Campos et al. 2022, review of 20 studies in middle- and long-distance runners). Programs with at least 70% easy running improved endurance more than threshold-heavy programs. One easy run alone and the exact length were not proven. No mark still means not checked yet, not bad.", "Analyzer honesty: a hidden hand no longer counts as not crossing the middle of the body. Crossing now counts only hands the camera really sees. If no hand is seen, crossing reads not measured and that score is left out. Visible hands score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: push press and strides cards. The direct proof for those exact workouts is still thin or mixed, so they keep no mark rather than borrowing proof from other lifts or sprint work. No workout, set, rep, rest, guide time or video changed. Camera and GPS measuring stay approximate; painted lines or a steel tape are exact."] },
  { version: "3.94.0", date: "2026-12-17", notes: ["Realtime GPS measuring: live distance and speed while you walk or run, GPS accuracy and confidence on screen, Start / Mark this spot / Stop / Reset, and a Realtime GPS preset for 30, 40, 100, 150 and 200m marks with buzz, beep, voice and flash at each mark.", "Calibrate like a measuring wheel: walk a known painted distance (painted 100m is best), tap Calibrate at the far line, and live distance uses the correction. Tape or wheel distance can be typed in. Mark from the start-line edge; outer lanes are longer on the curve, so use the painted stagger. Sources: World Athletics marking plan and measuring-wheel calibration guides.", "Honest accuracy: realtime does not mean exact. Phone GPS can drift by a few metres (about 5m under open sky), the ± number is the phone's own accuracy, weak fixes are ignored, and painted lines or a steel tape are exact. Location denied or poor GPS says so plainly — no distance is invented. Still no stopwatch."] },
  { version: "3.93.0", date: "2026-12-17", notes: ["Verified marks 97 to 109: trunk (core) training (Saeterbakken et al. 2022, 31 studies, small-to-moderate gains, study quality middling) and hip-flexor strength work (Deane et al. 2005, one small study in untrained adults, not proven in trained sprinters or hurdlers). No mark still means not checked yet, not bad.", "Analyzer honesty: the classic and two-camera checks no longer throw away a whole frame when an elbow is hidden. A hidden elbow reads not measured, so a guessed elbow place no longer drives the elbow angle, and visible elbows score the same as before. Still no stopwatch — use your own effort and target time.", "Checked and left unmarked: fartlek cards. The direct proof for fartlek itself is still thin, so those cards keep no mark rather than borrowing the hard-interval proof. No workout, set, rep, rest, guide time or video changed — only marks were added."] },
  { version: "3.92.0", date: "2026-12-16", notes: ["Update screen: tapping Update now now shows a full screen that says Updating to the new version, lists what is in the update, and fills a bar as real checks finish. It takes a few seconds on purpose so you can read what changed, instead of reloading right away and looking unchanged. If the update files cannot be reached, it says so plainly and Reload now is still there.", "Verified marks 82 to 97: more easy tempo cards at 65-75% (Charlie Francis, recovery work, not top-speed proof), fast medicine-ball throws (Garcia-Carrillo et al. 2023, low certainty, longer shot or discus not proven), and steady threshold running (Milanovic et al. 2015, VO2max in adults, exact threshold pace not tested). No mark still means not checked yet, not bad.", "Analyzer honesty: the classic and two-camera checks now treat hidden wrists the same way as the AI Analyzer. A hand the camera cannot really see reads not measured, so guessed hand places no longer drive arm travel, hand separation or arm faults. Still no stopwatch — use your own effort and target time."] },
  { version: "3.91.0", date: "2026-12-15", notes: ["Lift camera rig: lift cards for squat, deadlift, RDL, bench, press, row and lunge now have a Film + count button. It opens the AI Analyzer in that lift mode with live skeleton, rep counting where the camera can honestly see the cycle, plain form cues and camera spot. Hidden joint = not measured. Stop if anything hurts; heavy bench needs spotter or safeties.", "Analyzer honesty: block-start checks now keep the fields they need, hidden shoulders no longer drive knee tracking, and scores know how many checks were really measured. Angles are wide bands, not exact degrees.", "Verified marks 77 to 82: split/special-endurance reps (Saraslanidis 2009, session study, not PB proof) and coach-verified easy tempo 65-75% (Charlie Francis, recovery work, not top-speed proof). No mark still means not checked yet, not bad. Still no stopwatch — use your own effort and target time."] },
  { version: "3.90.0", date: "2026-12-15", notes: ["Coach wicket setup is in Break, under Measure your marks. Green table only: start line to wicket 1 is 6.50m. Coach spacing row is 1.51, 1.51, 1.51, 1.58, 1.58, 1.58, 1.65, 1.65, 1.65m; the eight gaps between wickets are 1.51, 1.51, 1.58, 1.58, 1.58, 1.65, 1.65, 1.65m. Pick 6 to 9 wickets and put a rolled towel, t-shirt or disc cone at each number. 2-point start, 4-step run-up over wicket 1.", "Two zeroes, labelled so numbers never mix: From start runs 6.50, 8.01, 9.52, 11.10, 12.68, 14.26, 15.91, 17.56, 19.21m. Coach sheet tape-zero runs 1.51 to 14.22m, exactly as the green table reads. If coach meant tape zero to be the start line, ask coach. Verified marks are unchanged: 77 in all, and no mark means not checked yet, not bad.", "Wicket camera guide: tape wicket 1 at 6.50m first, tap start line, wicket 1 and horizon, and green dots show about where each wicket goes. Tap a placed wicket to check it against the nearest coach mark. Camera dots are approximate, not exact and not AR — tape or painted lines are exact. Still no stopwatch — use your own."] },
  { version: "3.89.0", date: "2026-12-15", notes: ["More Verified marks. 9 more cards now show the green check — 77 in all. New: jump rope, loaded Bulgarian split squat, and bench press cards. Each mark names its published study right on the card, and says plainly what that study did not prove.", "Honest scope stays: no mark means not checked yet, not that the workout is bad. Coach Willy’s own sessions and the coach lift cards still do not get this mark. No workout, set, rep, rest, guide time, shoe line or video changed.", "The AI Analyzer is more honest about hands it cannot see. If a wrist is hidden in a clip, the hand-height score and the “hands staying low” fault now wait for a wrist the camera can really see, instead of guessing. Still no stopwatch — use your own."] },
  { version: "3.88.0", date: "2026-12-14", notes: ["Measuring correctness fix. Camera measuring now asks for a 5th tap \u2014 the horizon, where the lane lines meet far away \u2014 and uses it to work out real ground distances. Before this, measuring down the track from a lane-width calibration could read far too short. The \u00b1 range now shows how much the answer moves if your taps are a little off: a wide range means measure in 20m pieces instead.", "Best camera accuracy: calibrate with a known distance pointing the same way as what you measure (football yard lines along the track), measure about 20m at a time, and stand higher or farther back. Lane-line guessing now follows slanted lines.", "GPS buzz is less late: near a mark the tool counts in finer steps, and smoothing holds you back less. Stand still at the start until accuracy shows \u00b110m or better for the best cones. Tape measure and painted marks are still exact; no workout changed and still no stopwatch."] },
  { version: "3.87.0", date: "2026-12-14", notes: ["Camera measuring is here, in Break, under Measure your marks. Tap Open camera, pick a known distance (one lane is 1.22m, football lines are 5 yards apart, or type your own), tap its 2 ends on the picture, then tap the start and end you want to measure. Green dots show about where 20m, 40m and 60m fall, and you can freeze the photo and save it with the marks on it.", "Honest accuracy: the camera number is an estimate. It depends on your calibration taps and the camera angle, and the tool says so on screen. A tape measure or painted track marks are exact. If GPS and camera disagree by a lot, the tool warns you to check that mark.", "You can now save measurements for a track (Amsterdam High School is filled in) and see them later. They stay on this phone only. No workout, guide time, shoe line or video changed, and still no stopwatch — use your own."] },
  { version: "3.86.0", date: "2026-12-14", notes: ["Verified marks are here. 68 workout and lift cards now show a green check with the word Verified. It means that kind of workout was checked against a published study, and the study is named right on the card — for example, jump training, sled sprints, the Nordic hamstring curl, and hard interval running.", "Honest scope: no mark means not checked yet, not that the workout is bad. Coach Willy’s own sessions and the coach lift cards do not get this mark. Tempo cards and most technique, throws and hurdle drill cards stay unmarked until a study is checked for them. No workout, set, rep, rest, guide time, shoe line or video changed — only the marks and a short legend at the top of each event tab were added."] },
  { version: "3.85.0", date: "2026-12-14", notes: ["New measure tool in the Break tab, above My Whole Plan. Pick FEF / EFE marks (20, 40, 60m), fast-start marks (20, 25, 30, 40m), 60m, 100m, or type your own marks. Stand at your start line, tap Start measuring, allow location, and walk — the phone buzzes, beeps and flashes at each mark so you can drop a cone there. It shows how far you have walked in metres, feet and yards, how far the next mark is, and the GPS accuracy.", "Honest accuracy: GPS is approximate and can be off by several meters, so the tool says so on screen. Tape measure, field yard lines and painted track marks are exact for 20m FEF marks — the exact conversions are listed too (20m = 65 ft 7 in, about 22 yd). Distance only, no stopwatch added, and no workout, guide time, shoe line or video changed."] },
  { version: "3.84.0", date: "2026-12-14", notes: ["My Whole Plan now reads in easy words. Every day from Mon Dec 14 to Sun Jan 10 says: Do this in order — 1, 2, 3 — warm up first, then hops, then the runs or moves, with the rest written in each step. The full card for each day has the same steps. Hard words are explained at the top in short lines: tempo, Redbird, float, FEF, EFE, EFEFE, pogos, rest 1:6 and guide time.", "Same workouts, easier words. Sets, reps, rest, effort, guide times, shoes and videos did not change. Coach Willy’s sessions stay as written, changed-because-unclear moves stay labelled, pogos stay on speed days, the last week stays lighter so you arrive fresh for team training Jan 11, and no barbell lifts were added — those wait for his sheet. Guide times are still estimates to check with your own stopwatch, not bests."] },
  { version: "3.83.0", date: "2026-12-11", notes: ["Every training day in My Whole Plan now has a guide time — the time to aim for with your own stopwatch, not a race. The fast–easy–fast days included: each FEF rep about 7.5 to 8.0 seconds, each EFE rep about 7.8 to 8.4 seconds, each EFEFE rep about 13.0 to 14.5 seconds, with the fast 20m parts about 2.0 to 2.2 seconds. Accelerations get guide times too (30m about 4.2 to 4.5 seconds). These are estimates worked out from your 60m best of 7.60 seconds, not bests — feel first, fast and smooth, not straining.", "Tempo and Saturday guide times stay as they were. Redbird and easy strength days now say the time structure plainly: each move 10 seconds, whole session about 15 to 20 minutes, easy — no running guide time those days. Sundays stay OFF with no guide time.", "Everything else stays: short Workout / Plyos / Rest / Shoes / Watch lines, pogos on speed days, chest pass tosses, general strength switched up, the last week lighter for team training Jan 11, and no barbell lifts until Coach Willy sends them."] },
  { version: "3.82.0", date: "2026-12-11", notes: ["UHB is switched out. Wed Dec 16 tosses are now chest pass tosses (changed from UHB): hold the ball at your chest, throw it forward hard with both hands. No ball? Use a heavy object. There is no video for the chest pass yet — the card says so plainly. UHF and UHU Wednesdays stay as Coach Willy wrote them. Week 5 Wednesday is changed the same way.", "General strength is switched up so it does not repeat the same moves. Coach Willy’s Dec 15 and Dec 18 Redbird days stay as he wrote them. The made-different Redbird days now each have a theme, still easy: Dec 22 core moves, Dec 29 hip and glute circuit, Jan 1 upper-body circuit (optional: hold your light dumbbells for arm raises), Jan 5 single-leg circuit, Jan 8 mobility and balance, lighter. Sat Dec 12 stays the easy circuit, with optional light dumbbells for squats and lunges only if it stays easy.", "Everything else stays: short Workout / Plyos / Rest / Shoes / Watch lines, pogos on speed days, Sundays OFF, the last week lighter for team training Jan 11, and no barbell lifts until Coach Willy sends them."] },
  { version: "3.81.0", date: "2026-12-11", notes: ["Pogos and plyos are now in My Whole Plan. Pogos are small fast hops on both feet — bounce from your ankles, knees almost straight, low and springy, not high jumps. Speed days (Monday and Thursday) have pogos after warmup, before the fast runs, with line hops or tuck jumps on some Thursdays. Wednesdays have light pogos with the tosses. No plyos on Redbird, Saturday or Sunday, none Sat Dec 12, and less in the last week so you arrive fresh Jan 11. Rest 1 minute between sets, stop if hops get slow or heavy, and skip plyos if it is icy. The pogos video (Springs - Pogo Hops) is on each plyo card.", "Things we did not understand are changed, marked “changed because unclear”, with a clear move to do instead until Coach Willy explains: wall drive phases 1, 2, 3 became wall drives 2 x 6 switches each leg; push up centerfold became push-ups; claw drill 1, 2, 3 became fast knee drives 2 x 6 each leg; EFE +out became finish tall, slow down easy for 10m; EFEFE parts are now 20m each; Week 5 35BL became 35m fast. His clear sessions are unchanged, and the plan file matches the app day by day.", "Everything else stays: short Workout / Plyos / Rest / Shoes / Watch lines, Sundays OFF, the last week lighter for team training Jan 11, and no barbell lifts until Coach Willy sends them."] },
  { version: "3.80.0", date: "2026-12-11", notes: ["Sat Dec 12 changed: you did tempo Fri Dec 11, so Saturday is no longer tempo again. It is now an easy general strength circuit (2 rounds: squats, reverse lunges, glute bridges, calf raises, side plank, plank), then Sunday OFF, so Monday speed stays fresh. The rest of the plan was checked — no other back-to-back tempo days.", "My Whole Plan now reads in short lines, workout first, then rest — like “Workout: 4 x (200 + 100) tempo, easy. Rest: 1:6, about 5 minutes.” Every day in the app and the plan file uses the same format: Workout, Rest, Shoes, Watch, then warmup, effort, guide time and cold-day lines. Coach Willy’s sessions are unchanged — same work, easier to read.", "Everything else stays: Coach Willy’s sessions as written, Sundays OFF, and the last week lighter so you arrive fresh for team training Jan 11. No barbell lifts were added — those wait for his sheet."] },
  { version: "3.79.0", date: "2026-12-11", notes: ["My Whole Plan is simpler to read. Every day now says exactly what to do, step by step, in plain words. Short words like FEF, EFE, UHB and Redbird are explained right where they appear.", "Saturdays were double-checked against Coach Willy’s sheet. Dec 19 (4 x 200m + 100m tempo) and Dec 26 (5 x 200m + 100m tempo) are his, as written. Dec 12, Jan 2 and Jan 9 now use his Saturday tempo pattern made different, because his Saturday repeats or has not started yet. No barbell lifts were added — those wait for his sheet.", "The last week now tapers so you arrive fresh. You return Jan 10 and train with the team Jan 11, so our heavy Jan 4 session is out and Coach Willy’s own Monday is in. Saturdays Jan 2 and Jan 9 are easy tempo. Improve, but do not get tired out."] },
  { version: "3.78.0", date: "2026-12-11", notes: ["My Whole Plan now guides every day: each winter card names its effort, a guide time for your own stopwatch where a time is honest, and what to do on a cold or icy day, following Coach Willy’s weather rule. Tempo guide times are labelled as estimates, not bests, and the feel comes first.", "The heaviest stretch, Sat Jan 2 into Mon Jan 4, now has plain guardrails to protect quality, and the old break test card says plainly that it is not in My Whole Plan. Coach Willy’s sessions are unchanged, and no barbell lifts were added — those wait for his sheet."] },
  { version: "3.77.0", date: "2026-12-11", notes: ["Nine new sprint workouts from Australian Athletics' “Sprint Training Session Ideas” are in the Sprints tab at D1, D2 and D3: falling starts for your first steps, dribble into sprint for rhythm and foot placement, sprint float sprint for relaxed top speed at D2, and easy run throughs for smooth form. Sets and rest are as written in that guide, and each card names the source.", "Dribble into sprint now opens Wednesday in the college sprint weeks, and falling starts join Monday at D1. Tuesday and Friday were already full, so the other new cards sit in the Sprints tab for when your coach wants them, and Sunday is still the only rest day. No video could be checked for these yet, so those slots are honestly empty instead of guessed."] },
  { version: "3.76.0", date: "2026-12-11", notes: ["My Whole Plan now follows Coach Willy's winter program, 'Greatest winter ever 2026/2027': Monday speed, Tuesday Redbird, Wednesday grass tempo and medicine-ball tosses, Thursday speed, Friday Redbird, Saturday 200m + 100m tempo, Sunday OFF. His Weeks 1 to 4 run Dec 14 to Jan 10; Week 5 starts after you return to campus, so it is noted at the top of the plan, not squeezed in.", "His sessions are in as written and labelled from the winter sheet. Where his sheet repeats a day, the session is made different in his style, and our 200/400 work continues on Jan 2 and Jan 4, so no session repeats. His Tuesday and Friday general strength replaces the barbell lifts for these weeks, and the Jan 6 timed test is dropped so his tempo and long-to-short days stay as written. Wednesday Dec 9 is still done, Thursday Dec 10 missed, Friday Dec 11 already trained \u2014 no doubling up."] },
  { version: "3.75.0", date: "2026-12-11", notes: ["Block starts get their own checks in the deep report, from your Dec 11 videos and Coach Willmott's cues: rocking while you load in set, hips above your shoulders, torso rising too fast, and back-leg timing — each one measured from your frames or plainly marked not measured. Back-leg timing needs a slow-motion clip with both feet in view when you film a block start; the live camera is too sparse and the app says so instead of guessing.", "The set position is now scored as a set, not as a drive, and popping up early beats the generic overstride label on a block start. The skeleton rig holds a leg joint for one frame if the two legs swap places in the crouch, so the blue and orange legs stop jumping. Film guide: square side-on, waist height, about 12–15 ft back, blocks toward the side you run from so the first 10m stays in frame, slow-motion 60 or 120 fps if your phone offers it. No workout, lift or plan content changed."] },
  { version: "3.74.0", date: "2026-12-11", notes: ["Your whole plan is now built for a 200m and 400m runner: Cardinal hard days keep Coach Willy's starts and jumps, then the main set is 150m, 200m and 300m speed endurance and split runs with long rests, progressing from controlled reps to race-pace work. Saturdays stay real workout days and Sunday rest still protects Monday.", "Wednesday Jan 6 is now a timed 300m and 150m test on your own stopwatch — the 300m compares with your 37.47 best — instead of a 60m test. Wednesday Dec 9 is still marked done and Thursday Dec 10 missed because you were going home, with no doubling up."] },
  { version: "3.73.0", date: "2026-12-11", notes: ["Saturdays in your whole plan are now real workout days, not easy days: general strength on Dec 12, a full tempo session on Dec 19, speed endurance on Dec 26, a full Cardinal session on Jan 2 and a moderate sharpener on Jan 9. The plan still runs Friday Dec 11 to Sunday Jan 10, with Sunday rest protecting Monday.", "Wednesday Dec 9 is still marked done and Thursday Dec 10 missed because you were going home, with no doubling up to make it up. Saturday Dec 12 ramps in after travel and Saturday Jan 9 stays moderate three days after the timed test, so you return fresh on Sunday Jan 10."] },
  { version: "3.72.0", date: "2026-12-11", notes: ["Your whole plan for the break is now at the top of the Break tab: every day from Friday Dec 11 to Sunday Jan 10, built Coach Willy’s way — Cardinal hard days, Redbird easy days, lifts only on Tuesdays and Thursdays, easy Saturdays, Sunday rest — with a button on each day that opens the exact workout or lift card.", "Wednesday Dec 9 is marked done and Thursday Dec 10 is marked missed because you were going home. The plan does not double up a hard day to make Thursday up: the next lift day, Tuesday Dec 15, covers the main lifts, and the weeks recover, build, bring speed back and sharpen to a timed 60m and 150m test before you return."] },
  { version: "3.71.0", date: "2026-12-11", notes: ["Coach Willy’s Thanksgiving break program is now in the Break tab, organized his way: Cardinal hard days, Redbird easy days, and his four groups. The repeated Cardinal day is changed a little so you do not do the same session twice, and every change is labelled.", "Eight new sessions were made in Coach Willy’s style from his own Cardinal and Redbird pattern. They are labelled plainly as made in his style, not from the Thanksgiving sheet. Videos are real and checked where one fits; unclear drills stay honestly empty."] },
  { version: "3.70.0", date: "2026-12-10", notes: ["Break lifts move to Tuesdays and Thursdays only, and the Break tab gets a simpler layout — one clean view with the week, the day and what to do, in plain words. The event panels name both kinds in their count line, so you can see the workouts and the lifts at a glance.", "12 new lifts and 8 new non-running workouts — deadlift, pull-up, barbell row, kettlebell swing and farmers carry, plus wall drives, throwing drills, jump drills, hurdle wall drills, a home strength circuit and foam rolling. Every new card has a real, checked video, and each new workout has a day in the Weekly Plan."] },
  { version: "3.69.0", date: "2026-12-10", notes: ["Day-themed workouts across all five events — Monday acceleration from blocks and standing starts, a light Tuesday release drill after lifts, Wednesday tempo, Thursday technique and strides, and 14 new workouts in total. Every new workout has a real, checked video, and each one has a day in the Weekly Plan.", "Saturday is now an easy recovery day — easy tempo runs, an easy run and mobility, never a hard session — right after Friday's workout and before Sunday rest."] },
  { version: "3.68.0", date: "2026-12-10", notes: ["The whole app has a fresh, consistent look — every tab, the tab bar, the headers and the camera screen now share the same spacing, type and card style, still emerald on black. No workout, lift or plan content changed.", "The AI Analyzer now shows a Form Score for each analysis — the middle score of your measured frames, with the three scores underneath and the formula in plain words — plus Early, Middle and Late cards for each rep, a 'Work on this first' link that opens the exact drill card, form history in Progress, a Focus card with a 14-day retest nudge, a film guide, a small ask box that only answers from your own logs, and one-tap delete of analyzer data. The skeleton rig now says plainly when it is locked on you, and measures faster on phones that can take it."] },
  { version: "3.67.0", date: "2026-12-10", notes: ["Ten new workouts join the app, home first: core, jump rope, hip mobility, plyo, bodyweight strength, medicine-ball wall throws, ankle and foot strength, and hurdle mobility at home, plus standing long jump at the track. Every new workout has a real, checked video, and each one has a day in the Weekly Plan.", "The Progress tab has a new sets and reps calculator next to the plate calculator: pick a lift, type the weight on the bar, and it works out the weight as a percent of your best and how many sets and reps to do, from Prilepin's chart. If a lift has no best logged yet, it says so honestly instead of guessing."] },
  { version: "3.65.0", date: "2026-12-10", notes: ["Fifteen new workouts join the app, college levels first: recovery runs, easy runs with strides and drills, extensive tempo, short hill sprints, fartlek, medicine-ball throws, standing throws, pogo hops, and hurdle walkovers and wall drills. Every new workout has a real, checked video.", "The Weekly Plan now fills Thursday and Friday in every week: Thursday is a real training day in all 20 weeks, so there is no second rest day — Sunday is still rest. Friday keeps its lifts and adds one short workout after them. Thirteen workouts that were in no week are now in the plan too."] },
  { version: "3.64.0", date: "2026-12-10", notes: ["The Progress tab now shows a progress bar for each lift: the bar fills to your latest logged weight against your best (heaviest) weight, with both numbers written out in plain words. A lift with nothing logged yet shows an empty bar that says so honestly, and the bar fills in as soon as you log a set — no need to reload the page.", "The bar respects reduced motion: if your phone is set to reduce motion, the bar fills instantly instead of sliding."] },
  { version: "3.63.0", date: "2026-12-10", notes: ["Coach Willy's lifts are now in the Weekly Plan: in the Sprints and Jumps tabs, Tuesdays are Lift 1 and Thursdays are Lift 2, for D1, D2 and D3 — the same 14 lifts each day, with the coach's own sets and rest. Lift 3 and the Block 2 lifts are not in the plan yet, so those cards still say so honestly.", "The coach's lifts now have Year 1 and Year 2 tabs: Year 1 shows the First Year column, Year 2 shows the Sophomore, Junior and Senior column. The tabs sit right above the coach's lifts in each college panel, and jumping to a lift from the Plan tab or search opens the right year for it."] },
  { version: "3.62.0", date: "2026-12-09", notes: ["A new Break tab holds a 4-week training block for a break away from campus — 16 new workouts, one for each hard day, from easy tempo and hill starts in week 1 to a timed 60m and 150m test on the last Saturday. Lift days use lifts already in the app, with barbell loads capped at bar + 10s (65 lbs) or bar + 20s (85 lbs) — the plates you have.", "Every break workout says which day of the break it is on, which shoes to wear, and — where a time can be worked out — the target time from your own best in Times. The 300m tempo shows a target today (49.96 s per rep at 75%); the others say to log a best in Times first. No block starts, no wickets, no hurdle reps — the block says plainly what it cannot do."] },
  { version: "3.61.0", date: "2026-12-09", notes: ["Every lift card's 'No weights at home?' section now shows the bodyweight substitute on video — 62 of the 69 lifts have a verified video to watch, so you can see the substitute move before you do it. The video sits right under the 'At home:' line, in the same shape as the lift's own video, and when the substitute has two parts it shows one part and points to the other in the link line.", "The other 7 lifts have no verified video for the substitute — the coach's shorthand moves like Eagles and push-up centerfolds, where no video of the move exists — so those sections say 'No video for this move yet.' with no link, never a made-up one. No sets, reps, rest times or lift videos changed — only the new video under the 'At home:' line."] },
  { version: "3.60.0", date: "2026-12-09", notes: ["Coach Willy's Fall 2026 lifts are now in the app: 60 lift cards from your coach's Sprints-Jumps lifting program, in the Sprints and Jumps tabs for D1, D2 and D3, alongside the lifts already there. Both class years are in — First Year and Sophomore, Junior and Senior — with the coach's own sets, reps and rest, and a note on each card saying which of the coach's lifts it is.", "Every coach lift has a verified video to watch where one could be found — 29 of the 46 lifts — and the other 17 say so plainly with the slot left empty on purpose, never a made-up link. A few of the coach's words are unclear — like \"centerfolds\", \"w/ flex\" and \"each side\" on a two-footed jump — and those are kept as written on the card, not guessed. Coach lifts are not in the Weekly Plan, so each card says so honestly instead of inventing a day."] },
  { version: "3.59.0", date: "2026-12-09", notes: ["Every workout and lift card now says which day of the Weekly Plan it is on, right under the sets: 'Do this on Mondays.' for a card in the plan, and 'Not in the weekly plan — pick a day that fits.' for the 30 cards the plan does not use — a day is never invented. Lift cards get the same line, since lifts are plan days too.", "Every card now has a short warmup to do first, matched to the kind of work: sprint, lifting, easy run, hard run, throws, javelin, jumps, hurdles or drills. Each warmup is 4 to 6 short steps — an easy jog, leg swings, 30 seconds of high knees in place 3 times, then a few easy build-ups for the session itself. No sets, reps, rest times or videos changed — only the new lines on each card."] },
  { version: "3.58.0", date: "2026-12-09", notes: ["Every workout and lift card now has indoor and at-home alternatives. Easy runs, tempo runs, intervals, fartlek and hill repeats get a treadmill version at a 1% incline, at the pace on your Target line when there is one; fast work has no treadmill version and says so plainly — block starts, flying sprints, wicket runs, sprinting at 90% effort or more, hurdle reps, jump approaches and throws — with bike intervals for fitness instead. The bike version is only ever for fitness, and every lift gets a bodyweight substitute for the same sets and reps.", "Lift cards show only the home version, under 'No weights at home?', because a lift has no treadmill or bike version. No sets, reps, rest times or videos changed — only the new section on each card."] },
  { version: "3.57.0", date: "2026-12-09", notes: ["Every workout and lift card now says which shoes to wear, right under the sets: spikes for fast work on the track — block starts, flying sprints, wickets, speed-endurance reps, hurdle reps and jump approaches — trainers for everything else, like easy runs, tempo runs, drills and throws, and flat-soled shoes for heavy barbell lifts so you stay steady under the bar. Javelin is the one throws exception: its approach and throws are done in spikes. The workout words are simpler too: shorter sentences, one idea at a time, with jargon explained the first time it appears. No sets, reps, rest times or videos changed — only the wording around them."] },
  { version: "3.56.0", date: "2026-12-08", notes: ["Every timed workout now shows the pace to hit as well as the target time: each card shows the target time for each rep and the pace in seconds per 100 m, so you can check both on your own stopwatch. Cards that name a race pace — 5K pace, 10K pace, or 800 m pace — work the target out from your best for that race. Cards with no pace named, like 300 m repeats or threshold intervals, show your race pace for that distance instead, plainly labelled, with the note that reps run slower than race pace. The Times tab can now log 150 m, 1000 m, 1200 m, 2000 m, 5000 m, 10000 m and 200 m hurdles, so every card's prompt can be answered — the 150 m card finally has somewhere to log its best. Nothing is guessed: if you have no best for a distance, the card says so and points you to Times."] },
  { version: "3.55.0", date: "2026-12-08", notes: ["Timed workouts now show the time to hit: each sprint, distance and hurdles card with a distance and an effort % shows a Target line worked out from your own best in Times — your best time divided by the effort. If you have no best logged for that distance, the card says so plainly and points you to Times. Your 60m best (7.60 s, Dec 6 meet) and 300m best (37.47 s, your PR) are filled in to start; nothing else is guessed. No stopwatch — you keep using your own.", "A new Progress tab has a plate calculator and a lift log. Type a total weight and it tells you the plates on each side — including 10 lb and 20 lb plates. Type the plates and it tells you the total. Log any lift with its weight and the date, and the tab shows your first, latest and best for that lift, plus every session. Each lift card shows your best once you log it. Everything is saved only on your phone.", "The layouts are tidied up: each event tab's title and switches sit in one compact group, cards have the same spacing everywhere, and the phone margins are one size — nothing moved, nothing is cut off at 390 px."] },
  { version: "3.54.0", date: "2026-12-08", notes: ["On phones, search now lives behind a round button at the bottom right, above the tab bar — tap it and search opens full-screen, with the results filling the screen. The old bar sat at the very top, so you had to scroll all the way back up to use it.", "The search box is now 16 px on phones, so tapping it no longer zooms the page in — the old 15 px size tripped iOS zoom every time.", "The Web and Video shortcut buttons are hidden on phones while you type — they squeezed the search box narrow, and the same Google and YouTube buttons already show under your results. On a computer nothing changes: the search bar stays where it was, under the top bar."] },
  { version: "3.53.0", date: "2026-12-08", notes: ["Each event tab now has a Workouts / Lifts switch at the top: tap Lifts to see only that event's lifts, tap Workouts to see only the workouts — so lifts are easy to find at the gym.", "The switch works together with the HS / D1 / D2 / D3 level switch: the level picks which cards exist, and Workouts or Lifts picks which kind you see.", "Jumping to a workout or lift from the Plan tab or search now opens the right sub-tab too, so the card you tapped is always visible when you land on it."] },
  { version: "3.52.0", date: "2026-12-08", notes: ["The Weekly Plan tab sets your training by day, Monday to Sunday, for your event and level — tap any day to open the full workout or lift.", "Every day in the plan points at a workout or lift already in the app, with the same sets and rest as the card — nothing new or made up.", "Hard days come first, easy days sit around them, and Sunday is rest — the shape the Knowledge Library describes."] },
  { version: "3.51.0", date: "2026-12-08", notes: ["The skeleton rig now tells your left side from your right: left arm and leg draw in blue, right arm and leg in orange, so you can see which leg is which in a side view.", "The rig now shows your joint angles as it draws: hip and knee angles on both legs, and how far your trunk leans from upright — the same angles the AI feedback talks about.", "A small key in the corner of the camera view says which colour is left and which is right."] },
  { version: "3.50.0", date: "2026-12-07", notes: ["Wicket runs and A-skips: a new drill mode in the AI Analyzer. It measures trunk lean, foot strike, elbow angle, knee lift and step rhythm against published top-speed bands, with a per-step breakdown after the run. The app cannot see the wickets themselves, so it says so plainly — steps are measured, wickets are not. This is measurement plus rule-based feedback, not a trained neural network.", "Lifts in every event tab: 40 lifts (4 high-school and 4 college per event), each with sets, rest, coaching cues and a verified video. The college list is the same for D1, D2 and D3, because no source gives different lifts for the three divisions — the dose is set by your college coach.", "Search bar and Knowledge Library: 99 short reference entries in 11 groups — the events, lifts, drills, how training works, and a plain-words glossary — all searchable from the bar. The web button opens your query in the browser; the app never pretends to search the web itself.", "Simple language everywhere: all 97 workouts, all 40 lifts and the coaching cues are rewritten in short plain sentences, with jargon explained the first time it is used. Sets, reps and rest numbers are exactly as researched — only the wording got simpler.", "AI Photo now runs through the same analyzer as the live camera, so a photo and a live run get the same feedback. The \"Your form vs Pro form\" comparison uses your real photo landmarks against the research pro bands, with verified pro videos to watch: Jordan Anthony for sprints and Grant Holloway for hurdles.", "Times now shows your improvement per event — your first race against your latest and your best — and block-start videos can be saved on the phone, labelled and dated, so you can pick any two and compare before vs after. Videos stay on the device; nothing uploads."] },
  { version: "3.49.0", date: "2026-12-07", notes: ["All five event tabs now have college workouts: 60 new workouts across NCAA Division I, II and III — 4 per level in each event — with the same sets, rest, coaching cues and a video to watch as the high-school workouts.", "Four workouts have no video on purpose — no good verified video was found for them — so those slots say so plainly instead of linking to a video that does not match.", "Each college level carries a build-toward warning and the NCAA countable-hours rules: 4 hours a day and 20 hours a week in season for all three divisions, with at least 1 day off a week, and the out-of-season limits for each division.", "The colour theme is now emerald and black — emerald accents on black surfaces, replacing the red Redline theme."] },
  { version: "3.48.0", date: "2026-12-07", notes: ["The app has a cleaner, more consistent layout: the same spacing and panel style on every tab, and the bottom tab bar now scrolls sideways, so there is room for the new event tabs coming next without squeezing or cutting anything off.", "Two headings (on AI Photo and the coach panel) used a gradient text effect that could paint twice on some phones. They now use solid text, like the other headings fixed last time.", "The last slide-in animations — on tab switches and guide cards — are retired. Screens now appear straight away, with no flash or ghosting on load.", "Your 55 m, 60 m and 300 m events are covered in the sprint log with the right rules: 55 m and 60 m are indoor with no wind reading, and a 300 m hand time converts with +0.24 s.", "Five new event tabs — Sprints, Distance, Throws, Jumps and Hurdles — with 37 workouts between them. Each workout shows what it trains, the sets and rest, coaching cues, and a video to watch."] },
  { version: "3.47.0", date: "2026-12-06", notes: ["An evening result could land on tomorrow's date: the Times tab stamped new entries with the UTC date, so a log saved after 7pm in New York showed up as the next day. Dates now use your phone's own calendar date, so an evening log stays on the day you ran it.", "The water tracker showed '0 L of 3.0 L' before you ever entered a weight — a 3.0 L placeholder with nothing saying it was one. With no weight entered it now says that 3.0 L is a typical target, and your own target appears once you enter your weight.", "A joint the app called 'can't see' could still get a pointing marker: markers drew at visibility above 0.5 while the missing-joint check used 0.58, so a knee at 0.55 got a marker and a 'can't see knees' note on the same photo. Markers now use the same 0.58 bar as the missing check, so a joint is either marked or named as unseen — never both.", "A visual tidy-up: the old card-entrance animation is retired and leftover styles from older layouts are removed, so the app renders the same screens with less going on underneath. Nothing you tap works differently."] },
  { version: "3.46.0", date: "2026-12-06", notes: ["A shallow bend-over stretch right after a sit-up set used to read as a sit-up: bend forward just a little with straight legs and the app kept seeing a sit-up for the whole hold — and the deep check even counted the stretch as an extra rep. The app now checks whether you came up from lying flat and whether your hip is still on the floor, so a stretch after a set stops reading as a sit-up once you stand up, and no extra rep is counted. A real held curl still counts once, live and in the deep check — including a deep straight-leg curl held near the top."] },
  { version: "3.45.0", date: "2026-12-05", notes: ["Pausing on the way back down from a straight-leg sit-up used to lose the rep: hold still near the bottom, almost flat again, and the app stopped seeing a sit-up — so the counter forgot the rep even when you lay back down. The app now remembers you came up from lying flat and checks that your hip is still on the floor, so a pause on the way down — and the short way back to flat after it — keeps reading as a sit-up and the rep still counts, one per curl, live and in the deep check. Lying on an incline bench still doesn't read as a sit-up: your hip is up on the bench, not on the floor."] },
  { version: "3.44.0", date: "2026-12-04", notes: ["A straight-leg sit-up held at the top for a full 10 seconds used to lose the rep: the app could not tell a held curl from bending over to stretch, so it stopped seeing a sit-up about six seconds in — so the rep never counted, and the slow way back down didn't save it either. It now checks how high your hip is off the floor — a sit-up hip stays on the floor, a stretch hip stands up — so a long straight-leg hold at the top counts once, live and in the deep check, just like a bent-knee hold. Bending over to stretch after a set still stops reading as a sit-up once you stand up, and a seated forward fold can read as a sit-up for a few extra seconds — the label only, never an extra rep."] },
  { version: "3.43.0", date: "2026-12-03", notes: ["Holding a sit-up at the top for a full 10 seconds used to lose the rep: curl up, hold it the way a coach programs it, and the app stopped seeing a sit-up about six seconds in — so the rep never counted, and the slow way back down didn't save it either. A bent-knee hold now keeps reading as a sit-up for up to about thirteen seconds, so a long hold at the top counts once, live and in the deep check. A straight-leg hold still has the shorter window, and sitting upright to rest after a set can read as a sit-up for a few extra seconds — the label only, never an extra rep."] },
  { version: "3.42.0", date: "2026-12-02", notes: ["Pausing halfway up a straight-leg sit-up used to lose the rep: hold still mid-curl and the app stopped seeing a sit-up, so the counter forgot the rep even when you finished the curl and lay back down. The app now remembers you came up from lying flat, so a pause halfway up \u2014 or halfway back down \u2014 keeps reading as a sit-up and the rep still counts, one per curl. Bending over to stretch after a set still stops reading as a sit-up once you stand up first."] },
  { version: "3.41.0", date: "2026-12-01", notes: ["After a sit-up set, bending over to stretch (or pick something up) kept reading as 'Sit-up' for a few seconds — the app remembered the set and your bent-over hold looked like more core work. The app now checks that you are still in a sit-up shape (knees bent, or trunk still curled up) and that your trunk is still moving before calling it a sit-up, so the stretch stops reading as core work once it settles. A real sit-up is unaffected — a bent-knee hold halfway up still reads as a sit-up, and a straight-leg sit-up held at the top still counts, one rep per curl."] },
  { version: "3.40.0", date: "2026-11-30", notes: ["After a sit-up set, the app kept reading 'Sit-up' for about a second and a half while you stood up and swung your arms — the old window still held lying-flat frames, so the arm swings looked like more core work. The app now checks that you are still in a sit-up shape right now (knees bent, or trunk still reclined) before calling it a sit-up, so the label flips to arm swings as soon as you stand. A real sit-up is unaffected — bent knees carry the whole rep, and a straight-leg sit-up still counts, one rep per curl."] },
  { version: "3.39.0", date: "2026-11-29", notes: ["A crossed-arms sit-up used to get flagged as bad arm form: hands on opposite shoulders fold the elbows and cross the wrists, so the app scored the elbow shape near zero and sent sprint arm drills for a core rep that was fine. The app now recognizes the crossed-arms hold — the standard fitness-test form — and scores the rep on its trunk curl and knee bend instead, with no arm fault. Crossed wrists with open elbows, or folded elbows on their own sides, still flag as real faults."] },
  { version: "3.38.0", date: "2026-11-28", notes: ["A sit-up with a hold at the top used to vanish from the counter: curl up, hold it for a few seconds the way a coach programs it, and the app stopped seeing a sit-up halfway through the hold — so the rep never counted, and the deep check split it in two and counted two. A held curl now keeps reading as a sit-up for up to about six seconds at the top, so the rep counts once, live and in the deep check, with its deepest curl shown. A hold longer than that still loses the label until you lie back down.", "A fast sit-up could also slip past the counter: the app only started watching the rep halfway up the curl, so it measured the curl from there and a quick rep never reached the line. The counter now settles its lying-flat baseline while you are still before the curl, so a fast rep counts the same as a slow one."] },
  { version: "3.37.0", date: "2026-11-27", notes: ["One bad camera frame could still count a rep you never did: a single glitched reading — hips, bar or trunk jumping for one frame and straight back — started a rep and finished it, so a squat, press or sit-up set could show an extra rep. Every rep now needs two frames in a row to start and two to finish, so a lone glitch counts nothing and a real rep still counts exactly once — the counter and the deep check agree, because they use the same rule.", "The deep check now shows how deep each rep went: every squat rep names its deepest dip as a share of full depth, every bench rep its bar travel as a share of a full press, and every sit-up its deepest curl in degrees — so you can compare reps inside a set instead of guessing which one was shallow. And your session history now keeps the last 20 sessions instead of 5, with a trend strip of the last 10 best frames on the Last session card."] },
  { version: "3.36.0", date: "2026-11-23", notes: ["Your sit-ups used to read as bench presses: lying down with your hands travelling looked like a bench set to the camera, so a sit-up set got bench scores and bench reps instead of sit-up ones. Lying down with your trunk sweeping up and back down is now read as a sit-up, and a rep is one curl \u2014 up from flat and back down \u2014 so the counter ticks once per curl while you work.", "The deep check counts curls now, not sets: a set of eight sit-ups shows eight sit-up reps, each with its own score, and lying flat after your last curl is not counted as an extra rep. A shallow head-lift doesn't count, and a good curl can now be a Best frame, like a squat. Sit-ups score on Trunk curl, Elbow angle and Knee bend, and get core drill videos instead of bench ones."] },
  { version: "3.35.0", date: "2026-11-22", notes: ["Your squat sets used to count as one rep in the deep check: a set of eight squats showed as a single squat rep, while the counter on screen ticked eight — the two counts disagreed. The deep check now counts squats the same way the live counter does, one rep per dip down and back up, so a set of eight shows eight squat reps, each with its own score.", "The stand at the top after your last squat isn't counted as an extra rep, and a shallow half-squat still counts as one rep, like before, never zero. A squat you bail out of halfway down can't finish itself on your next set either."] },
  { version: "3.34.0", date: "2026-11-21", notes: ["Your bench press used to read as arm swings: still hips and moving hands looked like arm practice to the camera, so a bench set never counted a bench rep and got arm-swing scores and drill videos instead. Lying down with the bar travelling up and down is now read as a bench press, and a rep is one press \u2014 the bar dipping from lockout and coming back up \u2014 so the counter ticks once per press while you lift.", "The deep check counts presses now, not sets: a set of eight presses shows eight bench reps, each with its own score, and the hold after your last press is not counted as an extra rep. A pause between sets with the bar still counts as nothing, a shallow half-press doesn't count, and a good press can now be a Best frame, like a squat."] },
  { version: "3.33.0", date: "2026-11-20", notes: ["The live camera used to show only the skeleton on a black screen: the live view drew the rig but never the video of you underneath it, trusting the phone to show the camera picture behind the lines — and on your phone that picture stayed black even while the skeleton tracked you. The live view now paints the camera picture under the skeleton, using the same alignment as the lines, so you see yourself with the rig on you — before the pose even locks on, so you can get into frame. When the camera isn't ready yet it still draws just the lines, like before.", "Block starts now get a Set position photo in the deep check: the last still frame of you in the blocks before the drive \u2014 the exact frame the first-movement time is measured from \u2014 with the rig drawn on it and the video frame underneath, labelled with how long after that frame you first moved. A start with no still set shows no photo, never a neighbour's.", "Best and worst photos are no longer blurry quarter-size copies: they are captured at the video's own resolution (up to 1080p), keep the clip's own shape with no black bars, and have the rig drawn on top. The live fallback when the rig engine is missing paints the video frame under the bones too, so the rig is never floating on black in any view."] },
  { version: "3.32.0", date: "2026-11-20", notes: ["A clean sprint frame could come back with a squat fault it never had: the knee-tracking trip fired on every activity, so a front-view sprint with your knee a normal step ahead of your ankle was called ‘Knee tracking’ and the report sent you a squat drill for a run that scored 100. Knee tracking is now only called on squats, like squat depth and hinge back already are — a real squat with knees caving still gets called out. Real sprint faults still trip exactly as before."] },
  { version: "3.31.0", date: "2026-11-20", notes: ["Reviewing a block start or a run used to show a black video with only the skeleton rig: the deep check drew the skeleton but never the frame of you underneath it, the camera never saved a clip to watch back, and a kept clip replayed with no rig on it. The deep check now draws the frame of you under the skeleton, the camera records while it analyzes so your block start is there to rewatch after Stop, and the rig rides on you again while a kept clip plays. Block starts also get a first-movement time — how long after set you first moved, measured from the clip and only shown when the clip actually has a still set to measure from. A lone pose glitch can never invent a start, and it is movement onset, not a gun reaction."] },
  { version: "3.30.0", date: "2026-11-19", notes: ["Your bench, squat and hinge reps could come back with sprint faults they never had: the fault picker ran the running checks on every activity, so a bench press with your feet planted ahead of your knees was called ‘Overstriding’, and the top of a squat or hinge — knees straight, thighs parallel, the correct shape — was called ‘Foot recovery’ or ‘Thigh separation’, and the report sent you sprint drills for a lift that was fine. Overstriding, foot recovery and thigh separation are now only called on running — sprints, drills and block starts — so a lift rep names its own fault (squat depth, hinge back, knee tracking) or no fault at all. Real sprint faults still trip exactly as before."] },
  { version: "3.29.0", date: "2026-11-18", notes: ["Your sprint stride rate could read almost twice as fast as you were actually running — or vanish entirely — on a front-view clip: when thigh separation could not be counted, the fallback counted steps from the front knee, but the front knee is whichever knee is more bent at the moment, so it peaks once per step instead of once per stride cycle. A 4 steps-per-second sprint read ~7.9, and a 4.5 steps-per-second sprint read nothing at all. Each frame now also keeps the near leg's own knee angle, and the fallback counts stride cycles from that one leg, so a 4 steps/s sprint reads ~4.0 and a 4.5 steps/s sprint reads ~4.5. The thigh-separation count and the front-knee number in the report are unchanged."] },
  { version: "3.28.0", date: "2026-11-17", notes: ["Bench-press scores used to show an ‘Elbow symmetry’ measurement that was never actually measured: the video analyzer only kept one averaged elbow angle, so symmetry was always blank and a bench score came from two measurements instead of three. Each elbow is now measured on its own when both arms are visible, so a lopsided press scores lower on symmetry and an even press scores full marks. When an arm can’t be seen clearly, symmetry stays blank rather than guessed."] },
  { version: "3.27.0", date: "2026-11-16", notes: ["A squat could be misread as a drill: the classifier counted every up-and-down change in your hip height, so one pose misread invented two of them — one into the glitch, one back out — and a squat that already had two real direction changes crossed the line into ‘drill’, so the squat counter never ran and the rep was lost. Direction changes are now counted on a smoothed hip-height line (a 3-point median), so a lone bad frame can’t invent one. A real A-skip bounce still reads as a drill, on uploads and on the live camera."] },
  { version: "3.26.0", date: "2026-11-15", notes: ["The replay used to slow down at the single lowest-scoring frame of your clip — so one pose misread, a lone bad frame between good ones, became ‘the moment that scored lowest’ and the clip slowed to quarter speed there, even though the report and the clip markers showed no fault at all. The replay now slows at the same held worst moment the markers flag: a low score has to last at least two frames to count, and a clip with no real worst moment doesn’t slow down at an ordinary frame."] },
  { version: "3.25.0", date: "2026-11-14", notes: ["Slow squats now count: the live squat counter used to measure your dip against the oldest frame in a 2-second window, so the baseline slid down with you — a slow 3–4 second descent never counted as a rep at all, and a long hold at the bottom counted the rep while you were still down there and zeroed the Depth score. The counter now measures against your held standing height, tracked only while you are standing, so a slow descent counts on the way back up and a hold at the bottom counts only when you stand. One glitched frame still can't move the baseline."] },
  { version: "3.24.0", date: "2026-11-13", notes: ["The Worst frame in the deep check and in AI Photo now names the fault that made it the worst — for example “Sprint rep · ~38% · Overstriding / reaching at touchdown” — instead of only showing the activity and score. The fault is the one that frame itself tripped, worded the same as the Fixes list. When a low frame tripped no named fault, it still shows no fault rather than guessing one."] },
  { version: "3.23.0", date: "2026-11-12", notes: ["The deep check after a sprint now counts your stride rate — steps per second, counted from the thigh and knee angles in your own clip and labeled 'measured'. It only shows when the clip had enough pose samples to count honestly (uploads slowed down for measuring); the live camera runs too slow to count steps, so it stays silent there instead of guessing. One glitched frame can't invent a step, and when the far leg is hidden on a side view the near leg's stride cycle carries the count instead."] },
  { version: "3.22.0", date: "2026-11-11", notes: ["The motion check and the block-start set check no longer move on a single glitched frame — both are now sustained ranges, confirmed by at least two frames, like the rest of the classic engine's numbers already are. One frame misreading a hip wide used to unlock the analyzer on a still clip and to throw out a valid block start whose set was still. A real run moves the hips on every frame and a real set holds still on every frame, so both still read true."] },
  { version: "3.21.0", date: "2026-11-10", notes: ["The squat/drill check no longer moves on a single glitched frame — the hip-height number is now a sustained range, confirmed by at least two frames, like the rest of the classifier numbers already are. One frame misreading the hip low used to report a still clip as a squat. A real squat or drill dips the hips on every rep, so it still reads as one."] },
  { version: "3.20.0", date: "2026-11-09", notes: ["The arm-swing leg test no longer moves on a single glitched frame — the thigh-separation number is now a sustained range, confirmed by at least two frames, like the rest of the two-camera numbers already are. One frame misreading a knee wide used to report a real arm-swing drill as a sprint with a 100 arm-travel score. A real sprint swings the thighs wide on every stride, so it still reads as a sprint."] },
  { version: "3.19.0", date: "2026-11-08", notes: ["Arm travel no longer moves on a single glitched frame — the arm-swing number is now a sustained range, confirmed by at least two frames, like the rest of the sprint numbers already are. One frame misreading a wrist used to report a big arm swing and score 100 on arm rhythm, hiding arms that never swung, and could even read a still clip as an arm-swing drill. A real swing held across frames still scores the same."] },
  { version: "3.18.0", date: "2026-11-07", notes: ["Two-camera block starts and arm swings no longer move on a single glitched frame — the hand-separation number and the arm-swing back-drive number are now sustained peaks, confirmed by at least two frames, like the rest of the block-start numbers already are. One misread wrist used to report full hand separation in a block start and a full back drive in an arm swing, hiding hands that weren't separating or driving. A real separation or drive held across frames still scores the same."] },
  { version: "3.17.0", date: "2026-11-06", notes: ["Sprint thigh position no longer moves on a single glitched frame — the thigh number is now a sustained minimum, confirmed by at least two frames, like the block-start numbers already are. One frame misreading a knee too far forward used to score 100 on thigh position and hide a real fault; a real thigh drive held across frames still scores the same. The two-camera sprint summary got the same fix, and two values the dual engine computed but never read are gone."] },
  { version: "3.16.0", date: "2026-11-05", notes: ["Block-start scores no longer move on a single glitched frame — the projection (lean) and hand-separation numbers are now sustained peaks, confirmed by at least two frames, like the rear-leg extension and the best/worst frame callouts already are. One wobbly lean frame used to tank the projection score and point at 'folded hips' for a start that was fine; one misread wrist used to report full hand separation and hide weak arms. A real fault held across frames still scores the same."] },
  { version: "3.15.0", date: "2026-11-04", notes: ["Best frames now have to be held, not glitched — the mirror of yesterday's worst-frame fix. The report's top Best frame and the frame sent to AI Photo used to come from the single highest-scoring frame, so one pose misread could show you a 'perfect' rep you never actually held. A high frame only counts once the next frame is high too, and the clip and two-camera 'Looks good here' moments now pick the best held frame instead of a lone spike, so the rep you're told to copy is one you really held."] },
  { version: "3.14.0", date: "2026-11-03", notes: ["Worst-frame callouts now have to be held, not glitched — the report's Worst frame photo and the clip's 'Needs work' jump point used to come from the single lowest-scoring frame, so one pose misread could send you to fix a fault that never happened. A low frame only counts once the next frame is low too, and a lone dip with good frames around it is skipped, so the fault you get sent to fix is one you actually held."] },
  { version: "3.13.0", date: "2026-11-02", notes: ["NEW Times tab: log your meets and time trials and the app works out your PR, season best and wind-aided best for each event (55 m to 1600 m, hurdles, long, triple and high jump). Tailwinds above +2.0 m/s are kept as wind-aided and never count as a PR; hand times are converted to FAT (+0.24 s under 400 m, +0.14 s at 400 m and up) so a stopwatch time can't fake a PR. Includes a progression chart (higher = better), a goal tracker that shows the gap in seconds and percent, 200 m / 400 m split targets, and CSV export.", "Fixed phones: every screen was about 55 px wider than the screen, so text and cards were cut off on the right edge. The layout now fits the phone width exactly."]},
  { version: "3.12.0", date: "2026-11-02", notes: ["The main analyzer's facing is now remembered across the clip, like the two-camera fix yesterday — the old code read the nose every frame with no visibility check (a lost nose's guessed position set the direction) and fell back to where you stood in the frame, so a leftward athlete on the left half of the frame could read with a flipped shin reach and a real overstride looking clean. A visible nose still sets the direction; while it is lost, the last confirmed direction holds, and if no nose was ever seen, the direction you actually travelled is used. The memory resets for every clip, so one clip's direction never leaks into the next."] },
  { version: "3.11.0", date: "2026-11-01", notes: ["Two-camera facing is now remembered across the clip instead of re-decided every frame — a head-down block start loses the nose a lot, and the old per-frame default (+1 whenever the nose was lost) could flip a whole leftward clip's shin reach and thigh readings. A visible nose still sets the direction; while it is lost, the last confirmed direction holds, and if no nose was ever seen, the direction you actually travelled is used. The memory resets for every clip, so one clip's direction never leaks into the next."] },
  { version: "3.10.0", date: "2026-10-31", notes: ["Two-camera block starts now use sustained peaks, not one-frame maxes — the single-camera engine fixed this in v3.8.0/v3.9.0 but the two-camera port still took the max, so one glitched frame could inflate the reported rear-leg extension or tank the projection score and crown the wrong headline fix. A real extension or lean held across frames still reports; one wobbly frame no longer moves the number."] },
  { version: "3.9.0", date: "2026-10-30", notes: ["Sprint asymmetry now uses a sustained peak, not a one-frame max — one glitched frame with a leg reading straight used to invent an asymmetry callout and send you to single-leg work on the wrong side. A real left/right gap held across frames still reports, with the lagging leg named."] },
  { version: "3.8.0", date: "2026-10-29", notes: ["Block-start rear extension is now a sustained peak, not a one-frame max — a clearance that only reached about 149° used to report 177° because a single camera frame glitched straight. The reported extension now has to show up on at least two frames, so one wobbly frame can't inflate the number you tune your drive with; a full extension held through clearance still reports near-straight."] },
  { version: "3.7.0", date: "2026-10-28", notes: ["Block-start facing no longer comes from a single frame — it is now the majority of your first six still set frames, falling back to the direction you actually ran when the nose is hidden for the whole set. A leftward start whose first set frame lost the nose used to report the front and rear knees swapped (front 126° / rear 90°) with a false front-knee cue; the set numbers now stay true even when the nose flickers."] },
  { version: "3.6.0", date: "2026-10-27", notes: ["Block-start set angles are now read from the median of your first six still set frames instead of a single frame — one jittery camera frame used to move the reported rear knee from 126° to 142° and could even throw out a good rep. The numbers you tune your blocks with now stay steady even when one frame wobbles."] },
  { version: "3.5.0", date: "2026-10-26", notes: ["Block-start rear extension really is clearance-only now — v3.4.0's fix read its set baseline before it was computed, so it silently measured the whole window and a rear leg straightened while settling in the set (~177°) still leaked in as your clearance extension. The baseline is computed first now, so the reported extension is the peak you actually reached after your hips left the set position."] },
  { version: "3.4.0", date: "2026-10-25", notes: ["Block-start rear extension is now measured from the moment your hips leave the set position — a long set hold used to make the app report your set angle (~126°) as your clearance extension even when you fully extended. The reported extension is now the real peak you reached through clearance."] },
  { version: "3.3.0", date: "2026-10-24", notes: ["Block starts now show the measured set angles under the scores: front knee, rear knee, and the longest rear-leg extension through clearance — the actual numbers that tune a block setup (front near 90°, rear 120–135°), measured from your clip, never estimated. Sprint mode shows no set line, because no set position exists there."] },
  { version: "3.2.0", date: "2026-10-22", notes: ["Fix pass from a real phone test: text no longer doubles or ghosts on screen, and the same results no longer stack two and three times — after a session, the card under your results shows your PREVIOUS session, not the same one again.", "Uploaded clips are analyzed as clips now: the banner says “Analyzing clip…” (no more “Recording… hold up 2 fingers”), and AI moments carry real timestamps from your video — tap one and the replay jumps to that second.", "Steadier eyes: the activity label has to hold for a beat before it can change, and once your clip is a start or sprint, squat and deadlift labels can't sneak in — no more “one fix: hinge angle” in the middle of a block start.", "One rep count everywhere: your summary, the deep check and your saved sessions all count from the same checked list, so they can't disagree — and short blips no longer turn into fake reps. Scores and angles are also kept in their real ranges (no more -50% or -174°).", "Photo labels fixed — the big one: labels on your worst frame and AI Photo now sit in one neat column at the edge of the picture with lines pointing to each joint, so they never pile on top of each other or get cut off.", "Your clip fills its frame: the preview now takes your video's own shape and the skeleton rides on you at full size, instead of a tiny figure lost in a black box."] },
  { version: "3.1.0", date: "2026-10-22", notes: ["Real-video fix pass, tested on an actual block-start clip: side-view starts now measure. The camera sees your near leg clearly and your far leg barely — the analyzer used to demand both, so a clean side-on start scored nothing at all. It now measures the leg it can see and says so.", "Subject lock: the analysis stays on YOUR athlete. Someone crossing in the background — or the camera 'finding' a person in the scenery after you leave the frame — is set aside, not measured.", "Clean endings: when you run out of frame, the start still counts, and the report says when you left (\"left the frame at ~4.2s\") and how much of the clip was really measured.", "Starts register both ways now — driving out to the left counts the same as to the right — and the push out of the blocks is read as part of the start instead of being split into fake squat and hinge reps.", "Every deep check now ends with an analysis-quality line: frames measured, frames set aside, and a camera tip when the yield was low."] },
  { version: "3.0.0", date: "2026-10-21", notes: [
    "Photo check fixed: markers now land on the right body part — front knee means your actual front leg, on either side. Photos where one side is hidden still get measured instead of a dead end, a joint that isn't clear is named instead of marked at a guessed spot, and picking a second photo while the first analyzes queues it instead of losing it.",
    "AI double-checked ✓: after every analysis, a second stricter pass re-measures your reps. When the two passes agree, you see the check mark. When they don't, the app says “too close to call” and asks for a side-on retake instead of presenting a fix it isn't sure about.",
    "Auto slow-mo: when part of a rep moves too fast to track, clip analysis slows that stretch to quarter speed while it measures, and replay slows down on its own at fast parts and at your lowest-scoring moment — with the reason on screen.",
    "Smoother skeleton: the rig now uses the pose model's own landmark smoothing plus eased motion, tapered bones, and joints that fade when the camera loses them — no more popping, snapping, or a joint sitting in the wrong place.",
    "Honest frame rate: the “Rig drawing / pose” line reports real measured rates and drops when tracking stalls — it used to freeze at its last value and claim poses were still landing.",
    "Fixes are ranked by how far off they measured, not just how often they happened — the biggest problem comes first. Deep-check skeleton pictures now match your frame's real shape instead of stretching."
  ]},
  { version: "2.9.0", date: "2026-10-21", notes: [
    "Honest scores, always: three drill scores (squat, hinge, bench) used to include a placeholder perfect mark that was never measured. Every number in your score now comes from your actual movement — and a metric the camera can't judge from your angle is left out of the score, not filled in.",
    "New: Last session card on the AI Analyzer tab — your latest session (reps, best frame score, top fix) is saved on this device and shown next time you open the app, with how your best score compares to the session before it.",
    "The 'Reviewing your reps' progress bar actually fills now, with a percentage — it used to sit empty while the text counted frames.",
    "Slow review for uploaded clips now goes down to 0.1x, matching the two-camera replay — frame-level inspection of the exact moment a fault lands.",
    "Reduced-motion friendly: if your phone is set to reduce motion, the form-vs-pro demo holds a still frame instead of looping, and results appear without the scroll jump.",
    "Small fixes: the nutrition water reset no longer flashes the wrong daily target, and if the analyzer can't start it now says so instead of sitting silent."
  ]},
  { version: "2.8.2", date: "2026-10-19", notes: [
    "Fixed stuck NEW badges: the notification object was being overwritten, breaking badge-clearing when tabs open — badges now clear properly.",
    "Notification system audit: device notifications, permission flow, and badges all verified working."
  ]},
  { version: "2.8.1", date: "2026-10-19", notes: [
    "Runway animation reliability: the Your-form-vs-Pro-form runner no longer freezes — the frame loop now survives bad frames (a throw can't kill it), recovers automatically from iOS WebGL context loss by falling back to 2D, and resumes after background tabs. Play always revives the animation."
  ]},
  { version: "2.8.0", date: "2026-10-19", notes: [
    "REDLINE rework: motorsport-telemetry look — carbon black base with a subtle carbon weave, racing red + optic white accents, condensed tabular numerals, thin red timing-line dividers.",
    "True fullscreen on mobile: edge-to-edge display, safe-area-aware header and tab bar, full-bleed camera at 390px."
  ]},
  { version: "2.7.0", date: "2026-10-19", notes: [
    "NEW: Solo vs Two-cameras mode picker at the top of the AI Analyzer tab — solo records and analyzes on one phone (default), two cameras connects both sides of the body. Choice is remembered.",
    "NEW: 🔁 Double-check button on solo results — re-runs the AI on your rep and reports whether both passes agree.",
    "Coaching panel bug fixes: the \"Can't see\" row no longer doubles its label, and Good / One fix / Form score / Can't see reset when the camera turns off or a new recording starts."
  ]},
  { version: "2.6.0", date: "2026-10-19", notes: [
    "Clip reliability: replay hardening — stale clip URLs are revoked before new ones load, preload=metadata on replay videos, and sync listeners can no longer stack up across recordings.",
    "iOS analysis fix: the pose-sampling video is now attached to the page (hidden) during analysis — iOS Safari refused to decode detached videos, which made clips score \"unavailable\".",
    "NEW Double-check: re-runs the AI analysis on your saved clip and tells you whether both checks agree or disagree, so you know when to trust the number or retake.",
    "Slow motion upgrade: new 0.1x ultra-slow replay speed for frame-level inspection (both clips follow the speed)."
  ]},
  { version: "2.5.0", date: "2026-10-19", notes: [
    "Volt Rework — deeper athletic redesign: layered stadium-night background glows, tiered panel/card hierarchy with top-light and depth, bolder bottom tab bar (real volt pill on active), gradient action buttons with hover sheen, polished inputs with volt focus glow, gradient score ring, kicker-accented section titles.",
    "Tighter mobile fit: full-width camera actions, bolder 62px tab targets, snap-scrolling mode picker, 100% join-code input, zero horizontal scroll. Every feature works exactly as before."
  ]},
  { version: "2.4.1", date: "2026-10-19", notes: [
    "Rest day fix: the Meal timing section now shows rest-day guidance (morning protein, regular meals, bedtime protein) instead of pre/post-workout timing when Rest day is selected."
  ]},
  { version: '2.4.0', date: '2026-10-19', notes: [
    'New Nutrition tab: daily protein, carb, and water targets computed from your body weight (training vs rest day), pre/post-workout meal timing, dorm-friendly meal ideas (dining hall, microwave, no-cook), and a hydration tracker that resets daily \u2014 all on-device.',
    'Full UI refresh: richer cards with depth, gradient action buttons, a sharper bottom tab bar and sidebar, smoother transitions, and refined typography across every screen. Every feature works exactly as before.'
  ]},
  { version: '2.3.3', date: '2026-10-19', notes: [
    'Mobile layout pass at phone width: no sideways scrolling \u2014 camera tiles, controls, and results stack and fit. Every tap target is thumb-size (44px+) including the small two-camera, photo, and replay buttons and all dropdowns.',
    'Styled the pieces that had no styles before (replay speed row, rig-smoothness picker, AI-moment marker rows), and fixed callout bubbles and text that were using missing theme variables (white text on a light bubble).'
  ]},
  { version: '2.3.1', date: '2026-10-19', notes: [
    'Update reliability fix: tapping Update can no longer leave you stuck on the old version. App files now carry a version tag so an update always loads fresh files instead of stale cached ones, and the update notice stays up until the new version is confirmed running.'
  ]},
  { version: '2.3.2', date: '2026-10-19', notes: [
    'Version numbers are now written by the app itself at startup, so the footer and What\u2019s New can never show a stale version after an update. Asset version tags bumped with the release so new builds always load fresh files.'
  ]},
  { version: '2.3.0', date: '2026-10-18', notes: [
    'Rig smoothness picker: choose 120 fps or 60 fps for the skeleton rig redraw (AI Analyzer controls, and next to the two-camera fps line). This controls redraw smoothness only \u2014 pose detection still runs at your device\'s speed (usually 15\u201330/sec), so 120 means a smoother glide, not faster detection. Your choice is remembered.',
    'Fixed: tapping \'Send best frame to AI Photo\' by hand and then letting the auto-send run delivered the same frame to AI Photo twice. The frame is now marked sent the moment it lands, and a failed grab still retries on the next analysis.',
    'The rig draw loop now skips frames cleanly at the 60 fps setting \u2014 interpolation runs on wall-clock time, so the rig never jumps when frames are skipped.'
  ]},
  { version: '2.2.0', date: '2026-10-17', notes: [
    'Two cameras: no more clip-length cap and no more auto-stop. Recording runs until you tap Stop video, hold 2 fingers, turn a camera off, or disconnect. The old 10-second cap and the \'you left the frame\' auto-stop are gone.',
    'Two cameras: Stop now really stops BOTH cameras. The host sends Stop again if the second camera doesn\'t answer, sends a heartbeat while recording, and a closing connection stops a running recording — the second camera no longer keeps rolling after you ended the video on the main.',
    'Arm swings are now a real activity: the camera scores your arm action (elbow angle, hands on your own side, hand height) instead of reading arm practice as rest with no reps. A clip where the camera can\'t see your full body now says \'Couldn\'t score\' instead of 0%.',
    'Your recording\'s best frame now goes to AI Photo on its own — with markers and You vs Pro — and the two-camera replay has a \'Send best frame to AI Photo\' button.',
    'Scans tell you when they\'re done: \'Analysis complete\' speaks out loud, and the new \'Notify me when scans finish\' button can send a device notification too (tap it once to allow).',
    'Replay now has slow motion (0.25× / 0.5× / 1×) plus AI moments — tap a red \'Needs work\' or green \'Looks good\' marker to jump both clips to that moment. Uploaded clips keep playing after analysis with their own moments.',
    'The rig is smooth now: it glides between camera frames at your screen\'s refresh rate (up to 120 fps) instead of jumping, with a live \'Rig drawing ~X fps · pose ~Y/sec\' line. It also clears itself if the feed freezes or goes black, and hands no longer draw alone on a face close-up (that was the tangled knot).'
  ]},
  { version: '2.1.9', date: '2026-10-17', notes: [
    'Two cameras: ONLY the main camera (Camera 1) starts and stops recording now. Camera 2 never starts or stops — its hand signs used to cancel Camera 1’s hold, because the other hand hanging at your side reads as a different sign and reset the hold before it could fire. Hold 1 finger up to Camera 1 to start, 2 fingers to stop. The Camera 2 screen says the main camera controls recording.',
    'The rig is no longer throttled in two-camera mode: the old step-down cut each camera to about 2 fresh poses per second on slower phones, which read as a laggy rig. Inference now runs at full rate on both cameras, and “smooth mode” is gone — a rig that draws just says it’s on.',
    'Voice now speaks on iPhone: turning Voice coaching on says “Voice coaching on” out loud, which proves voice works and unlocks the phone’s speech audio. The old code cancelled speech right before speaking, which iOS silently swallowed, so the start/stop announcements never sounded.',
    'The “Waiting for Camera 2…” line now disappears the moment Camera 2 connects, instead of sitting there under a live Camera 2 feed.'
  ]},
  { version: '2.1.8', date: '2026-10-17', notes: [
    'Camera starts OFF. Opening the app or the AI Analyzer tab never starts the camera or asks for permission — the preview shows “Camera off — turn it on to start” until you tap “Camera: on”. Stopping a recording turns the camera off too, and the button tells the truth.',
    'Black preview fixed at the real broken step: the video used to be told to play while its panel was still hidden, and that failed play was silently swallowed, so the preview stayed black forever under a “Watching” line. Play now retries once the panel is visible, and if the preview is still black 2 seconds later the status line says so and tells you to toggle the camera off and on.',
    'Hand signs work on the hand alone: ANY extended finger counts (thumb or any finger — the count comes from finger joints, tip vs middle joint), 1 finger starts recording, 2 fingers stop, same rule for both, on either camera. The face is no longer required — a hand held up with your face turned or out of frame still fires.',
    'The body rig only draws when a real body is detected: at least one shoulder AND at least one hip must be actually seen, on top of the existing 6-visible-joint rule. When the body leaves the frame, the rig vanishes with it instead of hanging on guessed points.',
    'The rig is in sync with your body now: it snaps to the latest landmarks every frame — no interpolation glide, no grace delay, no model smoothing. It still maps through the video\'s real on-screen shape, so it sits on you, not beside you.'
  ]},
  { version: '2.1.7', date: '2026-10-17', notes: [
    'The rig only draws joints the camera actually sees. A joint that is hidden, behind you, or out of frame gets no dot and no line — no more head blob on your back, no more tangled knot on close-ups. If too few joints are visible, that feed draws nothing instead of garbage.',
    'Face is now one small head marker instead of a blob of face dots. Hands are small dots with thin lines, and the finger skeleton only shows when a hand is confidently detected — no more spiderwebs.',
    'Status lines now tell the truth: “Skeleton on” shows only when the rig is really drawing on that camera, and it names the camera (“Skeleton on — rig follows you on Camera 1.”). “Skeleton couldn’t load” only shows when no rig is drawing. Hand signs name the camera that sees them (“Camera 1: I see your hand…”).',
    'Hand signs really work from BOTH cameras now — whichever camera sees your hand drives start/stop. A new finger count must hold for 2 frames before it counts, and one dropped frame no longer resets your ~1 second hold.',
    'Hands are read on a bigger picture (640px instead of 320px), so a hand at arm\'s length is actually seen — that was why the app said “No hand seen” while a hand was plainly up.',
    'The rig sits ON you now: it maps through the video\'s real on-screen shape instead of guessing, and the full camera frame is shown (no more cropping the body off). Unseen joints get a short grace before they disappear, so the rig stays steady instead of popping.'
  ]},
  { version: '2.1.6', date: '2026-10-17', notes: [
    'Two cameras: the skeleton rig now draws on BOTH cameras — Camera 1 AND Camera 2 — live whenever the camera is on. The rig now shows your full body plus every finger joint on both hands.',
    'Hand signs now work in two-camera mode: hold up 1 finger to start or 2 fingers to stop on EITHER camera — whichever camera sees your hand.',
    'The skeleton rig is now smooth, not jumpy: it glides between camera frames, and if your device gets slow it drops to a lighter mode on its own instead of lagging the preview.',
    'No more silent failures: a status line under the two-camera views says what the camera actually sees — no hand, face not visible, I see your hand — and if the skeleton cannot load it says so and tells you to check your connection and reload.',
    'In two-camera mode, starting and stopping now speak “Recording has started.” and “Recording has ended.” on both devices, even with voice coaching off.'
  ]},
  { version: '2.1.5', date: '2026-10-17', notes: [
    'Camera works on PC too — if there is no back camera, the app just uses whatever camera is there. If the camera does not start, it tells you exactly why (in use, permission off, no camera, or needs the secure link).',
    'Two cameras: the live views are now plainly labeled Camera 1 and Camera 2. You can see skeleton lines on you in the Camera 2 video.',
    'Every camera can now switch: tap Switch camera to move between the front camera, the back camera, and any webcam on that device. Each camera can also be turned off and back on.',
    'Two-camera join is one straight flow: open Two cameras, tap Join as second camera, type the code, tap Join — that camera turns on and connects.',
    'Recording never records a black feed: if a camera is off, recording waits until it is back on.',
    'Guide tab is simpler and easier to read: bigger text, more space, one fix per card. Same 40 entries — presentation only.',
    'Your form vs Pro form is now a 3D-style side-by-side comparison — cartoon runners, not your real video, not motion capture. New view toggle: AI picks (the AI picks a view by a plain rule on your top fix and says why), You vs Pro, or Just me (your form alone, bigger).',
    'AI Photo results now draw circles, lines, and short labels right on your best and worst photos — green for what looks good, yellow for needs work, red for the top fix. Tap a circle to see its cue and drill. A toggle hides the markings to see the clean photo. A joint that cannot be seen clearly in a photo is never marked.',
    'Uploaded clips now get the full analysis — same pose and skeleton analysis, deep check, per-rep breakdown, and best/worst photos as a live recording, with results in AI Photo and Guide.'
  ]},
  { version: '2.1.4', date: '2026-10-17', notes: [
    'Update notice shows once per update (what changed), then never again until the next update — works on PC and phone.',
    'Removed activity pickers — the AI auto-detects what you are doing (sprint, drill, squat, and more). One Block Starts toggle: turn it on for block starts, off for everything else.',
    'Works on PC and phone: same tabs, same controls, same one-time update notice on both.'
  ]},
  { version: '2.1.3', date: '2026-10-17', notes: [
    'Three tabs now: AI Analyzer, AI Photo, Guide. The Side View tab is gone — its side-view tip lives in the AI Analyzer.',
    'When an analysis finishes, AI Photo and Guide get a red “New” badge, and the AI Analyzer shows an “Analysis done” note. Opening a tab clears its badge.',
    'Guide now shows “Your latest fix” from the run you just finished, at the top.',
    'AI Photo is connected to the AI Analyzer: latest run (reps, top fixes, best/worst frames), pointing markers on photos (green checks / red fix mark), and “What looks good” + “Work on” lists in plain words.',
    'Your form vs Pro form — watch the run: a 2D animated demo on a runway in AI Photo. Your character runs with your measured angles, the pro with ideal angles, callout shows your actual top fix. 2D drawing — not real 3D, not your real video. Play / Pause / Replay included.',
    'Knowledge base grown from 26 to 40 entries: finish & lean, sprint hurdles, 400m hurdles, 4×100m, 4×400m, pole vault basics, safe jump landings, shot put glide + rotation, hammer basics, javelin approach, 800m, 1500m / mile, 5000m.'
  ]},
  { version: '2.1.2', date: '2026-10-17', notes: [
    'Rep check merged into AI Analyzer: the separate block is gone. One pick sets both the live coaching and the rep check. One camera, one Start / Stop flow, one score + one fix.',
    'Live skeleton on the camera: a flat 2D drawing on top of the preview while you record — problem joint in red, good joints in green. Never fake 3D.',
    'Recording, plainly named: “Start recording”, “Recording…”, 1 finger starts recording + analyzing, 2 fingers stop it. Buttons do exactly what the hand signs do.',
    'Voice says “Recording has started” and “Recording has ended” when recording starts and stops — with the hand signs or the buttons — even when voice coaching is off.',
    'Upload a clip lives inside the AI Analyzer now (one option, same analysis), plus slow review and switch camera in the same controls.'
  ]},
  { version: '2.1.1', date: '2026-10-17', notes: [
    'One AI Analyzer screen: the old Analyze tab and the two-camera tab are gone — live coaching, two cameras, photo check, and your results all live here now. Nothing was removed.',
    'Hands-free gestures: look at the camera and hold up 1 finger to start coaching, 2 fingers to stop. Hold about 1 second. Buttons always work too.',
    'Deep check after every workout: after you stop, the app re-reads the full clip and gives a per-rep breakdown, best + worst frames, and measurements it can actually support — estimates are labeled, and it never invents a speed or a distance.',
    'Videos to watch: after the deep check, 1–2 videos matched to your top fix, from the videos already in the app.',
    'Skeleton drawings in your results: a flat 2D drawing from the camera (never fake 3D) on the best and worst frames, with the joint to fix in red. Tap a red joint to see its fix.',
    'Simpler words everywhere: buttons say what they do, errors say what happened and what to tap next.'
  ]},
  { version: '2.1.0', date: '2026-10-17', notes: [
    'Dual-Angle two-camera analysis: connect an iPad as a second camera with a 6-character code, synced recording + auto-stop + synced replay + combined verdict (two 2D views, never fake 3D).',
    'Photo access asks once: Camera / Photo Library preference is remembered, the picker only opens on your tap, and a cancelled pick shows a retry line instead of re-prompting.',
    'Update system: visible version, What\u2019s New panel, Check for updates, and an update banner that fires only on real version bumps.'
  ]},
  { version: '2.0.0', date: '2026-10-11', notes: [
    'Private rebuild: no-voice on-screen coaching, smooth UI, two-photo GOOD/FIX analyzer, side-view mode, cue memory, partial-body coaching, fix videos.'
  ]}
];
function $(id){ return document.getElementById(id); }
function showEl(el, on){ if(el) el.hidden = !on; }
function cmpVersion(a, b){
  var pa = String(a).split('.').map(function(x){ return parseInt(x, 10) || 0; });
  var pb = String(b).split('.').map(function(x){ return parseInt(x, 10) || 0; });
  for(var i = 0; i < Math.max(pa.length, pb.length); i++){
    var d = (pa[i] || 0) - (pb[i] || 0);
    if(d) return d;
  }
  return 0;
}
function esc(s){
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
/* ---- Seen state: localStorage, keyed by version. Survives tab close,
 * reloads, and revisits. Migrates the old sessionStorage dismissed key
 * (v2.1.3 and earlier) once, so anyone who dismissed an update before
 * is not re-prompted for it. ---- */
function seenKey(v){ return 'trackAnalyzer.update.seen.v' + v; }
function isSeen(v){
  try{
    if(localStorage.getItem(seenKey(v)) === '1') return true;
    var old = sessionStorage.getItem('trackAnalyzer.update.dismissed.v' + v);
    if(old){
      try{ localStorage.setItem(seenKey(v), '1'); }catch(e){}
      try{ sessionStorage.removeItem('trackAnalyzer.update.dismissed.v' + v); }catch(e){}
      return true;
    }
  }catch(e){}
  return false;
}
function markSeen(v){
  if(!v) return;
  try{ localStorage.setItem(seenKey(v), '1'); }catch(e){}
}
function notesFor(history, version){
  if(!Array.isArray(history)) return null;
  for(var i = 0; i < history.length; i++){
    if(String(history[i].version) === String(version)) return history[i].notes || null;
  }
  return null;
}
var pendingUpdateVersion = null;
var pendingUpdateNotes = null;
function renderWhatsNew(history, current){
  var list = $('whatsNewList');
  var cur = $('whatsNewCurrent');
  if(cur) cur.textContent = 'You are running v' + current;
  if(!list) return;
  list.innerHTML = history.map(function(entry){
    var notes = (entry.notes || []).map(function(n){ return '<li>' + esc(n) + '</li>'; }).join('');
    return '<div class="whats-new-entry"><h4>v' + esc(entry.version) + ' <span>' + esc(entry.date || '') + '</span></h4><ul>' + notes + '</ul></div>';
  }).join('') || '<p>No history available.</p>';
}
/* Show the banner ONCE for this version: only when the remote version is
 * newer than the running build AND not already seen. The banner lists
 * WHAT changed (the changelog notes for that version). Returns true if
 * the banner was shown. */
function showBanner(remote, history){
  var banner = $('updateBanner');
  if(!banner || !remote || !remote.version) return false;
  if(cmpVersion(remote.version, VERSION) <= 0) return false;
  if(isSeen(remote.version)) return false;
  var text = $('updateBannerText');
  if(text) text.textContent = 'Update available: v' + remote.version + '. You are on v' + VERSION + '. Here is what changed:';
  var notesEl = $('updateBannerNotes');
  var notes = notesFor(history, remote.version) || (remote.notes ? [remote.notes] : null);
  if(notesEl){
    notesEl.innerHTML = notes ? notes.map(function(n){ return '<li>' + esc(n) + '</li>'; }).join('') : '';
  }
  pendingUpdateVersion = remote.version;
  pendingUpdateNotes = notes;
  showEl(banner, true);
  return true;
}
function hideBanner(){
  showEl($('updateBanner'), false);
}
/* v4.9.1: Pages CDN can serve a stale version.json for minutes after a
 * push even with ?t= + no-store, so Check said "latest" while v4.9.0
 * was already on GitHub. Ask three places and trust the HIGHEST version
 * any of them reports: the host copy, raw.githubusercontent, and the
 * GitHub API (raw media type). All cache-busted, all no-store. */
var REMOTE_VERSION_URLS = [
  'version.json',
  'https://raw.githubusercontent.com/goldkid1000/track-analyzer/main/version.json',
  'https://api.github.com/repos/goldkid1000/track-analyzer/contents/version.json?ref=main'
];
function fetchRemoteVersion(fetchFn){
  fetchFn = fetchFn || fetch;
  var bust = Date.now();
  var reqs = REMOTE_VERSION_URLS.map(function(url){
    var sep = url.indexOf('?') >= 0 ? '&' : '?';
    var headers = url.indexOf('api.github.com') >= 0
      ? { 'Accept': 'application/vnd.github.raw+json' } : undefined;
    return fetchFn(url + sep + 't=' + bust, { cache: 'no-store', headers: headers })
      .then(function(r){ if(!r || !r.ok) throw new Error('no version'); return r.json(); })
      .then(function(j){ return (j && j.version) ? j : null; })
      .catch(function(){ return null; });
  });
  return Promise.all(reqs).then(function(list){
    var best = null;
    list.forEach(function(j){
      if(j && (!best || cmpVersion(j.version, best.version) > 0)) best = j;
    });
    if(!best) throw new Error('no version from any source');
    /* v4.11.3 loop fix: remember WHICH layer reported what. list[0] is
     * the host that actually serves this app (GitHub Pages); raw/API
     * can be ahead while Pages still serves the old shell. Offering
     * Update now then reloads into the old build and re-offers the
     * same update forever, so callers must check hostVersion before
     * treating best as deliverable. */
    best.hostVersion = (list[0] && list[0].version) ? list[0].version : null;
    var repoBest = null;
    list.slice(1).forEach(function(j){
      if(j && (!repoBest || cmpVersion(j.version, repoBest) > 0)) repoBest = j.version;
    });
    best.repoVersion = repoBest;
    return best;
  });
}
/* v4.9.2: service worker + stale-shell cleanup. Until now there was no
 * worker and no Cache Storage use, so a stale cached index.html kept
 * loading its own stale ?v= assets and the old version number stuck
 * after a push. sw.js (same folder) is network-first for the page,
 * never caches version.json/changelog.json, and on activate deletes
 * ONLY track-analyzer-shell-* caches that are not current — other
 * apps share this github.io origin, so their caches are untouched.
 * User data never lives in Cache Storage (localStorage + IndexedDB
 * 'track-analyzer'/'blockstarts'), and nothing here touches those. */
var SHELL_CACHE_PREFIX = 'track-analyzer-shell-';
function shellCacheName(v){ return SHELL_CACHE_PREFIX + 'v' + (v || VERSION); }
function isStaleShellCache(name, keepVersion){
  if(typeof name !== 'string' || name.indexOf(SHELL_CACHE_PREFIX) !== 0) return false;
  var keep = Array.isArray(keepVersion) ? keepVersion : [keepVersion];
  return keep.every(function(v){ return name !== shellCacheName(v); });
}
/* Delete stale app-shell caches only. Resolves the names deleted;
 * resolves [] where Cache Storage is unavailable. Never rejects. */
function clearStaleShellCaches(keepVersion, cachesObj){
  var c = cachesObj || (typeof caches !== 'undefined' ? caches : null);
  if(!c || !c.keys || !c.delete) return Promise.resolve([]);
  return c.keys().then(function(names){
    var stale = names.filter(function(n){ return isStaleShellCache(n, keepVersion); });
    return Promise.all(stale.map(function(n){
      return c.delete(n).then(function(){ return n; }, function(){ return null; });
    })).then(function(done){ return done.filter(Boolean); });
  }).catch(function(){ return []; });
}
var swRegistration = null;
var swReloadPrompted = false;
function promptReloadForUpdate(){
  if(swReloadPrompted) return;
  swReloadPrompted = true;
  /* Controlled prompt, never a force-reload mid-clip: reuse the update
   * banner; Update now runs the normal loading screen + reload. */
  /* Do not invent a pending version here: the running build is the
   * OLD one, so pending=VERSION would record a target that never
   * boots. The reload itself lands on the new shell; the next
   * auto-check then compares the real new VERSION. */
  var bt = $('updateBannerText');
  if(bt) bt.textContent = 'Update ready. Tap Update now to reload into the newest version — your workouts, plan progress, settings and clips stay saved:';
  var notesEl = $('updateBannerNotes');
  if(notesEl) notesEl.innerHTML = '';
  showEl($('updateBanner'), true);
}
function registerServiceWorker(nav, loc){
  nav = nav || (typeof navigator !== 'undefined' ? navigator : null);
  loc = loc || (typeof location !== 'undefined' ? location : null);
  if(!nav || !('serviceWorker' in nav) || !nav.serviceWorker ||
     !nav.serviceWorker.register) return Promise.resolve(null);
  var secure = loc && (loc.protocol === 'https:' ||
    loc.hostname === 'localhost' || loc.hostname === '127.0.0.1');
  if(!secure) return Promise.resolve(null);
  var hadController = !!nav.serviceWorker.controller;
  if(nav.serviceWorker.addEventListener){
    nav.serviceWorker.addEventListener('controllerchange', function(){
      /* First install claiming the page is not an update; a later
       * controller swap means a new worker (new shell) took over. */
      if(hadController) promptReloadForUpdate();
      hadController = true;
    });
  }
  /* updateViaCache 'none': the worker script itself is never served
   * from HTTP cache, so a new sw.js is seen on the next visit/Check
   * even while Pages CDN still holds the old one. A missing sw.js
   * (single-file host) rejects quietly — the app runs as before. */
  return nav.serviceWorker.register('sw.js', { updateViaCache: 'none' })
    .then(function(reg){
      swRegistration = reg;
      if(reg && reg.update) reg.update().catch(function(){});
      return reg;
    }).catch(function(){ return null; });
}
var UPDATE_ATTEMPT_COOLDOWN_MS = 30 * 60 * 1000;
function attemptKey(v){ return 'trackAnalyzer.update.attempt.v' + v; }
function recordUpdateAttempt(v){
  if(!v) return;
  try{ localStorage.setItem(attemptKey(v), String(Date.now())); }catch(e){}
}
function updateAttemptRecent(v){
  try{
    var at = parseInt(localStorage.getItem(attemptKey(v)) || '0', 10);
    return !!at && (Date.now() - at) < UPDATE_ATTEMPT_COOLDOWN_MS;
  }catch(e){ return false; }
}
var checkInFlight = false;
function checkForUpdates(manual, opts){
  opts = opts || {};
  if(checkInFlight) return;
  checkInFlight = true;
  var status = $('updateCheckStatus');
  var checkBtn = $('checkUpdatesBtn');
  function note(msg){ if(status) status.textContent = msg; }
  if(manual && swRegistration && swRegistration.update){
    swRegistration.update().catch(function(){});
  }
  if(manual){
    note('Checking for updates\u2026');
    if(checkBtn){ checkBtn.disabled = true; checkBtn.textContent = 'Checking\u2026'; }
  }
  function done(){
    checkInFlight = false;
    if(checkBtn){ checkBtn.disabled = false; checkBtn.textContent = 'Check for updates'; }
  }
  var bust = '?t=' + Date.now();
  var vReq = fetchRemoteVersion();
  var cReq = fetch('changelog.json' + bust, { cache: 'no-store' }).then(function(r){ if(!r.ok) throw new Error('no changelog.json'); return r.json(); }).catch(function(){ return FALLBACK_HISTORY; });
  Promise.all([vReq, cReq]).then(function(results){
    done();
    var remote = results[0], history = results[1];
    if(!remote || !remote.version){ if(manual) note('Update server did not return a version.'); return; }
    var cmp = cmpVersion(remote.version, VERSION);
    /* v4.11.3: GitHub ahead of the host is NOT an installable update.
     * If the host still serves <= the running build, say publishing
     * and show no banner. If the host serves something newer than
     * running but older than GitHub, target the host version only. */
    if(cmp > 0 && remote.hostVersion && cmpVersion(remote.hostVersion, remote.version) < 0){
      if(cmpVersion(remote.hostVersion, VERSION) <= 0){
        hideBanner();
        if(manual) note('Update v' + remote.version + ' is still publishing — this app host still serves v' + remote.hostVersion + ', so reloading now would loop back to v' + VERSION + '. Your data stays saved. Tap Check again in a few minutes.');
        if(Array.isArray(history) && history.length) renderWhatsNew(history, VERSION);
        return;
      }
      remote = { version: remote.hostVersion, notes: notesFor(history, remote.hostVersion),
        hostVersion: remote.hostVersion, repoVersion: remote.repoVersion };
      cmp = cmpVersion(remote.version, VERSION);
    }
    if(cmp > 0 && !manual && updateAttemptRecent(remote.version)){
      /* A reload already failed to land this version recently (host
       * was behind). Never auto-banner it again until the host can
       * deliver it or the cooldown passes — that was the loop. */
      hideBanner();
      if(Array.isArray(history) && history.length) renderWhatsNew(history, VERSION);
      return;
    }
    if(cmp > 0){
      // Real version bump only — this is the one and only trigger.
      if(opts.suppressBanner){
        // What's New button refresh: history only, never a banner.
        if(manual) note('Update available: v' + remote.version + '. See What\u2019s New for what changed.');
      } else if(isSeen(remote.version) && !manual){
        // Auto-check never re-banners a seen update. A manual Check always
        // re-offers Update now, so dismissing once can never strand the phone.
      } else if(isSeen(remote.version) && manual){
        pendingUpdateVersion = remote.version;
        pendingUpdateNotes = notesFor(history, remote.version) || (remote.notes ? [remote.notes] : null);
        showEl($('updateBanner'), true);
        var bt = $('updateBannerText');
        if(bt) bt.textContent = 'Update available: v' + remote.version + '. You are on v' + VERSION + '. Tap Update now:';
        note('Update v' + remote.version + ' is out. Tap Update now below.');
      } else {
        showBanner(remote, history);
        if(manual) note('Update available: v' + remote.version + '. See the banner below.');
      }
    } else {
      hideBanner();
      if(manual) note('You are on the latest version (v' + VERSION + '). Checked ' + new Date().toLocaleTimeString() + '.');
    }
    if(Array.isArray(history) && history.length) renderWhatsNew(history, VERSION);
  }).catch(function(){
    done();
    if(manual) note('Couldn\u2019t reach the update server \u2014 check your connection and tap Check again.');
  });
}

/* ---- v3.92.0 update loading screen ----
 * Tapping Update now used to hard-reload instantly, so a big update
 * looked unchanged. Now a full screen names the new version, lists
 * what is in it, and a step bar advances only as real checks finish:
 * fetch the fresh version.json, then the fresh index.html (both
 * cache-bust + no-store, which also warms them). A short minimum
 * display (about 2.8s) lets the user read what changed — the status
 * line says that plainly instead of faking a download percentage.
 * If a fetch fails (offline), the screen says so and Reload now is
 * offered; the user is never trapped. Seen/pending logic unchanged:
 * the notice is still only consumed once the new build boots. */
var UPDATE_MIN_MS = 2800;
var updateFlowState = { running: false, step: 0, failed: false, version: null };
function setUpdateProgress(pct, status){
  var fill = $('updateProgressFill');
  var wrap = $('updateProgressBarWrap');
  var statusEl = $('updateOverlayStatus');
  if(fill) fill.style.width = pct + '%';
  if(wrap) wrap.setAttribute('aria-valuenow', String(pct));
  if(statusEl && status) statusEl.textContent = status;
  updateFlowState.step = pct;
}
function showUpdateOverlay(version, notes){
  var overlay = $('updateOverlay');
  var title = $('updateOverlayTitle');
  var notesEl = $('updateOverlayNotes');
  var reloadBtn = $('updateReloadNowBtn');
  if(title) title.textContent = 'Updating to v' + version;
  if(notesEl){
    notesEl.innerHTML = (notes && notes.length)
      ? notes.map(function(n){ return '<li>' + esc(n) + '</li>'; }).join('')
      : '<li>Small fixes and improvements.</li>';
  }
  if(reloadBtn) reloadBtn.hidden = true;
  showEl(overlay, true);
  setUpdateProgress(10, 'Getting the new version ready…');
  return !!overlay;
}
function reloadForUpdate(){
  // v2.3.1 rule kept: do NOT mark seen yet — only consume the notice
  // once the new build actually boots.
  try{ sessionStorage.setItem('trackAnalyzer.update.pending', pendingUpdateVersion || ''); }catch(e){}
  try{
    var u = new URL(location.href);
    u.searchParams.set('v', Date.now().toString());
    location.href = u.toString();
  }catch(e){ location.reload(); }
}
function startUpdateFlow(opts){
  opts = opts || {};
  if(updateFlowState.running) return Promise.resolve(updateFlowState);
  var version = opts.version || pendingUpdateVersion || VERSION;
  var notes = opts.notes || pendingUpdateNotes || notesFor(FALLBACK_HISTORY, version) || [];
  var fetchFn = opts.fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  var reloadFn = opts.reloadFn || reloadForUpdate;
  var minMs = (typeof opts.minMs === 'number') ? opts.minMs : UPDATE_MIN_MS;
  var started = Date.now();
  updateFlowState = { running: true, step: 0, failed: false, version: version };
  showUpdateOverlay(version, notes);
  var reloadBtn = $('updateReloadNowBtn');
  if(reloadBtn) reloadBtn.onclick = function(){ reloadFn(); };
  var closeBtn = $('updateCloseBtn');
  if(closeBtn){ closeBtn.hidden = true; closeBtn.onclick = function(){ showEl($('updateOverlay'), false); }; }
  function wait(ms){ return new Promise(function(res){ setTimeout(res, Math.max(0, ms)); }); }
  function bust(path){ return path + '?t=' + Date.now(); }
  var chain = Promise.resolve();
  if(fetchFn){
    chain = chain.then(function(){
      setUpdateProgress(25, 'Checking the new version file…');
      return fetchFn(bust('version.json'), { cache: 'no-store' }).then(function(r){
        if(!r || !r.ok) throw new Error('version.json not reached');
        return r.json ? r.json() : null;
      }).then(function(j){
        /* Host must really serve the target before any reload. */
        if(j && j.version && cmpVersion(j.version, version) < 0){
          var e = new Error('still publishing'); e.publishing = true; e.hostVersion = j.version; throw e;
        }
        return j;
      });
    }).then(function(){
      setUpdateProgress(55, 'Version file checked. Getting the new app page…');
      return fetchFn(bust('index.html'), { cache: 'no-store' }).then(function(r){
        if(!r || !r.ok) throw new Error('index.html not reached');
        return r.text ? r.text() : null;
      }).then(function(html){
        /* A stale Pages index carries only old ?v= stamps. Reloading
         * into it boots the old build and re-offers this update —
         * the loop. No recognizable stamp = unknown host shape,
         * do not block on a guess. */
        var stamps = String(html || '').match(/\?v=(\d+\.\d+\.\d+)/g) || [];
        var newest = null;
        stamps.forEach(function(t){
          var v = t.slice(3);
          if(!newest || cmpVersion(v, newest) > 0) newest = v;
        });
        if(newest && cmpVersion(newest, version) < 0){
          var e = new Error('still publishing'); e.publishing = true; e.hostVersion = newest; throw e;
        }
        return html;
      });
    });
  }
  chain = chain.then(function(){
    setUpdateProgress(70, 'Clearing old app files\u2026 your workouts and settings stay saved.');
    /* Keep BOTH the running shell and the target shell: deleting the
     * running shell before the new build boots strands the device if
     * the host is still behind. Init on the new build clears old. */
    return clearStaleShellCaches([VERSION, version], opts.cachesObj);
  });
  return chain.then(function(){
    setUpdateProgress(80, 'New files checked. Giving you a moment to read what changed…');
    return wait(minMs - (Date.now() - started));
  }).then(function(){
    setUpdateProgress(100, 'Ready. Reloading into v' + version + '…');
    updateFlowState.running = false;
    return wait(300).then(function(){ reloadFn(); return updateFlowState; });
  }).catch(function(err){
    updateFlowState.running = false;
    updateFlowState.failed = true;
    if(err && err.publishing){
      updateFlowState.publishing = true;
      recordUpdateAttempt(version);
      setUpdateProgress(updateFlowState.step || 10,
        'v' + version + ' is still publishing — this app host still serves v' + (err.hostVersion || VERSION) + ', so reloading now would loop back to the old version. Nothing is lost and your data stays saved. Close this and tap Check again in a few minutes.');
      if(reloadBtn) reloadBtn.hidden = true;
      if(closeBtn) closeBtn.hidden = false;
      return updateFlowState;
    }
    setUpdateProgress(updateFlowState.step || 10,
      'Could not reach the update files — you may be offline. Nothing is lost. Tap Reload now to try loading the new version anyway.');
    if(reloadBtn) reloadBtn.hidden = false;
    if(closeBtn) closeBtn.hidden = false;
    return updateFlowState;
  });
}
function initUpdates(){
  var verEl = $('appVersion');
  if(verEl) verEl.textContent = 'v' + VERSION;
  var topVerEl = $('topbarVersion');
  if(topVerEl) topVerEl.textContent = 'v' + VERSION;
  try{
    var pend = sessionStorage.getItem('trackAnalyzer.update.pending');
    if(pend && String(pend) === String(VERSION)){
      markSeen(VERSION);
      sessionStorage.removeItem('trackAnalyzer.update.pending');
    } else if(pend && cmpVersion(pend, VERSION) > 0){
      /* Reloaded for v<pend> but booted v<VERSION>: the host was
       * behind. Record the attempt so auto-check does not banner
       * the same update again right away (the loop). */
      recordUpdateAttempt(pend);
      sessionStorage.removeItem('trackAnalyzer.update.pending');
    }
  }catch(e){}
  try{
    var u = new URL(location.href);
    if(/^\d{10,}$/.test(u.searchParams.get('v') || '')){
      u.searchParams.delete('v');
      history.replaceState(null, '', u.toString());
    }
  }catch(e){}
  renderWhatsNew(FALLBACK_HISTORY, VERSION);
  var checkBtn = $('checkUpdatesBtn');
  if(checkBtn) checkBtn.addEventListener('click', function(){ checkForUpdates(true); });
  var whatsBtn = $('whatsNewBtn');
  var dialog = $('whatsNewDialog');
  if(whatsBtn && dialog) whatsBtn.addEventListener('click', function(){
    // Manual What's New: refresh history only. Never banners, never un-sees.
    checkForUpdates(false, { suppressBanner: true });
    if(dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
  });
  var closeBtn = $('closeWhatsNew');
  if(closeBtn && dialog) closeBtn.addEventListener('click', function(){ if(dialog.close) dialog.close(); else dialog.removeAttribute('open'); });
  if(dialog) dialog.addEventListener('click', function(e){ if(e.target === dialog){ if(dialog.close) dialog.close(); else dialog.removeAttribute('open'); } });
  var updateBtn = $('updateNowBtn');
  if(updateBtn) updateBtn.addEventListener('click', function(){
    /* v3.92.0: show the loading screen (what's new + real step bar)
     * first; reloadForUpdate keeps the v2.3.1 pending-seen rule. */
    startUpdateFlow();
  });
  var laterBtn = $('updateLaterBtn');
  if(laterBtn) laterBtn.addEventListener('click', function(){
    markSeen(pendingUpdateVersion);
    hideBanner();
  });
  var closeBannerBtn = $('updateBannerClose');
  if(closeBannerBtn) closeBannerBtn.addEventListener('click', function(){
    markSeen(pendingUpdateVersion);
    hideBanner();
  });
  registerServiceWorker();
  clearStaleShellCaches(VERSION);
  // One quiet auto-check per visit. Silent unless a newer version exists.
  checkForUpdates(false);
}
/* Test hooks (smoke tests only). */
window.TrackUpdate = { isSeen: isSeen, markSeen: markSeen, seenKey: seenKey,
  cmpVersion: cmpVersion, showBanner: showBanner, hideBanner: hideBanner,
  getPendingVersion: function(){ return pendingUpdateVersion; },
  notesFor: notesFor, getVersion: function(){ return VERSION; }, fetchRemoteVersion: fetchRemoteVersion, checkForUpdates: checkForUpdates,
  /* v3.92.0 test hooks */ showUpdateOverlay: showUpdateOverlay,
  startUpdateFlow: startUpdateFlow, setUpdateProgress: setUpdateProgress,
  getUpdateState: function(){ return updateFlowState; },
  /* v4.9.2 test hooks */ shellCacheName: shellCacheName,
  isStaleShellCache: isStaleShellCache,
  clearStaleShellCaches: clearStaleShellCaches,
  registerServiceWorker: registerServiceWorker,
  promptReloadForUpdate: promptReloadForUpdate,
  recordUpdateAttempt: recordUpdateAttempt, updateAttemptRecent: updateAttemptRecent,
  updateMinMs: UPDATE_MIN_MS };
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initUpdates);
else initUpdates();
})();
