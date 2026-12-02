'use strict';
// v10のW番号と過去集計を固定し、新規平日だけを取り込む。
const baseDate='2026-11-27';
const baseline=JSON.parse(JSON.stringify(data));
const baseRecordDays=new Set(Object.keys(dayRecords));
const newDays=new Map();
const tripLookup=new Map();
for(const o of baseline)for(const t of o.trips){if(!tripLookup.has(t.trip))tripLookup.set(t.trip,[]);tripLookup.get(t.trip).push({op:o.id,t})}
const clean=v=>String(v??'').trim();
const hhmm=v=>clean(v).match(/^\d{1,2}:\d{2}/)?.[0].padStart(5,'0')||'';
const norm=v=>clean(v).normalize('NFKC').toUpperCase().replace(/\s+/g,' ');
function dateISO(d){return d.toISOString().slice(0,10)}
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return new Date(Date.UTC(y,Math.floor(n/31)-1,n%31+1))}
function weekday(d){const x=new Date(d+'T12:00:00Z'),w=x.getUTCDay();if(w===0||w===6)return false;if(['01-01','04-25','05-01','06-10','08-15','10-05','11-01','12-01','12-08','12-25','06-24'].includes(d.slice(5)))return false;const e=easter(x.getUTCFullYear());return ![-2,60].some(n=>dateISO(new Date(+e+n*86400000))===d)}
function readDay(obj){const day=obj.date;if(!Array.isArray(obj.records))throw Error('recordsなし');const by=new Map(), seen=new Set();for(const r of obj.records){const v=clean(r.vehicle).replace(/^0+(?=\d)/,''),tr=clean(r.trip_id),line=clean(r.line_id),dep=hhmm(r.departure_time),arr=hhmm(r.arrival_time);if(!v||!tr)continue;const k=v+'|'+tr+'|'+dep;if(seen.has(k))continue;seen.add(k);if(!by.has(tr))by.set(tr,new Set());by.get(tr).add(v)}
 const out={},unique=new Set();for(const r of obj.records){const v=clean(r.vehicle).replace(/^0+(?=\d)/,''),tr=clean(r.trip_id),line=clean(r.line_id),dep=hhmm(r.departure_time),arr=hhmm(r.arrival_time),origin=clean(r.origin),dest=clean(r.destination);if(!v||!tr)continue;const k=v+'|'+tr+'|'+dep;if(unique.has(k))continue;unique.add(k);
 // IDと系統が一致し、発着時刻の情報が揃う場合に限り旧運用と比較。時刻変更を誤結合しない。
 const possible=(tripLookup.get(tr)||[]).filter(x=>line===x.t.line&&dep&&arr&&dep===hhmm(x.t.dep)&&arr===hhmm(x.t.arr));
 // 表記差は許容するが、複数候補は未確定として保持。
 const ops=[...new Set(possible.map(x=>x.op))];
 (out[v]??=[]).push([line,dep,arr,origin,dest,ops,by.get(tr)?.size||1,tr,clean(r.detected_at).slice(-8)]);
 }for(const rs of Object.values(out))rs.sort((a,b)=>(a[1]?mins(a[1]):9999)-(b[1]?mins(b[1]):9999));return out}
function aggregate(){
 const allDays=[...new Set([...baseRecordDays,...newDays.keys()])].sort().reverse();
 const baseByOp=new Map(baseline.map(o=>[o.id,o]));const opById=new Map(data.map(o=>[o.id,o]));
 for(const o of data){const b=baseByOp.get(o.id);Object.assign(o,JSON.parse(JSON.stringify(b)));}
 for(const d of newDays.keys())dayRecords[d]=newDays.get(d);
 const tripsByOp=new Map(data.map(o=>[o.id,new Map(o.trips.map(t=>[t.trip,t]))]));
 const perTrip=new Map();const extraByOp=new Map();
 for(const [d,rs] of newDays){const opMatches=new Map(),tripMatches=new Map();for(const [v,rows] of Object.entries(rs))for(const r of rows){if(r[5].length!==1||r[6]>1)continue;const op=r[5][0],t=tripsByOp.get(op)?.get(r[7]);if(!t)continue;const key=op+'|'+r[7];if(!tripMatches.has(key))tripMatches.set(key,new Set());tripMatches.get(key).add(v);if(!opMatches.has(op))opMatches.set(op,new Map());const vm=opMatches.get(op);if(!vm.has(v))vm.set(v,new Set());vm.get(v).add(r[7]);}
 for(const [op,vm] of opMatches){const o=opById.get(op);if(!extraByOp.has(op))extraByOp.set(op,new Map());extraByOp.get(op).set(d,new Set(vm.keys()));for(const [v,tr] of vm)o.matches.push([d,v,tr.size]);}
 for(const [key,vs] of tripMatches){if(!perTrip.has(key))perTrip.set(key,new Map());perTrip.get(key).set(d,vs);}
 }
 function summarize(m){const dates=[...m.keys()],out={};for(const k of keys){const yes=dates.filter(d=>[...m.get(d)].some(v=>kind(v)===k)),fleet={};for(const d of yes)for(const v of m.get(d))if(kind(v)===k)fleet[v]=(fleet[v]||0)+1;const recent=n=>allDays.slice(0,n).filter(d=>m.has(d));const r5=recent(5),r10=recent(10);out[k]={n:yes.length,total:dates.length,rate:dates.length?Math.round(1000*yes.length/dates.length)/10:0,last:yes.sort().at(-1)||'',r5:r5.filter(d=>yes.includes(d)).length,d5:r5.length,r10:r10.filter(d=>yes.includes(d)).length,d10:r10.length,fleet};}return out;}
 const opRecent=new Map();for(const d of allDays.slice(0,10))for(const [v,rows] of Object.entries(dayRecords[d]||{}))for(const r of rows){if(r[5].length!==1)continue;if(newDays.has(d)&&r[6]>1)continue;const op=r[5][0];if(!opRecent.has(op))opRecent.set(op,new Map());const m=opRecent.get(op);if(!m.has(d))m.set(d,new Set());m.get(d).add(v)}
 for(const o of data){const added=summarize(extraByOp.get(o.id)||new Map()),recent=summarize(opRecent.get(o.id)||new Map());for(const k of keys){const b=o.stats[k],a=added[k],r=recent[k];b.total+=a.total;b.n+=a.n;b.rate=b.total?Math.round(1000*b.n/b.total)/10:0;b.last=[b.last,a.last].sort().at(-1);for(const [v,n] of Object.entries(a.fleet))b.fleet[v]=(b.fleet[v]||0)+n;if(newDays.size){for(const f of ['r5','d5','r10','d10'])b[f]=r[f]}}o.fleet=Object.assign({},...keys.map(k=>o.stats[k].fleet));o.types=keys.filter(k=>o.stats[k].n>0);
 for(const t of o.trips){const extra=perTrip.get(o.id+'|'+t.trip)||new Map();const old=t.stats;const added=summarize(extra);for(const k of keys){const b=old[k],a=added[k];b.total+=a.total;b.n+=a.n;b.rate=b.total?Math.round(1000*b.n/b.total)/10:0;b.last=[b.last,a.last].sort().at(-1);for(const [v,n] of Object.entries(a.fleet))b.fleet[v]=(b.fleet[v]||0)+n;}t.days+=extra.size;t.fleet=Object.assign({},...keys.map(k=>t.stats[k].fleet));}}
 collectedDays.splice(0,collectedDays.length,...allDays);patDates.splice(0,patDates.length,...allDays);render();if(document.body.classList.contains('pattern-mode')){patBuses();patRender()}
}
let syncing=false;
async function loadJSON(url){const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
async function sync(){if(syncing)return;syncing=true;const el=$('syncStatus');let added=0,failed=[];try{if(!newDays.has('2026-11-30')){try{const seed=await loadJSON('./seed-2026-11-30.json');if(seed.date==='2026-11-30'&&seed.records?.length)newDays.set(seed.date,readDay(seed));}catch{}}
 const index=await loadJSON('../../data/braga/index.json');if(!Array.isArray(index.dates))throw Error('日付索引なし');const list=[...new Set(index.dates)].filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>baseDate&&weekday(d)&&Number(index.counts?.[d]??1)>0).sort();
 // 直近3日分は更新・再公開にも対応。それ以前は同じページ内で取得済みなら省略。
 const refresh=new Set(list.slice(-3));for(let i=0;i<list.length;i+=4){await Promise.all(list.slice(i,i+4).map(async d=>{if(newDays.has(d)&&!refresh.has(d))return;try{const x=await loadJSON(`../../data/braga/${d.slice(0,4)}/${d.slice(5,7)}/${d}.json`);if(x.date!==d||!x.records?.length)throw Error('日付不一致または空');newDays.set(d,readDay(x));added++;}catch(e){failed.push(d+' '+e.message)}}));}
 aggregate();const newest=collectedDays[0];const unmatched=[...newDays.values()].flatMap(d=>Object.values(d)).flat().filter(r=>r[5].length!==1).length;el.textContent=`最新収集日 ${newest} ｜ ${collectedDays.length}平日 ｜ 新規 ${newDays.size}日 ｜ 新規未分類・複数候補 ${unmatched}便 ｜ W番号固定${failed.length?' ｜ 取得失敗 '+failed.join(', '):''}`;
 }catch(e){aggregate();el.textContent=`最新収集日 ${collectedDays[0]} ｜ 更新失敗 ${e.message}（保存済みの集計を表示）`;}finally{syncing=false}}
$('syncNow').onclick=sync;sync();setInterval(()=>{if(!document.hidden)sync()},300000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
