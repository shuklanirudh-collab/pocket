// Spaced review. Wrong -> back tomorrow, streak 0. Right -> streak+1 and the gap grows 1,3,7,14,30 days.
// Three right in a row at 7+ days counts as "known" (stays scheduled, just far away).
export const GAPS=[1,3,7,14,30];
export const DAY=86400000;
export const startOfDay=(t=Date.now())=>{const d=new Date(t);d.setHours(6,0,0,0);if(t<d.getTime())d.setDate(d.getDate()-1);return d.getTime()}; // his day starts at 6 am
export const dayKey=(t=Date.now())=>new Date(startOfDay(t)).toLocaleDateString('en-CA');
export function grade(card,knew,now=Date.now()){
  const c={...card};c.seen=(c.seen||0)+1;
  if(knew){c.streak=(c.streak||0)+1;c.due=startOfDay(now)+GAPS[Math.min(c.streak-1,GAPS.length-1)]*DAY}
  else{c.streak=0;c.lapses=(c.lapses||0)+1;c.due=startOfDay(now)+DAY}
  return c;
}
export const isDue=(c,now=Date.now())=>(c.due||0)<=now;
export const isKnown=c=>(c.streak||0)>=4;
