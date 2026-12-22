const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function config(saved = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8').split('const dockRow =')[0];
  const context = vm.createContext({ localStorage: { getItem: key => saved[key] || null }, readJSON(key, fallback) {
    try { return JSON.parse(saved[key]) ?? fallback; } catch { return fallback; }
  } });
  vm.runInContext(source + `\n${fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8').match(/function targetKey\(target\) \{[\s\S]*?\n\}/)[0]}\n${fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8').match(/function targetName\(target\) \{[\s\S]*?\n\}/)[0]}`, context);
  return expression => JSON.parse(JSON.stringify(vm.runInContext(expression, context)));
}

test('corrupt stored types recover; defaults and intentionally empty docks survive validation', () => {
  assert.equal(config()('items.length'), 7);
  assert.equal(config({ 'lume-dock-items-v1': '[]' })('items.length'), 0);
  const read = config({ 'lume-dock-items-v1': '{}', 'lume-dock-settings-v1': 'null', 'lume-dock-dismissed-v1': '{}', 'lume-dock-recent-v1': '{}' });
  assert.equal(read('items.length'), 7);
  assert.equal(read('settings.magnify'), true);
  assert.equal(read('recentItems.length'), 0);
  assert.equal(read('dismissedTargets.size'), 0);
});

test('settings preserve multiline lyrics and zero effects while rejecting malformed fields', () => {
  const read = config();
  const result = read(`normalizeSettings({ lyricsText: '第一行\\n第二行', lyricsTitle: {}, glassOpacity: 0, glassBlur: 0, glassHighlight: 0, glassShadow: 0, glassRadius: 999, hideDockBackground: true, iconReflection: true, clickEffect: 'ripple', theme: 'broken', magnify: 'false', lyricsInterval: -2 })`);
  assert.equal(result.lyricsText, '第一行\n第二行');
  assert.equal(result.lyricsTitle, '');
  assert.equal(result.glassOpacity, 0);
  assert.equal(result.glassBlur, 0);
  assert.equal(result.glassHighlight, 0);
  assert.equal(result.glassShadow, 0);
  assert.equal(result.glassRadius, 40);
  assert.equal(result.hideDockBackground, true);
  assert.equal(result.iconReflection, true);
  assert.equal(result.clickEffect, 'ripple');
  assert.equal(read(`normalizeSettings({ clickEffect: 'invalid' }).clickEffect`), 'bounce');
  assert.equal(result.theme, 'dark');
  assert.equal(result.magnify, false);
  assert.equal(result.lyricsInterval, 1);
});

test('malformed recent records, duplicate paths and executable data URLs are filtered', () => {
  const read = config();
  assert.equal(read(`normalizeRecent([null, {target:'C:\\\\Tools\\\\App.exe'}, {target:'c:/tools/app.exe'}, {target: {}}, {target:'javascript:alert(1)'}]).length`), 1);
  assert.equal(read(`normalizeRecent([{target:'C:\\\\Tools\\\\App.exe'}])[0].name`), 'App');
  assert.equal(read(`normalizeRecent([{target:'C:\\\\Tools\\\\App.exe'}])[0].count`), 1);
  assert.equal(read(`normalizeRecent([{target:'C:\\\\Tools\\\\App.exe', count: 12.9}])[0].count`), 12);
  assert.equal(read(`normalizeRecent([{target:'C:\\\\Tools\\\\App.exe', count: 99999}])[0].count`), 9999);
  assert.equal(read(`normalizeRecent([{target:'C:\\\\Tools\\\\App.exe', count: -3}])[0].count`), 1);
  assert.equal(read(`normalizeItems([{name:'One',target:'a',id:'duplicate'}, {name:'Two',target:'b',id:'duplicate'}]).map(item => item.id).every((id, i, all) => all.indexOf(id) === i)`), true);
});

test('Dock preferences and separators survive validation without becoming launch targets', () => {
  const read = config(); const defaults = read('normalizeSettings({})');
  assert.equal(defaults.runningIndicators,true); assert.equal(defaults.hideOnFullscreen,true);
  assert.equal(defaults.displayMode,'primary');
  assert.equal(defaults.iconSize,64); assert.equal(defaults.dockWidth,56);
  assert.equal(defaults.magnifyScale,162); assert.equal(defaults.dockBottomGap,8);
  assert.equal(defaults.dockPosition,'bottom');
  assert.equal(read("normalizeSettings({dockPosition:'left'}).dockPosition"),'left');
  assert.equal(read("normalizeSettings({dockPosition:'right'}).dockPosition"),'right');
  assert.equal(read("normalizeSettings({dockPosition:'top'}).dockPosition"),'top');
  assert.equal(read("normalizeSettings({dockPosition:'invalid'}).dockPosition"),'bottom');
  assert.equal(defaults.iconGap,4);
  assert.equal(defaults.reflectionOpacity,38);
  assert.equal(defaults.hoverEffect,'magnify');
  assert.equal(defaults.topBar,false);
  assert.equal(defaults.showDockClock,false);
  assert.equal(defaults.dockClockStyle,'time-date');
  assert.equal(defaults.dockClockPosition,'right');
  assert.equal(defaults.dockClockRadius,15);
  assert.equal(defaults.dockClockWidth,84);
  assert.equal(defaults.dockClockHeight,60);
  assert.equal(defaults.dockClockFontSize,20);
  assert.equal(defaults.dockClockOpacity,42);
  assert.equal(defaults.dockClockGap,12);
  assert.equal(defaults.dockClockOffsetY,0);
  assert.equal(defaults.dynamicIcons,true);
  assert.equal(defaults.wheelSwitchDesktop,false);
  assert.equal(read("normalizeSettings({iconGap:99}).iconGap"),20);
  assert.equal(read("normalizeSettings({iconGap:-5}).iconGap"),0);
  assert.equal(read("normalizeSettings({reflectionOpacity:5}).reflectionOpacity"),10);
  assert.equal(read("normalizeSettings({reflectionOpacity:99}).reflectionOpacity"),80);
  assert.equal(read("normalizeSettings({hoverEffect:'glow'}).hoverEffect"),'glow');
  assert.equal(read("normalizeSettings({hoverEffect:'magnify-bounce'}).hoverEffect"),'magnify-bounce');
  assert.equal(read("normalizeSettings({hoverEffect:'magnify-bounce'}).magnify"),true);
  assert.equal(read("normalizeSettings({hoverEffect:'swing'}).hoverEffect"),'swing');
  assert.equal(read("normalizeSettings({hoverEffect:'pulse'}).hoverEffect"),'pulse');
  assert.equal(read("normalizeSettings({hoverEffect:'bogus'}).hoverEffect"),'magnify');
  assert.equal(defaults.magnifyRange,100);
  assert.equal(defaults.hoverSpeed,100);
  assert.equal(defaults.hoverLift,0);
  assert.equal(defaults.hoverSpring,false);
  assert.equal(defaults.taskbarAppearance,'default');
  assert.equal(read("normalizeSettings({magnifyRange:220,hoverSpeed:10,hoverLift:99,hoverSpring:true}).magnifyRange"),160);
  assert.equal(read("normalizeSettings({magnifyRange:220,hoverSpeed:10,hoverLift:99,hoverSpring:true}).hoverSpeed"),50);
  assert.equal(read("normalizeSettings({magnifyRange:220,hoverSpeed:10,hoverLift:99,hoverSpring:true}).hoverLift"),22);
  assert.equal(read("normalizeSettings({magnifyRange:220,hoverSpeed:10,hoverLift:99,hoverSpring:true}).hoverSpring"),true);
  assert.equal(read("normalizeSettings({glassStyle:'acrylic'}).glassStyle"),'acrylic');
  assert.equal(read("normalizeSettings({taskbarAppearance:'acrylic'}).taskbarAppearance"),'acrylic');
  assert.equal(read("normalizeSettings({taskbarAppearance:'invalid'}).taskbarAppearance"),'default');
  assert.equal(read("normalizeSettings({topBar:true,dynamicIcons:false,wheelSwitchDesktop:true}).topBar"),true);
  assert.equal(read("normalizeSettings({showDockClock:true,dockClockStyle:'time-seconds'}).showDockClock"),true);
  assert.equal(read("normalizeSettings({showDockClock:true,dockClockStyle:'time-seconds'}).dockClockStyle"),'time-seconds');
  assert.equal(read("normalizeSettings({dockClockStyle:'time-only'}).dockClockStyle"),'time-only');
  assert.equal(read("normalizeSettings({dockClockStyle:'invalid'}).dockClockStyle"),'time-date');
  assert.equal(read("normalizeSettings({dockClockPosition:'float-right'}).dockClockPosition"),'float-right');
  assert.equal(read("normalizeSettings({dockClockPosition:'before-tray'}).dockClockPosition"),'before-tray');
  assert.equal(read("normalizeSettings({dockClockPosition:'bogus'}).dockClockPosition"),'right');
  const clockZero = read("normalizeSettings({dockClockRadius:0,dockClockWidth:240,dockClockHeight:20,dockClockFontSize:50,dockClockOpacity:0,dockClockGap:99,dockClockOffsetY:-12})");
  assert.equal(clockZero.dockClockRadius,0);
  assert.equal(clockZero.dockClockWidth,180);
  assert.equal(clockZero.dockClockHeight,36);
  assert.equal(clockZero.dockClockFontSize,34);
  assert.equal(clockZero.dockClockOpacity,0);
  assert.equal(clockZero.dockClockGap,64);
  assert.equal(clockZero.dockClockOffsetY,-12);
  const settings = read("normalizeSettings({iconSize:100,dockWidth:20,magnifyScale:250,dockBottomGap:0,accentColor:'#abcdef',runningIndicators:false,hideOnFullscreen:false,displayMode:'cursor'})");
  assert.equal(settings.iconSize,72); assert.equal(settings.dockWidth,40); assert.equal(settings.accentColor,'#ABCDEF');
  assert.equal(settings.magnifyScale,200); assert.equal(settings.dockBottomGap,0);
  assert.equal(read("normalizeSettings({magnifyScale:50,dockBottomGap:99}).magnifyScale"),120);
  assert.equal(read("normalizeSettings({magnifyScale:50,dockBottomGap:99}).dockBottomGap"),32);
  assert.equal(settings.runningIndicators,false); assert.equal(settings.hideOnFullscreen,false);
  assert.equal(settings.displayMode,'cursor');
  assert.equal(read("normalizeSettings({displayMode:'id:2528732444'}).displayMode"),'id:2528732444');
  assert.equal(read("normalizeSettings({displayMode:'id:-1'}).displayMode"),'id:-1');
  assert.equal(read("normalizeSettings({displayMode:'invalid-screen'}).displayMode"),'primary');
  assert.equal(read("normalizeSettings({accentColor:'red'}).accentColor"),'#0A84FF');
  const items = read("normalizeItems([{id:'same',type:'separator'},{id:'same',name:'App',target:'wt.exe'}])");
  assert.equal(items.length,2); assert.equal(items[0].target,undefined); assert.notEqual(items[0].id,items[1].id);
  assert.equal(read("normalizeItems(Array.from({length:600}, (_, i) => ({id:String(i),type:'separator'}))).length"),500);
});

test('the separate application library accepts up to 2000 valid targets without changing the 500-pin limit', () => {
  const read = config();
  assert.equal(read("normalizeItems(Array.from({length:2100},(_,i)=>({id:'app-'+i,name:'App '+i,target:'C:/Apps/'+i+'.exe'})),[],false,2000).length"),2000);
  assert.equal(read("normalizeItems(Array.from({length:2100},(_,i)=>({id:'app-'+i,name:'App '+i,target:'C:/Apps/'+i+'.exe'}))).length"),500);
  assert.equal(read("normalizeItems([{id:'x',name:'Bad',target:'javascript:alert(1)'},{id:'y',name:'Valid',target:'C:/Valid.exe'}],[],false,2000).length"),1);
});

test('two windows merge item edits without losing collected shortcuts or restoring removals', () => {
  const read = config();
  const base = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const merge = (current, desired) => read(`mergeItemChanges(${JSON.stringify(base)},${JSON.stringify(current)},${JSON.stringify(desired)})`);
  const collected = { id: 'collected', name: 'Collected' }, manual = { id: 'manual', name: 'Manual' };
  assert.deepEqual(merge([...base, collected], [...base, manual]), [...base, collected, manual]);
  assert.deepEqual(merge([base[1], collected], [...base, manual]), [base[1], collected, manual]);
  assert.deepEqual(merge([...base, collected], [base[1], base[0]]), [base[1], base[0], collected]);
  assert.deepEqual(merge([{ ...base[0], name: 'Updated' }, base[1], collected], [base[0], manual]), [{ ...base[0], name: 'Updated' }, collected, manual]);
  assert.deepEqual(merge([base[1], base[0]], [...base, manual]), [base[1], base[0], manual]);
  const scan = { id: 'scan', target: 'C:/Desktop/App.lnk' };
  const archive = { id: 'archive', target: 'C:/Dock/App.lnk', collectedFrom: 'c:/desktop/app.lnk' };
  assert.deepEqual(merge([...base, scan], [...base, archive]), [...base, archive]);
  assert.deepEqual(merge([...base, scan], [...base, { ...scan, id: 'manual' }]), [...base, scan]);
});

test('old native artwork is invalidated without losing pins or collected shortcuts; corrected artwork survives restart', () => {
  const entries = [
    { id:'old', name:'Old app', target:'apps-folder:Vendor.Old', icon:'data:image/png;base64,AAAA' },
    { id:'shortcut', name:'Collected', target:'C:/Dock/App.lnk', collectedFrom:'C:/Desktop/App.lnk', icon:'data:image/png;base64,AAAA' },
    { id:'new', name:'New app', target:'apps-folder:Vendor.New', icon:'data:image/png;base64,AAAA', iconVersion:2 },
  ];
  const read = config({ 'lume-dock-items-v1':JSON.stringify(entries), 'lume-dock-library-v1':JSON.stringify(entries) });
  for (const key of ['items', 'libraryItems']) {
    const values = read(key);
    assert.equal(values.length, 3);
    assert.equal(values[0].target, entries[0].target);
    assert.equal(values[0].icon, undefined);
    assert.equal(values[1].collectedFrom, entries[1].collectedFrom);
    assert.equal(values[1].icon, undefined);
    assert.equal(values[2].icon, entries[2].icon);
    assert.equal(values[2].iconVersion, 2);
  }
});
