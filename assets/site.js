/* GAP3D: scene selection, motion preferences, and citation copying. */
(function () {
  "use strict";
  var motion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var teaser = document.getElementById("pipeline-teaser");
  var video = document.getElementById("scene-video");
  var heightVideo = document.getElementById("height-video");
  var heightDetails = document.getElementById("height-details");
  var heightDirect = document.getElementById("height-download");
  function respectMotion() {
    if (!motion || !motion.matches) return;
    [teaser, video, heightVideo].forEach(function (item) {
      if (!item) return;
      item.autoplay = false;
      item.loop = false;
      item.pause();
    });
  }
  respectMotion();
  if (motion && motion.addEventListener) motion.addEventListener("change", respectMotion);

  var selector = document.getElementById("scene-select");
  var status = document.getElementById("scene-status");
  var direct = document.getElementById("scene-download");
  var scale = document.getElementById("scene-scale");
  var occupancyContext = document.getElementById("scene-occupancy-context");
  var scenes = [
    {id: "scene-0268", label: "scene-0268", verticalExaggeration: 3, occupiedVoxelContext: true},
    {id: "scene-0103", label: "scene-0103", verticalExaggeration: 3, occupiedVoxelContext: true}
  ];
  var selectedId = selector ? selector.value : "scene-0268";
  var currentUrl = video ? new URL(video.getAttribute("src"), document.baseURI).href : "";
  var resumeAfterLoad = false;
  function setStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }
  function updateHeightPlayer() {
    if (!heightVideo || !heightDetails || !heightDirect) return;
    var folder = "assets/scenes/" + selectedId + "/";
    var source = folder + selectedId + "-height-fields.mp4";
    heightDirect.href = source;
    heightVideo.pause();
    if (heightDetails.open) {
      heightVideo.poster = folder + selectedId + "-height-fields-poster.webp";
      heightVideo.preload = "metadata";
      heightVideo.src = source;
      heightVideo.setAttribute("aria-label", "Learned plane height fields for " + selectedId);
    } else {
      heightVideo.preload = "none";
      heightVideo.removeAttribute("src");
      heightVideo.removeAttribute("poster");
    }
    heightVideo.load();
  }
  function updateScale(scene) {
    if (occupancyContext) occupancyContext.hidden = !(scene && scene.occupiedVoxelContext === true);
    if (!scale) return;
    var value = scene && scene.verticalExaggeration;
    scale.hidden = !(typeof value === "number" && Number.isFinite(value) && value > 0);
    scale.textContent = scale.hidden ? "" : "Vertical aspect: " + value + "×.";
  }
  if (heightDetails) heightDetails.addEventListener("toggle", updateHeightPlayer);
  function selectScene(id) {
    if (!/^scene-\d{4}$/.test(id)) return;
    var scene = scenes.find(function (item) { return item.id === id; });
    var label = scene ? scene.label : id;
    selectedId = id;
    updateScale(scene);
    updateHeightPlayer();
    var folder = "assets/scenes/" + id + "/";
    resumeAfterLoad = !video.paused && !video.ended && !(motion && motion.matches);
    video.pause();
    video.poster = folder + id + "-poster.webp";
    video.src = folder + id + ".mp4";
    currentUrl = new URL(video.src, document.baseURI).href;
    video.setAttribute("aria-label", "GAP3D " + label + ": camera inputs, semantic occupancy, and adaptive planes");
    selector.value = id;
    direct.href = video.src;
    setStatus("Loading " + label + "…");
    video.load();
  }
  if (video && selector && status && direct) {
    video.addEventListener("loadedmetadata", function () {
      if (video.currentSrc !== currentUrl) return;
      setStatus("");
    });
    video.addEventListener("canplay", function () {
      if (video.currentSrc !== currentUrl || !resumeAfterLoad) return;
      resumeAfterLoad = false;
      video.play().catch(function () { /* Native controls remain available. */ });
    });
    video.addEventListener("error", function () {
      if (video.currentSrc !== currentUrl) return;
      setStatus("This video could not load. Try the Open video link below.");
    });
    selector.addEventListener("change", function () { selectScene(selector.value); });
    // The initial HTML remains usable when the registry cannot be fetched.
    fetch("assets/scenes/scenes.json", {cache: "no-cache"}).then(function (response) {
      if (!response.ok) throw new Error("Scene registry unavailable");
      return response.json();
    }).then(function (data) {
      var seen = new Set();
      scenes = (Array.isArray(data.scenes) ? data.scenes : []).filter(function (scene) {
        if (!scene || !/^scene-\d{4}$/.test(scene.id) || seen.has(scene.id)) return false;
        seen.add(scene.id);
        return true;
      }).map(function (scene) {
        return {
          id: scene.id,
          label: typeof scene.label === "string" && scene.label.trim() ? scene.label.trim() : scene.id,
          verticalExaggeration: scene.verticalExaggeration,
          occupiedVoxelContext: scene.occupiedVoxelContext === true
        };
      });
      if (!scenes.length) return;
      var selected = selector.value;
      selector.replaceChildren();
      scenes.forEach(function (scene) {
        var option = document.createElement("option");
        option.value = scene.id;
        option.textContent = scene.label;
        selector.appendChild(option);
      });
      if (scenes.some(function (scene) { return scene.id === selected; })) {
        selector.value = selected;
        updateScale(scenes.find(function (scene) { return scene.id === selected; }));
      } else selectScene(scenes[0].id);
    }).catch(function () { /* Keep the two supplied scenes available. */ });
  }

  var copy = document.getElementById("copy-bibtex");
  var citation = document.getElementById("citation");
  if (copy && citation) copy.addEventListener("click", function () {
    function selectCitation() {
      var range = document.createRange();
      range.selectNodeContents(citation);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = "Select & copy";
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { selectCitation(); return; }
    navigator.clipboard.writeText(citation.textContent).then(function () {
      copy.textContent = "Copied";
      setTimeout(function () { copy.textContent = "Copy BibTeX"; }, 1800);
    }).catch(selectCitation);
  });
}());
