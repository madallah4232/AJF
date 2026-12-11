// قائمة مقاطع إعلانات التصعيد المطلوبة (من نصوص pa.js + رحلات جدول SCHED) → pa-jobs.json
import fs from "node:fs";import vm from "node:vm";
const SCHED="https://docs.google.com/spreadsheets/d/15lfKxUHljob3uZ2xaSbvXE3L813g4apDTVQHhQshPn8/gviz/tq?tqx=out:csv&headers=1&sheet=SCHED";
function parseCSV(t){const rows=[];let r=[],c="",q=false;for(let i=0;i<t.length;i++){const ch=t[i];
  if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}
  else if(ch==='"')q=true;else if(ch===","){r.push(c);c=""}else if(ch==="\n"){r.push(c);rows.push(r);r=[];c=""}else if(ch!=="\r")c+=ch}
  if(c||r.length){r.push(c);rows.push(r)}return rows}
const flights=[];
try{const r=await fetch(SCHED+"&t="+Date.now());const rows=parseCSV(await r.text());const j=JSON.parse(rows[1][0]);
  for(const f of j.flights||[])flights.push({no:f.no,altNo:f.altNo,dest:f.dest,iata:f.iata});console.log("sheet flights:",flights.length)}
catch(e){console.log("sheet failed:",e.message)}
/* احتياط: الجدول المدمج في index.html */
const html=fs.readFileSync("index.html","utf8");
for(const m of html.matchAll(/\{airline:"[^"]*",no:"([A-Z0-9]+)"[^\n]*?dest:"([^"]+)",iata:"([A-Z]{3})"[^\n]*?(?:altNo:(\{[^}]*\}))?[^\n]*\}/g)){
  let alt={};try{alt=m[4]?JSON.parse(m[4].replace(/(\d):/g,'"$1":')):{}}catch(e){}
  if(!flights.some(f=>f.no===m[1]))flights.push({no:m[1],altNo:alt,dest:m[2],iata:m[3]})}
const w={};vm.runInNewContext(fs.readFileSync("pa.js","utf8"),{window:w,addEventListener(){},document:{}});
const J=w.PA.jobs(flights);fs.writeFileSync("pa-jobs.json",JSON.stringify(J));console.log("clips:",J.length);
