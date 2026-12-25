// General-game playback preference (js/play-prefs.js의 time). Authored scenarios choose their own mode.
(function(){
    'use strict';
    const tell=()=>window.dispatchEvent(new Event('hemi-time-mode-changed'));
    // set — 게임 화면에서는 이 게임만 바꾼다
    window.HemiTimeMode={get:()=>HemiPlay.get('time'),set:mode=>HemiPlay.setOwn('time',mode)};
    HemiPlay.listen(id=>{if(id==='time')tell();});
})();
