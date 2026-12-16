const savedPets = fetch('/api/favorites')
  .then((r) => (r.ok ? r.json() : { petIds: [] }))
  .then((d) => new Set(d.petIds))
  .catch(() => new Set());

function setFavoriteState(button, saved) {
  button.classList.toggle('saved', saved);
  button.setAttribute('aria-pressed', saved);
  button.textContent = saved ? '♥ Saved' : '♡ Save';
}

function showToast(text) {
  document.querySelector('.toast')?.remove();
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.textContent = text;
  document.body.append(toast);
  setTimeout(() => toast.remove(), 3000);
}

document.addEventListener('click', async (event) => {
  const button = event.target.closest('.favorite-btn');
  if (!button) return;

  const { petId, petName, petBreed, petPhoto } = button.dataset;
  const removing = button.classList.contains('saved') || button.hasAttribute('data-remove');
  const onList = button.hasAttribute('data-remove');
  if (onList && !confirm(`Remove ${petName} from your favorites?`)) return;

  button.disabled = true;
  try {
    const response = await fetch(removing ? `/api/favorites/${petId}` : '/api/favorites', {
      method: removing ? 'DELETE' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: removing ? undefined : JSON.stringify({ petId, petName, petBreed, petPhoto }),
    });
    if (response.status === 401) return location.assign('/login');
    const data = await response.json();
    if (!response.ok && response.status !== 409) throw new Error(data.error);

    const ids = await savedPets;
    removing ? ids.delete(petId) : ids.add(petId);
    showToast(data.message || data.error);

    if (onList) {
      button.closest('.pet-card').remove();
      if (!document.querySelector('.pet-card')) location.reload();
    } else {
      setFavoriteState(button, !removing);
    }
  } catch (error) {
    showToast('Could not update favorites. Please try again.');
  } finally {
    button.disabled = false;
  }
});