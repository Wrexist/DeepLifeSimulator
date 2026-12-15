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
// `pick` renames single panes of the home's own lit windows: keys are
// `f<row>,<col>` (front) or `s<row>,<col>` (side). Immersive 2 (IM2 W2) uses it
// to give every house a study window (`emit-screen-study`, the job light) and a
// living-room window (`emit-lamp-living`, the close-bond light), so owning a
// home keeps all three of Home's lights. Names only: the render is unchanged.
function windows(g, { x, z, w, d, rows, cols, y0, dy, ww = .26, wh = .36, front = true, side = true, name = 'window', frame = 'cream', litRows = null, pick = {} }) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const y = y0 + r * dy, name_ = litRows && !litRows.includes(r) ? 'pane' : name;
    if (front) { const px = x - w / 2 + (c + .5) * w / cols; box(g, [ww + .05, wh + .05, .02], [px, y, z + d / 2 + .005], frame, 'window-frame', .01); box(g, [ww, wh, .03], [px, y, z + d / 2 + .012], 'glass', pick[`f${r},${c}`] || name_, .008); }
    if (side) { const pz = z - d / 2 + (c + .5) * d / cols; box(g, [.02, wh + .05, ww + .05], [x + w / 2 + .005, y, pz], frame, 'window-frame', .01); box(g, [.03, wh, ww], [x + w / 2 + .012, y, pz], 'glass', pick[`s${r},${c}`] || name_, .008); }
  }
}
const STUDY = 'emit-screen-study', LIVING = 'emit-lamp-living';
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
    windows(g, { x: -.15, z: -.2, w: 1.5, d: 1.3, rows: 3, cols: 2, y0: .95, dy: .65, litRows: [1], pick: { 'f1,0': STUDY, 'f1,1': LIVING } });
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
    // The own unit's front ribbon is two panes: study (left) and living room (right).
    for (let r = 0; r < 4; r++) { const y = .95 + r * .62; const n = r === 2 ? 'window' : 'pane'; if (r === 2) { box(g, [.9, .34, .03], [-.55, y, .512], 'glass', STUDY, .008); box(g, [.9, .34, .03], [.35, y, .512], 'glass', LIVING, .008); } else box(g, [1.8, .34, .03], [-.1, y, .512], 'glass', n, .008); box(g, [.03, .34, 1.2], [.962, y, -.25], 'glass', n, .008); }
    for (let r = 0; r < 4; r++) box(g, [2.14, .05, .3], [-.1, .74 + r * .62, .64], 'chalk', 'balcony', .012);
    door(g, -.1, .5, .5, .55, 'dark');
    box(g, [.9, .05, .5], [-.1, .7, .75], 'dark', 'canopy', .01);
    put(g, plant(), 1.15, .9, 0, .6, .05); put(g, plant(), -1.3, .95, 0, .5, .05);
  } else if (type === 'suburban') {
    lot(g, 3.8, 3.0);
    box(g, [2.0, 1.25, 1.5], [-.4, .675, -.35], 'chalk', 'walls', .03);
    gable(g, 2.2, 1.75, .78, [-.4, 1.3, -.35], '#5E4A44');
    box(g, [.24, .6, .24], [-1.0, 1.75, -.5], 'clay', 'chimney', .02);
    windows(g, { x: -.4, z: -.35, w: 2.0, d: 1.5, rows: 1, cols: 3, y0: .78, dy: 0, ww: .3, wh: .36, front: true, side: false, pick: { 'f0,0': STUDY, 'f0,2': LIVING } });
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
    windows(g, { x: 0, z: -.3, w: 1.3, d: 1.5, rows: 3, cols: 2, y0: 1.15, dy: .62, ww: .28, wh: .42, pick: { 'f0,0': STUDY, 'f1,1': LIVING } });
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
    box(g, [.55, .56, .02], [-.625, 3.84, .165], 'glass', STUDY, .006); box(g, [.55, .56, .02], [-.075, 3.84, .165], 'glass', LIVING, .006);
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
    windows(g, { x: 0, z: -.45, w: 1.7, d: 1.4, rows: 2, cols: 3, y0: .6, dy: .65, ww: .26, wh: .38, side: false, pick: { 'f0,2': LIVING } });
    windows(g, { x: -1.42, z: -.5, w: 1.15, d: 1.2, rows: 1, cols: 2, y0: .6, dy: 0, ww: .26, wh: .38, side: false, pick: { 'f0,1': STUDY } });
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

// ---------------------------------------------------------------------------
// Immersive 2 Stage B (IM2 W7, W15): state-true stages. Same shell, rig and
// glow-part names as the starter room, so Home lights them the same way.
//
// The three cheapest rentals used to share one bake (`room`). A shared room
// is two beds and one desk; a bedsit is a bed beside a kitchenette. The
// rented studio keeps `room`. Every variant keeps window / screen / lamp /
// candle (shell, desk, sill) so Home's three lights and the death moment's
// candle mean the same thing in all three.
function lockers(g, x, z) {
  for (let i = 0; i < 2; i++) { box(g, [.36, 1.3, .42], [x + i * .38, .75, z], i ? 'sage' : 'teal', 'locker', .02); box(g, [.04, .12, .02], [x + i * .38 + .12, .95, z + .22], 'gold', 'locker-handle', .006); }
}
export function roomShared() {
  const g = shell('shared-room');
  put(g, bed(), -1.42, -.42, 0, .74, .1); put(g, bed(), -.4, -.42, 0, .74, .1);
  box(g, [.04, 1.05, 1.1], [-.91, .66, -.55], 'cream', 'divider-curtain', .01);
  put(g, desk(), 1.1, -1.18, 0, .78, .1); put(g, chair(), 1.08, -.48, Math.PI, .78, .1);
  lockers(g, 1.18, .72);
  box(g, [1.6, .018, .9], [-.9, .102, .9], 'sage', 'shared-rug', .14);
  cyl(g, .17, .15, .3, [.35, .25, .95], 'oak', 'laundry-basket');
  sillCandle(g, .1); return g;
}
function kitchenette(g, x, z) {
  box(g, [1.25, .82, .56], [x, .51, z], 'teal', 'kitchen-counter', .02);
  box(g, [1.32, .06, .62], [x, .95, z], 'cream', 'kitchen-top', .012);
  for (const dx of [-.3, 0]) cyl(g, .1, .1, .02, [x + dx, .99, z], 'dark', 'hob-ring');
  cyl(g, .07, .08, .2, [x + .38, 1.08, z - .05], 'cream', 'kettle');
  box(g, [1.2, .42, .3], [x, 1.62, z - .1], 'chalk', 'wall-cabinet', .02);
  box(g, [.42, 1.36, .54], [x - .88, .78, z], 'chalk', 'fridge', .03);
  box(g, [.03, .32, .03], [x - .72, 1.02, z + .28], 'dark', 'fridge-handle', .006);
}
export function roomBedsit() {
  const g = shell('bedsit');
  kitchenette(g, -.75, -1.42);
  put(g, desk(), 1.15, -1.18, 0, .74, .1); put(g, chair(), 1.12, -.5, Math.PI, .76, .1);
  put(g, bed(), -.95, .82, Math.PI / 2, .82, .1);
  box(g, [1.2, .018, 1.05], [.85, .102, .55], 'clay', 'bedsit-rug', .16);
  put(g, plant(), 1.68, 1.25, 0, .62, .1);
  sillCandle(g, .1); return g;
}
// The top of an office ladder: a corner office. A second window on the side
// wall (also `window`), a wider desk with a monitor beside the laptop
// (`screen`), the desk lamp (`lamp`), a bookcase and a low sofa. It is the
// upgraded tier of the default workplace (business-realestate).
export function officeExec() {
  const g = shell('office-exec');
  box(g, [.065, 1.05, 1.35], [-1.88, 1.19, -.35], 'cream', 'window-frame', .02);
  box(g, [.025, .91, 1.21], [-1.835, 1.19, -.35], 'glass', 'window-glass', .008);
  box(g, [.19, .06, 1.38], [-1.8, .66, -.35], 'cream', 'window-sill', .015);
  put(g, desk(), .45, -.82, 0, 1.12, .1);
  const mon = group('monitor'); box(mon, [.05, .26, .05], [0, .13, 0], 'dark', 'monitor-stand', .01); box(mon, [.2, .02, .14], [0, .01, 0], 'dark', 'monitor-foot', .01);
  box(mon, [.62, .38, .035], [0, .42, 0], 'dark', 'monitor-shell', .02); box(mon, [.56, .32, .01], [0, .42, .02], 'glass', 'screen', .006);
  put(g, mon, .9, -1.02, -.25, 1, .99);
  put(g, chair(), .42, -.05, Math.PI, 1.08, .1);
  // An open bookcase against the back wall: back panel, sides, three shelves.
  box(g, [1.0, 1.5, .05], [-1.1, .86, -1.67], 'oak', 'bookcase-back', .01);
  for (const dx of [-.48, .48]) box(g, [.05, 1.5, .34], [-1.1 + dx, .86, -1.52], 'oak', 'bookcase-side', .01);
  for (let r = 0; r < 3; r++) { box(g, [.92, .04, .32], [-1.1, .42 + r * .44, -1.52], 'oak', 'shelf', .005); for (let i = 0; i < 3; i++) box(g, [.1, .28, .22], [-1.36 + i * .13 + (r % 2) * .3, .58 + r * .44, -1.52], ['sage', 'clay', 'cream', 'teal'][(i + r) % 4], 'shelf-book', .006); }
  put(g, sofa(), -.95, .85, Math.PI / 2, .62, .1);
  return g;
}
// Seasonal ground strip (IM2 W15): a thin bed along the front of Home's lot,
// picked by the season the calendar shows. Static, no glow parts. Built along
// x and framed frontally (manifest camera override) so it bakes as a band.
function lcg(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function seasonStrip(season) {
  const g = group('season-' + season), rnd = lcg({ winter: 11, spring: 23, summer: 37, autumn: 53 }[season] || 1);
  const ground = { winter: 'chalk', spring: 'sage', summer: 'leaf', autumn: '#8C7A5C' }[season];
  box(g, [3.7, .12, .5], [0, .06, 0], ground, 'strip-bed', .06);
  if (season === 'winter') {
    box(g, [3.6, .08, .44], [0, .14, 0], '#F1EDE6', 'snow-cover', .04);
    for (let i = 0; i < 9; i++) { const b = ball(g, [.28 + rnd() * .2, .1 + rnd() * .06, .2], [-1.6 + i * .4 + rnd() * .1, .17, (rnd() - .5) * .16], '#F4F1EA', 'snow-drift'); b.rotation.y = rnd(); }
    for (const x of [-1.1, .9]) { cyl(g, .018, .026, .42, [x, .38, -.05], 'dark', 'twig'); const t = cyl(g, .012, .016, .2, [x + .07, .5, -.05], 'dark', 'twig'); t.rotation.z = -.7; }
  } else if (season === 'spring') {
    for (let i = 0; i < 6; i++) { const x = -1.5 + i * .6 + (rnd() - .5) * .12; ball(g, [.2, .16, .18], [x, .2, (rnd() - .5) * .12], 'sage', 'shrub'); for (let k = 0; k < 3; k++) ball(g, [.05, .05, .05], [x + (rnd() - .5) * .28, .27 + rnd() * .06, (rnd() - .5) * .2], k % 2 ? '#E9CFCB' : 'cream', 'blossom'); }
    for (let i = 0; i < 7; i++) { const x = -1.7 + i * .55 + .27; cyl(g, .008, .008, .2, [x, .2, .15], 'leaf', 'stem'); ball(g, [.035, .05, .035], [x, .31, .15], i % 2 ? 'clay' : '#E2C27A', 'tulip'); }
  } else if (season === 'summer') {
    for (let i = 0; i < 15; i++) { const t = cyl(g, .0, .06, .18 + rnd() * .08, [-1.68 + i * .24, .2, (rnd() - .5) * .24], i % 3 ? 'leaf' : 'sage', 'grass-tuft'); t.rotation.z = (rnd() - .5) * .3; }
    for (let i = 0; i < 8; i++) { const x = -1.6 + i * .45 + rnd() * .1; cyl(g, .008, .008, .24, [x, .22, .12], 'leaf', 'stem'); ball(g, [.05, .025, .05], [x, .35, .12], i % 2 ? 'gold' : 'cream', 'flower'); }
  } else {
    for (let i = 0; i < 34; i++) { const l = box(g, [.09, .012, .06], [-1.75 + rnd() * 3.5, .13 + rnd() * .02, (rnd() - .5) * .38], ['clay', 'gold', 'oak', '#A65F43'][i % 4], 'fallen-leaf', .01); l.rotation.set((rnd() - .5) * .3, rnd() * 3, (rnd() - .5) * .3); }
    for (const x of [-.9, 1.0]) for (let i = 0; i < 6; i++) { const l = box(g, [.1, .014, .07], [x + (rnd() - .5) * .3, .15 + i * .025, (rnd() - .5) * .14], ['clay', 'gold', 'oak'][i % 3], 'leaf-pile', .01); l.rotation.y = rnd() * 3; }
  }
  return g;
}

// ---------------------------------------------------------------------------
// Immersive Stage 9 hero objects: onboarding and store. Same rules as Stage 3:
// original shapes, low detail, one silhouette that reads at 64 px, no text,
// numerals or logos. Glow parts are named emit-<kind>-... (rig GLOW_PARTS).
// Every solid is closed (lathe / extrude / torus), because the AO pass
// renders front faces only.
function arc(p, R, r, len, pos, color, name, metal = 0, seg = 32) {
  return part(p, geometry(`arc${R},${r},${len},${seg}`, () => new T.TorusGeometry(R, r, 10, seg, len)), color, pos, name, metal);
}
function metalBox(p, size, pos, color, name, radius, metal = .6) { const b = box(p, size, pos, color, name, radius); b.material = material(color, metal); return b; }
// A cylinder from point a to point b.
function rod(p, a, b, r, color, name, metal = 0) {
  const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const m = part(p, geometry(`rod${r},${len.toFixed(3)}`, () => new T.CylinderGeometry(r, r, len, 12)), color, A.clone().add(B).multiplyScalar(.5).toArray(), name, metal);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
}
function lathe(p, key, pts, color, pos, name, metal = 0) {
  return part(p, geometry(key, () => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 40)), color, pos, name, metal);
}
// A closed arc band (annulus sector) in the XY plane, extruded along Z.
function arcBand(p, key, rOut, rIn, a0, a1, depth, color, pos, name) {
  const geo = geometry(key, () => {
    const s = new T.Shape(); s.absarc(0, 0, rOut, a0, a1, false); s.absarc(0, 0, rIn, a1, a0, true); s.closePath();
    const e = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 24 });
    e.translate(0, 0, -depth / 2); return e;
  });
  return part(p, geo, color, pos, name);
}
const IRON = '#3A4650', STEEL = '#7A838C', INK = '#24333F', OLIVE = '#66704F';

export function deliveryBag() {
  const g = group('delivery-bag');
  // Rear wheel and rack: the bag rides on the bike, not on a plinth.
  arc(g, .4, .06, Math.PI * 2, [0, .45, 0], IRON, 'tyre', 0, 40);
  const hub = cyl(g, .06, .06, .12, [0, .45, 0], STEEL, 'hub', .6); hub.rotation.x = Math.PI / 2;
  for (const z of [-.2, .2]) {
    rod(g, [-.46, .98, z], [.46, .98, z], .018, IRON, 'rack-rail');
    for (const x of [-.4, .4]) rod(g, [x, .98, z], [0, .45, z * .4], .016, IRON, 'rack-strut');
  }
  for (const x of [-.46, .46]) rod(g, [x, .98, -.2], [x, .98, .2], .016, IRON, 'rack-slat');
  // Insulated cube with a lid seam, two straps, a top handle and a reflective strip.
  box(g, [.72, .62, .62], [0, 1.31, 0], 'teal', 'bag-body', .06);
  box(g, [.73, .045, .01], [0, 1.16, .312], 'chalk', 'emit-led-strip-front', .004);
  for (const x of [-.2, .2]) { box(g, [.07, .015, .64], [x, 1.625, 0], INK, 'strap', .005); box(g, [.07, .64, .015], [x, 1.31, .318], INK, 'strap', .005); }
  arc(g, .11, .022, Math.PI, [0, 1.625, 0], INK, 'bag-handle');
  return g;
}

export function idBadge() {
  const g = group('id-badge');
  // Takeaway cup: paper body, clay sleeve, chalk lid.
  cyl(g, .17, .13, .5, [-.1, .25, -.18], 'paper', 'cup-body');
  cyl(g, .166, .146, .18, [-.1, .25, -.18], 'clay', 'cup-sleeve');
  cyl(g, .185, .185, .05, [-.1, .525, -.18], 'chalk', 'cup-lid');
  cyl(g, .15, .17, .04, [-.1, .57, -.18], 'chalk', 'cup-lid-top');
  // Badge leaning on it: blank face, small chip; lanyard draped back over the lid.
  const b = group('badge');
  box(b, [.36, .5, .025], [0, 0, 0], 'teal', 'badge-holder', .04);
  box(b, [.31, .43, .006], [0, -.015, .0135], 'cream', 'badge-face', .03);
  metalBox(b, [.075, .058, .008], [-.07, .08, .018], 'gold', 'emit-chip-badge', .012, .8);
  box(b, [.1, .022, .01], [0, .215, .014], INK, 'badge-slot', .008);
  metalBox(b, [.06, .07, .03], [0, .28, 0], STEEL, 'badge-clip', .01);
  b.position.set(.1, .24, .05); b.rotation.set(-.3, -.1, 0); g.add(b);
  rod(g, [.1, .5, -.03], [-.02, .62, -.12], .016, 'teal', 'lanyard');
  rod(g, [.1, .5, -.03], [.14, .6, -.14], .016, 'teal', 'lanyard');
  return g;
}

export function shopShutter() {
  const g = group('shop-shutter');
  for (const x of [-.64, .64]) box(g, [.22, 1.0, .6], [x, .5, -.3], 'clay', 'shop-pillar', .03);
  box(g, [1.06, .12, .6], [0, .06, -.3], 'chalk', 'shop-sill', .02);
  box(g, [1.56, .24, .64], [0, 1.12, -.3], 'teal', 'shop-fascia', .03);
  box(g, [1.6, .04, .66], [0, 1.255, -.3], 'cream', 'shop-roof', .015);
  // The lit interior: back wall is the window part; a counter stands in front of it.
  box(g, [1.08, .9, .06], [0, .55, -.55], 'paper', 'emit-window-interior', .01);
  box(g, [.62, .2, .14], [0, .22, -.44], 'oak', 'shop-counter', .02);
  // Roller shutter, half raised.
  box(g, [1.12, .12, .16], [0, .94, -.04], STEEL, 'shutter-housing', .03);
  box(g, [1.07, .3, .04], [0, .75, -.04], '#9AA1A6', 'shutter', .008);
  for (let i = 0; i < 3; i++) box(g, [1.06, .012, .012], [0, .65 + i * .085, -.015], '#7E868C', 'shutter-slat', .004);
  box(g, [1.08, .05, .07], [0, .6, -.04], IRON, 'shutter-bar', .01);
  return g;
}

export function kettlebell() {
  const g = group('kettlebell');
  const body = ball(g, [.34, .31, .34], [0, .32, 0], 'teal', 'kettlebell-body');
  cyl(g, .2, .2, .03, [0, .02, 0], 'teal', 'kettlebell-base');
  arc(g, .2, .055, Math.PI, [0, .6, 0], IRON, 'kettlebell-handle');
  for (const x of [-.2, .2]) rod(g, [x, .6, 0], [x * .8, .46, 0], .055, IRON, 'kettlebell-horn');
  body.material = material('teal', .25);
  g.rotation.y = .35; return g;
}

export function backpack() {
  const g = group('backpack');
  box(g, [.72, .88, .38], [0, .48, 0], 'teal', 'pack-body', .17);
  box(g, [.7, .06, .36], [0, .04, 0], INK, 'pack-base', .03);
  box(g, [.54, .38, .14], [0, .3, .22], 'sage', 'pack-pocket', .08);
  box(g, [.46, .016, .02], [0, .45, .292], 'gold', 'pocket-zip', .006);
  box(g, [.6, .016, .02], [0, .8, .19], 'gold', 'main-zip', .006);
  box(g, [.07, .3, .24], [.38, .25, 0], 'sage', 'side-pocket', .03);
  arc(g, .075, .02, Math.PI, [0, .92, -.04], INK, 'grab-loop');
  for (const x of [-.2, .2]) box(g, [.09, .72, .05], [x, .48, -.21], INK, 'shoulder-strap', .02).rotation.z = x * .2;
  return g;
}

export function cashPhone() {
  const g = group('cash-phone');
  // Three plain bundles, criss-crossed, each banded. No print on the notes.
  const bundle = (y, a, x, z) => {
    const b = group('bundle');
    for (let i = 0; i < 4; i++) box(b, [.66, .022, .32], [Math.sin(i * 2.1) * .012, .011 + i * .024, Math.cos(i * 1.3) * .01], i % 2 ? '#A7B89D' : '#93A88A', 'note', .006);
    box(b, [.12, .105, .335], [0, .048, 0], 'cream', 'note-band', .01);
    b.position.set(x, y, z); b.rotation.y = a; g.add(b);
  };
  bundle(0, .08, -.15, -.12); bundle(.1, -.3, -.12, -.1); bundle(.2, .25, -.16, -.12); bundle(.3, -.1, -.14, -.12);
  // Phone leaning against the stack, screen up and lit.
  const p = group('phone-lean');
  box(p, [.28, .56, .04], [0, 0, 0], '#2B3642', 'phone-shell', .045);
  box(p, [.25, .52, .006], [0, 0, .022], 'glass', 'emit-screen-phone', .035);
  ball(p, [.01, .01, .004], [0, .24, .026], '#0F151B', 'phone-camera');
  p.position.set(.22, .27, .12); p.rotation.set(-.35, -.25, 0); g.add(p);
  return g;
}

export function ringLight() {
  const g = group('ring-light');
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .5; rod(g, [Math.cos(a) * .36, .015, Math.sin(a) * .36], [0, .34, 0], .02, IRON, 'tripod-leg'); }
  rod(g, [0, .32, 0], [0, .92, 0], .026, IRON, 'stand-pole');
  cyl(g, .045, .045, .08, [0, .34, 0], STEEL, 'stand-collar', .6);
  arc(g, .4, .07, Math.PI * 2, [0, 1.3, -.03], IRON, 'ring-housing', 0, 48);
  arc(g, .4, .055, Math.PI * 2, [0, 1.3, .01], 'cream', 'emit-lamp-ring', 0, 48);
  rod(g, [0, .9, 0], [0, 1.16, .02], .016, STEEL, 'phone-arm', .6);
  box(g, [.22, .035, .05], [0, 1.16, .03], IRON, 'phone-clamp', .01);
  box(g, [.17, .32, .025], [0, 1.31, .03], '#2B3642', 'clipped-phone', .03);
  box(g, [.15, .29, .005], [0, 1.31, .044], '#1C252F', 'clipped-phone-glass', .025);
  return g;
}

export function safe() {
  const g = group('safe');
  for (const x of [-.32, .32]) for (const z of [-.28, .28]) cyl(g, .04, .04, .04, [x, .02, z], IRON, 'safe-foot');
  metalBox(g, [.8, .86, .74], [0, .47, 0], STEEL, 'safe-body', .05, .5);
  metalBox(g, [.66, .72, .04], [0, .47, .38], '#88919A', 'safe-door', .03, .5);
  for (const y of [.25, .69]) cyl(g, .025, .025, .12, [-.35, y, .39], IRON, 'safe-hinge');
  const dial = part(g, geometry('safe-dial', () => new T.CylinderGeometry(.1, .11, .05, 32)), 'gold', [.1, .6, .42], 'emit-vault-dial', .8); dial.rotation.x = Math.PI / 2;
  const knob = part(g, geometry('safe-knob', () => new T.CylinderGeometry(.04, .045, .04, 24)), 'gold', [.1, .6, .46], 'emit-vault-knob', .8); knob.rotation.x = Math.PI / 2;
  const hub = part(g, geometry('safe-hub', () => new T.CylinderGeometry(.04, .04, .05, 20)), 'gold', [.1, .33, .42], 'emit-vault-hub', .8); hub.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) { const s = metalBox(g, [.2, .028, .028], [.1, .33, .43], 'gold', 'emit-vault-handle', .01, .8); s.rotation.z = i * Math.PI / 3; }
  return g;
}

export function suitcase() {
  const g = group('suitcase');
  box(g, [.62, .84, .3], [0, .48, 0], 'sage', 'case-shell', .07);
  for (const x of [-.22, .22]) box(g, [.05, .8, .02], [x, .48, .155], '#86A07F', 'case-rib', .01);
  box(g, [.64, .03, .31], [0, .48, 0], '#7E9479', 'case-seam', .01);
  // Plain sticker patches: shapes only, no text.
  box(g, [.15, .11, .008], [-.06, .7, .155], 'cream', 'sticker', .02).rotation.z = .15;
  box(g, [.13, .13, .008], [.08, .36, .155], 'clay', 'sticker', .03).rotation.z = -.2;
  box(g, [.16, .08, .008], [-.05, .2, .155], 'paper', 'sticker', .02).rotation.z = .06;
  for (const x of [-.12, .12]) rod(g, [x, .88, -.06], [x, 1.18, -.06], .018, STEEL, 'trolley-rod', .6);
  box(g, [.3, .05, .06], [0, 1.2, -.06], INK, 'trolley-grip', .02);
  arc(g, .08, .02, Math.PI, [0, .9, .06], INK, 'carry-handle');
  for (const x of [-.24, .24]) for (const z of [-.1, .1]) { const w = cyl(g, .045, .045, .04, [x, .045, z], IRON, 'case-wheel'); w.rotation.z = Math.PI / 2; }
  return g;
}

export function keyTag() {
  const g = group('key-tag');
  torus(g, .15, .022, [0, .78, 0], 'gold', 'keyring');
  // One key: bow, shaft, two teeth.
  const k = group('key');
  torus(k, .075, .028, [0, 0, 0], 'gold', 'key-bow');
  metalBox(k, [.05, .34, .04], [0, -.25, 0], 'gold', 'key-shaft', .008, .55);
  metalBox(k, [.1, .045, .04], [.035, -.39, 0], 'gold', 'key-tooth', .008, .55);
  metalBox(k, [.075, .04, .04], [.025, -.3, 0], 'gold', 'key-tooth', .008, .55);
  k.position.set(-.09, .6, .02); k.rotation.z = -.25; g.add(k);
  // Blank rounded tag on a small split ring.
  const t = group('tag');
  box(t, [.26, .36, .03], [0, -.18, 0], 'cream', 'tag-body', .07);
  box(t, [.22, .32, .006], [0, -.18, .016], 'paper', 'tag-face', .06);
  torus(t, .03, .009, [0, -.04, .02], STEEL, 'tag-eyelet');
  t.position.set(.11, .66, 0); t.rotation.z = .22; g.add(t);
  g.rotation.z = -.08; return g;
}

export function stroller() {
  const g = group('stroller');
  // Side profile along X: four wheels, a bassinet, a folding hood, a handle.
  for (const z of [-.27, .27]) {
    for (const [x, r] of [[-.38, .17], [.38, .13]]) { const w = cyl(g, r, r, .06, [x, r, z], IRON, 'stroller-wheel'); w.rotation.x = Math.PI / 2; }
    rod(g, [-.38, .18, z], [-.18, .5, z * .85], .022, IRON, 'stroller-frame');
    rod(g, [.38, .14, z], [.22, .5, z * .85], .022, IRON, 'stroller-frame');
    rod(g, [-.28, .58, z * .85], [-.62, 1.08, z * .85], .024, IRON, 'stroller-handle');
  }
  const grip = cyl(g, .034, .034, .52, [-.62, 1.08, 0], INK, 'handle-grip'); grip.rotation.x = Math.PI / 2;
  box(g, [.8, .32, .52], [0, .62, 0], 'teal', 'bassinet', .14);
  // Hood: a solid quarter-cylinder over the rear half, open edge facing
  // forward, with two folding ribs on its side. Reads as a pram in profile.
  part(g, geometry('stroller-hood', () => {
    const sh = new T.Shape(); sh.moveTo(0, 0); sh.absarc(0, 0, .42, Math.PI / 2, Math.PI, false); sh.lineTo(0, 0);
    const e = new T.ExtrudeGeometry(sh, { depth: .56, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2, curveSegments: 24 }); e.translate(0, 0, -.28); return e;
  }), 'clay', [.0, .76, 0], 'stroller-hood');
  for (const r of [.2, .32]) { const rib = arc(g, r, .012, Math.PI / 2, [0, .76, .3], '#9C5F45', 'hood-rib', 0, 16); rib.rotation.z = Math.PI / 2; }
  return g;
}

export function stethoscope() {
  const g = group('stethoscope');
  const book = group('textbook');
  box(book, [.96, .16, .66], [0, .08, 0], 'teal', 'book-cover', .03);
  box(book, [.91, .12, .64], [.03, .08, .012], 'paper', 'book-pages', .012);
  book.rotation.y = .08; g.add(book);
  // Tube loops on the cover. The chest piece hangs over the front edge, face
  // on to the camera; the ear tubes rise in a Y with dark tips.
  const y = .185, cx = -.05, cz = -.1, R = .24;
  const tube = arc(g, R, .026, Math.PI * 1.5, [cx, y, cz], INK, 'stethoscope-tube', 0, 40); tube.rotation.x = -Math.PI / 2;
  rod(g, [cx + R, y, cz], [cx + R, y, .33], .026, INK, 'stethoscope-tube');
  rod(g, [cx + R, y, .33], [cx + R, .27, .39], .026, INK, 'stethoscope-tube');
  const chest = metalCyl(g, .13, .06, [cx + R, .14, .4], STEEL, 'chest-piece', 40, .8); chest.rotation.x = Math.PI / 2 - .2;
  const face = cyl(g, .11, .11, .012, [cx + R, .145, .432], 'chalk', 'chest-diaphragm'); face.rotation.x = Math.PI / 2 - .2;
  const ex = cx, ez = cz + R;
  for (const s of [-1, 1]) {
    rod(g, [ex, y, ez], [ex + s * .16, y + .26, ez + .12], .018, STEEL, 'ear-tube', .8);
    ball(g, [.04, .04, .04], [ex + s * .16, y + .28, ez + .13], INK, 'ear-tip');
  }
  return g;
}

export function duffel() {
  const g = group('duffel');
  const body = cyl(g, .32, .32, 1.04, [0, .32, 0], OLIVE, 'duffel-body'); body.rotation.z = Math.PI / 2;
  for (const x of [-.52, .52]) { const r = arc(g, .3, .035, Math.PI * 2, [x, .32, 0], '#565F42', 'duffel-rim'); r.rotation.y = Math.PI / 2; }
  for (const x of [-.26, .26]) { const s = cyl(g, .328, .328, .07, [x, .32, 0], '#3E4433', 'duffel-strap'); s.rotation.z = Math.PI / 2; }
  box(g, [.86, .02, .035], [0, .64, 0], '#4A5040', 'duffel-zip', .008);
  arc(g, .15, .03, Math.PI, [0, .63, 0], '#3E4433', 'duffel-handle');
  // Dog tags on a bead chain, hung from the carry handle down the front.
  // A bead chain (visible beads) from the handle to the pair of tags.
  for (const sx of [-.12, .12]) for (let i = 0; i <= 9; i++) {
    const t = i / 9, x = sx * (1 - t) + .05 * t, yy = .66 - .22 * t, zz = .02 + .3 * Math.sin(t * Math.PI / 2);
    part(g, geometry('bead', () => new T.SphereGeometry(.017, 10, 6)), '#C9CDD2', [x, yy, zz], 'tag-bead', .7);
  }
  for (const [x, y, z, rz] of [[.0, .33, .335, .12], [.11, .3, .345, -.22]]) {
    const t = metalBox(g, [.16, .24, .016], [x, y, z], STEEL, 'dog-tag', .07, .8); t.rotation.set(-.3, 0, rz);
    const f = metalBox(g, [.12, .19, .008], [x, y - .006, z + .011], '#C3C8CD', 'dog-tag-face', .05, .8); f.rotation.set(-.3, 0, rz);
  }
  return g;
}

export function rentSign() {
  const g = group('rent-sign');
  cyl(g, .3, .33, .04, [-.4, .02, 0], 'leaf', 'lawn-patch');
  box(g, [.07, 1.42, .07], [-.42, .76, 0], 'oak', 'sign-post', .015);
  box(g, [.8, .06, .06], [-.06, 1.44, 0], 'oak', 'sign-arm', .015);
  for (const x of [-.2, .2]) rod(g, [x, 1.41, 0], [x, 1.27, 0], .008, STEEL, 'sign-hook', .6);
  box(g, [.64, .46, .028], [0, 1.04, -.004], 'clay', 'sign-border', .02);
  box(g, [.58, .4, .03], [0, 1.04, .002], 'cream', 'sign-board', .015);
  return g;
}

export function hourglass() {
  const g = group('hourglass');
  for (const y of [.03, 1.09]) cyl(g, .34, .34, .06, [0, y, 0], 'oak', 'hourglass-plate');
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .4; cyl(g, .028, .028, 1.0, [Math.cos(a) * .29, .56, Math.sin(a) * .29], 'oak', 'hourglass-post'); }
  // Lower bulb: sand to the waist, glass above it. Upper bulb empty.
  lathe(g, 'hg-sand', [[0, .06], [.2, .06], [.24, .12], [.252, .2], [.25, .26], [.12, .29], [0, .31]], '#D2B47C', [0, 0, 0], 'sand');
  lathe(g, 'hg-low', [[.25, .26], [.2, .34], [.11, .44], [.05, .52], [.04, .56]], 'glass', [0, 0, 0], 'glass-lower');
  lathe(g, 'hg-up', [[.04, .56], [.05, .6], [.11, .68], [.2, .78], [.252, .9], [.24, 1.0], [.2, 1.06], [0, 1.06]], 'glass', [0, 0, 0], 'glass-upper');
  return g;
}

export function crown() {
  const g = group('crown');
  // Band: a closed lathe ring, slightly flared.
  lathe(g, 'crown-band', [[.36, 0], [.4, .26], [.37, .26], [.33, 0], [.36, 0]], 'gold', [0, 0, 0], 'crown-band', .8);
  ball(g, [.33, .16, .33], [0, .12, 0], '#2F5450', 'crown-cap');
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + Math.PI / 10;
    // A flat spike in the plane of the band, not a cone.
    const pt = part(g, geometry('crown-point', () => {
      const sh = new T.Shape(); sh.moveTo(-.13, 0); sh.lineTo(.13, 0); sh.lineTo(0, .28); sh.closePath();
      const e = new T.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 1 }); e.translate(0, 0, -.015); return e;
    }), 'gold', [Math.sin(a) * .395, .25, Math.cos(a) * .395], 'crown-point', .8); pt.rotation.y = a;
    part(g, geometry('crown-tip', () => new T.SphereGeometry(.04, 12, 8)), 'gold', [Math.sin(a) * .395, .55, Math.cos(a) * .395], 'crown-tip', .8);
    const b = a + Math.PI / 5;
    const st = custom(g, 'crown-stone', () => new T.OctahedronGeometry(.06), faceted('#4F9A90'), [Math.sin(b) * .395, .13, Math.cos(b) * .395], 'emit-gem-stone');
    st.rotation.y = b; st.scale.set(1, 1.1, .55);
  }
  return g;
}

export function dice() {
  const g = group('dice');
  const s = .46, d = s * .27;
  const pips = { 1: [[0, 0]], 2: [[-d, -d], [d, d]], 3: [[-d, -d], [0, 0], [d, d]], 4: [[-d, -d], [d, -d], [-d, d], [d, d]], 5: [[-d, -d], [d, -d], [0, 0], [-d, d], [d, d]], 6: [[-d, -d], [d, -d], [-d, 0], [d, 0], [-d, d], [d, d]] };
  const die = (top, front, right, color) => {
    const c = group('die');
    box(c, [s, s, s], [0, 0, 0], color, 'die-body', .08);
    const faces = [[1, top], [-1, 7 - top]].map(([sg, n]) => ['y', sg, n]).concat([[1, front], [-1, 7 - front]].map(([sg, n]) => ['z', sg, n]), [[1, right], [-1, 7 - right]].map(([sg, n]) => ['x', sg, n]));
    for (const [ax, sg, n] of faces) for (const [u, v] of pips[n]) {
      const o = sg * (s / 2 - .004);
      const pos = ax === 'y' ? [u, o, v] : ax === 'z' ? [u, v, o] : [o, v, u];
      const sc = ax === 'y' ? [.042, .016, .042] : ax === 'z' ? [.042, .042, .016] : [.016, .042, .042];
      ball(c, sc, pos, INK, 'die-pip');
    }
    return c;
  };
  put(g, die(5, 3, 1, 'cream'), -.3, .06, .35, 1, s / 2);
  put(g, die(6, 2, 4, 'paper'), .29, -.12, -.5, 1, s / 2);
  return g;
}

export function giftBox() {
  const g = group('gift-box');
  box(g, [.72, .56, .72], [0, .28, 0], 'teal', 'gift-base', .03);
  box(g, [.78, .15, .78], [0, .58, 0], '#3D756E', 'gift-lid', .03);
  box(g, [.12, .665, .8], [0, .3325, 0], 'gold', 'ribbon', .01);
  box(g, [.8, .665, .12], [0, .3325, 0], 'gold', 'ribbon', .01);
  for (const s of [-1, 1]) { const l = arc(g, .12, .035, Math.PI * 2, [s * .11, .74, 0], 'gold', 'bow-loop', 0, 24); l.rotation.z = -s * .45; l.scale.z = .5; }
  for (const s of [-1, 1]) { const t = box(g, [.06, .012, .24], [s * .07, .665, .14], 'gold', 'bow-tail', .004); t.rotation.y = s * .4; }
  ball(g, [.06, .05, .06], [0, .69, 0], '#B8955A', 'bow-knot');
  return g;
}

export function headphones() {
  const g = group('headphones');
  arc(g, .4, .04, Math.PI, [0, .46, 0], '#2B3642', 'headband', 0, 40);
  const pad = arc(g, .36, .045, Math.PI * .6, [0, .46, 0], 'cream', 'headband-pad', 0, 30); pad.rotation.z = Math.PI * .2;
  for (const s of [-1, 1]) {
    rod(g, [s * .4, .46, 0], [s * .4, .36, 0], .02, STEEL, 'yoke', .6);
    const cup = cyl(g, .17, .17, .12, [s * .4, .2, 0], 'teal', 'ear-cup'); cup.rotation.z = Math.PI / 2;
    const cushion = arc(g, .13, .045, Math.PI * 2, [s * .33, .2, 0], INK, 'ear-cushion'); cushion.rotation.y = Math.PI / 2;
    const plate = cyl(g, .13, .13, .02, [s * .47, .2, 0], 'chalk', 'cup-plate'); plate.rotation.z = Math.PI / 2;
  }
  ball(g, [.008, .022, .022], [.482, .27, .06], 'cream', 'emit-led-status');
  return g;
}

export function easelFrame() {
  const g = group('easel-frame');
  for (const s of [-1, 1]) rod(g, [s * .34, 0, .12], [s * .05, 1.3, -.08], .024, 'oak', 'easel-leg');
  rod(g, [0, 0, -.5], [0, 1.26, -.1], .022, 'oak', 'easel-leg');
  box(g, [.1, .08, .08], [0, 1.3, -.08], 'oak', 'easel-top', .02);
  box(g, [.82, .045, .12], [0, .32, .07], 'oak', 'easel-ledge', .015);
  // The frame: four gold bars around a blank cream mat. Empty on purpose.
  const f = group('frame');
  metalBox(f, [.64, .08, .05], [0, .36, 0], 'gold', 'frame-bar', .015, .5);
  metalBox(f, [.64, .08, .05], [0, -.36, 0], 'gold', 'frame-bar', .015, .5);
  metalBox(f, [.08, .8, .05], [-.28, 0, 0], 'gold', 'frame-bar', .015, .5);
  metalBox(f, [.08, .8, .05], [.28, 0, 0], 'gold', 'frame-bar', .015, .5);
  box(f, [.5, .66, .02], [0, 0, -.01], 'cream', 'frame-mat', .006);
  f.position.set(0, .745, .06); f.rotation.x = -.12; g.add(f);
  return g;
}

// Immersive 2 Stage B: the household's vehicle on Home's plinth. ORIGINAL and
// generic on purpose: no badge, no grille logo, no brand-shaped lamps or
// grille, nothing that reads as a real make. Long axis on X, front = +X, so
// the hero camera (32 degrees) gives a three-quarter front view. Lamps are
// `emit-lamp-*`: headlights, plus the cabin glass as the interior light, so
// "this car is yours" can light it.
const CAR_BODY = '#71899A', CAR_TRIM = '#2B3642';
function carWheel(p, x, z, r = .34, w = .26) {
  const t = cyl(p, r, r, w, [x, r, z], CAR_TRIM, 'tyre'); t.rotation.x = Math.PI / 2;
  const h = metalCyl(p, r * .58, w + .02, [x, r, z], STEEL, 'wheel-hub', 24, .6); h.rotation.x = Math.PI / 2;
  const c = cyl(p, r * .2, r * .2, w + .05, [x, r, z], IRON, 'wheel-cap'); c.rotation.x = Math.PI / 2;
}
export function carSedan() {
  const g = group('car-sedan');
  // Lower body: side profile with two wheel arches, extruded across the car.
  part(g, geometry('car-body', () => {
    const s = new T.Shape(), arch = .44, y0 = .3;
    s.moveTo(-2.08, y0);
    for (const cx of [-1.32, 1.32]) { s.lineTo(cx - arch, y0); s.absarc(cx, y0, arch, Math.PI, 0, true); }
    s.lineTo(2.08, y0); s.lineTo(2.14, .6); s.quadraticCurveTo(2.12, .84, 1.9, .87);
    s.lineTo(.78, .95); s.lineTo(-1.4, .95); s.lineTo(-2.0, .9); s.quadraticCurveTo(-2.14, .84, -2.12, .6); s.lineTo(-2.08, y0);
    const e = new T.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: .07, bevelSize: .07, bevelSegments: 3, curveSegments: 20 });
    e.translate(0, 0, -.81); return e;
  }), CAR_BODY, [0, 0, 0], 'car-body', .25);
  // Cabin glass (the interior light) and the roof over it.
  part(g, geometry('car-cabin', () => {
    const s = new T.Shape();
    s.moveTo(.82, .9); s.lineTo(.12, 1.4); s.lineTo(-1.0, 1.4); s.lineTo(-1.5, .9); s.lineTo(.82, .9);
    const e = new T.ExtrudeGeometry(s, { depth: 1.36, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 2 });
    e.translate(0, 0, -.68); return e;
  }), '#33475A', [0, 0, 0], 'emit-lamp-cabin', .1);
  box(g, [1.24, .07, 1.52], [-.44, 1.46, 0], CAR_BODY, 'car-roof', .03).material = material(CAR_BODY, .25);
  for (const z of [-.75, .75]) {
    // Pillars: A (raked), B (upright), C (raked), body colour.
    rod(g, [.86, .92, z], [.14, 1.44, z], .045, CAR_BODY, 'pillar', .25);
    box(g, [.1, .5, .05], [-.42, 1.17, z], CAR_BODY, 'pillar', .02);
    rod(g, [-1.54, .92, z], [-1.02, 1.44, z], .05, CAR_BODY, 'pillar', .25);
    // Door seams, handles and a plain sill.
    const sz = Math.sign(z) * .89;
    for (const x of [.62, -.42, -1.38]) box(g, [.012, .5, .008], [x, .66, sz], CAR_TRIM, 'door-seam', .003);
    for (const x of [.3, -.74]) box(g, [.14, .03, .02], [x, .82, sz], STEEL, 'door-handle', .01);
    box(g, [2.0, .07, .03], [-.38, .36, sz], CAR_TRIM, 'sill', .015);
    // Mirror.
    box(g, [.12, .09, .16], [.68, 1.0, z + Math.sign(z) * .16], CAR_BODY, 'mirror', .03);
  }
  // Front: plain dark intake (no badge), two lamps, a bumper strip.
  box(g, [.06, .14, .9], [2.21, .52, 0], CAR_TRIM, 'intake', .03);
  box(g, [.1, .08, 1.6], [2.19, .36, 0], CAR_TRIM, 'bumper-front', .03);
  for (const z of [-.58, .58]) box(g, [.08, .1, .34], [2.18, .72, z], 'cream', 'emit-lamp-headlight', .03);
  // Rear: two tail lamps (not lit: the glow means the car is yours, not braking).
  box(g, [.1, .08, 1.6], [-2.17, .36, 0], CAR_TRIM, 'bumper-rear', .03);
  for (const z of [-.6, .6]) box(g, [.08, .09, .32], [-2.18, .74, z], '#8C4A42', 'tail-lamp', .02);
  for (const x of [-1.32, 1.32]) for (const z of [-.8, .8]) carWheel(g, x, z);
  g.rotation.y = -.18;
  return g;
}
export function motorbike() {
  const g = group('motorbike');
  // A plain standard bike, side-on along X: two disc wheels, a tank, a seat,
  // a block engine, a fork and a round lamp. No tank badge, no livery.
  for (const x of [-.78, .78]) {
    arc(g, .33, .07, Math.PI * 2, [x, .4, 0], CAR_TRIM, 'tyre', 0, 40);
    const d = cyl(g, .27, .27, .05, [x, .4, 0], '#4A545E', 'wheel-disc'); d.rotation.x = Math.PI / 2;
    const h = metalCyl(g, .07, .14, [x, .4, 0], STEEL, 'wheel-hub', 20, .6); h.rotation.x = Math.PI / 2;
  }
  // Frame and swingarm.
  rod(g, [-.78, .4, .06], [-.1, .52, .06], .03, IRON, 'swingarm', .4);
  rod(g, [-.78, .4, -.06], [-.1, .52, -.06], .03, IRON, 'swingarm', .4);
  rod(g, [-.1, .52, 0], [.5, 1.02, 0], .04, IRON, 'frame', .4);
  rod(g, [-.45, .9, 0], [.15, .92, 0], .035, IRON, 'frame', .4);
  // Engine block, exhaust.
  box(g, [.46, .34, .3], [.0, .5, 0], '#59636C', 'engine', .05).material = material('#59636C', .5);
  rod(g, [.16, .4, .14], [-.62, .46, .18], .04, STEEL, 'exhaust', .7);
  // Tank and seat.
  ball(g, [.34, .15, .17], [.22, 1.02, 0], CAR_BODY, 'tank');
  box(g, [.62, .09, .26], [-.38, .96, 0], CAR_TRIM, 'seat', .04);
  box(g, [.3, .08, .2], [-.72, .92, 0], CAR_BODY, 'tail', .04);
  // Fork, bars, lamp.
  for (const z of [-.09, .09]) rod(g, [.78, .4, z], [.56, 1.12, z], .025, STEEL, 'fork', .6);
  rod(g, [.52, 1.2, -.34], [.52, 1.2, .34], .02, IRON, 'handlebar', .4);
  for (const z of [-.34, .34]) { const gr = cyl(g, .028, .028, .12, [.52, 1.2, z], CAR_TRIM, 'grip'); gr.rotation.x = Math.PI / 2; }
  const shell = cyl(g, .1, .08, .1, [.66, 1.08, 0], CAR_TRIM, 'lamp-shell'); shell.rotation.z = Math.PI / 2;
  const lens = cyl(g, .085, .085, .02, [.72, 1.08, 0], 'cream', 'emit-lamp-headlight'); lens.rotation.z = Math.PI / 2;
  // Stand, so it parks upright.
  rod(g, [-.12, .5, -.12], [-.22, .02, -.3], .015, IRON, 'kickstand', .4);
  g.rotation.y = -.18;
  return g;
}

// ---------------------------------------------------------------------------
// Immersive 2 Stage D (IM2 W4): the Market possessions as real objects. Same
// rules as Stage 9: ORIGINAL generic shapes, no badge, maker mark, text or
// logo, one silhouette that reads at 64 px, closed solids. Each carries ONE
// glow kind where light means "this is yours": the bike's headlamp (lamp),
// the guitar's rosette and strings (inlay), the suit's buttons and tie clip
// (clasp), the passport's embossed seal (seal), the gym bag's access fob (chip).
export function bicycle() {
  const g = group('bicycle');
  const rearX = -.56, frontX = .58, hubY = .36, R = .34;
  for (const x of [rearX, frontX]) {
    arc(g, R, .032, Math.PI * 2, [x, hubY, 0], CAR_TRIM, 'tyre', 0, 48);
    arc(g, R - .035, .012, Math.PI * 2, [x, hubY, 0], STEEL, 'rim', .6, 48);
    const hub = cyl(g, .035, .035, .09, [x, hubY, 0], STEEL, 'hub', .6); hub.rotation.x = Math.PI / 2;
    // Spokes as one dark disc, not wires: a wire wheel cost ~17 KB of edge
    // detail at 512 px (the hero budget is 30) and reads the same at list size.
    const disc = cyl(g, R - .04, R - .04, .012, [x, hubY, 0], IRON, 'wheel-disc'); disc.rotation.x = Math.PI / 2;
  }
  const bb = [-.02, .32], seatTop = [-.16, .86], headTop = [.4, .86], headBot = [.44, .7];
  const FRAME = '#3F6F69';
  rod(g, [bb[0], bb[1], 0], [seatTop[0], seatTop[1], 0], .026, FRAME, 'frame-seat-tube');
  rod(g, [seatTop[0], seatTop[1], 0], [headTop[0], headTop[1], 0], .024, FRAME, 'frame-top-tube');
  rod(g, [bb[0], bb[1], 0], [headBot[0], headBot[1], 0], .03, FRAME, 'frame-down-tube');
  rod(g, [headBot[0], headBot[1], 0], [headTop[0] - .01, headTop[1] + .06, 0], .032, FRAME, 'frame-head-tube');
  for (const z of [-.045, .045]) {
    rod(g, [rearX, hubY, z], [bb[0], bb[1], z * .5], .016, FRAME, 'frame-chainstay');
    rod(g, [rearX, hubY, z], [seatTop[0] + .02, seatTop[1] - .04, z * .3], .015, FRAME, 'frame-seatstay');
    rod(g, [headBot[0], headBot[1], z * .6], [frontX, hubY, z], .017, STEEL, 'fork', .6);
  }
  rod(g, [seatTop[0], seatTop[1], 0], [seatTop[0] - .03, seatTop[1] + .1, 0], .014, STEEL, 'seat-post', .6);
  box(g, [.26, .05, .11], [seatTop[0] - .04, seatTop[1] + .13, 0], INK, 'saddle', .025);
  rod(g, [headTop[0] - .01, headTop[1] + .06, 0], [headTop[0] + .06, headTop[1] + .1, 0], .016, STEEL, 'stem', .6);
  rod(g, [headTop[0] + .06, headTop[1] + .1, -.24], [headTop[0] + .06, headTop[1] + .1, .24], .015, IRON, 'handlebar');
  for (const z of [-.24, .24]) { const gr = cyl(g, .024, .024, .1, [headTop[0] + .06, headTop[1] + .1, z], INK, 'grip'); gr.rotation.x = Math.PI / 2; }
  const ring = cyl(g, .09, .09, .014, [bb[0], bb[1], .05], STEEL, 'chainring', .6); ring.rotation.x = Math.PI / 2;
  rod(g, [bb[0], bb[1], .06], [bb[0] + .1, bb[1] - .14, .07], .012, IRON, 'crank');
  box(g, [.08, .02, .05], [bb[0] + .1, bb[1] - .15, .1], INK, 'pedal', .006);
  rod(g, [bb[0], bb[1], -.06], [bb[0] - .1, bb[1] + .14, -.07], .012, IRON, 'crank');
  // Headlamp on the head tube, facing forward (+X): the owned light.
  const shell = cyl(g, .045, .038, .07, [headTop[0] + .07, headTop[1] - .04, 0], CAR_TRIM, 'lamp-shell'); shell.rotation.z = Math.PI / 2;
  const lens = cyl(g, .038, .038, .012, [headTop[0] + .11, headTop[1] - .04, 0], 'cream', 'emit-lamp-headlamp'); lens.rotation.z = Math.PI / 2;
  rod(g, [-.12, .3, -.04], [-.22, .02, -.18], .01, IRON, 'kickstand');
  g.rotation.y = -.12;
  return g;
}

export function guitar() {
  const g = group('guitar');
  const gt = group('guitar-body');
  // Acoustic body: lower and upper bouts as two shallow drums, a waist between.
  const drum = (r, h, y, color, name, z = 0) => { const m = part(gt, geometry(`gdrum${r},${h}`, () => new T.CylinderGeometry(r, r, h, 48)), color, [0, y, z], name); m.rotation.x = Math.PI / 2; return m; };
  drum(.3, .12, .32, 'oak', 'guitar-bout'); drum(.23, .12, .72, 'oak', 'guitar-bout');
  box(gt, [.38, .3, .12], [0, .52, 0], 'oak', 'guitar-waist', .04);
  drum(.285, .006, .32, 'paper', 'guitar-top', .061); drum(.215, .006, .72, 'paper', 'guitar-top', .061);
  box(gt, [.34, .3, .006], [0, .52, .061], 'paper', 'guitar-top', .002);
  const hole = cyl(gt, .085, .085, .008, [0, .6, .064], INK, 'sound-hole'); hole.rotation.x = Math.PI / 2;
  arc(gt, .1, .011, Math.PI * 2, [0, .6, .066], 'gold', 'emit-inlay-rosette', 0, 40);
  box(gt, [.2, .04, .02], [0, .24, .07], '#6E4A30', 'bridge', .008);
  box(gt, [.09, .7, .05], [0, 1.2, .02], '#7A5232', 'guitar-neck', .015);
  box(gt, [.08, .7, .008], [0, 1.2, .048], INK, 'fretboard', .004);
  for (let i = 0; i < 8; i++) box(gt, [.08, .006, .006], [0, .9 + i * .075, .054], STEEL, 'fret', .002);
  box(gt, [.13, .22, .04], [0, 1.65, .01], '#6E4A30', 'headstock', .02);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const peg = cyl(gt, .012, .012, .05, [s * .085, 1.58 + i * .06, .01], STEEL, 'tuning-peg', .6); peg.rotation.z = Math.PI / 2; }
  // Six strings from the bridge to the headstock: the lit part with the rosette.
  for (let i = 0; i < 6; i++) { const x = -.025 + i * .01; box(gt, [.004, 1.34, .004], [x, .93, .07], '#E0D6C2', 'emit-inlay-string', .001); }
  // A plain A-frame stand.
  const st = group('guitar-stand');
  for (const s of [-1, 1]) rod(st, [s * .22, 0, .2], [s * .05, .62, -.08], .016, IRON, 'stand-leg');
  rod(st, [0, 0, -.32], [0, .6, -.1], .016, IRON, 'stand-leg');
  rod(st, [-.22, .18, .14], [.22, .18, .14], .018, IRON, 'stand-cradle');
  for (const s of [-1, 1]) box(st, [.05, .05, .06], [s * .2, .2, .16], INK, 'stand-pad', .015);
  g.add(st);
  gt.position.set(0, .06, .08); gt.rotation.x = -.16; g.add(gt);
  g.rotation.y = -.25;
  return g;
}

export function suitHanger() {
  const g = group('suit-hanger');
  // A valet stand: weighted base, pole, a hook at the top.
  cyl(g, .26, .28, .04, [0, .02, 0], IRON, 'valet-base');
  rod(g, [0, .04, -.1], [0, 1.62, -.1], .022, IRON, 'valet-pole');
  arc(g, .05, .012, Math.PI * 1.4, [0, 1.62, -.06], STEEL, 'hanger-hook', .6, 20);
  // Wooden hanger.
  rod(g, [-.34, 1.46, -.04], [0, 1.56, -.04], .02, 'oak', 'hanger-arm');
  rod(g, [.34, 1.46, -.04], [0, 1.56, -.04], .02, 'oak', 'hanger-arm');
  // Jacket: one extruded silhouette (shoulders, tapered waist, hem).
  const SUIT = '#33424F';
  part(g, geometry('suit-jacket', () => {
    const s = new T.Shape();
    s.moveTo(-.1, 1.56); s.lineTo(-.36, 1.47); s.quadraticCurveTo(-.42, 1.4, -.4, 1.2);
    s.lineTo(-.33, .82); s.lineTo(-.3, .66); s.lineTo(.3, .66); s.lineTo(.33, .82);
    s.lineTo(.4, 1.2); s.quadraticCurveTo(.42, 1.4, .36, 1.47); s.lineTo(.1, 1.56); s.lineTo(-.1, 1.56);
    const e = new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelThickness: .025, bevelSize: .025, bevelSegments: 2, curveSegments: 12 });
    e.translate(0, 0, -.07); return e;
  }), SUIT, [0, 0, -.04], 'suit-jacket');
  // Sleeves hanging down the sides.
  for (const s of [-1, 1]) rod(g, [s * .37, 1.4, -.04], [s * .36, .74, -.02], .06, SUIT, 'suit-sleeve');
  // Shirt V, lapels, tie.
  part(g, geometry('suit-shirt', () => {
    const s = new T.Shape(); s.moveTo(-.1, 1.55); s.lineTo(.1, 1.55); s.lineTo(0, 1.1); s.lineTo(-.1, 1.55);
    const e = new T.ExtrudeGeometry(s, { depth: .01, bevelEnabled: false }); return e;
  }), 'cream', [0, 0, .06], 'suit-shirt');
  for (const sx of [-1, 1]) part(g, geometry('suit-lapel' + sx, () => {
    const s = new T.Shape(); s.moveTo(sx * .1, 1.56); s.lineTo(sx * .2, 1.38); s.lineTo(sx * .02, 1.06); s.lineTo(0, 1.1); s.lineTo(sx * .1, 1.56);
    const e = new T.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }); return e;
  }), '#2A3742', [0, 0, .068], 'suit-lapel');
  part(g, geometry('suit-tie', () => {
    const s = new T.Shape(); s.moveTo(-.018, 1.53); s.lineTo(.018, 1.53); s.lineTo(.03, 1.2); s.lineTo(0, 1.15); s.lineTo(-.03, 1.2); s.lineTo(-.018, 1.53);
    const e = new T.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }); return e;
  }), '#6F4A44', [0, 0, .072], 'suit-tie');
  // Buttons and the tie clip: the owned light.
  metalBox(g, [.07, .012, .01], [0, 1.36, .088], 'gold', 'emit-clasp-tie-clip', .004, .8);
  for (const y of [.98, .86]) { const b = cyl(g, .018, .018, .012, [.03, y, .1], 'gold', 'emit-clasp-button', .8); b.rotation.x = Math.PI / 2; }
  box(g, [.1, .012, .02], [-.22, 1.3, .1], 'cream', 'pocket-square', .004);
  g.rotation.y = -.2;
  return g;
}

export function passport() {
  const g = group('passport');
  // A closed booklet propped on its lower edge, cover to the camera, with a
  // folded boarding card tucked in behind it. Blank: no words, no crest.
  const p = group('passport-book');
  const COVER = '#2E4A57';
  box(p, [.5, .7, .05], [0, .35, 0], COVER, 'passport-cover', .03);
  box(p, [.47, .67, .036], [.008, .35, -.002], 'paper', 'passport-pages', .01);
  box(p, [.02, .7, .052], [-.245, .35, 0], '#26404C', 'passport-spine', .008);
  // Embossed seal: a ring and a boss, the owned light.
  arc(p, .1, .012, Math.PI * 2, [.01, .44, .027], 'gold', 'emit-seal-ring', .8, 40);
  const boss = cyl(p, .06, .06, .008, [.01, .44, .027], 'gold', 'emit-seal-boss', .8); boss.rotation.x = Math.PI / 2;
  box(p, [.2, .02, .006], [.01, .2, .027], '#B8955A', 'cover-rule', .003);
  p.position.set(0, 0, .06); p.rotation.x = -.28; g.add(p);
  const t = group('boarding-card');
  box(t, [.62, .3, .012], [0, .15, 0], 'cream', 'card-stock', .015);
  box(t, [.012, .26, .014], [.17, .15, 0], '#C9BFA9', 'card-perforation', .002);
  for (let i = 0; i < 3; i++) box(t, [.22, .02, .014], [-.12, .08 + i * .06, 0], '#B7AE9C', 'card-band', .004);
  t.position.set(.12, .02, -.12); t.rotation.set(-.5, .2, 0); g.add(t);
  g.rotation.y = -.1;
  return g;
}

export function gymBag() {
  const g = group('gym-bag');
  // A sport holdall: rounded body, darker end panels, two carry handles, a
  // shoulder strap draped behind, and a membership fob on a short loop.
  const BAG = '#3D6B6F';
  box(g, [.98, .5, .46], [0, .27, 0], BAG, 'bag-body', .2);
  for (const x of [-.47, .47]) box(g, [.06, .46, .42], [x, .27, 0], INK, 'bag-end', .16);
  box(g, [.86, .02, .03], [0, .52, 0], INK, 'bag-zip', .006);
  box(g, [.02, .03, .05], [.2, .52, .02], STEEL, 'zip-pull', .005);
  box(g, [.84, .05, .012], [0, .16, .232], 'chalk', 'reflective-band', .006);
  for (const z of [-.13, .13]) { const h = arc(g, .17, .022, Math.PI, [0, .5, z], INK, 'bag-handle'); h.scale.y = .8; }
  const strap = arc(g, .5, .02, Math.PI * .9, [0, .3, -.26], INK, 'shoulder-strap'); strap.rotation.z = Math.PI * .05; strap.rotation.x = -.5;
  // Membership fob: a rounded tag on a loop off the near handle. The owned light.
  rod(g, [.0, .62, .13], [.06, .5, .22], .008, STEEL, 'fob-loop', .6);
  const fob = group('fob');
  box(fob, [.12, .17, .02], [0, 0, 0], '#2B3642', 'fob-body', .04);
  metalBox(fob, [.06, .05, .006], [0, .02, .012], 'gold', 'emit-chip-fob', .01, .8);
  fob.position.set(.07, .4, .25); fob.rotation.set(-.15, -.1, .15); g.add(fob);
  g.rotation.y = .3;
  return g;
}

// Immersive 2 Stage D (IM2 W5, IM4-03): the creator desk, one scene shared by
// YouVideo and Streaming. Each piece of gear the shop sells is its own glow
// kind, so an owned item's part is lit and an unowned one stays as the rest
// state: the PC (monitor and tower, `screen`), the studio light (`lamp`), the
// microphone on its arm (`mic`), the webcam on the monitor (`camera`) and the
// green screen on the side wall (`backdrop`). The desk is built here, not via
// desk(), because desk() carries a laptop screen and a lamp shade that would
// land in this scene's `screen` and `lamp` masks.
export function creatorDesk() {
  const g = shell('creator-desk');
  // Desk.
  const dk = group('creator-desk-frame');
  legs(dk, 1.9, .62, .7, 'dark'); box(dk, [2.1, .08, .82], [0, .745, 0], 'oak', 'desktop');
  put(g, dk, .25, -1.12, 0, 1, .1);
  // Monitor (screen) and PC tower with a glass side panel (screen).
  const mon = group('monitor');
  box(mon, [.06, .3, .06], [0, .15, 0], 'dark', 'monitor-stand', .01); box(mon, [.26, .02, .18], [0, .01, 0], 'dark', 'monitor-foot', .01);
  box(mon, [.9, .52, .04], [0, .52, 0], 'dark', 'monitor-shell', .02); box(mon, [.84, .46, .01], [0, .52, .022], 'glass', 'emit-screen-monitor', .006);
  // Webcam clipped on the monitor's top edge (camera).
  box(mon, [.22, .1, .1], [0, .83, .01], INK, 'webcam-body', .035);
  const lensC = cyl(mon, .036, .036, .014, [0, .83, .065], 'glass', 'emit-camera-lens'); lensC.rotation.x = Math.PI / 2;
  put(g, mon, .15, -1.3, 0, 1, .885);
  box(g, [.3, .62, .6], [1.08, 1.195, -1.18], '#2B3642', 'pc-tower', .02);
  box(g, [.012, .5, .48], [1.236, 1.195, -1.18], 'glass', 'emit-screen-tower', .006);
  box(g, [.5, .02, .18], [.12, .895, -.86], '#2B3642', 'keyboard', .01);
  box(g, [.08, .02, .12], [.5, .895, -.86], '#2B3642', 'mouse', .02);
  // Microphone on a boom arm clamped to the desk's left edge (mic).
  rod(g, [-.72, .885, -1.4], [-.72, 1.3, -1.4], .018, IRON, 'mic-arm');
  rod(g, [-.72, 1.3, -1.4], [-.36, 1.5, -.92], .02, IRON, 'mic-arm');
  rod(g, [-.36, 1.5, -.92], [-.3, 1.36, -.8], .018, IRON, 'mic-arm');
  const micBody = cyl(g, .075, .065, .3, [-.3, 1.22, -.78], '#3A4650', 'mic-body'); micBody.rotation.x = .2;
  const grille = ball(g, [.085, .1, .085], [-.3, 1.4, -.8], '#C9CDD2', 'emit-mic-grille');
  grille.material = material('#C9CDD2', .5);
  // Studio light: a softbox on a stand at the right (lamp).
  const LX = -1.25, LZ = .85;
  rod(g, [LX, .1, LZ], [LX, 1.6, LZ], .02, IRON, 'light-stand');
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; rod(g, [LX + Math.cos(a) * .22, .1, LZ + Math.sin(a) * .22], [LX, .5, LZ], .015, IRON, 'light-leg'); }
  const soft = group('softbox');
  box(soft, [.5, .5, .2], [0, 0, 0], '#2B3642', 'softbox-shell', .03);
  box(soft, [.44, .44, .01], [0, 0, .102], 'cream', 'emit-lamp-softbox', .01);
  soft.position.set(LX + .04, 1.72, LZ - .02); soft.rotation.y = 1.9; g.add(soft);
  // Green screen on the side wall, pulled down from its roller (backdrop).
  box(g, [.12, .1, 1.5], [-1.86, 1.84, -.35], IRON, 'screen-roller', .03);
  box(g, [.02, 1.6, 1.42], [-1.88, 1.05, -.35], '#5E8C6A', 'emit-backdrop-cloth', .006);
  // Gaming chair (gear, no light).
  const ch = group('gaming-chair');
  cyl(ch, .3, .3, .04, [0, .06, 0], 'dark', 'chair-star');
  rod(ch, [0, .06, 0], [0, .45, 0], .03, STEEL, 'chair-post', .6);
  box(ch, [.56, .1, .52], [0, .5, 0], '#3A4650', 'chair-seat', .05);
  box(ch, [.52, .78, .1], [0, .92, .24], '#3A4650', 'chair-back', .05);
  box(ch, [.3, .14, .06], [0, 1.18, .2], '#8C4A42', 'chair-headrest', .03);
  for (const s of [-1, 1]) box(ch, [.06, .22, .4], [s * .3, .62, 0], '#2B3642', 'chair-arm', .02);
  put(g, ch, .15, -.3, Math.PI + .2, .95, .1);
  box(g, [1.6, .018, 1.4], [.25, .102, .1], 'clay', 'desk-rug', .16);
  put(g, plant(), 1.6, 1.1, 0, .7, .1);
  return g;
}

// Immersive 2 Stage E (IM4-02): the travel map slab, one scene for the Travel
// app's Destinations tab. A flat plate of water with the land raised on it as
// a stylised pixel map: 90 x 45 cells, each 4 degrees of longitude by 3 of
// latitude (lon -168..192, lat 79..-56), rasterised once from public-domain
// Natural Earth land outlines and kept here as plain rows, so the bake needs no
// data files. Rows of land are merged into runs, so the plate is a few hundred
// boxes, not thousands. No glow parts: the pins are drawn by the app over the
// image (light = visited), at positions computed from the same grid
// (lib/travel/mapCoordinates.ts reads MAP_GRID below through its numbers).
export const MAP_GRID = { cols: 90, rows: 45, cell: .05, lon0: -168, lat0: 79, lonStep: 4, latStep: 3, landTop: .14 };
const LAND_ROWS = [
  '.................######.#############........###...................##.....................',
  '...........###.#.#####......#########...................#.......#######......#............',
  '..###.....###############...#########...........##.....#...#######################........',
  '##############################################.###..###....#######################...#....',
  '###############################################.######################################....',
  '.##################....###...###...........############################################...',
  '.####.#############...###..................######################################.#.......',
  '........############...####.............##..##.##############################....##.......',
  '..........##################...........###.###################################...#........',
  '..........##################.............#####################################............',
  '...........###############..#............####################################.............',
  '...........################..............########..###.#####################.#............',
  '...........#############................###..#########.####################..#............',
  '...........############.................##.....#.#######################.#................',
  '............###########.................#####......#####################...##.............',
  '.............#########..................######.#...#####################..................',
  '.............#######.#.................##################################.................',
  '..............####...#................##################################..................',
  '...............###....................###################..############...................',
  '...............###.#..................###################...####.#####....................',
  '................####..................##################....###..####...#.................',
  '...................##.................#################.....##....###...#.................',
  '....................#..##.............###############.#......#......#.....................',
  '.....................######............################..................#................',
  '......................#######..........###.###########.............#...#..................',
  '......................########..............##########............##..##..................',
  '......................########..............#########..............#.####.................',
  '......................##########.............#######...............##.#.#..###............',
  '......................###########............#######.................#......###...........',
  '......................###########............#######......................................',
  '.......................##########............#######.......................#.#............',
  '.......................#########.............#######.##..................###.##...........',
  '........................########.............######..#..................#######...........',
  '........................########.............######..#.................#########..........',
  '........................######................#####..#................##########..........',
  '........................######................####....................##########..........',
  '........................#####.................####.....................#########..........',
  '........................#####.................###......................##...####..........',
  '........................####.................................................###..........',
  '.......................####..........................................................#....',
  '.......................###....................................................#......#....',
  '.......................##...........................................................#.....',
  '.......................###................................................................',
  '.......................##.................................................................',
  '........................#.................................................................',
];
export function travelMap() {
  const g = group('travel-map');
  const { cols, rows, cell } = MAP_GRID;
  const W = cols * cell, D = rows * cell;
  // The plate: an oak frame under a still sea.
  box(g, [W + .26, .06, D + .26], [0, .03, 0], 'oak', 'map-frame', .05);
  box(g, [W + .14, .05, D + .14], [0, .085, 0], '#2F4C58', 'map-sea', .02);
  // Land runs, raised a little off the sea.
  const LAND = '#B9B49C';
  LAND_ROWS.forEach((row, r) => {
    let c = 0;
    while (c < cols) {
      if (row[c] !== '#') { c++; continue; }
      let e = c; while (e < cols && row[e] === '#') e++;
      const len = (e - c) * cell;
      const x = -W / 2 + c * cell + len / 2, z = -D / 2 + (r + .5) * cell;
      box(g, [len, .03, cell], [x, .125, z], LAND, 'map-land', .004);
      c = e;
    }
  });
  return g;
}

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
  // Immersive 2 Stage B: rental room variants, the corner office, season strips.
  'room-shared': { title: 'Shared room', build: roomShared, category: 'Home' },
  'room-bedsit': { title: 'Bedsit', build: roomBedsit, category: 'Home' },
  'office-exec': { title: 'Corner office', build: officeExec, category: 'Business' },
  ...Object.fromEntries(['winter', 'spring', 'summer', 'autumn'].map(t => ['season-' + t, { title: t[0].toUpperCase() + t.slice(1) + ' strip', build: () => seasonStrip(t), category: 'Stage' }])),
  ...Object.fromEntries(['studio','condo','suburban','townhouse','penthouse','mansion'].map(t=>['house-'+t,{title:t[0].toUpperCase()+t.slice(1),build:()=>house(t),category:'House'}])),
  // Stage 9: onboarding and store objects.
  'delivery-bag': { title: 'Delivery bag', build: deliveryBag, category: 'Hero' },
  'id-badge': { title: 'ID badge', build: idBadge, category: 'Hero' },
  'shop-shutter': { title: 'Shopfront', build: shopShutter, category: 'Hero' },
  'kettlebell': { title: 'Kettlebell', build: kettlebell, category: 'Hero' },
  'backpack': { title: 'Backpack', build: backpack, category: 'Hero' },
  'cash-phone': { title: 'Cash and phone', build: cashPhone, category: 'Hero' },
  'ring-light': { title: 'Ring light', build: ringLight, category: 'Hero' },
  'safe': { title: 'Safe', build: safe, category: 'Hero' },
  'suitcase': { title: 'Suitcase', build: suitcase, category: 'Hero' },
  'key-tag': { title: 'Key and tag', build: keyTag, category: 'Hero' },
  'stroller': { title: 'Stroller', build: stroller, category: 'Hero' },
  'stethoscope': { title: 'Stethoscope', build: stethoscope, category: 'Hero' },
  'duffel': { title: 'Duffel and tags', build: duffel, category: 'Hero' },
  'rent-sign': { title: 'Yard sign', build: rentSign, category: 'Hero' },
  'hourglass': { title: 'Hourglass', build: hourglass, category: 'Hero' },
  'crown': { title: 'Crown', build: crown, category: 'Hero' },
  'dice': { title: 'Dice', build: dice, category: 'Hero' },
  'gift-box': { title: 'Gift box', build: giftBox, category: 'Hero' },
  'headphones': { title: 'Headphones', build: headphones, category: 'Hero' },
  'frame': { title: 'Picture frame', build: easelFrame, category: 'Hero' },
  // Immersive 2 Stage B: the household's vehicle on Home's plinth.
  'car-sedan': { title: 'Compact sedan', build: carSedan, category: 'Hero' },
  'motorbike': { title: 'Motorcycle', build: motorbike, category: 'Hero' },
  // Immersive 2 Stage D: Market possessions and the creator desk.
  'bicycle': { title: 'Bicycle', build: bicycle, category: 'Hero' },
  'guitar': { title: 'Acoustic guitar', build: guitar, category: 'Hero' },
  'suit-hanger': { title: 'Suit on a valet stand', build: suitHanger, category: 'Hero' },
  'passport': { title: 'Passport', build: passport, category: 'Hero' },
  'gym-bag': { title: 'Gym bag', build: gymBag, category: 'Hero' },
  'creator-desk': { title: 'Creator desk', build: creatorDesk, category: 'Business' },
  // Immersive 2 Stage E: the Travel map slab.
  'travel-map': { title: 'Travel map', build: travelMap, category: 'Business' },
};
