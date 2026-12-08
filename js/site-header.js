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
   const path=location.pathname.replace(/\/$/,"")||"/";
   const activePath=path==="/add-listing.html"?"/list-your-property.html":path;
   header.querySelectorAll(".shh-primary-nav a[href]").forEach(a=>{
    const target=new URL(a.href,location.origin).pathname.replace(/\/$/,"")||"/";
    if(target===activePath)a.setAttribute("aria-current","page");
   });
   const menu=header.querySelector(".shh-menu-toggle");
   const nav=header.querySelector("#shh-primary-nav");
   const close=()=>{header.classList.remove("shh-menu-open");menu.setAttribute("aria-expanded","false");menu.setAttribute("aria-label","Open navigation menu");document.body.classList.remove("shh-nav-lock")};
   menu.addEventListener("click",()=>{const open=menu.getAttribute("aria-expanded")!=="true";menu.setAttribute("aria-expanded",String(open));menu.setAttribute("aria-label",open?"Close navigation menu":"Open navigation menu");header.classList.toggle("shh-menu-open",open);document.body.classList.toggle("shh-nav-lock",open)});
   nav.querySelectorAll("a").forEach(a=>a.addEventListener("click",close));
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