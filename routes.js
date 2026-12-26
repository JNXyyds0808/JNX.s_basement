window.__jnxOpenCodeLab = () => location.assign('ai/#code-lab');
    function openLegacyEntry() {
      const route = (new URLSearchParams(location.search).get('module') || location.hash.slice(1)).toLowerCase();
      if (['code', 'codelab', 'code-lab', 'jnxcodelab'].includes(route)) location.replace('ai/#code-lab');
      if (route === 'archive') location.replace('archive.html' + location.search);
    }
    openLegacyEntry();
    window.addEventListener('hashchange', openLegacyEntry);
