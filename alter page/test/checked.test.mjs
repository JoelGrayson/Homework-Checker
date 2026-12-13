// Run: node test/checked.test.mjs   (Node 23+ runs the .ts directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isChecked, addChecked, removeChecked, asgmtIdFromHref, parseBackup, mergeCourses } from '../src/checked.ts';

const CHEM='Chemistry: CHEM - A', CHEM_CAL='Chemistry : CHEM - A ';

test('same-named assignments in one course stay distinct when both have ids', ()=>{
    const c=addChecked([], CHEM, 'Classwork', '1');
    assert.equal(isChecked(c, CHEM, 'Classwork', '1'), true);
    assert.equal(isChecked(c, CHEM, 'Classwork', '2'), false);
});
test('same name in a different course is not checked', ()=>{
    const c=addChecked([], CHEM, 'Quiz', '1');
    assert.equal(isChecked(c, 'Biology', 'Quiz', '9'), false);
    assert.equal(isChecked(c, 'Biology', 'Quiz', null), false);
});
test('a check shows on a page that could not read the id, via name; course spacing ignored', ()=>{
    const c=addChecked([], CHEM, 'Lab 3', '1');
    assert.equal(isChecked(c, CHEM_CAL, 'Lab 3', null), true);
});
test('legacy string entries still match by name', ()=>{
    const c=[{ name: CHEM, noSpacesName: 'x', checked: ['Lab 3'] }];
    assert.equal(isChecked(c, CHEM, 'Lab 3', '7'), true);
    assert.equal(isChecked(removeChecked(c, CHEM, 'Lab 3', '7'), CHEM, 'Lab 3', null), false);
});
test('checks saved before ids match despite spacing differences between pages', ()=>{
    const c=[{ name: CHEM, noSpacesName: 'x', checked: ['Debate tomorrow.  Study Hub ', 'Journal #3'] }]; //raw calendar text, as 6.5 saved it
    assert.equal(isChecked(c, CHEM, 'Debate tomorrow. Study Hub', '1'), true); //home page shows it with single spaces
    assert.equal(isChecked(c, CHEM, 'Journal #30', null), false); //still the whole title, not a part of it
});
test('uncheck by id removes only that one', ()=>{
    let c=addChecked([], CHEM, 'Classwork', '1');
    c=addChecked(c, CHEM, 'Classwork', '2');
    c=removeChecked(c, CHEM, 'Classwork', '1');
    assert.equal(isChecked(c, CHEM, 'Classwork', '1'), false);
    assert.equal(isChecked(c, CHEM, 'Classwork', '2'), true);
});
test('add and remove never mutate their input', ()=>{
    const c0=addChecked([], CHEM, 'A', null), snap=JSON.stringify(c0);
    addChecked(c0, CHEM, 'B', null); removeChecked(c0, CHEM, 'A', null);
    assert.equal(JSON.stringify(c0), snap);
});
test('two writers against the latest copy both survive (what the background queue relies on)', ()=>{
    let stored=[];
    stored=addChecked(stored, CHEM, 'From tab A', null);
    stored=addChecked(stored, 'Biology', 'From tab B', null);
    assert.equal(isChecked(stored, CHEM, 'From tab A', null) && isChecked(stored, 'Biology', 'From tab B', null), true);
});
test('calendar check (content_id) is the same assignment as the home-page link', ()=>{
    const c=addChecked([], CHEM_CAL, 'Classwork', '8660142678'); //what injected/calendarIds.js writes
    assert.equal(isChecked(c, CHEM, 'Classwork', asgmtIdFromHref('/assignment/8660142678')), true);
    assert.equal(isChecked(c, CHEM, 'Classwork', asgmtIdFromHref('/assignment/8660142999')), false);
});
test('ids saved as a whole link path still match', ()=>{
    const c=[{ name: CHEM, noSpacesName: 'x', checked: [{ name: 'Classwork', id: '/assignment/1' }] }];
    assert.equal(isChecked(c, CHEM, 'Classwork', '1'), true);
    assert.equal(isChecked(c, CHEM, 'Classwork', '2'), false);
    assert.equal(isChecked(removeChecked(c, CHEM, 'Classwork', '1'), CHEM, 'Classwork', '1'), false);
});
test('ids: the number from the link, junk links rejected', ()=>{
    assert.equal(asgmtIdFromHref('https://app.schoology.com/assignment/123456/info'), '123456');
    assert.equal(asgmtIdFromHref('/event/42/profile'), '42');
    assert.equal(asgmtIdFromHref('/course/555/materials/discussion/view/777'), '777');
    assert.equal(asgmtIdFromHref('#'), null);
    assert.equal(asgmtIdFromHref(null), null);
});
test('backup: accepts export and bare array, rejects junk, merges without losing checks', ()=>{
    const exported={ courses: [{ name: CHEM, noSpacesName: '', checked: ['Old', { name: 'New', id: '/assignment/3' }] }] };
    assert.equal(parseBackup(exported).length, 1);
    assert.equal(parseBackup(exported.courses).length, 1);
    assert.throws(()=>parseBackup({ nope: 1 }));
    assert.throws(()=>parseBackup([{ name: 5, checked: [] }]));
    assert.throws(()=>parseBackup([{ name: 'x', checked: [{ id: 3 }] }]));
    const merged=mergeCourses(addChecked([], CHEM, 'Mine', null), parseBackup(exported));
    for (const [n, id] of [['Mine', null], ['Old', null], ['New', '3']])
        assert.equal(isChecked(merged, CHEM, n, id), true, n);
});
