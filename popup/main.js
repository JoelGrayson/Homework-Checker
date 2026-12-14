//Toggles Require Elements to be updated when chrome storage data arrives, so elemnents below
const onlyShowOnHoverEl=document.getElementById('onlyShowOnHover');
const overdueCollapsed=document.getElementById('overdueCollapsed');
const showCheckmarksValues={ //enum of valid values
    always: 'always',
    onHover: 'onHover'
};

//*|| Import data from chrome storage
(async ()=>{ //Assigns switches the proper checked/unchecked values (fetches from chrome storage and reflects changes on switches on/off)
    await chrome.runtime.sendMessage({run: 'wait for storage migration'}).catch(err=>console.log('<hw>', err)); //see background.ts
    let data=await chrome.storage.local.get();
    switch (data.settings.showCheckmarks) {
        case showCheckmarksValues.always:
            onlyShowOnHoverEl.checked=false;
            break;
        case showCheckmarksValues.onHover:
            onlyShowOnHoverEl.checked=true;
            break;
        default:
            throw new Error('Unknown chrome.storage.settings.showCheckmarks value:'+JSON.stringify(data.settings.showCheckmarks)); //JSON.stringify just in case it is an object
    }
    
    overdueCollapsed.checked=data.settings.overdueCollapsed;
    console.log('<hw>', data.settings.overdueCollapsed)

})();

//*|| Toggle EventListeners
onlyShowOnHoverEl.addEventListener('change', async ()=>{
    let data=await chrome.storage.local.get(); //get current settings
    data.settings.showCheckmarks=(onlyShowOnHoverEl.checked?showCheckmarksValues.onHover:showCheckmarksValues.always);
    chrome.storage.local.set(data);

    sendMessage({run: 'reload'}); //reloads when checking
});

overdueCollapsed.addEventListener('change', async ()=>{
    let data=await chrome.storage.local.get(); //get current settings
    data.settings.overdueCollapsed=!!overdueCollapsed.checked;
    chrome.storage.local.set(data);

    sendMessage({run: 'reload'}); //reloads when checking
});



//*|| Copy Debug Information
const debugModal=document.getElementById('debugModal');
const debugStatus=document.getElementById('debugStatus');
const copyDebugBtn=document.getElementById('copyDebugInfo');

function showDebugModal(show) {
    debugModal.classList.toggle('hidden', !show);
    try { //remember so it's still open after switching to the Schoology tab (switching tabs closes the popup)
        show ? localStorage.setItem('debugModalOpen', '1') : localStorage.removeItem('debugModalOpen');
    } catch {}
    if (!show)
        setDebugStatus('');
}
function setDebugStatus(text, kind) { //kind: 'success' | 'error' | undefined
    debugStatus.textContent=text;
    debugStatus.className=`debug-status ${kind ?? ''}`;
    document.getElementById('debugReportLink').classList.toggle('hidden', kind!=='success');
}

document.getElementById('openDebugModal').addEventListener('click', ()=>showDebugModal(true));
document.getElementById('closeDebugModal').addEventListener('click', ()=>showDebugModal(false));
debugModal.addEventListener('click', e=>{ //clicking the blurred background closes it
    if (e.target===debugModal)
        showDebugModal(false);
});
try {
    if (localStorage.getItem('debugModalOpen'))
        showDebugModal(true);
} catch {}

copyDebugBtn.addEventListener('click', async ()=>{
    const notSchoologyMsg="This tab isn't a Schoology page. Go to your Schoology calendar or home page, wait for it to load, then open Homework Checker and click again.";
    copyDebugBtn.disabled=true;
    setDebugStatus('Getting debug info...');

    try {
        const [tab]=await chrome.tabs.query({currentWindow: true, active: true});
        const res=await chrome.tabs.sendMessage(tab.id, {run: 'copy debug info'}) //throws "Receiving end does not exist" if not a Schoology page
            .catch(err=>console.log('<hw>', err));
        if (!res?.data)
            return setDebugStatus(notSchoologyMsg, 'error');

        const manifest=chrome.runtime.getManifest();
        try {
            await navigator.clipboard.writeText(JSON.stringify({ //only resolves if actually copied
                type: 'debug-info',
                version: manifest.version_name ? `${manifest.version} (${manifest.version_name})` : manifest.version, //the Firefox manifest has no version_name
                userAgent: navigator.userAgent,
                ...res //data is gzipped then base64'd. Decode with Debugging with Debug Info/decode.js
            }));
        } catch (err) {
            console.log('<hw>', err);
            return setDebugStatus("Couldn't copy. Click inside this window, then try again.", 'error');
        }
        setDebugStatus('✅ Copied! Now paste it (Ctrl+V or ⌘V) into the bug report form.', 'success');
    } finally {
        copyDebugBtn.disabled=false;
    }
});


//*|| Button EventListeners
//Check all asgmts
// document.getElementById('checkAll').addEventListener('click', ()=>{
//     sendMessage({run: 'check all asgmts'});
// });

//Uncheck All Assignments (reset) Button
document.getElementById('resetBtn').addEventListener('click', async e=>{
    chrome.storage.local.set({courses: []});
    sendMessage({run: 'reload'}); //reload page for changes to show
});

//Backup page opens in a tab: a file picker inside the popup can close the popup
document.getElementById('backupBtn').addEventListener('click', ()=>{
    chrome.tabs.create({ url: chrome.runtime.getURL('popup/backup.html') });
});

//check all asgmts before today
// document.getElementById('checkAllBeforeToday').addEventListener('click', ()=>{
//     sendMessage({run: 'check all asgmts before today'});
// });



//*|| Functionality
function sendMessage(msg) {
    chrome.tabs.query({currentWindow: true, active: true}, (tabs)=>{
        let activeTab=tabs[0];
        chrome.tabs.sendMessage(activeTab.id, msg);
    });
}