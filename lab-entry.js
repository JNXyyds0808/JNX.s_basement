if(new URLSearchParams(location.search).get('tool')==='code'||/^#(code|code-lab|jnxcodelab|codelab)$/i.test(location.hash))
  window.addEventListener('DOMContentLoaded',()=>window.__jnxOpenCodeLab?.(),{once:true});
