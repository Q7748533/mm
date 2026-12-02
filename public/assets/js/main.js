(function () {
  var nav = document.querySelector('.nav');

  function onScroll() {
    if (!nav) return;
    if (window.scrollY > 40) nav.classList.add('solid');
    else nav.classList.remove('solid');
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc a'));
  var targets = tocLinks.map(function (a) {
    return document.querySelector(a.getAttribute('href'));
  }).filter(Boolean);

  if (targets.length && 'IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        tocLinks.forEach(function (a) {
          a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id);
        });
      });
    }, { rootMargin: '-18% 0px -70% 0px' });
    targets.forEach(function (t) { spy.observe(t); });
  }

  var input = document.querySelector('[data-filter]');
  if (input) {
    var items = Array.prototype.slice.call(document.querySelectorAll('[data-name]'));
    var counter = document.querySelector('[data-count]');
    var empty = document.querySelector('[data-empty]');

    var apply = function () {
      var q = input.value.trim().toLowerCase();
      var shown = 0;
      items.forEach(function (el) {
        var hit = !q || el.getAttribute('data-name').toLowerCase().indexOf(q) !== -1;
        el.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      if (counter) counter.textContent = shown;
      if (empty) empty.style.display = shown ? 'none' : 'block';
    };

    var params = new URLSearchParams(window.location.search);
    if (params.get('q')) input.value = params.get('q');
    input.addEventListener('input', apply);
    apply();
  }

  var form = document.querySelector('[data-search-form]');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = form.querySelector('input').value.trim();
      window.location.href = (form.dataset.base || '') + 'taxonomy.html' + (v ? '?q=' + encodeURIComponent(v) : '');
    });
  }
})();
