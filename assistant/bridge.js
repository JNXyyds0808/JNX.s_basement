// The real workbench has no client-side role selectors or demo fallback.
if(window.PgnAuth)window.PgnDesk=Object.freeze({
 ready:window.PgnAuth.ready,
 call:window.PgnAuth.call,
 photo:window.PgnAuth.photo
});
