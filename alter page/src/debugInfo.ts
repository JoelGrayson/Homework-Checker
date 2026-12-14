/// <reference types="chrome"/>

declare const CompressionStream: any; //not in TypeScript 4.6's dom lib yet

// Listens for 'copy debug info' from the popup. Registered on every Schoology page (not just ones a SchoologyPage was created on), so it still works when checkmarks don't show up.
export default function listenForDebugInfo() {
    chrome.runtime.onMessage.addListener((msg, sender, response)=>{
        if (msg.run!=='copy debug info')
            return;
        getDebugInfo().then(response);
        return true; //response is async
    });
}

async function getDebugInfo() {
    const pageType=getPageType();
    const { courses, migratedFromSync }=await chrome.storage.local.get(['courses', 'migratedFromSync']);
    const coursesBytes=chrome.storage.local.getBytesInUse
        ? await chrome.storage.local.getBytesInUse('courses')
        : new Blob([JSON.stringify(courses ?? null)]).size; //Firefox before 144 has no storage.local.getBytesInUse, and calling it left the popup stuck on "Getting debug info..."
    const oldSyncBytes=await chrome.storage.sync.getBytesInUse('courses'); //before 6.4. 8192 means saves were failing

    return {
        pageType,
        url: location.hostname+location.pathname,
        checkmarksOnPage: document.querySelectorAll('input[class^="j_check_"]').length, //0 means the extension didn't add checkmarks
        storage: { //checks are in storage.local since 6.4 (before, one storage.sync item, max 8192 bytes)
            coursesBytes,
            migratedFromSync: !!migratedFromSync,
            oldSyncBytes,
            oldSyncMaxBytes: chrome.storage.sync.QUOTA_BYTES_PER_ITEM,
            checkedCount: Array.isArray(courses) ? courses.reduce((sum, course)=>sum+(course?.checked?.length ?? 0), 0) : null
        },
        data: await gzipBase64(JSON.stringify({ //big parts compressed so they fit in the Google Form
            html: getRelevantHTML(pageType),
            courses
        }))
    };
}

function getPageType(): 'cal' | 'course' | 'home' | 'unknown' { //same checks as determineSchoologyPageType() in main.ts
    if (document.querySelector('#fcalendar') && location.pathname.includes('calendar'))
        return 'cal';
    if (location.pathname.match(/\/course\/(\d+)\//))
        return 'course';
    if (location.pathname.includes('home') || document.getElementById('right-column-inner'))
        return 'home';
    return 'unknown';
}

function getRelevantHTML(pageType: string): string { //only the parts of the page with assignments (not the header/sidebar with the student's name)
    const selectors={
        cal: ['#fcalendar'], //month title + events
        course: ['#center-top .page-title', '#course-events'], //course name + upcoming list
        home: ['#right-column'], //overdue, upcoming, and events lists
        unknown: ['#right-column', '#fcalendar']
    }[pageType];

    return selectors
        .map(selector=>document.querySelector(selector)?.outerHTML ?? `<!-- ${selector} not found -->`)
        .join('\n');
}

async function gzipBase64(str: string): Promise<string> {
    const stream=(new Blob([str]).stream() as any).pipeThrough(new CompressionStream('gzip'));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    let binary='';
    for (const byte of bytes)
        binary+=String.fromCharCode(byte);
    return btoa(binary);
}
