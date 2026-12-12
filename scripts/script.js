const PRELOADER_DELAY = 1200;
const CARDS_PER_PAGE = 5;
const BASE_URL = 'https://v-content.practicum-team.ru';
const API_URL = `${BASE_URL}/api/videos`;

const elements = {
  list: document.querySelector('.video-list'),
  results: document.querySelector('.sidebar__results'),
  screen: document.querySelector('.player__screen'),
  video: document.querySelector('.player__video'),
  form: document.querySelector('.filters'),
  cardTemplate: document.querySelector('.video-card-template'),
  loaderTemplate: document.querySelector('.loader-template'),
  errorTemplate: document.querySelector('.error-template'),
  moreTemplate: document.querySelector('.load-more-template'),
};

let videos = [];
let currentPage = 1;
let searchParams = {
  city: '',
  times: [],
};

function buildUrl(page = 1) {
  const url = new URL(API_URL);

  url.searchParams.set('pagination[pageSize]', CARDS_PER_PAGE);
  url.searchParams.set('pagination[page]', page);

  if (searchParams.city.trim()) {
    url.searchParams.set(
      'filters[city][$containsi]',
      searchParams.city.trim()
    );
  }

  searchParams.times.forEach((time) => {
    url.searchParams.append('filters[time_of_day][$eqi]', time);
  });

  return url.toString();
}

function toggleLoader(container, show = true) {
  const existingLoader = container.querySelector('.loader');

  if (show && !existingLoader) {
    const loader = elements.loaderTemplate.content.cloneNode(true);
    container.append(loader);
  }

  if (!show && existingLoader) {
    existingLoader.remove();
  }
}

function clearError() {
  const error = elements.screen.querySelector('.error');

  if (error) {
    error.remove();
  }
}

function displayError(message) {
  clearError();
  toggleLoader(elements.screen, false);

  const error = elements.errorTemplate.content.cloneNode(true);
  error.querySelector('.error__title').textContent = message;

  elements.screen.append(error);
}

function pause(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function waitForVideo(video) {
  return new Promise((resolve, reject) => {
    if (video.readyState >= 3) {
      resolve();
      return;
    }

    const onReady = () => {
      cleanup();
      resolve();
    };

    const onError = () => {
      cleanup();
      reject(new Error('Не удалось загрузить видео'));
    };

    const cleanup = () => {
      video.removeEventListener('canplay', onReady);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('canplay', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

async function changeVideo(videoData) {
  elements.video.pause();

  const loading = waitForVideo(elements.video);

  elements.video.src = `${BASE_URL}${videoData.video.url}`;
  elements.video.poster = `${BASE_URL}${videoData.poster.url}`;

  elements.video.load();

  await loading;
}

function renderCards(items) {
  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const card = elements.cardTemplate.content.cloneNode(true);

    const link = card.querySelector('.video-card-link');
    const title = card.querySelector('.video-card__title');
    const description = card.querySelector('.video-card__description');
    const preview = card.querySelector('.video-card__preview');

    link.id = item.id;
    title.textContent = item.city;
    description.textContent = item.description;
    preview.src = `${BASE_URL}${item.thumbnail.url}`;
    preview.alt = item.description;

    fragment.append(card);
  });

  elements.list.append(fragment);
}

function setActiveCard(id) {
  elements.list.querySelectorAll('.video-card-link').forEach((link) => {
    link.classList.toggle(
      'video-card-link_current',
      link.id === String(id)
    );
  });
}

async function handleCardClick(event) {
  const link = event.target.closest('.video-card-link');

  if (!link) {
    return;
  }

  event.preventDefault();

  const selectedVideo = videos.find(
    (item) => String(item.id) === link.id
  );

  if (!selectedVideo) {
    return;
  }

  clearError();
  setActiveCard(selectedVideo.id);
  toggleLoader(elements.screen);

  try {
    await changeVideo(selectedVideo);
    await pause(PRELOADER_DELAY);
  } catch (error) {
    displayError('Не удалось загрузить видео :(');
    console.error(error);
    return;
  }

  toggleLoader(elements.screen, false);
}

function removeMoreButton() {
  const button = elements.results.querySelector('.load-more');

  if (button) {
    button.remove();
  }
}

function renderMoreButton() {
  removeMoreButton();

  const fragment = elements.moreTemplate.content.cloneNode(true);
  const button = fragment.querySelector('.load-more');

  button.dataset.page = currentPage;

  elements.results.append(fragment);
}

function updatePagination(pagination) {
  currentPage = pagination.page;
  removeMoreButton();

  if (pagination.page < pagination.pageCount) {
    renderMoreButton();
  }
}

async function requestVideos(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error('Ошибка при получении данных');
  }

  return response.json();
}

async function showResults() {
  toggleLoader(elements.screen);
  toggleLoader(elements.results);

  try {
    const data = await requestVideos(buildUrl());

    if (!data.results || data.results.length === 0) {
      throw new Error('not-found');
    }

    videos = data.results;
    renderCards(videos);

    await changeVideo(videos[0]);

    setActiveCard(videos[0].id);

    await pause(PRELOADER_DELAY);

    elements.results.classList.add('custom-scrollbar');

    updatePagination(data.pagination);
  } catch (error) {
    const message = error.message === 'not-found'
      ? 'Нет подходящих видео =('
      : 'Ошибка получения данных :(';

    displayError(message);
    console.error(error);
  } finally {
    toggleLoader(elements.screen, false);
    toggleLoader(elements.results, false);
  }
}

async function showNextPage() {
  const button = elements.results.querySelector('.load-more');

  if (!button || button.disabled) {
    return;
  }

  button.disabled = true;

  try {
    const nextPage = currentPage + 1;
    const data = await requestVideos(buildUrl(nextPage));

    videos = [...videos, ...data.results];

    renderCards(data.results);
    updatePagination(data.pagination);
  } catch (error) {
    button.disabled = false;
    console.error(error);
  }
}

function readFilters() {
  const cityInput = elements.form.querySelector('[name="city"]');
  const checkedTimes = elements.form.querySelectorAll(
    '[name="time"]:checked'
  );

  return {
    city: cityInput.value,
    times: Array.from(checkedTimes, (checkbox) => checkbox.value),
  };
}

function handleSearch(event) {
  event.preventDefault();

  searchParams = readFilters();
  videos = [];
  currentPage = 1;

  elements.list.replaceChildren();

  removeMoreButton();
  clearError();

  showResults();
}

elements.form.addEventListener('submit', handleSearch);
elements.list.addEventListener('click', handleCardClick);

elements.results.addEventListener('click', (event) => {
  if (event.target.closest('.load-more')) {
    showNextPage();
  }
});

showResults();