import SchoologyPage, { AsgmtInfo } from './SchoologyPage';
import { asgmtIdFromHref } from '../checked';

export default class CoursePage extends SchoologyPage { //materials page (one course)
    private courseId: string;
    private courseName: string;
    
    constructor(courseId) {
        const containerPath=`#course-events .upcoming-list .upcoming-events .upcoming-list`;
        const courseName=(document.querySelector('#center-top>.page-title') as HTMLElement).innerText; //course title; compared space-less

        super({ pageType: 'course' });
        
        this.courseId=courseId;
        this.courseName=courseName;

        this.addCheckmarks({
            asgmtElContainer: document.querySelector(containerPath), //all asgmts' container
            customMiddleScript: (checkEl, asgmtEl)=>{
                if (asgmtEl.classList.contains('date-header')) //does not add check to .date-header by continue;ing out of loop
                    return 'continue';
            },
            locateElToAppendCheckmarkTo: el=>el.firstChild
        });

        // Revives when checkmarks disappear or are not there. When loading, sometimes the DOM needs a while to add
        // let attempts = 0;
        // const intervalId = setInterval(()=>{
        //     if (!document.querySelector('.j_check_course')) //checkmarks don't exist anymore
        //         new CoursePage(courseId); //revive checkmarks
            
        //     attempts++;

        //     if (attempts > 20) { //after 10 seconds of trying give up
        //         clearInterval(intervalId);
        //     }
        // }, 500);
    }
    describeAsgmt(asgmtEl: HTMLElement): AsgmtInfo {
        const link=asgmtEl.querySelector('a') as HTMLAnchorElement;
        return { course: this.courseName, name: link.innerText, id: asgmtIdFromHref(link.getAttribute('href')) };
    }

    j_check({
        asgmtEl,
        forcedState=null,
        options: {
            storeInChrome=true,
            animate=false //shows animation when checking
        }
    }) { //forceState forces the check to be true/false
        const pHighlight=<boolean> asgmtEl.querySelector('.highlight-green'); //based on classList of asgmtEl
        const newState=forcedState ?? !pHighlight; //opposite when checking

        const checkmarkEl=asgmtEl.querySelector(`input.j_check_${this.pageType}`);
        const asgmtText=asgmtEl.querySelector('a').innerText;
        
        console.log('<hw>', {newHighlight: newState, pHighlight, checkmarkEl});

        if (newState) { //no highlight green already, so check
            console.log('<hw>', `Checking ${asgmtText}`);
            //Check
            checkmarkEl.checked=true;
            const highlightGreenEl=this.createGreenHighlightEl({pageType: this.pageType, animate});
            asgmtEl.style.position='relative'; //for green rect to be bound to asgmtEl
            (asgmtEl.querySelector('h4') ?? asgmtEl.querySelector('.upcoming-item-content')).style.position='relative'; //so that text above checkmark. No h4 on current course pages
            asgmtEl.insertBefore(highlightGreenEl, asgmtEl.firstChild); //insert as first element (before firstChild)
 
            if (storeInChrome)
                this.saveCheck(asgmtEl, true);
        } else { //uncheck
            console.log('<hw>', `Unchecking ${asgmtText}`);
            checkmarkEl.checked=false;
            const toRemove=asgmtEl.querySelector('.highlight-green');
            toRemove.parentNode.removeChild(toRemove);            
            if (storeInChrome)
                this.saveCheck(asgmtEl, false);
        }
    }
}

