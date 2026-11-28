/** Where the light mode choice is kept, and the few lines run before the page is drawn (the same rule as `lightMode` in shared). */
export const LIGHT_KEY = 'nbq.light';
export const LIGHT_SCRIPT = `try{var c=localStorage.getItem('${LIGHT_KEY}')||'auto',n=navigator.connection,s=!!n&&(n.saveData||/^(slow-2g|2g|3g)$/.test(n.effectiveType)),m=c==='on'?'chosen':(c!=='off'&&s)?'slow':'';if(m)document.documentElement.setAttribute('data-light',m)}catch(e){}`;
