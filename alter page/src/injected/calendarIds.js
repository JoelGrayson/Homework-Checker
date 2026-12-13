// Runs in the page's own JavaScript (manifest "world": "MAIN"), unlike the rest of the extension.
// The drawn calendar has no ids in its HTML; they only exist in Schoology's FullCalendar, which a content script can't reach.
// This writes each drawn event's Schoology id onto its element as data-hw-id, where CalendarPage reads it. It changes nothing else.
(function () {
    if (!location.pathname.includes('calendar'))
        return;

    var tries=0;
    var timer=setInterval(function () { //the calendar is set up by Schoology some time after this script starts
        if (++tries>200) { //10 seconds: no calendar on this page
            clearInterval(timer);
            return;
        }
        var jq=window.jQuery;
        var calendar=jq && jq.fn && jq.fn.fullCalendar && jq('#fcalendar').data('fullCalendar');
        var options=calendar && calendar.options;
        if (!options)
            return;
        clearInterval(timer);

        var schoologysOwn=options.eventAfterRender; //FullCalendar calls this once for every event element it draws, including redraws
        options.eventAfterRender=function (event, element) {
            try {
                //For an assignment, content_id is the id in its /assignment/<id> link and `id` is only the calendar entry's id. For a plain event the two are the same
                var id=String(event.content_id || event.id || '');
                if (/^\d+$/.test(id))
                    jq(element).attr('data-hw-id', id);
            } catch (err) {} //never break Schoology's calendar
            if (schoologysOwn)
                return schoologysOwn.apply(this, arguments);
        };

        if (document.querySelector('.fc-event')) //events were drawn before the hook was in place, so draw them once more
            jq('#fcalendar').fullCalendar('rerenderEvents');
    }, 50);
})();
