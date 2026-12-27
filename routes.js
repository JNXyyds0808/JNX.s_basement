window.__jnxOpenCodeLab = () => location.assign(window.Jnx?.journey?.link('code-lab.html')||'code-lab.html');
    function openLegacyEntry() {
      const route = (new URLSearchParams(location.search).get('module') || location.hash.slice(1)).toLowerCase();
      if (['code', 'codelab', 'code-lab', 'jnxcodelab'].includes(route)) location.replace(window.Jnx?.journey?.replace('code-lab.html')||'code-lab.html');
      if (route === 'archive') location.replace('archive.html' + location.search);
    }
    openLegacyEntry();
    window.addEventListener('hashchange', openLegacyEntry);
