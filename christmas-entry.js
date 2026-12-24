// Seasonal shortcut only; the Christmas scene and account logic are independent.
(() => {
  const expires = Date.parse("2027-01-02T05:00:00Z"); // Jan 2, 00:00 New York
  if (Date.now() >= expires) return;
  function mount() {
    if (document.getElementById("jnxChristmasEntry")) return true;
    const folia = document.querySelector("#home main .jnxFoliaLink");
    if (!folia || !folia.parentNode) return false;
    const style = document.createElement("style");
    style.id = "jnxChristmasEntryStyle";
    style.textContent = `
      .jnxSeasonalLinks {width:min(760px,100%); display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:6px 12px; margin:14px auto 0; flex-shrink:0}
      .jnxSeasonalLinks > .jnxFoliaLink {margin:0; min-width:0}
      #jnxChristmasEntry {display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:8px 12px; border:1px solid rgba(103,211,164,.65); border-radius:12px; color:#d7f9df; background:linear-gradient(115deg,rgba(35,93,73,.62),rgba(55,57,88,.64)); font:600 13px/1.4 system-ui,sans-serif; text-decoration:none; box-sizing:border-box; white-space:nowrap}
      #jnxChristmasEntry:hover,#jnxChristmasEntry:focus-visible {border-color:#e7d39b; color:white; background:rgba(42,115,84,.83)}
      html.jnxLight #jnxChristmasEntry {background:#e4f4e7;color:#155a3e;border-color:#70b390}
      @media(max-width:600px){.jnxSeasonalLinks {gap:4px 6px;margin-top:9px;flex-wrap:nowrap}.jnxSeasonalLinks > .jnxFoliaLink {font-size:11px;padding:5px;line-height:1.3;white-space:normal}#jnxChristmasEntry {padding:7px 9px;font-size:12px}}
    `;
    const wrapper=document.createElement("div");wrapper.className="jnxSeasonalLinks";
    const entry=document.createElement("a");entry.id="jnxChristmasEntry";entry.href="./christmas/?v=1.1";entry.textContent="🎄 圣诞夜庭院";entry.title="节日限定 · 雪夜庭院";entry.setAttribute("aria-label","打开圣诞夜庭院");
    document.head.appendChild(style);
    folia.parentNode.insertBefore(wrapper,folia);wrapper.append(entry,folia);
    // Revert the original footer layout after the holiday without touching the site.
    function expire() {if(Date.now()<expires)return;wrapper.parentNode?.insertBefore(folia,wrapper);wrapper.remove();style.remove();clearInterval(timer)}
    const timer=setInterval(expire,60000);return true;
  }
  if (!mount()) {
    const observer=new MutationObserver(()=>{if(mount())observer.disconnect()});
    observer.observe(document.documentElement,{childList:true,subtree:true});
    setTimeout(()=>observer.disconnect(),15000);
  }
})();