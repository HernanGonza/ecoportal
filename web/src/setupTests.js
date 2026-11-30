import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import Swal from "sweetalert2/dist/sweetalert2.js";

// jsdom no trae matchMedia y SweetAlert2 lo consulta.
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.scrollTo = () => {};

afterEach(() => {
  cleanup();
  Swal.close();
  document.querySelectorAll(".swal2-container").forEach((n) => n.remove());
  document.body.className = "";
  document.documentElement.className = "";
  sessionStorage.clear();
});
