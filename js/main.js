import {
  initializeGlobe,
  addCityMarker,
  flyToCity,
  flyToCoordinates,
  showRouteMarker,
  clearRouteMarkers
} from "./globe.js";

let cities = [];
let subjects = {};
let routes = [];
let activeRoute = null;
let activeStepIndex = 0;

const welcomePanel = document.getElementById("welcomePanel");
const cityInformation = document.getElementById("cityInformation");
const routeInformation = document.getElementById("routeInformation");

const cityTitle = document.getElementById("cityTitle");
const cityCountry = document.getElementById("cityCountry");
const cityDescription = document.getElementById("cityDescription");
const citySections = document.getElementById("citySections");

const searchInput = document.getElementById("citySearch");
const searchMessage = document.getElementById("searchMessage");

async function loadProject() {
  const response = await fetch("./data/index.json");
  if (!response.ok) throw new Error("Indice del progetto non disponibile.");

  const index = await response.json();

  const cityFiles = await Promise.all(
    index.cities.map(async path => {
      const result = await fetch(`./data/${path}`);
      if (!result.ok) throw new Error(`Errore nel caricamento: ${path}`);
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
        throw new TypeError("Il file delle materie non contiene un array 'subjects'.");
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
  const response = await fetch("./data/routes.json");
  if (!response.ok) throw new Error("File dei percorsi non disponibile.");

  const data = await response.json();
  routes = Array.isArray(data.routes) ? data.routes : [];

  if (!routes.length) {
    throw new Error("Non è stato trovato alcun percorso in routes.json.");
  }
}

function selectCity(cityId) {
  const city = cities.find(item => item.id === cityId);
  if (!city) return;

  activeRoute = null;
  clearRouteMarkers();

  welcomePanel.classList.add("hidden");
  routeInformation.classList.add("hidden");
  cityInformation.classList.remove("hidden");

  cityCountry.textContent = city.country || "";
  cityTitle.textContent = city.name || "";
  cityDescription.textContent = city.description || "";

  renderSections(city);
  flyToCity(city);
  searchMessage.textContent = "";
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
          if (subjectData?.color) tag.style.setProperty("--subject-color", subjectData.color);
          subjectContainer.appendChild(tag);
        });

        article.appendChild(subjectContainer);
      }

      sectionElement.appendChild(article);
    });

    citySections.appendChild(sectionElement);
  });
}

function startRoute(routeId) {
  const route = routes.find(item => item.id === routeId);
  if (!route || !route.steps?.length) return;

  activeRoute = route;
  activeStepIndex = 0;
  delete document.getElementById("routeNextButton").dataset.completed;

  welcomePanel.classList.add("hidden");
  cityInformation.classList.add("hidden");
  routeInformation.classList.remove("hidden");
  searchMessage.textContent = "";

  renderRouteStep();
  routeInformation.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderRouteStep() {
  if (!activeRoute) return;

  const step = activeRoute.steps[activeStepIndex];
  const total = activeRoute.steps.length;
  const current = activeStepIndex + 1;

  document.getElementById("routeEyebrow").textContent =
    `${activeRoute.category || "PERCORSO TEMATICO"} · TAPPA ${current} DI ${total}`;
  document.getElementById("routeTitle").textContent = activeRoute.title;
  document.getElementById("routeStepLocation").textContent = step.location;
  document.getElementById("routeStepTitle").textContent = step.title;
  document.getElementById("routeStepContent").textContent = step.content;
  document.getElementById("routeStepQuestion").textContent =
    step.question || "";

  const progress = (current / total) * 100;
  document.getElementById("routeProgressFill").style.width = `${progress}%`;
  document.getElementById("routeProgressText").textContent =
    `${current} / ${total}`;

  const subjectContainer = document.getElementById("routeStepSubjects");
  subjectContainer.replaceChildren();

  (step.subjects || []).forEach(subjectId => {
    const subject = subjects[subjectId];
    const tag = document.createElement("span");
    tag.className = "subject-tag";
    tag.textContent = subject?.name || subjectId;
    if (subject?.color) tag.style.setProperty("--subject-color", subject.color);
    subjectContainer.appendChild(tag);
  });

  const previousButton = document.getElementById("routePreviousButton");
  const nextButton = document.getElementById("routeNextButton");

  previousButton.disabled = activeStepIndex === 0;
  nextButton.textContent =
    activeStepIndex === total - 1 ? "CONCLUDI IL PERCORSO" : "PROSSIMA TAPPA";

  showRouteMarker({
    id: `${activeRoute.id}-${step.id}`,
    name: step.location,
    longitude: step.longitude,
    latitude: step.latitude
  });

  flyToCoordinates(step.longitude, step.latitude, step.height || 1800000);
}

function nextRouteStep() {
  if (!activeRoute) return;

  if (activeStepIndex < activeRoute.steps.length - 1) {
    activeStepIndex += 1;
    renderRouteStep();
  } else {
    showRouteCompletion();
  }
}

function previousRouteStep() {
  if (!activeRoute || activeStepIndex === 0) return;
  activeStepIndex -= 1;
  renderRouteStep();
}

function showRouteCompletion() {
  const routeTitle = activeRoute.title;
  document.getElementById("routeEyebrow").textContent = "PERCORSO COMPLETATO";
  document.getElementById("routeStepLocation").textContent = "HAI RAGGIUNTO LA FINE DEL VIAGGIO";
  document.getElementById("routeStepTitle").textContent = "Esplorazione completata";
  document.getElementById("routeStepContent").textContent =
    `Hai completato «${routeTitle}». Puoi tornare all'atlante e scegliere un altro percorso o una località da esplorare.`;
  document.getElementById("routeStepQuestion").textContent =
    "Continua a osservare il pianeta: ogni territorio offre nuove connessioni da scoprire.";
  document.getElementById("routeProgressFill").style.width = "100%";
  document.getElementById("routeProgressText").textContent =
    `${activeRoute.steps.length} / ${activeRoute.steps.length}`;

  document.getElementById("routeStepSubjects").replaceChildren();
  document.getElementById("routePreviousButton").disabled = true;
  document.getElementById("routeNextButton").textContent = "TORNA ALL'ATLANTE";
  document.getElementById("routeNextButton").dataset.completed = "true";
}

function exitRoute() {
  activeRoute = null;
  clearRouteMarkers();
  routeInformation.classList.add("hidden");
  cityInformation.classList.add("hidden");
  welcomePanel.classList.remove("hidden");

  const nextButton = document.getElementById("routeNextButton");
  delete nextButton.dataset.completed;
  nextButton.textContent = "PROSSIMA TAPPA";
  document.getElementById("routeProgressFill").style.width = "0%";
  document.getElementById("routeProgressText").textContent = "";
}

function searchCity() {
  const query = searchInput.value.trim().toLowerCase();

  if (!query) {
    searchMessage.textContent = "Inserisci il nome di una città o di un Paese.";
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

  document.getElementById("backButton")
    .addEventListener("click", backToWelcome);

  document.getElementById("exploreButton")
    .addEventListener("click", () => {
      document.getElementById("globe").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });

  document.querySelectorAll("[data-route-id]").forEach(button => {
    button.addEventListener("click", () => {
      startRoute(button.dataset.routeId);
    });
  });

  document.getElementById("routePreviousButton")
    .addEventListener("click", previousRouteStep);

  document.getElementById("routeNextButton")
    .addEventListener("click", () => {
      const button = document.getElementById("routeNextButton");
      if (button.dataset.completed === "true") {
        exitRoute();
        delete button.dataset.completed;
      } else {
        nextRouteStep();
      }
    });

  document.getElementById("routeExitButton")
    .addEventListener("click", exitRoute);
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
    document.getElementById("welcomePanel").innerHTML = `
      <div class="panel-number">ERRORE DI CARICAMENTO</div>
      <h2>Impossibile caricare l'atlante.</h2>
      <p>Controlla la connessione e riprova.</p>
    `;
  }
}

start();
