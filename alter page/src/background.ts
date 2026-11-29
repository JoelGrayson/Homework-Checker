/// <reference types="chrome"/>

const VERSION='6.4 (ELIJAH)';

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
            courses: mergeCourses(synced.courses, local.courses),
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

function mergeCourses(...lists: any[]) { //union of checked asgmts, matched by course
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

//also onMessage in SchoologyPage.js
chrome.runtime.onMessage.addListener((message, sender, sendRes)=>{
    console.log('<hw>', {message, sender})
    if (message.run==='wait for storage migration') { //pages wait for this before reading storage so they don't read (then save) an empty list
        migration.then(()=>sendRes(true));
        return true;
    }
    if (message.run==='update chrome storage') {
        const data=JSON.parse(message.data);
        migration.then(()=>chrome.storage.local.set(data, ()=>{
            if (chrome.runtime.lastError) { //was silently ignored; a failed save looked like a successful check until refresh
                console.error('<hw>', 'Save failed:', chrome.runtime.lastError.message);
                return sendRes(false);
            }
            console.log('<hw>', 'Updated successfully key-value:', data);
            sendRes(true);
        }));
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
            checked: ['read macbeth', 'study for grammar quiz'], //asgmts
        }
    ]
}
*/