// Car drawings, real photos by model, and the welcome-page slides.

export const SHAPES={
 Saloon:{b:'M18 97 L36 74 Q58 67 96 63 L126 41 Q141 34 176 34 L214 36 Q232 38 250 60 L292 67 Q306 71 306 86 L306 99 Q306 105 298 105 L22 105 Q14 105 18 97Z',w:['M134 45 Q145 39 172 39 L178 39 L178 62 L114 63Z','M186 39 L212 40 Q226 42 240 61 L186 62Z'],x:[82,238]},
 Wagon:{b:'M18 97 L36 74 Q58 67 96 63 L126 40 Q140 33 172 33 L262 34 Q280 36 290 58 L300 70 Q306 74 306 86 L306 99 Q306 105 298 105 L22 105 Q14 105 18 97Z',w:['M134 44 Q144 38 170 38 L178 38 L178 62 L114 63Z','M186 38 L230 38 L230 62 L186 62Z','M238 38 L262 39 Q276 41 284 60 L238 62Z'],x:[82,240]},
 Hatchback:{b:'M30 97 L42 74 Q62 67 98 63 L128 39 Q140 31 172 31 L226 33 Q246 35 256 62 L268 86 L268 99 Q268 105 260 105 L34 105 Q26 105 30 97Z',w:['M136 43 Q146 36 170 36 L178 36 L178 61 L116 62Z','M186 36 L224 37 Q238 39 246 61 L186 61Z'],x:[86,222]},
 SUV:{b:'M16 99 L20 72 Q28 62 68 58 L102 31 Q110 23 138 23 L244 23 Q262 23 274 40 L294 61 Q306 66 306 80 L306 101 Q306 107 298 107 L22 107 Q14 107 16 99Z',w:['M110 34 Q117 28 138 28 L176 28 L176 57 L84 57Z','M184 28 L240 28 Q252 28 260 39 L276 57 L184 57Z'],x:[80,240]},
 Pickup:{b:'M16 99 L20 72 Q28 62 64 58 L96 30 Q104 23 128 23 L176 23 Q188 23 190 34 L192 60 L302 60 Q306 61 306 68 L306 101 Q306 107 298 107 L22 107 Q14 107 16 99Z',w:['M104 33 Q110 28 128 28 L180 28 L182 56 L80 56Z'],x:[78,244]},
 Minivan:{b:'M18 101 L22 64 Q30 46 62 40 L92 24 Q100 20 120 20 L270 20 Q296 20 302 46 L306 101 Q306 107 298 107 L22 107 Q14 107 18 101Z',w:['M64 48 L96 28 Q102 25 116 25 L140 25 L140 56 L58 56Z','M150 25 L200 25 L200 56 L150 56Z','M210 25 L262 25 L262 56 L210 56Z','M272 25 Q292 26 296 46 L296 56 L272 56Z'],x:[78,244]},
 Van:{b:'M16 101 L18 50 Q20 22 52 20 L282 20 Q302 20 304 44 L306 101 Q306 107 298 107 L22 107 Q14 107 16 101Z',w:['M28 48 Q30 28 54 28 L84 28 L84 56 L26 56Z','M94 28 L140 28 L140 56 L94 56Z','M150 28 L196 28 L196 56 L150 56Z','M206 28 L252 28 L252 56 L206 56Z','M262 28 L280 28 Q294 28 296 44 L296 56 L262 56Z'],x:[76,246]},
};
export const PAINT={Yellow:'#ffd23f',Coral:'#ff5a36',Violet:'#8b7bff',White:'#ecebe7',Silver:'#bfc2cc',Black:'#2b2b33',Blue:'#3d7bff',Red:'#ff4545',Green:'#3ccf8e',Grey:'#8d9099',Gray:'#8d9099',Navy:'#1f2f57',Champagne:'#d9c7a3',Gold:'#c9a24a',Brown:'#7a5236',Maroon:'#7a1f2b',Orange:'#ff8a2a',Beige:'#e3d6bd',Pearl:'#f3f1ea'};
export function carSVG(type,paint,id){
 const s=SHAPES[type]||SHAPES.Saloon,c=PAINT[paint]||(/^#[0-9a-f]{3,8}$/i.test(paint)?paint:'#bfc2cc');id=String(id).replace(/[^\w-]/g,'');
 const wheel=x=>`<g class="wheel"><circle cx="${x}" cy="105" r="21" fill="#0d0d10"/><circle cx="${x}" cy="105" r="11" fill="#c9c9d2"/><path d="M${x} 95v20M${x-10} 105h20M${x-7} 98l14 14M${x+7} 98l-14 14" stroke="#6b6b76" stroke-width="2.4"/></g>`;
 return `<svg viewBox="0 0 320 134" role="img" aria-label="${s===SHAPES[type]?type:'Car'} drawing"><defs><linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
 <ellipse cx="162" cy="127" rx="140" ry="7" fill="#0c0c11" opacity=".16"/>
 <path d="${s.b}" fill="${c}" stroke="#0c0c11" stroke-opacity=".14" stroke-width="1.5"/><path d="${s.b}" fill="url(#g${id})"/>
 ${s.w.map(p=>`<path d="${p}" fill="#14141c" opacity=".92"/>`).join('')}
 <rect x="292" y="74" width="12" height="7" rx="3" fill="#fff6c9"/><rect x="18" y="80" width="10" height="6" rx="3" fill="#ff3b3b"/>
 ${wheel(s.x[0])}${wheel(s.x[1])}</svg>`;
}

// Wikimedia Commons photos in public/cars, matched to a car by model name.
export const PHOTOS={"Premio": {"f": "premio.jpg", "file": "TOYOTA PREMIO T260 20160704 01.jpeg", "by": "CEFICEFI", "lic": "CC BY-SA 4.0"}, "Allion": {"f": "allion.jpg", "file": "Toyota Allion T260.jpg", "by": "TTTNIS", "lic": "Public domain"}, "Corolla": {"f": "corolla.jpg", "file": "Toyota COROLLA Axio 1.3X (E160) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Vitz": {"f": "vitz.jpg", "file": "Toyota Vitz 1.3F (XP130) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Fielder": {"f": "fielder.jpg", "file": "Toyota COROLLA FIELDER 1.5X (E161G) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Noah": {"f": "noah.jpg", "file": "2007 Toyota Noah (front).jpg", "by": "Andrew Bone", "lic": "CC BY 2.0"}, "Voxy": {"f": "voxy.jpg", "file": "Toyota VOXY ZS 2WD (ZRR80W) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Alphard": {"f": "alphard.jpg", "file": "TOYOTA ALPHARD HYBRID (AH30) China (front).jpg", "by": "Dinkun Chen", "lic": "CC BY-SA 4.0"}, "RAV4": {"f": "rav4.jpg", "file": "2015 Toyota Rav4 LE in Barcelona Red Metallic, Front Left, 10-08-2022.jpg", "by": "Elise240SX", "lic": "CC BY-SA 4.0"}, "Forester": {"f": "forester.jpg", "file": "Subaru Forester (SJ) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Prado": {"f": "prado.jpg", "file": "2013-2017 Toyota Land Cruiser Prado (front).jpg", "by": "Self-Proclaimed-Car-Enthusiast", "lic": "CC BY-SA 4.0"}, "Land Cruiser V8": {"f": "lcv8.jpg", "file": "2017 Toyota Land Cruiser 4.5 VX V8 in Super White, front left.jpg", "by": "Ethan Llamas", "lic": "CC BY-SA 4.0"}, "Hilux": {"f": "hilux.jpg", "file": "Toyota Hilux Double Cab 3.0 D-4D front.jpg", "by": "M 93", "lic": "CC BY-SA 3.0"}, "Hiace": {"f": "hiace.jpg", "file": "2022 Toyota Hiace 3.0 Commuter in white, front right.jpg", "by": "Ethan Llamas", "lic": "CC BY-SA 4.0"}, "C200": {"f": "c200.jpg", "file": "Mercedes-Benz C200 AVANTGARDE (W205) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "RX 350": {"f": "lexus.jpg", "file": "2013 Lexus RX350, Front Left, 09-14-2020.jpg", "by": "SsmIntrigue", "lic": "CC BY-SA 4.0"}, "Harrier": {"f": "harrier.jpg", "file": "Toyota HARRIER GRAND (ZSU60W) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "X-Trail": {"f": "xtrail.jpg", "file": "Nissan X-TRAIL AXIS (DBA-T31) front.jpg", "by": "Tokumeigakarinoaoshima", "lic": "CC BY-SA 4.0"}, "Note": {"f": "note.jpg", "file": "Nissan NOTE (E12) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Fit": {"f": "fit.jpg", "file": "Honda FIT 13G (GK) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "CR-V": {"f": "crv.jpg", "file": "2015 Honda CR-V EX-L in Modern Steel Metallic, Front Right, 09-04-2022.jpg", "by": "Elise240SX", "lic": "CC BY-SA 4.0"}, "Demio": {"f": "demio.jpg", "file": "Mazda DEMIO 13S (DJ) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "CX-5": {"f": "cx5.jpg", "file": "Mazda CX-5 XD L Package (KE) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Pajero": {"f": "pajero.jpg", "file": "Mitsubishi Pajero (V80) front.jpg", "by": "M 93", "lic": "CC BY-SA 3.0"}, "Swift": {"f": "swift.jpg", "file": "Suzuki SWIFT XG (ZC72S) front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "Golf": {"f": "golf.jpg", "file": "Volkswagen GOLF VII TSI front.JPG", "by": "Tokumeigakarinoaoshima", "lic": "CC0"}, "D-Max": {"f": "dmax.jpg", "file": "2020 Isuzu D-Max LS-U front.jpg", "by": "LuvsMG481", "lic": "CC BY-SA 4.0"}, "Tucson": {"f": "tucson.jpg", "file": "2016 Hyundai Tucson 2.0L Premium AWD in Caribbean Blue, front left, 2024-08-16.jpg", "by": "Elise240SX", "lic": "CC BY-SA 4.0"}};
const PKEYS = Object.keys(PHOTOS).sort((a, b) => b.length - a.length);
export const photoFor = name => {
  if (!name) return null;
  const k = PKEYS.find(k => name.includes(k));
  return k ? PHOTOS[k] : null;
};

export const SLIDES=[
 {k:'rav4',name:'Toyota RAV4',c:'#c3122f',cred:'RAV4'},
 {k:'demio',name:'Mazda Demio',c:'#1e6ad8',cred:'Demio'},
 {k:'xtrail',name:'Nissan X-Trail',c:'#9c7f50',cred:'X-Trail'},
 {k:'voxy',name:'Toyota Voxy',c:'#1a2b4c',cred:'Voxy'},
 {k:'cx5',name:'Mazda CX-5',c:'#b0122c',cred:'CX-5'},
 {k:'tucson',name:'Hyundai Tucson',c:'#2a7fd4',cred:'Tucson'},
 {k:'pajero',name:'Mitsubishi Pajero',c:'#5f6e80',cred:'Pajero'},
 {k:'prado',name:'Toyota Prado',c:'#17171c',cred:'Prado'},
];

export const BGS = ['linear-gradient(160deg,#ffffff,#f1efff)','linear-gradient(160deg,#ffffff,#fff0eb)','linear-gradient(160deg,#ffffff,#fff7d6)','linear-gradient(160deg,#ffffff,#eaf5fb)','linear-gradient(160deg,#ffffff,#f2f2f5)'];
