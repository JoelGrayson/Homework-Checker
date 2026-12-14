import SchoologyPage, { AsgmtInfo } from './SchoologyPage';
import { asgmtIdFromHref } from '../checked';
import hideOverdue from './hide-buttons/hideOverdue';
import hideRecentlyCompleted from './hide-buttons/hideRecentlyCompleted';

// There are assignments and events
const containerSelectors=[
    // Assignments
    '#overdue-submissions>.upcoming-list', //overdue asgmts
    '.upcoming-submissions-wrapper>.upcoming-list', //upcoming asgmts
    
    // Events
    '#upcoming-events>.upcoming-list', //upcoming events
];

export default class HomePage extends SchoologyPage {
    constructor() { //array of selectors (overdue and upcoming)
        super({ pageType: 'home' });

        if (!document.querySelector('.j_collapse-button')) { //only add button if not already existing
            hideOverdue();
            hideRecentlyCompleted();
        }

        for (const containerSelector of containerSelectors) {
            //Older Schoology wraps the course in h4>span; current markup (seen 2026-12-11) has no h4, the course is the aria-labelled span
            const selector='h4>span, .upcoming-item-content>span[aria-label]';
            const containerClass='j_check_container';
            this.addCheckmarks({
                asgmtElContainer: document.querySelector(containerSelector),
                customMiddleScript: (checkEl, asgmtEl)=>{
                    if (asgmtEl.classList.contains('date-header')) return 'continue';
                    
                    // Valid assignmment
                    const jCheckContainer=document.createElement('span');
                    jCheckContainer.classList.add(containerClass);
                    const parentNode=asgmtEl.querySelector(selector);
                    if (parentNode) //sometimes, the selector selects non-assignments
                        parentNode.insertBefore(jCheckContainer, parentNode.querySelector(':scope>span.upcoming-time')); //:scope> because an event with a time nests the time deeper, and insertBefore throws unless it's a direct child. That stopped this and every later item from getting a checkmark
                    else //tell SchoologyPage to skip this element
                        return 'continue';
                },
                locateElToAppendCheckmarkTo: el=>el.querySelector(`span.${containerClass}`),
            });
        }
    
        HomePage.watch();
    }

    // Revives when checkmarks disappear or are not there. When loading, sometimes the DOM needs a while to add
    // One timer per page. It used to be started in the constructor, so every revived HomePage added another timer. While the lists were empty/loading no checkmark could be added, so every timer made another HomePage every 300ms (doubling) and the tab froze
    private static watching=false;
    static watch() {
        if (HomePage.watching)
            return;
        HomePage.watching=true;
        setInterval(()=>{
            const hasAsgmts=document.querySelector('.upcoming-event'); //nothing to add checkmarks to while the lists are empty/loading
            const hasCheckmarks=document.querySelector('.j_check_home');
            if (hasAsgmts && !hasCheckmarks) //checkmarks don't exist anymore
                new HomePage; //revive checkmarks
        }, 300);
    }

    describeAsgmt(asgmtEl: HTMLElement): AsgmtInfo {
        const link=asgmtEl.querySelector('a') as HTMLAnchorElement;
        return {
            course: (asgmtEl.querySelector('h4>span, .upcoming-item-content>span[aria-label]') as HTMLElement).ariaLabel, //differs in spacing from the calendar's; compared space-less
            name: link.innerText,
            id: asgmtIdFromHref(link.getAttribute('href'))
        };
    }

    j_check({
        asgmtEl,
        forcedState=null,
        options: {
            storeInChrome=true,
            animate=false //shows animation when checking
        }
    }) {
        console.log('<hw>', {asgmtEl});
        if (!asgmtEl) {
            console.log('asgmtEl undefined so skipping');
            return;
        }
        const pHighlight=!!(asgmtEl.querySelector('.highlight-green')); //based on classList of asgmtEl
        const newState=forcedState ?? !pHighlight; //opposite when checking

        const checkmarkEl=asgmtEl.querySelector(`input.j_check_${this.pageType}`);
        
        const tempAnchor=asgmtEl.querySelector('a') as HTMLAnchorElement;
        const asgmtText: string=tempAnchor.innerText;

        if (newState) { //check
            console.log('<hw>', `Checking '${asgmtText}'`);

            checkmarkEl.checked=true;
            const highlightGreenEl=this.createGreenHighlightEl({pageType: this.pageType, animate});
            const parent=(asgmtEl.querySelector('h4') ?? asgmtEl.querySelector('.upcoming-item-content')) as HTMLElement; //no h4 on the current home page
            asgmtEl.querySelector('h4>span, .upcoming-item-content>span[aria-label]').style.position='relative'; //so that text above checkmark
            parent.insertBefore(highlightGreenEl, parent.firstChild); //insert as first element (before firstElement)
           
            if (storeInChrome)
                this.saveCheck(asgmtEl, true);
        } else { //uncheck
            console.log('<hw>', `Unchecking '${asgmtText}'`);
            checkmarkEl.checked=false;
            const toRemove=asgmtEl.querySelector('.highlight-green');
            toRemove.parentNode.removeChild(toRemove);
            if (storeInChrome)
                this.saveCheck(asgmtEl, false);
        }
    }
}
