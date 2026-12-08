/* Track Analyzer — embedded knowledge base (v2.1.3)
 *
 * Coaching content lives IN THE APP: no API key, no cloud model, no network
 * calls. The AI Analyzer matches what the camera sees against these entries
 * and speaks their cues. Video links are YouTube SEARCH links (the same
 * approach as the rest of the app) plus a few exact video URLs the app
 * already uses — never invented video IDs.
 */
(function(){
'use strict';
function yt(q){ return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); }
var KB = [
{ id: 'sprint-100', name: '100m Sprint', category: 'Sprints', events: ['100m'],
  points: [
    'Drive phase (0–30m): body leans forward, legs pump like pistons, foot strikes under the hips, landing behind the knee.',
    'Transition (30–60m): the body rises bit by bit — never pop straight up.',
    'Top speed (60–100m): tall posture, hips high, knee coming up in front of the body, toe up, foot strikes under the hips.',
    'Relaxation: loose jaw, low shoulders, open hands. Tightness is the #1 speed killer late in the race.',
    'Arms: hands from hip to chin, elbows drive back, hands never cross the middle of your body.',
    'Finish: run THROUGH the line — lean only at the very last step, never dive early.'
  ],
  faults: [
    { fault: 'Popping up out of the drive phase', cue: 'Rise bit by bit — stay low and push the track away.', drill: '3 × 10 m falling starts', video: yt('sprint falling starts drill forward projection'), check: 'earlyRise' },
    { fault: 'Overstriding / reaching at touchdown', cue: 'Put the foot down under you, then push back.', drill: '3 × 20 m wicket runs at relaxed speed', video: yt('sprint overstriding foot strike under hips wicket drill'), check: 'overstride' },
    { fault: 'Arms crossing the midline', cue: 'Keep your hands on two straight lines, one on each side.', drill: '2 × 20 m arm-action marches', video: yt('sprint arms crossing midline drill'), check: 'armCross' },
    { fault: 'Tight shoulders and clenched fists late', cue: 'Let your shoulders drop, relax your jaw, open your hands.', drill: '2 × 60 m relaxed build-ups at 90%', video: 'https://www.youtube.com/watch?v=hb1DoXHeXx8', check: 'general' }
  ]},
{ id: 'sprint-200', name: '200m Sprint', category: 'Sprints', events: ['200m'],
  points: [
    'Curve (0–110m): lean INTO the curve from your ankles, not your waist. The left arm drives a little across to balance the lean; the right arm drives long and back.',
    'Drive out of the blocks on the curve the same way as the 100m — the curve does not change the start.',
    'Transition off the curve (~110–130m): straighten gradually. A sudden posture change here costs speed.',
    'Straightaway (130–200m): tall, relaxed top-speed form. Hold form — this is where the race is won.',
    'Holding speed while tired: the last 50m is about staying loose when you are tired, not pushing harder.',
    'Race plan: 95% effort on the curve, stay fast but relaxed through the transition, speed up again with 60m to go.'
  ],
  faults: [
    { fault: 'Leaning from the waist on the curve', cue: 'Lean from your ankles — keep your hips under your shoulders.', drill: '3 × 120 m curve runs at 90%', video: yt('200m curve running technique lean ankles'), check: 'tallPosture' },
    { fault: 'Tightening up on the straightaway', cue: 'Relax your face and hands — speed comes from staying loose now.', drill: '2 × 150 m float runs (fast–relaxed–fast)', video: 'https://www.youtube.com/watch?v=hb1DoXHeXx8', check: 'general' },
    { fault: 'Overstriding when tired', cue: 'Quick feet under your hips — short, fast steps.', drill: '3 × 20 m wickets at relaxed speed', video: yt('sprint overstriding foot strike under hips wicket drill'), check: 'overstride' },
    { fault: 'Dying in the last 40m', cue: 'Stay tall through the hips, head still — hold the line, do not reach.', drill: '3 × 180 m speed-endurance runs with full recovery', video: yt('200m speed endurance training'), check: 'general' }
  ]},
{ id: 'sprint-400', name: '400m Sprint', category: 'Sprints', events: ['400m'],
  points: [
    'Race plan: first 100m at ~95% (fast but controlled), backstretch stay fast but relaxed (hold speed), third 100m speed up again, home straight — hold form and fight.',
    'Staying fast but relaxed does NOT mean slowing down: same stride, less effort. Staying loose keeps your speed.',
    'Breathing: steady breaths out on the backstretch keep your shoulders down.',
    'Arm action stays short and steady even when your legs start burning — the arms set the rhythm.',
    'Posture: tall through the hips all the way home. The moment your hips drop, the race is over.',
    'Training: 400m runners need speed (60–150m), holding speed while tired (150–300m), and holding speed over 300–450m — all three, in that order.'
  ],
  faults: [
    { fault: 'Going out too hard and dying at 300m', cue: 'First 100m is fast but controlled — save the race for the last 100.', drill: '3 × 300 m at race pace with 8 min rest', video: yt('400m race strategy distribution'), check: 'general' },
    { fault: 'Hips dropping on the home straight', cue: 'Stay tall through the hips; keep your head still.', drill: '3 × 20 m wicket runs', video: yt('sprint wicket drill tall hips posture'), check: 'tallPosture' },
    { fault: 'Arms shortening / hands crossing when tired', cue: 'Drive your arms back, hands from hip to chin.', drill: '2 × 20 m fast-arm buildups', video: 'https://www.youtube.com/watch?v=u4OHTWAevug', check: 'armCross' },
    { fault: 'Overstriding on the backstretch', cue: 'Quick feet down under your hips.', drill: '3 × 20 m A-runs', video: yt('sprint foot strike under hips A-run drill'), check: 'overstride' }
  ]},
{ id: 'block-starts', name: 'Block Starts', category: 'Block Starts', events: ['100m', '200m', '400m', 'Hurdles'],
  points: [
    'Set position: front knee about 90°, rear knee 120–135°, hips 3–6 inches above your shoulders, shoulders over your hands, eyes down.',
    'Both feet pushing hard on the pedals — no light feet. Front block about one lower-leg length from the line.',
    'On the gun: push BOTH blocks, rear leg straightens fully — finish long through the back block.',
    'Hands pull apart fast: one drives forward, one drives back. Hands well apart as you leave the blocks means a strong start.',
    'First steps: low and fast, foot strikes under the hips, foot landing behind the knee. Run OUT, do not jump up.',
    'Head stays down through early acceleration — eyes on the track until your body has risen bit by bit.'
  ],
  faults: [
    { fault: 'Hips too low in set', cue: 'Lift the hips without drifting the shoulders past the hands.', drill: '3 × 5-second set-position holds', video: yt('sprint block start hip height set position'), check: 'general' },
    { fault: 'Rear leg leaves the block early', cue: 'Finish long through the back block.', drill: '3 × 2 paused block clearances', video: yt('sprint block start rear leg extension drill'), check: 'general' },
    { fault: 'Jumping up instead of driving out', cue: 'Push the track away — one long line from head to heel.', drill: '3 × 10 m falling starts', video: yt('sprint falling starts drill forward projection'), check: 'earlyRise' },
    { fault: 'Hands not separating', cue: 'Pull your hands apart fast.', drill: '2 × 10 seated arm punches, then 3 block exits', video: yt('sprint block start arm action rip hands apart'), check: 'general' }
  ]},
{ id: 'acceleration', name: 'Acceleration (0–30m)', category: 'Acceleration', events: ['100m', '200m', '400m', 'Hurdles'],
  points: [
    'Posture: a straight line from head through hips to the pushing foot, leaning forward about 45° early.',
    'Push, do not pull: the foot strikes behind the hips and drives your body forward.',
    'The foot lands behind the knee at every touchdown in early acceleration.',
    'Step length grows on its own as speed grows — never reach for a longer step.',
    'Arms: strong, full swings, hands from hip to chin. Short arm swings mean weak legs.',
    'First 3 steps are the most important steps in the race — win them.'
  ],
  faults: [
    { fault: 'Standing upright on step 2–3', cue: 'Rise bit by bit — stay low, then stand tall.', drill: '3 × 10 m falling starts', video: yt('sprint acceleration gradual rise falling starts drill'), check: 'earlyRise' },
    { fault: 'Reaching the foot forward at touchdown', cue: 'Push down and back, with your foot landing behind your knee.', drill: '2 × 10 wall switches, then 3 starts', video: yt('sprint negative shin angle acceleration wall switch drill'), check: 'overstride' },
    { fault: 'Folding at the hips on clearance', cue: 'Push the track away — long body line.', drill: '3 × 5 wall drives into a 10 m start', video: yt('sprint block clearance long body line wall drive drill'), check: 'general' }
  ]},
{ id: 'top-end', name: 'Top-End Speed', category: 'Top-End Speed', events: ['100m', '200m'],
  points: [
    'Posture: tall, hips high, head quiet. The body is a vertical column moving forward.',
    'Knee coming up in front: drive the knee forward with the toe up, foot strikes under the hips.',
    'Behind you: heel comes up tight under the back of your leg — no long trailing leg.',
    'Feet are on the ground for a very short time — think hot ground.',
    'Thighs split wide: one knee forward while the other leg pushes back — big, open scissors.',
    'Relaxation at full speed is a skill: loose jaw, low shoulders, fast hands.'
  ],
  faults: [
    { fault: 'Hips dropping / sitting down', cue: 'Stay tall through the hips; keep your head still.', drill: '3 × 20 m wicket runs', video: yt('sprint wicket drill tall hips posture'), check: 'tallPosture' },
    { fault: 'Swing leg staying long behind', cue: 'Pull your heel up tight under the back of your leg.', drill: '2 × 20 m dribble runs', video: yt('sprint heel recovery dribble run drill'), check: 'footRecovery' },
    { fault: 'Thighs cycling close together', cue: 'Drive one knee forward while the other leg pushes back.', drill: '2 × 20 m switch runs', video: yt('sprint thigh separation switch drill'), check: 'thighSep' },
    { fault: 'Foot landing ahead of the hips', cue: 'Quick feet down under your hips.', drill: '3 × 20 m A-runs', video: yt('sprint foot strike under hips A-run drill'), check: 'overstride' }
  ]},
{ id: 'speed-endurance', name: 'Speed Endurance', category: 'Speed Endurance', events: ['200m', '400m'],
  points: [
    'Speed endurance means holding speed while tired. Trained with 80–300m reps at 90–98% with long rests.',
    'The goal of every rep: same mechanics at rep 6 as rep 1. When form breaks, the set is over.',
    'Relaxation is the technique: the athletes who hold form longest win, not the ones who strain hardest.',
    'Breathing: breathe out on a rhythm (every 3–4 steps) to keep your shoulders down when you are tired.',
    'Arm action is the first thing to go — rehearse short, steady arms when you are tired.',
    'Recovery between reps: full (6–12 min for 150–300m reps). Short rests train something else.'
  ],
  faults: [
    { fault: 'Form collapse late in the rep', cue: 'Stay tall through the hips, head still — hold the line.', drill: '3 × 150 m at 95% with full recovery', video: yt('speed endurance training sprint'), check: 'tallPosture' },
    { fault: 'Arms shortening under fatigue', cue: 'Drive your arms back with loose hands.', drill: '2 × 20 m fast-arm buildups', video: 'https://www.youtube.com/watch?v=u4OHTWAevug', check: 'armCross' },
    { fault: 'Strides getting long and slow', cue: 'Quick feet down under your hips.', drill: '3 × 20 m wickets at relaxed speed', video: yt('sprint overstriding foot strike under hips wicket drill'), check: 'overstride' }
  ]},

{ id: 'wickets', name: 'Wicket Runs', category: 'Sprints', events: ['100m', '200m', '400m', 'Hurdles'],
  points: [
    'Wickets are small, low hurdles set in a row on the track. You run over them at a steady, relaxed speed to train fast feet and good form.',
    'Spacing: the basic drill uses 9 wickets at 1.45 m, 1.52 m or 1.59 m apart, with 4–8 steps to run in. Younger athletes (ages 12–15) usually use 4–5.5 ft apart. Freshman boys start at 5 ft and grow by 3 in per pair, up to 6 ft 4 in.',
    'Height: 6 in mini-hurdles are the standard. Taller wickets slow you down — in one study, 20 cm wickets cost speed (8.69 down to 8.50 m/s) and step rate (3.98 down to 3.82 steps a second).',
    'Top-speed form: trunk lean 0–5° for senior sprinters (5–10° for sub-elite), knee at touchdown about 152° (good: 145–160°), shin about 5° past vertical, peak thigh about 70° from vertical, tightest swing knee about 32° (good: 40° or less), step frequency about 4.6 steps a second.',
    'What the app measures: trunk lean, foot strike under the hips, knee lift, heel recovery, arm action, step frequency and rhythm. It cannot measure ground contact time, wicket clearance, or how many wickets you clipped — count clips yourself after the run.',
    'The app is measurement plus rule-based feedback against these published bands. It is not a trained neural network — there is no learning model in the app.'
  ],
  faults: [
    { fault: 'Foot landing ahead of the hips', cue: 'Quick feet down under your hips — put the foot down under you, then push back.', drill: '3 × 20 m wicket runs at relaxed speed', video: yt('sprint wicket drill foot strike under hips'), check: 'overstride' },
    { fault: 'Leaning too far forward or back', cue: 'Stay tall through the hips, head still — run tall over the wickets.', drill: '3 × 20 m wicket runs, tall posture', video: yt('sprint wicket drill tall hips posture'), check: 'tallPosture' },
    { fault: 'Heel staying low behind you', cue: 'Pull your heel up tight under the back of your leg.', drill: '2 × 20 m dribble runs', video: yt('sprint heel recovery dribble run drill'), check: 'footRecovery' },
    { fault: 'Knees not lifting high enough', cue: 'Drive one knee forward while the other leg pushes back.', drill: '2 × 20 m A-skips, then wicket runs', video: yt('sprint A-skip knee lift drill'), check: 'thighSep' },
    { fault: 'Elbows bent too much or too little', cue: 'Keep your elbows near 90° — hands from hip to chin.', drill: '2 × 20 m arm-action marches', video: yt('sprint arm action elbows 90 degrees drill'), check: 'elbowShape' },
    { fault: 'Arms crossing the middle of your body', cue: 'Keep your hands on two straight lines, one on each side.', drill: '2 × 20 m arm-action marches', video: yt('sprint arms crossing midline drill'), check: 'armCross' }
  ]},
{ id: 'askip', name: 'A-Skip', category: 'Sprints', events: ['100m', '200m', '400m', 'Hurdles'],
  points: [
    'The A-skip teaches the knee-up, toe-up, foot-down sequence that wickets and sprinting need. It is slow enough that the camera can track every step.',
    'Knee drives up to hip height — the thigh gets about level with the ground.',
    'Toes up while the knee is up, then the foot lands on the ball of the foot under the hip.',
    'Elbows near 90°, hands from hip pocket to chin. Stay tall through the hips.',
    'What the app measures: posture, foot strike under the hips, knee lift, and arm action. It scores the same way as wicket runs, with the same published bands.'
  ],
  faults: [
    { fault: 'Knees not lifting high enough', cue: 'Drive one knee up to hip height — thigh about level with the ground.', drill: '2 × 20 m A-skips, knee to hip height', video: yt('A-skip drill knee lift technique'), check: 'thighSep' },
    { fault: 'Foot landing ahead of the hips', cue: 'Quick feet down under your hips — land on the ball of your foot.', drill: '2 × 20 m A-skips, foot under hip', video: yt('A-skip foot strike under hips drill'), check: 'overstride' },
    { fault: 'Elbows bent too much or too little', cue: 'Keep your elbows near 90° — hands from hip to chin.', drill: '2 × 20 m arm-action marches', video: yt('sprint arm action elbows 90 degrees drill'), check: 'elbowShape' },
    { fault: 'Leaning too far forward or back', cue: 'Stay tall through the hips, head still.', drill: '2 × 20 m A-skips, tall posture', video: yt('sprint A-skip posture drill'), check: 'tallPosture' }
  ]},
{ id: 'hurdles', name: 'Hurdles (100H / 110H / 400H)', category: 'Hurdles', events: ['100H', '110H', '400H'],
  points: [
    '3-step rhythm between hurdles: the rhythm matters more than the hurdle clearance itself.',
    'Lead leg: attacks the hurdle with toes up, snaps DOWN fast — the lead leg lands under the hips, not out front.',
    'Trail leg: knee drives wide and high around the side, toes stay up, trail leg never trails behind.',
    'Hurdle clearance: hips stay tall and level — jump the hurdle and you lose the race. Snap over fast, do not float over.',
    'Arms: the arm opposite the lead leg drives forward; the other arm stays tight and low.',
    '400H: the stride pattern (for example, 13–15 steps) is planned in advance; swap lead legs in training so either can lead.'
  ],
  faults: [
    { fault: 'Floating over the hurdle', cue: 'Snap the lead leg down fast — hips stay level.', drill: '5 × 3 hurdles at low height, fast rhythm', video: yt('sprint hurdles lead leg snap down drill'), check: 'general' },
    { fault: 'Trail leg swinging low and wide', cue: 'Trail knee high and around — toes up.', drill: 'Trail-leg wall drills, 2 × 10 each side', video: yt('hurdle trail leg drill'), check: 'general' },
    { fault: 'Landing past the hurdle with a reach', cue: 'Land under the hips and go.', drill: 'Hurdle spacing rhythm runs', video: yt('hurdle rhythm drill 3 step'), check: 'overstride' },
    { fault: 'Leaning back before the hurdle', cue: 'Stay tall into the hurdle — attack it.', drill: '5 × 2 hurdles, attack cue', video: yt('hurdle attack posture drill'), check: 'general' }
  ]},
{ id: 'relays', name: 'Relays (4×100m / 4×400m)', category: 'Relays', events: ['4x100m', '4x400m'],
  points: [
    '4×100m exchanges happen in a 30m zone (20m zone + 10m run-up). The outgoing runner speeds up on the mark, the incoming runner never slows down.',
    'Blind exchange (4×100m): the outgoing runner’s hand is steady, thumb down, palm up — the incoming runner pushes the baton UP into the hand.',
    'Call: the outgoing runner calls “hand” or “stick” when the incoming runner is 2–3 steps out; the incoming runner calls “go” at the mark.',
    'Marks: the outgoing runner leaves when the incoming runner hits the mark — timed so the exchange happens at full speed, in the middle of the zone.',
    '4×400m: the outgoing runner takes the baton by hand (they can see it), leaves on the call, and runs the first 100m hard.',
    'Never look back in a blind exchange — trust the mark and the call.'
  ],
  faults: [
    { fault: 'Outgoing runner leaves too early / late', cue: 'Trust your mark — go when you reach it, not early.', drill: 'Exchange reps at 80% with marks', video: yt('4x100 relay exchange checkmark drill'), check: 'general' },
    { fault: 'Hand moving / grabbing for the baton', cue: 'Steady hand, palm up — let the baton come to you.', drill: 'Standing exchanges, 20 reps', video: yt('relay baton exchange technique upsweep'), check: 'general' },
    { fault: 'Incoming runner slowing into the zone', cue: 'Run THROUGH the zone — never coast to the exchange.', drill: 'Full-speed zone runs with exchange', video: yt('4x100 relay full speed exchange'), check: 'general' }
  ]},
{ id: 'long-jump', name: 'Long Jump', category: 'Jumps', events: ['Long Jump'],
  points: [
    'Approach: 16–22 strides, speeding up like a sprint, with a rhythm — the last 4 strides are the fastest.',
    'Second-last step: slightly longer, hips drop a little to load the takeoff leg.',
    'Takeoff: plant the takeoff foot flat, slightly ahead, and drive the free knee UP while your body stays tall.',
    'Flight: hang or hitch-kick to keep your body balanced; arms reach forward at landing.',
    'Landing: feet together, heels first, hips drive forward over your feet — never fall backward.',
    'The jump is won on the runway: a fast, steady approach beats a big last step.'
  ],
  faults: [
    { fault: 'Overstriding / reaching at takeoff', cue: 'Plant under the hips and drive the free knee up.', drill: 'Short-approach jumps (6–8 strides), takeoff focus', video: yt('long jump takeoff drill penultimate step'), check: 'overstride' },
    { fault: 'Falling backward at landing', cue: 'Hips forward over the feet — reach past your toes.', drill: 'Landing drills from a low box', video: yt('long jump landing drill'), check: 'general' },
    { fault: 'Chopping steps before the board', cue: 'Trust the rhythm — run through the board.', drill: 'Approach runs with a checkmark, no jump', video: yt('long jump approach rhythm drill'), check: 'general' }
  ]},
{ id: 'triple-jump', name: 'Triple Jump', category: 'Jumps', events: ['Triple Jump'],
  points: [
    'Phases: hop, then step, then jump. The step is the hardest phase — it must stay quick, not a pause.',
    'Hop: takeoff like a long jump but flatter — the hop leg drives the knee, your body stays tall.',
    'Step: land on the hop leg and at once drive the OTHER knee forward — quick and strong, no sinking.',
    'Jump: the final phase uses the free leg drive and a full arm swing for height.',
    'How far each phase goes: roughly 35% hop, 30% step, 35% jump. A hop that takes 45% kills the jump.',
    'Posture: tall through all three phases. Sinking into any phase costs the next one.'
  ],
  faults: [
    { fault: 'Hop too big, dead step', cue: 'Flat hop, quick step — keep the rhythm rolling.', drill: 'Hop-step-hop rhythm bounds', video: yt('triple jump hop step jump rhythm drill'), check: 'general' },
    { fault: 'Sinking into the step', cue: 'Stay tall — drive the step knee forward.', drill: 'Step-phase bounds, 3 × 30 m', video: yt('triple jump step phase drill'), check: 'tallPosture' },
    { fault: 'Overstriding the hop takeoff', cue: 'Plant under the hips.', drill: 'Short-approach triples', video: yt('triple jump takeoff drill'), check: 'overstride' }
  ]},
{ id: 'high-jump', name: 'High Jump (Fosbury Flop)', category: 'Jumps', events: ['High Jump'],
  points: [
    'Approach: J-shaped — straight run, then a curve of 3–5 strides that leans your body into the turn.',
    'Takeoff: plant the outside foot, drive the inside knee UP hard, and let the curve’s lean carry you over.',
    'The curve makes you turn — the takeoff does not need a big jump, it needs a fast knee drive and a tall body.',
    'Bar clearance: head and shoulders go over first, hips rise, then kick your heels up and over.',
    'Arms: both arms drive up at takeoff for height; arms drop away once your body is over the bar.',
    'Landing: on your upper back and shoulders on the mat — never on your neck.'
  ],
  faults: [
    { fault: 'Takeoff too far from / under the bar', cue: 'Plant outside the near standard — let the curve carry you.', drill: 'Curve approach runs without a bar', video: yt('high jump approach curve drill'), check: 'general' },
    { fault: 'No knee drive at takeoff', cue: 'Drive the inside knee to the sky.', drill: 'Takeoff drills with knee drive', video: yt('high jump takeoff knee drive drill'), check: 'general' },
    { fault: 'Dropping the hips over the bar', cue: 'Hips to the sky after the shoulders clear.', drill: 'Back-over drills on a mat', video: yt('high jump bar clearance hips drill'), check: 'general' }
  ]},
{ id: 'shot-put', name: 'Shot Put (Basics)', category: 'Throws', events: ['Shot Put'],
  points: [
    'Grip: the shot rests on your fingers at the base of your neck, thumb and little finger helping — never on your palm.',
    'Glide: low, fast, backwards — the right leg (for right-handers) drives under your body, the left leg stops hard.',
    'Strong finish position: feet wide, shot behind the hip, elbow high, eyes ahead — never let the shot drop.',
    'Delivery: legs, then hips, then chest, then arm. The arm is LAST. Throwing with the arm first is the classic mistake.',
    'Release: drive the shot up and out at about 35–40°, fingers flick through it at the end.',
    'Block: the left side stops hard so the right side can swing through fast. No block, no distance.'
  ],
  faults: [
    { fault: 'Throwing with the arm first', cue: 'Legs, hips, chest, THEN arm.', drill: 'Standing throws, legs-only focus', video: yt('shot put technique legs hips chest arm'), check: 'general' },
    { fault: 'Shot drops below the neck in the glide', cue: 'Shot stays glued to the neck until release.', drill: 'Glide reps holding the shot high', video: yt('shot put glide drill'), check: 'general' },
    { fault: 'No block / falling out of the circle', cue: 'Block hard with the left side and stand tall.', drill: 'Power-position throws with a block', video: yt('shot put block drill'), check: 'general' }
  ]},
{ id: 'discus', name: 'Discus (Basics)', category: 'Throws', events: ['Discus'],
  points: [
    'Grip: fingers curled over the rim, thumb on the other side — the discus hangs from your fingers, not gripped in your palm.',
    'Spin: the throw is a sprint across the circle — fast feet, body low, the discus trails behind your body.',
    'Strong finish position: wide base, discus back, chest open to the sky, throwing arm long.',
    'Release: the discus rolls off your index finger with spin — flat, about 35°, spinning like a frisbee.',
    'The throw is a whip: legs, then hips, then body, then arm. The arm is the last part, not the engine.',
    'Reverse (optional): after release, swap your feet to stay in the circle.'
  ],
  faults: [
    { fault: 'Arm-first throw / no separation', cue: 'Keep the discus back — hips lead, arm follows.', drill: 'Standing throws with separation', video: yt('discus technique separation drill'), check: 'general' },
    { fault: 'Discus wobbling (no spin)', cue: 'Roll it off your index finger — flat and spinning.', drill: 'Discus bowling / roll drills', video: yt('discus release spin drill'), check: 'general' },
    { fault: 'Falling out of the circle', cue: 'Stay low, finish tall, reverse only after release.', drill: 'Half-turn throws with a reverse', video: yt('discus reverse drill'), check: 'general' }
  ]},
{ id: 'javelin', name: 'Javelin (Basics)', category: 'Throws', events: ['Javelin'],
  points: [
    'Grip: hold the cord, javelin resting in your palm, carried above the shoulder, tip slightly down.',
    'Approach: a fast, steady run — the last 5–7 strides are the crossover steps (legs crossing over).',
    'Crossover: the throwing arm pulls back and long while the legs cross over — the javelin stays behind your shoulder.',
    'Block: the left leg plants and stops HARD — your body swings over it like a bow.',
    'Release: throw THROUGH the point, up and out at about 30–35°, elbow high, wrist snaps through the javelin.',
    'Follow-through: the throwing arm finishes across your body; you must not cross the foul line.'
  ],
  faults: [
    { fault: 'Javelin drops during the crossover', cue: 'Javelin stays high and back until the block.', drill: 'Crossover walk-throughs with the javelin back', video: yt('javelin crossover drill'), check: 'general' },
    { fault: 'No block leg', cue: 'Plant and stop — let your body swing over the block.', drill: 'Block-leg throws from a short approach', video: yt('javelin block leg drill'), check: 'general' },
    { fault: 'Throwing across the body / low elbow', cue: 'Elbow high, throw through the point.', drill: 'Standing throws, elbow focus', video: yt('javelin release elbow high drill'), check: 'general' }
  ]},
{ id: 'squat', name: 'Back Squat', category: 'Lifts', events: ['Training'],
  points: [
    'Setup: bar on your upper back (not your neck), feet about shoulder width, toes slightly out, big breath in and tighten your core before every rep.',
    'Going down: hips and knees bend together — sit DOWN between your heels, not back.',
    'Depth: hips below the tops of your knees. Half squats build half the strength.',
    'Knees stay over your toes — they should not fall inward on the way up.',
    'Chest stays up, back stays flat. If your back rounds, the weight is too heavy.',
    'Drive: push the floor away, knees out, hips forward at the top. Breathe out at the hardest part of the lift.'
  ],
  faults: [
    { fault: 'Knees falling inward', cue: 'Knees out — push the floor away with your feet.', drill: 'Slow squats with a band around the knees', video: yt('squat knees caving fix'), check: 'squatKnee' },
    { fault: 'Not deep enough', cue: 'Hips below your knees — sit down between your heels.', drill: 'Pause squats, 3-second bottom hold', video: yt('squat depth drill pause squat'), check: 'squatDepth' },
    { fault: 'Back rounding', cue: 'Chest up, tighten your core hard — drop the weight if your back moves.', drill: 'Goblet squats to groove the pattern', video: yt('squat back rounding fix'), check: 'general' },
    { fault: 'Heels lifting', cue: 'Full foot on the floor — weight through the mid-foot.', drill: 'Ankle mobility + heel-elevated squats', video: yt('squat heels lifting ankle mobility'), check: 'general' }
  ]},
{ id: 'clean', name: 'Power Clean', category: 'Lifts', events: ['Training'],
  points: [
    'Setup: bar over the middle of your foot, shins close, hips above your knees, chest up, arms long and loose.',
    'First pull: push the floor away — the bar rises with your legs, your back angle stays the same.',
    'Second pull: when the bar passes your knees, explode — hips drive forward, shrug, then pull your elbows under fast.',
    'Catch: elbows FAST and high, bar lands on your shoulders, in a front squat hold, chest up.',
    'The clean is a jump + a catch, not an arm pull. If your arms bend early, the bar stops rising.',
    'Lower the bar to the floor with control — drop it only on a platform with rubber bumper plates.'
  ],
  faults: [
    { fault: 'Arms bending early (arm pull)', cue: 'Arms long until your hips drive — then pull your elbows under fast.', drill: 'Clean pulls + high pulls', video: yt('power clean arms bending early fix'), check: 'general' },
    { fault: 'Bar crashing in the catch', cue: 'Meet the bar — elbows fast, catch it and ride it down.', drill: 'Tall cleans from the high hang', video: yt('power clean catch drill tall clean'), check: 'general' },
    { fault: 'Hips shooting up first', cue: 'Chest and hips rise together off the floor.', drill: 'Paused cleans (pause below the knee)', video: yt('power clean hips rising fix'), check: 'hingeBack' },
    { fault: 'Catching with elbows down', cue: 'Elbows to the wall in front of you.', drill: 'Front squats with a clean grip', video: yt('power clean elbow catch drill'), check: 'general' }
  ]},
{ id: 'deadlift', name: 'Deadlift', category: 'Lifts', events: ['Training'],
  points: [
    'Setup: bar over the middle of your foot, shins touching the bar, hips back and down, chest up, back tight (pull the bar apart like you want to bend it).',
    'Pull: push the floor away — the bar slides up the shins, back stays flat, hips and chest rise together.',
    'Finish: hips forward, glutes squeezed, knees straight, shoulders back — never lean back past upright.',
    'Lower: hips back first, bar slides down the thighs, then bend the knees once the bar passes them.',
    'Breath: big breath in and tighten your core at the bottom, breathe out at the top. Reset every rep — no bouncing.',
    'Your back holds you steady — it is not the part that lifts. If it rounds, the weight is too heavy.'
  ],
  faults: [
    { fault: 'Back rounding off the floor', cue: 'Chest up, back tight — drop the weight if your back moves.', drill: 'Paused deadlifts (pause 1 inch off the floor)', video: yt('deadlift back rounding fix'), check: 'hingeBack' },
    { fault: 'Bar drifting away from the shins', cue: 'Drag the bar up your legs.', drill: 'Deadlifts with the bar against the shins', video: yt('deadlift bar path drill'), check: 'general' },
    { fault: 'Hips shooting up first', cue: 'Chest and hips rise together.', drill: 'Deficit deadlifts, light weight', video: yt('deadlift hips rising fix'), check: 'hingeBack' }
  ]},
{ id: 'bench', name: 'Bench Press', category: 'Lifts', events: ['Training'],
  points: [
    'Setup: shoulder blades squeezed together and down, feet flat and pushing, hips on the bench, a small arch in your lower back.',
    'Grip: bar over your wrist, wrists straight, grip wide enough that your forearms point straight up at your chest.',
    'Bar path: down to your lower chest, then back up and slightly toward your face — a gentle curve, not straight up.',
    'Elbows: about 45° from your body — not stuck out wide at 90°, not tucked tight to your sides.',
    'Touch and go with control — no bouncing off the chest.',
    'Push through your feet through the whole rep. The bench press is a full-body lift.'
  ],
  faults: [
    { fault: 'Elbows flared to 90°', cue: 'Elbows at 45° — keep them tucked on the way down.', drill: 'Close-grip bench / dumbbell bench', video: yt('bench press elbow flare fix'), check: 'general' },
    { fault: 'Bouncing the bar off the chest', cue: 'Touch, pause, press — control the weight.', drill: 'Paused bench, 1-second chest pause', video: yt('bench press pause bench drill'), check: 'general' },
    { fault: 'Shoulders losing position / shrugging', cue: 'Shoulder blades squeezed together and down the whole set.', drill: 'Shoulder-blade squeeze warm-up + light sets', video: yt('bench press shoulder position setup'), check: 'general' }
  ]},
{ id: 'plyo-bounds', name: 'Bounds', category: 'Plyometrics', events: ['Training'],
  points: [
    'Bounds are big, springy running steps with powerful pushes — each foot strike drives your body forward and slightly up.',
    'Posture: tall, hips forward, chest up. Never bound with a forward lean.',
    'Feet on the ground: quick and stiff, push through the whole foot — never land on your heels only.',
    'Arm action matches the legs: big, full swings, hands from hip to chin.',
    'Distance per bound comes from the PUSH, not from reaching. Reaching kills the next bound.',
    'How much: 2–4 sets of 30m is plenty. Jump training is about quality, never quantity.'
  ],
  faults: [
    { fault: 'Reaching for distance', cue: 'Push the ground away — distance follows the push.', drill: 'Short bounds (20 m) with a push cue', video: yt('bounding drill sprint push'), check: 'overstride' },
    { fault: 'Leaning forward / collapsing', cue: 'Stay tall, chest up — run tall into every bound.', drill: 'Upright bounds with a tall cue', video: yt('bounding posture drill'), check: 'tallPosture' },
    { fault: 'Slow, mushy contacts', cue: 'Hot ground — quick feet off the ground.', drill: 'Ankle hops before bounds', video: yt('plyometric ground contact stiffness drill'), check: 'general' }
  ]},
{ id: 'plyo-box', name: 'Box Jumps', category: 'Plyometrics', events: ['Training'],
  points: [
    'Start: ready stance, swing your arms back, then explode up — hips, knees and ankles straighten together.',
    'Landing: soft, both feet at once, knees over your toes, land in a small squat — never with straight, stiff legs.',
    'Step down, do not jump down. Jumping down adds impact with no training benefit.',
    'Box height: as high as you can land SOFTLY with good position. A box you crash onto is too high.',
    'Arms: big swing up on takeoff, reach forward on landing for balance.',
    'Rest fully between sets — box jumps are power work, not fitness work.'
  ],
  faults: [
    { fault: 'Landing with straight, stiff legs', cue: 'Land soft — knees bent, quiet feet.', drill: 'Low box, landing-focus reps', video: yt('box jump landing technique soft'), check: 'general' },
    { fault: 'Jumping down off the box', cue: 'Step down every rep — save your joints.', drill: 'Coach-cued step-down sets', video: yt('box jump step down technique'), check: 'general' },
    { fault: 'Knees falling in on landing', cue: 'Knees out, over your toes.', drill: 'Band-around-knees box jumps (low box)', video: yt('box jump knees caving fix'), check: 'squatKnee' }
  ]},
{ id: 'plyo-hops', name: 'Hops (Ankle Stiffness)', category: 'Plyometrics', events: ['Training'],
  points: [
    'Hops train ankle stiffness: the spring every sprinter needs. (Stiff ankles here means ankles that hold firm and spring back.) Small, quick, bouncy foot strikes.',
    'Feet: on the balls of your feet, knees almost straight, feet on the ground for as little time as possible — think pogo stick.',
    'Posture: tall, hips high, arms relaxed at the sides or on the hips.',
    'Progress: two-leg hops, then alternating hops, then single-leg hops. Earn each level.',
    'Surfaces: grass or track. Never max hops on concrete.',
    'How much: 2–3 sets of 20–30 hops. Stop when your feet get slow off the ground.'
  ],
  faults: [
    { fault: 'Deep knee bend / slow feet off the ground', cue: 'Stiff ankles, quick feet off the ground — bounce, do not squat.', drill: 'Two-leg pogo hops, 3 × 20', video: yt('ankle stiffness pogo hops drill'), check: 'general' },
    { fault: 'Heels touching / collapsing', cue: 'Balls of the feet only — stay tall.', drill: 'Low-amplitude hops with a tall cue', video: yt('ankle hops technique'), check: 'general' }
  ]},
{ id: 'core', name: 'Core', category: 'Core', events: ['Training'],
  points: [
    'Core training for sprinters means holding still: your core stops your body arching, twisting, or bending sideways — not endless crunches.',
    'Planks: ribs down, hips tucked, glutes tight, breathe out in short bursts while you stay braced. A 30-second perfect plank beats a 2-minute saggy one.',
    'Holding still against a twist: the Pallof press — hips and shoulders stay square while your arms move.',
    'Medicine-ball work: twisting throws train your core the way sprinting uses it — fast and powerful.',
    'Dead bugs: low back pressed flat to the floor, reach one arm and the opposite leg, breathe out long. The best beginner core move.',
    'Core work belongs AFTER speed work, never before — a tired core ruins sprint posture.'
  ],
  faults: [
    { fault: 'Hips sagging in planks', cue: 'Tuck your hips, squeeze your glutes, ribs down.', drill: 'Short perfect planks (3 × 20 s)', video: yt('plank form hips sagging fix'), check: 'general' },
    { fault: 'Holding your breath / bracing wrong', cue: 'Breathe out in short bursts while you stay braced.', drill: 'Dead bugs with long exhales', video: yt('dead bug core drill breathing'), check: 'general' },
    { fault: 'Only doing crunches', cue: 'Train your core to stop your body twisting and arching — that is what sprinting needs.', drill: 'Pallof press 3 × 10 each side', video: yt('pallof press anti rotation core'), check: 'general' }
  ]},
{ id: 'mobility', name: 'Mobility', category: 'Mobility', events: ['Training'],
  points: [
    'Hips: 90/90 switches (sitting with both knees bent at right angles, switching sides), front-of-hip stretches, and deep squat holds keep your stride open.',
    'Ankles: knee-to-wall stretch and calf stretches — stiff ankles make your feet slow off the ground.',
    'Upper back: open-books (lying on your side, opening your arms) and thread-the-needle (on all fours, reaching one arm under the other) keep your shoulders free for arm action.',
    'Back of your thighs: moving leg swings, not long held stretches before speed work.',
    'Mobility is daily maintenance, 5–10 minutes — not a once-a-week marathon session.',
    'Held stretches belong AFTER training, not before. Before speed work, move with moving stretches.'
  ],
  faults: [
    { fault: 'Held stretches right before sprints', cue: 'Moving stretches first — leg swings, A-skips, build-ups. Save held stretches for after.', drill: 'Dynamic warm-up routine', video: yt('dynamic warm up sprinters'), check: 'general' },
    { fault: 'Tight front-of-hip muscles shortening your stride', cue: 'Half-kneeling front-of-hip stretch, 2 × 30 s each side.', drill: 'Front-of-hip stretch + glute warm-up', video: yt('hip flexor stretch runners'), check: 'general' },
    { fault: 'Stiff ankles limiting how far you can pull your toes up', cue: 'Knee-to-wall stretch, 2 × 10 each side.', drill: 'Calf raises + ankle mobility', video: yt('ankle mobility dorsiflexion drill'), check: 'general' }
  ]},
{ id: 'warmup', name: 'Warm-up', category: 'Warm-up & Cool-down', events: ['Training'],
  points: [
    'General (5 min): easy jog + moving stretches to warm up — never do held stretches when your muscles are cold.',
    'Moving stretches (5–8 min): leg swings (front/back + side), A-skips, B-skips, high knees, butt kicks, carioca (sideways running with your legs crossing over).',
    'Wake-up: glute bridges and mini-band walks wake your hips up before speed work.',
    'Build-ups: 3–4 × 60–80m, rising from 60% to 95%, full walk-back rest. The last one should feel like the workout.',
    'Sprint-specific: 2–3 starts or accelerations at increasing effort before the main session.',
    'Total warm-up: 15–25 minutes. Shorter = cold muscles; longer = tired legs.'
  ],
  faults: [
    { fault: 'Skipping the warm-up', cue: 'Never skip it — cold muscles tear. 15 minutes minimum.', drill: 'Full dynamic warm-up routine', video: yt('sprint warm up routine dynamic'), check: 'general' },
    { fault: 'Static stretching before speed', cue: 'Moving stretches first, held stretches after.', drill: 'Leg swings + A-skips', video: yt('dynamic warm up sprinters'), check: 'general' },
    { fault: 'First rep at 100% with no build-ups', cue: 'Build up: 60% → 80% → 95% → go.', drill: '3 × 60 m build-ups', video: yt('sprint build up drill warm up'), check: 'general' }
  ]},
{ id: 'cooldown', name: 'Cool-down', category: 'Warm-up & Cool-down', events: ['Training'],
  points: [
    'Easy jog / walk 5 minutes to bring the heart rate down gradually — never stop cold after a hard session.',
    'Held stretches after: front of your thighs, front of your hips, back of your thighs, calves — 20–30 seconds each, breathe out into the stretch.',
    'Flush: 2–3 × 100m easy strides (short, fast, relaxed runs) help clear heavy legs better than standing still.',
    'Hydrate + refuel within 30 minutes: water + carbs + protein. Chocolate milk is a classic for a reason.',
    'Note what worked: one line in a log (what felt good, what hurt) beats trying to remember it next week.',
    'Sleep is the real recovery tool — 8+ hours for a sprinter in season.'
  ],
  faults: [
    { fault: 'Stopping cold after the last rep', cue: 'Easy jog 5 minutes, then stretch.', drill: 'Cool-down jog + stretch routine', video: yt('cool down routine sprinters'), check: 'general' },
    { fault: 'Skipping the flush strides', cue: '2 easy strides (short, fast, relaxed runs) clear heavy legs fast.', drill: '3 × 100 m easy strides', video: yt('cool down strides flush'), check: 'general' }
  ]},
{ id: 'sprint-finish', name: 'Finish & Lean', category: 'Sprints', events: ['100m', '200m', '400m'],
  points: [
    'Run THROUGH the line: the race ends 5–10m past the finish, not at it.',
    'Lean only at the very last step: dip the chest forward while the legs keep driving — never dive, never jump.',
    'Arms keep pumping through the line. The moment the arms stop, the legs stop.',
    'Head stays level through the lean — dropping your head early shortens your stride.',
    'In the 200m/400m, hold form into the lean: stay tall first, then one controlled dip.',
    'Practice the lean with run-throughs at 95% — never rehearse a dive onto a mat at full speed.'
  ],
  faults: [
    { fault: 'Leaning too early / diving', cue: 'Run through first — lean only on the last step.', drill: '3 × 60 m run-throughs, lean on the cone', video: '', check: 'earlyRise' },
    { fault: 'Arms stopping before the line', cue: 'Pump the arms past the line.', drill: '2 × 80 m finish runs with an arm cue', video: '', check: 'general' },
    { fault: 'Slowing down into the line', cue: 'Attack the line — the race ends past it.', drill: 'Run-throughs with a finish 10m past the line', video: '', check: 'general' }
  ]},
{ id: 'hurdles-sprint', name: 'Sprint Hurdles (100H / 110H)', category: 'Hurdles', events: ['100H', '110H'],
  points: [
    '8 strides to hurdle 1 (100H) or 7–8 (110H), then 3 steps between every hurdle — the rhythm is the event.',
    'Lead leg: attacks with toes up, snaps DOWN fast, lands under the hips ready for the next 3 steps.',
    'Trail leg: knee drives wide and high around the side, toes stay up, trail leg never drags behind.',
    'Clearance: hips stay tall and level. Snap over the hurdle — never jump it, never float over it.',
    'Arms: the arm opposite the lead leg drives forward; the other arm stays tight and low.',
    'The hurdle is a fast step over a barrier, not a jump: the time your feet spend on the ground between hurdles is where the race is won.'
  ],
  faults: [
    { fault: 'Floating over the hurdle', cue: 'Snap the lead leg down fast — hips stay level.', drill: '5 × 3 hurdles at low height, fast rhythm', video: '', check: 'general' },
    { fault: 'Trail leg swinging low and wide', cue: 'Trail knee high and around — toes up.', drill: 'Trail-leg wall drills, 2 × 10 each side', video: '', check: 'general' },
    { fault: 'Landing past the hurdle with a reach', cue: 'Land under the hips and go.', drill: 'Hurdle spacing rhythm runs', video: '', check: 'overstride' },
    { fault: 'Losing the 3-step rhythm', cue: 'Count the rhythm — 1-2-3, over.', drill: 'Hurdles with a metronome / clap rhythm', video: '', check: 'general' }
  ]},
{ id: 'hurdles-400', name: '400m Hurdles', category: 'Hurdles', events: ['400H'],
  points: [
    'Stride pattern is planned before the race (commonly 13–15 steps between hurdles) and adjusted as fatigue builds.',
    'Lead-leg swap: train both legs to lead so either can take any hurdle when the pattern shifts.',
    'Hurdles 6–10 decide the race: form must hold when your legs are heavy — stay tall, snap down, no floating.',
    'Pacing: fast but controlled early — going out at 100% effort leaves you empty before hurdle 7.',
    'Between hurdles: sprint form — tall, relaxed, quick feet. The hurdles are interruptions, not the race.',
    'Finish: drive the last hurdle like the first, then run through the line.'
  ],
  faults: [
    { fault: 'Pattern breaking down late', cue: 'Hold the count — shorten or lengthen your steps early, never at the hurdle.', drill: 'Pattern runs over hurdles 6–10 at 90%', video: '', check: 'general' },
    { fault: 'Floating the late hurdles', cue: 'Snap down fast — hips stay level even when tired.', drill: 'Low-height hurdle reps under fatigue', video: '', check: 'general' },
    { fault: 'Chopping steps before a hurdle', cue: 'Trust the pattern — run through the hurdle.', drill: 'Hurdle approach runs with marks', video: '', check: 'overstride' }
  ]},
{ id: 'relay-4x100', name: '4×100m Relay', category: 'Relays', events: ['4x100m'],
  points: [
    'Exchanges happen in a 30m zone. The outgoing runner accelerates on the mark; the incoming runner never slows down.',
    'Blind exchange: the outgoing runner’s hand is steady, thumb down, palm up — the incoming runner pushes the baton UP into the hand.',
    'Marks: the outgoing runner leaves when the incoming runner hits the mark, so the exchange happens at full speed, in the middle of the zone.',
    'Call: the outgoing runner calls “hand” or “stick” when the incoming runner is 2–3 steps out.',
    'Leg order: fastest starter on leg 1, best curve runners on legs 2–3, best finisher on leg 4 — adjust to your team.',
    'Never look back in a blind exchange — trust the mark and the call.'
  ],
  faults: [
    { fault: 'Outgoing runner leaves too early / late', cue: 'Trust your mark — go when you reach it, not early.', drill: 'Exchange reps at 80% with marks', video: '', check: 'general' },
    { fault: 'Hand moving / grabbing for the baton', cue: 'Steady hand, palm up — let the baton come to you.', drill: 'Standing exchanges, 20 reps', video: '', check: 'general' },
    { fault: 'Incoming runner slowing into the zone', cue: 'Run THROUGH the zone — never coast to the exchange.', drill: 'Full-speed zone runs with exchange', video: '', check: 'general' }
  ]},
{ id: 'relay-4x400', name: '4×400m Relay', category: 'Relays', events: ['4x400m'],
  points: [
    'Visual exchange: the outgoing runner watches the incoming runner and takes the baton by hand — no blind grab.',
    'The outgoing runner leaves on the call, takes the baton at speed, and runs the first 100m hard.',
    'Break line: after the first turn, runners cut in — the exchange should put the team in position for the break.',
    'Leg order: a strong starter sets the tone, your best 400m runner often anchors; put a fighter on leg 2–3.',
    'Baton carry: hold it through the whole leg, exchange cleanly — a dropped baton ends the race.',
    'Each leg is a 400m: fast but controlled early, stay fast but relaxed on the backstretch, fight the home straight.'
  ],
  faults: [
    { fault: 'Standing still to receive', cue: 'Take it at speed — roll out on the call.', drill: 'Rolling exchanges at 80%', video: '', check: 'general' },
    { fault: 'Baton fumble on the exchange', cue: 'Firm hand-off — receiver’s hand steady and open.', drill: 'Walk-through exchanges, then build speed', video: '', check: 'general' },
    { fault: 'First 100m too easy after receiving', cue: 'Go — the first 100m after the exchange is free speed.', drill: 'Exchange + 100m hard reps', video: '', check: 'general' }
  ]},
{ id: 'pole-vault', name: 'Pole Vault (Basics)', category: 'Jumps', events: ['Pole Vault'],
  points: [
    'Grip: hands shoulder-width apart, top hand high, pole carried with the tip up and slightly forward.',
    'Approach: a fast, steady sprint (12–18 strides) with the pole carried tall — speed at takeoff is the jump.',
    'Plant: the pole plants in the box as the takeoff foot strikes — the plant and the takeoff happen together.',
    'Takeoff: drive your chest forward and your trail leg long — the pole bends, you swing.',
    'Swing and turn: legs swing up, hips rise, your body turns upside down, then turns to face the bar.',
    'Safety first: always vault into a proper landing mat with a coach present — never vault alone or onto thin mats.'
  ],
  faults: [
    { fault: 'Planting late / under the pole', cue: 'Plant on time — pole and takeoff foot together.', drill: 'Plant drills with a stiff pole, walk-through', video: '', check: 'general' },
    { fault: 'Pulling with the arms instead of swinging', cue: 'Swing long — let the pole do the work.', drill: 'Swing drills on a high bar', video: '', check: 'general' },
    { fault: 'Bailing out / letting go early', cue: 'Stay with the pole — ride it to the top.', drill: 'Short-grip vaults into the mat', video: '', check: 'general' }
  ]},
{ id: 'jump-landing', name: 'Safe Jump Landings', category: 'Jumps', events: ['Long Jump', 'Triple Jump', 'High Jump'],
  points: [
    'Long/triple jump: feet together, heels first, hips drive forward over your feet — never fall backward into the sand.',
    'Arms reach forward at landing to pull your hips through — the landing is an active move, not a crash.',
    'Knees bend on landing to take the impact — never land with straight, stiff legs.',
    'High jump: land on your upper back and shoulders on the mat — never on your neck or head.',
    'Sand landings: keep your hands away from the sand behind your body — falling backward costs distance.',
    'Practice landings from low heights first (low box, short approach) before full-speed jumps.'
  ],
  faults: [
    { fault: 'Falling backward in the sand', cue: 'Hips forward over the feet — reach past your toes.', drill: 'Landing drills from a low box', video: '', check: 'general' },
    { fault: 'Landing with straight, stiff legs', cue: 'Bend the knees — land soft and quiet.', drill: 'Low-box landings with a soft cue', video: '', check: 'general' },
    { fault: 'Landing on the neck (high jump)', cue: 'Upper back and shoulders on the mat — chin tucked.', drill: 'Back-over drills on a mat, no bar', video: '', check: 'general' }
  ]},
{ id: 'shot-put-glide', name: 'Shot Put: Glide', category: 'Throws', events: ['Shot Put'],
  points: [
    'Start: low at the back of the circle, shot glued to your neck, eyes ahead.',
    'Glide: low, fast, and backwards — the driving leg kicks back low while your body stays low.',
    'The driving leg lands under your body, not out in front — the strong finish position is compact.',
    'The blocking leg plants wide and stops hard — the block is what lets your upper body swing through fast.',
    'Shot stays behind the hip until the legs and hips have fired — the arm is last.',
    'Finish tall, blocked, and in the circle — no falling out after release.'
  ],
  faults: [
    { fault: 'Gliding too high / jumping up', cue: 'Stay low — glide, don’t hop.', drill: 'Low glide reps with a pause in the power position', video: '', check: 'general' },
    { fault: 'Driving leg landing out front', cue: 'Leg lands under you — strong finish position.', drill: 'Glide-to-stop drills, no throw', video: '', check: 'general' },
    { fault: 'Shot dropping during the glide', cue: 'Shot glued to the neck until release.', drill: 'Glide reps holding the shot high', video: '', check: 'general' }
  ]},
{ id: 'shot-put-spin', name: 'Shot Put: Rotation', category: 'Throws', events: ['Shot Put'],
  points: [
    'Start: facing away from the marked wedge of ground, shot glued to your neck, weight over the driving leg.',
    'First turn: a fast, low sprint across the circle — your feet stay under your body, the shot stays back.',
    'Strong finish position: same as the glide — wide base, shot behind the hip, elbow high.',
    'Delivery: legs, then hips, then chest, then arm. The arm is LAST in the rotation too.',
    'The spin generates speed, but the throw still comes from the legs and the block — never from spinning the arm.',
    'Finish: block hard, stand tall, stay in the circle.'
  ],
  faults: [
    { fault: 'Spinning too fast / out of control', cue: 'Controlled speed — fast feet, quiet upper body.', drill: 'Slow-motion spins with a pause in the power position', video: '', check: 'general' },
    { fault: 'Arm-first throw after the spin', cue: 'Legs, hips, chest, THEN arm.', drill: 'Standing throws, legs-only focus', video: '', check: 'general' },
    { fault: 'Falling out of the circle', cue: 'Block hard and stand tall — finish in the circle.', drill: 'Power-position throws with a block', video: '', check: 'general' }
  ]},
{ id: 'hammer', name: 'Hammer (Basics)', category: 'Throws', events: ['Hammer'],
  points: [
    'Grip: left hand inside the handle, right hand over it (right-handers) — the hammer hangs from your hands, not gripped tight.',
    'Winds: 2–3 slow turns build rhythm — the hammer swings around your body while your feet stay planted.',
    'Turns: 3–4 turns, each faster than the last — the hammer leads, your body follows, your feet stay quick and low.',
    'Release: the hammer flies on its own line — you stay balanced and in the circle after release.',
    'Safety: never throw without a clear marked area, a cage, and a coach watching. Never chase a hammer that is still moving.',
    'The throw is about rhythm and a wide swing, not muscle — a smooth fast hammer beats a muscled slow one.'
  ],
  faults: [
    { fault: 'Muscling the hammer / tight arms', cue: 'Loose arms — let the hammer orbit.', drill: 'Wind-only reps, no throw', video: '', check: 'general' },
    { fault: 'Feet getting slow / flat', cue: 'Quick, low feet — stay under the hammer.', drill: 'Turn drills without release', video: '', check: 'general' },
    { fault: 'Release too early / too late', cue: 'Release on the line — eyes on the marked wedge of ground.', drill: 'Release-timing reps with a light hammer', video: '', check: 'general' }
  ]},
{ id: 'javelin-approach', name: 'Javelin Approach & Crossover', category: 'Throws', events: ['Javelin'],
  points: [
    'Approach: a fast, steady run — the javelin is carried high above the shoulder, tip slightly down.',
    'Withdrawal: the throwing arm pulls back and long while your legs keep running — the javelin stays behind your shoulder.',
    'Crossover steps (last 5–7 strides): your legs cross over while your arm stays back and your chest stays open.',
    'Block: the left leg plants and stops HARD — your body swings over it like a bow.',
    'Release: throw THROUGH the point, up and out at about 30–35°, elbow high, wrist snaps through the javelin.',
    'Follow-through: your arm finishes across your body; you must not cross the foul line.'
  ],
  faults: [
    { fault: 'Javelin drops during the crossover', cue: 'Javelin stays high and back until the block.', drill: 'Crossover walk-throughs with the javelin back', video: '', check: 'general' },
    { fault: 'No block leg', cue: 'Plant and stop — let your body swing over the block.', drill: 'Block-leg throws from a short approach', video: '', check: 'general' },
    { fault: 'Throwing across the body / low elbow', cue: 'Elbow high, throw through the point.', drill: 'Standing throws, elbow focus', video: '', check: 'general' }
  ]},
{ id: 'distance-800', name: '800m', category: 'Distance', events: ['800m'],
  points: [
    'The 800m is a long sprint, not a short distance race: fast start, controlled middle, hard finish.',
    'First 200m: get out hard and find position — the break line rewards a good start.',
    'Middle 400m: relax into rhythm, run the shortest line, stay out of trouble — this is where the race is set up.',
    'Last 200m: speed up again and fight. The 800m is won by whoever slows down least.',
    'Tactics: position matters — boxed in on the rail with 200m to go is a lost race.',
    'Training: speed (200–400m reps) + staying power (comfortably-hard pace runs + 1000m reps) — the 800m needs both.'
  ],
  faults: [
    { fault: 'Going out too hard and dying at 600m', cue: 'Fast but controlled — save the finish for the last 200.', drill: 'Negative-split 800s in training', video: '', check: 'general' },
    { fault: 'Getting boxed in on the rail', cue: 'Stay on the outside shoulder — keep an escape route.', drill: 'Tactical reps with traffic', video: '', check: 'general' },
    { fault: 'No kick left at 200m', cue: 'Sit, then GO — practice the last-200m switch.', drill: '600m + 200m kick reps', video: '', check: 'general' }
  ]},
{ id: 'distance-1500', name: '1500m / Mile', category: 'Distance', events: ['1500m', 'Mile'],
  points: [
    'Pacing: even splits win — the 1500m punishes both a too-fast start and a too-slow middle.',
    'Position: stay in the top half of the pack, on the outside shoulder, out of trouble.',
    'Middle laps: relaxed, steady, on the shortest line — save energy for the last 400m.',
    'Last 400m: move to the front of the pack before the final turn — the kick starts at 400m, not 100m.',
    'Kick: tall, fast arms, quick feet — the same sprint form, just tired.',
    'Training: comfortably-hard runs + 400–800m intervals (fast runs with rest between) + a weekly long run — the base carries the kick.'
  ],
  faults: [
    { fault: 'Uneven pacing (fast-slow-fast)', cue: 'Even splits — check the clock every lap.', drill: 'Even-pace interval sets', video: '', check: 'general' },
    { fault: 'Sitting at the back of the pack', cue: 'Top half, outside shoulder — never last into the bell.', drill: 'Pack-running reps', video: '', check: 'general' },
    { fault: 'Kicking too late', cue: 'The kick starts at 400m to go, not 100m.', drill: '400m kick reps off a fast 1100m', video: '', check: 'general' }
  ]},
{ id: 'distance-5000', name: '5000m', category: 'Distance', events: ['5000m'],
  points: [
    'The 5000m is a 12.5-lap chess game: patience, position, and a hard last kilometre.',
    'Early laps: settle into rhythm, run the shortest line, stay relaxed — never chase an early break.',
    'Middle: even effort, even splits — the pack does the work; let it.',
    'Last 1000m: move up, cover moves, and get into striking position before the bell.',
    'Last lap: it becomes a sprint — tall, fast arms, quick feet, everything left.',
    'Training: high weekly distance + comfortably-hard runs + 1000m intervals — the 5000m is built in the winter.'
  ],
  faults: [
    { fault: 'Chasing every early move', cue: 'Let the pack work — your race starts at 1000m to go.', drill: 'Patience reps: sit, then move', video: '', check: 'general' },
    { fault: 'Running wide on the turns', cue: 'Run the shortest line — every wide step costs metres.', drill: 'Tangent-running reps', video: '', check: 'general' },
    { fault: 'No kick after 4000m', cue: 'Save the kick — the last lap is a sprint.', drill: '1000m repeats finishing with a 400m kick', video: '', check: 'general' }
  ]}
];
function kbById(id){ for(var i = 0; i < KB.length; i++) if(KB[i].id === id) return KB[i]; return null; }
function kbCategories(){
  var out = [];
  KB.forEach(function(e){ if(out.indexOf(e.category) === -1) out.push(e.category); });
  return out;
}
window.TrackKB = { all: KB, byId: kbById, categories: kbCategories };
})();
