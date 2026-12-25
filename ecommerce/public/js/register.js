// Registration form, adapted from the original page.
const passwordField = document.getElementById("password");
const confirmField = document.getElementById("confirmPassword");
document.getElementById("dob").max = Site.today();
function checkPassword() {
  const mismatch = Boolean(
    confirmField.value && confirmField.value !== passwordField.value,
  );
  confirmField.setCustomValidity(
    mismatch ? "Your passwords do not match." : "",
  );
  confirmField.setAttribute("aria-invalid", String(mismatch));
  const help = document.getElementById("confirmHelp");
  help.hidden = !mismatch;
  help.textContent = mismatch ? "Your passwords do not match." : "";
}
passwordField.addEventListener("input", checkPassword);
confirmField.addEventListener("input", checkPassword);

function showMessage(msg, type) {
  const el = document.getElementById("message");
  Site.message(el, msg, type);
}

document
  .getElementById("registerForm")
  .addEventListener("submit", async function (e) {
    e.preventDefault();
    checkPassword();
    if (!e.target.reportValidity()) return;

    const username = document.getElementById("username").value.trim();
    const email = document.getElementById("email").value.trim();
    const dob = document.getElementById("dob").value;
    const gender = document.getElementById("gender").value;
    const password = document.getElementById("password").value;
    const btn = document.getElementById("registerBtn");

    // Front-end validation
    if (!username || !email || !dob || !gender || !password) {
      showMessage("All fields are required.", "error");
      return;
    }

    if (password.length < 8) {
      showMessage("Password must be at least 8 characters.", "error");
      return;
    }

    btn.disabled = true;
    btn.textContent = "Registering...";

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username,
          email: email,
          dob: dob,
          password: password,
          gender: gender,
        }),
      });

      const data = await response.json();

      if (data.success) {
        showMessage(
          "Account created successfully! Redirecting to login...",
          "success",
        );
        setTimeout(function () {
          window.location.href = "/auth/login";
        }, 2000);
      } else {
        showMessage(
          data.message || "Registration failed. Please try again.",
          "error",
        );
        btn.disabled = false;
        btn.textContent = "Create account";
      }
    } catch (err) {
      console.error("Register error:", err);
      showMessage(
        "Cannot reach server. Please check that the app is running.",
        "error",
      );
      btn.disabled = false;
      btn.textContent = "Create account";
    }
  });
