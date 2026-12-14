const statusEl=document.getElementById('status');
const plural=(n, word)=>`${n} ${word}${n===1 ? '' : 's'}`;
const showStatus=(text, isError)=>{
    statusEl.textContent=text;
    statusEl.style.color=isError ? '#b00020' : 'green';
};

document.getElementById('exportBtn').addEventListener('click', async ()=>{
    const { courses=[] }=await chrome.storage.local.get('courses');
    const url=URL.createObjectURL(new Blob([JSON.stringify({ courses }, null, 2)], { type: 'application/json' }));
    const link=document.createElement('a');
    link.href=url;
    link.download=`homework-checker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link); //Firefox: the link has to be in the page, and the url must outlive the click, or nothing downloads
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 10000);
    const count=courses.reduce((n, c)=>n+c.checked.length, 0);
    showStatus(`Downloaded ${plural(count, 'check')} across ${plural(courses.length, 'course')}.`, false);
});

document.getElementById('importFile').addEventListener('change', async e=>{
    const file=e.target.files[0];
    if (!file) return;
    let data;
    try {
        data=JSON.parse(await file.text());
    } catch {
        return showStatus('That file is not a Homework Checker backup (not valid JSON).', true);
    }
    //background validates and merges, through the same queue as normal checks
    const res=await chrome.runtime.sendMessage({ run: 'import backup', data });
    if (res?.ok)
        showStatus(`Restored checks from ${plural(res.courses, 'course')}. Refresh Schoology to see them.`, false);
    else
        showStatus(`Could not restore: ${res?.error ?? 'no response from the extension'}`, true);
    e.target.value='';
});
