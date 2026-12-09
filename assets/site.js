/* GAP3D project site: progressive enhancement for optional assets. */
(function(){
  "use strict";
  var teaser=document.getElementById("pipeline-teaser");
  if(teaser&&window.matchMedia){
    var motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    var respectMotion=function(){
      if(motion.matches){teaser.autoplay=false;teaser.pause();}
    };
    respectMotion();
    if(motion.addEventListener)motion.addEventListener("change",respectMotion);
  }
  document.querySelectorAll(".media-frame img[data-reveal]:not([data-scene-asset])").forEach(function(img){
    var fallback=img.parentElement.querySelector("[data-fallback]");
    var show=function(){if(img.naturalWidth){img.hidden=false;if(fallback)fallback.hidden=true;}};
    img.addEventListener("load",show);
    if(img.complete)show();
  });
  document.querySelectorAll("video[data-auto-video]:not([data-scene-video])").forEach(function(video){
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

  var gallery=document.getElementById("scene-gallery");
  if(gallery)initSceneGallery(gallery);

  function initSceneGallery(root){
    var selector=root.querySelector("[data-scene-select]");
    var controls=root.querySelector("[data-scene-controls]");
    var label=root.querySelector("[data-scene-label]");
    var video=root.querySelector("[data-scene-video]");
    var fallback=root.querySelector("[data-scene-fallback]");
    var sameFrame=root.querySelector("[data-scene-stills]");
    var images=Array.from(document.querySelectorAll("img[data-scene-asset]"));
    var revision=0;
    var scenes=[];
    function exists(path){
      return fetch(path,{method:"HEAD",cache:"no-cache"}).then(function(response){return response.ok;}).catch(function(){return false;});
    }
    function imageReady(path){
      return new Promise(function(resolve){
        var probe=new Image();
        probe.onload=function(){resolve(probe.naturalWidth>0);};
        probe.onerror=function(){resolve(false);};
        probe.src=path;
      });
    }
    function selectScene(scene){
      var current=++revision;
      var folder="assets/scenes/"+scene.id+"/";
      var source=folder+scene.id+".mp4";
      var expectedSource=new URL(source,document.baseURI).href;
      label.textContent=scene.label;
      label.hidden=false;
      selector.value=scene.id;
      sameFrame.hidden=true;
      video.pause();
      video.hidden=true;
      video.removeAttribute("src");
      video.removeAttribute("poster");
      video.load();
      fallback.hidden=false;
      fallback.querySelector("strong").textContent=scene.videoAvailable?"Loading scene visualization…":"Scene video will be added here.";
      video.setAttribute("aria-label","GAP3D occupancy, adaptive planes, and height fields for "+scene.label);
      video.onloadedmetadata=function(){
        if(current!==revision || video.currentSrc!==expectedSource)return;
        video.hidden=false;
        fallback.hidden=true;
      };
      video.onerror=function(){
        if(current!==revision || video.currentSrc!==expectedSource)return;
        video.hidden=true;
        fallback.hidden=false;
        fallback.querySelector("strong").textContent="Scene video is unavailable.";
      };
      if(scene.videoAvailable){
        video.src=source;
        video.load();
        imageReady(folder+scene.id+"-poster.webp").then(function(ready){
          if(current===revision && ready)video.poster=folder+scene.id+"-poster.webp";
        });
      }
      images.forEach(function(img){
        var placeholder=img.parentElement.querySelector("[data-fallback]");
        var card=img.closest("[data-scene-card]");
        var path=folder+img.getAttribute("data-scene-asset")+".webp";
        img.hidden=true;
        img.removeAttribute("src");
        if(placeholder)placeholder.hidden=false;
        if(card)card.hidden=true;
        imageReady(path).then(function(ready){
          if(current!==revision || !ready)return;
          img.src=path;
          img.alt=img.getAttribute("data-scene-description")+" — "+scene.label+".";
          img.hidden=false;
          if(placeholder)placeholder.hidden=true;
          if(card){card.hidden=false;sameFrame.hidden=false;}
        });
      });
    }
    fetch("assets/scenes/scenes.json",{cache:"no-cache"}).then(function(response){
      if(!response.ok)throw new Error("Scene registry unavailable");
      return response.json();
    }).then(function(data){
      var seen=new Set();
      var entries=Array.isArray(data.scenes)?data.scenes:[];
      return Promise.all(entries.filter(function(scene){
        if(!scene || !/^scene-\d{4}$/.test(scene.id) || seen.has(scene.id))return false;
        seen.add(scene.id);return true;
      }).map(function(scene){
        var folder="assets/scenes/"+scene.id+"/";
        return Promise.all([exists(folder+scene.id+".mp4"),exists(folder+"cameras.webp")]).then(function(available){
          return {id:scene.id,label:typeof scene.label==="string"&&scene.label.trim()?scene.label:scene.id,
            videoAvailable:available[0],available:available[0]||available[1]};
        });
      }));
    }).then(function(entries){
      scenes=entries.filter(function(scene){return scene.available;});
      if(!scenes.length)return;
      scenes.forEach(function(scene){
        var option=document.createElement("option");
        option.value=scene.id;option.textContent=scene.label;selector.appendChild(option);
      });
      controls.hidden=scenes.length<2;
      selector.addEventListener("change",function(){
        var scene=scenes.find(function(item){return item.id===selector.value;});
        if(scene)selectScene(scene);
      });
      selectScene(scenes[0]);
    }).catch(function(){/* The readable empty state remains visible. */});
  }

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
