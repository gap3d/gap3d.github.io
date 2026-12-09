/* GAP3D project site: progressive enhancement for optional assets. */
(function(){
  "use strict";
  document.querySelectorAll(".media-frame img[data-reveal]").forEach(function(img){
    var fallback=img.parentElement.querySelector("[data-fallback]");
    var show=function(){if(img.naturalWidth){img.hidden=false;if(fallback)fallback.hidden=true;}};
    img.addEventListener("load",show);
    if(img.complete)show();
  });
  document.querySelectorAll("video[data-auto-video]").forEach(function(video){
    var source=video.querySelector("source");
    var fallback=video.parentElement.querySelector("[data-fallback]");
    if(!source || !source.getAttribute("src"))return;
    fetch(source.getAttribute("src"),{method:"HEAD"}).then(function(response){
      if(!response.ok)return;
      video.hidden=false;
      if(fallback)fallback.hidden=true;
      video.load();
    }).catch(function(){});
    video.addEventListener("error",function(){video.hidden=true;if(fallback)fallback.hidden=false;});
  });
  var copy=document.getElementById("copy-bibtex");
  var citation=document.getElementById("citation");
  if(copy&&citation){
    copy.addEventListener("click",function(){
      var value=citation.textContent;
      var restore=function(){setTimeout(function(){copy.textContent="Copy BibTeX";},1800);};
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(value).then(function(){copy.textContent="Copied";restore();}).catch(function(){selectBibtex();});
      }else{selectBibtex();}
      function selectBibtex(){
        var range=document.createRange();range.selectNodeContents(citation);
        var selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        copy.textContent="Select & copy";
      }
    });
  }
})();
