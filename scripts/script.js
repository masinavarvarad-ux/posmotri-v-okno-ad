const PRELOADER_DELAY = 1200;
const CARDS_PER_PAGE = 5;
const BASE_URL = 'https://v-content.practicum-team.ru';

const API_URL = `${BASE_URL}/api/videos`;

const videoList = document.querySelector('.video-list');
const resultsContainer = document.querySelector('.sidebar__results');
const videoScreen = document.querySelector('.player__screen');
const mainVideo = document.querySelector('.player__video');
const searchForm = document.querySelector('.filters');

const cardTemplate = document.querySelector('.video-card-template');
const loaderTemplate = document.querySelector('.loader-template');
const errorTemplate = document.querySelector('.error-template');
const moreButtonTemplate = document.querySelector('.load-more-template');

let videos = [];

let currentSearch = {
  city: '',
  times: [],
};

function createRequestUrl(city = '', times = [], page = 1) {
  const url = new URL(API_URL);

  url.searchParams.set('pagination[pageSize]', CARDS_PER_PAGE);
  url.searchParams.set('pagination[page]', page);

  if (city.trim()) {
    url.searchParams.set('filters[city][$containsi]', city.trim());
  }

  times.forEach((time) => {
    url.searchParams.append('filters[time_of_day][$eqi]', time);
  });

  return url.toString();
}

function showLoader(container) {
  const loader = loaderTemplate.content.cloneNode(true);
  container.append(loader);
}

function removeLoader(container) {
  const loader = container.querySelector('.loader');

  if (loader) {
    loader.remove();
  }
}

function showError(message) {
  removeLoader(videoScreen);

  const error = errorTemplate.content.cloneNode(true);
  error.querySelector('.error__title').textContent = message;

  videoScreen.append(error);
}

function removeError() {
  const error = videoScreen.querySelector('.error');

  if (error) {
    error.remove();
  }
}

function delay(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function waitForVideo(video) {
  return new Promise((resolve, reject) => {
    const handleReady = () => {
      cleanup();
      resolve();
    };

    const handleError = () => {
      cleanup();
      reject(new Error('Не удалось загрузить видео'));
    };

    const cleanup = () => {
      video.removeEventListener('canplaythrough', handleReady);
      video.removeEventListener('error', handleError);
    };

    video.addEventListener('canplaythrough', handleReady, { once: true });
    video.addEventListener('error', handleError, { once: true });
  });
}

async function setMainVideo(videoData) {
  mainVideo.pause();

  const loading = waitForVideo(mainVideo);

  mainVideo.src = `${BASE_URL}${videoData.video.url}`;
  mainVideo.poster = `${BASE_URL}${videoData.poster.url}`;
  mainVideo.load();

  await loading;
}

function createCards(data) {
  data.forEach((video) => {
    const card = cardTemplate.content.cloneNode(true);

    const link = card.querySelector('.video-card-link');
    const title = card.querySelector('.video-card__title');
    const description = card.querySelector('.video-card__description');
    const image = card.querySelector('.video-card__preview');

    link.id = video.id;
    title.textContent = video.city;
    description.textContent = video.description;
    image.src = `${BASE_URL}${video.thumbnail.url}`;
    image.alt = video.description;

    videoList.append(card);
  });
}

function markCurrentCard(videoId) {
  const cards = videoList.querySelectorAll('.video-card-link');

  cards.forEach((card) => {
    card.classList.toggle(
      'video-card-link_current',
      card.id === String(videoId)
    );
  });
}

async function selectVideo(event) {
  const link = event.target.closest('.video-card-link');

  if (!link) {
    return;
  }

  event.preventDefault();

  const selectedVideo = videos.find(
    (video) => String(video.id) === link.id
  );

  if (!selectedVideo) {
    return;
  }

  removeError();
  markCurrentCard(selectedVideo.id);
  showLoader(videoScreen);

  try {
    await setMainVideo(selectedVideo);
    await delay(PRELOADER_DELAY);
  } catch (error) {
    showError('Не удалось загрузить видео :(');
    console.error(error);
    return;
  }

  removeLoader(videoScreen);
}

function createMoreButton(page) {
  const button = moreButtonTemplate.content.cloneNode(true);
  resultsContainer.append(button);

  const buttonInDOM = resultsContainer.querySelector('.load-more');
  buttonInDOM.dataset.page = page;
}

function removeMoreButton() {
  const button = resultsContainer.querySelector('.load-more');

  if (button) {
    button.remove();
  }
}

function updateMoreButton(pagination) {
  removeMoreButton();

  if (pagination.page < pagination.pageCount) {
    createMoreButton(pagination.page);
  }
}

async function loadVideos(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error('Ошибка при получении данных');
  }

  return response.json();
}

async function displayVideos(url) {
  showLoader(videoScreen);
  showLoader(resultsContainer);

  try {
    const data = await loadVideos(url);

    if (!data.results || data.results.length === 0) {
      throw new Error('not-found');
    }

    videos = data.results;

    createCards(videos);

    await setMainVideo(videos[0]);

    markCurrentCard(videos[0].id);

    await delay(PRELOADER_DELAY);

    resultsContainer.classList.add('custom-scrollbar');

    updateMoreButton(data.pagination);
  } catch (error) {
    if (error.message === 'not-found') {
      showError('Нет подходящих видео =(');
    } else {
      showError('Ошибка получения данных :(');
    }

    console.error(error);
  } finally {
    removeLoader(videoScreen);
    removeLoader(resultsContainer);
  }
}

async function loadMoreVideos() {
  const button = resultsContainer.querySelector('.load-more');

  if (!button) {
    return;
  }

  button.disabled = true;

  const currentPage = Number(button.dataset.page) + 1;

  const url = createRequestUrl(
    currentSearch.city,
    currentSearch.times,
    currentPage
  );

  try {
    const data = await loadVideos(url);

    videos = videos.concat(data.results);

    createCards(data.results);

    updateMoreButton(data.pagination);

    resultsContainer.classList.add('custom-scrollbar');
  } catch (error) {
    button.disabled = false;
    console.error(error);
  }
}

function getSearchData() {
  const city = searchForm.querySelector('input[name="city"]');
  const checkboxes = searchForm.querySelectorAll(
    'input[name="time"]:checked'
  );

  return {
    city: city.value,
    times: [...checkboxes].map((checkbox) => checkbox.value),
  };
}

searchForm.addEventListener('submit', (event) => {
  event.preventDefault();

  currentSearch = getSearchData();

  videoList.replaceChildren();
  removeMoreButton();
  removeError();

  videos = [];

  const url = createRequestUrl(
    currentSearch.city,
    currentSearch.times
  );

  displayVideos(url);
});

videoList.addEventListener('click', selectVideo);

resultsContainer.addEventListener('click', (event) => {
  if (event.target.closest('.load-more')) {
    loadMoreVideos();
  }
});

displayVideos(createRequestUrl());