window.__jnxOpenCodeLab=()=>location.assign('code-lab.html');
if(new URLSearchParams(location.search).get('tool')==='code'||/^#(code|code-lab|jnxcodelab|codelab)$/i.test(location.hash)){
  location.replace('code-lab.html');
}
