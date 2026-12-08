
import {
  initializeGlobe,
  addCityMarker,
  flyToCity,
  showRouteMarker,
  clearRouteMarkers
} from "./globe.js";

let cities = [];
let subjects = {};
let routes = [];
let activeRoute = null;
let activeStepIndex = 0;
let routeCompleted = false;

const welcomePanel = document.getElementById("welcomePanel");
const cityInformation = document.getElementById("cityInformation");
const cityTitle = document.getElementById("cityTitle");
const cityCountry = document.getElementById("cityCountry");
const cityDescription = document.getElementById("cityDescription");
const citySections = document.getElementById("citySections");
const searchInput = document.getElementById("citySearch");
const searchMessage = document.getElementById("searchMessage");
const backButton = document.getElementById("backButton");

async function loadProject() {
  const response = await fetch("./data/index.json");
  if (!response.ok) throw new Error("Indice del progetto non disponibile.");

  const index = await response.json();

  const cityFiles = await Promise.all(
    (index.cities || []).map(async path => {
      const result = await fetch(`./data/${path}`);
      if (!result.ok) throw new Error(`Errore nel caricamento della città: ${path}`);
      return result.json();
    })
  );

  cities = cityFiles;

  if (index.subjects) {
    try {
      const subjectResponse = await fetch(`./data/${index.subjects}`);
      if (!subjectResponse.ok) throw new Error("File delle materie non disponibile.");

      const subjectData = await subjectResponse.json();
      const subjectList = Array.isArray(subjectData)
        ? subjectData
        : subjectData.subjects;

      if (!Array.isArray(subjectList)) {
        throw new TypeError("Array 'subjects' non valido.");
      }

      subjectList.forEach(subject => {
        subjects[subject.id] = subject;
      });
    } catch (error) {
      console.warn("Materie non disponibili:", error);
    }
  }

  cities.forEach(addCityMarker);
}

async function loadRoutes() {
  try {
    const response = await fetch("./data/routes.json");
    if (!response.ok) throw new Error("File dei percorsi non disponibile.");

    const data = await response.json();
    const cityIds = new Set(cities.map(city => city.id));

    routes = (data.routes || []).map(route => {
      const missingCities = (route.steps || [])
        .filter(step => !cityIds.has(step.cityId))
        .map(step => step.cityId);

      return {
        ...route,
        available: route.steps?.length > 0 && missingCities.length === 0,
        missingCities
      };
    });
  } catch (error) {
    console.warn("Percorsi non disponibili:", error);
    routes = [];
  }
}

function renderSections(city) {
  citySections.replaceChildren();

  (city.sections || []).forEach((section, sectionIndex) => {
    const sectionElement = document.createElement("section");
    sectionElement.className = "city-section reveal";
    sectionElement.style.animationDelay =
      `${Math.min(sectionIndex * 120, 480)}ms`;

    const heading = document.createElement("h2");
    heading.className = "city-section-title";
    heading.textContent = section.title || "";
    sectionElement.appendChild(heading);

    if (section.description) {
      const description = document.createElement("p");
      description.className = "city-section-description";
      description.textContent = section.description;
      sectionElement.appendChild(description);
    }

    (section.blocks || []).forEach((block, blockIndex) => {
      const article = document.createElement("article");
      article.className = "city-block reveal";
      article.style.animationDelay =
        `${Math.min(160 + blockIndex * 120, 640)}ms`;

      if (block.title) {
        const title = document.createElement("h3");
        title.className = "city-block-title";
        title.textContent = block.title;
        article.appendChild(title);
      }

      if (block.content) {
        const paragraph = document.createElement("p");
        paragraph.className = "city-block-text";
        paragraph.textContent = block.content;
        article.appendChild(paragraph);
      }

      if (block.image) {
        const image = document.createElement("img");
        image.className = "city-image";
        image.src = block.image;
        image.alt = block.imageAlt || block.title || city.name;
        image.loading = "lazy";
        article.appendChild(image);
      }

      if (block.subjects?.length) {
        const subjectContainer = document.createElement("div");
        subjectContainer.className = "block-subjects";

        block.subjects.forEach(subjectId => {
          const subjectData = subjects[subjectId];
          const tag = document.createElement("span");
          tag.className = "subject-tag";
          tag.textContent = subjectData ? subjectData.name : subjectId;

          if (subjectData?.color) {
            tag.style.setProperty("--subject-color", subjectData.color);
          }

          subjectContainer.appendChild(tag);
        });

        article.appendChild(subjectContainer);
      }

      sectionElement.appendChild(article);
    });

    citySections.appendChild(sectionElement);
  });
}

function renderCity(city) {
  welcomePanel.classList.add("hidden");
  cityInformation.classList.remove("hidden");

  cityCountry.textContent = city.country || "";
  cityTitle.textContent = city.name || "";
  cityDescription.textContent = city.description || "";

  renderSections(city);
  flyToCity(city);
}

function removeRouteGuidance() {
  document.getElementById("routeGuidance")?.remove();

  if (backButton) {
    backButton.classList.remove("hidden");
  }
}

function selectCity(cityId) {
  const city = cities.find(item => item.id === cityId);
  if (!city) return;

  activeRoute = null;
  routeCompleted = false;

  clearRouteMarkers();
  removeRouteGuidance();

  renderCity(city);
  searchMessage.textContent = "";
}

function createRouteGuidance() {
  removeRouteGuidance();

  const panel = document.createElement("section");
  panel.id = "routeGuidance";
  panel.className = "route-guidance";
  panel.setAttribute("aria-live", "polite");

  const top = document.createElement("div");
  top.className = "route-guidance-top";

  const heading = document.createElement("div");
  heading.className = "route-guidance-heading";

  const eyebrow = document.createElement("div");
  eyebrow.className = "route-guidance-eyebrow";
  eyebrow.id = "routeGuidanceEyebrow";

  const title = document.createElement("h3");
  title.id = "routeGuidanceTitle";

  heading.append(eyebrow, title);
  const description = document.createElement("p");
description.id = "routeGuidanceDescription";
description.className = "route-guidance-description";

heading.append(description);

  const exit = document.createElement("button");
  exit.type = "button";
  exit.className = "route-exit-button";
  exit.textContent = "Esci dal percorso";
  exit.addEventListener("click", backToWelcome);

  top.append(heading, exit);

  const progressRow = document.createElement("div");
  progressRow.className = "route-progress-row";

  const progressText = document.createElement("span");
  progressText.id = "routeGuidanceProgressText";

  const progressTrack = document.createElement("div");
  progressTrack.className = "route-progress-track";

  const progressFill = document.createElement("div");
  progressFill.id = "routeGuidanceProgressFill";
  progressFill.className = "route-progress-fill";

  progressTrack.appendChild(progressFill);
  progressRow.append(progressText, progressTrack);

  const focus = document.createElement("p");
  focus.id = "routeGuidanceFocus";
  focus.className = "route-guidance-focus";

  const question = document.createElement("p");
  question.id = "routeGuidanceQuestion";
  question.className = "route-guidance-question";

  const controls = document.createElement("div");
  controls.className = "route-guidance-controls";

  const previous = document.createElement("button");
  previous.type = "button";
  previous.id = "routeGuidancePrevious";
  previous.className = "route-secondary-button";
  previous.textContent = "← Tappa precedente";
  previous.addEventListener("click", previousRouteStep);

  const next = document.createElement("button");
  next.type = "button";
  next.id = "routeGuidanceNext";
  next.className = "route-primary-button";
  next.textContent = "Prossima tappa →";
  next.addEventListener("click", nextRouteStep);

  controls.append(previous, next);

  panel.append(top, progressRow, focus, question, controls);

  cityInformation.insertBefore(panel, cityInformation.firstChild);

  if (backButton) {
    backButton.classList.add("hidden");
  }
}

function createRouteGuidanceIfMissing() {
  if (!document.getElementById("routeGuidance")) {
    createRouteGuidance();
  }
}

function renderRouteStep() {
  if (!activeRoute) return;

  const step = activeRoute.steps[activeStepIndex];
  const city = cities.find(item => item.id === step.cityId);

  if (!city) {
    searchMessage.textContent =
      `La città con ID "${step.cityId}" non è presente nell'atlante.`;
    backToWelcome();
    return;
  }

  renderCity(city);
  createRouteGuidanceIfMissing();

  const total = activeRoute.steps.length;
  const current = activeStepIndex + 1;

  document.getElementById("routeGuidanceEyebrow").textContent =
    `${(activeRoute.category || "PERCORSO TEMATICO").toUpperCase()} · TAPPA ${current} DI ${total}`;

  document.getElementById("routeGuidanceTitle").textContent =
    activeRoute.title;
  document.getElementById("routeGuidanceDescription").textContent =
  activeRoute.description || "";

  document.getElementById("routeGuidanceProgressText").textContent =
    `${current} / ${total}`;

  document.getElementById("routeGuidanceProgressFill").style.width =
    `${(current / total) * 100}%`;

  document.getElementById("routeGuidanceFocus").textContent =
    step.focus ||
    "Esplora la scheda di questa città e individua i collegamenti con il tema del percorso.";

  document.getElementById("routeGuidanceQuestion").textContent =
    step.question || "";

  const previous = document.getElementById("routeGuidancePrevious");
  const next = document.getElementById("routeGuidanceNext");

  previous.disabled = activeStepIndex === 0;

  next.textContent =
    activeStepIndex === total - 1
      ? "Concludi il percorso"
      : "Prossima tappa →";

  showRouteMarker({
    id: `${activeRoute.id}-${city.id}`,
    name: city.name,
    longitude: city.coordinates.longitude,
    latitude: city.coordinates.latitude
  });
}

function startRoute(routeId) {
  const route = routes.find(item => item.id === routeId);

  if (!route || !route.available) return;

  activeRoute = route;
  activeStepIndex = 0;
  routeCompleted = false;
  searchMessage.textContent = "";

  renderRouteStep();

  cityInformation.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
}

function nextRouteStep() {
  if (!activeRoute || routeCompleted) return;

  if (activeStepIndex < activeRoute.steps.length - 1) {
    activeStepIndex++;
    renderRouteStep();
  } else {
    routeCompleted = true;

    document.getElementById("routeGuidanceEyebrow").textContent =
      "PERCORSO COMPLETATO";

    document.getElementById("routeGuidanceFocus").textContent =
      `Hai completato «${activeRoute.title}». Puoi tornare all'atlante e scegliere una città da esplorare liberamente.`;

    document.getElementById("routeGuidanceQuestion").textContent = "";

    document.getElementById("routeGuidancePrevious").disabled = true;

    const next = document.getElementById("routeGuidanceNext");
    next.textContent = "Torna all'atlante";
    next.onclick = backToWelcome;
  }
}

function previousRouteStep() {
  if (!activeRoute || routeCompleted || activeStepIndex === 0) return;

  activeStepIndex--;
  renderRouteStep();
}


function initializeRouteCards() {
  const cards = document.querySelectorAll(".route-card");

  cards.forEach(card => {
    const button = card.querySelector(".route-start-button");
    if (!button) return;

    const routeId = button.dataset.routeId;
    const route = routes.find(item => item.id === routeId);

    if (!route || !route.available) {
      button.disabled = true;
      button.textContent = "PERCORSO NON DISPONIBILE";
      return;
    }

    // Aggiorna i contenuti della card dal routes.json
    const category = card.querySelector(".route-category");
    const title = card.querySelector("h3");
    const description = card.querySelector("p");

    if (category) category.textContent = route.category || "";
    if (title) title.textContent = route.title || "";
    if (description) description.textContent = route.description || "";

    button.disabled = false;
    button.addEventListener("click", () => startRoute(routeId));
  });
}


function searchCity() {
  const query = searchInput.value.trim().toLowerCase();

  if (!query) {
    searchMessage.textContent =
      "Inserisci il nome di una città o di un Paese.";
    return;
  }

  const city = cities.find(item =>
    item.name.toLowerCase().includes(query) ||
    (item.country || "").toLowerCase().includes(query)
  );

  if (city) {
    selectCity(city.id);
  } else {
    searchMessage.textContent =
      "Nessun luogo trovato nell'atlante attuale.";
  }
}

function backToWelcome() {
  activeRoute = null;
  routeCompleted = false;

  clearRouteMarkers();
  removeRouteGuidance();

  cityInformation.classList.add("hidden");
  welcomePanel.classList.remove("hidden");

  searchInput.value = "";
  searchMessage.textContent = "";
}

function initializeNavigation() {
  document.getElementById("searchButton")
    .addEventListener("click", searchCity);

  searchInput.addEventListener("keydown", event => {
    if (event.key === "Enter") searchCity();
  });

  backButton.addEventListener("click", backToWelcome);

  document.getElementById("exploreButton")
    .addEventListener("click", () => {
      document.getElementById("globe").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });

  initializeRouteCards();
}

function initializeGlobeEvents() {
  window.addEventListener("citySelected", event => {
    selectCity(event.detail);
  });
}

async function start() {
  try {
    initializeGlobe();
    await loadProject();
    await loadRoutes();
    initializeNavigation();
    initializeGlobeEvents();
  } catch (error) {
    console.error("HEALTH PLANET:", error);

    welcomePanel.innerHTML = `
      <div class="panel-number">ERRORE DI CARICAMENTO</div>
      <h2>Impossibile caricare l'atlante.</h2>
      <p>Controlla la connessione e verifica i file in data/.</p>
    `;
  }
}

start();
