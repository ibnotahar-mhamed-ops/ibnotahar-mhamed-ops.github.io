/* =========================================================
   PORTFOLIO — M'hamed IBNO TAHAR
   Interactivité de la topologie réseau
   ========================================================= */

// ---------- 1. RÉCUPÉRER LES ÉLÉMENTS DE LA PAGE ----------
const svg       = document.getElementById("links");
const core      = document.getElementById("core");
const nodes     = [...document.querySelectorAll(".node[data-target]")];
const consoleEl = document.getElementById("console");
const cursor    = consoleEl.querySelector(".cursor");
const overlay   = document.getElementById("overlay");
const panels    = document.querySelectorAll(".panel");
const clock     = document.getElementById("clock");
const ping      = document.getElementById("ping");

const SVG_NS = "http://www.w3.org/2000/svg";
// Respecte le réglage "réduire les animations" du système
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let busy = false;        // empêche de cliquer pendant qu'un paquet voyage
let openPanel = null;    // le panneau actuellement ouvert

// ---------- 2. OUTILS ----------
// Attendre X millisecondes (utilisé avec await)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? 0 : ms));

// Trouver le centre d'un élément, en coordonnées du SVG
function center(el) {
  const r = el.getBoundingClientRect();
  const s = svg.getBoundingClientRect();
  return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top };
}

// ---------- 3. LA CONSOLE (effet machine à écrire) ----------
let typingTimer;
function log(text) {
  clearInterval(typingTimer);
  const full = "> " + text;
  let i = 0;
  typingTimer = setInterval(() => {
    i++;
    consoleEl.textContent = full.slice(0, i);
    consoleEl.appendChild(cursor);            // remet le curseur clignotant à la fin
    if (i >= full.length) clearInterval(typingTimer);
  }, reduceMotion ? 0 : 18);
}

// ---------- 4. DESSINER LES CÂBLES ----------
function drawLinks() {
  svg.innerHTML = "";
  const c = center(core);
  nodes.forEach((node) => {
    const p = center(node);
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", c.x);
    line.setAttribute("y1", c.y);
    line.setAttribute("x2", p.x);
    line.setAttribute("y2", p.y);
    line.setAttribute("pathLength", "1");      // longueur "1" → animation de tracé simple en CSS
    line.classList.add("link");
    line.dataset.target = node.dataset.target;
    if (node.classList.contains("is-online"))   line.classList.add("is-drawn");
    if (node.classList.contains("is-selected")) line.classList.add("is-active");
    svg.appendChild(line);
  });
}

function linkOf(node) {
  return svg.querySelector(`.link[data-target="${node.dataset.target}"]`);
}

// ---------- 5. SÉQUENCE DE DÉMARRAGE ----------
async function boot() {
  drawLinks();
  log("Initialisation du réseau...");
  await wait(500);
  core.classList.add("is-online");

  for (const node of nodes) {                   // allume les nœuds un par un
    await wait(220);
    node.classList.add("is-online");
    linkOf(node).classList.add("is-drawn");
  }

  await wait(400);
  log("Réseau opérationnel — cliquez sur un nœud pour l'interroger");

  // Si l'adresse contient #projets (par ex.), on ouvre directement ce nœud
  const start = nodes.find((n) => "#" + n.dataset.target === location.hash);
  if (start) start.click();
}

// ---------- 6. ENVOYER UN PAQUET LE LONG DU CÂBLE ----------
function sendPacket(node) {
  return new Promise((resolve) => {
    const from = center(core);
    const to = center(node);
    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("r", "5");
    dot.classList.add("packet");
    svg.appendChild(dot);

    const duration = reduceMotion ? 1 : 650;
    const startTime = performance.now();

    function step(now) {
      const t = Math.min((now - startTime) / duration, 1);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // accélère puis ralentit
      dot.setAttribute("cx", from.x + (to.x - from.x) * e);
      dot.setAttribute("cy", from.y + (to.y - from.y) * e);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        dot.remove();
        resolve();
      }
    }
    requestAnimationFrame(step);
  });
}

// ---------- 7. OUVRIR / FERMER UN PANNEAU ----------
function openSection(id) {
  const panel = document.getElementById(id);
  if (!panel) return;
  openPanel = panel;
  panel.classList.add("is-open");
  overlay.classList.add("is-visible");
  panel.querySelector(".panel-close").focus();   // accessibilité clavier
  history.replaceState(null, "", "#" + id);      // l'adresse devient …/#projets
}

function closeSection() {
  if (!openPanel) return;
  const id = openPanel.id;
  openPanel.classList.remove("is-open");
  overlay.classList.remove("is-visible");
  openPanel = null;

  nodes.forEach((n) => n.classList.remove("is-selected"));
  svg.querySelectorAll(".link").forEach((l) => l.classList.remove("is-active"));
  document.querySelector(`.node[data-target="${id}"]`)?.focus();
  history.replaceState(null, "", location.pathname);
  log("Connexion fermée — en attente d'une requête");
}

// ---------- 8. CLIC SUR UN NŒUD ----------
nodes.forEach((node) => {
  node.addEventListener("click", async () => {
    if (busy) return;
    busy = true;

    const target = node.dataset.target;
    nodes.forEach((n) => n.classList.toggle("is-selected", n === node));
    svg.querySelectorAll(".link").forEach((l) =>
      l.classList.toggle("is-active", l.dataset.target === target)
    );

    log(`ping ${node.dataset.ip} → GET /${target}`);
    await sendPacket(node);
    log(`200 OK — /${target}`);
    openSection(target);

    busy = false;
  });
});

// Fermer : bouton ✕, clic sur le fond sombre, ou touche Échap
panels.forEach((p) => p.querySelector(".panel-close").addEventListener("click", closeSection));
overlay.addEventListener("click", closeSection);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSection();
});

// ---------- 9. BARRE D'ÉTAT : HORLOGE + PING ----------
function tick() {
  clock.textContent = new Date().toLocaleTimeString("fr-FR");
}
function updatePing() {
  ping.textContent = `ping ${Math.round(8 + Math.random() * 16)} ms`;
}
tick();
updatePing();
setInterval(tick, 1000);
setInterval(updatePing, 2000);

// ---------- 10. REDESSINER LES CÂBLES SI LA FENÊTRE CHANGE DE TAILLE ----------
window.addEventListener("resize", drawLinks);

// ---------- 11. C'EST PARTI ----------
// ---------- 12. SCHÉMAS D'ARCHITECTURE (afficher / masquer) ----------
document.querySelectorAll(".arch-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    const arch = btn.nextElementSibling;   // le <div class="arch"> juste après le bouton
    const willOpen = arch.hidden;
    arch.hidden = !willOpen;
    btn.setAttribute("aria-expanded", willOpen);
    btn.textContent = willOpen ? "▾ masquer l'architecture" : "▸ voir l'architecture";
  });
});
boot();