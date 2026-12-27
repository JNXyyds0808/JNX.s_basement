window.__jnxOpenCodeLab=()=>location.assign(Jnx.journey.link('code-lab.html'));
if(new URLSearchParams(location.search).get('tool')==='code'||/^#(code|code-lab|jnxcodelab|codelab)$/i.test(location.hash)){
  location.replace(Jnx.journey.replace('code-lab.html'));
}
