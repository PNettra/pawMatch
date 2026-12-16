let applicationForm = document.querySelector("#applicationForm");

if (applicationForm) {
    applicationForm.addEventListener("submit", confirmApplication);
}

function confirmApplication(event) {

    let confirmation = confirm(
        "Are you sure you want to submit this application?"
    );

    if (confirmation === false) {
        event.preventDefault();
    }

}