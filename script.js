(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const navSections = Array.from(document.querySelectorAll('.clinic-nav a[href^="#"]'), (link) => ({
    link,
    section: document.getElementById(link.hash.slice(1))
  })).filter(({ section }) => section);

  if (navSections.length) {
    const home = navSections[0];
    let active = home;

    const updateCurrentSection = () => {
      const { scrollY, innerHeight } = window;
      const atPageEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const current = atPageEnd
        ? navSections.at(-1)
        : navSections.findLast(({ section }) => section.getBoundingClientRect().top <= 48) ?? home;

      if (current === active) return;
      active.link.removeAttribute('aria-current');
      current.link.setAttribute('aria-current', current === home ? 'page' : 'location');
      active = current;
    };

    updateCurrentSection();
    window.addEventListener('pageshow', updateCurrentSection);
    window.addEventListener('resize', updateCurrentSection);
    window.addEventListener('scroll', updateCurrentSection, { passive: true });
  }

  document.querySelectorAll("[data-review-carousel]").forEach((carousel) => {
    const viewport = carousel.querySelector("[data-review-viewport]");
    const track = carousel.querySelector(".reviews-track");
    const slides = Array.from(carousel.querySelectorAll(".review-card"));
    const previous = carousel.querySelector("[data-review-prev]");
    const next = carousel.querySelector("[data-review-next]");
    const status = carousel.querySelector("[data-review-status]");
    const controls = carousel.querySelector("[data-review-controls]");
    if (!viewport || !track || !previous || !next || !status || !controls || slides.length < 2) return;

    // Older open tabs can retain the previous controls while loading new assets.
    carousel.querySelector(".review-pagination")?.remove();
    status.classList.add("review-announcement");
    previous.disabled = false;
    next.disabled = false;

    // Visual bookends keep swipes and arrow navigation continuous across the loop.
    // They are never exposed as additional reviews to assistive technology.
    const makeBookend = (slide) => {
      const clone = slide.cloneNode(true);
      clone.removeAttribute("id");
      clone.removeAttribute("aria-labelledby");
      clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
      clone.dataset.reviewClone = "";
      clone.setAttribute("aria-hidden", "true");
      clone.inert = true;
      return clone;
    };
    track.prepend(makeBookend(slides[slides.length - 1]));
    track.append(makeBookend(slides[0]));

    let current = 0;
    let scrollTimer;
    let requestedPosition = null;
    const normalize = (index) => (index % slides.length + slides.length) % slides.length;
    const update = (index) => {
      current = normalize(index);
      slides.forEach((slide, slideIndex) => {
        const active = slideIndex === current;
        if (!active && slide.contains(document.activeElement)) viewport.focus({ preventScroll: true });
        slide.inert = !active;
        slide.setAttribute("aria-hidden", String(!active));
        slide.setAttribute("role", "group");
        slide.setAttribute("aria-roledescription", "слайд");
      });
      const message = slides[current].querySelector("h3")?.textContent || "Отзыв пациента";
      if (status.textContent !== message) status.textContent = message;
    };

    const goTo = (index) => {
      if (requestedPosition === 0 || requestedPosition === slides.length + 1) {
        viewport.scrollTo({ left: (current + 1) * viewport.clientWidth, behavior: "instant" });
      }
      update(index);
      requestedPosition = index < 0 ? 0 : index >= slides.length ? slides.length + 1 : index + 1;
      viewport.scrollTo({
        left: requestedPosition * viewport.clientWidth,
        behavior: prefersReducedMotion.matches ? "auto" : "smooth"
      });
    };

    const syncScroll = () => {
      if (!viewport.clientWidth) return;
      if (requestedPosition !== null && Math.abs(viewport.scrollLeft - requestedPosition * viewport.clientWidth) > 2) return;
      requestedPosition = null;
      const position = Math.round(viewport.scrollLeft / viewport.clientWidth);
      update(position - 1);
      if (position === 0 || position === slides.length + 1) {
        viewport.scrollTo({ left: (current + 1) * viewport.clientWidth, behavior: "instant" });
      }
    };
    previous.addEventListener("click", () => goTo(current - 1));
    next.addEventListener("click", () => goTo(current + 1));
    viewport.addEventListener("keydown", (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      goTo(target);
    });
    viewport.addEventListener("scroll", () => {
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(syncScroll, 120);
    }, { passive: true });
    viewport.addEventListener("scrollend", syncScroll);
    const allowNativeScroll = () => { requestedPosition = null; };
    viewport.addEventListener("pointerdown", allowNativeScroll, { passive: true });
    viewport.addEventListener("wheel", allowNativeScroll, { passive: true });
    let lastWidth = 0;
    new ResizeObserver(() => {
      const width = viewport.clientWidth;
      if (width === lastWidth) return;
      lastWidth = width;
      requestedPosition = null;
      viewport.scrollTo({ left: (current + 1) * width, behavior: "instant" });
    }).observe(viewport);
    controls.hidden = false;
    update(0);
    viewport.scrollTo({ left: viewport.clientWidth, behavior: "instant" });
  });

  const openInformationDialog = (id, sectionId) => {
    const dialog = document.getElementById(id);
    if (!(dialog instanceof HTMLDialogElement)) return;
    document.querySelectorAll('.information-dialog[open]').forEach((other) => { if (other !== dialog) other.close(); });
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    document.body.classList.add("dialog-open");
    if (id === "site-search") dialog.querySelector('input')?.focus({ preventScroll: true });
    if (sectionId) requestAnimationFrame(() => {
      const section = dialog.querySelector(`#${CSS.escape(sectionId)}`);
      if (!section) return;
      const heading = section.querySelector('h3');
      const top = section.getBoundingClientRect().top - dialog.getBoundingClientRect().top + dialog.scrollTop - dialog.querySelector('.dialog-header').offsetHeight - 20;
      dialog.scrollTo({ top: Math.max(0, top), behavior: "instant" });
      heading?.setAttribute('tabindex', '-1');
      heading?.focus({ preventScroll: true });
    });
  };

  document.querySelectorAll("[data-dialog-open]").forEach((button) => {
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', button.dataset.dialogOpen);
    button.addEventListener("click", () => openInformationDialog(button.dataset.dialogOpen, button.dataset.dialogSection));
  });

  document.querySelectorAll(".information-dialog").forEach((dialog) => {
    dialog.querySelector("[data-dialog-close]")?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
    dialog.addEventListener("close", () => document.body.classList.toggle("dialog-open", Boolean(document.querySelector('.information-dialog[open]'))));
  });

  document.querySelectorAll('[data-close-dialog-navigation]').forEach((link) => {
    link.addEventListener('click', () => document.querySelectorAll('.information-dialog[open]').forEach(dialog => dialog.close()));
  });

  const accessibleMode = document.getElementById('accessible-mode');
  const accessibleSize = document.getElementById('accessible-size');
  const accessibleTheme = document.getElementById('accessible-theme');
  const accessibleImages = document.getElementById('accessible-images');
  const accessibleMotion = document.getElementById('accessible-motion');
  const accessibilityKey = 'praktik-dent-accessibility';
  const applyAccessibility = (persist = true) => {
    const enabled = accessibleMode.checked;
    const size = ['18', '22', '26'].includes(accessibleSize.value) ? accessibleSize.value : '18';
    const theme = ['paper', 'dark', 'warm'].includes(accessibleTheme.value) ? accessibleTheme.value : 'paper';
    document.documentElement.classList.toggle('accessibility-mode', enabled);
    document.documentElement.classList.toggle('accessibility-hide-images', enabled && !accessibleImages.checked);
    document.documentElement.dataset.accessibleTheme = theme;
    document.documentElement.style.setProperty('--accessible-text', `${size}px`);
    if (persist) {
      try { localStorage.setItem(accessibilityKey, JSON.stringify({ enabled, size, theme, images: accessibleImages.checked, pausePhotos: accessibleMotion.checked })); } catch { /* Settings remain usable if storage is unavailable. */ }
    }
  };
  if (accessibleMode && accessibleSize && accessibleTheme && accessibleImages && accessibleMotion) {
    try {
      const saved = JSON.parse(localStorage.getItem(accessibilityKey) || 'null');
      if (saved && typeof saved === 'object') {
        accessibleMode.checked = saved.enabled === true;
        accessibleSize.value = ['18', '22', '26'].includes(saved.size) ? saved.size : '18';
        accessibleTheme.value = ['paper', 'dark', 'warm'].includes(saved.theme) ? saved.theme : 'paper';
        accessibleImages.checked = saved.images !== false;
        accessibleMotion.checked = saved.pausePhotos === true;
      }
    } catch { /* Invalid saved preferences do not prevent the site from opening. */ }
    applyAccessibility(false);
    [accessibleMode, accessibleSize, accessibleTheme, accessibleImages, accessibleMotion].forEach(control => control.addEventListener('change', () => applyAccessibility()));
    document.getElementById('accessible-reset')?.addEventListener('click', () => {
      accessibleMode.checked = false;
      accessibleSize.value = '18';
      accessibleTheme.value = 'paper';
      accessibleImages.checked = true;
      accessibleMotion.checked = false;
      accessibleMotion.dispatchEvent(new Event("change"));
      applyAccessibility(false);
      try { localStorage.removeItem(accessibilityKey); } catch { /* No storage is required. */ }
    });
  }

  const heroPhotos = document.querySelector("[data-clinic-photos]");
  if (heroPhotos) {
    const slides = Array.from(heroPhotos.querySelectorAll(".clinic-slide"));
    const hero = heroPhotos.closest(".clinic-hero");
    let activeSlide = 0;
    let rotationTimer;

    const scheduleRotation = () => {
      window.clearTimeout(rotationTimer);
      if (prefersReducedMotion.matches || accessibleMotion.checked || document.hidden ||
        document.documentElement.classList.contains("accessibility-hide-images") ||
        hero.contains(document.activeElement)) return;
      rotationTimer = window.setTimeout(rotatePhoto, 5000);
    };

    const rotatePhoto = () => {
      const next = (activeSlide + 1) % slides.length;
      if (slides[next].complete && slides[next].naturalWidth > 0) {
        slides[activeSlide].removeAttribute("data-active");
        slides[next].setAttribute("data-active", "");
        activeSlide = next;
      }
      scheduleRotation();
    };

    hero.addEventListener("focusin", scheduleRotation);
    hero.addEventListener("focusout", () => queueMicrotask(scheduleRotation));
    [accessibleMode, accessibleImages, accessibleMotion].forEach(control => control.addEventListener("change", scheduleRotation));
    prefersReducedMotion.addEventListener("change", scheduleRotation);
    document.addEventListener("visibilitychange", scheduleRotation);
    scheduleRotation();
  }

  const searchInput = document.getElementById('site-query');
  const searchResults = document.getElementById('search-results');
  const searchStatus = document.getElementById('search-status');
  const normalizeSearch = value => value.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').replace(/\s+/g, ' ').trim();
  const searchText = element => {
    const copy = element.cloneNode(true);
    copy.querySelectorAll('br').forEach(lineBreak => lineBreak.replaceWith(' '));
    copy.querySelectorAll('[data-review-clone]').forEach(clone => clone.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };
  if (searchInput && searchResults && searchStatus) {
    const searchIndex = [];
    document.querySelectorAll('main section[id], footer#contacts').forEach(section => {
      const heading = section.querySelector('h1, h2');
      searchIndex.push({ title: heading ? searchText(heading) : 'Контакты и режим работы', text: searchText(section), target: section.id });
    });
    document.querySelectorAll('#patient-information [data-search-topic]').forEach(section => {
      searchIndex.push({ title: searchText(section.querySelector('h3')), text: searchText(section), dialog: 'patient-information', section: section.id });
    });
    ['organization-information', 'legal-documents', 'licenses', 'authorities', 'privacy'].forEach(id => {
      const dialog = document.getElementById(id);
      if (dialog) searchIndex.push({ title: searchText(dialog.querySelector('h2')), text: searchText(dialog), dialog: id });
    });
    searchInput.addEventListener('input', () => {
      searchResults.replaceChildren();
      const words = normalizeSearch(searchInput.value).split(' ').filter(Boolean);
      if (!words.length) { searchStatus.textContent = 'Поиск по разделам, услугам и документам сайта.'; return; }
      const matches = searchIndex.filter(entry => words.every(word => normalizeSearch(entry.text).includes(word)));
      searchStatus.textContent = matches.length ? `Найдено разделов: ${matches.length}` : 'Ничего не найдено. Попробуйте другое слово.';
      matches.forEach(entry => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        const title = document.createElement('span');
        title.textContent = entry.title;
        const excerpt = document.createElement('p');
        const index = Math.max(0, normalizeSearch(entry.text).indexOf(words[0]) - 40);
        excerpt.textContent = `${index ? '…' : ''}${entry.text.slice(index, index + 200)}${entry.text.length > index + 200 ? '…' : ''}`;
        button.append(title, excerpt);
        button.addEventListener('click', () => {
          if (entry.dialog) openInformationDialog(entry.dialog, entry.section);
          else {
            document.getElementById('site-search').close();
            const target = document.getElementById(entry.target);
            target?.scrollIntoView({ behavior: 'auto', block: 'start' });
            target?.setAttribute('tabindex', '-1');
            target?.focus({ preventScroll: true });
            window.history.replaceState(null, '', `#${entry.target}`);
          }
        });
        item.append(button);
        searchResults.append(item);
      });
    });
  }

  document.querySelectorAll('a[href^="#"]:not([data-back-to-top])').forEach((link) => {
    link.addEventListener("click", (event) => {
      const href = link.getAttribute("href");
      if (!href || href === "#") {
        event.preventDefault();
        return;
      }

      const target = document.querySelector(href);
      if (!target) return;

      event.preventDefault();
      target.scrollIntoView({
        behavior: prefersReducedMotion.matches ? "auto" : "smooth",
        block: "start"
      });
      window.history.replaceState(null, "", href);
    });
  });

  if (window.location.hash === '#privacy') openInformationDialog('privacy');
  if (window.location.hash === '#licenses') openInformationDialog('licenses');
  if (window.location.hash === '#organization-information') openInformationDialog('organization-information');
})();
