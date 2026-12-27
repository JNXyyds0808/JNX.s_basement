function openLegacyLab(){
  if (['#code-lab','#code','#codelab','#jnxcodelab'].includes(location.hash.toLowerCase()))
    location.replace(Jnx.journey.replace('code-lab.html'));
}
openLegacyLab();
addEventListener('hashchange',openLegacyLab);
