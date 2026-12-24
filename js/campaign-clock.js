// Calendar math for the campaign-owned clock. No wall clock or DOM dependency.
(function (root) {
    'use strict';
    const SPEED_MS = {1:2000,2:1000,3:500,4:250,5:100};
    const Cal = typeof module!=='undefined'&&module.exports?require('./calendar.js'):root.HemiCalendar;
    function dayFromDate(text) {
        const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text||''));if(!m)return null;
        const y=+m[1],month=+m[2],day=+m[3];if(y<1||y>9999)return null;
        return Cal.valid(y,month,day)?Cal.toDay(y,month,day):null;
    }
    const parts=day=>Cal.parts(day);
    const inRange=day=>{const y=parts(day).y;return y>=1&&y<=9999;};
    function dateKey(day) {const p=parts(day);return p.y*10000+p.m*100+p.d;}
    function dayFromKey(key) {if(!Number.isFinite(key))return null;return dayFromDate(`${String(Math.floor(key/10000)).padStart(4,'0')}-${String(Math.floor(key/100)%100).padStart(2,'0')}-${String(key%100).padStart(2,'0')}`);}
    function config(data) {
        const t=data?.time||{};
        return {mode:t.mode==='realtime'?'realtime':'turn',startDate:t.startDate||'',startHour:Number.isInteger(t.startHour)&&t.startHour>=0&&t.startHour<=23?t.startHour:0,defaultSpeed:Object.hasOwn(SPEED_MS,t.defaultSpeed)?Number(t.defaultSpeed):1};
    }
    function normalize(value, data, worldDate) {
        const cfg=config(data),s=value&&typeof value==='object'?value:{};
        const day=Number.isInteger(s.day)&&inRange(s.day)?s.day:dayFromDate(cfg.startDate)??dayFromKey(worldDate)??dayFromDate('2000-01-01');
        return {mode:cfg.mode,day,hour:cfg.mode==='turn'?0:Math.min(Cal.hours-1,Number.isInteger(s.hour)&&s.hour>=0?s.hour:cfg.startHour),
            turn:Number.isSafeInteger(s.turn)&&s.turn>=0?s.turn:0,paused:true,speed:Object.hasOwn(SPEED_MS,s.speed)?Number(s.speed):cfg.defaultSpeed};
    }
    function advance(clock) {
        const next={...clock};
        if(next.mode==='turn'){next.day++;next.turn++;next.hour=0;}
        else {next.hour++;if(next.hour>=Cal.hours){next.hour=0;next.day++;}}
        if(!inRange(next.day))return null;
        return next;
    }
    // minute: 날짜 창에서 정한 분 — 시계는 한 시간씩 가고 분은 그대로 둔다 (본편 실시간 진행에서만)
    function label(clock,minute=0) {const p=parts(clock.day);return (Cal.named(p.y,p.m,p.d)||i18n('sim.campaignClock.1', { y: p.y, m: p.m, v: p.d }))+(clock.mode==='realtime'?` ${String(clock.hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`:(" " + i18n('sim.campaignClock.2', { turn: clock.turn+1 })));}
    const api={SPEED_MS,dayFromDate,dayFromKey,dateKey,parts,config,normalize,advance,label};
    if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HemiCampaignClock=api;
})(typeof window==='undefined'?globalThis:window);
