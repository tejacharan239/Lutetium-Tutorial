// The campaign, as data. Twelve missions in three acts: Aske, a city on a bay, on the day after the attack.
// {A} {B} are places found on the map at the start of the mission. Texts are what the player reads while flying: short.
// say: [speaker, line]. T = Aske Tower. Parameters of the parts: parts.js. jet: enemy fighters (src/bandit); they get milder after every loss.
const T='TOWER',R1='RELIEF ONE',ST='FIELD HOSPITAL',FE='FERRY',YOU='KESTREL';
export const ACTS=['THE LAST JET','OPEN THE ROADS','FIRST LIGHT'];
const noHits={text:'TAKE NO DAMAGE',ok:s=>!s.hits},HOME={do:'home',text:'FLY LOW OVER THE RUNWAY',why:'IT REARMS AND REPAIRS THE JET'};
export const CAMPAIGN=[
{id:'c1',act:0,title:'THE LAST JET',level:0,wx:0,start:'runway',par:[50,85],
 brief:'The city was hit in the night. Two scout drones are choosing targets for the next attack. Yours is the only jet left.',
 bonus:{text:'USE THE GUN ONLY',ok:s=>!s.shots},
 places:{A:[['stadium','interchange','park','tanks'],{min:2200,max:6500,open:true}]},groups:{scouts:{air:2,ahead:3900,alt:260,calm:true},third:{air:1,at:'A',alt:280,calm:true}},
 stages:[{do:'takeoff',text:'TAKE OFF',say:[[T,'KESTREL, ASKE TOWER. YOU ARE THE ONLY JET WE HAVE LEFT. TAKE OFF WHEN READY.']]},
  {do:'kill',group:'scouts',text:'SHOOT DOWN THE SCOUT DRONES',why:'THEY ARE CHOOSING TARGETS IN THE CITY',say:[[T,'TWO SCOUT DRONES AHEAD. FOLLOW THE ORANGE MARKERS.'],[T,'HOLD ONE IN FRONT OF YOU UNTIL IT SAYS LOCK, THEN FIRE A MISSILE. OR GET CLOSE AND USE THE GUN.']],beats:[{got:1,say:[[T,'GOOD HIT. ONE LEFT.']]}]},
  {do:'kill',group:'third',text:'SHOOT DOWN THE THIRD SCOUT AT {A}',why:'IT IS ALREADY SENDING PICTURES HOME',say:[[T,'WE MISSED ONE. A THIRD SCOUT IS CIRCLING OVER {A}. FOLLOW THE MARKER.']]},
  {...HOME,say:[[T,'SKY IS CLEAR. COME HOME: ONE LOW PASS OVER THE RUNWAY AND THE CREW REARMS YOU.']]}],
 end:[[T,'FIRST GOOD NEWS TODAY. WELCOME BACK, KESTREL.']]},

{id:'c2',act:0,title:'HUNTERS',level:1,wx:62,start:'air',par:[110,170],places:{A:[['park','station','stadium'],{min:3000,max:8000,open:true}]},
 brief:'They know about you now. Armed drones are hunting over the city. They fire missiles: learn to throw them off with flares.',
 bonus:noHits,groups:{pair:{air:2,at:'A',alt:300},ambush:{air:3,behind:2300,alt:320}},
 stages:[{do:'kill',group:'pair',text:'SHOOT DOWN THE HUNTERS OVER {A}',why:'THEY FIRE AT ANYTHING THAT FLIES',say:[[T,'TWO ARMED DRONES OVER {A}.'],[T,'WHEN IT SAYS MISSILE: DROP FLARES WITH {FLR} AND TURN HARD.']]},
  {do:'kill',group:'ambush',text:'THREE MORE BEHIND YOU. SHOOT THEM DOWN',why:'IT WAS A TRAP',say:[[T,'KESTREL, BEHIND YOU! THREE MORE COMING IN. TURN AND FIGHT.']]},
  {...HOME,say:[[T,'THAT WAS A TRAP AND YOU GOT OUT OF IT. COME HOME AND REARM.']]}],
 end:[[T,'THEY WILL THINK TWICE NOW. REST FIVE MINUTES.']]},

{id:'c3',act:0,title:'UNDER THE RADAR',level:1,wx:100,start:'air',par:[75,125],places:{A:[['tanks','port','interchange','stadium'],{min:2500,max:7500,open:true}],B:[['station','park','stadium','power','wheel'],{min:2500,max:8500,open:true}]},
 brief:'A missile launcher guards {A}. No relief aircraft can land until it is gone. Launchers cannot see a jet below 100 metres.',
 bonus:{text:'NEVER LET THE RADAR LOCK YOU',ok:s=>!s.locked},groups:{sam:{ground:['sam'],at:'A',rad:420},second:{ground:['sam'],at:'B',rad:420}},
 stages:[{do:'goto',at:'sam0',rad:2300,below:true,text:'FLY LOW TOWARDS {A}',why:'BELOW 100 M THE LAUNCHER CANNOT SEE YOU',also:['sam'],say:[[T,'A LAUNCHER AT {A} COVERS THE WHOLE APPROACH. STAY BELOW 100 METRES AND IT IS BLIND.']]},
  {do:'kill',group:'sam',text:'DESTROY THE LAUNCHER AT {A}',why:'POP UP, LOCK, FIRE, GO LOW AGAIN',say:[[T,'YOU ARE CLOSE. CLIMB A LITTLE, LOCK, FIRE, THEN STAY LOW.']]},
  {do:'kill',group:'second',text:'DESTROY THE SECOND LAUNCHER AT {B}',why:'IT JUST SWITCHED ITS RADAR ON',say:[[T,'HOLD ON. A SECOND LAUNCHER JUST WOKE UP AT {B}. STAY LOW AND GET THAT ONE TOO.']]},
  {...HOME,say:[[T,'BOTH LAUNCHERS ARE BURNING. THE RELIEF FLIGHT CAN START. COME HOME LOW AND FAST.']]}],
 end:[[T,'NICE WORK. THEY NEVER KNEW WHERE YOU CAME FROM.']]},

{id:'c4',act:0,title:'ROADBLOCK',level:1,wx:150,start:'air',par:[110,170],places:{A:['route']},
 brief:'Their ground troops are on the road to {A}. If they cross it, the hospital is next. Stop every vehicle, then bring the jet down for a real landing.',
 bonus:{text:'USE THE GUN ONLY',ok:s=>!s.shots},
 stages:[{do:'convoy',route:'A',time:165,kinds:['convoy','tank','convoy'],text:'STOP THE CONVOY BEFORE {A}',why:'IF THEY CROSS, THE HOSPITAL IS NEXT',fail:'THE CONVOY CROSSED THE BRIDGE',say:[[T,'THREE VEHICLES ON THE ROAD TO {A}. STOP THEM BEFORE THEY CROSS.'],[T,'DIVE GENTLY, GUN FROM ONE KILOMETRE, PULL UP EARLY.']]},
  {do:'land',text:'LAND AT THE AIRPORT',why:'THE CREW NEEDS A LOOK AT THE ENGINE',say:[[T,'ROAD IS CLOSED. NOW BRING HER DOWN, WE NEED TO LOOK AT THAT ENGINE.']]}],
 end:[[T,'WHEELS DOWN. THE CREW IS ON ITS WAY TO YOU.']]},

{id:'c5',act:1,title:'NARROW WAYS',level:2,wx:205,start:'air',par:[135,210],
 brief:'Rescue teams must know which bridges and underpasses still stand. The camera only sees them from inside. Fly through three of them.',
 bonus:{text:'NOT A SCRATCH ON THE JET',ok:s=>!s.scrapes&&!s.hits},groups:{tail:{jet:[{style:'rookie',skill:.05,missiles:0,flares:0,name:'FIGHTER'}],behind:2600,alt:380}},
 stages:[{do:'gates',n:3,collapse:2,collapseSay:'LOOK OUT AHEAD! A WALL IS COMING DOWN.',text:'FLY THROUGH THE MARKED GAPS',why:'RESCUE TEAMS NEED TO KNOW WHAT STILL STANDS',say:[[T,'FIRST THE LINE-UP POINT, THEN STRAIGHT THROUGH THE GAP. THROTTLE BACK A LITTLE.']],beats:[{got:1,say:[[T,'GOOD PICTURE. THAT ROUTE IS OPEN.']]}]},
  {do:'kill',group:'tail',text:'SHOOT DOWN THE FIGHTER THAT FOLLOWS YOU',why:'IT MUST NOT FIND THE RESCUE TEAMS',say:[[T,'SOMEBODY FOLLOWS YOU. THAT IS NO DRONE, THERE IS A PILOT IN IT.'],[T,'IT ONLY HAS A GUN. TURN TOWARDS IT, OR TAP FLIP, AND GET BEHIND IT.']]},
  {...HOME,say:[[T,'THE TEAMS ARE MOVING. BRING THE PICTURES HOME.']]}],
 end:[[T,'ELEVEN PEOPLE OUT ALREADY, BECAUSE OF YOUR PICTURES.']]},

{id:'c6',act:1,title:'RELIEF FLIGHT',level:2,wx:300,start:'air',par:[200,225],
 brief:'The first transport with medicine and doctors is coming in from the bay. It is slow and it cannot defend itself. Bring it to the runway.',
 bonus:{text:'TRANSPORT ABOVE 70 %',ok:s=>s.hp>=.7},assets:{relief:'transport'},
 stages:[{do:'goto',asset:'relief',at:'relief',rad:1500,show:0,tag:'MEET',text:'MEET THE TRANSPORT OVER THE BAY',why:'IT WAITS FOR YOU BEFORE IT COMES IN',say:[[R1,'KESTREL, RELIEF ONE. FORTY TONS OF MEDICINE AND NO GUNS. WE WAIT FOR YOU HERE.']]},
  {do:'guard',asset:'relief',short:'TRANSPORT',tag:'RELIEF ONE',text:'PROTECT THE TRANSPORT UNTIL IT LANDS',why:'DRONES GO FOR THE TRANSPORT, NOT FOR YOU',fail:'THE TRANSPORT WAS SHOT DOWN',lowSay:'WE ARE LOSING FUEL! GET THEM OFF US!',
   waves:[{at:.12,air:2,say:[[T,'TWO DRONES HEADING FOR THE TRANSPORT. GET BETWEEN THEM.']]},{at:.45,air:2,side:-1,say:[[R1,'MORE OF THEM, OTHER SIDE!']]},{at:.74,air:1,guard:1,say:[[T,'LAST PAIR. HOLD THEM OFF UNTIL IT IS DOWN.']]}],say:[[R1,'GOOD TO SEE YOU. TURNING IN NOW, STAY CLOSE.']]}],
 end:[[R1,'WHEELS ON THE GROUND. WE OWE YOU ONE, KESTREL.']]},

{id:'c7',act:1,title:'BLIND THE BELT',level:3,wx:250,start:'air',par:[180,260],places:{A:[['port','tanks','stadium','interchange'],{min:2500,max:8000,open:true}]},
 brief:'Three launchers in a ring around {A}, all fed by one radar. Take out the radar and they are blind, until a spare one is running.',
 bonus:{text:'NEVER LET THE RADAR LOCK YOU',ok:s=>!s.locked},groups:{radar:{ground:['radar'],at:'A',rad:380},belt:{ground:['sam','sam','sam'],at:'A',rad:900,gap:300,link:'radar'},flak:{ground:['aaa'],at:'A',rad:500}},
 stages:[{do:'kill',group:'radar',also:['belt'],text:'DESTROY THE RADAR AT {A}',why:'WITHOUT IT THE THREE LAUNCHERS ARE BLIND',say:[[T,'THREE LAUNCHERS, ONE RADAR. COME IN BELOW 100 METRES AND HIT THE RADAR FIRST.']]},
  {do:'kill',group:'belt',also:['flak'],wake:120,text:'DESTROY THE LAUNCHERS WHILE THEY ARE BLIND',why:'A SPARE RADAR STARTS IN TWO MINUTES',say:[[T,'RADAR IS DOWN, THEY ARE BLIND. TWO MINUTES BEFORE THE SPARE ONE RUNS.'],[T,'ONE GUN STILL FIRES BY EYE. DO NOT FLY STRAIGHT.']]},
  {...HOME,say:[[T,'THE BELT IS GONE. THE BAY IS OPEN. COME HOME.']]}],
 end:[[T,'SHIPS CAN MOVE AGAIN. THAT CHANGES EVERYTHING.']]},

{id:'c8',act:1,title:'WHITE ROOFS',level:3,wx:425,start:'air',par:[180,270],places:{A:[['park','cathedral','station','stadium'],{min:1500,max:7000,open:true}],B:[['interchange','tanks','stadium','port'],{min:2000,max:8000,open:true}]},
 brief:'The field hospital at {A} is full. Drones have been sent against it, and a storm is moving in that will hide them.',
 bonus:{text:'HOSPITAL ABOVE 70 %',ok:s=>s.hp>=.7},assets:{hospital:'hospital'},groups:{trucks:{ground:['convoy','radar','convoy'],at:'B',rad:350,gap:28},flak:{ground:['aaa'],at:'B',rad:420}},
 stages:[{do:'guard',asset:'hospital',short:'HOSPITAL',tag:'HOSPITAL',text:'PROTECT THE HOSPITAL AT {A}',why:'FOUR HUNDRED PEOPLE CANNOT BE MOVED',fail:'THE HOSPITAL WAS HIT TOO HARD',lowSay:'WE HAVE FIRES IN TWO WARDS. PLEASE HURRY.',say:[[ST,'KESTREL, WE HAVE FOUR HUNDRED PEOPLE IN TENTS HERE AND NOWHERE TO GO.']],
   waves:[{gap:1,air:2,say:[[T,'TWO DRONES INBOUND FOR THE HOSPITAL. STAY NEAR IT.']]},{gap:9,air:2,side:-1,say:[[T,'SECOND PAIR FROM THE OTHER SIDE. THE STORM IS HIDING THEM.']]},{gap:9,air:2,guard:1,side:1,say:[[T,'THREE MORE. ONE OF THEM IS AFTER YOU.']]}]},
  {do:'kill',group:'trucks',also:['flak'],text:'DESTROY THE DRONE TRUCKS AT {B}',why:'THE DRONES ARE GUIDED FROM THERE',say:[[T,'WE FOUND WHERE THEY ARE GUIDED FROM: TRUCKS AT {B}. END THIS.']]}],
 end:[[ST,'IT IS QUIET. THANK YOU. EVERYBODY HERE THANKS YOU.']]},

{id:'c9',act:2,title:'NIGHT SCRAMBLE',level:4,wx:500,start:'runway',par:[145,220],
 brief:'Night, storm, and raiders on their way to the airport. If the fuel burns, you never fly again. Get off the ground.',
 bonus:noHits,assets:{fuel:'depot'},
 stages:[{do:'takeoff',text:'TAKE OFF NOW',why:'RAIDERS ARE ONE MINUTE OUT',assets:['fuel'],say:[[T,'RAID WARNING! FOUR DRONES HEADING FOR OUR FUEL. GO, GO, GO.']]},
  {do:'guard',asset:'fuel',short:'FUEL DEPOT',tag:'FUEL',text:'PROTECT THE FUEL DEPOT',why:'WITHOUT FUEL THERE IS NO MORE KESTREL',fail:'THE FUEL IS BURNING',lowSay:'WE ARE ON FIRE DOWN HERE! KEEP THEM AWAY!',say:[[T,'THEY COME FROM THE CITY SIDE. WATCH YOUR MAP, YOU WILL NOT SEE THEM IN THIS RAIN.']],
   waves:[{gap:0,air:2,far:3600},{gap:4,air:2,side:-1,far:3400,say:[[T,'SECOND PAIR, OTHER SIDE.']]},{gap:4,air:1,far:3400,jet:[{style:'rookie',skill:.12,missiles:1,flares:1,name:'FIGHTER'}],say:[[T,'ONE MORE DRONE, AND A FIGHTER THAT IS AFTER YOU. THESE ARE THE LAST.']]}]},
  {do:'land',text:'LAND IN THE STORM',why:'NO MORE FUEL TO WASTE TONIGHT',say:[[T,'ALL DOWN. LAND WHILE YOU CAN STILL SEE THE LIGHTS.']]}],
 end:[[T,'STILL HERE. ALL OF US. GET SOME SLEEP.']]},

{id:'c10',act:2,title:'DOWN THE RIVER',level:4,wx:75,start:'river',par:[105,165],places:{A:[['port','lighthouse','tanks','dam'],{min:2500,max:9500}],B:[['tanks','interchange','stadium','park'],{min:2000,max:8500,open:true}]},
 brief:'Their command post is at {A}, their drone field at {B}. Follow the river below the radar, photograph both from close up, and get out before they wake.',
 bonus:{text:'STAY BELOW THE RADAR ALL THE WAY',ok:s=>!s.locked},groups:{post:{ground:['radar','tank','convoy'],at:'A',rad:350,gap:26},field:{ground:['convoy','convoy','radar'],at:'B',rad:350,gap:26},belt:{ground:['sam','sam'],at:'A',rad:900,gap:400},chase:{air:3,ahead:2700,alt:260}},
 stages:[{do:'goto',river:'A',rad:520,below:true,also:['belt'],text:'FOLLOW THE RIVER BELOW THE RADAR',why:'THE BANKS HIDE YOU FROM TWO LAUNCHERS',say:[[T,'NO LIGHTS, NO RADIO. FOLLOW THE RIVER AND STAY BELOW 100 METRES.']]},
  {do:'goto',at:'post0',also:['post','belt'],rad:420,alt:190,photo:true,show:12,tag:'PICTURE',low:'LOWER FOR THE PICTURE',text:'PHOTOGRAPH THE COMMAND POST AT {A}',why:'FLY RIGHT OVER IT, BELOW 190 M',say:[[T,'THE POST IS AHEAD. RIGHT OVER IT, LOW, AND WE HAVE OUR PICTURE.']]},
  {do:'goto',at:'field0',also:['field'],rad:420,alt:190,photo:true,show:12,tag:'PICTURE',low:'LOWER FOR THE PICTURE',text:'PHOTOGRAPH THE DRONE FIELD AT {B}',why:'ONE MORE PICTURE, THEN HOME',say:[[T,'GOT IT. NOBODY NOTICED. NOW THE DRONE FIELD AT {B}, SAME WAY.']]},
  {do:'away',at:'field0',group:'chase',dist:4300,text:'GET OUT WITH THE PICTURES',why:'NOW THEY KNOW YOU ARE THERE',say:[[T,'GOT IT. BUT NOW THEY ARE AWAKE: THREE DRONES. GET OUT OF THERE.']]}],
 end:[[T,'WE CAN SEE EVERYTHING. TOMORROW WE END THIS.']]},

{id:'c11',act:2,title:'DOWNTOWN',level:5,wx:225,start:'air',par:[150,240],armor:.65,places:{A:[['tower'],{min:1000,max:9000}]},
 brief:'One of their pilots has shot down everyone who ever met them. We only know the call sign: JACKDAW. Today JACKDAW waits over the towers, for you.',
 bonus:{text:'NO MORE THAN 3 MISSILES',ok:s=>s.shots<=3},groups:{wing:{air:2,at:'A',alt:470,rad:700}},
 stages:[{do:'kill',group:'wing',text:'SHOOT DOWN THE ESCORT OVER DOWNTOWN',why:'CLEAR THE SKY BEFORE THE ACE COMES',say:[[T,'TWO DRONES OVER THE TOWERS. JACKDAW IS NOT FAR.']]},
  {do:'fight',at:'A',merge:3600,y:560,foes:[{style:'ace',skill:.52,missiles:2,flares:4,name:'JACKDAW'}],text:'DEFEAT JACKDAW',why:'FLARES STOP YOUR MISSILES. GET BEHIND AND USE THE GUN',say:[['JACKDAW','KESTREL. SO YOU ARE THE ONE. NO ESCORT, NO TRICKS. JUST US.'],[T,'STAY ABOVE THE ROOFS. GOOD LUCK, KESTREL.']]},
  {...HOME,say:[[T,'JACKDAW IS DOWN. I DID NOT THINK I WOULD EVER SAY THAT. COME HOME.']]}],
 end:[[T,'THE SKY OVER THE CITY IS OURS.']]},

{id:'c12',act:2,title:'FIRST LIGHT',level:5,wx:35,start:'air',par:[370,450],places:{A:[['port','tanks','lighthouse'],{min:2500,max:9000,open:true}]},
 brief:'The last ferry leaves {A} with six hundred people. They will throw everything they have left at it. Hold until it reaches the open sea.',
 bonus:{text:'FERRY ABOVE 60 %',ok:s=>s.hp>=.6},assets:{ferry:'ferry'},groups:{sams:{ground:['sam','sam'],at:'A',rad:800,gap:300},flak:{ground:['aaa'],at:'A',rad:600}},
 stages:[{do:'kill',group:'sams',also:['flak'],assets:['ferry'],text:'DESTROY THE LAUNCHERS AT {A}',why:'THE FERRY CANNOT LEAVE UNDER THEIR GUNS',say:[[FE,'KESTREL, SIX HUNDRED PEOPLE ON BOARD AND TWO LAUNCHERS LOOKING AT US.'],[T,'CLEAR THE HARBOUR. THEN THEY CAN SAIL.']]},
  {do:'guard',asset:'ferry',short:'FERRY',tag:'FERRY',text:'PROTECT THE FERRY TO THE OPEN SEA',why:'THIS IS EVERYTHING THEY HAVE LEFT',fail:'THE FERRY WAS SUNK',lowSay:'WE ARE HIT AND TAKING WATER. STAY WITH US!',say:[[FE,'LINES ARE OFF. WE ARE MOVING.']],
   waves:[{at:.02,air:2},{at:.27,air:2,side:-1,say:[[T,'TWO MORE, OTHER SIDE.']]},{at:.52,air:2,guard:1,say:[[FE,'LOOK OVER THE BAY. THE SUN IS COMING UP.'],[T,'THREE MORE. HOLD ON, KESTREL.']]},{at:.76,air:1,wing:1,jet:[{style:'veteran',skill:.35,missiles:1,flares:2,name:'FIGHTER'}],say:[[T,'LAST TWO. ONE IS A FIGHTER. THIS IS IT.'],['SPARROW','KESTREL, SPARROW. THEY FIXED THE SECOND JET. I AM RIGHT BESIDE YOU.']]}]},
  {do:'land',text:'COME HOME. LAND',why:'IT IS OVER',say:[[FE,'OPEN SEA. ALL SIX HUNDRED. THANK YOU, KESTREL.'],[T,'IT IS OVER. NOTHING ON THE RADAR. BRING HER HOME.']]}],
 end:[[T,'WELCOME HOME, KESTREL. LOOK AT THAT MORNING.']]}];

// ---- free patrol: the same blocks, mixed. Each maker gets (r, level) and returns a mission sheet.
const PLACE={open:true,min:1800,max:7500},GROUND=['tanks','port','stadium','interchange','park','power','wind','station'],AIR=['park','stadium','bridge','power','wheel','cathedral','station','interchange','port'];
const mix=(r,a)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
export const FREE={
 intercept:(r,l)=>({title:'INTERCEPT',par:[70,120],groups:{g:{jet:Array.from({length:l>4?2:1},(_,i)=>({style:l>5?'veteran':'rookie',skill:Math.min(.6,.04+l*.06-i*.1),missiles:l>3?1:0,flares:Math.min(3,2+(l>>2)),name:i?'FIGHTER 2':'FIGHTER'})),ahead:4600,alt:480}},stages:[{do:'kill',group:'g',text:l>4?'INTERCEPT TWO ENEMY FIGHTERS':'INTERCEPT THE ENEMY FIGHTER',why:'IT IS LOOKING FOR RELIEF FLIGHTS',say:[[T,'FAST CONTACT AHEAD, THAT IS A FIGHTER. TURN IN AND GET BEHIND IT.']]}]}),
 patrol:(r,l)=>({title:'AIR PATROL',par:[60,105],places:{A:[mix(r,AIR),{min:1500,max:6500,open:true}]},groups:{g:{air:Math.min(4,2+(l>>1)),at:'A',alt:290}},stages:[{do:'kill',group:'g',text:'SHOOT DOWN THE DRONES OVER {A}',why:'THEY ARE HUNTING RESCUE FLIGHTS',say:[[T,'DRONES OVER {A}. GO AND MEET THEM.']]}]}),
 strike:(r,l)=>({title:'LAUNCHER STRIKE',par:[65,115],places:{A:[mix(r,GROUND),PLACE]},groups:{g:{ground:l>4?['sam','sam','sam']:l>1?['sam','sam']:['sam'],at:'A',rad:500,gap:150},f:{ground:l>2?['aaa']:[],at:'A',rad:400}},stages:[{do:'kill',group:'g',also:['f'],text:l>1?'DESTROY THE LAUNCHERS AT {A}':'DESTROY THE LAUNCHER AT {A}',why:'STAY BELOW 100 M UNTIL YOU ARE CLOSE',say:[[T,'NEW LAUNCHER ACTIVITY AT {A}. GO IN LOW.']]}]}),
 convoy:(r,l)=>({title:'CONVOY',par:[80,135],places:{A:['route']},stages:[{do:'convoy',route:'A',time:Math.max(105,140-l*4),kinds:l>3?['convoy','tank','convoy','tank','convoy']:['convoy','tank','convoy'],text:'STOP THE CONVOY BEFORE {A}',why:'NOTHING MAY REACH THE CITY',half:'THEY ARE HALF WAY.',fail:'THE CONVOY GOT THROUGH',say:[[T,'VEHICLES ON THE ROAD TO {A}. STOP THEM.']]}]}),
 run:(r,l)=>({title:'LOW RUN',par:[80,135],stages:[{do:'gates',n:Math.min(5,3+(l>>2)),collapse:l>2?2:-1,collapseSay:'LOOK OUT AHEAD! IT IS COMING DOWN.',text:'FLY THROUGH THE MARKED GAPS',why:'CHECK THE ROUTES FOR THE RESCUE TEAMS',say:[[T,'WE NEED FRESH PICTURES OF THE ROUTES. THROUGH THE GAPS, PLEASE.']]}]}),
 belt:(r,l)=>({title:'BLIND THE BELT',par:[100,165],places:{A:[mix(r,GROUND),PLACE]},groups:{radar:{ground:['radar'],at:'A',rad:350},belt:{ground:l>3?['sam','sam','sam']:['sam','sam'],at:'A',rad:850,gap:280,link:'radar'}},stages:[{do:'kill',group:'radar',also:['belt'],text:'DESTROY THE RADAR AT {A}',why:'IT GUIDES THE LAUNCHERS AROUND IT',say:[[T,'ONE RADAR AT {A} FEEDS SEVERAL LAUNCHERS. BLIND THEM FIRST.']]},{do:'kill',group:'belt',wake:110,text:'DESTROY THE LAUNCHERS WHILE THEY ARE BLIND',why:'A SPARE RADAR STARTS SOON',say:[[T,'THEY ARE BLIND. BE QUICK.']]}]}),
 defend:(r,l)=>({title:'WHITE ROOFS',par:[100,160],places:{A:[['park','cathedral','station','stadium'],{min:1500,max:7000,open:true}]},assets:{hospital:'hospital'},stages:[{do:'guard',asset:'hospital',short:'HOSPITAL',tag:'HOSPITAL',text:'PROTECT THE HOSPITAL AT {A}',why:'NOBODY THERE CAN BE MOVED',fail:'THE HOSPITAL WAS HIT TOO HARD',say:[[ST,'FIELD HOSPITAL AT {A}. WE SEE DRONES. PLEASE HELP.']],waves:[{gap:1,air:2},{gap:5,air:2,side:-1,guard:l>2?1:0}]}]}),
 escort:(r,l)=>({title:'RELIEF FLIGHT',par:[200,225],assets:{relief:'transport'},stages:[{do:'goto',asset:'relief',at:'relief',rad:1500,show:0,tag:'MEET',text:'MEET THE TRANSPORT OVER THE BAY',why:'IT WAITS FOR YOU',say:[[R1,'KESTREL, RELIEF FLIGHT IS WAITING FOR YOU OVER THE BAY.']]},{do:'guard',asset:'relief',short:'TRANSPORT',tag:'RELIEF',text:'PROTECT THE TRANSPORT UNTIL IT LANDS',why:'IT HAS NO GUNS',fail:'THE TRANSPORT WAS SHOT DOWN',waves:[{at:.12,air:2},{at:.5,air:2,side:-1,guard:l>3?1:0}],say:[[R1,'WE ARE TURNING IN. STAY CLOSE.']]}]}),
 photo:(r,l)=>({title:'LOW PASS',par:[55,100],places:{A:[mix(r,GROUND),PLACE]},groups:{post:{ground:['convoy','tank'],at:'A',rad:350,gap:26},belt:{ground:l>2?['sam','sam']:['sam'],at:'A',rad:800,gap:400}},stages:[{do:'goto',at:'post0',also:['post','belt'],rad:420,alt:190,photo:true,below:true,show:12,tag:'PICTURE',low:'LOWER FOR THE PICTURE',text:'PHOTOGRAPH THE VEHICLES AT {A}',why:'COME IN BELOW 100 M, A LAUNCHER GUARDS THEM',say:[[T,'WE NEED A PICTURE OF WHAT STANDS AT {A}. STAY LOW, THEY HAVE A LAUNCHER.']]}]}),
};
