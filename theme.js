'use strict';
{
  const storageKey='aslabel360-v1-theme',root=document.documentElement;
  let dark=false;
  try {dark=localStorage.getItem(storageKey)==='dark'} catch {}
  function paint(){
    root.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]').content=dark?'#273343':'#dfeafa';
    const button=document.getElementById('toggleTheme');
    if(!button)return;
    button.querySelector('span').textContent=button.title=dark?'Tema claro':'Tema oscuro';
    button.setAttribute('aria-label',button.title);
    document.getElementById('useDark').checked=dark;
  }
  function change(){
    dark=!dark;paint();
    try {localStorage.setItem(storageKey,root.dataset.theme)} catch {}
  }
  paint();
  document.addEventListener('DOMContentLoaded',()=>{
    paint();
    document.getElementById('toggleTheme').addEventListener('click',change);
    document.getElementById('useDark').addEventListener('change',change);
  });
}
