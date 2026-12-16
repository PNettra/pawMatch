// Global variables
let currentPage = 1;
let numPages = 0;
const limit = 20;

// Event Listeners
const filterForm = document.querySelector('#pet-filters');
filterForm.addEventListener('submit', searchPets);

document.addEventListener('DOMContentLoaded', loadPets);

// New search always starts back at page 1
async function searchPets(event) {
  event.preventDefault();
  currentPage = 1;
  await loadPets();
}

// Gets pets from the API using the current filters
async function loadPets() {
  const message = document.querySelector('#results-message');
  message.textContent = 'Loading pets...';

  // Collect the filter values (skip empty ones)
  const params = new URLSearchParams();
  const formData = new FormData(filterForm);

  for (const [key, value] of formData) {
    if (value.trim() === '') {
      continue;
    }

    // Only send miles when a ZIP code is entered
    if (key === 'miles' && !formData.get('zip').trim()) {
      continue;
    }

    params.append(key, value.trim());
  }

  // ZIP code must be exactly 5 digits
  const zip = formData.get('zip').trim();
  if (zip && !/^\d{5}$/.test(zip)) {
    message.textContent = 'Please enter a 5-digit ZIP code.';
    return;
  }

  // No filters: use /api/pets/all. Otherwise: use /api/pets/filter
  const hasFilters = params.toString() !== '';
  const endpoint = hasFilters ? '/api/pets/filter' : '/api/pets/all';

  params.append('page', currentPage);
  params.append('limit', limit);

  try {
    const response = await fetch(`${endpoint}?${params.toString()}`);
    const data = await response.json();

    if (data.error) {
      message.textContent = data.error;
      return;
    }

    numPages = data.num_pages;
    renderPets(data.pets, await savedPets);
    updatePaginationBar();
  } catch (error) {
    console.error('Pet search failed:', error);
    message.textContent = 'Unable to load pets right now. Please try again.';
  }
}

// Builds a card for each pet
function renderPets(pets, saved) {
  const results = document.querySelector('#pet-results');
  const message = document.querySelector('#results-message');
  results.replaceChildren();

  // Skip listings without a photo (usually not real pets)
  const petsWithPhotos = pets.filter((pet) => pet.petPhoto);

  if (petsWithPhotos.length === 0) {
    message.textContent = 'No pets found. Try changing your filters.';
    return;
  }

  message.textContent = '';

  for (const pet of petsWithPhotos) {
    const card = document.createElement('div');
    card.className = 'pet-card';

    const img = document.createElement('img');
    img.src = pet.petPhoto.replace('width=100', 'width=400'); // Bigger photo for cards
    img.alt = `Photo of ${pet.petName}`;

    const name = document.createElement('h3');
    name.textContent = pet.petName;

    const breed = document.createElement('p');
    breed.textContent = pet.petBreed;

    const details = document.createElement('p');
    details.textContent = `${pet.petAge} · ${pet.petSize} · ${pet.petGender}`;

    const distance = document.createElement('p');
    if (pet.petDistance !== null) {
      distance.textContent = `${pet.petDistance} miles away`;
    }

    const link = document.createElement('a');
    link.href = `/pets/${pet.petId}`; // Pet profile page (Linda's part)
    link.textContent = 'View Profile';


    const appoointmentLink = document.createElement('a');

    const appointmentParams = new URLSearchParams(
      {
        pet_id: pet.petId,
        shelter_id: pet.shelterId
      }
    );
    appoointmentLink.href = `/appointments?${appointmentParams.toString()}`;
    appoointmentLink.textContent = 'Schedule Appointment';

    const favorite = document.createElement('button');
    favorite.type = 'button';
    favorite.className = 'favorite-btn';
    Object.assign(favorite.dataset, {
      petId: pet.petId, petName: pet.petName, petBreed: pet.petBreed, petPhoto: pet.petPhoto,
    });
    setFavoriteState(favorite, saved.has(String(pet.petId)));

    card.append(img, name, breed, details, distance, link, appoointmentLink, favorite);
    results.appendChild(card);
  }
}

// Updates the Prev / Page X of Y / Next bar
function updatePaginationBar() {
  const paginationBar = document.querySelector('#pagination-bar');
  paginationBar.replaceChildren();

  if (numPages <= 1) {
    return;
  }

  const prevBtn = document.createElement('button');
  prevBtn.textContent = '‹ Prev';
  prevBtn.disabled = currentPage === 1;
  prevBtn.addEventListener('click', () => changePage(currentPage - 1));

  const pageInfo = document.createElement('span');
  pageInfo.textContent = ` Page ${currentPage} of ${numPages} `;

  const nextBtn = document.createElement('button');
  nextBtn.textContent = 'Next ›';
  nextBtn.disabled = currentPage === numPages;
  nextBtn.addEventListener('click', () => changePage(currentPage + 1));

  paginationBar.append(prevBtn, pageInfo, nextBtn);
}

async function changePage(newPage) {
  if (newPage < 1 || newPage > numPages) {
    return;
  }

  currentPage = newPage;
  await loadPets();
  window.scrollTo(0, 0);
}