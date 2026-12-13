/// <reference types="chrome"/>
import { Course, addChecked, removeChecked, parseBackup, mergeCourses } from './checked';

const VERSION='6.5 (ELIJAH)';

//*|| Migration from storage.sync to storage.local (6.4)
// Before 6.4, data was in storage.sync, where one item can be at most 8192 bytes. Once courses hit that, every save failed and checks disappeared on refresh.
// Runs every time the service worker starts and does nothing once migratedFromSync is set. Merges instead of overwriting so a check saved early isn't lost. storage.sync is left as a backup.
const migration=migrateFromSync();

async function migrateFromSync() {
    try {
        const local=await chrome.storage.local.get(['courses', 'settings', 'migratedFromSync']);
        if (local.migratedFromSync)
            return;
        const synced=await chrome.storage.sync.get(['courses', 'settings']);

        const data: any={
            courses: unionCourses(synced.courses, local.courses),
            migratedFromSync: true
        };
        const settings=local.settings ?? synced.settings;
        if (settings!==undefined)
            data.settings=settings;
        await chrome.storage.local.set(data);
        console.log('<hw>', 'Migrated from storage.sync', data);
    } catch (err) { //not marked as migrated, so it tries again next time
        console.error('<hw>', 'Migration failed:', err);
    }
}

function unionCourses(...lists: any[]) { //union of checked asgmts, matched by course
    const merged=[];
    for (const list of lists) {
        if (!Array.isArray(list))
            continue;
        for (const course of list) {
            if (!Array.isArray(course?.checked))
                continue;
            const existing=merged.find(c=>(c.noSpacesName ?? c.name)===(course.noSpacesName ?? course.name));
            if (existing)
                existing.checked=[...new Set([...existing.checked, ...course.checked])];
            else
                merged.push({...course, checked: [...course.checked]});
        }
    }
    return merged;
}


chrome.runtime.onInstalled.addListener(async ()=>{
    await migration; //before defaults fill in

    chrome.storage.local.get('settings')
        .then(({ settings })=>{
            const defaultSettings={
                showCheckmarks: 'always', //'onHover' | 'always'
                betaEnabled: false, //shows beta features
                overdueHidden: false, //when true, overdue assignments list is collapsed
                recentlyCompletedHidden: false
            };

            if (settings === undefined)
                settings = {};

            for (const key in defaultSettings) //set 
                if (settings[key]===undefined)
                    settings[key]=defaultSettings[key];

            chrome.storage.local.set({
                version: VERSION, //for debugging and backwards compatibility perhaps in the future
                settings
            });
        });
    
    chrome.storage.local.get('courses')
        .then(({ courses })=>{
            if (!Array.isArray(courses)) {
                chrome.storage.local.set({
                    courses: []
                });
            }
        });

    inspectData();

    function inspectData() {
        setInterval(()=>{ //see data
            chrome.storage.local.get(null, (data)=>{
                console.log('<hw>', data);
            })
        }, 3000);
    }
});

//Every change to `courses` goes through this queue, one at a time, against the latest stored copy.
//Tabs used to send their whole (stale) list, so a second Schoology tab overwrote the first tab's checks.
let pendingWrites: Promise<void>=Promise.resolve();
function changeCourses(change: (courses: Course[])=>Course[]): Promise<void> {
    pendingWrites=pendingWrites
        .then(async ()=>{
            await migration; //don't write before storage.sync has been merged in
            const { courses=[] }=await chrome.storage.local.get('courses');
            await chrome.storage.local.set({ courses: change(courses) });
        })
        .catch(err=>{ //a failed save used to look like a successful check until refresh
            console.error('<hw>', 'Save failed:', err);
            throw err;
        });
    const result=pendingWrites;
    pendingWrites=pendingWrites.catch(()=>{}); //one failure must not jam every later write
    return result;
}

//also onMessage in SchoologyPage.js
chrome.runtime.onMessage.addListener((message, sender, sendRes)=>{
    console.log('<hw>', {message, sender})
    if (message.run==='wait for storage migration') { //pages wait for this before reading storage so they don't read (then save) an empty list
        migration.then(()=>sendRes(true));
        return true;
    }
    const isAsgmtMsg=typeof message.course==='string' && typeof message.name==='string'
        && (message.id===null || typeof message.id==='string');

    if (message.run==='check asgmt' && isAsgmtMsg)
        changeCourses(courses=>addChecked(courses, message.course, message.name, message.id));
    else if (message.run==='uncheck asgmt' && isAsgmtMsg)
        changeCourses(courses=>removeChecked(courses, message.course, message.name, message.id));
    else if (message.run==='import backup') {
        let imported: Course[];
        try {
            imported=parseBackup(message.data);
        } catch (err) {
            sendRes({ ok: false, error: (err as Error).message });
            return;
        }
        changeCourses(courses=>mergeCourses(courses, imported))
            .then(()=>sendRes({ ok: true, courses: imported.length }))
            .catch(err=>sendRes({ ok: false, error: `Could not save: ${err?.message ?? err}` }));
    }
    return true;
});


// chrome.runtime.onUpdateAvailable.addListener(details=>{ //update extension and let know updated
//     console.log('<hw>', {details});
//     chrome.tabs.create({ //create new tab
//         url: 'onboarding/updated.html'
//     });
//     chrome.runtime.reload();
// });


/*
Schema:
{
    settings: {...},
    courses: [
        { //course
            name: 'English II: ENG II - B1',
            noSpacesName: 'EnglishII:ENGII-B1', //for different calendar & home course names
            checked: ['read macbeth', {name: 'study for grammar quiz', id: '123456'}], //asgmts; see src/checked.ts
        }
    ]
}
*/