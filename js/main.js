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

// Langue de la page : <html lang="fr"> ou <html lang="en">
const EN = document.documentElement.lang === "en";
const tr = (fr, en) => (EN ? en : fr);    // choisit le texte selon la langue

let busy = false;        // empêche de cliquer pendant qu'un paquet voyage
let openPanel = null;    // le panneau actuellement ouvert

// ---------- 2. OUTILS ----------
// Nom affiché d'un nœud (ex. "projets" en français, "projects" en anglais)
const nameOf = (node) => node.querySelector(".node-sub").textContent.trim().replace(/^\//, "");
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
function log(text, instant = false) {
  clearInterval(typingTimer);
  const full = "> " + text;
  if (instant || reduceMotion) {             // affichage immédiat (lignes du scan)
    consoleEl.textContent = full;
    consoleEl.appendChild(cursor);
    return;
  }
  let i = 0;
  typingTimer = setInterval(() => {
    i++;
    consoleEl.textContent = full.slice(0, i);
    consoleEl.appendChild(cursor);
    if (i >= full.length) clearInterval(typingTimer);
  }, 18);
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

// ---------- 5. SÉQUENCE DE DÉMARRAGE : SCAN NMAP ----------
async function boot() {
  drawLinks();
  log(tr("nmap -sn 10.0.0.0/24 — démarrage du scan…", "nmap -sn 10.0.0.0/24 — starting scan…"));
  await wait(900);
  core.classList.add("is-online");

  // Les nœuds sont classés du plus proche au plus éloigné du routeur central
  const c = center(core);
  const targets = nodes
    .map((node) => {
      const p = center(node);
      return { node, dist: Math.hypot(p.x - c.x, p.y - c.y) };
    })
    .sort((a, b) => a.dist - b.dist);

  // Une onde circulaire part du routeur : chaque nœud s'allume quand elle l'atteint
  const wave = document.createElementNS(SVG_NS, "circle");
  wave.setAttribute("cx", c.x);
  wave.setAttribute("cy", c.y);
  wave.classList.add("scan-wave");
  svg.appendChild(wave);

  const maxR = targets[targets.length - 1].dist + 60;
  const duration = reduceMotion ? 1 : 2000;
  const start = performance.now();
  let found = 0;

  await new Promise((resolve) => {
    function step(now) {
      const t = Math.min(Math.max((now - start) / duration, 0), 1);
      const r = Math.max(0, maxR * t);
      wave.setAttribute("r", r);
      wave.style.opacity = 1 - t;

      while (found < targets.length && targets[found].dist <= r) {
        const { node } = targets[found];
        node.classList.add("is-online");
        linkOf(node).classList.add("is-drawn");
        log(`${tr("Hôte découvert", "Host discovered")} : ${node.dataset.ip} (${nameOf(node)}) — up`, true);
        found++;
      }

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        wave.remove();
        resolve();
      }
    }
    requestAnimationFrame(step);
  });

  await wait(400);
  log(tr(`Scan terminé : ${nodes.length + 1} hôtes actifs — cliquez sur un nœud ou ouvrez le >_ terminal`,
          `Scan complete: ${nodes.length + 1} hosts up — click a node or open the >_ terminal`));

  // Si l'adresse contient #projets (par ex.), on ouvre directement ce nœud
  const startNode = nodes.find((n) => "#" + n.dataset.target === location.hash);
  if (startNode) startNode.click();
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
  log(tr("Connexion fermée — en attente d'une requête", "Connection closed — waiting for a request"));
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

    log(`ping ${node.dataset.ip} → GET /${nameOf(node)}`);
    await sendPacket(node);
    log(`200 OK — /${nameOf(node)}`);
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
  clock.textContent = new Date().toLocaleTimeString(tr("fr-FR", "en-GB"));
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

// ---------- 12. SCHÉMAS D'ARCHITECTURE (afficher / masquer) ----------
document.querySelectorAll(".arch-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    const arch = btn.nextElementSibling;   // le <div class="arch"> juste après le bouton
    const willOpen = arch.hidden;
    arch.hidden = !willOpen;
    btn.setAttribute("aria-expanded", willOpen);
    btn.textContent = willOpen
      ? tr("▾ masquer l'architecture", "▾ hide architecture")
      : tr("▸ voir l'architecture", "▸ show architecture");
  });
});
// ---------- 13. TERMINAL INTERACTIF ----------
const term       = document.getElementById("terminal");
const termBody   = document.getElementById("term-body");
const termOutput = document.getElementById("term-output");
const termForm   = document.getElementById("term-form");
const termInput  = document.getElementById("term-input");
const termApp    = document.getElementById("term-app");      // l'icône qui ouvre le terminal
const PROMPT     = tr("visiteur", "visitor") + "@net-mhamed:~$";

const cmdHistory = [];   // (pas « history » : ce nom cacherait window.history)
let historyIndex = 0;

// Noms acceptés pour chaque section : "projets", "projects", "cv.pdf"…
const aliases = {};
nodes.forEach((n) => {
  aliases[n.dataset.target] = n.dataset.target;
  aliases[nameOf(n).toLowerCase()] = n.dataset.target;
});
// Les noms anglais marchent aussi sur la version française (et inversement)
Object.assign(aliases, { profile: "profil", skills: "competences", projects: "projets", journey: "parcours", resume: "cv" });

// Protège l'affichage contre le HTML tapé par le visiteur
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// "Compétences/" → "competences"
const clean = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^\/+|\/+$/g, "");
const resolve = (arg) => aliases[arg];   // "projects" → "projets"

function print(html, cls = "") {
  const line = document.createElement("div");
  line.className = "t-line " + cls;
  line.innerHTML = html;
  termOutput.appendChild(line);
  termBody.scrollTop = termBody.scrollHeight;
}

// Les projets sont lus directement dans le HTML : une seule source de vérité
function getServers() {
  return [...document.querySelectorAll(".server")].map((s) => ({
    name:  s.querySelector(".server-name").textContent.trim(),
    title: s.querySelector("h3").textContent.trim(),
    meta:  s.querySelector(".meta").textContent.trim(),
    desc:  s.querySelector(".meta + p").textContent.trim(),
    tags:  [...s.querySelectorAll(".tags li")].map((li) => li.textContent.trim()),
  }));
}

// ----- Les commandes -----
const commands = {
  help() {
    const projects = tr("projets", "projects");
    const list = [
      ["whoami", tr("qui suis-je ?", "who am I?")],
      [`ls [${projects}]`, tr("lister les sections (ou les projets)", "list sections (or projects)")],
      ["open <section>", tr(`ouvrir une section (ex. open ${projects})`, `open a section (e.g. open ${projects})`)],
      [tr("cat <projet>", "cat <project>"), tr("détails d'un projet (ex. cat srv-proxy-cas)", "project details (e.g. cat srv-proxy-cas)")],
      ["ping <section>", tr("tester la connexion à un nœud", "test the connection to a node")],
      ["skills", tr("compétences techniques", "technical skills")],
      [tr("cours", "courses"), tr("ce que j'apprends en ce moment", "what I'm learning right now")],
      ["contact", tr("me contacter", "get in touch")],
      ["cv", tr("télécharger mon CV", "download my resume")],
      ["nmap", tr("scanner le réseau", "scan the network")],
      ["uptime", tr("depuis quand je suis « en ligne »", "how long I've been \"online\"")],
      ["history · date · clear · exit", tr("outils du terminal", "terminal tools")],
    ];
    print(tr("Commandes disponibles :", "Available commands:"), "t-muted");
    list.forEach(([c, d]) => print(`<span class="t-cmd">${esc(c.padEnd(30, " "))}</span>${d}`));
    print(tr("Astuces : <kbd>Tab</kbd> complète, <kbd>↑</kbd> <kbd>↓</kbd> parcourent l'historique.",
             "Tips: <kbd>Tab</kbd> completes, <kbd>↑</kbd> <kbd>↓</kbd> browse history."), "t-muted");
    print(tr("Raccourcis : touches <kbd>1</kbd> à <kbd>6</kbd> (sections), <kbd>T</kbd> (terminal), <kbd>Échap</kbd> (fermer).",
             "Shortcuts: keys <kbd>1</kbd> to <kbd>6</kbd> (sections), <kbd>T</kbd> (terminal), <kbd>Esc</kbd> (close)."), "t-muted");
  },

  whoami() {
    print(document.querySelector("#core .node-label").textContent, "t-ok");
    print(document.querySelector("#profil .lead").textContent);
    document.querySelectorAll("#profil .facts li").forEach((li) => {
      const label = li.querySelector("span").textContent;
      const value = li.textContent.replace(label, "").trim();
      print(`<span class="t-muted">${label.padEnd(14, " ")}</span>${value}`);
    });
  },

  ls(arg) {
    if (resolve(arg) === "projets") {
      getServers().forEach((s) => print(`<span class="t-ok">●</span> ${s.name.padEnd(20, " ")}<span class="t-muted">${s.title}</span>`));
      return;
    }
    print(nodes.map((n) => (n.dataset.target === "cv" ? nameOf(n) : `<span class="t-dir">${nameOf(n)}/</span>`)).join("   "));
  },

  open(arg) {
    const target = resolve(arg);
    if (!target) {
      print(`open : ${tr("section introuvable", "no such section")} : ${esc(arg || tr("(vide)", "(empty)"))}. ${tr("Essayez", "Try")} : ${nodes.map(nameOf).join(", ")}`, "t-err");
      return;
    }
    const node = nodes.find((n) => n.dataset.target === target);
    print(`${tr("Connexion à", "Connecting to")} /${nameOf(node)}…`, "t-ok");
    setTimeout(() => {
      closeTerminal();
      node.click();   // relance le paquet + le panneau
    }, 400);
  },

  cat(arg) {
    const s = getServers().find((x) => x.name === arg);
    if (!s) {
      print(`cat : ${esc(arg || tr("(vide)", "(empty)"))} : ${tr("fichier introuvable", "no such file")}. ${tr("Tapez", "Type")} <span class="t-cmd">ls ${tr("projets", "projects")}</span>.`, "t-err");
      return;
    }
    print(s.title, "t-ok");
    print(s.meta, "t-muted");
    print(s.desc);
    print(`<span class="t-muted">stack :</span> ${s.tags.join(" · ")}`);
  },

  async ping(arg) {
    const node = nodes.find((n) => n.dataset.target === resolve(arg));
    if (!node) {
      print(`ping : ${tr("hôte inconnu", "unknown host")} : ${esc(arg || tr("(vide)", "(empty)"))}`, "t-err");
      return;
    }
    const ip = node.dataset.ip;
    const host = nameOf(node);
    print(`PING ${host} (${ip}) 56 ${tr("octets de données", "data bytes")}.`);
    const times = [];
    for (let i = 1; i <= 4; i++) {
      await wait(350);
      const t = (6 + Math.random() * 14).toFixed(1);
      times.push(+t);
      print(tr(`64 octets de ${ip} : icmp_seq=${i} ttl=64 temps=${t} ms`, `64 bytes from ${ip}: icmp_seq=${i} ttl=64 time=${t} ms`));
    }
    const avg = (times.reduce((a, b) => a + b, 0) / times.length).toFixed(1);
    print(tr(`--- ${host} : 4 paquets transmis, 4 reçus, 0 % de perte, moyenne ${avg} ms`,
             `--- ${host}: 4 packets transmitted, 4 received, 0% packet loss, avg ${avg} ms`), "t-ok");
  },

  skills() {
    document.querySelectorAll("#competences .skill-group").forEach((g) => {
      const tags = [...g.querySelectorAll(".tags li")].map((li) => li.textContent.trim());
      if (tags.length) print(`<span class="t-cmd">${g.querySelector("h3").textContent.padEnd(26, " ")}</span>${tags.join(", ")}`);
    });
  },

  contact() {
    document.querySelectorAll("#contact .contact-list li").forEach((li) => {
      const label = li.querySelector("span").textContent;
      const link = li.querySelector("a");
      const value = link ? `<a href="${link.href}" target="_blank" rel="noopener">${link.textContent}</a>` : li.lastChild.textContent.trim();
      print(`<span class="t-muted">${label.padEnd(14, " ")}</span>${value}`);
    });
  },

  cv() {
    print(tr("Téléchargement de cv.pdf…", "Downloading cv.pdf…"), "t-ok");
    const a = document.createElement("a");
    a.href = document.querySelector(".status-cv").getAttribute("href");   // même lien que la barre d'état
    a.download = "cv.pdf";
    a.click();
  },

  history() { cmdHistory.forEach((h, i) => print(`${String(i + 1).padStart(3, " ")}  ${esc(h)}`)); },
  date()    { print(new Date().toLocaleString(tr("fr-FR", "en-GB"), { dateStyle: "full", timeStyle: "medium" })); },
  clear()   { termOutput.innerHTML = ""; },
  exit()    { closeTerminal(); },
  sudo()    {
    print(tr("Permission refusée : visiteur n'est pas dans le fichier sudoers. Cet incident sera signalé. 😄",
             "Permission denied: visitor is not in the sudoers file. This incident will be reported. 😄"), "t-warn");
  },

  // Ce que j'apprends en ce moment (lu dans la section « En cours » du panneau Parcours)
  cours() {
    const title = document.querySelector(".transit-title");
    if (title) print(title.textContent.trim(), "t-ok");
    document.querySelectorAll(".transit-list li").forEach((li) => {
      print(`<span class="t-warn">${li.querySelector(".pkt").textContent}</span>  ${li.querySelector(".transit-name").textContent}  <span class="t-muted">[${tr("en transit", "in transit")}]</span>`);
    });
  },
};
// Synonymes
commands.cd = commands.open;
commands.courses = commands.cours;
commands["?"] = commands.help;

async function run(raw) {
  print(`<span class="t-prompt">${PROMPT}</span> ${esc(raw)}`);
  if (!raw) return;
  cmdHistory.push(raw);
  historyIndex = cmdHistory.length;

  const [cmd, ...rest] = raw.trim().split(/\s+/);
  const fn = commands[clean(cmd)];
  if (!fn) {
    print(`${esc(cmd)} : ${tr("commande introuvable", "command not found")}. ${tr("Tapez", "Type")} <span class="t-cmd">help</span>.`, "t-err");
    return;
  }
  termInput.disabled = true;           // pendant un ping, on attend la fin
  await fn(clean(rest.join(" ")));
  termInput.disabled = false;
  termInput.focus();
}

termForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = termInput.value.trim();
  termInput.value = "";
  run(value);
});

// Historique (↑ ↓) et complétion (Tab)
termInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowUp" && historyIndex > 0) {
    historyIndex--;
    termInput.value = cmdHistory[historyIndex];
    e.preventDefault();
  } else if (e.key === "ArrowDown") {
    historyIndex = Math.min(historyIndex + 1, cmdHistory.length);
    termInput.value = cmdHistory[historyIndex] || "";
    e.preventDefault();
  } else if (e.key === "Tab") {
    e.preventDefault();
    const parts = termInput.value.split(" ");
    const last = parts.pop();
    const pool = parts.length === 0
      ? Object.keys(commands)
      : [...Object.keys(aliases), ...getServers().map((s) => s.name)];
    const matches = pool.filter((w) => w.startsWith(clean(last)));
    if (matches.length === 1) termInput.value = [...parts, matches[0]].join(" ") + " ";
    else if (matches.length > 1) print(matches.join("   "), "t-muted");
  }
});

// Ouvrir / fermer
function openTerminal() {
  if (openPanel) closeSection();
  term.classList.add("is-open");
  termApp.classList.add("is-running");     // petit point sous l'icône, comme dans un dock
  termApp.setAttribute("aria-expanded", "true");
  if (!term.dataset.ready) {
    print("NET-MHAMED shell v1.0", "t-ok");
    print(tr(`Bienvenue ! Tapez <span class="t-cmd">help</span> pour voir les commandes.`,
             `Welcome! Type <span class="t-cmd">help</span> to see the commands.`), "t-muted");
    term.dataset.ready = "1";
  }
  setTimeout(() => termInput.focus(), 50);
}
function closeTerminal() {
  termInput.blur();                       // rend le clavier aux raccourcis (1 à 6, T)
  term.classList.remove("is-open");
  termApp.classList.remove("is-running");
  termApp.setAttribute("aria-expanded", "false");
}

// L'icône d'application : petite animation de lancement, puis ouverture
termApp.addEventListener("click", () => {
  if (term.classList.contains("is-open")) return closeTerminal();
  termApp.classList.add("is-launching");
  setTimeout(() => {
    termApp.classList.remove("is-launching");
    openTerminal();
  }, reduceMotion ? 0 : 450);
});
document.getElementById("term-close").addEventListener("click", closeTerminal);
termBody.addEventListener("click", () => termInput.focus());   // clic n'importe où → on peut taper
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && term.classList.contains("is-open")) closeTerminal();
});

// ---------- 14. UPTIME (depuis le début de mes études en informatique) ----------
const UPTIME_START = new Date(2024, 8, 1);   // 1er septembre 2024 (les mois commencent à 0 : 8 = septembre)
const uptimeEl = document.getElementById("uptime");

function uptimeText() {
  const now = new Date();
  let y = now.getFullYear() - UPTIME_START.getFullYear();
  let m = now.getMonth() - UPTIME_START.getMonth();
  let d = now.getDate() - UPTIME_START.getDate();
  if (d < 0) {                       // on "emprunte" les jours du mois précédent
    m--;
    d += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  }
  if (m < 0) {                       // on "emprunte" 12 mois à l'année
    y--;
    m += 12;
  }
  return tr(`${y} an${y > 1 ? "s" : ""} ${m} mois ${d} j`, `${y} yr${y > 1 ? "s" : ""} ${m} mo ${d} d`);
}
function updateUptime() { uptimeEl.textContent = "uptime " + uptimeText(); }
updateUptime();
setInterval(updateUptime, 60000);

// Deux nouvelles commandes pour le terminal
commands.uptime = () => {
  print(`up ${uptimeText()} — ${tr("depuis le début de mes études en informatique (septembre 2024)", "since I started studying computer science (September 2024)")}`, "t-ok");
};

commands.nmap = async () => {
  print("Starting Nmap 7.94 ( https://nmap.org )");
  print("Nmap scan report for 10.0.0.0/24", "t-muted");
  const hosts = [{ ip: "10.0.0.1", name: "core-router" }, ...nodes.map((n) => ({ ip: n.dataset.ip, name: nameOf(n) }))];
  for (const h of hosts) {
    await wait(180);
    const lat = (0.002 + Math.random() * 0.02).toFixed(3);
    print(`${h.ip.padEnd(12, " ")} ${h.name.padEnd(14, " ")}<span class="t-ok">up</span>  (${lat}s latency)`);
  }
  print(`Nmap done: 256 IP addresses (${hosts.length} hosts up) scanned in 1.42 seconds`, "t-ok");
};

// ---------- 15. RACCOURCIS CLAVIER ----------
// 1 à 6 : ouvrir une section · T : terminal · Échap : fermer
nodes.forEach((n, i) => (n.dataset.key = i + 1));   // affiche le numéro sur chaque nœud (voir CSS)

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;              // laisse Ctrl+C, etc. tranquilles
  if (e.target.matches("input, textarea")) return;             // pas pendant qu'on tape dans le terminal

  const index = Number(e.key) - 1;
  if (nodes[index]) {
    e.preventDefault();
    if (term.classList.contains("is-open")) closeTerminal();
    if (openPanel) closeSection();
    nodes[index].click();
  } else if (e.key.toLowerCase() === "t") {
    e.preventDefault();
    term.classList.contains("is-open") ? closeTerminal() : openTerminal();
  }
});

// ---------- 16. C'EST PARTI ----------
boot();
