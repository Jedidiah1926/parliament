const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync('js/main.js','utf8');
function setup(demo) {
    const fields = {houseTotal:{value:300}, senateTotal:{value:100}, thirdTotal:{value:100}};
    for (const [id, field] of Object.entries(fields)) field.id = id;
    const radio = {value:'unicameral'};
    const listeners = {};
    const context = {
        window:{HEMI_BUILD:{demo}}, showKbdToast(){},
        document:{ getElementById:id=>fields[id], querySelector:()=>radio,
            addEventListener:(name, fn)=>listeners[name]=fn },
        lastChamberTotal:{}
    };
    vm.runInNewContext(source.slice(source.indexOf('const demoSeatLimit ='), source.indexOf('function hasSenateChamber()')),context);
    return {fields, radio, listeners, ...context};
}
test('only active chambers count against 600',()=>{
    const {fields,radio,listeners,updateDemoSeats} = setup(true);
    for (const [type,max] of [['unicameral',600],['bicameral',500],['tricameral',400]]) {
        fields.houseTotal.value = 300;
        radio.value = type;
        assert.equal(updateDemoSeats(),true);
        fields.houseTotal.value = max+1;
        listeners.input({target:fields.houseTotal});
        assert.equal(fields.houseTotal.value,max);
    }
    fields.thirdTotal.value = 101;
    listeners.change({target:fields.thirdTotal});
    assert.equal(fields.thirdTotal.value,100);
});
test('adding a chamber and restoring a save cannot exceed the cap',()=>{
    const {fields,radio,updateDemoSeats,checkDemoSave} = setup(true);
    fields.houseTotal.value = 600;
    updateDemoSeats();
    radio.value = 'bicameral';
    assert.equal(updateDemoSeats(),false);
    checkDemoSave({config:{houseTotal:520,senateTotal:45}});
    checkDemoSave({config:{houseTotal:500,senateTotal:100}});
    assert.throws(()=>checkDemoSave({config:{houseTotal:501,senateTotal:100}}),/demo-seat-limit/);
});
test('OBT has no demo cap',()=>{
    const {listeners,checkDemoSave} = setup(false);
    assert.equal(listeners.input,undefined);
    checkDemoSave({config:{houseTotal:701}});
});
