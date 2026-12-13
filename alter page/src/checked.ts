// Pure logic for which assignments are checked. No imports, no chrome/DOM, so `node test/checked.test.mjs` can run it directly.

export interface CheckedEntry {
    name: string;
    id?: string; //Schoology's id number for the assignment or event, e.g. '123456'. The same on the calendar, home and course pages. Absent in pre-id data
}
export interface Course {
    name: string;
    noSpacesName: string;
    checked: (string | CheckedEntry)[]; //plain strings are entries saved before ids existed
}

export function removeSpaces(input: string): string { //calendar and home page space course names differently: "Algebra II (H): ALGEBRA II H - G" vs "Algebra II (H) : ALGEBRA II H - G "
    return input.split(' ').join('');
}

//Last all-digit part of a link path: '/assignment/123456' and '/event/42/profile' give '123456' and '42'. A bare number is returned as is; null when there is none
export const idNumber=(pathOrId: string): string | null=>
    pathOrId.split('/').filter(part=>/^\d+$/.test(part)).pop() ?? null;

const toEntry=(e: string | CheckedEntry): CheckedEntry=>
    typeof e==='string' ? { name: e }
    : e.id===undefined ? e
    : { ...e, id: idNumber(e.id) ?? e.id }; //ids were briefly saved as the whole link path ('/assignment/123456')

//Both sides have an id → compare ids, so two same-named assignments in one course stay distinct. Otherwise fall back to the name (old entries, and items whose id could not be read, have no id).
const isSameAsgmt=(e: CheckedEntry, name: string, id: string | null): boolean=>
    e.id!==undefined && id!==null ? e.id===id : tidy(e.name)===tidy(name);

//Pages give one title with different spacing: the calendar the raw text ('Lab  3 '), the home page the text as displayed ('Lab 3')
const tidy=(name: string): string=>name.replace(/\s+/g, ' ').trim();

export const findCourse=(courses: Course[], courseName: string): Course | undefined=>
    courses.find(c=>removeSpaces(c.name)===removeSpaces(courseName));

export const isChecked=(courses: Course[], courseName: string, name: string, id: string | null): boolean=>
    (findCourse(courses, courseName)?.checked ?? []).some(e=>isSameAsgmt(toEntry(e), name, id));

export function addChecked(courses: Course[], courseName: string, name: string, id: string | null): Course[] {
    if (isChecked(courses, courseName, name, id))
        return courses;
    const entry: CheckedEntry=id===null ? { name } : { name, id };
    const course=findCourse(courses, courseName);
    if (!course)
        return [...courses, { name: courseName, noSpacesName: removeSpaces(courseName), checked: [entry] }];
    return courses.map(c=>c===course ? { ...c, checked: [...c.checked, entry] } : c);
}

export function removeChecked(courses: Course[], courseName: string, name: string, id: string | null): Course[] {
    const course=findCourse(courses, courseName);
    if (!course)
        return courses;
    return courses.map(c=>c===course ? { ...c, checked: c.checked.filter(e=>!isSameAsgmt(toEntry(e), name, id)) } : c);
}

//Assumes Schoology item links carry a numeric id in the path; a link without one (e.g. '#') gives null and the item falls back to name matching
export function asgmtIdFromHref(href: string | null | undefined): string | null {
    if (!href)
        return null;
    try {
        return idNumber(new URL(href, 'https://x.invalid').pathname);
    } catch {
        return null;
    }
}

//Validates untrusted backup-file contents. Accepts { courses: [...] } (this extension's export) or a bare array (a console copy of the old storage).
export function parseBackup(data: unknown): Course[] {
    const courses=Array.isArray(data) ? data : (data as { courses?: unknown } | null)?.courses;
    if (!Array.isArray(courses))
        throw new Error('No list of courses found in this file.');
    return courses.map((c, i)=>{
        const isEntry=(e: unknown)=>typeof e==='string'
            || (typeof e==='object' && e!==null && typeof (e as CheckedEntry).name==='string'
                && ((e as CheckedEntry).id===undefined || typeof (e as CheckedEntry).id==='string'));
        if (typeof c?.name!=='string' || !Array.isArray(c.checked) || !c.checked.every(isEntry))
            throw new Error(`Course #${i+1} is malformed.`);
        return { name: c.name, noSpacesName: removeSpaces(c.name), checked: c.checked.map(toEntry) };
    });
}

//Import merges, never replaces: everything already checked stays checked
export const mergeCourses=(into: Course[], from: Course[]): Course[]=>
    from.reduce((acc, course)=>course.checked.map(toEntry).reduce(
        (acc2, e)=>addChecked(acc2, course.name, e.name, e.id ?? null), acc), into);
