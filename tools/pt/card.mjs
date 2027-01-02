// 育成模擬共用：支援卡數值、條件式固有、賽程、隨機事件（給 tools/pt.mjs 用）。公式與數值參照 mee1080/umasim 和 BWIKI，程式自行重寫
import fs from 'node:fs';
export const K = '.cache/umasim/';
// 編號：0～4＝速耐力根智，5＝技能 PT（卡片類型的 5＝友人、建築的 5＝海之家）
export const TI={speed:0,stamina:1,power:2,guts:3,intelligence:4,friend:5,group:6};
export const raw=Object.fromEntries(JSON.parse(fs.readFileSync('.cache/gametora/support-cards.json','utf8')).map(x=>[x.support_id,x]));
export function card(id,lb=4){
  const x=raw[id], lv=(x.rarity==3?30:x.rarity==2?25:20)+lb*5, s={};
  for(const [t,...v] of x.effects){ let a=null,b=null; for(let i=0;i<v.length;i++) if(v[i]!=-1){ if(i*5<=lv) a=[i*5,v[i]]; else { b??=[i*5,v[i]]; } } s[t]=!a?0:!b||a[0]==lv?a[1]:Math.trunc(a[1]+(b[1]-a[1])*(lv-a[0])/(b[0]-a[0])); }
  const u={},sp=[]; if(x.unique&&lv>=x.unique.level) for(const e of x.unique.effects) if(e.type>=100) sp.push([e.type,e.value,e.value_1??0,e.value_2??0,e.value_3??0,e.value_4??0]); else u[e.type]=(u[e.type]||0)+e.value;
  return {id,jp:x.name_jp,name:x.name_tw||x.name_jp,type:TI[x.type],rare:x.rarity,s,u,sp,need:Math.max(x.type=='friend'?60:80,...sp.map(e=>e[0]==101||e[0]==102?e[1]:e[0]==118||e[0]==120?e[2]:e[0]==119?e[3]:0))};
}
/** 條件式固有：目標效果 t 的值 */
export function special(c,t,rel,q){ let n=0; for(const [k,v0,v1,v2,v3,v4] of c.sp) n+=
  k==101?(rel>=v0?(v1==t?v2:0)+(v3==t?v4:0)+(t>=3&&t<=7?(v1==41?v2:0)+(v3==41?v4:0):0):0):
  k==102?(t==8&&rel>=v0&&q.train!=c.type?v1:0): k==103?(t==8&&q.types>=v0?v1:0): k==104?(t==8?Math.min(v1,Math.trunc(q.fans/v0)):0):
  k==106?(v1==t?Math.min(v0,q.fcount?.(c)??0)*v2:0): k==109?(v0==t?Math.trunc(q.totalRel/v1):0): k==110?(v0==t?q.joined*v1:0): k==111?(v0==t?Math.min(5,q.lv)*v1:0):
  k==113?(v0==t&&q.friend?v1:0): k==116?(v1==t?Math.min(v3,Math.trunc(q.sp/140))*v2:0): k==117?(v0==t&&t==8?Math.min(v2,q.totalLv):0):
  k==120?(rel>=v1&&(t==30||t>=3&&t<=7)?Math.min(2,t==30?q.count[5]+q.count[6]:q.count[t-3]):0):0; return n; }
export const val=(c,t,rel,q)=>(c.s[t]||0)+(c.u[t]||0)+special(c,t,rel,q);
export const bonusId=[3,4,5,6,7,30];
export const mot=m=>m==3?.55:m/10;
export const rnd=Math.random, pick=a=>a[Math.trunc(rnd()*a.length)], shuffle=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.trunc(rnd()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
export const grade=v=>v<100?0:v<200?1:v<300?2:v<400?3:v<800?4:v<1000?5:0;
// 每回合第一場可跑的比賽（等級）
export const races=[]; { const all=[]; for(const l of fs.readFileSync(K + 'race.txt','utf8').split('\n')){ const d=l.trim().split('\t'); if(d.length<11) continue; for(const y of [1,2,3]) if(d[y]=='1') all.push([y*24-24+ +d[4]*2+ +d[5]-2,+d[7],grade(+d[8])]); } all.sort((a,b)=>a[0]*1e5+a[1]-b[0]*1e5-b[1]); for(const r of all) races[r[0]]??=r[2]; }
export const goals={}; for(const l of fs.readFileSync(K+'goal_race.txt','utf8').split('\n')){ const [id,s]=l.trim().split('\t'); if(s) goals[id]=Object.fromEntries(s.split(',').map(x=>{ const p=x.split(':'); return [+p[0],p.length>4?grade(+p[4]):+p[0]>72?9:1]; })); }
// 隨機事件
export const ev=(hp,mo,sp,st)=>({hp,mo,sp,st}), E1=[ev(20,0,0,0),ev(10,0,0,0),ev(10,1,0,0),ev(10,1,0,0),ev(0,1,0,0)], E2=[...Array(5).fill(ev(0,0,0,5)),ev(0,0,10,0),ev(0,0,10,0),ev(20,0,0,0),ev(10,0,0,0),ev(10,0,0,0),ev(10,1,0,0),ev(0,1,0,0)], E3=[...Array(5).fill(ev(0,0,0,10)),ev(0,0,20,0),ev(0,0,20,0),ev(30,0,0,0),ev(20,0,0,0),ev(10,0,0,0),ev(10,0,0,0),ev(10,0,0,0)];
