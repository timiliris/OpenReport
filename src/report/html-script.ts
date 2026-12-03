export const SCRIPT = `
(function() {
  'use strict';

  /* ── Theme Toggle ─────────────────────────────────────── */
  window.toggleTheme = function() {
    document.body.classList.toggle('light-theme');
    var isLight = document.body.classList.contains('light-theme');
    localStorage.setItem('openreport-theme', isLight ? 'light' : 'dark');
  };

  // Restore saved theme
  if (localStorage.getItem('openreport-theme') === 'light') {
    document.body.classList.add('light-theme');
  }

  /* ── Active TOC Highlighting ──────────────────────────── */
  var tocLinks = document.querySelectorAll('.toc a');
  var sections = [];
  tocLinks.forEach(function(link) {
    var id = link.getAttribute('href').slice(1);
    var el = document.getElementById(id);
    if (el) sections.push({ el: el, link: link });
  });

  // Use IntersectionObserver for performant scroll tracking
  var currentActive = null;
  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        if (currentActive) currentActive.classList.remove('active');
        var match = sections.find(function(s) { return s.el === entry.target; });
        if (match) {
          match.link.classList.add('active');
          currentActive = match.link;
        }
      }
    });
  }, { rootMargin: '-10% 0px -75% 0px' });

  sections.forEach(function(s) { observer.observe(s.el); });

  /* ── Smooth Scroll Offset ────────────────────────────── */
  tocLinks.forEach(function(a) {
    a.addEventListener('click', function(e) {
      e.preventDefault();
      var id = this.getAttribute('href').slice(1);
      var target = document.getElementById(id);
      if (target) {
        var y = target.getBoundingClientRect().top + window.pageYOffset - 24;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
      // Close mobile sidebar
      document.getElementById('sidebar').classList.remove('open');
    });
  });

  /* ── Print Handling ──────────────────────────────────── */
  window.addEventListener('beforeprint', function() {
    document.querySelectorAll('details').forEach(function(d) { d.open = true; });
  });

  /* ── Keyboard Navigation ─────────────────────────────── */
  document.addEventListener('keydown', function(e) {
    // Escape closes mobile sidebar
    if (e.key === 'Escape') {
      document.getElementById('sidebar').classList.remove('open');
    }
    // 't' toggles theme (when not in input)
    if (e.key === 't' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var tag = document.activeElement.tagName.toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
        window.toggleTheme();
      }
    }
  });

  /* ── Toggle Checklist Items ─────────────────────────── */
  window.toggleCheck = function(li) {
    var cb = li.querySelector('.checkbox');
    if (!cb) return;
    var isChecked = li.classList.toggle('checked');
    if (isChecked) {
      cb.classList.add('checkbox-checked');
      cb.innerHTML = '&#10003;';
    } else {
      cb.classList.remove('checkbox-checked');
      cb.innerHTML = '';
    }
  };

  /* ── Copy Todo Markdown ─────────────────────────────── */
  window.copyTodo = function() {
    var tpl = document.getElementById('todo-raw');
    if (!tpl) return;
    var text = tpl.innerHTML
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    navigator.clipboard.writeText(text).then(function() {
      var btn = document.querySelector('.todo-copy-btn');
      if (btn) {
        var orig = btn.innerHTML;
        btn.textContent = 'Copied!';
        setTimeout(function() { btn.innerHTML = orig; }, 2000);
      }
    });
  };

  /* ── Close sidebar on outside click (mobile) ─────────── */
  document.addEventListener('click', function(e) {
    var sidebar = document.getElementById('sidebar');
    var toggle = document.querySelector('.menu-toggle');
    if (sidebar.classList.contains('open') &&
        !sidebar.contains(e.target) &&
        !toggle.contains(e.target)) {
      sidebar.classList.remove('open');
    }
  });

})();
`;

export function getScript(): string {
  return SCRIPT;
}
