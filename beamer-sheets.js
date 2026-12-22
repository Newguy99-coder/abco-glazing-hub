// BEAMER — the sample architectural sheets, drawn as vectors. Everything on them is made up.
// They stand in for real PDFs until the PDF viewer (Stage 2) replaces them. No project or price data belongs here: this file is public.
window.BeamerSheets = (() => {
  const PAGE = { w: 3600, h: 2400 };        // a 36 x 24 in sheet at 100 units an inch; markups store 0-1 of it
  const F = 25, BX = 330, GY = 1190;        // elevations at 1/4" = 1'-0": 25 units a foot; west corner and ground line
/* openings: mark, feet from the west corner, sill, width, height, bays, rows */
const NORTH=[['SF1',1.67,0,16,9,4,2],['SF1',20,0,16,9,4,2],['CW1',39.17,0,20,18,4,4],['SF2',62.5,0,10,9,3,2]];
const SOUTH=[...[7.5,24.17,40.83,57.5,74.17].map(x=>['W1',x,15,4,5,1,1]),...[5.83,22.5,55.83,72.5].map(x=>['W2',x,3,6,5,2,1]),['D1',40.83,0,6,7,2,1]];
/** Where each sample opening sits on its sheet: [mark, [left, top, width, height] in page units] */
const boxes=l=>l.map(o=>[o[0],[BX+o[1]*F,GY-(o[2]+o[4])*F,o[3]*F,o[4]*F]]);
const OPENINGS={north:boxes(NORTH),south:boxes(SOUTH),plan:[['INT1',[1000,1180,300,26]]],schedule:[]};
const fit=(t,size,width)=>Math.min(size,Math.round(width/(String(t||'').length*.5||1)));   // long names shrink to stay in the title block

/* ---- drawing helpers ---- */
const e=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const P=(d,w=2,x='')=>`<path d="${d}" stroke-width="${w}" ${x}/>`;
const T=(x,y,t,s=20,a='start',x2='')=>`<text x="${x}" y="${y}" font-size="${s}" text-anchor="${a}" fill="#1d2529" stroke="none" ${x2}>${e(t)}</text>`;
const R=(x,y,w,h,s=2,f='none')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" stroke-width="${s}" fill="${f}"/>`;
const tick=(x,y)=>P(`M${x-8} ${y+8}L${x+8} ${y-8}`,3.5);
const dimH=(a,b,y,t)=>P(`M${a-14} ${y}H${b+14}M${a} ${y-16}V${y+16}M${b} ${y-16}V${y+16}`,1.2)+tick(a,y)+tick(b,y)+T((a+b)/2,y-9,t,19,'middle');
const dimV=(x,a,b,t)=>P(`M${x} ${a-14}V${b+14}M${x-16} ${a}H${x+16}M${x-16} ${b}H${x+16}`,1.2)+tick(x,a)+tick(x,b)+`<text transform="translate(${x-9} ${(a+b)/2})rotate(-90)" font-size="19" text-anchor="middle" fill="#1d2529" stroke="none">${e(t)}</text>`;
const grid=(x,y1,y2,l)=>P(`M${x} ${y1}V${y2}`,1,'stroke-dasharray="46 9 8 9" stroke="#7a8488"')+`<circle cx="${x}" cy="${y1-30}" r="30" stroke-width="2.200" fill="#fff"/>`+T(x,y1-20,l,28,'middle');
const key=(x,y,n)=>`<path d="M${x-17} ${y}l8.500-15h17l8.500 15-8.500 15h-17z" stroke-width="1.600" fill="#fff"/>`+T(x,y+7,n,19,'middle');
const lead=(x,y,X,Y)=>P(`M${x} ${y}L${X} ${Y}`,1.3)+`<circle cx="${x}" cy="${y}" r="4.500" fill="#1d2529" stroke="none"/>`;
const title=(x,y,n,t,s)=>`<circle cx="${x}" cy="${y}" r="38" stroke-width="2.500" fill="#fff"/>`+P(`M${x-38} ${y}H${x+38+t.length*20}`,2.5)+T(x,y-8,n,27,'middle','font-weight="600"')+T(x,y+27,'A-501',16,'middle')+T(x+54,y-10,t,31,'start','font-weight="700"')+T(x+54,y+27,s,20);
const lvl=(y,t,h)=>P(`M${BX-60} ${y}H${BX+90*F+130}`,1,'stroke-dasharray="26 9"')+`<circle cx="${BX+90*F+130}" cy="${y}" r="13" stroke-width="1.800" fill="#fff"/><path d="M${BX+90*F+130} ${y-13}a13 13 0 010 26zM${BX+90*F+117} ${y}a13 13 0 0113-13v13z" fill="#1d2529" stroke="none"/>`+T(BX+90*F+152,y-7,t,19)+T(BX+90*F+152,y+19,h,19);
function glaz(x,y,w,h,c,r,k,door,tag){            // frame, sightlines, glass strokes
 const f=2*k/12*1; let o=R(x,y,w,h,3.2,'#e6eef0')+R(x+f,y+f,w-2*f,h-2*f,1.1);
 for(let i=1;i<c;i++){const X=x+w*i/c;o+=P(`M${X-f/2} ${y+f}V${y+h-f}M${X+f/2} ${y+f}V${y+h-f}`,1.1)}
 const ys=r===2?[y+h*.24]:Array.from({length:r-1},(_,i)=>y+h*(i+1)/r);
 ys.forEach(Y=>o+=P(`M${x+f} ${Y-f/2}H${x+w-f}M${x+f} ${Y+f/2}H${x+w-f}`,1.1));
 for(let i=0;i<c;i++){const X=x+w*(i+.3)/c,Y=y+h*.62,d=Math.min(w/c,h)*.17;o+=P(`M${X} ${Y}l${d} ${-d}M${X+d*.45} ${Y+d*.1}l${d*.7} ${-d*.7}`,.9,'stroke="#7b8c92"')}
 if(door){const dw=w/c,n=door==='pair'?2:1,X=door==='pair'?x:x+dw,D=door==='pair'?w/2:dw,H=7*k;for(let i=0;i<n;i++){const a=X+i*D;o+=R(a,y+h-H,D,H,2.4,'#e6eef0')+R(a+k*.3,y+h-H+k*.35,D-k*.6,H-k*1.1,1.2)+P(i||n===1?`M${a+D} ${y+h-H}L${a} ${y+h-H/2}L${a+D} ${y+h}`:`M${a} ${y+h-H}L${a+D} ${y+h-H/2}L${a} ${y+h}`,.9,'stroke-dasharray="12 7"')+P(`M${(i||n===1)?a+k*.45:a+D-k*.45} ${y+h-H*.52}v${k*.9}`,3)}}
 return o}
const DEFS=`<pattern id="bmBr" width="33" height="22" patternUnits="userSpaceOnUse"><path d="M0 .5H33M0 11.500H33M8 0V11M24.500 11V22" stroke="#a9b2b5" stroke-width=".9" fill="none"/></pattern><pattern id="bmPn" width="100" height="75" patternUnits="userSpaceOnUse"><path d="M0 .6H100M.6 0V75" stroke="#929ca0" stroke-width="1.200" fill="none"/></pattern><pattern id="bmEa" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 26L26 0M9 26L26 9M0 17L17 0" stroke="#59656a" stroke-width="1" fill="none"/></pattern><pattern id="bmPo" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 9L9 0" stroke="#2b3438" stroke-width="1.500"/></pattern>`;
function frame(s, p){
 let o=`<rect width="3600" height="2400" fill="#fff" stroke="none"/>`+R(60,60,3480,2280,6)+P('M3020 60V2340',4);
 for(let i=1;i<8;i++)o+=P(`M${60+i*370} 36V60M${60+i*370} 2340V2364`,2);for(let i=1;i<6;i++)o+=P(`M36 ${60+i*380}H60M3540 ${60+i*380}H3564`,2);
 o+=T(3060,150,'SAMPLE ARCHITECTS',36,'start','font-weight="700"')+T(3060,186,'Architecture and planning',21)+T(3060,214,'100 Example Avenue, Sampletown, NJ',21)+P('M3020 250H3540',2)
 +T(3060,290,'CONSULTANTS',17)+T(3060,322,'Structural: Example Engineers',21)+T(3060,350,'MEP: Placeholder Group',21)+P('M3020 520H3540',2)
 +T(3060,560,'SEAL',17)+`<circle cx="3280" cy="690" r="112" stroke-width="2"/><circle cx="3280" cy="690" r="84" stroke-width="1.300"/>`+T(3280,684,'SAMPLE',30,'middle','font-weight="700"')+T(3280,714,'not for construction',18,'middle')+P('M3020 850H3540',2)
 +T(3060,890,'REVISIONS',17)+P('M3020 910H3540M3020 950H3540M3020 990H3540M3020 1030H3540M3020 1070H3540M3020 1110H3540M3100 910V1110M3390 910V1110',1.2)+T(3060,938,'No.',18,'middle')+T(3116,938,'Description',18)+T(3406,938,'Date',18)+T(3060,978,s.rev,19,'middle')+T(3116,978,'100% CD, issued for bid',19)+T(3406,978,s.date,19)
 +T(3060,1330,'PROJECT',17)+T(3060,1374,p.name,fit(p.name,36,460),'start','font-weight="700"')+T(3060,1408,'Sample project, all data made up',21)+P('M3020 1500H3540M3020 1640H3540M3020 1840H3540',2)
 +T(3060,1536,'PROJECT NO.',17)+T(3060,1572,p.number,fit(p.number,24,210))+T(3300,1536,'DRAWN / CHECKED',17)+T(3300,1572,'SA / SA',24)+T(3060,1612,'SCALE  '+(s.ns?'None':'As noted'),20)
 +T(3060,1680,'SHEET TITLE',17)+T(3060,1740,s.t.toUpperCase(),fit(s.t,44,460),'start','font-weight="700"')+T(3060,1880,'SHEET NUMBER',17)+T(3280,2130,s.n,fit(s.n,168,470),'middle','font-weight="700"')+T(3280,2290,`Sheet ${s.page} of ${s.pages}`,21,'middle');return o}
function bldg(op,dir){
 const top=GY-24*F,r=BX+90*F;let o='';
 o+=`<rect x="${BX}" y="${GY-12*F}" width="${90*F}" height="${12*F}" fill="url(#bmBr)" stroke="none"/><rect x="${BX}" y="${top}" width="${90*F}" height="${12*F}" fill="url(#bmPn)" stroke="none"/>`;
 o+=R(BX,top,90*F,24*F,4)+R(BX-9,top-12,90*F+18,17,2.6,'#fff')+R(BX,GY-12.4*F,90*F,.8*F,1.8,'#fff')+R(BX,GY-1.3*F,90*F,1.3*F,1.6,'#fff');
 [37.6,61].forEach(f=>{if(dir==='n')o+=P(`M${BX+f*F} ${top}V${GY}`,1.4)});
 op.forEach(a=>{const x=BX+a[1]*F,y=GY-(a[2]+a[4])*F,w=a[3]*F,h=a[4]*F;
  if(a[0][0]==='W')o+=R(x-9,y-22,w+18,22,1.6,'#fff')+R(x-11,y+h,w+22,11,1.8,'#fff');
  if(a[0]==='SF1'||a[0]==='SF2')o+=R(x-12,y-34,w+24,20,2,'#fff')+P(`M${x} ${y-34}l0-44M${x+w} ${y-34}l0-44M${x} ${y-78}l-10 6M${x+w} ${y-78}l10 6`,1.3);
  o+=glaz(x,y,w,h,a[5],a[6],F,a[0]==='D1'?'pair':a[0]==='SF2'?'single':'')});
 if(dir==='n'){[78,87].forEach(f=>o+=R(BX+f*F-7,GY-8.4*F,14,30,1.8,'#fff')+P(`M${BX+f*F-13} ${GY-8.4*F}h26`,2.4));o+=R(BX+75*F,GY-20.5*F,12*F,3.2*F,1.6,'#fff')+T(BX+81*F,GY-18.4*F,'TENANT SIGN BY OTHERS',19,'middle')}
 else o+=[2,88].map(f=>P(`M${BX+f*F-5} ${top+18}V${GY-8}M${BX+f*F+5} ${top+18}V${GY-8}`,1.4)+R(BX+f*F-11,top+10,22,22,1.6,'#fff')).join('');
 o+=`<rect x="${BX-130}" y="${GY}" width="${90*F+260}" height="26" fill="url(#bmEa)" stroke="none"/>`+P(`M${BX-130} ${GY}H${r+130}`,7);
 o+=lvl(top,'T.O. PARAPET',"+24'-0\"")+lvl(GY-12*F,'SECOND FLOOR',"+12'-0\"")+lvl(GY,'FIRST FLOOR',"0'-0\"");
 [0,18.67,37.9,60.5,74.5,90].forEach((f,i)=>o+=grid(BX+f*F,390,GY+30,dir==='n'?6-i:i+1));
 return o}
const keynotes=(x,y,list)=>T(x,y,'KEYNOTES',26,'start','font-weight="700"')+P(`M${x} ${y+12}h560`,2)+list.map((t,i)=>key(x+18,y+48+i*44,i+1)+T(x+52,y+55+i*44,t,20)).join('');
const tagb=(x,y,t)=>`<path d="M${x-34} ${y}l17-20h34l17 20-17 20h-34z" stroke-width="1.800" fill="#fff"/>`+T(x,y+7,t,20,'middle','font-weight="600"');
const arts={north:()=>{let o=bldg(NORTH,'n');NORTH.forEach(a=>o+=tagb(BX+(a[1]+a[3]/2)*F,GY-a[4]*F-(a[0]==='CW1'?42:110),a[0]));
 [[1.67,17.67,"16'-0\""],[20,36,"16'-0\""],[39.17,59.17,"20'-0\""],[62.5,72.5,"10'-0\""]].forEach(d=>o+=dimH(BX+d[0]*F,BX+d[1]*F,GY+76,d[2]));
 o+=dimH(BX,BX+90*F,GY+132,"90'-0\"")+dimV(BX-92,GY-24*F,GY,"24'-0\"")+dimV(BX+38.5*F-12,GY-18*F,GY,"18'-0\"");
 o+=lead(BX+77*F,GY-3.4*F,BX+81*F,GY-5*F)+key(BX+81*F+17,GY-5*F,2)+lead(BX+30*F,GY-16*F,BX+33*F,GY-18*F)+key(BX+33*F+17,GY-18*F,1)+lead(BX+58*F,GY-15*F,BX+63*F,GY-16.5*F)+key(BX+63*F+17,GY-16.5*F,3);
 o+=title(330,1415,'1','NORTH ELEVATION','Scale: 1/4" = 1\'-0"');
 const y=2130;o+=glaz(330,y-450,800,450,4,2,50,'','')+P(`M250 ${y}H1210`,5)+dimH(330,1130,y+64,"16'-0\"")+[0,1,2,3].map(i=>dimH(330+i*200,530+i*200,y-484,"4'-0\"")).join('')+dimV(292,y-450,y,"9'-0\"")+title(330,2262,'2','TYPE SF1','Scale: 1/2" = 1\'-0"');
 o+=glaz(1420,y-450,500,450,3,2,50,'single','')+P(`M1340 ${y}H2000`,5)+dimH(1420,1920,y+64,"10'-0\"")+dimV(1382,y-450,y,"9'-0\"")+title(1420,2262,'3','TYPE SF2','Scale: 1/2" = 1\'-0"');
 return o+keynotes(2230,1560,['Fiber cement panel, 4\'-0" x 3\'-0" module','Face brick, running bond','Aluminum curtain wall, thermally broken','Aluminum storefront, 2" x 4-1/2"','Steel canopy, see structural','Tempered glass at all doors and sidelites'])+T(2230,1920,'GENERAL NOTES',26,'start','font-weight="700"')+P('M2230 1932h560',2)+['1. Verify all openings in the field.','2. See A-601 for the opening schedule.','3. Finish: dark bronze anodized.','4. Glass: 1" insulated, low-E.'].map((t,i)=>T(2230,1970+i*34,t,20)).join('')},
south:()=>{let o=bldg(SOUTH,'s');SOUTH.forEach(a=>o+=tagb(BX+(a[1]+a[3]/2)*F,GY-(a[2]+a[4])*F-(a[0]==='D1'?24:48),a[0]));
 o+=dimH(BX,BX+90*F,GY+132,"90'-0\"")+SOUTH.slice(0,5).map(a=>'').join('')+[[5.83,11.83],[22.5,28.5],[40.83,46.83],[55.83,61.83],[72.5,78.5]].map(d=>dimH(BX+d[0]*F,BX+d[1]*F,GY+76,"6'-0\"")).join('')+dimV(BX-92,GY-24*F,GY,"24'-0\"")+title(330,1415,'1','SOUTH ELEVATION','Scale: 1/4" = 1\'-0"');
 const y=2130;o+=glaz(330,y-450,200,250,1,1,50,'','')+dimH(330,530,y-150,"4'-0\"")+dimV(292,y-450,y-200,"5'-0\"")+title(330,2262,'2','TYPE W1','Scale: 1/2" = 1\'-0"')+glaz(840,y-450,300,250,2,1,50,'','')+dimH(840,1140,y-150,"6'-0\"")+dimV(802,y-450,y-200,"5'-0\"")+title(840,2262,'3','TYPE W2','Scale: 1/2" = 1\'-0"')+glaz(1450,y-350,300,350,2,1,50,'pair','')+P(`M1380 ${y}H1820`,5)+dimH(1450,1750,y+64,"6'-0\"")+dimV(1412,y-350,y,"7'-0\"")+title(1450,2262,'4','TYPE D1','Scale: 1/2" = 1\'-0"');
 return o+keynotes(2230,1560,['Fiber cement panel','Face brick, running bond','Cast stone sill','Aluminum downspout','Aluminum entrance, pair'])},
plan:()=>{const x=330,y=560,w=2250,h=1250;let o=`<path d="M${x} ${y}h${w}v${h}h${-w}zM${x+24} ${y+24}v${h-48}h${w-48}v${-h+48}z" fill="url(#bmPo)" fill-rule="evenodd" stroke-width="3"/>`;
 NORTH.forEach(a=>o+=R(x+a[1]*F,y,a[3]*F,24,1.5,'#fff')+P(`M${x+a[1]*F} ${y+9}h${a[3]*F}M${x+a[1]*F} ${y+15}h${a[3]*F}`,1.5));SOUTH.slice(5).forEach(a=>o+=R(x+a[1]*F,y+h-24,a[3]*F,24,1.5,'#fff')+P(`M${x+a[1]*F} ${y+h-12}h${a[3]*F}`,2));
 o+=[0,18.67,37.9,60.5,74.5,90].map((f,i)=>grid(x+f*F,420,y+h+40,6-i)).join('')+R(1000,1180,300,26,2,'#fff')+P('M1000 1193h300',1.5)+R(980,1180,18,606,2,'url(#bmPo)')+R(1302,1180,18,606,2,'url(#bmPo)')+R(1880,584,14,1202,2,'url(#bmPo)');
 o+=P(`M1351 1810v75a75 75 0 01-75-75M1351 1810v75a75 75 0 0075-75`,1.4)+[[1150,1500,'VESTIBULE','101'],[820,900,'TENANT 1','100'],[2230,1180,'TENANT 2','102']].map(r=>T(r[0],r[1],r[2],32,'middle','font-weight="600"')+R(r[0]-42,r[1]+16,84,38,2)+T(r[0],r[1]+44,r[3],25,'middle')).join('')+tagb(1150,1140,'INT1')+R(2060,1540,150,220,2)+P('M2060 1600h150M2085 1660a25 25 0 1050 0 25 25 0 10-50 0',1.6)+[[600,1100],[1500,1100],[1500,800],[600,800]].map(c=>R(c[0]-15,c[1]-15,30,30,2,'#1d2529')).join('');
 return o+dimH(x,x+w,1960,"90'-0\"")+dimV(240,y,y+h,"50'-0\"")+title(330,2130,'1','FIRST FLOOR PLAN','Scale: 1/4" = 1\'-0"')},
schedule:()=>{const c=[240,440,900,1200,1500,1680,2300],hd=['Mark','Type','Width','Height','Qty','Glass','Remarks'],rw=[['SF1','Storefront',"16'-0\"","9'-0\"",'2','1" insulated, low-E','4 equal bays'],['SF2','Storefront with door',"10'-0\"","9'-0\"",'1','1" insulated, low-E','Tempered at door'],['CW1','Curtain wall',"20'-0\"","18'-0\"",'1','1" insulated, low-E','Two story'],['W1','Fixed window',"4'-0\"","5'-0\"",'6','1" insulated, low-E',''],['W2','Fixed window',"6'-0\"","5'-0\"",'4','1" insulated, low-E',''],['D1','Pair of doors',"6'-0\"","7'-0\"",'1','1" tempered, low-E','Hardware set 1'],['INT1','Interior storefront',"12'-0\"",'See arch.','1','1/4" clear tempered','Confirm height']];
 return T(220,300,'OPENING SCHEDULE',44,'start','font-weight="700"')+R(220,340,2660,80*8,4)+c.slice(1).map(x=>P(`M${x-20} 340v640`,1.4)).join('')+hd.map((t,i)=>T(c[i],392,t.toUpperCase(),24,'start','font-weight="700"')).join('')+rw.map((r,j)=>P(`M220 ${420+j*80}h2660`,j?1.3:3)+r.map((t,i)=>T(c[i],472+j*80,t,28)).join('')).join('')}};

  const NS = 'xmlns="http://www.w3.org/2000/svg"';
  /** One sheet as SVG content. s: a BEAMER sheet record, p: its project, pages: sheets in the set */
  function art(s, p, pages) {
    const [y, m, d] = String(s.date || '').split('-');
    const info = { n: s.sheet_number, t: s.sheet_title, ns: s.art === 'schedule', page: s.page_number, pages, rev: s.revision, date: d ? `${m}/${d}/${y}` : '' };
    const proj = { name: String(p.name || '').replace(/ \(sample\)$/, ''), number: p.project_number || '' };
    return `<g fill="none" stroke="#1d2529" stroke-linecap="square" font-family="'Archivo Narrow','Arial Narrow',Arial,sans-serif">${frame(info, proj)}${arts[s.art]()}</g>`;
  }
  /** A light picture of a sheet for the navigator, drawn once and reused */
  const thumbs = new Map();
  function thumb(s, p, pages) {
    const key = JSON.stringify([s.art, s.sheet_number, s.sheet_title, s.date, s.revision, p.name, p.project_number, pages]);
    if (!thumbs.has(key)) thumbs.set(key, 'data:image/svg+xml,' + encodeURIComponent(`<svg ${NS} viewBox="0 0 ${PAGE.w} ${PAGE.h}"><defs>${DEFS}</defs>${art(s, p, pages)}</svg>`));
    return thumbs.get(key);
  }
  return { PAGE, OPENINGS, DEFS, art, thumb };
})();
