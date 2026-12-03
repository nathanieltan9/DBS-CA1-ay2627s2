// Delete a review and its comments. Shared rendering is in reviews.js.
document.addEventListener("DOMContentLoaded", () => {
    const token = localStorage.getItem("token");
    if (!token) {
        window.location.href = "/auth/login";
        return;
    }
    ReviewPages.init("delete");
});
