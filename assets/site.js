/* GAP3D: scene gallery, motion preferences, and citation copying. */
(function () {
  "use strict";
  var motion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var teaser = document.getElementById("pipeline-teaser");
  var video = document.getElementById("scene-video");
  var previous = document.getElementById("scene-prev");
  var next = document.getElementById("scene-next");
  var picker = document.getElementById("scene-picker");
  var fallback = document.getElementById("scene-fallback");
  var label = document.getElementById("scene-label");
  var status = document.getElementById("scene-status");
  var direct = document.getElementById("scene-download");
  var scale = document.getElementById("scene-scale");
  var occupancyContext = document.getElementById("scene-occupancy-context");
  var heightNote = document.getElementById("scene-height-note");
  var heightLink = document.getElementById("scene-height-link");
  function respectMotion() {
    if (!motion || !motion.matches) return;
    [teaser, video].forEach(function (item) {
      if (!item) return;
      item.autoplay = false;
      item.loop = false;
      item.pause();
    });
  }
  respectMotion();
  if (motion && motion.addEventListener) motion.addEventListener("change", respectMotion);
  var scenes = ["scene-0016", "scene-0035", "scene-0103", "scene-0268", "scene-0553"].map(function (id) {
    return {id:id, label:id, verticalExaggeration:4.5, occupiedVoxelContext:true,
      contextSource:"gt", heightFieldsIncluded:true};
  });
  var selectedId = scenes[0].id;
  var currentUrl = video ? new URL(video.getAttribute("src"), document.baseURI).href : "";
  var resumeAfterLoad = false;
  function setStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }
  function buildPicker() {
    picker.textContent = "";
    scenes.forEach(function (scene) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "scene-choice";
      button.dataset.scene = scene.id;
      button.textContent = scene.label;
      button.setAttribute("aria-controls", "scene-video");
      button.addEventListener("click", function () {
        if (selectedId !== scene.id) selectScene(scene);
      });
      picker.appendChild(button);
    });
    picker.hidden = previous.hidden = next.hidden = scenes.length < 2;
  }
  function describeScene(scene) {
    var index = scenes.findIndex(function (s) { return s.id === scene.id; });
    label.textContent = scene.label + " · " + (index + 1) + " / " + scenes.length;
    Array.from(picker.children).forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.scene === scene.id));
    });
    var context = scene.contextSource || (scene.occupiedVoxelContext ? "prediction" : "none");
    occupancyContext.hidden = context === "none";
    occupancyContext.textContent = context === "gt"
      ? "Gray markers show ground-truth occupied geometry for visualization only."
      : context === "prediction" ? "Gray points show predicted occupied voxel centers." : "";
    var value = scene.verticalExaggeration;
    scale.hidden = !(typeof value === "number" && Number.isFinite(value) && value > 0);
    scale.textContent = scale.hidden ? "" : "Vertical aspect: " + value + "×.";
    heightNote.hidden = scene.heightFieldsIncluded !== false;
    if (!heightNote.hidden) {
      heightLink.href = "assets/scenes/" + scene.id + "/" + scene.id + "-height-fields.mp4";
    }
  }
  function selectScene(scene) {
    if (!scene) return;
    selectedId = scene.id;
    describeScene(scene);
    var folder = "assets/scenes/" + scene.id + "/";
    resumeAfterLoad = (resumeAfterLoad || (!video.paused && !video.ended)) && !(motion && motion.matches);
    video.pause();
    video.poster = folder + scene.id + "-poster.webp?v=gt-layer65";
    video.src = folder + scene.id + ".mp4?v=gt-layer65";
    currentUrl = new URL(video.src, document.baseURI).href;
    video.setAttribute("aria-label", "GAP3D " + scene.label + ": camera images, occupancy prediction, and adaptive planes" + (scene.heightFieldsIncluded ? " with per-plane height maps" : ""));
    direct.href = video.src;
    fallback.href = video.src;
    fallback.textContent = "Watch " + scene.label + ".";
    setStatus("Loading " + scene.label + "…");
    video.load();
  }
  function shift(delta) {
    var i = scenes.findIndex(function (s) { return s.id === selectedId; });
    selectScene(scenes[(i + delta + scenes.length) % scenes.length]);
  }
  if (video && previous && next && picker && fallback && label && status && direct && scale && occupancyContext && heightNote && heightLink) {
    buildPicker();
    describeScene(scenes[0]);
    previous.addEventListener("click", function () { shift(-1); });
    next.addEventListener("click", function () { shift(1); });
    video.addEventListener("loadedmetadata", function () {
      if (video.currentSrc === currentUrl) setStatus("");
    });
    video.addEventListener("canplay", function () {
      if (video.currentSrc !== currentUrl || !resumeAfterLoad) return;
      resumeAfterLoad = false;
      video.play().catch(function () {});
    });
    video.addEventListener("error", function () {
      if (video.currentSrc === currentUrl) setStatus("This video could not load. Try the Open video link below.");
    });
    fetch("assets/scenes/scenes.json", {cache:"no-cache"}).then(function (r) {
      if (!r.ok) throw new Error("Scene registry unavailable");
      return r.json();
    }).then(function (data) {
      var seen = new Set();
      var valid = (Array.isArray(data.scenes) ? data.scenes : []).filter(function (s) {
        if (!s || !/^scene-\d{4}$/.test(s.id) || seen.has(s.id)) return false;
        seen.add(s.id); return true;
      }).map(function(s) {
        return {id:s.id, label:typeof s.label==="string" && s.label.trim() ? s.label.trim() : s.id,
          verticalExaggeration:s.verticalExaggeration, occupiedVoxelContext:s.occupiedVoxelContext===true,
          contextSource:["gt","prediction","none"].indexOf(s.contextSource)>=0 ? s.contextSource : null,
          heightFieldsIncluded:typeof s.heightFieldsIncluded==="boolean" ? s.heightFieldsIncluded : null};
      });
      if (!valid.length) return;
      var focused = picker.contains(document.activeElement) ? document.activeElement.dataset.scene : null;
      scenes = valid.sort(function (a, b) { return a.id.localeCompare(b.id); });
      buildPicker();
      if (focused) {
        var choice = picker.querySelector('[data-scene="' + focused + '"]');
        if (choice) choice.focus();
      }
      var current = scenes.find(function (s) { return s.id === selectedId; });
      if (current) describeScene(current); else selectScene(scenes[0]);
    }).catch(function () {});
  }

  var copy = document.getElementById("copy-bibtex");
  var citation = document.getElementById("citation");
  var copyStatus = document.getElementById("copy-status");
  var resetCopyIcon;
  if (copy && citation && copyStatus) copy.addEventListener("click", function () {
    clearTimeout(resetCopyIcon);
    copy.classList.remove("is-copied");
    copyStatus.textContent = "";
    function selectCitation() {
      var range = document.createRange();
      range.selectNodeContents(citation);
      var selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copyStatus.classList.remove("visually-hidden");
      copyStatus.textContent = "Citation selected. Use your device’s Copy command.";
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) { selectCitation(); return; }
    navigator.clipboard.writeText(citation.textContent).then(function () {
      copy.classList.add("is-copied");
      copyStatus.classList.add("visually-hidden");
      copyStatus.textContent = "BibTeX copied.";
      resetCopyIcon = setTimeout(function () { copy.classList.remove("is-copied"); }, 1800);
    }).catch(selectCitation);
  });
}());
