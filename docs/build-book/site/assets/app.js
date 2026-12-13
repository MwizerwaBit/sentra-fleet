// Figure tabs (Real view / Schematic)
document.querySelectorAll('figure.fig').forEach(function (fig) {
  var btns = fig.querySelectorAll('.tabs button');
  var views = fig.querySelectorAll('.view');
  btns.forEach(function (b, i) {
    b.addEventListener('click', function () {
      btns.forEach(function (x) { x.classList.remove('on'); });
      views.forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on'); views[i].classList.add('on');
    });
  });
});

// Step "Done" checkboxes, remembered in this browser if storage is available
(function () {
  var store = null;
  try { store = window.localStorage; store.setItem('_t', '1'); store.removeItem('_t'); } catch (e) { store = null; }
  var page = document.body.getAttribute('data-page') || 'p';
  var boxes = document.querySelectorAll('.step input[type=checkbox]');
  var bar = document.querySelector('.progress i');
  function update() {
    var n = 0;
    boxes.forEach(function (b) {
      var s = b.closest('.step');
      if (b.checked) { n++; s.classList.add('is-done'); } else { s.classList.remove('is-done'); }
    });
    if (bar && boxes.length) bar.style.width = Math.round(100 * n / boxes.length) + '%';
  }
  boxes.forEach(function (b) {
    var key = 'randa-b:' + page + ':' + b.id;
    try { if (store && store.getItem(key) === '1') b.checked = true; } catch (e) {}
    b.addEventListener('change', function () {
      try { if (store) store.setItem(key, b.checked ? '1' : '0'); } catch (e) {}
      update();
    });
  });
  update();
})();
