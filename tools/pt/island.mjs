// 無人島的育成模擬（給 tools/pt.mjs 用）
import { E1, E2, E3, bonusId, ev, mot, pick, races, rnd, shuffle, special, val } from './card.mjs';
// 基礎值 [速耐力根智PT,體力]、失敗率
const B=[[[12,0,1,0,0,6,-20],[13,0,1,0,0,6,-21],[14,0,1,0,0,6,-22],[15,0,2,0,0,6,-24],[16,0,3,0,0,6,-15]],[[0,9,0,5,0,6,-20],[0,10,0,5,0,6,-21],[0,11,0,5,0,6,-22],[0,12,0,6,0,6,-24],[0,14,0,5,0,6,-15]],[[0,3,11,0,0,6,-20],[0,3,12,0,0,6,-21],[0,3,13,0,0,6,-22],[0,4,14,0,0,6,-24],[0,5,15,0,0,6,-15]],[[2,0,2,10,0,6,-20],[2,0,2,11,0,6,-21],[2,0,2,12,0,6,-22],[3,0,2,13,0,6,-24],[5,0,4,14,0,6,-15]],[[5,0,0,0,8,6,5],[5,0,0,0,9,6,5],[5,0,0,0,10,6,5],[6,0,0,0,11,6,5],[6,0,0,0,12,6,5]]];
export const F=[520,507,516,532,320], FC=[536,523,532,548,324];
const C0=[[14,0,1,0,0,8,-15],[0,14,0,5,0,16,-15],[0,5,14,0,0,16,-15],[5,0,4,14,0,16,-15],[7,0,0,0,12,16,5]], C1=[[14,1,1,1,1,8,-15],[2,14,2,5,2,16,-15],[2,5,14,2,2,16,-15],[5,2,4,14,2,16,-15],[7,2,2,2,12,16,5]], ISL=[8,6,4,4,10,7];
const SUB=[2,3,1,2,0], UP=[[0,2,5],[1,3,5],[2,1,5],[0,2,3,5],[0,4,5]]; // Lv5 副屬性、島訓練加成對象
const RATE=[[.6,0,.4,0,0,.5],[0,.5,0,.3,0,.7],[0,.3,.6,0,0,.7],[.3,0,.3,.5,0,.7],[.45,0,0,0,1,.7],[.2,.15,.2,.15,.15,.7]];
const EFF=[0,0,5,10,15,25], SPEC=[0,0,0,20,50,80], CSPEC=[0,0,0,80,100,180], CAMP=[[0,5,10,20,30,50],[0,10,20,30,40,60]];
/** 設施 fac=[速,耐,力,根,智,海之家] 的等級（本能全開路線）→ 各種加成 */
export function island(fac){ const add=[0,0,0,0,0,0], eff=[0,0,0,0,0,0]; for(let i=0;i<5;i++){ const l=fac[i]; if(!l) continue; add[i]+=[0,1,2,3,5,7][l]; if(l>=3) add[5]+=l==5?2:1; if(l==5) add[SUB[i]]++; for(const t of UP[i]) eff[t]+=EFF[l]; } if(fac[5]){ add[5]++; for(let t=0;t<6;t++) eff[t]+=5*fac[5]; } return {fac,add,eff,each:fac[5]?5:0,pos:fac[5]?(fac[5]>2?20:10):0,hint:[0,0,100,200][fac[5]],spec:fac.slice(0,5).map(l=>SPEC[l]),cspec:fac.slice(0,5).map(l=>CSPEC[l]),camp:fac.slice(0,5).map((l,i)=>CAMP[+(i>0)][l])}; }
/** 一般訓練、集訓。mem＝[{c,rel}]（支援卡），g＝路人數。回傳 [下段,上段,總和,體力] */
export function train(t,lv,mem,g,m,I,evalUp,camp,q){
  const b=camp?(I.fac[t]?C1:C0)[t]:B[t][lv-1], rainbow=mem.filter(x=>x.c.type==t&&x.rel>=80).length, Q={...q,train:t,lv,joined:mem.length,friend:rainbow>0};
  let fr=1,mo=0,tr=0,cost=0,wis=0; for(const {c,rel} of mem){ if(c.type==t&&rel>=80){ fr*=(100+(c.s[1]||0))*(100+(c.u[1]||0))*(100+special(c,1,rel,Q))/1e6; wis+=val(c,31,rel,Q); } mo+=val(c,2,rel,Q); tr+=val(c,8,rel,Q); cost+=val(c,28,rel,Q); }
  const k=fr*(1+mot(m)*(1+mo/100))*(1+tr/100)*(1+.05*(mem.length+g))*(camp?1+rainbow*I.each/100:1), up=camp?I.camp[t]:evalUp, lo=[],hi=[];
  for(let i=0;i<6;i++){ let x=b[i]; if(camp&&(x>0||i==5)) x+=I.add[i]; if(!x){lo.push(0);hi.push(0);continue;} for(const {c,rel} of mem) x+=val(c,bonusId[i],rel,Q); lo.push(Math.trunc(Math.min(100,x*k+2e-4))); hi.push(Math.trunc(lo[i]*up/100)); }
  return {lo,hi,hp:t==4?b[6]+wis:b[6]-Math.trunc(b[6]*cost/100),rainbow}; }
/** 島訓練。mem 的 pos＝0~4 設施、5＝海之家；g＝設施裡的路人數 */
export function isl(mem,g,m,I,q){
  const R=mem.filter(x=>x.pos==x.c.type&&x.pos<5&&x.rel>=80), Q={...q,train:5,lv:0,joined:mem.length,friend:R.length>0}, n5=mem.filter(x=>x.pos<5).length, spots=new Set(R.map(x=>x.pos)).size, sb=I.fac[5]?[0,0,25,65,70,80][spots]:0, lo=[],hi=[];
  for(let i=0;i<6;i++){ let x=ISL[i]+I.add[i],fr=1,mo=0,tr=0; for(const {c,rel,pos} of mem){ const r=RATE[pos][i],f=v=>Math.trunc(v*r+1e-9); x+=val(c,bonusId[i],rel,Q); if(R.some(y=>y.c==c)) fr*=(100+f(c.s[1]||0))*(100+f(c.u[1]||0))*(100+f(special(c,1,rel,Q)))/1e6; mo+=f(val(c,2,rel,Q)); tr+=f(val(c,8,rel,Q)); }
    lo.push(Math.trunc(Math.min(100,x*fr*(1+m/10*(1+mo/100))*(1+tr/100)*(1+.05*n5+.02*g+.01*(mem.length-n5))*(1+R.length*I.each/100)+2e-4))); hi.push(Math.min(100,Math.trunc(lo[i]*(sb+I.eff[i])/100))); }
  return {lo,hi,rainbow:R.length,spots}; }

const SLOT=[4,5,6,6,8], EV=[0,10,20,30,45,60], PP=[0,5,10,10,15,0], EPT=[0,60,120,150,200,300], ESTAT=[0,10,15,20,25,35], EHP=[0,20,20,25,25,30], space=(t,l)=>t==5?(l==1?2:3):l==5?3:l>=3?2:1;
/** 跑一場育成。plan＝五次建設 [[設施,等級],…]；goal＝目標賽程。回傳各來源的 PT */
export function run(cards,plan,goal){
  const sup=cards.map(c=>({c,rel:Math.min(100,val({...c,sp:[]},14,0,{})+cards.reduce((a,x)=>a+x.sp.reduce((n,e)=>n+(e[0]==115&&e[1]==14?e[2]:0),0),0)),next:0,now:0,pos:-1,hint:false,fc:0}));
  const count=[0,0,0,0,0,0,0]; for(const c of cards) count[c.type]++; const types=count.filter(x=>x).length, fri=sup.find(x=>x.c.type==5), raceB=cards.reduce((a,c)=>a+(c.s[15]||0)+(c.u[15]||0),0);
  const pt={init:120+cards.reduce((a,c)=>a+(c.s[32]||0)+(c.u[32]||0),0),train:0,camp:0,island:0,goalRace:0,race:0,eval:0,event:0}, n={train:0,camp:0,island:0,race:0,goalRace:0,rest:0,out:0,rain:0,fail:0};
  let hp=100,maxHp=100,mo=0,g=0,fac=[0,0,0,0,0,0],I=island(fac),queue=[],pp=0,r1=0,r2=0,ticket=0,phase=0,step=0,lv=[1,1,1,1,1],cnt=[0,0,0,0,0],races3=new Set(),fans=1;
  const sum=()=>Object.values(pt).reduce((a,b)=>a+b), HP=x=>{hp=Math.max(0,Math.min(Math.max(hp,maxHp),hp+x));}, MO=x=>{mo=Math.max(-2,Math.min(2,mo+x));}, eventHp=fri?1+(fri.c.s[25]||0)/100:1;
  const rel=(x,v)=>{x.rel=Math.min(100,x.rel+v);}, nextAll=v=>sup.forEach(x=>{x.next+=v;});
  const build=full=>{ let c=0; while(queue.length&&(full||c<r1)){ const [t,l]=queue.shift(); fac=[...fac]; fac[t]=l; c+=space(t,l)*100; } I=island(fac); ticket=1; };
  const addPP=(v,up)=>{ if(up){ if(pp<r1){ if(pp+v>=r1) build(false); } else if(pp<r2&&pp+v>=r2) build(true); } pp+=v; };
  const select=ph=>{ pt.eval+=EPT[ph]; if(ph) HP(Math.min(EHP[ph],Math.trunc(Math.max(0,pp-r2)/(ph==5?8:10)))); phase=ph; queue=ph<5?plan[ph].map(x=>[...x]):[]; pp=0; r2=(SLOT[ph]??0)*100; r1=Math.trunc((SLOT[ph]??0)/2)*100; };
  const outing=()=>{ n.out++; const P=(h,p=0,mh=0)=>{ maxHp+=mh; HP(Math.trunc(h*eventHp)); pt.event+=p; MO(1); rel(fri,5); };
    if(step==2){P(20,3,4);nextAll(20);} else if(step==3){P(20,3);nextAll(20);} else if(step==4){ if(maxHp-hp>=20) P(50,3); else P(0,13); nextAll(30); } else if(step==5){P(25,3);nextAll(20);} else {P(30,3);nextAll(120);} step++;
    if(ticket==0||rest()>=150) addPP(80,true); };
  const rest=()=>pp>=r2?1e9:pp>=r1?r2-pp:r1-pp;
  // 事件佇列
  const q=[],seen=new Map(),nf=sup.filter(x=>x.c.type<5),com=new Set(shuffle([...nf]).slice(0,3)); for(const x of nf){ q.push(['c',x],['c',x]); if(x.c.rare>=3) q.push(['c',x]); if(com.has(x)) q.push(['m',x]); } q.push(['o'],['o'],['u'],['u'],['u'],['u'],['u'],['h']); shuffle(q);
  for(let turn=1;turn<=78;turn++){
    const camp=turn>=37&&turn<=40||turn>=61&&turn<=64||turn>=73, gr=goal[turn];
    for(const x of sup){ x.now=x.next; x.next=0; x.hint=x.c.type<5&&rnd()<(.025+.05*(100+(x.c.s[18]||0))*(100+(x.c.u[18]||0))/1e4)*(1+I.hint/100); }
    if(step==1&&rnd()<(fri.rel>=60?.5:.05)){ step=2; HP(Math.trunc(20*eventHp)); MO(1); pt.event+=10; rel(fri,5); }
    if(turn%2==0&&!(turn>=37&&turn<=40)&&!(turn>=60&&turn<=63)&&turn<72&&q.length){ const [k,x]=q.shift(); let e; if(k=='c'){ const s=(seen.get(x)||0)+1; seen.set(x,s); e=pick(s==1?E1:s==2?E2:E3); } else e=k=='h'?ev(10,0,0,0):k=='u'?ev(0,0,0,0):pick(E2); HP(e.hp); MO(e.mo); pt.event+=e.sp; if(x) rel(x,7); }
    if(turn==25&&step>=2){ HP(Math.trunc(15*eventHp)); MO(1); rel(fri,5); }
    // 分配位置（每個設施最多 5 人）
    const posUp=I.pos+sup.reduce((a,x)=>a+x.c.sp.reduce((m,e)=>m+(e[0]==119&&x.rel>=e[3]?e[1]:0),0),0), gp=[]; let num;
    const Q0={types,count,fans,sp:sum(),totalRel:sup.reduce((a,x)=>a+x.rel,0),totalLv:camp?25:lv.reduce((a,b)=>a+b),fcount:c=>sup.find(x=>x.c==c).fc};
    do{ num=[0,0,0,0,0]; for(const x of sup){ if(turn<3&&x.c.type==5){x.pos=-1;continue;} let w=x.c.type<5?(100+(x.c.s[19]||0))*(100+(x.c.u[19]||0))*(100+special(x.c,19,x.rel,Q0))*(100+x.now+(camp?I.cspec:I.spec)[x.c.type])/1e4:0; const none=50*(100-posUp)*(x.c.type==5?2:1); let r=rnd()*(w?w+4e4+none:5e4+none); if(w&&(r-=w)<0) x.pos=x.c.type; else { let i=Math.trunc(r/1e4); if(w){ if(i>=x.c.type) i++; } x.pos=r>=(w?4e4:5e4)?-1:Math.min(4,i); } if(x.pos>=0) num[x.pos]++; }
      for(let i=0;i<g;i++){ const r=rnd()*(5e4+50*(100-posUp)); gp[i]=r<5e4?Math.trunc(r/1e4):-1; if(gp[i]>=0) num[gp[i]]++; } } while(num.some(x=>x>5));
    // 選行動
    const score=r=>10*(r[0]+r[1]+r[2]+r[3]+r[4])+100*r[5]; let acts=[],done=null; const raceOf=(gd,goal)=>{ const base=gd==9?[0,0,0][0]:goal?[0,45,35,35,30,30][gd]:[0,45,35,35,30,0][gd], p=gd==9?{74:40,76:60,78:80}[turn]:base; return {k:'race',goal,pt:Math.trunc(p*(100+raceB)/100),st:gd==9?50:goal?15:gd==1?10:8}; };
    if(gr!=null) done=raceOf(gr,true);
    else {
      for(let t=0;t<5;t++){ const mem=sup.filter(x=>x.pos==t), gn=num[t]-mem.length, r=train(t,camp?5:lv[t],mem,gn,mo,I,EV[phase],camp,Q0), tot=r.lo.map((x,i)=>x+r.hi[i]); let f=0; if(hp<100){ f=(hp-100)*(hp*10-(camp?FC:F)[t]-(camp?0:(lv[t]-1)*(t==4?1:4)))/400; for(const x of mem) f*=(100-(x.c.s[27]||0))*(100-(x.c.u[27]||0))/1e4; f=Math.max(0,Math.min(99,Math.ceil(f))); }
        const need=mem.filter(x=>x.rel<x.c.need).length, s=score(tot)+5*r.hp+2200*need, fs=t==4?5*r.hp:f>=30?-20000-300+50:-10050, tt=100-f+1.2*f; acts.push({k:'train',t,mem,gn,r,tot,f,s:100*((s*(100-f)+fs*1.2*f)/tt)}); }
      const gd=races[turn], back=races3.has(turn-1)&&races3.has(turn-2); let race=null; if(gd){ race=raceOf(gd,false); race.back=back; race.s=60*(100*race.pt+10*race.st-75-(back?10000:0)); }
      let is=null; if(!camp&&ticket>0){ let out=5; const mem=sup.map(x=>({c:x.c,rel:x.rel,pos:x.pos,x})).filter(x=>x.pos>=0), no=shuffle(sup.filter(x=>x.pos<0&&!(turn<3))).sort((a,b)=>b.c.type-a.c.type==0?0:(a.c.type==5?-1:b.c.type==5?1:0)).slice(0,out); for(const x of no) mem.push({c:x.c,rel:x.rel,pos:5,x}); const r=isl(mem,num.reduce((a,b)=>a+b)-sup.filter(x=>x.pos>=0).length,mo,I,Q0); is={k:'island',r,mem,n:mem.length+gp.filter(x=>x>=0).length+Math.min(5-no.length,gp.filter(x=>x<0).length)}; }
      const best=a=>a.reduce((x,y)=>y.s>x.s?y:x), sleep=()=>step>=2&&step<=6&&!camp?{k:'out'}:{k:'sleep'}, needRest=a=>a.k=='race'?maxHp-hp>=60:a.f>0;
      const three=[0,1,2,3,4].filter(t=>fac[t]&&sup.some(x=>x.c.type==t&&x.rel>=80)).length>=3&&fac[5]>=1, gl=Object.keys(goal).map(Number);
      const force=is&&(turn>=34&&turn<=36&&37-turn-gl.filter(x=>x>=turn&&x<=36).length<=ticket||turn>=64&&73-turn-(gl.filter(x=>x>=turn).length-3)<=ticket||three&&is.r.spots>=3);
      const getT=()=>{ const a=best(acts); return needRest(a)?sleep():a; }, comp=()=>{ const a=best(race?[...acts,race]:acts); return needRest(a)?sleep():a; };
      if(force) done=is; else if(camp) done=best(acts); else if(turn<=2||turn>=65||pp>=r2) done=comp();
      else if(ticket>0){ if(rest()>=300) done=getT(); else { done=comp(); const gain=a=>a.k=='train'?Math.trunc((60+6*(a.mem.length+a.gn))*(100+PP[phase]+(a.r.rainbow?20:0))/100):a.k=='race'?Math.trunc(20*(100+PP[phase])/100):0; if(gain(done)+70>=rest()){ if(done.k=='race') done=is; else if(!race||gain(race)>=rest()||race.back) done=maxHp-hp>=60?sleep():is; else done=race; } } }
      else done=getT();
    }
    // 執行
    const a=done, fev=()=>{ if(!fri) return; if(step==0){ rel(fri,10); maxHp+=4; MO(1); step=1; } else if(rnd()<.4){ rel(fri,5); nextAll(20); if(rnd()<.1) MO(1); } };
    const join=(mem,extra,fr)=>{ const hs=mem.filter(x=>x.hint), h=hs.length?pick(hs):null, F=mem.find(x=>x.c.type==5), nu=mem.reduce((s,x)=>s+x.c.sp.reduce((m,e)=>m+(e[0]==122&&e[1]==19?e[2]:0),0),0); for(const x of mem){ rel(x,(x.c.type==5?4:7)+extra+(x==h?5:0)); x.next+=nu; if(fr) x.fc++; } if(F) fev(); if(rnd()<=.2) HP(5); };
    if(a.k=='race'){ pt[a.goal?'goalRace':'race']+=a.pt; n[a.goal?'goalRace':'race']++; if(!a.goal){ HP(-15); if(a.back) MO(-1); } races3.add(turn); if(turn>2&&turn<61) addPP(Math.trunc(20*(100+PP[phase]+(a.goal||fac[5]>=3?200:0))/100),!camp); }
    else if(a.k=='train'){ if(rnd()*100<a.f){ n.fail++; if(a.t!=4){ if(a.f>=30){HP(10);MO(-2);} else MO(-1); } } else { pt[camp?'camp':'train']+=a.tot[5]; n[camp?'camp':'train']++; if(a.r.rainbow) n.rain++; HP(a.r.hp); if(!camp&&++cnt[a.t]>=4&&lv[a.t]<5){lv[a.t]++;cnt[a.t]=0;} if(turn>2&&turn<61) addPP(Math.trunc((60+6*(a.mem.length+a.gn))*(100+PP[phase]+(a.r.rainbow?20:0))/100),!camp); join(a.mem,0,a.r.rainbow); } }
    else if(a.k=='island'){ ticket--; pt.island+=a.r.lo[5]+a.r.hi[5]; n.island++; addPP(turn<61?Math.trunc((60+6*a.n)*(100+PP[phase]+(a.r.rainbow?20:0))/100):0,true); join(a.mem.map(x=>x.x),3,a.r.rainbow); }
    else if(a.k=='out') outing(); else { n.rest++; const r=rnd(); if(camp){HP(40);MO(1);} else if(r<.25) HP(70); else if(r<.87) HP(50); else {HP(30); if(r>=.97) MO(-1);} }
    if(rnd()<=.05){ HP(30); pt.event+=10; }
    if([2,12,24,36,48,60].includes(turn)){ select(Math.trunc(turn/12)); if(turn==2) g=10-nf.length; if(turn==24||turn==48){ g=(turn==24?13:16)-nf.length; lv=lv.map(x=>Math.min(5,x+1)); } }
    if(turn==40){ if(pp>=r2) build(true); else if(pp>=r1) build(false); } if(turn==64) ticket+=2;
  }
  pt.eval+=540; pt.event+=10+(step>=2?65:0);
  return {pt,n,total:sum()}; }
