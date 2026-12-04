(() => {
  const link = document.querySelector("[data-back-to-top]");
  if (!link) return;

  const updateVisibility = () => {
    link.hidden = window.scrollY < 240;
  };

  updateVisibility();
  window.addEventListener("scroll", updateVisibility, { passive: true });
})();
