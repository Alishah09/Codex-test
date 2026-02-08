const steps = Array.from(document.querySelectorAll(".form-step"));
const nextButtons = document.querySelectorAll("[data-next]");
const prevButtons = document.querySelectorAll("[data-prev]");
const stepIndicators = document.querySelectorAll("[data-step-indicator]");
let currentStep = 0;

function showStep(index) {
  steps.forEach((step, idx) => {
    step.classList.toggle("active", idx === index);
  });
  stepIndicators.forEach((indicator, idx) => {
    indicator.classList.toggle("active", idx === index);
  });
  currentStep = index;
}

function validateStep(step) {
  const requiredInputs = step.querySelectorAll("[data-required]");
  let valid = true;
  requiredInputs.forEach((input) => {
    const error = input.closest(".field").querySelector(".error");
    const isCheckbox = input.type === "checkbox";
    const empty = isCheckbox ? !input.checked : !input.value.trim();
    if (empty) {
      error.textContent = "This field is required.";
      valid = false;
    } else {
      error.textContent = "";
    }
  });
  return valid;
}

nextButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const step = steps[currentStep];
    if (!validateStep(step)) {
      return;
    }
    if (currentStep < steps.length - 1) {
      showStep(currentStep + 1);
    }
  });
});

prevButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (currentStep > 0) {
      showStep(currentStep - 1);
    }
  });
});

showStep(0);
