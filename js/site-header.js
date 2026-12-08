(() => {
 const root=document.querySelector("[data-shh-header-root]");
 if(!root)return;
 const fallback=root.querySelector("noscript");
 fetch("/includes/site-header.html",{credentials:"same-origin"})
  .then(r=>{if(!r.ok)throw new Error("Header component unavailable");return r.text()})
  .then(html=>{
   root.innerHTML=html;
   const header=root.querySelector("[data-shh-header]");
   if(!header)return;
   const menu=header.querySelector(".shh-menu-toggle");
   const nav=header.querySelector("#shh-primary-nav");
   const navPlaceholder=document.createComment("StudentHubHelp mobile nav position");
   nav.parentNode.insertBefore(navPlaceholder,nav);
   const close=()=>{header.classList.remove("shh-menu-open");nav.classList.remove("shh-mobile-nav-portal");if(navPlaceholder.parentNode)navPlaceholder.parentNode.insertBefore(nav,navPlaceholder);menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-label","Open navigation menu");document.body.classList.remove("shh-nav-lock")};
   const openMenu=()=>{header.classList.add("shh-menu-open");nav.classList.add("shh-mobile-nav-portal");document.body.appendChild(nav);menu.setAttribute("aria-expanded","true");menu.setAttribute("aria-label","Close navigation menu");document.body.classList.add("shh-nav-lock")};
   menu.addEventListener("click",()=>{if(menu.getAttribute("aria-expanded")==="true")close();else openMenu()});
   nav.querySelectorAll("a").forEach(a=>a.addEventListener("click",close));
   document.addEventListener("click",event=>{if(header.classList.contains("shh-menu-open")&&!header.contains(event.target)&&!nav.contains(event.target))close()});
   window.addEventListener("resize",()=>{if(window.innerWidth>900)close()},{passive:true});
   header.querySelectorAll(".shh-dropdown").forEach(d=>{
    d.addEventListener("toggle",()=>{if(d.open)header.querySelectorAll(".shh-dropdown").forEach(other=>{if(other!==d)other.open=false})});
    d.addEventListener("keydown",e=>{if(e.key==="Escape"){d.open=false;d.querySelector("summary").focus()}});
   });
   document.addEventListener("keydown",e=>{if(e.key==="Escape"){header.querySelectorAll(".shh-dropdown[open]").forEach(d=>d.open=false);close()}});
   const ownerLink=header.querySelector("[data-shh-auth-only]");
   try{const tokenKey=Object.keys(localStorage).find(k=>k.startsWith("sb-")&&k.endsWith("-auth-token"));if(ownerLink&&tokenKey){const token=JSON.parse(localStorage.getItem(tokenKey)||"{}");if(token.access_token)ownerLink.hidden=false}}catch{}
  })
  .catch(()=>{if(fallback)fallback.hidden=false});
})();
