/// <reference types="jquery"/>
/// <reference types="chrome"/>

import { isChecked } from '../checked';

export interface AsgmtInfo {
    course: string;
    name: string;
    id: string | null; //Schoology's id number. null when the page did not give one, then matched by name
}

interface PageOptions {
    pageType: string;
}
export default abstract class SchoologyPage {
    pageType: string; //public by default
    asgmtEls: HTMLElement[]=[]; //every assignment element that got a checkbox; restored against storage after load
    private static current: SchoologyPage; //newest page (a revive makes a new one)
    private static listening=false; //whether the popup message listener is registered

    constructor({ pageType }: PageOptions) {
        console.log('<hw>', {pageType})
        
        //waits for background.ts to move data from storage.sync to storage.local (6.4). Otherwise a page loaded right after updating reads an empty list, and the next check saves over the migrated checks
        const storageReady=new Promise(resolve=>chrome.runtime.sendMessage({run: 'wait for storage migration'}, resolve));

        storageReady.then(()=>chrome.storage.local.get('settings', ({settings})=>{ //settings change appearance
            if (settings?.showCheckmarks==='onHover') {
                console.log('<hw>', 'Only show checkmark on hover');
                
                //Load style if onlyShowCheckmarkOnHover
                let styleEl=document.createElement('style');
                styleEl.innerHTML=`
                    .j_check_cal {
                        visibility: hidden; /* all input checks hidden */
                    }
                    .fc-event:hover .j_check_cal { /* input check shown onhover of asgmt */
                        visibility: visible;
                    }
                `;
                document.head.appendChild(styleEl);
            }
        }));

        this.pageType=pageType; //indicates css class for checkbox

        //listens for `run $cmd` message from popup.js
        //One listener per page that talks to the newest SchoologyPage. Before, every revived page added its own listener, so one message from the popup ran once per revive
        SchoologyPage.current=this;
        if (!SchoologyPage.listening) {
            SchoologyPage.listening=true;
            chrome.runtime.onMessage.addListener((msg, sender, response)=>{ //also onMessage in background.js
                if (msg.hasOwnProperty('run')) {
                    switch (msg.run) {
                        case 'reload':
                            location.reload();
                            break;
                        case 'check all asgmts':
                            SchoologyPage.current.checkAllAsgmts();
                            break;
                        case 'check all asgmts before today':
                            SchoologyPage.current.checkAllAsgmtsBeforeToday();
                            break;
                        case 'copy debug info': //handled in debugInfo.ts
                            break;
                        default:
                            console.error('Unknown run message:', msg.run)
                    }
                }
                return true;
            });
        }
        //Restore saved checks. Runs after the subclass constructor has called addCheckmarks (storage reads are async).
        //Walks the page's assignments and asks storage about each one, instead of searching the page for each saved name with :contains(),
        //which skipped any name that matched more than one item and ignored which course it was in.
        storageReady.then(()=>chrome.storage.local.get('courses', ({courses})=>{
            for (const asgmtEl of this.asgmtEls) {
                try {
                    const { course, name, id }=this.describeAsgmt(asgmtEl);
                    if (isChecked(courses ?? [], course, name, id))
                        this.j_check({ asgmtEl, forcedState: true, options: { storeInChrome: false } }); //already saved, don't store again
                } catch (err) {
                    console.error('<hw>', 'Could not restore check on', asgmtEl, err); //one odd element must not stop the rest
                }
            }
        }));
    }
    checkAllAsgmts() {
        throw new Error("Method not implemented.");
    }
    checkAllAsgmtsBeforeToday() {
        throw new Error("Method not implemented.");
    }


    /** Course, assignment name, and link id of an assignment element. Each page finds these differently. */
    abstract describeAsgmt(asgmtEl: HTMLElement): AsgmtInfo;

    /** Background applies the change to the latest stored copy, so tabs can't overwrite each other. */
    saveCheck(asgmtEl: HTMLElement, isNowChecked: boolean): void {
        const { course, name, id }=this.describeAsgmt(asgmtEl);
        chrome.runtime.sendMessage({ run: isNowChecked ? 'check asgmt' : 'uncheck asgmt', course, name, id });
    }

    addCheckmarks({ //called in subclass' constructor, adds checkmarks to each asgmt for clicking; checks those checkmarks based on chrome storage
        asgmtElContainer, //where the asgmts are located
        customMiddleScript, //anonymous func executed in the middle
        locateElToAppendCheckmarkTo //determines how to add children els ie el=>el.parentNode
    }) {
        let children=asgmtElContainer.children;
        for (let asgmtEl of children) {
            let checkEl=document.createElement('input');
            checkEl.className=`j_check_${this.pageType}`;
            checkEl.type='checkbox';
            checkEl.addEventListener('change', ()=>{
                //animate because user clicking
                this.j_check({
                    asgmtEl,
                    options: {
                        storeInChrome: true,
                        animate: true //shows animation when checking
                    }
                });
            });
            let toRun=customMiddleScript(checkEl, asgmtEl); //returns string to evaluate (rarely used)
            if (toRun==='continue')
                continue;
            
            const appendEl = locateElToAppendCheckmarkTo(asgmtEl);
            console.log({appendEl});
            if (!appendEl) {
                console.log('<hw> No appendEl');
                return
            }
            if (appendEl.nodeType === 3) { //Text
                // if (appendEl.innerText.includes('No upcoming assignments or events')) {
                console.log('<hw> Includes no assignments because text');
                const newItem = document.createElement('div');
                newItem.className = `j_check_${this.pageType}`;
                newItem.style.display = 'hidden';
                document.body.appendChild(newItem); //so it stops reloading
                return;
            }
            appendEl.appendChild(checkEl);
            this.asgmtEls.push(asgmtEl);
        }
    }

    j_check({ //polymorphism allows this function to be specialized among each SchoologyPage subclass. However, it is called from this SchoologyPage
        // Below are the conventional inputs
        asgmtEl,
        forcedState=null, //if null, j_check toggles. if true/false, it forces into that state
        options: {
            storeInChrome=true,
            animate=false //shows animation when checking
        }
    }): void {}

    //creates highlightGreenEl with animate/no animate
    createGreenHighlightEl({ pageType, animate=true }: {pageType: string, animate?: boolean}): HTMLElement {
        const highlightGreen=document.createElement('div');
        highlightGreen.classList.add('highlight-green');
        highlightGreen.classList.add(`highlight-green-${pageType}`);
        highlightGreen.innerHTML=/* highlight animaged svg */`
            <svg xmlns='http://www.w3.org/2000/svg' version='1.1' preserveAspectRatio='none' viewBox='0 0 10 10'
                style='width: 100%; height: 100%; transform: scaleX(-1)'>
                <!-- Dark Green Background -->
                <path fill='rgb(115, 252, 127)' d='M 10 0 L 10 10 L 0 10 L 0 0 Z' />
                <!-- Slash Between Center -->
                <path stroke='green' d='M 0 0 L 10 10 Z'>
                ${ //if animate, add an animation tag inside <path>
                    animate
                    ?
                    `<!-- Animation notes: at start, no movement. gradually gets faster and faster -->
                    <animate
                        attributeName='d'
                        dur='0.2s'
                        repeatCount='1'
                        values='
                            M 0 0 L;
                            M 0 0 L;
                            M 0 0 L;
                            M 0 0 L;
                            M 0 0 L;
                            M 0 0 L;
                            M 0 0 L;
                            M 0 0 L 0.7 0.7 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L 4.35 4.35 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L 4.35 4.35 L 5.31 5.31 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L 4.35 4.35 L 5.31 5.31 L 6.29 6.29 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L 4.35 4.35 L 5.31 5.31 L 6.29 6.29 L 7.29 7.29 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L 4.35 4.35 L 5.31 5.31 L 6.29 6.29 L 7.29 7.29 L 8.39 8.39 L;
                            M 0 0 L 0.8 0.8 L 1.6 1.6 L 2.5 2.5 L 3.4 3.4 L 4.35 4.35 L 5.31 5.31 L 6.29 6.29 L 7.29 7.29 L 8.39 8.39 L 10 10 L'
                    />`:''
                }
                </path>
            </svg>
        `;
        return highlightGreen;
    }
}
