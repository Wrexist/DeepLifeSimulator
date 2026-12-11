import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Metres, Y-up, front = +Z. Materials and geometry are shared for compact GLBs.
export const palette = { chalk: '#E8E0D0', cream: '#FAF3DF', teal: '#346862', sage: '#93AA8C', clay: '#B97455', oak: '#AD8052', dark: '#293D43', gold: '#C5A363', glass: '#B4D5D1', leaf: '#597454', paper: '#E8D0A5' };
const materials = new Map(), geometries = new Map();
function material(color, metalness = 0) {
  const key = color + metalness;
  if (!materials.has(key)) materials.set(key, new T.MeshStandardMaterial({ color: palette[color] || color, roughness: metalness ? 0.32 : 0.72, metalness }));
  return materials.get(key);
}
function geometry(key, create) { if (!geometries.has(key)) geometries.set(key, create()); return geometries.get(key); }
function part(parent, geo, color, pos, name, metalness = 0) {
  const mesh = new T.Mesh(geo, material(color, metalness));
  mesh.position.set(...pos); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}
function box(p, size, pos, color, name, radius = 0.045) {
  const r = Math.min(radius, ...size.map(n => n / 3));
  return part(p, geometry('box' + size + r, () => new RoundedBoxGeometry(...size, 2, r)), color, pos, name);
}
function cyl(p, top, bottom, height, pos, color, name, metalness = 0) {
  return part(p, geometry(`cyl${top},${bottom},${height}`, () => new T.CylinderGeometry(top, bottom, height, 16)), color, pos, name, metalness);
}
function ball(p, size, pos, color, name) {
  const b = part(p, geometry('sphere', () => new T.SphereGeometry(1, 16, 10)), color, pos, name); b.scale.set(...size); return b;
}
function torus(p, radius, tube, pos, color, name) {
  return part(p, geometry(`torus${radius},${tube}`, () => new T.TorusGeometry(radius, tube, 8, 24)), color, pos, name, 0.55);
}
function group(name) { const g = new T.Group(); g.name = name; return g; }
function put(p, obj, x, z, angle = 0, s = 1, y = 0) { obj.position.set(x, y, z); obj.rotation.y = angle; obj.scale.setScalar(s); p.add(obj); return obj; }
function legs(p, width, depth, height, color = 'oak') {
  for (const x of [-1, 1]) for (const z of [-1, 1]) cyl(p, .035, .045, height, [x * width / 2, height / 2, z * depth / 2], color, 'leg');
}
export function plant() {
  const g = group('potted-plant'); cyl(g, .23, .16, .35, [0,.175,0], 'clay', 'ceramic-pot');
  cyl(g, .204, .204, .015, [0,.35,0], 'dark', 'soil');
  cyl(g, .025, .03, .68, [0,.65,0], 'oak', 'stem');
  for (let i=0;i<7;i++) { const a=i*2.4, h=.56+i*.075; const b=ball(g,[.21,.09,.12],[Math.cos(a)*.14,h,Math.sin(a)*.14],i%2?'sage':'leaf','leaf'); b.rotation.set(.15,a,.25); }
  return g;
}
export function sofa() {
  const g=group('sofa'); legs(g,1.85,.62,.19,'dark');
  box(g,[2.12,.24,.84],[0,.3,0],'teal','frame');
  box(g,[2.12,.7,.21],[0,.68,-.34],'teal','back');
  for(const x of [-.98,.98]) box(g,[.2,.48,.87],[x,.55,0],'teal','arm');
  for(const x of [-.46,.46]) { box(g,[.87,.15,.61],[x,.48,.055],'sage','seat-cushion'); box(g,[.83,.4,.15],[x,.76,-.18],'sage','back-cushion'); }
  box(g,[.3,.28,.12],[-.66,.7,.02],'cream','throw-pillow').rotation.z=.18;
  return g;
}
export function bed() {
  const g=group('single-bed'); legs(g,1.02,1.9,.22);
  box(g,[1.2,.22,2.1],[0,.3,0],'oak','bed-frame'); box(g,[1.15,.2,2.02],[0,.51,0],'cream','mattress');
  box(g,[1.24,.93,.14],[0,.62,-1.02],'oak','headboard');
  box(g,[1.17,.09,1.42],[0,.66,.28],'sage','duvet');
  box(g,[.8,.13,.4],[0,.68,-.67],'cream','pillow');
  box(g,[1.18,.055,.35],[0,.725,.62],'teal','folded-blanket'); return g;
}
export function laptop() {
  const g=group('laptop'); box(g,[.52,.035,.34],[0,.025,0],'dark','keyboard-base',.012);
  for(let row=0;row<3;row++) box(g,[.4,.007,.025],[0,.047,-.07+row*.045],'sage','key-row',.003);
  box(g,[.51,.33,.028],[0,.2,-.145],'dark','display-shell',.015).rotation.x=-.13;
  box(g,[.45,.265,.008],[0,.205,-.122],'glass','screen',.005).rotation.x=-.13; return g;
}
export function lamp() {
  const g=group('desk-lamp'); cyl(g,.13,.15,.04,[0,.02,0],'teal','base');
  cyl(g,.018,.018,.43,[0,.25,0],'gold','stem',.35);
  cyl(g,.08,.18,.18,[0,.48,0],'teal','shade'); cyl(g,.15,.15,.015,[0,.395,0],'cream','diffuser'); return g;
}
export function desk() {
  const g=group('work-desk'); legs(g,1.32,.6,.7,'dark'); box(g,[1.5,.09,.8],[0,.745,0],'oak','desktop');
  put(g,laptop(),.12,0,0,1,.79); put(g,lamp(),-.53,-.16,0,.75,.79);
  box(g,[.28,.035,.23],[.52,.81,.2],'cream','notebook',.012); return g;
}
export function chair() {
  const g=group('chair'); legs(g,.37,.4,.43,'oak'); box(g,[.5,.09,.5],[0,.47,0],'teal','seat');
  box(g,[.5,.47,.085],[0,.69,-.22],'teal','back'); return g;
}
export function coffeeTable() {
  const g=group('coffee-table'); legs(g,.9,.52,.36); box(g,[1.1,.08,.72],[0,.4,0],'oak','top');
  box(g,[.27,.045,.32],[-.2,.465,.03],'clay','book',.01); box(g,[.27,.035,.32],[-.17,.505,.025],'cream','book',.01);
  cyl(g,.065,.05,.11,[.25,.495,.08],'cream','cup');torus(g,.034,.012,[.318,.505,.08],'cream','handle'); return g;
}
export function keyring() {
  const g=group('house-keys');torus(g,.2,.026,[0,.3,0],'gold','keyring');
  for(const x of [-.1,.1]) {torus(g,.065,.025,[x,.15,.035],'gold','key-bow');box(g,[.055,.3,.04],[x,-.06,.035],'gold','key-shaft',.008);box(g,[.13,.045,.04],[x+.035,-.17,.035],'gold','key-tooth',.008);}
  g.rotation.z=-.3;return g;
}
export function briefcase() {
  const g=group('work-bag');box(g,[.82,.56,.22],[0,.32,0],'clay','leather-case',.08);
  const handle=torus(g,.13,.03,[0,.67,0],'dark','handle');handle.scale.y=.7;
  box(g,[.84,.15,.23],[0,.49,0],'oak','flap');box(g,[.08,.095,.025],[0,.45,.13],'gold','clasp',.012); return g;
}
function shell(name, wallColor='chalk') {
  const g=group(name); box(g,[4.1,.18,3.65],[0,-.09,0],'cream','foundation',.14);
  box(g,[4,.09,3.55],[0,.045,0],'oak','floor',.05);
  box(g,[4,.0+1.8,.1],[0,.98,-1.75],wallColor,'back-wall',.025);
  box(g,[.1,1.8,3.55],[-1.95,.98,0],wallColor,'side-wall',.025);
  // Window is a deliberately graphic material, not a texture of a fake view.
  box(g,[1.35,1.05,.065],[.55,1.19,-1.67],'cream','window-frame',.02);
  box(g,[1.21,.91,.025],[.55,1.19,-1.625],'glass','window-glass',.008);
  box(g,[.045,.94,.03],[.55,1.19,-1.6],'cream','window-mullion',.005);
  box(g,[1.38,.06,.19],[.55,.66,-1.58],'cream','window-sill',.015);
  return g;
}
// A small candle on the window sill: unlit in the rest state, it is the one
// region the death moment lights (tasks/immersive/audit/S2.md, "the empty room").
function candle(p,pos,s=1) {
  const g=group('candle');cyl(g,.034,.036,.1,[0,.05,0],'cream','emit-candle-body');
  cyl(g,.004,.004,.022,[0,.11,0],'dark','candle-wick');
  ball(g,[.014,.026,.014],[0,.135,0],'#F3D9A4','emit-candle-flame');
  g.position.set(...pos);g.scale.setScalar(s);p.add(g);return g;
}
function sillCandle(g,x) {candle(g,[x,.69,-1.56],2.4);}
export function room() {
  const g=shell('starter-room');put(g,bed(),-1.05,-.12,0,.91,.1);put(g,desk(),.92,-1.12,0,.9,.1);
  put(g,chair(),.88,-.32,Math.PI, .84,.1);put(g,plant(),1.62,.98,0,.82,.1);
  box(g,[1.4,.018,1.6],[.65,.102,.38],'clay','woven-rug',.18);
  box(g,[.56,.07,.32],[-1.57,1.31,-1.43],'oak','wall-shelf');
  for(let i=0;i<4;i++)box(g,[.055,.24+i*.012,.14],[-1.76+i*.075,1.45,-1.43],['sage','clay','cream','teal'][i],'shelf-book',.006);
  sillCandle(g,.02);return g;
}
export function home() {
  const g=shell('settled-home');put(g,sofa(),-.4,-1,0,1,.1);
  box(g,[2.5,.022,1.65],[.05,.11,.4],'sage','rug',.23);put(g,coffeeTable(),-.15,.38,0,1,.13);
  put(g,plant(),1.45,-1.13,0,1.15,.1);put(g,chair(),1.28,.65,-.45,1,.1);
  box(g,[.5,.57,.05],[-1.35,1.33,-1.67],'oak','picture-frame');box(g,[.41,.48,.012],[-1.35,1.33,-1.637],'clay','art-print');
  ball(g,[.13,.13,.008],[-1.35,1.38,-1.623],'cream','art-circle');sillCandle(g,.82);return g;
}
function building(g,x,z,w,h,color) {
  box(g,[w,h,1.12],[x,h/2+.15,z],color,'building',.055);box(g,[w+.1,.12,1.23],[x,h+.17,z],'cream','roof-cap',.025);
  for(let row=0;row<2;row++)for(const dx of [-.27,.27])box(g,[.3,.38,.04],[x+dx,1.2+row*.62,z+.584],'glass','window',.025);
  box(g,[.42,.7,.045],[x,.51,z+.585],'teal','door',.018);
}
export function city() {
  const g=group('neighborhood');box(g,[4.2,.22,3.2],[0,-.02,0],'chalk','street-base',.16);
  box(g,[4,.09,1.2],[0,.135,1],'sage','pavement',.06);
  building(g,-1,-.65,1.55,2.32,'clay');building(g,.7,-.65,1.5,2.72,'cream');
  const awning=box(g,[1.35,.14,.55],[-1,.96,.16],'teal','shop-awning');awning.rotation.x=.13;
  const bench=group('bench');for(const x of [-.4,.4])box(bench,[.07,.42,.4],[x,.21,0],'dark','bench-leg');
  for(let i=0;i<3;i++)box(bench,[1.1,.055,.1],[0,.47,-.13+i*.12],'oak','seat-slat',.014);
  for(let i=0;i<2;i++)box(bench,[1.1,.11,.05],[0,.7+i*.13,-.19],'oak','back-slat',.014);
  put(g,bench,.85,1.03,0,1,.2);put(g,plant(),-1.55,1.08,0,.82,.2);return g;
}
function serverRack() {
  const g=group('server-rack');box(g,[.52,1.3,.48],[0,.65,0],'dark','cabinet');
  for(let i=0;i<6;i++){box(g,[.43,.14,.02],[0,.18+i*.18,.253],'teal','server');ball(g,[.015,.015,.01],[.16,.18+i*.18,.269],'gold','status-light');}return g;
}
function counter(g,x,z) {box(g,[1.65,.9,.62],[x,.55,z],'teal','counter');box(g,[1.78,.08,.72],[x,1.04,z],'cream','countertop');}
export function business(type) {
  const g=shell('business-'+type);g.children.find(c=>c.name==='back-wall').material=material(type==='factory'?'sage':'chalk');
  if(type==='ai'){put(g,desk(),-.95,-.8,0,.85,.1);put(g,desk(),.7,.3,Math.PI,.85,.1);put(g,serverRack(),1.45,-1.3,0,1,.1);}
  if(type==='restaurant'){counter(g,-.8,-.9);box(g,[.6,.38,.35],[-.8,1.26,-.9],'dark','espresso-machine');box(g,[.54,.07,.25],[-.8,1.13,-.64],'gold','drip-tray');for(const x of [-.8,.8]){cyl(g,.38,.38,.07,[x,.65,.7],'oak','tabletop');cyl(g,.055,.08,.5,[x,.35,.7],'dark','table-stem');put(g,chair(),x,1.25,0,.75,.1);}}
  if(type==='realestate'){put(g,desk(),-.45,-.6,0,1,.1);put(g,chair(),-.45,.12,Math.PI,.9,.1);put(g,city(),.25,-.57,0,.15,.91);box(g,[1.2,.75,.04],[-1.15,1.24,-1.65],'teal','listing-board');for(let i=0;i<3;i++)box(g,[.29,.46,.015],[-1.5+i*.36,1.25,-1.616],'cream','listing-card');}
  if(type==='bank'){counter(g,-.75,.05);put(g,laptop(),-.75,.05,0,1,1.085);cyl(g,.57,.57,.16,[.9,1.03,-1.59],'dark','vault-door').rotation.x=Math.PI/2;const wheel=torus(g,.2,.026,[.9,1.03,-1.475],'gold','vault-wheel');for(const a of [0,Math.PI/2])box(g,[.4,.035,.035],[.9,1.03,-1.45],'gold','vault-spoke').rotation.z=a;}
  if(type==='factory'){box(g,[2.7,.17,.74],[0,.74,.2],'dark','conveyor-frame');legs(g,2.4,.6,.6,'dark');for(let i=0;i<12;i++)cyl(g,.075,.075,.7,[-1.2+i*.215,.85,.2],'sage','roller').rotation.x=Math.PI/2;for(const x of [-.8,.1,.8])box(g,[.3,.3,.3],[x,1.08,.2],'paper','carton');box(g,[.65,1.1,.7],[-1.32,.65,-1],'teal','machine');box(g,[.38,.27,.03],[-1.32,.98,-.63],'glass','control-panel');}
  put(g,plant(),1.55,1.15,0,.7,.1);return g;
}
// Expanded original diorama family. Reuses the established camera/material pipeline.
function destination(type) {
  const g=shell('destination-'+type,'chalk');
  if(type==='gym') {
    box(g,[2.8,.025,2.2],[0,.12,.1],'teal','exercise-floor',.1);
    for(const x of [-1,1]) {
      box(g,[.72,.14,1.35],[x,.25,.1],'dark','treadmill-base');
      box(g,[.52,.015,1.12],[x,.33,.14],'dark','running-belt');
      for(const dx of [-.3,.3])cyl(g,.035,.035,.9,[x+dx,.7,-.48],'dark','rail');
      box(g,[.7,.28,.08],[x,1.13,-.49],'teal','console');
    }
    put(g,plant(),1.5,-1.2,0,.65,.1);
  } else if(type==='clinic') {
    put(g,bed(),-.8,-.1,0,.85,.1);put(g,desk(),1,-1.1,0,.7,.1);
    box(g,[.6,.6,.05],[-.9,1.25,-1.65],'cream','health-sign');
    box(g,[.32,.1,.02],[-.9,1.25,-1.61],'teal','cross-horizontal');
    box(g,[.1,.32,.02],[-.9,1.25,-1.59],'teal','cross-vertical');
    put(g,plant(),1.5,1.1,0,.7,.1);
  } else if(type==='university') {
    box(g,[2.1,.8,.06],[-.3,1.3,-1.65],'teal','chalkboard');
    for(const x of [-.9,.8])for(const z of [-.6,.9]) {
      put(g,desk(),x,z,0,.58,.1);put(g,chair(),x,z+.52,Math.PI,.58,.1);
    }
  } else if(type==='cafe') {
    counter(g,-.7,-1.05);
    for(const x of [-.7,.95]) {put(g,coffeeTable(),x,.72,0,.65,.1);put(g,chair(),x+.5,.72,-Math.PI/2,.7,.1);}
    put(g,plant(),1.45,-1.1,0,.85,.1);
  } else if(type==='studio') {
    put(g,desk(),.2,-.75,0,1.2,.1);put(g,chair(),.2,.15,Math.PI,1,.1);
    put(g,plant(),1.4,1,0,1,.1);put(g,briefcase(),-1.3,1,0,1,.1);
    for(let i=0;i<3;i++)box(g,[.32,.48,.06],[-1.45+i*.4,1.3,-1.65],['clay','teal','gold'][i],'wall-art');
  } else {
    put(g,sofa(),-.5,-.7,0,.95,.1);put(g,plant(),1.25,-1,0,1.2,.1);
    put(g,coffeeTable(),-.3,.55,0,1,.1);put(g,chair(),1.25,.8,-.5,.85,.1);
    box(g,[1.5,.025,1.8],[-.4,.115,.35],'clay','rug');
  }
  return g;
}

// Work props share the same camera, materials and soft-edged construction as
// the destination family. No text baked into artwork; labels remain accessible.
function workProp(kind) {
  const g=group('work-'+kind);
  box(g,[2.5,.12,1.9],[0,.06,0],'chalk','display-plinth');
  if(kind==='lost-items') {
    // Keys lie flat and the magnifier is one connected object resting on
    // the plinth (v1 sank the keys into the plinth and floated the lens).
    const keys=group('lying-keys');keys.add(keyring());keys.rotation.set(-Math.PI/2,0,.5);put(g,keys,.55,.5,0,1.25,.16);
    box(g,[.85,.15,.62],[-.55,.22,-.3],'clay','lost-wallet');
    box(g,[.65,.04,.45],[-.55,.32,-.3],'paper','wallet-card');
    const mag=group('magnifier');const lens=torus(mag,.36,.06,[0,0,0],'teal','magnifying-glass');lens.rotation.x=Math.PI/2;
    cyl(mag,.33,.33,.02,[0,0,0],'glass','magnifier-lens');
    box(mag,[.1,.08,.55],[0,0,.65],'oak','magnifier-handle',.04);
    mag.rotation.set(.22,-.6,0);put(g,mag,.2,-.35,-.6,1,.24);
  } else if(kind==='delivery') {
    box(g,[1.15,1.05,.8],[0,.65,0],'clay','delivery-bag');
    box(g,[1.22,.12,.86],[0,1.23,0],'cream','folded-top');
    box(g,[.4,.45,.05],[0,.78,.43],'paper','order-label');
    const handle=torus(g,.23,.045,[0,1.37,0],'dark','carry-handle');handle.scale.y=.65;
    cyl(g,.2,.16,.45,[.8,.4,.25],'cream','drink');cyl(g,.22,.22,.06,[.8,.66,.25],'teal','lid');
  } else if(kind==='cleaning') {
    cyl(g,.42,.32,.65,[-.3,.47,0],'teal','wash-bucket');
    cyl(g,.37,.37,.03,[-.3,.8,0],'glass','water');
    box(g,[.55,.17,.35],[.63,.24,.4],'gold','sponge');
    cyl(g,.04,.04,1.45,[.58,.88,-.35],'oak','brush-handle');
    box(g,[.55,.2,.2],[.58,1.61,-.35],'cream','brush-head');
  } else if(kind==='garden') {
    put(g,plant(),-.55,-.15,0,1,.12);
    box(g,[.8,.4,1.05],[.48,.37,.23],'teal','mower-body');
    for(const x of [.04,.92])for(const z of [-.08,.58]){const w=cyl(g,.17,.17,.1,[x,.25,z],'dark','mower-wheel');w.rotation.z=Math.PI/2;}
    for(const x of [.2,.76])box(g,[.06,1.15,.06],[x,.93,-.25],'oak','mower-handle');
    box(g,[.62,.06,.06],[.48,1.48,-.25],'dark','grip');
  } else if(kind==='pet-care') {
    cyl(g,.38,.46,.23,[-.5,.24,.35],'clay','pet-bowl');cyl(g,.33,.33,.02,[-.5,.36,.35],'glass','water');
    const lead=torus(g,.36,.055,[.46,.25,.2],'teal','coiled-leash');lead.rotation.x=Math.PI/2;
    box(g,[.92,.1,.48],[0,.22,-.5],'sage','folded-pet-blanket');
    for(const x of [-.3,.3])ball(g,[.14,.14,.14],[x,.42,-.4],'cream','bone-end');
    box(g,[.6,.13,.13],[0,.42,-.4],'cream','dog-bone');
  } else if(kind==='study') {
    for(let i=0;i<3;i++)box(g,[1.3,.19,.9],[-.25,.22+i*.2,0],['teal','clay','cream'][i],'textbook');
    box(g,[.12,1.1,.12],[.7,.7,-.15],'gold','pencil').rotation.z=-.22;
    cyl(g,.2,.17,.42,[.75,.33,-.15],'sage','pencil-cup');
  } else if(kind==='network') {
    put(g,laptop(),-.2,0,0,1.35,.13);
    box(g,[.5,.2,.45],[.8,.24,.4],'cream','network-router');
    for(const x of [.66,.94])cyl(g,.018,.018,.55,[x,.57,.24],'dark','antenna');
  } else if(kind==='retail') {
    box(g,[1.4,.52,.82],[0,.38,0],'teal','counter');
    box(g,[.55,.36,.5],[-.28,.83,0],'cream','register');
    box(g,[.42,.23,.05],[-.28,.88,.28],'dark','register-screen');
    box(g,[.38,.7,.3],[.5,.99,-.05],'paper','shopping-bag');
  } else if(kind==='recycling') {
    box(g,[1,.9,.8],[-.2,.6,0],'teal','recycling-crate');
    for(const x of [-.48,-.08,.3]){cyl(g,.13,.13,.6,[x,1.04,0],'glass','bottle');cyl(g,.07,.07,.2,[x,1.44,0],'sage','bottle-neck');}
    box(g,[.55,.3,.55],[.75,.28,.35],'paper','cardboard');
  } else if(kind==='vehicle') {
    box(g,[1.85,.45,.85],[0,.55,0],'teal','car-body');box(g,[.9,.4,.76],[-.1,.94,0],'glass','car-cabin');
    for(const x of [-.6,.6])for(const z of [-.46,.46]){const w=cyl(g,.22,.22,.12,[x,.36,z],'dark','wheel');w.rotation.x=Math.PI/2;}
    put(g,keyring(),.45,.75,0,.6,.16);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Immersive Stage 3 hero objects (tasks/immersive/audit/ASSETS.md §5). Original
// designs only: no brands, logos, network marks or recognisable products.
// Emissive parts are named `emit-<kind>-...` for the studio-night glow masks
// (art/studio-night/rig.mjs GLOW_PARTS). Plinths are named `display-plinth` so
// the rig lifts them to slate; hero objects themselves have none.
function faceted(color, roughness = .18) {
  const key = 'facet' + color;
  if (!materials.has(key)) materials.set(key, new T.MeshStandardMaterial({ color: palette[color] || color, roughness, metalness: 0, flatShading: true }));
  return materials.get(key);
}
function custom(p, key, create, mat, pos, name) {
  const mesh = new T.Mesh(geometry(key, create), mat);
  mesh.position.set(...pos); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true;
  p.add(mesh); return mesh;
}
function metalCyl(p, r, h, pos, color, name, seg = 48, metalness = .85) {
  return part(p, geometry(`mcyl${r},${h},${seg}`, () => new T.CylinderGeometry(r, r, h, seg)), color, pos, name, metalness);
}

// Wallet card slab: baked BLANK. The face is an RN gradient at runtime; the
// bake carries the bevel, the chip and the edge (masks: chip, edge).
export function cardSlab() {
  const g = group('card-slab');
  box(g, [.856, .54, .03], [0, 0, 0], '#3A4658', 'emit-edge-body', .04);
  box(g, [.83, .514, .006], [0, 0, .0135], '#4A5870', 'card-face', .032);
  const chip = box(g, [.118, .092, .008], [-.27, .04, .019], 'gold', 'emit-chip-plate', .016); chip.material = material('gold', .8);
  for (const y of [-.016, .016]) { const l = box(g, [.1, .006, .004], [-.27, .04 + y, .0235], '#9C7F44', 'emit-chip-line', .002); l.material = material('#9C7F44', .8); }
  box(g, [.006, .07, .004], [-.27, .04, .0235], '#9C7F44', 'emit-chip-line', .002).material = material('#9C7F44', .8);
  return g;
}
export function wallet() {
  const g = group('wallet');
  // two blank cards standing in the pocket, fanned
  for (let i = 0; i < 2; i++) {
    const c = group('card');
    box(c, [.856, .54, .03], [0, 0, 0], i ? '#3A4658' : '#4E6A6A', i ? 'emit-edge-card' : 'card-back', .04);
    if (i) { const chip = box(c, [.118, .092, .008], [-.25, .12, .019], 'gold', 'emit-chip-plate', .016); chip.material = material('gold', .8); }
    c.position.set(-.07 + i * .1, .6 + i * .05, -.03 + i * .03); c.rotation.set(-.08, 0, .1 - i * .14);
    g.add(c);
  }
  box(g, [1.0, .62, .14], [0, .31, .06], 'clay', 'wallet-body', .07);
  box(g, [.98, .03, .145], [0, .6, .06], '#A0644A', 'wallet-lip', .012);
  box(g, [.92, .012, .01], [0, .57, .135], 'oak', 'wallet-stitch', .004);
  box(g, [.92, .012, .01], [0, .05, .135], 'oak', 'wallet-stitch', .004);
  g.rotation.y = -.1; return g;
}
// Coins (crypto, cash rewards): rim, recessed field, raised original motif.
function coinBody(p, r = .3, t = .05) {
  const c = group('coin');
  metalCyl(c, r, t, [0, 0, 0], '#CDB78A', 'coin-body');
  const rim = part(c, geometry(`ctorus${r}`, () => new T.TorusGeometry(r * .93, t * .32, 10, 48)), 'gold', [0, t / 2, 0], 'coin-rim', .85); rim.rotation.x = Math.PI / 2;
  metalCyl(c, r * .62, t * .2, [0, t / 2 + .002, 0], '#D2BF98', 'coin-field');
  const gem = part(c, geometry(`cdiam${r}`, () => new T.CylinderGeometry(0, r * .3, t * .5, 4)), 'gold', [0, t / 2 + t * .3, 0], 'coin-motif', .85);
  gem.rotation.y = Math.PI / 4; gem.scale.set(1, 1, .62);
  p.add(c); return c;
}
export function coin() {
  const g = group('coin-hero'); const c = coinBody(g, .42, .07);
  c.rotation.set(Math.PI / 2 - .12, 0, .1); c.position.y = .44; return g;
}
export function coinStack() {
  const g = group('coin-stack');
  const stacks = [[-.32, -.05, 7], [.22, -.18, 4], [.02, .3, 2]];
  for (const [x, z, n] of stacks) for (let i = 0; i < n; i++) { const c = coinBody(g, .26, .055); c.position.set(x + Math.sin(i * 1.7) * .012, .028 + i * .057, z + Math.cos(i * 2.3) * .012); c.rotation.y = i * .9; }
  const lean = coinBody(g, .26, .055); lean.position.set(.48, .25, .22); lean.rotation.set(Math.PI / 2 - .25, 0, .35);
  return g;
}
// Cold-wallet stick (crypto Mine/hold): blank, one status LED.
export function coldWallet() {
  const g = group('cold-wallet');
  const s = group('stick');
  box(s, [.26, .08, .9], [0, .04, 0], '#2F3B48', 'stick-body', .035);
  const cap = box(s, [.2, .05, .12], [0, .04, -.5], 'gold', 'stick-plug', .01); cap.material = material('gold', .8);
  box(s, [.2, .012, .02], [0, .082, -.3], '#3A4658', 'stick-groove', .004);
  box(s, [.14, .022, .14], [0, .085, .22], '#4A5870', 'stick-button', .03);
  ball(s, [.025, .012, .025], [0, .085, -.16], 'cream', 'emit-led-status');
  box(s, [.07, .02, .07], [0, .045, .48], '#2F3B48', 'stick-lanyard-loop', .02);
  s.rotation.y = -1.0; g.add(s); return g;
}

// Gems (premium currency): a brilliant cut from two lathe cones, flat shaded.
function gemBody(p, s = 1, emit = true, color = '#4F9A90') {
  const m = faceted(color);
  const gg = group('gem');
  // The crown and table are the lit part: the mask stays inside 2 KB and the
  // darker pavilion keeps the cut readable when the glow is on.
  const k = emit ? 'emit-gem-' : 'gem-';
  custom(gg, 'gem-crown', () => new T.CylinderGeometry(.26, .42, .16, 8), m, [0, .08, 0], k + 'crown');
  custom(gg, 'gem-pavilion', () => new T.CylinderGeometry(.42, 0, .44, 8), faceted('#3F8279'), [0, -.22, 0], 'gem-pavilion');
  custom(gg, 'gem-table', () => new T.CylinderGeometry(.26, .26, .004, 8), faceted('#8FC7BE', .1), [0, .162, 0], k + 'table');
  gg.scale.setScalar(s); p.add(gg); return gg;
}
export function gem() {
  const g = group('gem-hero'); const b = gemBody(g, 1.1); b.position.y = .53; b.rotation.set(.32, .3, -.12); return g;
}
function gemPile(n) {
  // A mound: a ring of gems on the ground, a second ring resting on it, and
  // the hero gem on top (the only one that lights).
  const g = group('gem-pile-' + n);
  const ring1 = n > 6 ? 7 : 4, ring2 = n > 6 ? 4 : 0, R1 = n > 6 ? .62 : .42;
  for (let i = 0; i < ring1; i++) { const a = i / ring1 * Math.PI * 2 + .3; const b = gemBody(g, .5, false); b.position.set(Math.cos(a) * R1, .2, Math.sin(a) * R1 * .8); b.rotation.set(.9 + (i % 3) * .25, a * 2, (i % 2 ? .5 : -.4)); }
  for (let i = 0; i < ring2; i++) { const a = i / ring2 * Math.PI * 2 + 1.1; const b = gemBody(g, .5, false); b.position.set(Math.cos(a) * .3, .42, Math.sin(a) * .26); b.rotation.set(.6 + (i % 2) * .4, a, i % 2 ? .35 : -.3); }
  const top = gemBody(g, .68); top.position.set(.02, ring2 ? .78 : .5, .08); top.rotation.set(.3, .4, -.1);
  return g;
}

// Youth Pill and the Health pill bottle.
export function pill() {
  const g = group('pill');
  const half = (color, side, name) => {
    cyl(g, .16, .16, .3, [side * .15, 0, 0], color, name).rotation.z = Math.PI / 2;
    ball(g, [.16, .16, .16], [side * .3, 0, 0], color, name + '-cap');
  };
  half('cream', -1, 'pill-half-a'); half('clay', 1, 'pill-half-b');
  const seam = part(g, geometry('pill-seam', () => new T.TorusGeometry(.161, .006, 6, 40)), '#D9C9A8', [0, 0, 0], 'pill-seam'); seam.rotation.y = Math.PI / 2;
  g.rotation.set(0, .6, .3); const outer = group('pill-hero'); g.position.y = .3; outer.add(g); return outer;
}
export function pillBottle() {
  const g = group('pill-bottle');
  cyl(g, .26, .26, .62, [0, .31, 0], '#B47A4E', 'bottle-body');
  cyl(g, .265, .265, .26, [0, .33, 0], 'cream', 'bottle-label');
  cyl(g, .21, .21, .05, [0, .645, 0], '#B47A4E', 'bottle-neck');
  cyl(g, .245, .245, .14, [0, .74, 0], 'chalk', 'bottle-cap');
  for (const [x, z, r] of [[.48, .18, .4], [.4, .42, -.6]]) { const p = group('loose'); half2(p); p.position.set(x, .08, z); p.rotation.set(0, r, Math.PI / 2 * 0); g.add(p); }
  return g;
  function half2(p) { cyl(p, .07, .07, .14, [0, 0, 0], 'cream', 'pill-half-a').rotation.z = Math.PI / 2; for (const s of [-1, 1]) ball(p, [.07, .07, .07], [s * .07, 0, 0], s < 0 ? 'cream' : 'clay', 'pill-cap'); }
}

// Phone slab: generic, round punch-hole camera, no logo, no island shape.
export function phone() {
  const g = group('phone'); const p = group('phone-body');
  box(p, [.4, .82, .05], [0, 0, 0], '#2B3642', 'phone-shell', .06);
  box(p, [.37, .79, .006], [0, 0, .026], '#1C252F', 'phone-bezel', .05);
  box(p, [.35, .76, .004], [0, 0, .029], 'glass', 'emit-screen-phone', .045);
  ball(p, [.012, .012, .004], [0, .35, .032], '#0F151B', 'phone-camera');
  for (const [y, h] of [[.2, .12], [.04, .07]]) box(p, [.012, h, .03], [.205, y, 0], '#3A4658', 'phone-button', .006);
  p.rotation.set(-.16, 0, .06); p.position.y = .42; g.add(p); return g;
}

// Diploma scroll with ribbon and wax seal (mask: seal), grad cap, book stack.
export function diploma() {
  const g = group('diploma');
  const roll = cyl(g, .11, .11, 1.0, [0, .11, 0], 'paper', 'scroll'); roll.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { const end = cyl(g, .06, .06, .02, [s * .505, .11, 0], '#D8BD8E', 'scroll-end'); end.rotation.z = Math.PI / 2; }
  const band = cyl(g, .118, .118, .07, [.12, .11, 0], 'teal', 'ribbon-band'); band.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { const tail = box(g, [.06, .015, .3], [.12 + s * .04, .015, .2], 'teal', 'ribbon-tail', .006); tail.rotation.y = s * .25; }
  const seal = cyl(g, .085, .09, .03, [.12, .13, .11], '#9E4F3C', 'emit-seal-wax'); seal.rotation.x = Math.PI / 2;
  const boss = cyl(g, .05, .05, .012, [.12, .13, .13], '#B4614A', 'emit-seal-boss'); boss.rotation.x = Math.PI / 2;
  g.rotation.y = -.15; return g;
}
export function gradCap() {
  const g = group('grad-cap');
  cyl(g, .26, .3, .24, [0, .12, 0], '#26323E', 'cap-skull');
  const board = box(g, [.86, .035, .86], [0, .26, 0], '#26323E', 'cap-board', .012); board.rotation.y = Math.PI / 4;
  cyl(g, .035, .035, .025, [0, .29, 0], 'gold', 'cap-button', .7);
  box(g, [.012, .012, .42], [.0, .282, .2], 'gold', 'tassel-cord', .005).rotation.y = .4;
  cyl(g, .028, .045, .2, [.17, .18, .38], 'gold', 'tassel', .5);
  return g;
}
export function bookStack() {
  const g = group('book-stack');
  const books = [[1.0, .16, .72, 'teal', 0], [.94, .13, .68, 'clay', .12], [.9, .15, .64, 'sage', -.08], [.8, .11, .58, 'oak', .2]];
  let y = 0;
  for (const [w, h, d, c, a] of books) {
    const b = group('book');
    box(b, [w, h, d], [0, 0, 0], c, 'book-cover', .02);
    box(b, [w - .05, h - .035, d - .02], [.03, 0, .012], 'paper', 'book-pages', .01);
    b.position.y = y + h / 2; b.rotation.y = a; g.add(b); y += h;
  }
  box(g, [.04, .012, .3], [.2, y + .005, .2], 'gold', 'bookmark', .004);
  return g;
}

// Plinths: the portrait stage (avatar stands on it in the UI) and a wide one
// for the family portrait. Named display-plinth so the rig lifts them to slate.
export function plinth(wide = false) {
  const g = group(wide ? 'plinth-wide' : 'plinth');
  const geo = (k, r1, r2, h) => geometry(k, () => new T.CylinderGeometry(r1, r2, h, 64));
  const base = part(g, geo('plinth-base', .74, .78, .1), '#2A3A4F', [0, .05, 0], 'display-plinth');
  const top = part(g, geo('plinth-top', .7, .72, .06), '#2A3A4F', [0, .13, 0], 'display-plinth');
  const lip = part(g, geometry('plinth-lip', () => new T.TorusGeometry(.705, .008, 6, 96)), 'gold', [0, .16, 0], 'plinth-trim', .8); lip.rotation.x = Math.PI / 2;
  if (wide) for (const o of [base, top, lip]) o.scale.x *= 2.1;
  return g;
}
// Memorial (death, homeless fallback): a stone plinth and one candle.
export function memorial() {
  const g = group('memorial');
  box(g, [1.1, .14, .8], [0, .07, 0], '#2A3A4F', 'display-plinth', .04);
  box(g, [.62, .78, .2], [0, .53, -.14], '#8C8F94', 'memorial-stone', .09);
  box(g, [.7, .08, .28], [0, .18, -.14], '#7A7E84', 'memorial-base', .03);
  candle(g, [.3, .14, .18], 2.2);
  return g;
}

// House-exterior kit (Real Estate listings, Home tiers): one archetype per
// rung of the residential ladder (lib/realEstate/catalog.ts). Lit windows are
// named `window` (mask kind window); a neighbour's windows are `pane` so only
// the home itself lights. Slate lot = `foundation`.
function lot(g, w, d) {
  box(g, [w, .16, d], [0, -.08, 0], 'cream', 'foundation', .12);
  box(g, [w - .12, .05, d - .12], [0, .025, 0], 'sage', 'lawn', .04);
}
function windows(g, { x, z, w, d, rows, cols, y0, dy, ww = .26, wh = .36, front = true, side = true, name = 'window', frame = 'cream', litRows = null }) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const y = y0 + r * dy, name_ = litRows && !litRows.includes(r) ? 'pane' : name;
    if (front) { const px = x - w / 2 + (c + .5) * w / cols; box(g, [ww + .05, wh + .05, .02], [px, y, z + d / 2 + .005], frame, 'window-frame', .01); box(g, [ww, wh, .03], [px, y, z + d / 2 + .012], 'glass', name_, .008); }
    if (side) { const pz = z - d / 2 + (c + .5) * d / cols; box(g, [.02, wh + .05, ww + .05], [x + w / 2 + .005, y, pz], frame, 'window-frame', .01); box(g, [.03, wh, ww], [x + w / 2 + .012, y, pz], 'glass', name_, .008); }
  }
}
function gable(g, w, d, h, pos, color, name = 'roof') {
  const geo = geometry(`gable${w},${d},${h}`, () => {
    const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
    const e = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); e.translate(0, 0, -w / 2); e.rotateY(Math.PI / 2); return e;
  });
  return part(g, geo, color, pos, name);
}
function hip(g, w, d, h, pos, color) {
  const m = part(g, geometry('hip', () => new T.CylinderGeometry(.08, 1, 1, 4)), color, pos, 'roof');
  m.rotation.y = Math.PI / 4; m.scale.set(w / Math.SQRT2, h, d / Math.SQRT2); return m;
}
function door(g, x, z, w = .32, h = .58, color = 'teal', y = .05) {
  box(g, [w + .08, h + .05, .03], [x, y + h / 2 + .01, z], 'cream', 'door-frame', .01);
  box(g, [w, h, .04], [x, y + h / 2, z + .012], color, 'door', .015);
}
function hedge(g, x, z, w, d) { box(g, [w, .26, d], [x, .18, z], 'leaf', 'hedge', .1); }
export function house(type) {
  const g = group('house-' + type);
  if (type === 'studio') {
    // A walk-up: the home is one floor (the middle one is lit).
    lot(g, 3.0, 2.5);
    box(g, [1.5, 2.5, 1.3], [-.15, 1.3, -.2], 'clay', 'walls', .03);
    box(g, [1.6, .1, 1.4], [-.15, 2.6, -.2], 'cream', 'cornice', .02);
    windows(g, { x: -.15, z: -.2, w: 1.5, d: 1.3, rows: 3, cols: 2, y0: .95, dy: .65, litRows: [1] });
    door(g, -.15, .45, .34, .58);
    box(g, [.6, .05, .3], [-.15, .7, .56], 'dark', 'canopy', .01);
    box(g, [.6, .08, .22], [-.15, .09, .62], 'cream', 'step', .01);
    box(g, [1.0, .9, 1.1], [1.0, .5, -.3], 'chalk', 'annex', .03); box(g, [1.06, .06, 1.16], [1.0, .97, -.3], 'cream', 'annex-cap', .02);
    windows(g, { x: 1.0, z: -.3, w: 1.0, d: 1.1, rows: 1, cols: 2, y0: .55, dy: 0, name: 'pane', ww: .24, wh: .3 });
    put(g, plant(), .55, .85, 0, .55, .05);
  } else if (type === 'condo') {
    lot(g, 3.4, 2.9);
    box(g, [2.1, 3.1, 1.5], [-.1, 1.6, -.25], 'cream', 'walls', .04);
    box(g, [2.2, .12, 1.6], [-.1, 3.2, -.25], 'sage', 'roof-cap', .03);
    // Ribbon windows, one per floor. Only the player's own unit (third floor)
    // is named `window`, so "lights on" means this home, not the block.
    for (let r = 0; r < 4; r++) { const y = .95 + r * .62; const n = r === 2 ? 'window' : 'pane'; box(g, [1.8, .34, .03], [-.1, y, .512], 'glass', n, .008); box(g, [.03, .34, 1.2], [.962, y, -.25], 'glass', n, .008); }
    for (let r = 0; r < 4; r++) box(g, [2.14, .05, .3], [-.1, .74 + r * .62, .64], 'chalk', 'balcony', .012);
    door(g, -.1, .5, .5, .55, 'dark');
    box(g, [.9, .05, .5], [-.1, .7, .75], 'dark', 'canopy', .01);
    put(g, plant(), 1.15, .9, 0, .6, .05); put(g, plant(), -1.3, .95, 0, .5, .05);
  } else if (type === 'suburban') {
    lot(g, 3.8, 3.0);
    box(g, [2.0, 1.25, 1.5], [-.4, .675, -.35], 'chalk', 'walls', .03);
    gable(g, 2.2, 1.75, .78, [-.4, 1.3, -.35], '#5E4A44');
    box(g, [.24, .6, .24], [-1.0, 1.75, -.5], 'clay', 'chimney', .02);
    windows(g, { x: -.4, z: -.35, w: 2.0, d: 1.5, rows: 1, cols: 3, y0: .78, dy: 0, ww: .3, wh: .36, front: true, side: false });
    windows(g, { x: -.4, z: -.35, w: 2.0, d: 1.5, rows: 1, cols: 2, y0: .78, dy: 0, ww: .3, wh: .36, front: false, side: true });
    door(g, -.4, .41, .3, .55, 'teal');
    box(g, [.8, .05, .45], [-.4, .65, .62], 'cream', 'porch-roof', .01); for (const s of [-1, 1]) cyl(g, .025, .025, .6, [-.4 + s * .35, .35, .8], 'cream', 'porch-post');
    box(g, [1.0, .85, 1.2], [1.12, .475, -.2], 'chalk', 'garage', .03);
    gable(g, 1.1, 1.35, .42, [1.12, .9, -.2], '#5E4A44');
    box(g, [.74, .6, .03], [1.12, .36, .41], 'cream', 'garage-door', .01);
    for (let i = 0; i < 3; i++) box(g, [.72, .012, .01], [1.12, .2 + i * .17, .43], 'oak', 'garage-seam', .003);
    box(g, [.24, .015, 1.0], [-.4, .055, .98], 'cream', 'path', .01);
    hedge(g, -1.35, .9, .9, .3); put(g, plant(), 1.6, 1.1, 0, .7, .05);
  } else if (type === 'townhouse') {
    lot(g, 3.6, 2.6);
    box(g, [1.3, 2.7, 1.5], [0, 1.4, -.3], 'clay', 'walls', .03);
    box(g, [1.4, .16, 1.6], [0, 2.8, -.3], 'oak', 'cornice', .03);
    windows(g, { x: 0, z: -.3, w: 1.3, d: 1.5, rows: 3, cols: 2, y0: 1.15, dy: .62, ww: .28, wh: .42 });
    door(g, .25, .45, .3, .6, 'dark', .4);
    for (let i = 0; i < 4; i++) box(g, [.46, .1, .14], [.25, .1 + i * .1, .95 - i * .12], 'cream', 'stoop', .01);
    box(g, [.4, .35, .03], [-.3, .45, .465], 'glass', 'window', .008);
    for (const s of [-1, 1]) {
      box(g, [1.0, 2.3, 1.5], [s * 1.18, 1.2, -.3], s < 0 ? 'chalk' : '#9C8574', 'neighbour', .03);
      box(g, [1.08, .1, 1.58], [s * 1.18, 2.38, -.3], 'cream', 'neighbour-cap', .02);
      if (s > 0) windows(g, { x: 1.18, z: -.3, w: 1.0, d: 1.5, rows: 3, cols: 2, y0: .8, dy: .6, ww: .24, wh: .36, name: 'pane' });
      else windows(g, { x: -1.18, z: -.3, w: 1.0, d: 1.5, rows: 3, cols: 2, y0: .8, dy: .6, ww: .24, wh: .36, name: 'pane', side: false });
    }
  } else if (type === 'penthouse') {
    lot(g, 3.0, 2.8);
    box(g, [1.8, 3.4, 1.8], [-.1, 1.75, -.2], '#5B6E78', 'tower', .03);
    for (let r = 0; r < 7; r++) { box(g, [1.82, .26, .02], [-.1, .45 + r * .44, .705], '#7F98A0', 'tower-band', .005); box(g, [.02, .26, 1.82], [.805, .45 + r * .44, -.2], '#7F98A0', 'tower-band', .005); }
    box(g, [1.9, .08, 1.9], [-.1, 3.48, -.2], 'cream', 'terrace', .02);
    box(g, [1.2, .7, 1.2], [-.35, 3.87, -.45], 'chalk', 'penthouse-roof-frame', .02);
    box(g, [1.26, .06, 1.26], [-.35, 4.25, -.45], 'cream', 'penthouse-roof', .02);
    box(g, [1.1, .56, .02], [-.35, 3.84, .165], 'glass', 'window', .006);
    box(g, [.02, .56, 1.1], [.265, 3.84, -.45], 'glass', 'window', .006);
    box(g, [1.9, .1, .015], [-.1, 3.58, .745], 'glass', 'terrace-rail', .004); box(g, [.015, .1, 1.9], [.845, 3.58, -.2], 'glass', 'terrace-rail', .004);
    put(g, plant(), .55, .45, 0, .32, 3.52);
    door(g, -.1, .7, .5, .5, 'dark');
    put(g, plant(), 1.15, .95, 0, .55, .05);
  } else if (type === 'mansion') {
    lot(g, 4.6, 3.4);
    box(g, [1.7, 1.6, 1.4], [0, .85, -.45], 'cream', 'walls', .03);
    hip(g, 1.9, 1.6, .55, [0, 1.92, -.45], '#5E4A44');
    for (const s of [-1, 1]) {
      box(g, [1.15, 1.1, 1.2], [s * 1.42, .6, -.5], 'cream', 'wing', .03);
      hip(g, 1.3, 1.35, .4, [s * 1.42, 1.35, -.5], '#5E4A44');
    }
    windows(g, { x: 0, z: -.45, w: 1.7, d: 1.4, rows: 2, cols: 3, y0: .6, dy: .65, ww: .26, wh: .38, side: false });
    windows(g, { x: -1.42, z: -.5, w: 1.15, d: 1.2, rows: 1, cols: 2, y0: .6, dy: 0, ww: .26, wh: .38, side: false });
    windows(g, { x: 1.42, z: -.5, w: 1.15, d: 1.2, rows: 1, cols: 2, y0: .6, dy: 0, ww: .26, wh: .38 });
    for (let i = 0; i < 4; i++) cyl(g, .05, .055, 1.25, [-.45 + i * .3, .68, .45], 'chalk', 'column');
    box(g, [1.2, .1, .5], [0, 1.36, .35], 'cream', 'portico-beam', .02);
    gable(g, .5, 1.25, .3, [0, 1.41, .35], 'chalk', 'pediment').rotation.y = Math.PI / 2;
    door(g, 0, .26, .36, .66, 'oak');
    box(g, [1.3, .05, .7], [0, .07, .55], 'chalk', 'portico-floor', .01);
    box(g, [.6, .015, .9], [0, .055, 1.15], 'chalk', 'drive', .01);
    for (const s of [-1, 1]) { hedge(g, s * 1.35, .55, 1.2, .3); put(g, plant(), s * 2.0, 1.2, 0, .55, .05); }
  }
  return g;
}
export function serverRackHero() { return serverRack(); }

export const catalog = {
  ...Object.fromEntries(['lost-items','delivery','cleaning','garden','pet-care','study','network','retail','recycling','vehicle'].map(kind=>['work-'+kind,{title:kind,build:()=>workProp(kind),category:'Work'}])),
  ...Object.fromEntries(['gym','clinic','university','cafe','studio','lounge'].map(type=>['destination-'+type,{title:type[0].toUpperCase()+type.slice(1),build:()=>destination(type),category:'Destination'}])),
  'city': { title:'Neighborhood', build:city, category:'Home' },
  'room': { title:'Starter room', build:room, category:'Home' },
  'home': { title:'Settled home', build:home, category:'Home' },
  'sofa': {title:'Sofa',build:sofa,category:'Furniture'},
  'bed': {title:'Single bed',build:bed,category:'Furniture'},
  'desk': {title:'Work desk',build:desk,category:'Furniture'},
  'chair': {title:'Chair',build:chair,category:'Furniture'},
  'plant': {title:'Plant',build:plant,category:'Props'},
  'laptop': {title:'Laptop',build:laptop,category:'Props'},
  'lamp': {title:'Desk lamp',build:lamp,category:'Props'},
  'coffee-table': {title:'Coffee table',build:coffeeTable,category:'Furniture'},
  'keys': {title:'House keys',build:keyring,category:'Props'},
  'briefcase': {title:'Work bag',build:briefcase,category:'Props'},
  ...Object.fromEntries(['factory','ai','restaurant','realestate','bank'].map(type=>['business-'+type,{title:type==='ai'?'AI studio':type==='realestate'?'Property agency':type[0].toUpperCase()+type.slice(1),build:()=>business(type),category:'Business'}])),
};
// Stage 3 hero objects and the house kit, kept OUT of `catalog` so the v1 GLB
// build (build.mjs, which walks catalog) is unchanged. The studio-night stage
// reads both maps.
export const heroCatalog = {
  'card': { title: 'Card slab', build: cardSlab, category: 'Hero' },
  'wallet': { title: 'Wallet', build: wallet, category: 'Hero' },
  'coin': { title: 'Coin', build: coin, category: 'Hero' },
  'coin-stack': { title: 'Coin stacks', build: coinStack, category: 'Hero' },
  'cold-wallet': { title: 'Cold wallet', build: coldWallet, category: 'Hero' },
  'gem': { title: 'Gem', build: gem, category: 'Hero' },
  'gem-pile-small': { title: 'Gem pile (small)', build: () => gemPile(5), category: 'Hero' },
  'gem-pile-large': { title: 'Gem pile (large)', build: () => gemPile(12), category: 'Hero' },
  'pill': { title: 'Youth pill', build: pill, category: 'Hero' },
  'pill-bottle': { title: 'Pill bottle', build: pillBottle, category: 'Hero' },
  'phone': { title: 'Phone', build: phone, category: 'Hero' },
  'diploma': { title: 'Diploma', build: diploma, category: 'Hero' },
  'grad-cap': { title: 'Graduation cap', build: gradCap, category: 'Hero' },
  'book-stack': { title: 'Book stack', build: bookStack, category: 'Hero' },
  'plinth': { title: 'Portrait plinth', build: () => plinth(false), category: 'Stage' },
  'plinth-wide': { title: 'Family plinth', build: () => plinth(true), category: 'Stage' },
  'memorial': { title: 'Memorial', build: memorial, category: 'Stage' },
  'server-rack': { title: 'Server rack', build: serverRackHero, category: 'Hero' },
  ...Object.fromEntries(['studio','condo','suburban','townhouse','penthouse','mansion'].map(t=>['house-'+t,{title:t[0].toUpperCase()+t.slice(1),build:()=>house(t),category:'House'}])),
};
