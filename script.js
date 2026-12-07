(() => {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const accessibleMotion = document.getElementById('accessible-motion');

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

  const servicePanels = document.querySelector('#service-directions .service-directions-grid');
  if (servicePanels?.children.length > 1) {
    const panels = Array.from(servicePanels.children);
    const switcher = document.createElement('div');
    const tabList = document.createElement('div');
    const narrowServices = window.matchMedia('(max-width: 680px)');

    switcher.className = 'service-switcher';
    tabList.className = 'service-tablist';
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-labelledby', 'service-directions-title');
    servicePanels.setAttribute('role', 'presentation');

    const updateOrientation = () => {
      tabList.setAttribute('aria-orientation', narrowServices.matches ? 'horizontal' : 'vertical');
    };
    narrowServices.addEventListener('change', updateOrientation);
    updateOrientation();

    const tabs = panels.map((panel, index) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.id = 'service-tab-' + (index + 1);
      tab.className = 'service-tab';
      tab.textContent = panel.querySelector('h3').textContent;
      tab.tabIndex = -1;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', 'false');
      panel.id = 'service-panel-' + (index + 1);
      panel.inert = true;
      panel.tabIndex = 0;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      tab.setAttribute('aria-controls', panel.id);
      return tab;
    });

    let activeService = -1;
    const selectService = (index, animate = false) => {
      if (index === activeService) return;
      if (activeService >= 0) {
        tabs[activeService].setAttribute('aria-selected', 'false');
        tabs[activeService].tabIndex = -1;
        panels[activeService].inert = true;
        panels[activeService].removeAttribute('data-service-enter');
      }
      activeService = index;
      tabs[index].setAttribute('aria-selected', 'true');
      tabs[index].tabIndex = 0;
      panels[index].toggleAttribute('data-service-enter', animate);
      panels[index].inert = false;
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', event => selectService(index, event.detail > 0));
      tab.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const rowSize = narrowServices.matches ? 2 : 1;
        const destination = {
          ArrowUp: index - rowSize,
          ArrowDown: index + rowSize,
          ArrowLeft: index - 1,
          ArrowRight: index + 1,
          Home: 0,
          End: tabs.length - 1
        }[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        const next = (destination + tabs.length) % tabs.length;
        selectService(next);
        tabs[next].focus();
      });
    });

    tabList.append(...tabs);
    servicePanels.before(switcher);
    switcher.append(tabList, servicePanels);
    selectService(0);
  }

  document.querySelectorAll("[data-review-carousel]").forEach((carousel) => {
    const viewport = carousel.querySelector("[data-review-viewport]");
    const track = carousel.querySelector(".reviews-track");
    const slides = Array.from(carousel.querySelectorAll(".review-card"));
    const status = carousel.querySelector("[data-review-status]");
    if (!viewport || !track || !status || slides.length < 2) return;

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
    let rotationTimer;
    let inView = false;
    let pointerOver = false;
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

    const scheduleRotation = () => {
      window.clearTimeout(rotationTimer);
      if (!inView || document.hidden || prefersReducedMotion.matches || accessibleMotion?.checked ||
          pointerOver || carousel.contains(document.activeElement)) return;
      rotationTimer = window.setTimeout(() => {
        goTo(current + 1);
        scheduleRotation();
      }, 3000);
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
    const allowNativeScroll = () => {
      requestedPosition = null;
      scheduleRotation();
    };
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
    const updateFocus = () => {
      status.setAttribute('aria-live', carousel.contains(document.activeElement) ? 'polite' : 'off');
      scheduleRotation();
    };
    carousel.addEventListener('focusin', updateFocus);
    carousel.addEventListener('focusout', () => queueMicrotask(updateFocus));
    carousel.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') {
        pointerOver = true;
        scheduleRotation();
      }
    });
    carousel.addEventListener('pointerleave', () => {
      pointerOver = false;
      scheduleRotation();
    });
    accessibleMotion?.addEventListener('change', scheduleRotation);
    prefersReducedMotion.addEventListener('change', scheduleRotation);
    document.addEventListener('visibilitychange', scheduleRotation);
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      scheduleRotation();
    }).observe(viewport);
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
    ['organization-information', 'legal-documents', 'licenses', 'authorities', 'privacy'].forEach(id => {
      const dialog = document.getElementById(id);
      if (dialog) searchIndex.push({ title: searchText(dialog.querySelector('h2')), text: searchText(dialog), dialog: id });
    });
    let patientSearchIndex;
    const loadPatientTopics = () => {
      patientSearchIndex ??= fetch('legal.html').then(async (response) => {
        if (!response.ok) return [];
        const legalPage = new DOMParser().parseFromString(await response.text(), 'text/html');
        return Array.from(legalPage.querySelectorAll('#patient-information article[id]'), (entry) => ({
          title: searchText(entry.querySelector('h3')),
          text: searchText(entry),
          href: `legal.html#${entry.id}`
        }));
      }).catch(() => []);
      return patientSearchIndex;
    };
    searchInput.addEventListener('input', async () => {
      searchResults.replaceChildren();
      const query = searchInput.value;
      const words = normalizeSearch(query).split(' ').filter(Boolean);
      if (!words.length) { searchStatus.textContent = 'Поиск по разделам, услугам и документам сайта.'; return; }
      const patientTopics = await loadPatientTopics();
      if (searchInput.value !== query) return;
      searchResults.replaceChildren();
      const matches = [...searchIndex, ...patientTopics].filter(entry => words.every(word => normalizeSearch(entry.text).includes(word)));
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
          if (entry.href) window.location.assign(entry.href);
          else if (entry.dialog) openInformationDialog(entry.dialog, entry.section);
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
