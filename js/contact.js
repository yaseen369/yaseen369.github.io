// Contact form: opens the visitor's own email app or WhatsApp with the message ready.
// Nothing is sent from this page, so it needs no server or key.
(function () {
  const EMAIL = "yassin.freelance.eng@gmail.com";
  const WHATSAPP = "905488665458"; // international form, no + or spaces, as wa.me wants it
  const form = document.getElementById("contactForm");
  if (!form) return;
  const $ = (id) => document.getElementById(id);
  const via = () => (form.querySelector('input[name="via"]:checked')?.value === "whatsapp" ? "whatsapp" : "email");

  function contactUrl(how, name, text) {
    if (how === "whatsapp") {
      const hello = name ? `Hi Yaseen, this is ${name}.` : "Hi Yaseen,";
      return `https://wa.me/${WHATSAPP}?text=` + encodeURIComponent(`${hello}\n\n${text}`);
    }
    // encodeURIComponent, not URLSearchParams: mail apps don't read "+" as a space.
    const subject = name ? `Message from ${name} via your portfolio` : "Message via your portfolio";
    return `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text + (name ? `\n\n${name}` : ""))}`;
  }
  globalThis.portfolioContactUrl = contactUrl; // for tests

  // The Email and WhatsApp buttons above pick that choice in the form and move to it.
  document.querySelectorAll("a[data-via]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    const pick = form.querySelector(`input[name="via"][value="${a.dataset.via}"]`);
    if (pick) { pick.checked = true; form.dispatchEvent(new Event("change")); }
    form.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    $("cfText").focus({ preventScroll: true });
  }));

  form.addEventListener("change", () => { $("cfSend").textContent = via() === "whatsapp" ? "Open WhatsApp" : "Open email"; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("cfText").value.trim();
    $("cfErr").hidden = text.length >= 3;
    if (text.length < 3) { $("cfText").focus(); return; }
    const how = via();
    const url = contactUrl(how, $("cfName").value.trim(), text);
    if (how === "whatsapp") window.open(url, "_blank", "noopener");
    else window.location.href = url; // opens the mail app and leaves this page as it is
  });
})();
