document.addEventListener('DOMContentLoaded', () => {
  const forms = document.querySelectorAll('form.validated-form, #applicationForm');

  forms.forEach((form) => {
    form.addEventListener('submit', (e) => {
      let isValid = true;
      const requiredFields = form.querySelectorAll('[required]');

      form.querySelectorAll('.error-text').forEach((el) => el.remove());

      requiredFields.forEach((field) => {
        field.classList.remove('input-error');
        if (!field.value.trim()) {
          isValid = false;
          field.classList.add('input-error');

          const msg = document.createElement('small');
          msg.className = 'error-text';
          msg.textContent = 'This field cannot be empty.';
          field.parentNode.appendChild(msg);
        }
      });

      if (!isValid) {
        e.preventDefault();
        showFormAlert('Please fill out all required fields before submitting.', 'error');
        return;
      }

      const confirmMessage =
        form.dataset.confirm ||
        (form.id === 'applicationForm'
          ? 'Are you sure you want to submit this application?'
          : null);

      if (confirmMessage && !window.confirm(confirmMessage)) {
        e.preventDefault();
      }
    });
  });
});

function showFormAlert(message, type = 'error') {
  if (typeof showNotification === 'function') {
    showNotification(message, type);
    return;
  }

  let banner = document.getElementById('status-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'status-banner';
    document.body.prepend(banner);
  }
  banner.className = `alert alert-${type}`;
  banner.textContent = message;
  banner.style.display = 'block';

  clearTimeout(banner._hideTimer);
  banner._hideTimer = setTimeout(() => {
    banner.style.display = 'none';
  }, 3500);
}